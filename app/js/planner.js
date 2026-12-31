// 3.0: Reiseplanung über dem unveränderten Rechenkern (core.planStops). Reine Logik ohne Oberfläche/Netz – Hauptroute und Alternativrouten rechnen identisch.
// Aufgaben: Hin-/Rückplan, Zielladen-Szenarien, Vorlieben (mit Gegenprobe), Belastungsprobe bei ungünstigem Verbrauch, Reisekosten mit Datenstatus, Vergleich der Reiseoptionen.
import { wxProfile, mergeEnergy } from './weather.js';
import { STATUS, USABLE, siteBurden, placeProfile, isSC, MAX_DETOUR_KM, planStops, OPT_MODES, planMetrics, savingPerHour, elevEnergy, elevAt, roundTrip, tempFactor, lossFor, timeRate, priceClass, haversine, STOP_OVERHEAD_MIN, STOP_PENALTY_EUR } from './core.js';
import { tollModel } from './tolls.js';

import { prefSpec, prefBonus, isPref, isFav, stationText as hay, PREF_EUR, PREF_NEAR_KM } from './wish.js';
export { prefSpec, prefBonus, isPref, isFav, PREF_EUR, PREF_NEAR_KM };
// 3.4.7 Ladeprofil: eigene Wahl gilt immer; ohne Wahl ab LONG_KM „Reisekomfort“, darunter „Ausgewogen“. („balanced“ ohne optChosen war der bisherige Standard.)
export const LONG_KM = 300;
export const effMode = (car, routeKm) => { const m = car?.optMode; return m && OPT_MODES[m] && (car.optChosen || m !== 'balanced') ? m : routeKm >= LONG_KM ? 'comfort' : 'balanced'; };
// 3.4.8: Steht trotz Superchargern an der Strecke keiner im Plan, weil eine Einstellung oder fehlende Daten sie ausschließen, wird der Grund genannt – nie stillschweigend.
// Liefert { code, text, act } oder null (Tesla im Plan, kein Stopp nötig, keiner an der Strecke oder normal nach Preis/Zeit unterlegen).
export function superchargerHint(res, S) {
  const p = res?.outPlan; if (res?.mode !== 'route' || !p || (!p.infeasible && !p.stops.length) || (p.stops || []).some(s => s.c.st.isTesla)) return null;
  const all = (res.base || res.cands || []).filter(c => isSC(c.st) && c.cur !== 'ac' && (c.detourKm || 0) <= MAX_DETOUR_KM), n = all.length, h = (code, text, act = null) => ({ code, n, text, act });
  const kwi = (res.sources || []).find(x => /Kilowatt Index/.test(x.name));
  if (S.profile?.tesla === false) return h('konto', 'Supercharger sind ausgeschlossen: Im Zahlungsprofil ist kein Tesla-Konto aktiv.', 'Tesla-Konto einschalten');
  if (kwi && !kwi.ok) return h('daten', 'Tesla-Preise konnten nicht geladen werden – Supercharger fehlen deshalb im Plan.', 'Erneut laden');
  if (!n) return S.car?.minKw > 250 ? h('leistung', `Supercharger sind ausgeschlossen: Die Mindestleistung ist auf ${S.car.minKw} kW eingestellt.`, 'Ab 150 kW zulassen') : null;
  if (S.filt?.term) return h('terminal', 'Supercharger sind ausgeschlossen: Der Filter „nur bestätigtes Kartenterminal“ ist aktiv.', 'Filter ausschalten');
  if (S.tariffMode === 'mine') return h('karten', 'Supercharger sind ausgeschlossen: „nur Stationen mit meinen Ladekarten“ ist aktiv.', 'Alle Tarife zulassen');
  const cur = all.some(c => c.offer), old = all.some(c => c.saved);
  if (!cur && old && S.trip?.saved === false) return h('gespeichert', 'Supercharger sind ausgeschlossen: „Gespeicherte Tesla-Preise nutzen“ ist ausgeschaltet.', 'Tesla-Preise nutzen');
  if (!all.some(c => c.offer && priceClass(c.offer) === 'ok') && res.profile === 'confirmed') return h('bestaetigt', 'Supercharger sind ausgeschlossen: „Nur bestätigte Preise“ ist gewählt, Tesla-Preise sind gespeicherte Werte.', 'Automatisch wählen');
  if (!cur && !old) return h('preis', 'Für die Supercharger an der Strecke liegt kein ausreichend aktueller Tesla-Preis vor – sie bleiben deshalb außen vor. Preis in der Tesla-App prüfen.');
  return null;
}
// 3.7.8: dasselbe für die Ortssuche. Ist der gespeicherte Fahrertarif zu alt für die Rangfolge, fehlt der Supercharger dort zu Recht – aber nie stillschweigend.
// Ändert weder Rangfolge noch Preisstatus; nennt nur den nach Kosten, Zeit und Weg besten Supercharger mit seinem letzten bekannten Preis und Datum.
export function placeSuperchargerHint(res, S) {
  if (res?.mode !== 'place' || S.profile?.tesla === false || (res.recs || []).some(r => isSC(r.c.st))) return null;
  const load = c => siteBurden({ ...c, cost: c.savedCost }, S.car, placeProfile(S.car)), l = (res.cands || []).filter(c => isSC(c.st) && c.cur !== 'ac' && !c.offer && c.saved?.energy != null && c.savedCost && !c.tooFar && USABLE(c)).sort((a, b) => load(a) - load(b)); if (!l.length) return null;
  const c = l[0]; return { c, n: l.length, price: c.saved.energy, eur: c.savedCost.total, min: c.savedCost.minutes, km: c.detourKm, at: c.saved.fetched, days: c.saved.agedDays };
}
const eurT = (v, d = 2) => v.toFixed(d).replace('.', ',');
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
// Preise für die Reiseplanung: (1) aktueller Preis unverändert; (2) nur in der Planung: gespeicherter Fahrertarif mit Zeitstempel (c.saved, von candidate() geliefert, als „veraltet/gespeichert“ geführt);
// (3) assume: Station ohne Preis als Rückfallebene, wenn sonst kein Plan möglich ist – gerechnet mit ASSUMED_EUR, ausgewiesen als „Preis unbekannt“.
export const ASSUMED_EUR = 0.79;
const wrapMemo = new WeakMap(), wrapMemoA = new WeakMap();
export function planCand(c, { saved = true, assume = false } = {}) {
  if (!c || c.offer) return c;
  const m = assume ? wrapMemoA : wrapMemo; if (m.has(c)) { const v = m.get(c); if (v.avail !== c.avail) v.avail = c.avail; /* 3.7.9: nachgeladene Störung/Belegung gilt auch für den gemerkten Eintrag */ if (saved || !v.offer?.aged) return v; }
  let v = c;
  if (saved && c.saved) v = { ...c, offer: c.saved, cost: c.savedCost, payOk: true, useOk: true };
  else if (assume && c.cur && c.st?.maxKw > 0 && !(c.offers || []).some(o => o.payOk === false && o.energy != null)) v = { ...c, offer: { kind: 'assumed', assumed: true, energy: ASSUMED_EUR, session: 0, minute: null, status: STATUS.HINT, payOk: null, why: 'Preis unbekannt – nur als Rechenannahme berücksichtigt, weil sonst kein lückenloser Plan möglich ist', source: 'keine' }, payOk: null, useOk: false, unsure: c.unsure };
  if (saved) m.set(c, v); return v;
}
// 3.1: Ohne Temperaturangabe rechnet die Strecke mit einem gerundeten Monatsmittel (Deutschland) – Annahme, sichtbar und änderbar; sonst wären Winterreichweiten zu optimistisch
export const SEASON_C = [1, 2, 5, 9, 13, 16, 18, 18, 14, 9, 5, 2];
export const seasonTemp = when => SEASON_C[new Date(when || Date.now()).getMonth()];
export const pauseSpec = car => +car?.pauseEveryMin > 0 && +car?.pauseMin > 0 ? { everyMin: +car.pauseEveryMin, min: +car.pauseMin } : null;

// Plant eine Route (Hinfahrt, optional Rückfahrt mit Zielladen-Szenarien, Zielvergleich). Schreibt das Ergebnis in res – wie zuvor finish() – und verändert keine Kandidaten.
export function planRoute(res, S) { planMain(res, S); return planRest(res, S); }
// 3.1: zuerst nur der Plan, der gezeigt wird (Hinfahrt, bei Rückfahrt samt Ziel-Szenarien) …
export function planMain(res, S) {
  res._rest = null;
  res.planRev = (res.planRev || 0) + 1;
  Object.assign(res, { plan: null, planPot: null, backPlan: null, rtSum: null, cmp: null, dest: null, prefInfo: [], stress: null, balNote: null, tradeoff: null, pauseInfo: null, arriveMax: null });
  if (!res.trip || res.mode !== 'route') return res;
  const cur = effMode(S.car, res.routeKm), car = { ...S.car, optMode: cur }, eo = { massKg: car.massKg ?? 1900, regen: (car.regenPct ?? 60) / 100 };
  res.profile = cur; S = { ...S, car };
  if (!res.elev) res.elevBack = null; // 3.9.2: sonst zählte jede Neuplanung ohne Höhenprofil das Wetter der Rückfahrt noch einmal dazu
  if (res.elevSamples && !res.elev) { // elev = null (neue Fahrzeugangaben): Höhen- und Wetterenergie neu aufbauen
    const e = res.elevSamples, end = e[e.length - 1].km;
    res.elev = elevEnergy(e, eo); res.elevBack = elevEnergy(e.slice().reverse().map(p => ({ km: end - p.km, h: p.h })), eo);
  }
  // 3.7: Wetter (Temperatur, Wind relativ zur Fahrtrichtung, Niederschlag) als Zusatzenergie auf derselben Kurve wie das Höhenprofil
  if (res.wx && !res.elev?.wxDone) {
    const o = { car, routeKm: res.routeKm, routeMin: res.routeMin }, a = wxProfile(res.wx, { ...o, prof: res.prof, elevSamples: res.elevSamples }); res.elevRaw = res.elev; res.elev = mergeEnergy(res.elev, a.cum); res.elev.wxDone = true; res.wxInfo = a.info;
    if (res.back) { const P = res.prof?.pts, end = res.prof?.km, E = res.elevSamples, eEnd = E?.[E.length - 1].km, b = wxProfile(res.back.wx || { pts: null }, { ...o, prof: P && { km: end, pts: P.slice().reverse().map(p => ({ ...p, km: end - p.km })) }, elevSamples: E?.slice().reverse().map(p => ({ km: eEnd - p.km, h: p.h })) }); res.elevBack = mergeEnergy(res.elevBack, b.cum); res.wxBack = b.info; }
  }
  const free = l => res.skip?.size ? l.filter(c => !res.skip.has(c.st.id)) : l;
  const spec = prefSpec(S), pref = prefBonus(spec, { car, cf: res.cfOf }), wish = res.wish || null, pause = pauseSpec(car), minPerKm = res.routeKm > 0 && res.routeMin > 0 ? res.routeMin / res.routeKm : 0.6;
  const w0 = { saved: S.trip?.saved !== false }; let w = w0;
  const wrap = l => l.map(c => planCand(c, w)), rp = (f, key) => { if (!f) return null; const memo = (res._prices ||= {})[key] ||= new Map(); return (x, d) => { const q = Math.round(d / 10) * 10, k = x.st.id + '|' + q; let v = memo.get(k); if (v === undefined) memo.set(k, v = f(x, q)); return planCand(v, w); }; }; // Preise zur verschobenen Ankunft in 10-Minuten-Schritten, je Station nur einmal
  // 3.1: Unterwegs nur Schnelllader (DC). AC-Säulen sind keine Autobahnstopps – sie bleiben für das Laden am Ziel und in der Stationsliste.
  const dcOnly = l => { const d = l.filter(c => c.cur === 'dc'); return d.length ? d : l; };
  let cands = dcOnly(wrap(free(res.cands))), backCands = res.back ? dcOnly(wrap(free(res.back.cands))) : null; res.assumed = false; const reOut = rp(res.reprice, 'out'), reBack = rp(res.back?.reprice, 'back');
  const extra = { pref, wish, pause, minPerKm, amen: res.amen };
  // 3.6: Vergleichswert eines Plans einschließlich deiner Favoriten und Komfortwünsche (0 ohne Wünsche) – sonst würde „Sparsam“ sie stillschweigend übergehen
  const adj = p => pref || wish ? (p?.stops || []).reduce((s, x) => s + (wish?.(x.c) || 0) - (pref?.(x.c) || 0), 0) : 0;
  const out = (o = {}, c = car) => planStops(cands, c, res.routeKm, { reprice: reOut, elev: res.elev, ...extra, ...o });
  const back = (soc, o = {}) => planStops(backCands, { ...car, socPct: soc, targetPct: car.reservePct }, res.routeKm, { reprice: reBack, elev: res.elevBack, ...extra, ...o });
  // trip.noStop beruht auf der Grundrechnung ohne Höhenprofil; mit Höhenprofil entscheidet die genauere Bilanz
  let base = out();
  // 3.2: Sicherheitsabstand am Lader (über 10 %) nur dann verringern, wenn sonst gar kein Plan mit bekannten Preisen möglich ist – die Belastungsprobe weist das Risiko aus
  if (base.infeasible && (car.minStopPct ?? 10) > 10) { extra.minPct = 10; const low = out(); if (low.infeasible) delete extra.minPct; else base = low; }
  if (base.infeasible || (res.back && back(Math.min(100, Math.max(S.rt?.soc ?? 80, 80))).infeasible)) { // Rückfallebene: Stationen ohne bekannten Preis zulassen (Kosten bleiben „unbekannt“)
    w = { ...w0, assume: true }; cands = dcOnly(wrap(free(res.cands))); backCands = res.back ? dcOnly(wrap(free(res.back.cands))) : null; res.assumed = true; base = out();
  }
  // 3.5: „Sparsam“ gleich beim ersten Anzeigen gegen die anderen Profile prüfen (Grund: compareModes) – sonst stünde kurz der teurere Plan da
  if (cur === 'price' && !res.back && !base.infeasible && base.stops.length) for (const m of ['balanced', 'comfort', 'time', 'confirmed']) { const o = out({ mode: m }); if (cheaperThan(o, base, adj)) base = o; }
  // 3.7.8: Scheitert der Plan nur am gewünschten Akku am Ziel, wird der höchste erreichbare Wert genannt (5-%-Schritte, höchstens fünf Proberechnungen)
  if (base.infeasible && !res.back) { const t = car.targetPct ?? car.reservePct, L = Array.from({ length: 19 }, (_, i) => 5 + i * 5).filter(v => v < t); let lo = -1, hi = L.length; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (out({}, { ...car, targetPct: L[m] }).infeasible) hi = m; else lo = m; } if (lo >= 0) res.arriveMax = L[lo]; }
  res.planCands = cands;
  res.outPlan = base; const noOut = !base.infeasible && !base.stops.length;
  if (res.back) {
    res.dest = destScenarios(res, S, base, out, back); const d = res.dest.chosen;
    if (d) { res.outPlan = d.out; res.backPlan = d.back; }
    else res.backPlan = back(res.dest.assumedSoc);
  }
  res.plan = noOut && res.outPlan === base ? null : res.outPlan;
  if (res.trip.noStop && res.plan) res.trip = { ...res.trip, noStop: false }; else if (!res.plan) res.trip = { ...res.trip, noStop: true, arrivePct: base.arrivePct };
  const P = res.outPlan, B = res.backPlan;
  if (res.back) res.rtSum = !P.infeasible && !B.infeasible ? roundTrip(P, B, car, { returnSocPct: res.dest.startSoc, destKm: S.rt.destKm || 0, destPrice: res.dest.chosen?.kind === 'no' ? 0 : car.destPrice, homePrice: car.homePrice }) : null;
  res._rest = { adj, out, back, cur, car, P, spec, pause, minPerKm, cands, S };
  if (P && !P.infeasible && res.plan) { res.stress = stressPlan(res.plan, car, res.routeKm, res.elev); res.pauseInfo = pauseInfo(res.plan, pause, minPerKm, res.routeKm); }
  return res;
}
// … danach Zielvergleich, Preis-Hinweis, Belastungsprobe und Wunschstationen (gleiche Daten und Annahmen)
export function planRest(res, S) {
  const R = res._rest; if (!R) return res; const { adj, out, back, cur, car, P, spec, pause, minPerKm, cands } = R; res._rest = null; S = R.S;
  if (res.plan) {
    // 2.14: zum Vergleich der potenziell günstigste Plan ohne Risikoaufschlag für unverbindliche Preise (nur Hinweis)
    const cT = res.dest?.chosen?.kind === 'no' ? { ...car, targetPct: res.dest.chosen.target } : car, pot = out({ riskFree: true }, cT);
    res.planPot = cur === 'balanced' && !pot.infeasible && !P.infeasible && pot.total < P.total - 1 ? pot : null;
  }
  compareModes(res, S, cur, out, back, adj);
  if (res.plan && !res.plan.infeasible) {
    res.stress = stressPlan(res.plan, car, res.routeKm, res.elev);
    res.pauseInfo = pauseInfo(res.plan, pause, minPerKm, res.routeKm);
    res.prefInfo = prefReport(res, spec, cands, out);
  }
  return res;
}

// 2.16: Vergleich der Optimierungsziele unter identischen Bedingungen (gleiche Stationen, Preise, Fahrzeugdaten, Höhenprofil)
function compareModes(res, S, cur, out, back, adj = () => 0) {
  if (!res.plan && !res.backPlan) return;
  const eur = v => v == null ? '–' : eurT(v), car = S.car, d = res.dest?.chosen, cT = d?.kind === 'no' ? { ...car, targetPct: d.target } : car, startB = res.dest?.startSoc;
  res.cmp = ['price', 'balanced', 'comfort', 'time', 'confirmed'].map(m => {
    const o = m === cur ? res.outPlan : out({ mode: m }, cT), soB = d?.kind === 'no' && !o.infeasible ? Math.max(1, o.arrivePct - (res.dest.localPct || 0)) : startB;
    const b = res.back ? (m === cur ? res.backPlan : back(soB, { mode: m })) : null;
    return { mode: m, label: OPT_MODES[m].label, plans: [o, b], ...planMetrics([o, b], (res.routeMin || 0) * (b ? 2 : 1)) };
  });
  const take = (x) => { res.outPlan = x.plans[0]; if (res.plan) res.plan = x.plans[0]; if (res.back) res.backPlan = x.plans[1]; };
  // 2.18: „Zeitoptimiert“ ist per Definition der schnellste Plan – findet das SoC-Raster (2,5 %) einen minimal langsameren Plan, wird der schnellere übernommen
  const tmx = res.cmp.find(x => x.mode === 'time'), quicker = res.cmp.filter(x => x !== tmx && x.feasible && (!tmx.feasible || x.tripMin < tmx.tripMin - 0.5)).sort((a, b) => a.tripMin - b.tripMin || a.cost - b.cost)[0];
  if (tmx && quicker) { Object.assign(tmx, { ...quicker, mode: 'time', label: tmx.label, adoptedFrom: quicker.label }); if (cur === 'time') take(quicker); }
  // 3.5: „Sparsam“ ist per Definition der günstigste Plan. Zeitabhängige Preise kennt die Planung nur näherungsweise: Ein längerer Stopp kann den nächsten in ein teureres Zeitfenster schieben –
  // dann gilt der günstigere Plan (nie mit zusätzlichen unbekannten Preisen oder deutlich weniger bestätigten)
  const prc = res.cmp.find(x => x.mode === 'price'), nUnk = x => x.plans.flatMap(p => p?.stops || []).filter(s => s.c.offer?.assumed).length;
  const full = x => x.cost + x.plans.reduce((s, p) => s + adj(p), 0);
  const cheaper = prc && res.cmp.filter(x => x !== prc && x.feasible && (!prc.feasible || (full(x) < full(prc) - 0.05 && nUnk(x) <= nUnk(prc) && x.confirmedShare >= prc.confirmedShare - 0.10))).sort((a, b) => full(a) - full(b))[0];
  if (cheaper) { Object.assign(prc, { ...cheaper, mode: 'price', label: prc.label, adoptedFrom: cheaper.label }); if (cur === 'price') { take(cheaper); if (res.back && !res.outPlan.infeasible && !res.backPlan.infeasible) res.rtSum = roundTrip(res.outPlan, res.backPlan, car, { returnSocPct: res.dest?.startSoc ?? S.rt.soc ?? 80, destKm: S.rt.destKm || 0, destPrice: d?.kind === 'no' ? 0 : car.destPrice, homePrice: car.homePrice }); } }
  const fast = res.cmp.filter(x => x.feasible).sort((a, b) => a.tripMin - b.tripMin)[0];
  if (fast) for (const x of res.cmp) x.perHour = x.feasible ? savingPerHour(x, fast) : null;
  // 2.17: „Ausgewogen“ darf nur mit nachvollziehbarem Zusatznutzen langsamer UND teurer sein (Nutzen: ≥ 10 Prozentpunkte mehr bestätigte Preise; 3.0: oder ein Wunschstopp/eine gewünschte Pause)
  const bal = res.cmp.find(x => x.mode === 'balanced'), spec = prefSpec(S), prefN = x => x.plans.flatMap(p => p?.stops || []).filter(s => isPref(spec, s.c.st)).length;
  if (cur === 'balanced' && bal?.feasible) {
    const dom = res.cmp.filter(x => x !== bal && x.feasible && x.cost <= bal.cost - 0.5 && x.tripMin <= bal.tripMin + 0.5).sort((a, b) => a.cost - b.cost)[0]; // günstiger und nicht langsamer
    const wish = dom && (prefN(bal) > prefN(dom) || pauseSpec(car));
    if (dom && !wish && bal.confirmedShare < dom.confirmedShare + 0.10) {
      take(dom);
      if (res.back && !res.outPlan.infeasible && !res.backPlan.infeasible) res.rtSum = roundTrip(res.outPlan, res.backPlan, car, { returnSocPct: res.dest?.startSoc ?? S.rt.soc ?? 80, destKm: S.rt.destKm || 0, destPrice: d?.kind === 'no' ? 0 : car.destPrice, homePrice: car.homePrice });
      res.balNote = `Der ausgewogene Plan wäre teurer und nicht schneller gewesen als „${dom.label}“ ohne nennenswert mehr bestätigte Preise – daher wird „${dom.label}“ verwendet.`;
      Object.assign(bal, { ...dom, mode: 'balanced', label: bal.label, replacedBy: dom.label }); // Vergleichstabelle zeigt unter „Ausgewogen“ den tatsächlich gewählten Plan
    } else if (dom) res.balNote = wish ? `„Ausgewogen“ berücksichtigt deine Wunschstation bzw. Pause; „${dom.label}“ wäre ${eur(bal.cost - dom.cost)} € günstiger und nicht langsamer.` : `„Ausgewogen“ ist teurer und nicht schneller als „${dom.label}“, nutzt aber ${Math.round((bal.confirmedShare - dom.confirmedShare) * 100)} Prozentpunkte mehr bestätigte Preise.`;
  }
  // Reisekomfort: tatsächlichen Preis- und Zeitunterschied zu „Sparsam“ benennen
  const com = res.cmp.find(x => x.mode === 'comfort'), pr = res.cmp.find(x => x.mode === 'price');
  if (cur === 'comfort' && com?.feasible && pr?.feasible && com.cost - pr.cost >= 1) { const d = Math.round(pr.tripMin - com.tripMin); res.balNote = `„Sparsam“ wäre ${eur(com.cost - pr.cost)} € günstiger${d > 0 ? ` und ${d} min länger unterwegs` : d < 0 ? ` und ${-d} min kürzer unterwegs` : ' bei gleicher Reisezeit'}.`; }
  const best = res.cmp.filter(x => x.feasible && x.perHour != null && x.perHour >= 10).sort((a, b) => b.perHour - a.perHour)[0];
  res.tradeoff = best ? `${best.label}: ${eur(fast.cost - best.cost)} € günstiger für ${Math.round(best.tripMin - fast.tripMin)} min mehr (${eur(best.perHour)} € je Stunde).` : null;
}

const unkN = p => (p?.stops || []).filter(s => s.c.offer?.assumed).length, okShare = p => planMetrics([p], 0).confirmedShare;
export const cheaperThan = (a, b, adj = () => 0) => !a.infeasible && a.total + adj(a) < b.total + adj(b) - 0.05 && unkN(a) <= unkN(b) && okShare(a) >= okShare(b) - 0.10;
const consOf = car => car.consumption * tempFactor(car.tempC) / 100;
const effort = (p, car) => p.infeasible ? Infinity : p.total + (p.minutes + p.stops.length * STOP_OVERHEAD_MIN) * timeRate(car) + p.stops.length * STOP_PENALTY_EUR;
// Laden am Ziel. rt.dest: 'soc' = Akkustand bei Rückfahrt fest vorgegeben · 'yes' = Laden möglich · 'no' = nicht möglich · 'unk' = unbekannt → beide Szenarien, geplant wird das ohne Ladezusage
export function destScenarios(res, S, base, out, back) {
  const car = S.car, rt = S.rt || {}, mode = ['soc', 'yes', 'no', 'unk'].includes(rt.dest) ? rt.dest : 'unk', cap = car.capacityKWh, cons = consOf(car), localPct0 = (+rt.destKm || 0) * cons / cap * 100, want = Math.min(100, Math.max(10, rt.soc ?? 80));
  const tm = planMetrics([base], res.routeMin || 0).tripMin, stayH = res.back.when ? Math.max(0, (new Date(res.back.when) - new Date(res.when) - tm * 6e4) / 36e5) : null, localPct = localPct0 + (+rt.idlePct > 0 && stayH ? +rt.idlePct * stayH / 24 : 0), kw = +rt.kw > 0 ? +rt.kw : null, cur = kw && kw > 22 ? 'dc' : 'ac', loss = 1 - lossFor(car, cur) / 100;
  const D = { mode, stayH, kw, want, localPct, assumedSoc: want, startSoc: want, yes: null, no: null, chosen: null };
  if (base.infeasible) return D;
  if (mode !== 'no') { // Laden am Ziel: normale Zielreserve auf der Hinfahrt, danach auf Wunsch-SoC (begrenzt durch Leistung × Standzeit, falls angegeben)
    const arr = base.arrivePct - localPct, needKWh = Math.max(0, (want - arr) / 100 * cap); let soc = want, limited = false;
    if (mode !== 'soc' && kw && stayH != null) { const maxPct = arr + Math.min(kw, cur === 'ac' ? car.acMaxKw || 11 : kw) * stayH * loss / cap * 100; if (maxPct < want) { soc = Math.max(1, maxPct); limited = true; } }
    const b = back(soc), paid = Math.max(0, (soc - arr) / 100 * cap) / loss;
    D.yes = { kind: mode === 'soc' ? 'soc' : 'yes', out: base, back: b, startSoc: soc, limited, kWh: paid * loss, paidKWh: paid, minKW: stayH > 0 ? needKWh / loss / stayH : null, cost: paid <= 0.05 ? 0 : car.destPrice != null && car.destPrice !== '' ? paid * +car.destPrice : null, feasible: !b.infeasible, enRoute: base.total + (b.total || 0), minutes: base.minutes + (b.minutes || 0), stops: base.stops.length + b.stops.length };
  }
  if (mode === 'no' || mode === 'unk') { // ohne Laden am Ziel: Hinfahrt lädt so viel mehr, dass die Rückfahrt (ab Ankunfts-SoC) insgesamt am günstigsten ist
    const t0 = car.targetPct ?? car.reservePct; let bestN = null;
    for (const T of [...new Set([t0, 30, 45, 60, 75].map(x => Math.max(t0, x)))]) {
      const o = T === t0 ? base : out({}, { ...car, targetPct: T }); if (o.infeasible) continue;
      const s = o.arrivePct - localPct; if (s < (car.minStopPct ?? 10)) continue; const b = back(s); if (b.infeasible) continue;
      const e = effort(o, car) + effort(b, car); if (!bestN || e < bestN.e - 0.01) bestN = { e, o, b, T, s };
    }
    if (bestN) D.no = { kind: 'no', out: bestN.o, back: bestN.b, target: bestN.T, startSoc: bestN.s, kWh: 0, paidKWh: 0, cost: 0, feasible: true, enRoute: bestN.o.total + bestN.b.total, minutes: bestN.o.minutes + bestN.b.minutes, stops: bestN.o.stops.length + bestN.b.stops.length };
  }
  if (D.yes && D.no && D.yes.feasible) { // bis zu welchem Preis lohnt Zielladen? (nur Ladekosten; Zeitvorteil getrennt)
    const save = D.no.enRoute - D.yes.enRoute; D.breakEven = D.yes.paidKWh > 1 ? save / D.yes.paidKWh : null; D.saveMin = D.no.minutes - D.yes.minutes + (D.no.stops - D.yes.stops) * STOP_OVERHEAD_MIN; D.saveEUR = D.yes.cost == null ? null : save - D.yes.cost;
  }
  D.chosen = mode === 'yes' || mode === 'soc' ? D.yes : mode === 'no' ? D.no : D.no || D.yes; D.onlyWithCharge = mode === 'unk' && !D.no && !!D.yes?.feasible;
  if (D.chosen) D.startSoc = D.assumedSoc = D.chosen.startSoc;
  return D;
}

// Belastungsprobe: gleicher Plan (gleiche Abfahrts-Akkustände), aber höherer Verbrauch. Zeigt, ob der Plan bei ungünstigen Bedingungen trägt.
export function stressPlan(plan, car, routeKm, elev) {
  const cons = consOf(car), hi = +car.consHi > car.consumption ? +car.consHi * tempFactor(car.tempC) / 100 : cons * 1.12, cap = car.capacityKWh;
  const legs = []; let soc = car.socPct, km = 0, half = 0;
  for (const s of [...plan.stops, null]) {
    const k = s ? s.c.kmAlong : routeKm, h = s ? (s.c.detourKm || 0) / 2 : 0, arr = soc - ((k - km + half + h) * hi + elevAt(elev, k) - elevAt(elev, km)) / cap * 100;
    legs.push({ to: s ? s.c.st.id : null, arrivePct: arr, depNeed: soc + Math.max(0, (car.minStopPct ?? 10) - arr) }); soc = s ? Math.max(s.departPct, arr) : arr; km = k; half = h;
  }
  const min = legs.reduce((a, l) => l.arrivePct < a.arrivePct ? l : a), lim = car.minStopPct ?? 10;
  return { consPer100: hi * 100, given: +car.consHi > car.consumption, legs, minPct: min.arrivePct, minAt: legs.indexOf(min), arrivePct: legs[legs.length - 1].arrivePct, ok: min.arrivePct >= Math.min(5, lim) - 1e-6, state: min.arrivePct < 0 ? 'fail' : min.arrivePct < Math.min(5, lim) ? 'risk' : min.arrivePct < lim ? 'tight' : 'ok' };
}
export function pauseInfo(plan, pause, minPerKm, routeKm) {
  if (!pause) return null; const want = Math.floor(routeKm * minPerKm / pause.everyMin - 0.15); let km = 0, covered = 0, credit = 0;
  for (const s of plan.stops) { if ((s.c.kmAlong - km) * minPerKm >= pause.everyMin * 0.6) { covered++; credit += Math.min(s.cost.minutes, pause.min); } km = s.c.kmAlong; }
  return { want: Math.max(0, want), covered: Math.min(covered, Math.max(want, covered)), creditMin: credit, everyMin: pause.everyMin, min: pause.min };
}
// Wunschstationen: genutzt? Sonst Gegenprobe mit Pflichtstopp → erreichbar/Mehrkosten – nachvollziehbar statt stillschweigend ignoriert
export function prefReport(res, spec, cands, out) {
  const rep = [], P = res.plan, base = planMetrics([P], res.routeMin || 0);
  const wishes = [...spec.st.map((t, i) => ({ label: spec.raw?.[i] || t, hit: st => hay(st).includes(t), text: true })), ...spec.fav.map(f => ({ label: f.name || 'gemerkte Station', hit: st => haversine(f, st) <= PREF_NEAR_KM }))].slice(0, 4);
  for (const w of wishes) {
    const used = P.stops.findIndex(s => w.hit(s.c.st)); if (used >= 0) { rep.push({ label: w.label, state: 'used', index: used + 1 }); continue; }
    const all = (res.base || res.cands).filter(c => w.hit(c.st)); if (!all.length) { if (w.text) rep.push({ label: w.label, state: 'absent' }); continue; }
    if (all.every(c => res.skip?.has(c.st.id))) { rep.push({ label: w.label, state: 'skipped' }); continue; }
    const ok = cands.filter(c => w.hit(c.st) && c.offer && c.payOk !== false); if (!ok.length) { rep.push({ label: w.label, state: 'noprice' }); continue; }
    const tries = ok.sort((a, b) => (a.cost?.total ?? 99) - (b.cost?.total ?? 99)).slice(0, 2).map(c => ({ c, p: out({ mustId: c.st.id }) })).filter(x => !x.p.infeasible && x.p.stops.length).map(x => ({ ...x, m: planMetrics([x.p], res.routeMin || 0) })).sort((a, b) => a.m.cost - b.m.cost);
    if (!tries.length) { rep.push({ label: w.label, state: 'unreachable', km: ok[0].kmAlong, arrivePct: ok[0].socArrive ?? null }); continue; }
    rep.push({ label: w.label, state: 'worse', dCost: tries[0].m.cost - base.cost, dMin: tries[0].m.tripMin - base.tripMin, id: tries[0].c.st.id });
  }
  return rep;
}

// ---------- Reisekosten mit Datenstatus ----------
// status: ok = aktuell verifiziert · saved = gespeichert/unverbindlich (mit Stand) · user = von dir angegeben · model = geschätzt · have = vorhanden · unk = unbekannt
export const DSTAT = { ok: 'aktuell verifiziert', saved: 'gespeichert, unverbindlich', user: 'deine Angabe', model: 'geschätzt', have: 'bereits vorhanden', unk: 'unbekannt' };
const CLS = { ok: 'ok', own: 'user', hint: 'saved', cap: 'saved', old: 'saved', unk: 'unk' }, RANK = ['ok', 'user', 'model', 'saved', 'unk'];
export const planStatus = plans => plans.flatMap(p => p?.stops || []).map(s => CLS[priceClass(s.c.offer)] || 'unk').sort((a, b) => RANK.indexOf(b) - RANK.indexOf(a))[0] || 'ok';
const agedText = p => { const d = p.stops.filter(s => s.c.offer.aged).map(s => +new Date(s.c.offer.fetched || 0)).filter(x => x > 0).sort((x, y) => x - y)[0]; return d ? ` · enthält gespeicherte Tesla-Preise (ältester Stand ${new Date(d).toLocaleDateString('de-DE')}, vor dem Laden in der Tesla-App prüfen)` : ''; };
export function tollsFor(res, S, fx, parseToll) {
  const u = res.isAlt ? null : parseToll(S.toll, fx), user = u && !u.missing.length && Number.isFinite(u.eur) ? u : null;
  return { ...tollModel({ segments: res.segments, prof: res.prof, when: res.when, backWhen: res.back?.when || null, have: S.trip?.vig || {}, fx, user }), inputError: u && !user ? (u.missing || []).join(', ') : null };
}
export function tripCosts(res, S, plans = [res.outPlan, res.backPlan]) {
  let assumed = 0; const items = [], add = (key, label, lo, hi, status, why = '', src = null) => items.push({ key, label, lo, hi, status, why, src }), [o, b] = plans, rt = !!res.back, D = res.dest;
  if (!o || o.infeasible || (rt && (!b || b.infeasible))) return { feasible: false, items, lo: null, hi: null, mid: null, unknown: ['Ladeplan'], complete: false };
  const unkN = p => p.stops.filter(s => s.c.offer.assumed).length, chg = (key, label, p) => { // Stopps ohne bekannten Preis: bekannte Teilkosten + „unbekannt“, nie als Summe behauptet
    const u = unkN(p), known = p.stops.filter(s => !s.c.offer.assumed).reduce((a, s) => a + s.cost.total, 0), st = planStatus([{ stops: p.stops.filter(s => !s.c.offer.assumed) }]), why = `${p.stops.length} Stopp(s), ${eurT(p.energy?.paidKWh || 0, 1)} kWh bezahlt inkl. Ladeverlusten und Umwegen${agedText(p)}`;
    add(key, label, known, known, u === p.stops.length && u ? 'unk' : st, why); if (u) { assumed += p.stops.filter(s => s.c.offer.assumed).reduce((a, s) => a + s.cost.total, 0); if (u === p.stops.length) items.pop(); add(key + 'U', `${label}: ${u} Stopp(s) ohne bekannten Preis`, null, null, 'unk', `Rechenannahme ${eurT(ASSUMED_EUR)} €/kWh ≈ ${eurT(p.stops.filter(s => s.c.offer.assumed).reduce((a, s) => a + s.cost.total, 0))} € – nicht in der Summe`); } };
  chg('chOut', rt ? 'Laden unterwegs – Hinfahrt' : 'Laden unterwegs', o);
  if (rt) {
    chg('chBack', 'Laden unterwegs – Rückfahrt', b);
    const y = D?.chosen; if (y && y.kind !== 'no' && y.paidKWh > 0.05) add('dest', 'Laden am Ziel', y.cost, y.cost, y.cost == null ? 'unk' : 'user', `${eurT(y.paidKWh, 1)} kWh${y.cost == null ? ' – Preis unbekannt' : ''}`);
    const pk = S.rt?.park; if (D?.stayH > 0) add('park', 'Parken am Ziel', pk ?? null, pk ?? null, pk == null ? 'unk' : 'user', `Aufenthalt ≈ ${Math.round(D.stayH)} h${pk == null ? ' – Betrag nicht angegeben (0 eintragen, wenn kostenlos)' : ''}`);
  }
  for (const t of res.tolls?.items || []) items.push(t);
  if (+S.trip?.other > 0) add('other', 'Sonstige Reisekosten', +S.trip.other, +S.trip.other, 'user');
  const k = items.filter(x => x.hi != null), lo = k.reduce((a, x) => a + x.lo, 0), hi = k.reduce((a, x) => a + x.hi, 0), unknown = items.filter(x => x.hi == null).map(x => x.label);
  return { feasible: true, items, lo, hi, mid: (lo + hi) / 2, assumed, rank: (lo + hi) / 2 + assumed, unknown, complete: !unknown.length };
}
// Reiseoptionen: jede Route × jedes Optimierungsziel mit eigener Energie-, Zeit- und Kostenrechnung → schnellste, günstigste, ausgewogene Option
export function tripOptions(routes, S) {
  const rate = timeRate(S.car), all = [];
  for (const r of routes) {
    const rows = r.cmp?.length ? r.cmp : [{ mode: r.profile || effMode(S.car, r.routeKm), label: 'Ohne Ladestopp', plans: [r.outPlan, r.backPlan], ...planMetrics([r.outPlan, r.backPlan], (r.routeMin || 0) * (r.back ? 2 : 1)) }];
    for (const x of rows) { if (!x.feasible) continue; const c = tripCosts(r, S, x.plans); if (!c.feasible) continue; const credit = pauseSpec(S.car) ? x.plans.filter(Boolean).reduce((a, p) => a + (pauseInfo(p, pauseSpec(S.car), (r.routeMin || 0) / r.routeKm, r.routeKm)?.creditMin || 0), 0) : 0;
      all.push({ route: r, mode: x.mode, label: x.label, plans: x.plans, min: x.tripMin, chargeMin: x.chargeMin, stops: x.stops, km: r.routeKm * (r.back ? 2 : 1) + x.detourKm, charge: x.cost, cost: c, eff: c.rank + Math.max(0, x.tripMin - credit) * rate, confirmed: x.confirmedShare }); }
  }
  if (!all.length) return { all, fastest: null, cheapest: null, balanced: null };
  const min = (f, tie) => all.reduce((a, b) => f(b) < f(a) - 0.05 || (Math.abs(f(b) - f(a)) <= 0.05 && tie(b) < tie(a)) ? b : a);
  // „günstigste“ nie aufgrund unbekannter Ladepreise: zuerst Varianten mit durchgehend bekannten Preisen, sonst Vergleich einschließlich Rechenannahme
  const known = all.filter(x => !x.cost.assumed), cheapest = (known.length ? known : all).reduce((a, b) => b.cost.rank < a.cost.rank - 0.05 || (Math.abs(b.cost.rank - a.cost.rank) <= 0.05 && b.min < a.min) ? b : a);
  // „ausgewogen“ je Route = der tatsächlich gewählte Plan bzw. das Ziel „Ausgewogen“; Wunschstopps bleiben so erhalten
  const chosen = all.filter(x => x.plans[0] === x.route.outPlan || x.mode === (x.route.profile || effMode(S.car, x.route.routeKm))), balPool = chosen.length ? chosen : all;
  return { all, fastest: min(x => x.min, x => x.cost.mid), cheapest,  balanced: balPool.reduce((a, b) => b.eff < a.eff - 0.05 ? b : a), comparable: new Set(all.map(x => x.cost.unknown.filter(u => !/Parken|Ziel/.test(u)).join('|'))).size === 1 };
}
