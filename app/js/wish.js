// 3.6: Persönlich bester Ladestopp – Favoriten, Komfortwünsche, Zugangszeiten und Tarifzeitfenster an einer Stelle bewertet.
// Reine Logik ohne Oberfläche und Netz. Alle Beträge wirken nur auf die AUSWAHL, nie auf ausgewiesene Kosten. Grenzen, die kein Wunsch aufhebt:
// Zugangsnachweis (tariff.accessShown), belegte Schließzeiten (gateOf → shut), Akkureserven und Erreichbarkeit (Planung in core.js).
import { haversine, isSideSite, isRetail, MAX_DETOUR_KM } from './core.js';
import { ohState, parseOH } from './oh.js';
import { segments, isTimed } from './tariff.js';
import { shortOp } from './sites.js';

export const WANT = { t: 'WC', f: 'Essen & Trinken', s: 'Einkaufen' };
export const WANT_EUR = 3;        // fehlt ein gewünschter Komfort ganz, zählt der Stopp in der Auswahl so viel teurer
export const UNSURE_EUR = 4;      // Zufahrt zur Ankunftszeit nicht belegt (Händlerparkplatz außerhalb der Öffnungszeiten)
export const UNSURE_STOP_EUR = 25; // dasselbe für einen Reisestopp: über jedem Favoritengewicht, damit er nur ohne brauchbare Alternative bleibt
export const NOTE_KM = 0.15;      // eigene Zugangsnotiz gilt nur für genau diesen Standort, nie für eine Kette
const norm = s => String(s || '').toLowerCase().replace(/['’`´]/g, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');

// ---------- Zugang zur Ladestation – getrennt von den Öffnungszeiten der Umgebung ----------
// k: open | always | closed | closing (schließt vor Ladeende) | unsure | unk. shut = nachgewiesen nicht nutzbar → keine Empfehlung, kein Reisestopp.
const SHOP_HOURS = 'Mo-Sa 07:00-20:00'; // nur als Fragezeichen: liegt die Ankunft außerhalb üblicher Ladenzeiten? Nie Grundlage für „geschlossen“
const wdDE = s => String(s || '').replace(/\bMo-Su(,\s*PH)?\b/g, 'täglich').replace(/,\s*PH\b/g, ' und Feiertage').replace(/\bPH\b/g, 'Feiertage').replace(/\bTu\b/g, 'Di').replace(/\bWe\b/g, 'Mi').replace(/\bTh\b/g, 'Do').replace(/\bSu\b/g, 'So').replace(/-24:00/g, '–24:00').replace(/(\d)-(\d)/g, '$1–$2').replace(/([a-z])-([A-Z])/g, '$1–$2');
const dayDE = d => d ? d.split('-').reverse().join('.') : '';
// 3.7 Beherbergungsbetrieb als Standort: Name oder Fläche (OpenStreetMap) nennt ein Hotel o. Ä. Allgemeine Gattungswörter, keine Häuser- oder Kettenliste. „am Inn“ ist der Fluss.
const LODGING = /hotel|hostel|gasthof|g[äa]stehaus|(^|[^a-zäöüß])(motel|pension|resort|inn|lodge|ferienwelt|ferienpark|apart(ment)?haus|auberge|albergo|agriturismo)(?![a-zäöüß])/i;
export const hotelBound = st => !st?.reg?.road && (/^(hotel|motel)$/i.test(st?.siteKind || '') || LODGING.test([st?.name, st?.siteName, st?.op].filter(Boolean).join(' | ').replace(/(^|\s)(am|a\.|im|den|vom|ob\.?)\s+inn(?![a-zäöüß])/gi, ' ')));
export const HOTEL_TXT = 'Am Hotel: Zufahrt ohne Übernachtung zur Ankunftszeit nicht belegt (Schranke oder Gästeparkplatz möglich)';
// 3.8.0 Höchstparkdauer aus OpenStreetMap: nur eindeutige Werte („2 hours“, „90 minutes“); Angaben mit Zeitbedingung oder ohne Einheit bleiben unberücksichtigt
export const stayMin = s => { const m = /^\s*(\d+(?:[.,]\d+)?)\s*(h|hours?|std|stunden?|min|minutes?|minuten)\s*$/i.exec(String(s || '')); return m ? Math.round(parseFloat(m[1].replace(',', '.')) * (/^(h|s)/i.test(m[2]) ? 60 : 1)) : null; };
export function gateOf(st, at, minutes = 0, opt = {}) {
  const g = gateCore(st, at, minutes, opt), max = st.osm?.how === 'op' || st.src === 'osm' ? stayMin(st.osm?.x?.ms) : null;
  if (!max || max < 15 || g.shut || !(minutes > max)) return g; // länger laden als erlaubt parken: Hinweis und nachrangig, kein Ausschluss
  return { ...g, k: 'unsure', stay: max, text: `Höchstparkdauer ${max % 60 ? `${max} min` : `${max / 60} h`} (OpenStreetMap), Ladung dauert etwa ${Math.round(minutes)} min · ${g.text}` };
}
// Zustand über die ganze Ladedauer: offen erst, wenn keine Sperrzeit dazwischen liegt (über Nacht). Das Ende zählt nicht mehr mit – bis 24:00 geladen ist nicht „nach Mitternacht“.
function overStay(oh, at, minutes, cc) {
  for (let m = 30; m < minutes; m += 30) { const x = ohState(oh, new Date(+at + m * 6e4), { cc }); if (!x.known || !x.open) return x; }
  return ohState(oh, minutes > 0 ? new Date(+at + minutes * 6e4 - 1) : at, { cc });
}
// 3.8.0 Markt am Ladeplatz: Trägt der Standort den Namen eines Markts, zählt dieser; sonst genügt ein geöffneter. „Geschlossen“ nur, wenn alle bekannten Märkte vor Ort zu sind und keiner ohne Zeiten bleibt.
function shopAt(st, cf, at, minutes, cc) {
  let l = (cf?.items || []).filter(i => i.kat === 's' && i.onsite); const own = norm([st.siteName, st.name, st.op].filter(Boolean).join(' ')), named = l.filter(i => { const w = norm(i.name).split(/[^a-z0-9]+/)[0]; return w.length > 2 && own.split(/[^a-z0-9]+/).includes(w); });
  if (named.length) l = named;
  const k = l.filter(i => i.state && i.state.open !== undefined && i.oh).map(i => ({ i, a: ohState(i.oh, at, { cc }), b: overStay(i.oh, at, minutes, cc) })).filter(x => x.a.open !== undefined);
  const best = k.find(x => x.a.open && x.b.open) || k.find(x => x.a.open) || k[0]; if (!best) return null;
  return { ...best, shut: k.length === l.length && k.every(x => x.a.known && !x.a.open) };
}
function gateCore(st, at, minutes, { notes = [], cf = null, guest = false }) {
  const cc = st.cc || 'DE', rules = [];
  const n = notes.find(x => Number.isFinite(x?.lat) && haversine(x, st) <= NOTE_KM); if (n?.oh) rules.push({ oh: n.oh, src: 'own', by: 'laut deiner Notiz' });
  if (st.reg?.oh) rules.push({ oh: st.reg.oh, src: 'reg', by: `laut Ladesäulenregister${st.reg.stand ? ` (Stand ${dayDE(st.reg.stand)})` : ''}` });
  if (st.oh) rules.push({ oh: st.oh, src: 'op', by: 'laut Stationsmeldung' });
  let ok = null, unsure = null;
  for (const r of rules) { // mehrere Angaben: die strengere gilt
    // Nennt die Angabe alle sieben Tage mit gleicher Zeit, gilt sie auch am Feiertag; fehlen Sonntag oder Feiertag, bleibt der Feiertag ungewiss
    const w = parseOH(r.oh), daily = w && !w.ph && w.week.every(d => d?.length && JSON.stringify(d) === JSON.stringify(w.week[6])), x = daily ? r.oh + `; PH ${w.week[6].map(t => t.map(m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`).join('-')).join(',')}` : r.oh;
    const a = ohState(x, at, { cc }), b = overStay(x, at, minutes, cc), base = { src: r.src, oh: r.oh, hours: wdDE(r.oh), by: r.by };
    if (a.open === undefined) continue;
    if (!a.known) { unsure ||= { k: 'unsure', shut: false, ...base, text: `Zugang ${wdDE(r.oh)} ${r.by}; heute Feiertag – Zugang ungewiss` }; continue; }
    if (!a.open) return { k: 'closed', shut: true, ...base, text: `Bei Ankunft nicht zugänglich: Zugang ${wdDE(r.oh)} ${r.by}` };
    if (b.known && !b.open) return { k: 'closing', shut: true, ...base, text: `Schließt vor Ladeende: Zugang ${wdDE(r.oh)} ${r.by}` };
    ok ||= /durchgehend/.test(a.text) ? { k: 'always', shut: false, ...base, text: `Durchgehend zugänglich ${r.by}` } : { k: 'open', shut: false, ...base, until: a.until, text: `Bei Ankunft zugänglich (${wdDE(r.oh)}) ${r.by}` };
  }
  if (ok?.src === 'op' && st.src === 'osm' && hotelBound(st)) ok = null; // Verzeichniseintrag (OpenStreetMap) ist am Hotel kein Nachweis der Zufahrt; Sperrzeiten daraus gelten weiter (oben)
  if (unsure) return unsure;
  // 3.8.0: „Rund um die Uhr“ und zugleich „nur für Kunden“ (Register) am Markt: Nach Ladenschluss ist dort niemand Kunde. Dann zählen die Ladenzeiten, nicht die Betriebszeit der Säule.
  const retail = isRetail(st), custShop = !!st.reg?.cust && !st.reg.road && retail;
  const shop = retail || isSideSite({ st }) || (st.reg?.cust && !st.reg.road) ? shopAt(st, cf, at, minutes, cc) : null, nm = shop ? `${shop.i.name || shop.i.art}: ${wdDE(shop.i.oh)}` : '';
  if (custShop && shop?.shut && ok?.src !== 'own') return { k: 'closed', shut: true, src: 'shop', text: `Nur für Kunden des Markts (${st.reg.src || 'Ladesäulenregister'}), bei Ankunft geschlossen (${nm}, OpenStreetMap)` };
  if (ok && !(custShop && ok.k === 'always' && ok.src !== 'own')) return ok;
  if (st.reg?.always && !custShop) return { k: 'always', shut: false, src: 'reg', text: `Rund um die Uhr zugänglich laut Ladesäulenregister${st.reg.stand ? ` (Stand ${dayDE(st.reg.stand)})` : ''}` };
  // 3.7: „öffentlich“ laut Verzeichnis sagt nichts über Schranke und Uhrzeit. Am Hotel zählt nur eine Zugangszeit aus Register, Stationsmeldung oder eigener Notiz (oben); sonst keine Empfehlung.
  // Freigabe „Kundenparkplätze einbeziehen (als Hotelgast)“: höchstens ungewiss, also nur ohne brauchbare Alternative.
  if (hotelBound(st)) return guest ? { k: 'unsure', shut: false, hotel: true, src: 'none', text: HOTEL_TXT } : { k: 'hotel', shut: true, hotel: true, src: 'none', text: `${HOTEL_TXT} – nicht empfohlen` };
  // Händler- und Kundenparkplätze ohne eigene Zugangsangabe: nach Ladenschluss kann die Zufahrt gesperrt sein – unbekannt, nicht „geschlossen“
  if (retail || isSideSite({ st }) || (st.reg?.cust && !st.reg.road)) {
    const a = shop?.a || ohState(SHOP_HOURS, at, { cc }), b = shop?.b || overStay(SHOP_HOURS, at, minutes, cc);
    if (!a.open || !b.open || !a.known) return { k: 'unsure', shut: false, src: 'none', text: shop ? a.open && a.known ? `Markt schließt vor Ladeende (${nm}, OpenStreetMap) – Parkplatz kann danach gesperrt sein` : !a.known ? `Heute Feiertag, Öffnung des Markts ungewiss (${nm}, OpenStreetMap) – Parkplatz kann gesperrt sein` : `Zufahrt nach Ladenschluss nicht belegt (${nm}) – Parkplatz kann gesperrt sein` : `${custShop ? 'Nur für Kunden des Markts' : 'Händler- oder Kundenparkplatz'}: Zufahrt außerhalb der Ladenzeiten nicht belegt` };
    if (custShop || (retail && shop)) return { k: 'unk', shut: false, src: 'none', text: `${shop ? `Markt bei Ankunft geöffnet (${nm}, OpenStreetMap)` : 'Ankunft in üblichen Ladenzeiten'}. ${custShop ? `Laut ${st.reg.src || 'Ladesäulenregister'} nur für Kunden; ` : ''}Zufahrtszeiten der Ladestation nicht angegeben` };
  }
  // Register nennt eine zeitliche Einschränkung ohne Uhrzeiten: tagsüber nur Hinweis, sonst ungewiss
  if (st.reg?.hours && !st.reg.oh) { const day = ohState(SHOP_HOURS, at, { cc }).open && overStay(SHOP_HOURS, at, minutes, cc).open; return { k: day ? 'unk' : 'unsure', shut: false, src: 'reg', text: 'Zugang zeitlich eingeschränkt laut Ladesäulenregister, Uhrzeiten dort nicht angegeben' }; }
  return { k: 'unk', shut: false, src: 'none', text: 'Zugangszeiten der Ladestation nicht angegeben' };
}

// ---------- Komfort: WC, Essen & Trinken, Einkaufen ----------
export const poiKey = i => `${(+i.lat).toFixed(4)},${(+i.lon).toFixed(4)}|${norm(i.name).slice(0, 24)}`;
// Google-Bewertungen gibt es nur über eine kostenpflichtige Schnittstelle. Bewertet wird deshalb nur, was der Anwender selbst eingetragen hat: 'hi' = ab 4 Sterne, 'lo' = darunter (scheidet aus); sonst null = ohne Bewertung
export const ratingOf = (S, i) => { const v = S?.ratings?.[poiKey(i)]; return v === 'hi' || v === 'lo' ? v : null; };
const isFood = i => i.kat === 'r' || i.kat === 'c';
// mögliche WC-Standorte ohne ausdrücklichen WC-Eintrag: Raststätte, Einkaufszentrum, Kaufhaus, große Verbrauchermärkte (Marken mit üblicherweise Kunden-WC), Tankstelle, Gastronomie
const BIG = /kaufland|globus|marktkauf|e-?center|edeka center|v-?markt|famila|real\b|hit\b|metro|ikea|interspar|carrefour|auchan|leclerc|iper|esselunga/i;
const mayWc = i => i.x?.wc !== 'no' && (['services', 'mall', 'department_store', 'fuel'].includes(i.raw) || (i.raw === 'supermarket' && BIG.test(i.name)) || (isFood(i) && i.raw !== 'bakery' && i.raw !== 'pastry' && i.raw !== 'ice_cream'));
const near = d => d <= 150 ? 1 : d <= 300 ? 0.9 : d <= 500 ? 0.75 : 0.55;
const isOpen = i => i.state?.known ? !!i.state.open : null; // null = Öffnungszeiten unbekannt
export function wcOf(cf, S = null) {
  const L = [];
  for (const i of cf?.items || []) {
    const own = i.kat === 't' && i.x?.wc !== 'yes', inHouse = i.kat !== 't' && i.x?.wc === 'yes', acc = own ? i.x?.a : i.x?.wa, o = isOpen(i);
    if (/^(no|private)$/.test(acc || '') || o === false) continue;
    if (own || i.kat === 't' || inHouse) L.push({ i, sure: true, open: o, lvl: (o === null && inHouse ? 0.8 : 1) * near(i.d) });
    else if (mayWc(i) && !(isFood(i) && ratingOf(S, i) === 'lo')) L.push({ i, sure: false, open: o, lvl: (o ? 0.6 : 0.35) * near(i.d) });
  }
  return L.sort((a, b) => b.lvl - a.lvl || a.i.d - b.i.d);
}
export const foodOf = (cf, S = null) => (cf?.items || []).filter(i => isFood(i) && isOpen(i) !== false && ratingOf(S, i) !== 'lo').map(i => ({ i, open: isOpen(i), rating: ratingOf(S, i), lvl: (isOpen(i) ? 0.9 : 0.5) * (ratingOf(S, i) === 'hi' ? 1.1 : 1) * near(i.d) })).sort((a, b) => b.lvl - a.lvl || a.i.d - b.i.d);
export const shopOf = cf => (cf?.items || []).filter(i => i.kat === 's' && isOpen(i) !== false).map(i => ({ i, open: isOpen(i), lvl: (isOpen(i) ? 1 : 0.5) * (['supermarket', 'mall', 'department_store'].includes(i.raw) ? 1 : 0.5) * near(i.d) })).sort((a, b) => b.lvl - a.lvl || a.i.d - b.i.d);
const LIST = { t: wcOf, f: foodOf, s: shopOf };
const mtr = d => d < 10 ? 'vor Ort' : `${Math.round(d / 10) * 10} m`;
export function wantText(k, x) {
  const n = x.i.name || x.i.art, u = x.i.state?.known && x.i.state.until ? ` bis ${String(Math.floor(x.i.state.until / 60) % 24).padStart(2, '0')}:${String(x.i.state.until % 60).padStart(2, '0')}` : '', o = x.open ? `geöffnet${u}` : 'Öffnungszeiten unbekannt';
  return k === 't' ? `WC ${x.sure ? 'eingetragen' : 'vermutet'}: ${n}, ${mtr(x.i.d)}${x.open ? `, ${o}` : x.sure ? '' : `, ${o}`}` : k === 'f' ? `${n}, ${mtr(x.i.d)}, ${o}${x.rating === 'hi' ? ', ab 4 Sterne (deine Angabe)' : ', ohne Bewertung'}` : `${n}, ${mtr(x.i.d)}, ${o}`;
}
export const wants = S => Object.keys(WANT).filter(k => S?.comfortReq?.[k]);
// Aufschlag für fehlenden Wunschkomfort. Unbekannt (Daten nicht geladen oder Gebiet ohne Daten) ≠ „nicht vorhanden“: zwei Drittel
export function wantOf(cf, S) {
  const parts = wants(S).map(k => { if (!cf || cf.nodata) return { k, lvl: null, eur: WANT_EUR * 2 / 3, text: '' }; const b = LIST[k](cf, S)[0]; const lvl = Math.min(1, b?.lvl || 0); return { k, lvl, sure: b?.sure !== false, eur: WANT_EUR * (1 - lvl), text: b ? wantText(k, b) : '', name: b ? `${b.i.name || b.i.art} · ${mtr(b.i.d)}` : '' }; });
  return { eur: parts.reduce((s, p) => s + p.eur, 0), parts };
}

// ---------- Favoriten ----------
export const PREF_EUR = { station: 10, net: 4, brand: 4, fallback: -12 }; // Gewicht nur in der Auswahl. 4 € ≈ 10 km Umweg (Zeit 15 €/h + Strom), 10 € ≈ 25 km
export const PREF_NEAR_KM = 0.3;
export const DETOUR_SHARE = 0.15; // „energetisch sinnvoll“: der Umweg darf höchstens 15 % der geladenen Energie verbrauchen, sonst entfällt der Bonus
const terms = s => String(s || '').split(/[;,\n]/).map(x => norm(x).trim()).filter(x => x.length >= 2);
const longTerms = s => terms(s).filter(x => x.length >= 3);
export const stationText = st => norm([st.name, st.siteName, st.op, st.addr, st.kwi?.name, st.kwi?.city].filter(Boolean).join(' | '));
// Marken als ganze Wörter: „real“ nicht in „Areal“, „dm“ nicht in „Edmund“
const word = (t, h) => { let p = -1; while ((p = h.indexOf(t, p + 1)) >= 0) if (!/[a-z0-9]/.test(h[p - 1] || '') && !/[a-z0-9]/.test(h[p + t.length] || '')) return true; return false; };
export function prefSpec(S) {
  const p = S?.pref || {};
  return { st: longTerms(p.st), raw: String(p.st || '').split(/[;,\n]/).map(x => x.trim()).filter(x => norm(x).trim().length >= 3), nets: longTerms(p.nets), avoid: longTerms(p.avoid), shops: terms(p.shops), food: terms(p.food), fav: (p.fav || []).filter(f => Number.isFinite(f?.lat) && Number.isFinite(f?.lon)) };
}
export const hasFavs = spec => !!(spec.st.length || spec.nets.length || spec.shops.length || spec.food.length || spec.fav.length);
export const isPref = (spec, st) => spec.st.some(t => stationText(st).includes(t)) || spec.fav.some(f => haversine(f, st) <= PREF_NEAR_KM);
export const isFav = (S, st) => (S.pref?.fav || []).some(f => haversine(f, st) <= PREF_NEAR_KM);
export const netOf = (name, st) => netHit({ nets: longTerms(name) }, st);
const netHit = (spec, st) => { const h = norm([st.op, shortOp(st.op) || '', st.isTesla ? 'tesla' : '', /^bp europa/i.test(st.op || '') ? 'aral' : ''].join(' ')); return spec.nets.some(t => t.length > 4 ? h.includes(t) : word(t, h)); };
export function favOf(spec, st, cf = null) { // Gründe, warum ein Standort Favorit ist
  const out = [];
  if (isPref(spec, st)) out.push({ kind: 'station', eur: PREF_EUR.station, text: 'deine Station' });
  if (netHit(spec, st)) out.push({ kind: 'net', eur: PREF_EUR.net, text: `dein Anbieter ${st.isTesla ? 'Tesla' : st.op}` });
  if (spec.shops.length || spec.food.length) {
    const own = norm(`${st.op || ''} ${st.siteName || ''} ${st.name || ''}`), hitOwn = spec.shops.some(t => word(t, own));
    const i = (cf?.items || []).find(x => isOpen(x) !== false && ((x.kat === 's' && spec.shops.some(t => word(t, norm(x.name)))) || (isFood(x) && spec.food.some(t => word(t, norm(x.name))))));
    if (i) out.push({ kind: 'brand', eur: PREF_EUR.brand * near(i.d), text: `${i.name} ${mtr(i.d)}` }); else if (hitOwn) out.push({ kind: 'brand', eur: PREF_EUR.brand * 0.75, text: `${st.siteName || st.op || st.name}` });
  }
  return out;
}
export function prefBonus(spec, { car = null, cf = null } = {}) {
  if (!hasFavs(spec) && !spec.avoid.length) return null;
  const memo = new Map(), cons = (car?.consumption || 17) / 100, e = car?.energyKWh || 40;
  return c => {
    let v = memo.get(c.st.id);
    if (v === undefined) { const l = favOf(spec, c.st, cf?.(c)); v = l.length ? Math.min(PREF_EUR.station, l.reduce((s, x) => s + x.eur, 0)) : spec.avoid.some(t => stationText(c.st).includes(t)) ? PREF_EUR.fallback : 0; memo.set(c.st.id, v); }
    return v > 0 && (c.detourKm || 0) * cons > DETOUR_SHARE * e ? 0 : v;
  };
}
export const FAV_CORRIDOR_KM = MAX_DETOUR_KM / 2; // Favoriten werden bis zu dieser Entfernung von der Route berücksichtigt, alles andere nur im eingestellten Korridor

// ---------- Tarifzeitfenster ----------
// Günstigeres Fenster desselben Angebots nach Ankunft: Ersparnis für die gekaufte Energie, nur wenn die Station dann belegt zugänglich ist
export function cheaperWindow(o, at, { kWh, maxMin = 720, minEur = 1, gate = null, minutes = 30 } = {}) {
  if (!o?.priceAt || !isTimed(o) || !(kWh > 0)) return null;
  const p0 = o.priceAt(at); if (p0 == null) return null;
  const segs = segments(o.priceAt, at, { hours: 24, step: o.kwiRows ? 60 : 15 }); let best = null;
  for (const s of segs.slice(1)) {
    const wait = (s.from - at) / 6e4; if (wait > maxMin) break;
    if (s.energy == null || gate?.(s.from, minutes)?.shut) continue;
    const save = (p0 - s.energy) * kWh; if (save >= minEur && (!best || save > best.save + 0.5)) best = { at: s.from, until: s.to, energy: s.energy, now: p0, save, waitMin: wait };
  }
  return best;
}
// Liegt die Ankunft in einem günstigen Fenster? → { until, next } für den Hinweis „günstig bis …“
export function inCheapWindow(o, at) {
  if (!o?.priceAt || !isTimed(o)) return null;
  const segs = segments(o.priceAt, at, { hours: 24, step: o.kwiRows ? 60 : 15 }).filter(s => s.energy != null); if (segs.length < 2) return null;
  const hi = Math.max(...segs.map(s => s.energy)), p = segs[0].energy; if (hi - p < 0.03 || segs.some(s => s.energy < p - 1e-9)) return null;
  return { until: segs[0].to, energy: p, high: hi };
}
// Abfahrt verschieben: gleiche Stopps, Preise zur verschobenen Ankunft. Nur Vorschlag mit deutlicher Ersparnis; belegte Schließzeiten schließen eine Verschiebung aus
export function shiftDeparture(plan, when, { gate = null, now = new Date(), minEur = 2 } = {}) {
  const S = (plan?.stops || []).filter(s => s.c.offer?.priceAt && isTimed(s.c.offer)); if (!S.length || plan.infeasible) return null;
  const etaOf = s => new Date(+(s.c.eta || when) - (s.c.delayMin || 0) * 6e4 + (s.delayMin || 0) * 6e4); let best = null;
  for (const m of [30, 60, 90, 120, -30, -60]) {
    if (m < 0 && +when + m * 6e4 < +now) continue;
    let save = 0, bad = false;
    for (const s of plan.stops) { const t0 = etaOf(s), t = new Date(+t0 + m * 6e4); if (gate?.(s.c, t, s.cost.minutes)?.shut) { bad = true; break; } const o = s.c.offer; if (!o?.priceAt || !isTimed(o)) continue; const a = o.priceAt(t0), b = o.priceAt(t); if (a == null || b == null) { bad = true; break; } save += (a - b) * (s.cost.bought || s.E); }
    if (!bad && save >= minEur + Math.abs(m) / 60 && (!best || save > best.save + 0.75)) best = { min: m, save, at: new Date(+when + m * 6e4) };
  }
  return best;
}
