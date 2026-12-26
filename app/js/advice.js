// TECH 03: Ladeempfehlung je erforderlichem Ladestopp – reine Aufbereitung des vorhandenen Ladeplans (core.planStops, DP-Optimierung).
// KEINE neue Planungs-, Tarif- oder Ladekurvenlogik: Stopps, Ankunfts-/Abfahrts-SoC, Lademenge, Zeit und Kosten stammen unverändert aus res.plan.
// Neu: (1) transparente Darstellung je Stopp (Ankunft → Abfahrt, danach), (2) Begründung aus den tatsächlichen Entscheidungsgrößen,
// (3) genau EINE dezente Alternative je Stopp – bewertet mit denselben Kernfunktionen (costOf/Ladekurve) bei gleichem Folgeplan,
// (4) Kennzeichnung von Unsicherheiten/fehlenden Daten. Ohne Stopp (ausreichende Reichweite): keine Empfehlung.
import { costOf, tempFactor, elevAt, priceClass, PCLASS, RANKABLE, USABLE, timeRate, MAX_DETOUR_KM, riskEurKwh, UNSURE_DETOUR_EUR, OPT_MODES, comfortCost, isPark } from './core.js';
import { stationName, validNavPoint } from './summary.js';

export const ADVICE_SCHEMA = 1;
const MIN_PER_DETOUR_KM = 1 / 1.2;                 // wie planMetrics: ≈ 72 km/h
const ALT_WINDOW_KM = 40, ALT_MAX_EXTRA_EUR = 10;  // Alternative nur im Umfeld und nur, wenn nicht deutlich schlechter (Gesamtaufwand = Kosten + Zeitwert)
const eur = (v, d = 2) => (v == null || !Number.isFinite(v) ? '–' : v.toFixed(d).replace('.', ','));
const sgn = (v, d = 2) => `${v > 0.004 ? '+' : v < -0.004 ? '−' : '±'}${eur(Math.abs(v), d)}`;
const num = v => (Number.isFinite(v) ? v : null);
const memo = new WeakMap();

export function stopAdvice(res, S) {
  if (!res || res.mode !== 'route') return null;
  const car = S?.car || {}, sig = JSON.stringify([car.socPct, car.capacityKWh, car.consumption, car.tempC, car.reservePct, car.targetPct, car.maxChargePct, car.minStopPct, car.optMode, res.profile, car.dcMaxKw, car.timeEurH, res.planRev || 0]);
  const m = memo.get(res); if (m && m.sig === sig) return m.v;
  const v = build(res, car); memo.set(res, { sig, v }); return v;
}

function build(res, car) {
  const startPct = car.socPct === '' || car.socPct == null ? null : +car.socPct, targetPct = num(+(car.targetPct ?? car.reservePct));
  const base = { schemaVersion: ADVICE_SCHEMA, startPct: num(startPct), targetPct, routeKm: num(res.routeKm), stops: [], arrivePct: null, totalCostEUR: null, chargeMinutes: null, notes: [] };
  if (startPct == null || !res.trip) return { ...base, status: 'missing_soc', notes: ['Akkustand beim Start fehlt – ohne ihn ist keine Ladeplanung möglich (Einzelpreise sind keine Fahrtempfehlung).'] };
  if (res.trip.noStop === true) return { ...base, status: 'no_stop', arrivePct: num(res.trip.arrivePct), notes: [`Kein Ladestopp nötig: Du kommst mit ca. ${Math.round(res.trip.arrivePct)} % an (Reserve ${Math.round(targetPct)} %).`] };
  const plan = res.plan;
  if (!plan) return { ...base, status: 'no_plan', notes: ['Kein Ladeplan verfügbar.'] };
  if (plan.infeasible) return { ...base, status: 'infeasible', notes: ['Mit den verfügbaren Ladern ist die Strecke nicht erreichbar – Akkustand, Reserve oder Filter anpassen.'] };
  if (!plan.stops.length) return { ...base, status: 'no_stop', arrivePct: num(plan.arrivePct), notes: [`Kein Ladestopp nötig: Du kommst mit ca. ${Math.round(plan.arrivePct)} % an (Reserve ${Math.round(targetPct)} %).`] };

  const cap = car.capacityKWh || 57.5, cons = car.consumption * tempFactor(car.tempC) / 100, elev = res.elev || null, routeKm = res.routeKm;
  const use = (k1, k2) => (k2 - k1) * cons + elevAt(elev, k2) - elevAt(elev, k1);
  const half = c => (c.detourKm || 0) / 2 * cons, maxPct = Math.max(car.maxChargePct ?? 90, ...plan.stops.map(s => s.departPct)), minPct = car.minStopPct ?? 10;
  const stops = plan.stops, n = stops.length, notes = [];
  if (!elev) notes.push('Höhenprofil nicht berücksichtigt (nicht verfügbar) – Verbrauch geschätzt.');
  const precondOf = c => c.cur === 'dc' && car.tempC != null && car.tempC < 10;
  const eligible = c => !res.skip?.has(c.st.id) && c.offer && !c.restricted && RANKABLE(c.offer.status) && c.payOk !== false && c.useOk !== false && !c.unsure && USABLE(c) && !c.tooFar && c.kmAlong != null && c.kmAlong > 1 && c.kmAlong < routeKm && (c.detourKm || 0) <= MAX_DETOUR_KM && c.access?.cls !== 'conflict';
  // Einheitliche Bewertung für Empfehlung UND Alternative (wie die Planung): Kosten + Zeitwert + Risikoaufschlag unverbindlicher Preise + Aufschlag für nicht in Fahrtrichtung geprüften Umweg
  const W = OPT_MODES[res.profile || car.optMode || 'balanced'] || OPT_MODES.balanced, rate = timeRate(car), risky = W.risk;
  // Belegtes zum Standort (nur Bekanntes, nichts ergänzt)
  const facts = c => [isPark(c) ? 'Schnellladepark' : null, c.points > 0 ? `${c.points} Ladepunkt${c.points === 1 ? '' : 'e'}` : null, c.st.maxKw ? `${Math.round(c.st.maxKw)} kW` : null, c.access?.cls === 'restricted' ? 'Kundenparkplatz' : null].filter(Boolean); // WC, Essen, Café, Einkauf zeigt seit 3.5 die Symbolzeile je Stopp
  const assess = (c, cost, E, detMin) => cost.total + (cost.minutes + detMin) * rate + (risky ? E * riskEurKwh(c.offer) : 0) + (W.comfort ? comfortCost(c, res.amen) : 0) + (c.detourKm > 0.5 && !c.detourDir ? UNSURE_DETOUR_EUR : 0);
  const evalAt = (c, i, socBeforeKWh, kmBefore) => { // Ladung an c bei unverändertem Folgeplan (nächster Stopp bzw. Ziel mit gleichem SoC)
    const arrive = socBeforeKWh - use(kmBefore, c.kmAlong) - half(c); if (arrive < cap * minPct / 100 - 1e-6) return null;
    const nxt = stops[i + 1];
    if (nxt && c.kmAlong >= nxt.c.kmAlong - 5) return null; // Alternative muss VOR dem Folgestopp liegen (Folgeplan bleibt gültig)
    const want = nxt ? nxt.arrivePct / 100 * cap + half(c) + use(c.kmAlong, nxt.c.kmAlong) + half(nxt.c) : use(c.kmAlong, routeKm) + half(c) + cap * plan.arrivePct / 100; // 3.5: gleicher Akkustand am Ziel wie im Plan; vorher wurde bei der Ladegrenze gekappt und die fehlende Energie als Ersparnis gezeigt
    if (want > cap * maxPct / 100 + 1e-6) return null;
    const E = Math.max(0.5, want - arrive), cost = costOf(c.offer, { energyKWh: E, detourKm: 0, kw: c.st.maxKw, current: c.cur, car, precond: precondOf(c), fromPct: arrive / cap * 100 });
    const detMin = (c.detourKm || 0) * MIN_PER_DETOUR_KM;
    return { c, arrivePct: arrive / cap * 100, departPct: (arrive + E) / cap * 100, E, cost, detMin, score: assess(c, cost, E, detMin) };
  };
  let socBefore = cap * startPct / 100, kmBefore = 0;
  const out = stops.map((p, i) => {
    const c = p.c, o = c.offer, k = priceClass(o), nxt = stops[i + 1];
    const primary = { c, arrivePct: p.arrivePct, departPct: p.departPct, E: p.E, cost: p.cost, detMin: (c.detourKm || 0) * MIN_PER_DETOUR_KM };
    primary.score = assess(c, p.cost, p.E, primary.detMin);
    // genau eine Alternative: bestes Gesamtergebnis (Kosten + Zeitwert) im Umfeld, andere Station, gleicher Folgeplan
    const cand = (res.planCands || res.cands || []).filter(x => x.st.id !== c.st.id && eligible(x) && Math.abs(x.kmAlong - c.kmAlong) <= ALT_WINDOW_KM && (x.kmAlong - kmBefore) > 5).map(x => evalAt(x, i, socBefore, kmBefore)).filter(Boolean);
    const considered = cand.length + 1;
    const best = cand.sort((a, b) => a.score - b.score)[0];
    // 3.1: Kurzbegründung und – nur bei echtem Vorteil – EINE sichtbare Alternative (günstiger bei vergleichbarer Zeit oder deutlich schneller), anbieterübergreifend
    const tm = x => x.cost.minutes + x.detMin, dC = x => x.cost.total - p.cost.total, dT = x => tm(x) - tm(primary), good = cand.filter(x => !x.c.offer.assumed);
    const cheap = good.filter(x => dC(x) <= (W.comfort ? -2 : -0.8) && dT(x) <= (W.comfort ? 20 : 8)).sort((a, b) => dC(a) - dC(b))[0], fastA = good.filter(x => dT(x) <= -4 && dC(x) <= 6).sort((a, b) => dT(a) - dT(b))[0], adv = cheap || fastA;
    const minC = good.length ? Math.min(...good.map(dC)) : 0, minT = good.length ? Math.min(...good.map(dT)) : 0, isC = minC >= -0.3, isT = minT >= -1.5, kwT = c.st.maxKw ? `${Math.round(c.st.maxKw)} kW` : '';
    const short = W.comfort ? facts(c).join(' · ') || 'Zum Standort liegen keine Angaben vor' : !good.length ? 'Einziger passender Schnelllader in diesem Abschnitt' : isC && isT ? `Günstigste und schnellste Wahl unter ${good.length + 1} Schnellladern (±${ALT_WINDOW_KM}\u00a0km)` : isC ? `Günstigste Wahl unter ${good.length + 1} Schnellladern (±${ALT_WINDOW_KM}\u00a0km)` : isT ? `Schnellste Wahl${kwT ? ` (${kwT})` : ''}, ${eur(-minC)} € über dem günstigsten Lader` : `Bester Kompromiss aus Preis, Zeit und Lage unter ${good.length + 1} Schnellladern`;
    const benefit = adv && { stationId: adv.c.st.id, name: stationName(adv.c.st), kind: adv === cheap ? 'cheaper' : 'faster', deltaCostEUR: num(dC(adv)), deltaMinutes: num(dT(adv)), departPct: num(adv.departPct), text: `${adv === cheap ? 'Günstiger' : 'Schneller'}: ${stationName(adv.c.st)} (${sgn(dC(adv))} €, ${sgn(dT(adv), 0)} min)${W.comfort && adv.c.points > 0 ? ` · ${adv.c.points} Ladepunkt${adv.c.points === 1 ? '' : 'e'}` : ''}` };
    const alt = best && best.score - primary.score <= ALT_MAX_EXTRA_EUR ? best : null;
    const after = nxt ? nxt.arrivePct : plan.arrivePct, afterLabel = nxt ? 'dem nächsten Ladestopp' : 'dem Ziel';
    const reasons = [`Laden auf ${Math.round(p.departPct)} % (${eur(p.E, 1)} kWh, ca. ${Math.round(p.cost.minutes)} min): Damit kommst du ${nxt ? 'am nächsten Ladestopp' : 'am Ziel'} mit ca. ${Math.round(after)} % an${nxt ? '' : ` (Reserve ${Math.round(targetPct)} %)`} – nicht mehr als nötig.`];
    reasons.push(`${o.mine || o.kind === 'contract' ? 'Preis nach deinem Tarif' : o.kind === 'tesla' || o.kind === 'tesla-adhoc' ? 'Tesla-Preis' : 'Ad-hoc-Preis'}: ${o.assumed ? `unbekannt (Rechenannahme ${eur(o.energy)} €/kWh)` : `${eur(o.energyHi ?? o.energy)} €/kWh (${o.aged ? 'gespeichert, Stand ' + new Date(o.fetched).toLocaleDateString('de-DE') : PCLASS[k]}), Ladekosten ${eur(p.cost.total)} €`}; ${c.detourKm > 0.5 ? `${eur(c.detourKm, 1)} km Mehrweg (≈ ${Math.round(primary.detMin)} min)` : 'direkt an der Route'}.`);
    if (alt) reasons.push(`Gegenüber „${stationName(alt.c.st)}“: ${sgn(alt.cost.total - p.cost.total)} € Ladekosten, ${sgn((alt.cost.minutes + alt.detMin) - (p.cost.minutes + primary.detMin), 0)} min – im Gesamtergebnis (Kosten + Zeit mit ${eur(rate * 60, 0)} €/h + Aufschlag für unverbindliche Preise bzw. ungeprüften Umweg${W.comfort ? ' und Eignung als Reisestopp' : ''} bewertet) ist die Empfehlung ${alt.score - primary.score >= 0.01 ? 'um ' + eur(alt.score - primary.score) + ' € besser' : 'gleichwertig'}.`);
    else if (considered > 1) reasons.push(`${considered - 1} weitere passende Lader im Umfeld (±${ALT_WINDOW_KM} km) geprüft – keine sinnvolle Alternative mit vergleichbarem Gesamtergebnis.`);
    else reasons.push('Im Umfeld (±' + ALT_WINDOW_KM + ' km) gibt es keinen weiteren nutzbaren Lader.');
    const unc = [];
    if (k !== 'ok') unc.push(`Preis ${o.aged ? 'gespeichert (nicht aktuell bestätigt)' : PCLASS[k]} – vor dem Laden in der App/am Terminal prüfen.`);
    if (c.detourKm > 0.5 && !c.detourDir) unc.push('Umweg nicht in Fahrtrichtung geprüft.');
    if (c.avail?.outHint) unc.push('Früher gestört gemeldet, nicht aktuell bestätigt – möglicherweise wieder verfügbar.');
    else if (!c.avail || c.avail.kind === 'unk' || c.avail.kind === undefined) unc.push('Belegung unbekannt (keine Echtzeitdaten).');
    if (c.useOk === undefined && !c.payOk) unc.push('Zahlungsweg nicht belegt.');
    unc.push('Ladezeit ist eine Schätzung (generische Ladekurve, Ladeleistung der Station und Akkustand).');
    if (p.delayMin > 0) unc.push(`Preis zur voraussichtlichen Ankunftszeit (+${Math.round(p.delayMin)} min Verzögerung durch frühere Stopps).`);
    const alternative = alt && { stationId: alt.c.st.id, name: stationName(alt.c.st), address: alt.c.st.addr || null, coordinates: validNavPoint({ lat: alt.c.st.nav?.lat ?? alt.c.st.lat, lon: alt.c.st.nav?.lon ?? alt.c.st.lon }), kmAlong: num(alt.c.kmAlong), arrivePct: num(alt.arrivePct), departPct: num(alt.departPct), chargeKWh: num(alt.E), chargeMinutes: num(alt.cost.minutes), detourKm: num(alt.c.detourKm), costEUR: num(alt.cost.total), priceEURPerKWh: num(alt.c.offer.energyHi ?? alt.c.offer.energy), priceQuality: priceClass(alt.c.offer), deltaCostEUR: num(alt.cost.total - p.cost.total), deltaMinutes: num((alt.cost.minutes + alt.detMin) - (p.cost.minutes + primary.detMin)),
      text: `${stationName(alt.c.st)}: ${sgn(alt.cost.total - p.cost.total)} € · ${sgn((alt.cost.minutes + alt.detMin) - (p.cost.minutes + primary.detMin), 0)} min` };
    const row = { index: i + 1, of: n, stationId: c.st.id, name: stationName(c.st), address: c.st.addr || null, coordinates: validNavPoint({ lat: c.st.nav?.lat ?? c.st.lat, lon: c.st.nav?.lon ?? c.st.lon }), kmAlong: num(c.kmAlong), detourKm: num(c.detourKm), kw: num(c.st.maxKw), current: c.cur || null,
      arrivePct: num(p.arrivePct), departPct: num(p.departPct), afterPct: num(after), afterLabel, chargeKWh: num(p.E), chargeMinutesEstimate: num(p.cost.minutes), costEUR: num(p.cost.total), priceEURPerKWh: num(o.energyHi ?? o.energy), priceQuality: k, personalTariff: !!(o.mine || o.kind === 'contract'),
      short, benefit: benefit || null, reasons, uncertainties: unc, alternative, candidatesConsidered: considered };
    socBefore = p.departPct / 100 * cap - half(c); kmBefore = c.kmAlong; void i;
    return row;
  });
  if (plan.accessGap?.length) notes.push(`Zugang unklar bei: ${plan.accessGap.join(', ')} – Plan nur mit Vorbehalt.`);
  if (plan.alt) notes.push(plan.alt.charAt(0).toUpperCase() + plan.alt.slice(1) + '.');
  return { ...base, status: 'stops', stops: out, arrivePct: num(plan.arrivePct), totalCostEUR: num(plan.total), chargeMinutes: num(plan.minutes), notes };
}
