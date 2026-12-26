// 3.7: Wetter entlang der Route → Verbrauchsprognose. Quelle: Open-Meteo (kostenfrei für nichtkommerzielle Nutzung, ohne Schlüssel, CC BY 4.0).
// Abgefragt werden höchstens 16 auf 0,1° (≈ 10 km) gerundete Punkte – nie Start- oder Zieladresse. Ohne Antwort wird vorsichtig weitergerechnet.
// Kein Zuschlag doppelt: Temperatur (Heizung, kalte Luft) nur über tempFactor, Höhe nur über elevEnergy, Vorkonditionierung nur je Ladestopp.
import { tempFactor, elevAt } from './core.js';

export const WX_HOST = 'https://api.open-meteo.com/v1/forecast', WX_SOURCE = 'Open-Meteo.com (CC BY 4.0)';
export const WX_MAX_H = 15 * 24, WX_SURE_H = 5 * 24; // Vorhersage bis 15 Tage, ab dem 6. Tag nur vorsichtig verwendet
export const MARGIN = 0.03;                          // ohne Wetterdaten: Sicherheitszuschlag auf den Grundverbrauch
const AERO = 0.55, V_REF = 110 / 3.6, NEAR_GROUND = 0.6, TAIL_CREDIT = 0.5; // Luftwiderstand ≈ 55 % des Verbrauchs bei 110 km/h; Wind auf Fahrzeughöhe ≈ 60 % des Werts in 10 m; Rückenwind nur halb gutgeschrieben
const STEP_KM = 5, LAPSE = 0.0065, rad = Math.PI / 180;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// Durchfahrtszeit: Fahrzeit anteilig, Ladepausen pauschal (25 min je 200 km nach der ersten Reichweite)
export const passMin = (km, { km: total, min, rangeKm = 250 }) => min * km / total + (km > rangeKm ? Math.ceil((km - rangeKm) / 200) * 25 : 0);
const atKm = (pts, km) => { let lo = 0, hi = pts.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (pts[m].km <= km) lo = m; else hi = m; } const a = pts[lo], b = pts[hi], f = b.km > a.km ? clamp((km - a.km) / (b.km - a.km), 0, 1) : 0; return { lat: a.lat + (b.lat - a.lat) * f, lon: a.lon + (b.lon - a.lon) * f }; };
const isoH = t => new Date(t).toISOString().slice(0, 13) + ':00';

export function wxPoints(prof, trip, when) {
  const n = clamp(Math.round(prof.km / 40), 2, 16);
  return Array.from({ length: n }, (_, i) => { const km = prof.km * (i + 0.5) / n, p = atKm(prof.pts, km); return { km, lat: Math.round(p.lat * 10) / 10, lon: Math.round(p.lon * 10) / 10, at: +when + passMin(km, { ...trip, km: prof.km }) * 6e4 }; });
}
export function wxUrl(P) {
  const q = { latitude: P.map(p => p.lat.toFixed(1)).join(','), longitude: P.map(p => p.lon.toFixed(1)).join(','), hourly: 'temperature_2m,precipitation,snowfall,wind_speed_10m,wind_direction_10m', wind_speed_unit: 'ms', timeformat: 'unixtime', timezone: 'GMT', start_hour: isoH(Math.min(...P.map(p => p.at))), end_hour: isoH(Math.max(...P.map(p => p.at)) + 2 * 36e5) };
  return `${WX_HOST}?${Object.entries(q).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&')}`;
}
// Antwort → Messpunkte zur Durchfahrtszeit; unvollständige oder unplausible Werte werden verworfen, nie ergänzt
export function wxParse(json, P) {
  const L = Array.isArray(json) ? json : [json]; if (L.length !== P.length) return null;
  const out = []; P.forEach((p, i) => {
    const h = L[i]?.hourly, T = h?.time; if (!Array.isArray(T) || T.length < 2) return; const x = (p.at / 1e3 - T[0]) / 3600, a = Math.floor(x), b = Math.min(T.length - 1, a + 1), f = x - a; if (a < 0 || a >= T.length) return;
    const lin = k => { const u = h[k]?.[a], v = h[k]?.[b]; return Number.isFinite(u) && Number.isFinite(v) ? u + (v - u) * f : NaN; };
    const w = j => { const s = h.wind_speed_10m?.[j], d = h.wind_direction_10m?.[j]; return Number.isFinite(s) && Number.isFinite(d) ? [-s * Math.sin(d * rad), -s * Math.cos(d * rad)] : [NaN, NaN]; }, wa = w(a), wb = w(b); // Richtung = woher der Wind kommt → Vektor, wohin er weht
    const r = { km: p.km, at: p.at, t: lin('temperature_2m'), u: wa[0] + (wb[0] - wa[0]) * f, v: wa[1] + (wb[1] - wa[1]) * f, rain: h.precipitation?.[b], snow: h.snowfall?.[b], h: L[i].elevation }; // Niederschlag = Summe der vorangegangenen Stunde
    if ([r.t, r.u, r.v, r.rain, r.snow].every(Number.isFinite) && r.t > -45 && r.t < 55 && Math.hypot(r.u, r.v) < 60) out.push(r);
  });
  return out.length >= Math.max(1, P.length * 0.75) ? out : null;
}
// Abruf mit Zeitgrenze; Fehler werden als Grund gemeldet, nie geworfen
export async function fetchWeather(prof, trip, when, { now = Date.now(), ms = 8000, get = globalThis.fetch } = {}) {
  const lead = (+when - now) / 36e5, bad = why => ({ pts: null, why }); if (lead > WX_MAX_H) return bad('Abfahrt liegt außerhalb der Wettervorhersage (15 Tage)'); if (lead < -2) return bad('Abfahrt liegt in der Vergangenheit');
  const P = wxPoints(prof, trip, when), ctl = new AbortController(), to = setTimeout(() => ctl.abort(), ms);
  try { const r = await get(wxUrl(P), { signal: ctl.signal, referrerPolicy: 'no-referrer', credentials: 'omit' }); if (!r.ok) return bad(`Wetterdienst antwortet nicht (${r.status})`); const pts = wxParse(await r.json(), P); return pts ? { pts, at: now, leadH: Math.max(0, lead) } : bad('Wetterdaten unvollständig'); }
  catch { return bad('Wetterdienst nicht erreichbar'); } finally { clearTimeout(to); }
}

// Zusatzverbrauch durch Wind in kWh/100 km: Luftwiderstand mit relativer Anströmung (Gegen- und Seitenwind) gegenüber Windstille
export function windExtra(base, vKmh, head, cross) {
  const v = clamp(vKmh, 50, 130) / 3.6, h = head * NEAR_GROUND, c = cross * NEAR_GROUND, d = (Math.hypot(v + h, c) * (v + h) - v * v) / (V_REF * V_REF), x = base * AERO * d; return x < 0 ? x * TAIL_CREDIT : x;
}
// Fahrbahn: Nässe und Schnee erhöhen den Rollwiderstand (Anteil am Grundverbrauch)
export const roadShare = (rain, snow, t) => snow > 0 && t <= 2 ? (snow >= 1 ? 0.15 : 0.10) : rain >= 4 ? 0.08 : rain >= 1 ? 0.05 : rain >= 0.1 ? 0.03 : 0;

// Kumulierte Mehr-/Minderenergie gegenüber der bisherigen Rechnung (Grundverbrauch × tempFactor(car.tempC)) samt Kurzfassung für die Anzeige.
// car.wxPct (eigene Angabe in %) ersetzt den gesamten Wetterzuschlag; eine eigene Temperatur ersetzt die vorhergesagte.
export function wxProfile(wx, { car, prof = null, routeKm, routeMin, elevSamples = null }) {
  const base = car.consumption, f0 = tempFactor(car.tempC), cum = [{ km: 0, kWh: 0 }], own = car.wxPct !== null && car.wxPct !== undefined && car.wxPct !== '' && Number.isFinite(+car.wxPct), P = own ? null : wx?.pts, info = { state: own ? 'own' : P ? 'ok' : 'none', why: P ? '' : wx?.why || '', base, unsure: false };
  if (!P || !prof?.pts?.length) {
    if (info.state === 'ok') info.state = 'none'; const extra = base / 100 * (own ? 1 + +car.wxPct / 100 - f0 : MARGIN); cum.push({ km: routeKm, kWh: extra * routeKm });
    return { cum, info: { ...info, total: base * f0 + extra * 100, temp: car.tempC ?? null, parts: { temp: base * (f0 - 1), wind: 0, road: 0, margin: extra * 100 } } };
  }
  const vk = routeMin > 0 ? routeKm / routeMin * 60 : 100, S = { t: 0, tMin: 99, head: 0, wind: 0, road: 0, temp: 0, rainKm: 0, snowKm: 0, iceKm: 0, un: 0 }; let e = 0;
  const near = km => { let i = 0; while (i < P.length - 1 && P[i + 1].km <= km) i++; const a = P[i], b = P[Math.min(P.length - 1, i + 1)], f = b.km > a.km ? clamp((km - a.km) / (b.km - a.km), 0, 1) : 0, m = k => a[k] + (b[k] - a[k]) * f, q = f < 0.5 ? a : b; return { t: m('t'), u: m('u'), v: m('v'), h: Number.isFinite(a.h) && Number.isFinite(b.h) ? m('h') : null, rain: q.rain, snow: q.snow, at: q.at }; };
  const cumH = elevSamples?.length > 1 ? elevSamples.map(x => ({ km: x.km, kWh: x.h })) : null, n = Math.max(1, Math.ceil(routeKm / STEP_KM)), dk = routeKm / n;
  for (let i = 0; i < n; i++) {
    const km = (i + 0.5) * dk, w = near(km), A = atKm(prof.pts, i * dk), B = atKm(prof.pts, (i + 1) * dk), dx = (B.lon - A.lon) * Math.cos((A.lat + B.lat) / 2 * rad), dy = B.lat - A.lat, L = Math.hypot(dx, dy) || 1;
    const along = (w.u * dx + w.v * dy) / L, cross = (w.u * dy - w.v * dx) / L, unsure = (w.at - wx.at) / 36e5 > WX_SURE_H, th = cumH && w.h != null ? (km <= cumH[0].km ? cumH[0].kWh : elevAt(cumH, km)) : null; // elevAt dient hier nur als Interpolation der Streckenhöhe
    const tF = w.t + (th == null ? 0 : clamp(w.h - th, -1200, 1200) * LAPSE), t = car.tempAuto === false && car.tempC != null ? car.tempC : unsure ? tF + (tF > 24 ? 2 : -2) : tF, wind0 = windExtra(base, vk, -along, cross), wind = unsure ? Math.max(0, wind0) : wind0, road = roadShare(w.rain, w.snow, t) * base, temp = base * (tempFactor(t) - 1);
    e += (temp + wind + road - base * (f0 - 1)) / 100 * dk; cum.push({ km: (i + 1) * dk, kWh: e });
    S.t += t * dk; S.tMin = Math.min(S.tMin, t); S.head += -along * dk; S.wind += wind * dk; S.road += road * dk; S.temp += temp * dk; if (w.snow > 0 && t <= 2) S.snowKm += dk; else if (w.rain >= 0.1) { S.rainKm += dk; if (t <= 1) S.iceKm += dk; } if (unsure) S.un += dk;
  }
  const m = k => S[k] / routeKm; return { cum, info: { ...info, total: base * f0 + e / routeKm * 100, temp: m('t'), tMin: S.tMin, head: m('head') * 3.6, rainKm: S.rainKm, snowKm: S.snowKm, iceKm: S.iceKm, unsure: S.un > 0, at: wx.at, parts: { temp: m('temp'), wind: m('wind'), road: m('road'), margin: 0 } } };
}
// Höhen- und Wetterenergie als eine kumulierte Kurve – alle Rechenschritte (Plan, Belastungsprobe, Stopp-Empfehlung, Akkukurve) nutzen dieselbe
export function mergeEnergy(elev, wxCum) {
  if (!wxCum) return elev; const E = elev?.length ? elev : null, K = [...new Set([...(E || []).map(p => p.km), ...wxCum.map(p => p.km)])].sort((a, b) => a - b);
  const out = K.map(km => ({ km, kWh: elevAt(E, km) + elevAt(wxCum, km) })); if (E) { out.up = E.up; out.down = E.down; out.net = E.net; } out.wxKWh = wxCum[wxCum.length - 1].kWh; return out;
}
// mittlere vorhergesagte Temperatur als Ausgangswert für alles, was nur eine Temperatur kennt (Umwege, Vorkonditionierung)
export const wxTemp = wx => wx?.pts?.length ? Math.round(wx.pts.reduce((s, p) => s + p.t, 0) / wx.pts.length) : null;

const n1 = v => v.toFixed(1).replace('.', ',');
export function wxLine(i) { // kompakt: Basis → Prognose und die Ursachen
  if (!i) return null; const w = [], h = Math.round(Math.abs(i.head || 0));
  if (i.state === 'own') w.push('dein Wetterzuschlag'); else { if (i.temp != null) w.push(`${Math.round(i.temp)} °C`); if (i.state === 'none') w.push('ohne Wetterdaten, vorsichtig'); else { if (h >= 5) w.push(`${i.head > 0 ? 'Gegenwind' : 'Rückenwind'} ${h} km/h`); if (i.snowKm >= 5) w.push(`Schnee ${Math.round(i.snowKm)} km`); if (i.rainKm >= 5) w.push(`Regen ${Math.round(i.rainKm)} km`); if (i.iceKm >= 5) w.push('Glätte möglich'); if (i.unsure) w.push('Vorhersage unsicher'); } }
  return { base: n1(i.base), total: n1(i.total), text: w.join(' · '), warn: i.state === 'none' || !!i.unsure || i.snowKm >= 5 || i.iceKm >= 5 };
}
export function wxDetail(i) { // nachvollziehbar je Ursache
  if (!i) return ''; const s = v => `${v < -0.05 ? '−' : '+'}${n1(Math.abs(v))}`, p = i.parts, r = [`Basis ${n1(i.base)}`, `Temperatur ${s(p.temp)}`]; if (i.state === 'ok') r.push(`Wind ${s(p.wind)}`, `Nässe/Schnee ${s(p.road)}`); else if (Math.abs(p.margin) > 0.05) r.push(`${i.state === 'own' ? 'deine Vorgabe' : 'Sicherheitszuschlag'} ${s(p.margin)}`);
  return `${r.join(' · ')} = ${n1(i.total)} kWh/100 km. Höhenprofil, Umwege und Vorkonditionierung werden getrennt gerechnet.`;
}
