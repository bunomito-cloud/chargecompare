// 2.20: Entscheidungszusammenfassung als normaler Text (Tesla-Modus, Sprachassistenten, Barrierefreiheit).
// Keine eigene Preis- oder Kostenlogik: alle Werte stammen aus den bereits berechneten Kandidaten (candidate/costOf/recommend).
import { PCLASS, priceClass, isSC, RANKABLE, USABLE, stationTz, timeAt, TIME_EUR_PER_MIN } from './core.js';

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
  return (res?.cands || []).filter(c => c.offer && c.cost && RANKABLE(c.offer.status) && c.payOk !== false && !c.restricted && !c.tooFar && USABLE(c) && c.reachable !== false);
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
export function decisionSummary(res, S) {
  if (!res) return null;
  const pool = comparable(res).sort((a, b) => a.cost.total - b.cost.total), facts = c => stationFacts(c, res, S);
  const best = pool[0] || null, bestOk = pool.find(c => priceClass(c.offer) === 'ok') || null;
  const sc = pool.filter(c => c.st.isTesla && isSC(c.st)).sort((a, b) => a.cost.total - b.cost.total)[0] || null;
  const mine = pool.filter(c => c.offer.kind === 'contract' || c.offer.mine).sort((a, b) => a.cost.total - b.cost.total)[0] || null;
  const adhoc = pool.filter(c => c.offer.kind === 'adhoc').sort((a, b) => a.cost.total - b.cost.total)[0] || null;
  const later = pool.filter(c => c.offer.ahead && c.offer.ahead.energy < (c.offer.energyHi ?? c.offer.energy) - 0.005).map(c => ({ c, f: facts(c) })).filter(x => x.f.later?.saving > 0.5).sort((a, b) => b.f.later.saving - a.f.later.saving)[0] || null;
  // Kompromiss: wie Modus „Ausgewogen“ – Kosten + Zeitwert (0,25 €/min für Lade- und Umwegzeit)
  const tv = c => c.cost.total + ((c.cost.minutes || 0) + (c.detourKm || 0) / DRIVE_KMH * 60) * TIME_EUR_PER_MIN;
  const balanced = [...pool].sort((a, b) => tv(a) - tv(b))[0] || null;
  const A = [];
  A.push({ q: 'Wo lade ich am günstigsten?', a: best ? factsSentence(facts(best)) : 'Keine Station mit nutzbarem Preis gefunden.' });
  if (bestOk && best && bestOk !== best) A.push({ q: 'Günstigste bestätigte Option', a: factsSentence(facts(bestOk)) });
  A.push({ q: 'Lohnt sich der nächste Supercharger?', a: !sc ? 'Kein Supercharger mit Preis in der Auswahl.' : sc === best ? `Ja: ${stationName(sc.st)} ist die günstigste Option (${eur(sc.cost.total)} €, Preis ${PCLASS[priceClass(sc.offer)]}).` : `${stationName(sc.st)} kostet ${eur(sc.cost.total)} € (Preis ${PCLASS[priceClass(sc.offer)]}), ${eur(sc.cost.total - best.cost.total)} € mehr als ${stationName(best.st)}.` });
  A.push({ q: 'Welche Alternative ist mit meinen Ladekarten günstiger?', a: !mine ? 'Keine Station, an der eine deiner Ladekarten oder Verträge einen Preis liefert.' : !adhoc ? `${stationName(mine.st)} mit ${mine.offer.label || 'deinem Vertrag'}: ${eur(mine.cost.total)} €.` : mine.cost.total <= adhoc.cost.total ? `${stationName(mine.st)} mit ${mine.offer.label || 'deinem Vertrag'}: ${eur(mine.cost.total)} €, ${eur(adhoc.cost.total - mine.cost.total)} € günstiger als die günstigste Ad-hoc-Zahlung (${stationName(adhoc.st)}).` : `Ad-hoc ist günstiger: ${stationName(adhoc.st)} ${eur(adhoc.cost.total)} € gegenüber ${eur(mine.cost.total)} € mit Ladekarte (${stationName(mine.st)}).` });
  A.push({ q: 'Lohnt sich ein späteres Ladezeitfenster?', a: later ? `${later.f.name}: ab ${later.f.later.at} ${eur(later.f.later.energy)} € je kWh, rund ${eur(later.f.later.saving)} € Ersparnis (Preis ${later.f.priceClassText}).` : 'Kein spürbar günstigeres Zeitfenster in den nächsten 24 Stunden (Ersparnis unter 0,50 €).' });
  A.push({ q: 'Bester Kompromiss aus Preis und Zeit', a: balanced ? `${stationName(balanced.st)}: ${eur(balanced.cost.total)} €, Laden ${hm(balanced.cost.minutes)}, Mehrweg ${km(balanced.detourKm)} km (Bewertung wie Modus „Ausgewogen“, 0,25 € je Minute).` : '–' });
  const top = pool.slice(0, 5).map(facts);
  return { where: res.where?.short || res.where?.name || '', mode: res.mode, energyKWh: S?.car?.energyKWh, current: S?.car?.current, radiusKm: S?.car?.radiusKm, answers: A, top, count: (res.cands || []).length, priced: pool.length };
}

const FACT_ROWS = [
  ['Adresse', f => f.address || `${f.lat?.toFixed(5)}, ${f.lon?.toFixed(5)}`],
  ['Navigation', f => `${f.lat?.toFixed(5)}, ${f.lon?.toFixed(5)}`],
  ['Entfernung', f => `${km(f.distanceKm)} km (${f.distanceKind})`],
  ['Mehrweg', f => `${km(f.detourKm)} km – ${f.detourKind}${f.detourExact ? '' : ', geschätzt'}`],
  ['Fahrzeit Mehrweg', f => hm(f.driveMin)],
  ['Ladezeit', f => hm(f.chargeMin)],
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
export function shareData(f) {
  const lat = (+f.lat).toFixed(6), lon = (+f.lon).toFixed(6);
  return { title: f.name, text: [f.name, f.address, `Koordinaten: ${lat}, ${lon}`].filter(Boolean).join('\n'), url: `https://www.google.com/maps/search/?api=1&query=${lat},${lon}` };
}
export function mapLinks(f) {
  const lat = (+f.lat).toFixed(6), lon = (+f.lon).toFixed(6);
  return { google: `https://www.google.com/maps/search/?api=1&query=${lat},${lon}`, apple: `https://maps.apple.com/?daddr=${lat},${lon}&dirflg=d` };
}
export function factsHtml(f) {
  if (!f) return '';
  return `<h3 id="sumDetailTitle">${esc(f.name)}${f.tesla ? ' <span class="tt" aria-label="Tesla Supercharger">T</span>' : ''}</h3><p class="sumSentence">${esc(factsSentence(f))}</p><dl class="facts">${FACT_ROWS.map(([k, fn]) => `<dt>${k}</dt><dd>${esc(fn(f))}</dd>`).join('')}</dl><p class="acts"><button type="button" class="shareDest" data-share="${esc(f.id)}">Ziel teilen (Tesla-App)</button> <a class="nav" href="${esc(mapLinks(f).google)}" target="_blank" rel="noopener">Google Maps</a> <a class="nav" href="${esc(mapLinks(f).apple)}" target="_blank" rel="noopener">Apple Karten</a></p>`;
}

export function summaryHtml(sum, { checkCode = null, selected = null } = {}) {
  if (!sum) return '';
  const head = `Ergebnis für ${esc(sum.where)}: ${sum.count} Stationen, ${sum.priced} mit nutzbarem Preis · ${eur(sum.energyKWh, 0)} kWh · ${sum.current === 'ac' ? 'AC' : sum.current === 'dc' ? 'DC' : 'AC und DC'}${sum.mode === 'place' ? ` · ${sum.radiusKm} km Umkreis` : ''}`;
  return `<h2 id="sumTitle">Ladeentscheidung</h2>
<p id="sumHead">${head}</p>${checkCode ? `<p id="sumCheck">Prüfzahl: <strong>${checkCode}</strong></p>` : ''}
${sum.answers.map((x, i) => `<section class="sumQ" aria-labelledby="sq${i}"><h3 id="sq${i}">${esc(x.q)}</h3><p>${esc(x.a)}</p></section>`).join('')}
${sum.top.length ? `<table class="sumTop"><caption>Die ${sum.top.length} günstigsten nutzbaren Stationen</caption><thead><tr><th scope="col">Station</th><th scope="col">Gesamt</th><th scope="col">je kWh</th><th scope="col">Mehrweg</th><th scope="col">Laden</th><th scope="col">Preis</th><th scope="col">Details</th></tr></thead><tbody>${sum.top.map((f, i) => `<tr><th scope="row">${i + 1}. ${esc(f.name)}${f.tesla ? ' <span class="tt">T</span>' : ''}</th><td data-l="Gesamt">${eur(f.total)} €</td><td data-l="je kWh">${eur(f.perUsableKWh)} €</td><td data-l="Mehrweg">${km(f.detourKm)} km</td><td data-l="Laden">${hm(f.chargeMin)}</td><td data-l="Preis">${esc(f.priceClassText)}</td><td class="sumAct"><button type="button" class="sumPick" data-id="${esc(f.id)}" aria-label="Details zu ${esc(f.name)}">Details ${i + 1}</button></td></tr>`).join('')}</tbody></table>` : ''}
<section id="sumDetail" aria-live="polite">${selected ? factsHtml(selected) : ''}</section>`;
}

// vierstellige Prüfzahl, bei jeder erfolgreichen Berechnung neu und nie gleich der vorigen
export function nextCheckCode(prev, rnd = () => (globalThis.crypto?.getRandomValues ? globalThis.crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32 : Math.random())) {
  const n = 1000 + Math.floor(Math.min(0.999999, Math.max(0, rnd())) * 9000);
  return String(String(n) === prev ? (n === 9999 ? 1000 : n + 1) : n); // nie gleich der vorigen, ohne Schleife
}
