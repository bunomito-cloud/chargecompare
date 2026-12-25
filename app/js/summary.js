// 2.20: Entscheidungszusammenfassung als normaler Text (Tesla-Modus, Sprachassistenten, Barrierefreiheit).
// Keine eigene Preis- oder Kostenlogik: alle Werte stammen aus den bereits berechneten Kandidaten (candidate/costOf/recommend).
import { routeLabel } from './routes.js';
import { PCLASS, priceClass, isSC, RANKABLE, USABLE, stationTz, timeAt, TIME_EUR_PER_MIN, planMetrics } from './core.js';

const eur = (v, d = 2) => (v == null || !isFinite(v) ? '–' : v.toFixed(d).replace('.', ','));
const km = v => (v == null || !isFinite(v) ? '–' : v < 10 ? v.toFixed(1).replace('.', ',') : String(Math.round(v)));
const hm = min => { if (min == null || !isFinite(min)) return '–'; const m = Math.round(min); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`; };
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const dDE = d => (d ? new Date(d).toLocaleDateString('de-DE') : null);
const DRIVE_KMH = 72; // wie Planer/Empfehlung: Umweg mit ~72 km/h (1,2 km/min)

// Station eindeutig benennen: Standortname + Betreiber + Adresse (keine reinen „Ladesäule 1“)
export function stationName(st) {
  const site = st.siteName && !/^lade/i.test(st.siteName) ? st.siteName.replace(/\s*(tesla\s*)?supercharger\s*/ig, ' ').trim() : '';
  const op = st.op || st.name || 'Ladestation';
  const street = String(st.addr || '').split(',')[0].trim();
  if (st.isTesla && isSC(st)) return `Tesla Supercharger ${site || street || ''}`.trim();
  // eindeutig: Standortname bzw. Betreiber plus Straße (mehrere Stationen desselben Betreibers unterscheidbar)
  return site ? `${site} (${op})${street && !site.includes(street) ? `, ${street}` : ''}` : street && !op.includes(street) ? `${op}, ${street}` : op;
}

// vergleichbare, empfehlbare Kandidaten (gleiche Kriterien wie die Empfehlung)
export function comparable(res) {
  return (res?.cands || []).filter(c => c.offer && c.cost && RANKABLE(c.offer.status) && c.payOk !== false && c.useOk !== false && !c.unsure && !c.restricted && !c.tooFar && USABLE(c) && c.reachable !== false);
}

// alle entscheidungsrelevanten Fakten einer Station (nur aus vorhandenen Berechnungen)
export function stationFacts(c, res, S) {
  if (!c) return null;
  const o = c.offer, cost = c.cost, mode = res?.mode || 'place', energy = S?.car?.energyKWh;
  const pool = comparable(res), others = pool.filter(x => x !== c && x.st.id !== c.st.id).sort((a, b) => a.cost.total - b.cost.total);
  const okOthers = others.filter(x => priceClass(x.offer) === 'ok');
  const ref = okOthers[0] || others[0] || null; // beste vergleichbare Alternative (bevorzugt bestätigt)
  const detour = c.detourKm ?? null, driveMin = detour != null ? detour / DRIVE_KMH * 60 : null;
  const tz = stationTz(c.st), k = o ? priceClass(o) : 'unk';
  const later = o?.ahead && o.ahead.energy < (o.energyHi ?? o.energy) - 1e-9 ? o.ahead : null;
  const next = o?.next && o.next.energy != null && Math.abs(o.next.energy - o.energy) > 1e-9 ? o.next : null;
  return {
    id: c.st.id, name: stationName(c.st), operator: c.st.op || '', address: c.st.addr || '', lat: c.st.nav?.lat ?? c.st.lat, lon: c.st.nav?.lon ?? c.st.lon,
    tesla: !!(c.st.isTesla && isSC(c.st)), current: c.cur, maxKw: c.st.maxKw || null,
    distanceKm: mode==='route' ? (c.kmAlong ?? null) : (c.roadKm ?? c.dist ?? null), distanceKind: mode==='route' ? 'Streckenkilometer' : c.roadKm != null ? 'Straße' : 'Luftlinie',
    detourKm: detour, detourKind: mode === 'place' ? 'Hin- und Rückfahrt ab Startpunkt' : 'Zusatzweg ab Route', detourExact: !!(c.detourExact || c.detourDir),
    driveMin, chargeMin: cost?.minutes ?? null, usableKWh: energy ?? null, boughtKWh: cost?.bought ?? null, precondKWh: cost?.preKWh || 0, precond: !!c.precond,
    total: cost?.total ?? null, perUsableKWh: cost && energy ? cost.total / energy : null, timeFee: cost?.timeFee || 0, session: cost?.session || 0,
    energyPrice: o ? (o.energyHi ?? o.energy) : null, priceClass: k, priceClassText: PCLASS[k], userEntry: !!o?.userEntry,
    status: o?.status || 'UNBEKANNT', source: o?.source || null, tariffChanged: dDE(o?.updated), sourceFetched: dDE(o?.fetched), validUntil: o?.validUntil ? dDE(o.validUntil) : null,
    payText: o?.payText || null, payOk: c.payOk ?? null, access: c.access?.text || 'unbekannt', accessCls: c.access?.cls || 'unknown',
    openingHours: c.st.oh || null, site: c.st.siteName || null,
    savingVsRef: ref && cost ? ref.cost.total - cost.total : null, refName: ref ? stationName(ref.st) : null, refClass: ref ? PCLASS[priceClass(ref.offer)] : null,
    later: later ? { at: timeAt(later.at, tz), energy: later.energy, saving: cost ? ((o.energyHi ?? o.energy) - later.energy) * (cost.bought || energy || 0) : null } : null,
    change: next ? { at: timeAt(next.at, tz), energy: next.energy } : null,
    feesUnknown: !!o?.feesUnknown, avail: c.avail?.kind || 'unk',
  };
}

// ein Satz je Station (für Vorlesen): Entfernung, Kosten, Ersparnis, Preisqualität, Zeitfenster
export function factsSentence(f) {
  if (!f) return '';
  const ccLocationText = f.distanceKm == null ? f.name+'.' : f.distanceKind==='Streckenkilometer' ? f.name+' bei Streckenkilometer '+km(f.distanceKm)+'.' : f.name+' ist '+km(f.distanceKm)+' km entfernt ('+f.distanceKind+').';
  if (f.total == null) return ccLocationText+' Preis unbekannt.';
  const parts = [ccLocationText,
    `Für ${eur(f.usableKWh, 0)} kWh nutzbare Energie betragen die geschätzten Gesamtkosten ${f.detourKind === 'Hin- und Rückfahrt ab Startpunkt' ? 'einschließlich Hin- und Rückfahrt' : 'einschließlich Zusatzweg'} ${eur(f.total)} €, das sind ${eur(f.perUsableKWh)} € je nutzbarer kWh.`];
  if (f.savingVsRef != null && f.refName) parts.push(f.savingVsRef >= 0.005 ? `Die Ersparnis gegenüber ${f.refName} (${f.refClass}) beträgt ${eur(f.savingVsRef)} €.` : `${f.refName} (${f.refClass}) ist ${eur(-f.savingVsRef)} € günstiger.`);
  parts.push(f.priceClass === 'ok' ? 'Der Preis ist bestätigt.' : f.priceClass === 'own' ? 'Der Preis stammt aus deiner eigenen Ablesung und ist nicht offiziell bestätigt.' : `Der Preis ist ${f.priceClassText === 'Obergrenze' ? 'eine Obergrenze' : f.priceClassText}.`);
  if (f.later) parts.push(`Ab ${f.later.at} gilt voraussichtlich ein günstigerer Tarif von ${eur(f.later.energy)} € je kWh.`);
  return parts.join(' ');
}

// Antworten auf die Leitfragen (null = nicht beantwortbar, mit Grund)
export function decisionSummary(res, S, advice = null) {
  if (!res) return null;
  const pool = comparable(res).sort((a, b) => a.cost.total - b.cost.total), facts = c => stationFacts(c, res, S);
  // Die Hauptempfehlung kommt ausschließlich aus der bereits berechneten Auswahl.
  // Eine separate Preisrangfolge ist nur der ausdrücklich gekennzeichnete Einzelvergleich.
  const recs = res.recs || [];
  const route = res.mode === 'route';
  const cheapRec = !route && recs.find(r => r.key === 'cheap'), primary = !route && (recs.find(r => r.key === 'best') || cheapRec);
  const best = primary && pool.includes(primary.c) ? primary.c : null;
  const potential = !route && recs.find(r => r.key === 'potential' && pool.includes(r.c));
  const plan = route && res.plan && !res.plan.infeasible ? res.plan : null;
  const planned = plan ? plan.stops || [] : [];
  const noStop = route && (res.trip?.noStop === true || (plan && !planned.length));
  const routeMinutes = route && Number.isFinite(res.routeMin) ? res.routeMin : null;
  const tripMinutes = routeMinutes == null ? null : noStop ? routeMinutes : plan ? planMetrics([plan], routeMinutes).tripMin : null;
  const departureMs = route && res.when != null ? +new Date(res.when) : NaN;
  const departure = Number.isFinite(departureMs) ? new Date(departureMs).toISOString() : null;
  const arrival = departure && Number.isFinite(tripMinutes) ? new Date(departureMs + tripMinutes * 60000).toISOString() : null;
  const routeText = dt => new Date(dt).toLocaleString('de-DE', {dateStyle:'short',timeStyle:'short'});
  const tripInfo = {
    from: res.pts?.[0]?.short || res.pts?.[0]?.name || null,
    to: res.pts?.[res.pts.length - 1]?.short || res.pts?.[res.pts.length - 1]?.name || null,
    departure, arrival, durationMinutesEstimate: Number.isFinite(tripMinutes) ? tripMinutes : null,
    costs: res.costs?.feasible ? { knownLowEUR: res.costs.lo, knownHighEUR: res.costs.hi, complete: res.costs.complete, unknown: res.costs.unknown, items: res.costs.items.map(({ key, label, lo, hi, status }) => ({ key, label, lo, hi, status })) } : null,
    routeAlternative: (({ km, min, deltaKm, deltaMin }) => ({ km, min, deltaKm, deltaMin }))(altRouteInfo(res) || {}), startSocPct: res.trip ? S?.car?.socPct ?? null : null,
    chargedKWh: noStop ? 0 : plan ? plan.energy?.chargedKWh ?? null : null,
    paidKWh: noStop ? 0 : plan ? plan.energy?.paidKWh ?? null : null
  };
  const quality = c => PCLASS[priceClass(c.offer)];
  const sc = pool.filter(c => c.st.isTesla && isSC(c.st)).sort((a, b) => a.cost.total - b.cost.total)[0] || null;
  const mine = pool.filter(c => c.offer.kind === 'contract' || c.offer.mine).sort((a, b) => a.cost.total - b.cost.total)[0] || null;
  const adhoc = pool.filter(c => c.offer.kind === 'adhoc').sort((a, b) => a.cost.total - b.cost.total)[0] || null;
  const later = pool.filter(c => c.offer.ahead && c.offer.ahead.energy < (c.offer.energyHi ?? c.offer.energy) - 0.005).map(c => ({ c, f: facts(c) })).filter(x => x.f.later?.saving > 0.5).sort((a, b) => b.f.later.saving - a.f.later.saving)[0] || null;
  // Kompromiss: wie Modus „Ausgewogen“ – Kosten + Zeitwert (0,25 €/min für Lade- und Umwegzeit)
  const tv = c => c.cost.total + ((c.cost.minutes || 0) + (c.detourKm || 0) / DRIVE_KMH * 60) * TIME_EUR_PER_MIN;
  const balanced = [...pool].sort((a, b) => tv(a) - tv(b))[0] || null;
  const A = [];
  if (route) {
    if (noStop) A.push({ q: 'Welcher Ladeplan ist möglich?', a: 'Kein Ladestopp nötig laut aktueller Planung.' });
    else if (!res.trip && !res.plan) A.push({ q: 'Welcher Ladeplan ist möglich?', a: 'Für den Ladeplan den Akkustand angeben. Einzelpreise sind keine Fahrtempfehlung.' });
    else if (!plan) A.push({ q: 'Welcher Ladeplan ist möglich?', a: 'Kein vollständiger Ladeplan verfügbar. Einzelpreise sind keine Fahrtempfehlung.' });
    else {
      A.push({ q: 'Welcher Ladeplan ist möglich?', a: `${planned.length} ${planned.length === 1 ? 'Ladestopp' : 'Ladestopps'}, geschätzte Ladekosten ${eur(plan.total)} €; Ankunft ca. ${eur(plan.arrivePct, 0)} %.` });
      planned.forEach((p, i) => A.push({ q: `Ladestopp ${i + 1} von ${planned.length}`, a: `${stationName(p.c.st)}, ${p.c.st.addr || 'Adresse nicht gemeldet'}, Ankunft ca. ${eur(p.arrivePct, 0)} %, ${eur(p.E, 1)} kWh laden bis ca. ${eur(p.departPct, 0)} %, geschätzte Ladezeit ${hm(p.cost.minutes)}, Kosten ${eur(p.cost.total)} €, Preis ${quality(p.c)}.${stopExtra(advice, i)}` }));
    }
    { const ai = altRouteInfo(res); if (ai) A.push({ q: 'Alternative Straßenroute', a: ai.text }); }
    { const c = res.costs; if (c?.feasible) A.push({ q: res.back ? 'Was kostet die Reise hin und zurück?' : 'Was kostet die Reise?', a: `${c.complete ? 'Etwa' : 'Mindestens'} ${c.hi - c.lo < 1 ? eur(c.mid) : `${eur(c.lo, 0)} bis ${eur(c.hi, 0)}`} € einschließlich Laden${(res.tolls?.items || []).length ? ', Maut und Vignetten (geschätzt)' : ''}.${c.complete ? '' : ` Nicht enthalten, weil unbekannt: ${c.unknown.join(', ')}.`}` }); }
    for (const r of (res.optSet?.routes || []).filter(x => x !== res)) { const c = r.costs, o = r.outPlan, l = routeLabel(r, res.optSet.routes.filter(x => x !== r)) || 'Andere Straßenroute'; if (!c?.feasible || !o || !res.costs?.feasible) { A.push({ q: `Alternative Straßenroute ${l}`, a: 'Kein lückenloser Ladeplan auf dieser Route.' }); continue; }
      const m = planMetrics([r.outPlan, r.backPlan], r.routeMin * (r.back ? 2 : 1)).tripMin - planMetrics([res.outPlan, res.backPlan], res.routeMin * (res.back ? 2 : 1)).tripMin, d = c.mid - res.costs.mid;
      A.push({ q: `Alternative Straßenroute ${l}`, a: `${Math.round(r.routeKm)} km, eigener Ladeplan mit ${o.stops.length} Ladestopps auf der Hinfahrt; ${Math.abs(m) < 1 ? 'gleich schnell' : `${hm(Math.abs(m))} ${m > 0 ? 'langsamer' : 'schneller'}`} und ${Math.abs(d) < 0.5 ? 'etwa gleich teuer' : `etwa ${eur(Math.abs(d), 0)} € ${d > 0 ? 'teurer' : 'günstiger'}`}${r.back ? ' (hin und zurück)' : ''}.` }); }
    if (departure && arrival) A.push({ q: 'Abfahrt und voraussichtliche Ankunft', a: `Abfahrt ${routeText(departure)}, Ankunft ca. ${routeText(arrival)} (Gerätezeit), ${hm(tripMinutes)} einschließlich eingeplanter Ladestopps. Keine Live-Verkehrs- oder Belegungsgarantie.` });
    if (tripInfo.chargedKWh != null) A.push({ q: 'Energie unterwegs', a: `${eur(tripInfo.chargedKWh, 1)} kWh in den Akku laden, ${eur(tripInfo.paidKWh, 1)} kWh bezahlt.` });
    A.push({ q: 'Einzelvergleich (keine Ladeplanung)', a: 'Die Tabelle vergleicht Stationen für die eingestellte Energiemenge; sie ersetzt den Ladeplan nicht.' });
  } else {
    if (primary?.key === 'best' && best) A.push({ q: 'Was ist für mein Ladeprofil die beste Wahl?', a: `${factsSentence(facts(best))} ${primary.why || ''}`.trim() });
    const cheapC = primary?.key === 'best' && cheapRec && pool.includes(cheapRec.c) ? cheapRec.c : best;
    A.push({ q: 'Wo lade ich am günstigsten?', a: cheapC ? factsSentence(facts(cheapC)) : 'Keine sichere Hauptempfehlung aus der aktuellen Auswahl verfügbar.' });
    if (potential) A.push({ q: 'Potenziell günstiger – Preis vor dem Laden prüfen', a: factsSentence(facts(potential.c)) });
  }
  A.push({ q: 'Lohnt sich der nächste Supercharger?', a: !sc ? 'Kein Supercharger mit nutzbarem Preis in der Auswahl.' : sc === best ? `Ja: ${stationName(sc.st)} ist die Hauptempfehlung (${eur(sc.cost.total)} €, Preis ${quality(sc)}).` : `${stationName(sc.st)} kostet im Einzelvergleich ${eur(sc.cost.total)} € (Preis ${quality(sc)})${best ? `; Hauptempfehlung: ${stationName(best.st)}, ${eur(best.cost.total)} €` : ''}.` });
  A.push({ q: 'Welche Alternative ist mit meinen Ladekarten günstiger?', a: !mine ? 'Keine Station, an der eine deiner Ladekarten oder Verträge einen Preis liefert.' : !adhoc ? `${stationName(mine.st)} mit ${mine.offer.label || 'deinem Vertrag'}: ${eur(mine.cost.total)} €.` : mine.cost.total <= adhoc.cost.total ? `${stationName(mine.st)} mit ${mine.offer.label || 'deinem Vertrag'}: ${eur(mine.cost.total)} €, ${eur(adhoc.cost.total - mine.cost.total)} € günstiger als die günstigste Ad-hoc-Zahlung (${stationName(adhoc.st)}).` : `Ad-hoc ist günstiger: ${stationName(adhoc.st)} ${eur(adhoc.cost.total)} € gegenüber ${eur(mine.cost.total)} € mit Ladekarte (${stationName(mine.st)}).` });
  A.push({ q: 'Lohnt sich ein späteres Ladezeitfenster?', a: later ? `${later.f.name}: ab ${later.f.later.at} ${eur(later.f.later.energy)} € je kWh, rund ${eur(later.f.later.saving)} € Ersparnis (Preis ${later.f.priceClassText}).` : 'Kein spürbar günstigeres Zeitfenster in den nächsten 24 Stunden (Ersparnis unter 0,50 €).' });
  A.push({ q: 'Einzelvergleich: bester Kompromiss aus Preis und Zeit', a: balanced ? `${stationName(balanced.st)}: ${eur(balanced.cost.total)} €, geschätzte Ladezeit ${hm(balanced.cost.minutes)}, Mehrweg ${km(balanced.detourKm)} km (Bewertung wie Modus „Ausgewogen“, 0,25 € je Minute).` : '–' });
  const top = (best ? [best, ...pool.filter(c => c !== best)] : pool).slice(0, 5).map(facts);
  // Maschinenlesbarer, rein lesender Ausschnitt derselben Entscheidung; keine Profil-ID oder neue Berechnung.
  const entry = (c, role, cost = c.cost, energy = S?.car?.energyKWh) => {
    const f = facts(c), point = validNavPoint(f);
    return { role, stationId: f.id, name: f.name, address: f.address || null,
      coordinates: point, energyKWh: energy ?? null, totalEUR: cost?.total ?? null,
      currency: 'EUR', priceEURPerKWh: f.energyPrice, priceQuality: f.priceClass,
      source: f.source, sourceFetched: f.sourceFetched, validUntil: f.validUntil,
      durationMinutesEstimate: cost?.minutes ?? null };
  };
  const decision = { version: 1, mode: res.mode, itinerary: route ? tripInfo : null,
    status: route ? (noStop ? 'no_stop' : plan ? 'plan' : res.trip || res.plan ? 'infeasible' : 'missing_soc') : best ? 'recommendation' : 'no_recommendation',
    primary: best ? entry(best, 'primary') : null,
    potential: potential ? entry(potential.c, 'potential') : null,
    stops: planned.map(p => ({ ...entry(p.c, 'planned_stop', p.cost, p.E), arrivePct: p.arrivePct, departPct: p.departPct })),
    routeArrivalPct: plan?.arrivePct ?? (noStop ? res.trip?.arrivePct ?? null : null), routeCostEUR: noStop ? 0 : plan?.total ?? null };
  return { where: res.where?.short || res.where?.name || '', mode: res.mode, energyKWh: S?.car?.energyKWh, current: S?.car?.current, radiusKm: S?.car?.radiusKm, answers: A, top, decision, count: (res.cands || []).length, priced: pool.length };
}

const FACT_ROWS = [
  ['Adresse', f => f.address || (validNavPoint(f) ? `${f.lat.toFixed(5)}, ${f.lon.toFixed(5)}` : 'nicht gemeldet')],
  ['Navigation', f => validNavPoint(f) ? `${f.lat.toFixed(5)}, ${f.lon.toFixed(5)}` : 'Koordinaten nicht verfügbar'],
  ['Entfernung', f => `${km(f.distanceKm)} km (${f.distanceKind})`],
  ['Mehrweg', f => `${km(f.detourKm)} km – ${f.detourKind}${f.detourExact ? '' : ', geschätzt'}`],
  ['Fahrzeit Mehrweg', f => hm(f.driveMin)],
  ['Ladezeit (Schätzung)', f => hm(f.chargeMin)],
  ['Energie', f => `${eur(f.usableKWh, 0)} kWh nutzbar, ${eur(f.boughtKWh, 1)} kWh bezahlt (inkl. Ladeverluste, Mehrweg${f.precondKWh ? `, Vorkonditionierung ${eur(f.precondKWh, 1)} kWh` : ''})`],
  ['Gesamtkosten', f => f.total == null ? 'unbekannt' : `${eur(f.total)} €${f.timeFee ? ` (davon Zeitgebühr ${eur(f.timeFee)} €)` : ''}${f.session ? ` (Startgebühr ${eur(f.session)} €)` : ''}${f.feesUnknown ? ' – weitere Gebühren möglich, nicht eingerechnet' : ''}`],
  ['Preis je nutzbarer kWh', f => f.perUsableKWh == null ? '–' : `${eur(f.perUsableKWh)} €`],
  ['Ersparnis', f => f.savingVsRef == null ? 'keine vergleichbare Alternative' : f.savingVsRef >= 0 ? `${eur(f.savingVsRef)} € gegenüber ${f.refName} (${f.refClass})` : `${eur(-f.savingVsRef)} € teurer als ${f.refName} (${f.refClass})`],
  ['Tarifwechsel', f => [f.change ? `ab ${f.change.at} ${eur(f.change.energy)} €/kWh` : '', f.later ? `günstiger ab ${f.later.at}: ${eur(f.later.energy)} €/kWh` : ''].filter(Boolean).join(' · ') || 'kein Wechsel in den nächsten 24 h bekannt'],
  ['Zahlungsweg', f => `${f.payText || 'unbekannt'}${f.payOk === true ? ' (mit deinem Profil nutzbar)' : f.payOk === false ? ' (nicht in deinem Profil)' : ''}`],
  ['Zugang', f => f.access],
  ['Preisqualität', f => `${f.priceClassText}${f.source ? ` – Quelle: ${f.source}` : ''}`],
  ['Datenstand', f => [f.tariffChanged ? `Tarif zuletzt geändert ${f.tariffChanged}` : '', f.sourceFetched ? `Quelle abgerufen ${f.sourceFetched}` : '', f.validUntil ? `gültig bis ${f.validUntil}` : ''].filter(Boolean).join(' · ') || 'unbekannt'],
  ['Öffnungszeiten', f => f.openingHours || 'nicht gemeldet'],
];

// 2.23: Zielübergabe (Web Share → z. B. Tesla-App „An Fahrzeug senden“; Fallback Kartenlinks). Koordinaten = Navigationspunkt der Station.
export function validNavPoint(f) {
  const { lat, lon } = f || {};
  return Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && !(lat === 0 && lon === 0)
    ? { lat, lon } : null;
}
export function shareData(f) {
  const point = validNavPoint(f);
  if (!point) return null;
  const lat = point.lat.toFixed(6), lon = point.lon.toFixed(6);
  return { title: f.name, text: [f.name, f.address, `Koordinaten: ${lat}, ${lon}`].filter(Boolean).join('\n'), url: `https://www.google.com/maps/search/?api=1&query=${lat},${lon}` };
}
export function mapLinks(f) {
  const point = validNavPoint(f);
  if (!point) return { google: '', apple: '' };
  const lat = point.lat.toFixed(6), lon = point.lon.toFixed(6);
  return { google: `https://www.google.com/maps/search/?api=1&query=${lat},${lon}`, apple: `https://maps.apple.com/?daddr=${lat},${lon}&dirflg=d` };
}
export function factsHtml(f) {
  if (!f) return '';
  return `<h3 id="sumDetailTitle">${esc(f.name)}${f.tesla ? ' <span class="tt" aria-label="Tesla Supercharger">T</span>' : ''}</h3><p class="sumSentence">${esc(factsSentence(f))}</p><dl class="facts">${FACT_ROWS.map(([k, fn]) => `<dt>${k}</dt><dd>${esc(fn(f))}</dd>`).join('')}</dl>${validNavPoint(f) ? `<p class="acts"><button type="button" class="shareDest" data-share="${esc(f.id)}">Ziel teilen (Tesla-App)</button> <a class="nav" href="${esc(mapLinks(f).google)}" target="_blank" rel="noopener">Google Maps</a> <a class="nav" href="${esc(mapLinks(f).apple)}" target="_blank" rel="noopener">Apple Karten</a></p>` : '<p>Navigation nicht verfügbar: Koordinaten fehlen oder sind ungültig.</p>'}`;
}

export function summaryHtml(sum, { checkCode = null, selected = null } = {}) {
  if (!sum) return '';
  const head = `Ergebnis für ${esc(sum.where)}: ${sum.count} Stationen, ${sum.priced} mit nutzbarem Preis · ${eur(sum.energyKWh, 0)} kWh · ${sum.current === 'ac' ? 'AC' : sum.current === 'dc' ? 'DC' : 'AC und DC'}${sum.mode === 'place' ? ` · ${sum.radiusKm} km Umkreis` : ''}`;
  return `<h2 id="sumTitle">Ladeentscheidung</h2>
<p id="sumHead">${head}</p>${checkCode ? `<p id="sumCheck">Prüfzahl: <strong>${checkCode}</strong></p>` : ''}
${sum.answers.map((x, i) => `<section class="sumQ" aria-labelledby="sq${i}"><h3 id="sq${i}">${esc(x.q)}</h3><p>${esc(x.a)}</p></section>`).join('')}
${sum.top.length ? `<table class="sumTop"><caption>${sum.decision?.primary ? 'Hauptempfehlung zuerst, danach Einzelvergleich' : 'Einzelvergleich nutzbarer Stationen'}</caption><thead><tr><th scope="col">Station</th><th scope="col">Gesamt</th><th scope="col">je kWh</th><th scope="col">Mehrweg</th><th scope="col">Laden (geschätzt)</th><th scope="col">Preis</th><th scope="col">Details</th></tr></thead><tbody>${sum.top.map((f, i) => `<tr><th scope="row">${i + 1}. ${esc(f.name)}${f.tesla ? ' <span class="tt">T</span>' : ''}</th><td data-l="Gesamt">${eur(f.total)} €</td><td data-l="je kWh">${eur(f.perUsableKWh)} €</td><td data-l="Mehrweg">${km(f.detourKm)} km</td><td data-l="Laden">${hm(f.chargeMin)}</td><td data-l="Preis">${esc(f.priceClassText)}</td><td class="sumAct"><button type="button" class="sumPick" data-id="${esc(f.id)}" aria-label="Details zu ${esc(f.name)}">Details ${i + 1}</button></td></tr>`).join('')}</tbody></table>` : ''}
<section id="sumDetail" aria-live="polite">${selected ? factsHtml(selected) : ''}</section>`;
}

// vierstellige Prüfzahl, bei jeder erfolgreichen Berechnung neu und nie gleich der vorigen
export function nextCheckCode(prev, rnd = () => (globalThis.crypto?.getRandomValues ? globalThis.crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32 : Math.random())) {
  const n = 1000 + Math.floor(Math.min(0.999999, Math.max(0, rnd())) * 9000);
  return String(String(n) === prev ? (n === 9999 ? 1000 : n + 1) : n); // nie gleich der vorigen, ohne Schleife
}

// TECH 03: Zusatz je Ladestopp (Folge-SoC, Begründung, eine Alternative, Unsicherheiten) – nur Text aus advice.js, keine eigene Berechnung
function stopExtra(adv, i) {
  const s = adv?.status === 'stops' ? adv.stops?.[i] : null; if (!s) return '';
  const sg = v => `${v > 0.004 ? '+' : v < -0.004 ? '−' : '±'}${eur(Math.abs(v))}`;
  return ` Danach ca. ${eur(s.afterPct, 0)} % bei ${s.afterLabel}. ${s.reasons.slice(1, 3).join(' ')}${s.alternative ? ` Alternative: ${s.alternative.name} (${sg(s.alternative.deltaCostEUR)} € Ladekosten, ${s.alternative.deltaMinutes > 0.5 ? '+' : s.alternative.deltaMinutes < -0.5 ? '−' : '±'}${Math.round(Math.abs(s.alternative.deltaMinutes))} min).` : ''} Unsicher: ${s.uncertainties.join(' ')}`;
}

// ---------- TECH 01: kanonisches, versioniertes Read-only-Ergebnisobjekt ----------
// Einzige Quelle: res.recs (Reihenfolge und Rollen des Kerns, keine zweite Rangfolge). Werte kommen aus candidate/costOf/offersFor (stationFacts);
// fehlende Werte sind null, nie undefined/NaN. Ladezeiten sind Schätzungen. Referenzen (ref) sind stabile Faktenanker für den späteren Intelligence Core.
export const RESULT_SCHEMA = 1;
const deepFreeze = o => { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); for (const v of Object.values(o)) deepFreeze(v); } return o; };
const fnv = s => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, '0'); };
const num = v => (Number.isFinite(v) ? v : null);
export function canonicalResult(res, S, { now = new Date(), runId = null, advice = null } = {}) {
  if (!res) return null;
  const pool = new Set(comparable(res)), energy = num(S?.car?.energyKWh);
  // Route: alle Ladestopps des Plans (die Empfehlungsliste zeigt höchstens 3), danach die übrigen Empfehlungen in Kern-Reihenfolge
  const nP = res.mode === 'route' && res.plan && !res.plan.infeasible ? res.plan.stops?.length || 0 : 0;
  const planRecs = nP ? res.plan.stops.map((p, i) => ({ key: 'plan' + i, label: nP > 1 ? `Ladestopp ${i + 1} von ${nP}` : 'Strategischer Ladestopp', c: p.c, E: p.E, cost: p.cost })) : null;
  const allRecs = planRecs ? [...planRecs, ...(res.recs || []).filter(r => !/^plan/.test(r.key))] : (res.recs || []);
  const items = allRecs.map((r, i) => {
    const c = r.c, f = stationFacts(c, res, S), cost = r.cost || c.cost || null, k = f.priceClass, pm = /^plan(\d+)$/.exec(r.key), as = pm && advice?.status === 'stops' ? advice.stops[+pm[1]] : null;
    return {
      ref: `stn:${f.id}|${r.key}`, order: i + 1, role: r.key, roleLabel: r.label || null,
      stationId: f.id, name: f.name || null, address: f.address || null, coordinates: validNavPoint(f),
      energyKWh: num(r.E) ?? energy, priceEURPerKWh: num(f.energyPrice), totalEUR: num(cost?.total), currency: 'EUR',
      durationMinutes: num(cost?.minutes), durationIsEstimate: true,
      priceQuality: k, priceQualityText: f.priceClassText || null, confirmed: k === 'ok',
      source: f.source || null, sourceFetched: f.sourceFetched || null, validUntil: f.validUntil || null,
      recommendable: pool.has(c) || /^plan/.test(r.key),
      advice: as ? { arrivePct: as.arrivePct, departPct: as.departPct, afterPct: as.afterPct, afterLabel: as.afterLabel, chargeKWh: as.chargeKWh, chargeMinutesEstimate: as.chargeMinutesEstimate, costEUR: as.costEUR, reasons: as.reasons, uncertainties: as.uncertainties, alternative: as.alternative ? { stationId: as.alternative.stationId, name: as.alternative.name, deltaCostEUR: as.alternative.deltaCostEUR, deltaMinutes: as.alternative.deltaMinutes, departPct: as.alternative.departPct, priceQuality: as.alternative.priceQuality, coordinates: as.alternative.coordinates } : null } : null,
    };
  });
  const facts = items.flatMap(it => [
    [`${it.ref}#total`, it.totalEUR, 'EUR', 'costOf'], [`${it.ref}#price`, it.priceEURPerKWh, 'EUR/kWh', 'offersFor'], [`${it.ref}#duration`, it.durationMinutes, 'min (Schätzung)', 'costOf'],
  ].filter(x => x[1] != null).map(([ref, value, unit, origin]) => ({ ref, value, unit, origin })));
  const route = res.mode === 'route', primary = !route && (items.find(x => x.role === 'best') || items.find(x => x.role === 'cheap')) || null;
  const status = route ? (items.some(x => /^plan/.test(x.role)) ? 'plan' : 'no_plan') : primary ? 'recommendation' : 'no_recommendation';
  const body = { schemaVersion: RESULT_SCHEMA, mode: res.mode || 'place', energyKWh: energy, status, primaryRef: primary?.ref ?? null, items, facts };
  return deepFreeze({ ...body, resultId: `res-${fnv(JSON.stringify([body.mode, energy, items.map(x => [x.ref, x.totalEUR, x.priceQuality])]))}`, runId, generatedAt: now.toISOString(), stale: false, reason: null,
    note: 'Reihenfolge und Rollen = res.recs des Rechenkerns; Ladezeiten sind Schätzungen.' });
}
// Nach neuer, laufender oder fehlgeschlagener Suche: markierter Platzhalter statt alter Ergebnisse
export function staleResult(reason, { now = new Date(), runId = null } = {}) {
  return deepFreeze({ schemaVersion: RESULT_SCHEMA, mode: null, energyKWh: null, status: 'stale', primaryRef: null, items: [], facts: [], resultId: null, runId, generatedAt: now.toISOString(), stale: true, reason: String(reason || 'ungültig'), note: null });
}
// Prüfung (Verification-Gateway-Vorstufe): Schema, Typen, Koordinaten, null statt undefined, Schätzkennzeichnung
// Alternative Straßenroute (echte Straßengeometrie desselben Routingdienstes). Nur Vergleich Strecke/Fahrzeit – der Ladeplan gilt für die Hauptroute.
export function altRouteInfo(res) {
  const a = res?.altRoute; if (!a || !Number.isFinite(a.km) || !Number.isFinite(a.min) || !Number.isFinite(res.routeKm) || !Number.isFinite(res.routeMin)) return null;
  if (res.optSet) return null; // 3.0: vollständiger Vergleich mit eigenem Ladeplan (decisionSummary → Reiseoptionen)
  const dKm = a.km - res.routeKm, dMin = a.min - res.routeMin, s = (v, u) => `${v > 0 ? '+' : v < 0 ? '−' : '±'}${Math.abs(Math.round(v))} ${u}`;
  return { km: a.km, min: a.min, deltaKm: dKm, deltaMin: dMin, text: `Alternative Straßenroute: ${Math.round(a.km)} km, ${s(dKm, 'km')} und ${s(dMin, 'min')} Fahrzeit gegenüber der Hauptroute (Ladeplan und Kosten gelten für die Hauptroute; bei Wahl der Alternative Plan neu berechnen).` };
}
export function validateResult(r) {
  const e = [];
  if (!r || typeof r !== 'object') return ['kein Objekt'];
  if (r.schemaVersion !== RESULT_SCHEMA) e.push('schemaVersion');
  if (r.stale) { if (r.items?.length || r.primaryRef || r.resultId) e.push('veraltetes Ergebnis enthält Daten'); return e; }
  if (!/^res-[0-9a-f]{8}$/.test(r.resultId || '')) e.push('resultId');
  const seen = new Set();
  for (const it of r.items || []) {
    for (const k of ['ref', 'order', 'role', 'stationId', 'name', 'address', 'coordinates', 'energyKWh', 'priceEURPerKWh', 'totalEUR', 'currency', 'durationMinutes', 'durationIsEstimate', 'priceQuality', 'confirmed', 'source', 'sourceFetched', 'validUntil']) if (!(k in it) || it[k] === undefined) e.push(`${it.ref}: ${k} fehlt`);
    if (seen.has(it.ref)) e.push(`${it.ref}: doppelt`); seen.add(it.ref);
    if (it.coordinates && !validNavPoint(it.coordinates)) e.push(`${it.ref}: Koordinaten`);
    if (it.durationIsEstimate !== true) e.push(`${it.ref}: Ladezeit nicht als Schätzung`);
    for (const k of ['totalEUR', 'priceEURPerKWh', 'durationMinutes', 'energyKWh']) if (it[k] != null && !Number.isFinite(it[k])) e.push(`${it.ref}: ${k} nicht endlich`);
    if (it.confirmed && it.priceQuality !== 'ok') e.push(`${it.ref}: confirmed ohne bestätigten Preis`);
  }
  for (const f of r.facts || []) if (!seen.has(f.ref.split('#')[0])) e.push(`${f.ref}: Faktenanker ohne Eintrag`);
  if (r.primaryRef && !seen.has(r.primaryRef)) e.push('primaryRef');
  return e;
}
