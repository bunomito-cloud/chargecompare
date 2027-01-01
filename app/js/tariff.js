// 2.6 – Tariftransparenz und Zahlungssicherheit.
// Tarifart, zeitliche Gültigkeit, konkrete Zahlungswege, Nutzungsvoraussetzungen und Nutzbarkeitsstufe je Angebot.
// Grundsatz: nur ausweisen, was eine Quelle belegt. Ad-hoc-Laden wird nie mit physischer Bankkartenzahlung gleichgesetzt,
import { moreFees, timeAt, clock, isRetail } from './core.js';
import { opTokens } from './access.js';
// allgemeine Zahlungswege eines Betreibers werden nicht ungeprüft auf einzelne Ladepunkte übertragen.

export const KIND_LABEL = {
  adhoc: 'Ad-hoc ohne Registrierung',
  operator: 'Direkttarif mit Betreiberkonto',
  contract: 'Vertrags-/App-Tarif',
  app: 'App-/Mitgliedschaftstarif',
  roaming: 'Roamingtarif eines Fremdanbieters (Karte/App)',
  tesla: 'Tesla-Fahrertarif',
  'tesla-adhoc': 'Preis für Nicht-Tesla-Fahrzeuge',
  'tesla-unknown': 'Tesla-Fahrertarif',
  promo: 'Aktions-/zeitabhängiger Tarif',
  average: 'Durchschnittswert (kein verbindlicher Ladepunktpreis)',
  info: 'Preistext',
};
export const kindLabel = o => KIND_LABEL[o.kind] || o.kind || 'Tarif';

const hhmm = (d, tz) => clock(d, tz); // 2.10: Ortszeit der Station
const tzNote = (d, tz) => timeAt(d, tz) !== clock(d, tz) ? ' (Zeiten in Ortszeit der Station)' : '';
const num = v => v == null ? 'kein Preis' : v.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €/kWh';

// Preisverlauf der nächsten 24 h als zusammenhängende Abschnitte
export function segments(priceAt, date, { hours = 24, step = 15 } = {}) {
  const out = [], ms = step * 6e4, stop = date.getTime() + hours * 36e5;
  const push = (t, end) => {
    const v = priceAt(t) ?? null, last = out[out.length - 1];
    if (last && Math.abs((last.energy ?? -1) - (v ?? -1)) < 1e-9) last.to = end; else out.push({ from: t, to: end, energy: v });
  };
  // erster Abschnitt ab jetzt, danach an Viertelstunden- bzw. Stundengrenzen
  let t = Math.ceil((date.getTime() + 1) / ms) * ms;
  push(date, new Date(t));
  for (; t < stop; t += ms) push(new Date(t), new Date(Math.min(t + ms, stop)));
  return out;
}

const hasWin = w => !!(w && ((w.in && w.in.length) || (w.ex && w.ex.length)));
// Hat das Angebot veröffentlichte Zeitfenster?
export function isTimed(o) {
  if (o.step) return true; // 3.9.1: Preiswechsel zu einem Datum innerhalb von 24 h
  if (o.rate) return hasWin(o.rate.w) || (o.rate.p || []).some(c => hasWin(c.w));
  if (o.kwiRows) return o.kwiRows.some(r => r && r.some(v => v !== o.kwiRows[0][0]));
  if (o.tod) return true; // 2.10: Tag-/Nachtpreise aus dem Tarifkatalog
  return !!o.window;
}

// MwSt-Ausweis je Quelle (keine Scheingenauigkeit: was nicht gemeldet ist, steht als nicht gemeldet da)
export function vatText(o) {
  if (o.rate?.vq === 'incl') return 'inkl. MwSt (laut Quelle)';
  if (o.rate?.vq === 'excl') return 'inkl. MwSt (aus Nettoangabe umgerechnet)';
  if (o.rate?.vq === 'unklar') return 'MwSt-Ausweis uneindeutig – mit Obergrenze gerechnet';
  if (o.vatIncl === true) return 'inkl. MwSt (laut Quelle)';
  if (o.vatIncl === false) return 'ohne MwSt laut Quelle – Endpreis höher';
  return 'Endkundenpreis laut Quelle; MwSt-Ausweis nicht gesondert gemeldet';
}

// Zeitliche Gültigkeit: aktuelles Fenster, weitere Fenster, nächster Wechsel
export function windowInfo(o, date) {
  const vat = vatText(o);
  const until = o.validUntil ? ` Gültig laut Quelle bis ${new Date(o.validUntil).toLocaleDateString('de-DE')}.` : '';
  if (!isTimed(o) || !o.priceAt) {
    if (o.window) return { timed: true, vat, text: `Gilt nur ${o.window.from}–${o.window.to} Uhr.${until}`, short: `${o.window.from}–${o.window.to} Uhr`, segs: [] };
    return { timed: false, vat, text: `Keine Zeitfenster ausgewiesen. Kein garantierter Festpreis – Preisänderungen durch den Betreiber sind jederzeit möglich.${until}`, short: 'Keine Zeitfenster ausgewiesen', segs: [] };
  }
  const segs = segments(o.priceAt, date, { step: o.kwiRows ? 60 : 15 });
  const cur = segs[0];
  if (segs.length === 1) return { timed: true, vat, segs, text: `Zeitabhängiger Tarif; in den nächsten 24 h gleichbleibend ${num(cur.energy)}.${until}`, short: 'zeitabhängig, nächste 24 h gleich' };
  const list = segs.slice(0, 8).map(s => `${hhmm(s.from, o.tz)}–${hhmm(s.to, o.tz)}: ${num(s.energy)}`).join(' · ');
  const nx = segs[1];
  return { timed: true, vat, segs, next: { at: nx.from, energy: nx.energy },
    text: `Jetzt ${num(cur.energy)} bis ${hhmm(nx.from, o.tz)}, danach ${num(nx.energy)}. Nächste 24 h: ${list}.${tzNote(date, o.tz)}${until}`,
    short: `bis ${timeAt(nx.from, o.tz)}, danach ${num(nx.energy)}` };
}

// Preiswechsel während des Ladevorgangs (Route/Ankunft)
// ---------- Abrechnungsregeln bei Tarifwechsel (2.7) ----------
// Nur belegte Regeln hinterlegen. Tesla: Tarif zum Anschlusszeitpunkt (Tesla-Support „Supercharging“).
// Die Regel gilt ausdrücklich nur für Tesla-Direkttarife, nicht für Roaming oder andere Betreiber.
export const TESLA_SUPPORT = 'https://www.tesla.com/de_de/support/charging/supercharging';
export const TESLA_FEES = 'https://www.tesla.com/de_DE/support/charging/supercharger/fees';
export function billingRule(o) {
  if (o.kind === 'tesla' || o.kind === 'tesla-adhoc') return { rule: 'start', text: 'Tesla: Es gilt der Tarif zum Anschlusszeitpunkt; ein Preiswechsel während des Ladens ändert ihn nicht.', url: TESLA_SUPPORT };
  return { rule: 'unknown', text: 'Wie ein laufender Ladevorgang bei Tarifwechsel abgerechnet wird (Startpreis oder anteilig), ist für diesen Tarif nicht veröffentlicht.' };
}
// Tarifwechsel innerhalb der geschätzten Ladedauer. kWh optional: dann Spanne der Energiekosten bei unbekannter Regel.
export function changeDuring(o, start, minutes, kWh = null) {
  if (!o.priceAt || !isTimed(o) || !(minutes > 0)) return null;
  const seg = segments(o.priceAt, start, { hours: minutes / 60, step: 15 });
  if (seg.length < 2) return null;
  const n = seg[1], br = billingRule(o), p0 = seg[0].energy;
  if (br.rule === 'start') return { at: n.from, energy: n.energy, noEffect: true, rule: br,
    text: `Tarifwechsel um ${timeAt(n.from, o.tz)} auf ${num(n.energy)} – ohne Wirkung auf diesen Ladevorgang: ${br.text} Gerechnet mit ${num(p0)} (Preis bei Anschluss).` };
  const vals = seg.map(x => x.energy).filter(v => v != null), lo = Math.min(...vals), hi = Math.max(...vals);
  const range = kWh ? ` Energiekosten je nach Abrechnung zwischen ${eurS(kWh * lo)} € und ${eurS(kWh * hi)} € (gerechnet: ${eurS(kWh * p0)} €).` : '';
  return { at: n.from, energy: n.energy, noEffect: false, rule: br, lo, hi,
    text: `Tarifwechsel während des Ladens um ${timeAt(n.from, o.tz)} auf ${num(n.energy)}. ${br.text} Gerechnet mit dem Preis bei Ankunft – keine exakte Prognose.${range}` };
}

// ---------- Gebühren: sicher vs. bedingt (2.7) ----------
// Sicher: Energie, Start-/Grundgebühr, Zeitpreis innerhalb der geschätzten Ladedauer (in den Gesamtkosten).
// Bedingt: Blockier-/Überlastungsgebühren – hängen von Auslastung, Ladeende und Verhalten ab; nie in die Gesamtkosten.
export const TESLA_SOC_DEFAULT = 80;
export function feeRisks(o, { endPct = null } = {}) {
  const out = [];
  if (o.kind === 'tesla' || o.kind === 'tesla-adhoc') {
    const amt = o.idleNote ? ` ${o.idleNote.replace(/^Blockiergebühr /, 'Höhe laut Kilowatt Index: ')}.` : ' Höhe standortabhängig.';
    if (endPct != null && endPct >= TESLA_SOC_DEFAULT)
      out.push({ level: 'warn', text: `Geplantes Ladeende ≈ ${Math.round(endPct)} %: Ab ${TESLA_SOC_DEFAULT} % (Schwelle standortabhängig) kann an einem ausgelasteten Supercharger eine Überlastungsgebühr je Minute anfallen – nach Erreichen der Schwelle bleiben 5 Minuten Karenz.${amt}` });
    out.push({ level: 'info', text: `Nach Ladeende: An einem ausgelasteten Supercharger fällt nach 5 Minuten Karenz eine Gebühr je Minute an, solange das Fahrzeug angeschlossen bleibt.${amt} Bedingtes Risiko – nicht in den Gesamtkosten; maßgeblich ist die Anzeige in Tesla-App bzw. Fahrzeug vor dem Ladestart.`, url: TESLA_FEES });
  }
  if (o.idle) out.push({ level: 'info', text: `Blockiergebühr laut Quelle ${eurS(o.idle.v)} €/min${o.idle.from ? ` ab ${o.idle.from} min` : ''}${o.idle.cap != null ? `, höchstens ${eurS(o.idle.cap)} €` : ''} – fällt nur bei Überschreitung bzw. Standzeit nach dem Laden an; nicht in den Gesamtkosten.` });
  if (o.minute?.from) out.push({ level: 'info', text: `Zeitpreis ${eurS(o.minute.v)} €/min erst ab ${o.minute.from} min${moreFees(o.minute)}${o.minute.cap != null ? `, höchstens ${eurS(o.minute.cap)} €` : ''} – in den Gesamtkosten nur, soweit die geschätzte Ladedauer darüber liegt.` });
  return out;
}
// Sind die Nebenkosten (Start/Zeit) von der Quelle gemeldet oder unbekannt? Unbekannt ≠ 0.
const FEE_REPORTED = new Set(['Mobilithek AFIR (via Ladekrone)', 'NDW Open Data (NL)', 'ich-tanke-strom.ch (BFE, Schweiz)', 'Kilowatt Index', 'Eigene Erfassung']);
// Vertragstarife aus dem Katalog: Nebenkosten laut veröffentlichtem Tarif (o.mine)
export function feeStatus(o) {
  if (o.feesUnknown) return { known: false, text: 'weitere Gebühren laut Freitext der Betreibermeldung – nicht eingerechnet (nicht 0)' };
  if (FEE_REPORTED.has(o.source)) return { known: true, text: 'Nebenkosten laut Quelle vollständig gemeldet' };
  if (o.mine) return { known: true, text: 'Nebenkosten laut veröffentlichtem Vertragstarif' + (o.monthly ? ` (Grundgebühr ${eurS(o.monthly)} €/Monat nicht je Ladevorgang)` : '') };
  if (o.session || o.minute) return { known: true, text: 'Nebenkosten laut Quelle' };
  return { known: false, text: 'Start-/Zeitgebühren von der Quelle nicht gemeldet – in den Gesamtkosten nicht enthalten (nicht 0)' };
}

// ---------- Zahlungswege ----------
export const PAY_ROWS = [
  ['giroTerm', 'girocard am Kartenterminal'],
  ['ccTerm', 'Kredit-/Debitkarte am Kartenterminal'],
  ['contactless', 'kontaktlos am Gerät (NFC)'],
  ['qr', 'QR-Code + Bezahlung im Browser'],
  ['onlineCc', 'Kreditkarte online (Browser/App)'],
  ['applepay', 'Apple Pay'],
  ['googlepay', 'Google Pay'],
  ['paypal', 'PayPal'],
  ['appNoReg', 'Betreiber-App ohne Registrierung'],
  ['app', 'Betreiber-App mit Konto'],
  ['rfid', 'Ladekarte (RFID)'],
  ['tesla', 'Tesla-Konto'],
];
// Recherche-/Erfassungs-Schlüssel → Zeilen. 'card' (bis 2.5) = Karte, Form nicht belegt.
const RESEARCH_MAP = {
  'terminal-giro': ['giroTerm'], girocard: ['giroTerm'], 'terminal-cc': ['ccTerm'], contactless: ['contactless'], qr: ['qr'], 'online-cc': ['onlineCc'],
  applepay: ['applepay'], googlepay: ['googlepay'], paypal: ['paypal'], 'app-noreg': ['appNoReg'], app: ['app'], contract: ['app'], rfid: ['rfid'], tesla: ['tesla'],
};
const OSM_PAY = { girocard: ['giroTerm'], debit_cards: ['card'], maestro: ['card'], v_pay: ['card'], credit_cards: ['card'], visa: ['card'], mastercard: ['card'], american_express: ['card'], cards: ['card'],
  contactless: ['contactless'], apple_pay: ['applepay'], google_pay: ['googlepay'], paypal: ['paypal'], app: ['app'], membership_card: ['rfid'], charging_cards: ['rfid'] };
const OSM_AUTH = { app: ['app'], membership_card: ['rfid'], nfc: ['rfid'], qr_code: ['qr'], contactless: ['contactless'], credit_card: ['card'], debit_card: ['card'] };

const AFIR_NOTE = 'Ad-hoc-Zahlung mit einem gängigen Zahlungsmittel ist nach EU-Verordnung AFIR Art. 5 vorgeschrieben (in der Praxis Kredit-/Debitkarte Visa/Mastercard). Ob per Kartenleser am Gerät oder per QR-Code/Browser, meldet die Quelle nicht.';

// Zahlungsmatrix eines Angebots: Zeilen {k, label, s: 'ja'|'nein'|'?', src}; card = Karte ohne belegte Form
export function payMatrix(o, st) {
  const rows = new Map(PAY_ROWS.map(([k, label]) => [k, { k, label, s: '?', src: '' }]));
  const notes = [];
  let card = null;
  const set = (k, s, src) => { if (k === 'card') { card = card || { s, src }; return; } const r = rows.get(k); if (r && r.s === '?') { r.s = s; r.src = src; } };
  if (o.payBasis === 'afir') notes.push(AFIR_NOTE);
  if (o.methods && o.payBasis !== 'afir') {
    const src = o.source || 'Recherche';
    for (const m of o.methods) { if (m === 'card') set('card', 'ja', src); else for (const k of RESEARCH_MAP[m] || []) set(k, 'ja', src); }
  }
  // 2.9: vom Betreiber gemeldete Zahlungsfähigkeiten des Ladepunkts (OCPI capabilities, NDW/BFE) – gilt für Ad-hoc-Angebote
  if (st?.payCaps?.length && (o.kind === 'adhoc' || o.payBasis === 'afir' || o.kind === 'tesla-adhoc')) {
    const src = 'Betreiberdaten (OCPI)';
    // 2.10: getrennt – Kartenzahlung möglich (CREDIT/DEBIT_CARD_PAYABLE) vs. technische Ausstattung (Kartenleser).
    // Ein Terminal gilt nur als belegt, wenn Kartenzahlung UND ein Kartenleser gemeldet sind.
    const payable = st.payCaps.includes('CREDIT_CARD_PAYABLE') || st.payCaps.includes('DEBIT_CARD_PAYABLE');
    const reader = st.payCaps.includes('CONTACTLESS_CARD_SUPPORT') || st.payCaps.includes('CHIP_CARD_SUPPORT');
    if (payable && st.payCaps.includes('CONTACTLESS_CARD_SUPPORT')) set('contactless', 'ja', src);
    if (payable && st.payCaps.includes('CHIP_CARD_SUPPORT')) set('ccTerm', 'ja', src);
    if (payable && !reader) set('card', 'ja', src);
    if (reader && !payable) notes.push('Laut Betreiberdaten (OCPI) ist ein Kartenleser vorhanden; Kartenzahlung ist für diesen Ladepunkt aber nicht als möglich gemeldet (technische Ausstattung ≠ nutzbarer Zahlungsweg).');
    if (st.payCaps.includes('RFID_READER')) notes.push('RFID-Leser vorhanden (technische Ausstattung) – nutzbar nur mit einer hier akzeptierten Ladekarte; daraus folgt kein Anspruch auf diesen Tarif.');
    if (st.payCaps.includes('CB')) set('card', 'ja', 'IRVE-Betreibermeldung (paiement_cb)');
    if (st.payCaps.includes('ACTE')) notes.push('Laut IRVE-Betreibermeldung: Laden ohne Abonnement/Registrierung möglich (paiement_acte).');
  }
  // Community-Angaben (OpenStreetMap) nur bei gesicherter Zuordnung zur Ladestation desselben Betreibers und nur für Ad-hoc-Angebote
  const x = st?.osm?.how === 'op' ? st.osm.x : null;
  if (x && (o.kind === 'adhoc' || o.payBasis === 'afir')) {
    const src = `OpenStreetMap (Community${x.cd ? ', geprüft ' + x.cd : ''})`;
    for (const [k, v] of Object.entries(x.pay || {})) for (const r of OSM_PAY[k] || []) set(r, v === 'yes' ? 'ja' : 'nein', src);
    for (const [k, v] of Object.entries(x.auth || {})) {
      if (k === 'none' && v === 'yes') notes.push(`Laut ${src}: Laden ohne Registrierung möglich.`);
      for (const r of OSM_AUTH[k] || []) set(r, v === 'yes' ? 'ja' : 'nein', src);
    }
    if (x.pay?.cash === 'yes' || x.pay?.coins === 'yes' || x.pay?.notes === 'yes') notes.push(`Laut ${src}: Barzahlung möglich.`);
  }
  if (card) notes.push(`Kredit-/Debitkarte laut ${card.src}${card.s === 'nein' ? ' nicht' : ''} akzeptiert – ob am Terminal, kontaktlos oder per QR/Browser, ist nicht belegt.`);
  if (o.adhocTariff) notes.push('Der angezeigte Preis ist laut Betreiber der Tarif für Ad-hoc-Zahlung (OCPI-Tarifart AD_HOC_PAYMENT).');
  else if (o.payBasis !== 'afir' && o.kind === 'adhoc' && st?.payCaps?.length) notes.push('Ob der angezeigte Preis auch bei Kartenzahlung gilt, meldet der Betreiber nicht ausdrücklich (keine Ad-hoc-Tarifart).');
  return { rows: [...rows.values()], notes, card, known: [...rows.values()].some(r => r.s !== '?') || !!card };
}

// Passt das Angebot zum Zahlungsprofil? true | false | null (unklar)
export function payFits(o, st, profile, pm = payMatrix(o, st)) {
  const cc = profile.visa || profile.mastercard;
  const has = { giroTerm: profile.girocard, ccTerm: cc, contactless: cc || profile.girocard || profile.applepay || profile.googlepay, qr: cc, onlineCc: cc, applepay: profile.applepay, googlepay: profile.googlepay,
    paypal: profile.paypal, appNoReg: true, app: profile.apps, rfid: profile.rfid, tesla: profile.tesla };
  if (pm.rows.some(r => r.s === 'ja' && has[r.k])) return true;
  if (pm.card && pm.card.s === 'ja' && (cc || profile.maestro)) return true;
  if (o.payBasis === 'afir') return cc ? true : null;           // gesetzlich: gängiges Zahlungsmittel
  const anyKnown = pm.rows.some(r => r.s === 'ja') || pm.card?.s === 'ja';
  return anyKnown ? false : null;
}

// Nutzbarkeitsstufe: belegt | gesetzlich | unklar | nein
export const LEVEL = { belegt: 'Zahlungsweg belegt und passend', gesetzlich: 'Ad-hoc mit Kredit-/Debitkarte gesetzlich vorgeschrieben – Form nicht gemeldet', unklar: 'Nutzbarkeit ungeklärt', nein: 'nicht im Zahlungsprofil' };
export function usability(o, st, profile) {
  if (o.kind === 'average' || o.kind === 'info') return { level: 'unklar', text: 'Durchschnitts-/Freitextangabe – kein verbindlicher Preis dieses Ladepunkts' };
  // 2.8: eigener Vertragstarif laut persönlichem Ladeprofil, dem Betreiber dieser Station belegt zugeordnet
  if (o.mine && o.kind === 'contract') return { level: 'belegt', text: `Dein Tarif (${o.provider}) – dem Betreiber dieser Station laut veröffentlichtem Tarif zugeordnet`, pm: payMatrix(o, st) };
  const pm = payMatrix(o, st), fit = payFits(o, st, profile, pm);
  if (fit === false) return { level: 'nein', text: LEVEL.nein, pm };
  if (fit === null) return { level: 'unklar', text: o.payBasis === 'afir' ? 'Ad-hoc-Zahlung vorgeschrieben, aber keines deiner Zahlungsmittel (Visa/Mastercard) ist dafür gesichert' : 'Zahlungsweg/Voraussetzungen nicht belegt – nicht als sicher nutzbar ausgewiesen', pm };
  const direct = pm.rows.some(r => r.s === 'ja') || pm.card?.s === 'ja';
  if (o.payBasis === 'afir' && !direct) return { level: 'gesetzlich', text: LEVEL.gesetzlich, pm };
  const needsAcc = ['operator', 'contract', 'app', 'roaming'].includes(o.kind);
  if (needsAcc && !o.requires && !o.own) return { level: 'unklar', text: 'Konto/App/Karte nötig – Voraussetzungen nicht vollständig belegt', pm };
  return { level: 'belegt', text: LEVEL.belegt, pm };
}
export const RECOMMENDABLE = lv => lv === 'belegt' || lv === 'gesetzlich';

// Nutzungsvoraussetzungen und Nebenkosten
export function requirements(o, st) {
  const out = [];
  const acc = { adhoc: 'kein Konto, keine App, keine Registrierung', 'tesla-adhoc': 'Tesla-App mit Konto (Nicht-Tesla-Fahrzeug)', tesla: 'Tesla-Konto mit hinterlegter Zahlungsart', operator: 'Kundenkonto beim Betreiber', contract: 'Vertrag/Konto beim Anbieter', app: 'App-Konto bzw. Mitgliedschaft', roaming: 'Ladekarte/App des Roaminganbieters (Vertrag)', promo: 'Bedingungen der Aktion beachten' }[o.kind];
  if (acc) out.push(['Konto/App/Karte', acc]);
  if (o.requires) out.push(['Voraussetzung laut Quelle', o.requires]);
  if (o.membership) out.push(['Mitgliedschaft/Abo', o.membership]);
  const fees = [o.session ? `Start-/Grundgebühr ${eurS(o.session)} €` : '', o.minute ? `Zeitpreis ${eurS(o.minute.v)} €/min${o.minute.from ? ' ab ' + o.minute.from + ' min' : ''}${moreFees(o.minute)}` : '', o.idle ? `Blockiergebühr ${eurS(o.idle.v)} €/min ab ${o.idle.from} min${o.idle.cap != null ? `, max. ${eurS(o.idle.cap)} €` : ''}` : '', o.monthly ? `Grundgebühr ${eurS(o.monthly)} €/Monat (nicht je Ladevorgang eingerechnet)` : '', o.idleNote || ''].filter(Boolean);
  out.push(['Gebühren', fees.length ? fees.join(' · ') : 'keine Start-, Zeit- oder Blockiergebühr gemeldet (nicht ausgeschlossen)']);
  const x = st?.osm?.how === 'op' ? st.osm.x : null;
  const park = [x?.pf ? `Parken ${x.pf === 'no' ? 'kostenlos' : x.pf === 'yes' ? 'kostenpflichtig' : x.pf}` : '', x?.ms ? `Höchstparkdauer ${x.ms}` : '', x?.chg ? `Preistext: ${x.chg}` : '', x?.pfc ? `Parkgebühr zeitabhängig: ${x.pfc}` : '', x?.ac ? `Zugang zeitabhängig: ${x.ac}` : '', x?.bar ? `Zufahrt: ${({ lift_gate: 'Schranke', gate: 'Tor', toll_booth: 'Kassenhäuschen' })[x.bar] || x.bar}` : ''].filter(Boolean);
  if (park.length) out.push(['Parken (OpenStreetMap)', park.join(' · ')]);
  out.push(['Kartenreservierung', o.preauth != null ? `Vorautorisierung ${eurS(o.preauth)} € laut ${o.source || 'Quelle'} (wird nach dem Laden freigegeben)` : (o.payBasis === 'afir' || o.kind === 'adhoc') ? 'Höhe einer möglichen Vorautorisierung auf der Karte nicht gemeldet' : 'nicht gemeldet']);
  if (o.payUrl || x?.web) out.push(['Zahlungs-/Betreiberseite', o.payUrl || x.web, 'url']);
  return out;
}
const eurS = v => (+v).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Preisunterschiede zwischen mehreren belegten Tarifen einer Station
export function spread(offers) {
  const p = offers.filter(o => o.energy != null && o.kind !== 'info' && o.kind !== 'tesla-unknown');
  if (p.length < 2) return null;
  const s = [...p].sort((a, b) => a.energy - b.energy), lo = s[0], hi = s[s.length - 1];
  if (hi.energy - lo.energy < 0.005) return null;
  return { lo, hi, diff: hi.energy - lo.energy, text: `Belegte Tarife reichen von ${num(lo.energy)} (${kindLabel(lo)}) bis ${num(hi.energy)} (${kindLabel(hi)}) – Unterschied ${eurS(hi.energy - lo.energy)} €/kWh.` };
}

// ---------- Physisches Kartenterminal (2.7) ----------
// Nur positiv belegte Terminals zählen (eigene Erfassung, Recherche mit Quelle, OSM bei gesicherter Zuordnung).
// AFIR-Pflicht allein ist kein Nachweis; „unbekannt“ ist nicht „nicht vorhanden“.
export function terminalInfo(o, st) {
  if (!o) return { confirmed: false, cls: 'unknown', kinds: [], text: 'Zahlungsweg unbekannt' };
  const pm = payMatrix(o, st), row = k => pm.rows.find(r => r.k === k);
  const kinds = [['giroTerm', 'girocard'], ['ccTerm', 'Kreditkarte'], ['contactless', 'kontaktlos']].filter(([k]) => row(k)?.s === 'ja');
  if (kinds.length) return { confirmed: true, cls: 'term', kinds: kinds.map(x => x[1]), src: row(kinds[0][0]).src, text: `Kartenterminal bestätigt: ${kinds.map(x => x[1]).join(', ')} (laut ${row(kinds[0][0]).src})` };
  const browser = ['qr', 'onlineCc'].some(k => row(k)?.s === 'ja'), noTerm = ['giroTerm', 'ccTerm', 'contactless'].every(k => row(k)?.s === 'nein');
  if (browser && noTerm) return { confirmed: false, cls: 'browser', kinds: [], text: 'nur Browser-/QR-Zahlung belegt – kein Kartenterminal' };
  if (browser) return { confirmed: false, cls: 'browser', kinds: [], text: 'Browser-/QR-Zahlung belegt; Kartenterminal nicht belegt' };
  return { confirmed: false, cls: 'unknown', kinds: [], text: o.payBasis === 'afir' ? 'Kartenterminal nicht belegt (AFIR-Pflicht ist kein Nachweis eines Terminals)' : 'Kartenterminal nicht belegt (unbekannt – nicht „nicht vorhanden“)' };
}

// 2.17: Zugangsbewertung unabhängig von Preis/Zahlung/Betrieb. Quellen: OSM access (nur bei Betreiber-Zuordnung oder OSM-eigener Station),
// OCM-Nutzungstyp. Ergebnis: public | restricted (Kunden/Gäste/Mitglieder) | private | unknown. Preisangabe ist kein Zugangsnachweis.
// 2.26 Datenqualitäts-Firewall: Zugangstexte (Name/Standortname/Zugangshinweis, alle Quellen) – Firmen-, Mitarbeiter-, Flotten- und Privatlader
const TEXT_PRIVATE = /(^|[^a-zäöüß])(mitarbeiter\w*|belegschaft|personalparkpl\w*|fuhrpark|flotte\w*|ladeflotte\w*|dienstfahrzeug\w*|dienstwagen|firmenfahrzeug\w*|firmenlad\w*|firmenpark\w*|firmen-?gelände|betriebsgelände|betriebshof|werksgelände|werksparkpl\w*|werkstor|haupttor|innengelände|werkstatthof|(?:fahrzeug|auslieferungs|montage|produktions|lager|flash)halle|parkplatz tor \w+|werksverkehr|privé|priv[ée]{1,2}|nur für (?:mitarbeiter|bewohner|mieter|angestellte)|employees?|staff|fleet|company cars?|privatparkplatz|privat(?:e|o|a|i)?|nicht öffentlich\w*|reserviert|riservat[oaie](?! a)|dipendenti|(?:solo|esclusivamente) (?:per )?(?:i )?(?:residenti|condomini))(?![a-zäöüß])/i;
const ADDR_PRIVATE = /nicht öffentlich|nur für mitarbeiter|mitarbeiterpark/i; // in der Adresse nur eindeutige Zusätze: „Am Werkstor“ oder „Betriebshof“ sind dort Straßennamen
const TEXT_CUSTOMERS = /(^|[^a-zäöüß])(nur für (?:kunden|gäste|besucher|patienten)|kundenparkplatz|gästeparkplatz|customers? only|guests? only|(?:solo|esclusivamente|riservat[oaie] a[li]*) (?:per )?(?:i )?(?:clienti|ospiti))(?![a-zäöüß])/i;
// 3.8.0 „Kunden“ ist nicht gleich „Kunden“: Im Handel, in Gastronomie, Hotel, Freizeit und öffentlichem Parkhaus kann jeder Kunde sein. Bei einem Betrieb nur, wer dort zu tun hat.
// Welche Art Standort es ist, muss belegt sein: amtliche Bezeichnung (Register, reg.shop/guest), Standortfläche aus OpenStreetMap oder der Name eines Handelsparkplatzes.
const GUEST_KIND = /^(hotel|motel|restaurant|schnellrestaurant|café|raststätte|rastplatz|tankstelle)$/i;
const FIRM_SITE = /besucher(?!zentrum|bergwerk)|gäste ?(?:&|und) ?besucher|firmenbesuch|geschäftskunden|betriebsrestaurant|kantine/i;
export const siteType = st => FIRM_SITE.test(st?.siteName || '') && !st?.reg?.shop && !st?.reg?.guest ? 'firm' : isRetail(st) ? 'shop' : st?.reg?.guest || GUEST_KIND.test(st?.siteKind || '') || ((st?.reg?.net || st?.reg?.pub) && /parkhaus|tiefgarage|parkgarage/i.test(st?.siteName || '')) || /hotel|guest/i.test(st?.usage || '') ? 'guest' : st?.reg?.firm ? 'firm' : null;
// Reine Lkw-Ladeplätze: öffentlich, aber nicht für Pkw. Hier nur Gattungswörter; Betreiber, die Pkw grundsätzlich ausschließen, kennzeichnet die Registeraufbereitung (reg.truck).
const TRUCK_TXT = /(^|[^a-zäöüß])(truck only|truck charging|park your truck|nur (?:für )?lkw|nur für lastwagen)(?![a-zäöüß])/i;
const TRUCK_ADDR = /\((?:nur )?lkw\)|nur (?:für )?lkw/i; // „LKW Autohof“ in der Adresse ist nur eine Ortsangabe
// 3.9.1: Standort eines Betriebs (Gattungswörter, Standortfläche oder Firmenname mit Rechtsform, der nicht zum Betreiber gehört)
const FIRM_KIND = /^(autohaus|hotel|motel|geschäftsgebäude)$/i;
// Gattungswörter für Betriebs-, Büro-, Hotel- und Dienstgelände oder eine genannte Einschränkung, auch in Zusammensetzungen („Sporthotel“, „Betriebsparkplatz“). Wörter, die zum Betreiber selbst gehören, zählen nicht.
const HOUSE = /(^|[^a-zäöüß])(autohaus|autosalone|autofficina|concession(?:ario|aria)|albergo|[a-zäöüß]*(?:hotel|motel|novotel|gasthof|gasthaus|gästehaus|pension|resort|wirt)|residence|agriturismo|chalet|[a-zäöüß]*büro(?:s|haus|gebäude|park|zentrum)?|offices?|headquarters?|hauptsitz|verwaltung|(?:konzern|unternehmens|firmen|verwaltungs)[a-zäöüß]+|firma|uffici[oa]?|sede|aziend[ae]|aziendal[ei]|stabilimento|betriebs?[a-zäöüß]*|personal[a-zäöüß]*|bedienstete[a-zäöüß]*|mitarbeit[a-zäöüß]*|lehrer[a-zäöüß]*|wohn(?!mobil|wagen)[a-zäöüß]*|residenz(?:en|e)?|condomini[oa]?|mieter[a-zäöüß]*|bewohner[a-zäöüß]*|anrainer[a-zäöüß]*|mitglieder[a-zäöüß]*|soci|zentrale(?=\s*$)|werke|werk(?= [a-z0-9])|werks?(?:gelände|parkplatz|tor|verkehr|ausfahrt|einfahrt)|fabrik[a-zäöüß]*|produktion[a-zäöüß]*|logistik[a-zäöüß]*|lager(?!haus)[a-zäöüß]*|magazzino|[a-zäöüß]*kammer|rotes kreuz|croce rossa|feuerwehr[a-zäöüß]*|polizei[a-zäöüß]*|bauhof|[a-zäöüß]*meisterei|kaserne|reserved|reserviert[a-zäöüß]*|riservat[oaie]|ospiti|dipendenti|clienti|nur für|only|solo per)(?![a-zäöüß])/gi;
const STREET = /(stra(?:ß|ss)e|str|gasse|weg|allee|ring|platz)$/; // „Lagerstraße“, „Feuerwehrplatz“ sind Adressen
const houseOf = st => { const own = `${st.op || ''}`.toLowerCase().split(/[^a-z0-9äöüß]+/); return [st.name, st.siteName, st.osm?.name, st.osm?.site].some(n => n && (FIRM_SITE.test(n) || [...String(n).replace(/e[- ]werk/gi, 'ewerk').matchAll(HOUSE)].some(m => { const w = m[2].toLowerCase(); return !own.includes(w) && !(STREET.test(w) && !/(park|stell|lade)platz$/.test(w)); }))); };
const LEGAL_FORM = /(^|[^a-zäöüß(])(gmbh|mbh|kgaa|se|ges\.? ?m\.? ?b\.? ?h|gen\.? ?m\.? ?b\.? ?h|e?gen|kg|ohg|og|ag|e\. ?[uv]\.?|eu|ltd|s\.? ?p\.? ?a|s\.? ?r\.? ?l|s\.? ?n\.? ?c|s\.? ?a\.? ?s)(?![a-zäöüß])/i;
// Zum Betreiber gehört ein Firmenname nur, wenn er alle Betreiberwörter enthält; besteht der Betreiber aus einem einzigen Wort (oft der Ort), auch dessen Rechtsform: „Linz Textil GmbH“ ist nicht „Linz AG“
const FORM = /^(gmbh|mbh|kgaa|se|ges|gen|kg|ohg|og|ag|co|ltd|spa|srl|snc|sas|s|p|a|r|l)$/, nameWords = s => String(s || '').toLowerCase().split(/[^a-z0-9äöüß]+/).filter(Boolean);
const ownName = (n, op) => { const o = nameWords(op), w = o.filter(x => !FORM.test(x)), l = nameWords(n); return w.length > 0 && w.every(x => l.includes(x)) && (w.length > 1 || o.length === 1 || l.join(' ').includes(o.slice(0, 2).join(' '))); };
const foreignFirm = st => [st.name, st.siteName, st.osm?.name].some(n => n && LEGAL_FORM.test(String(n).replace(/\d+\.?\s*og(?![a-zäöüß])/gi, '')) && !ownName(n, st.op)); // „1. OG“ ist ein Stockwerk
// Nach der Bezeichnung selbst ein Lade- oder Energieanbieter (Gattungswörter)
const LADER = /lade|charg|strom|energie|power|netz|mobil|stadtwerk|e-?werk/i;
const dDE = d => d ? new Date(d).toLocaleDateString('de-DE') : 'unbekannt';
const regText = r => r.src ? r.src : r.k === 'net' ? 'öffentliches Ladenetz laut Ladesäulenregister' : r.by === 'site' ? 'Standort im Ladesäulenregister' : 'Ladesäulenregister';
export function accessClass(st) {
  const x = st?.osm && (st.osm.how === 'op' || st.src === 'osm') ? st.osm.x : null;
  const a = (x?.a || '').toLowerCase(), u = `${st?.usage || ''}`.toLowerCase();
  // 3.5: Deutschland: AFIR/OCM/OSM melden Standorte und Preise, belegen aber keinen öffentlichen Zugang. Maßgeblich ist st.reg (Ladesäulenregister der Bundesnetzagentur, access.js).
  const reg = st?.reg || null, afir = ['afir', 'mobi'].includes(st?.src), proof = reg?.k === 'reg' || reg?.k === 'net' || !!st?.kwi || (reg?.k === 'thin' && /^(yes|permissive)$/.test(a)); // amtlicher Eintrag ohne Zugangsangabe: nur mit ausdrücklichem access=yes (OSM, derselbe Betreiber)
  const REG = reg?.src || 'Ladesäulenregister';
  const official = ['ndw', 'ch', 'fr', 'odh', 'kwi'].includes(st?.src) || proof; // kwi: Tesla Supercharger (öffentlich)
  const saysPublic = /^public/.test(u) || official; // ausdrückliche Gegenangabe „öffentlich“ (OCM-Nutzungstyp oder amtliches Register)
  const txt = `${st?.name || ''} ${st?.op || ''} ${st?.siteName || ''} ${st?.src === 'osm' || st?.osm?.how === 'op' ? st?.osm?.name || '' : ''}`;
  let osmLimit = /^(private|no|employees|staff|residents)$/.test(a) ? 'private' : /^(customers|permit|destination|delivery)$/.test(a) ? 'restricted' : null;
  let how = a ? `OSM access=${a}` : '';
  if (!osmLimit && (TEXT_PRIVATE.test(txt) || ADDR_PRIVATE.test(st?.addr || ''))) { osmLimit = 'private'; how = 'Bezeichnung nennt nicht öffentlichen Zugang'; }
  else if (!osmLimit && TEXT_CUSTOMERS.test(txt)) { osmLimit = 'restricted'; how = 'Bezeichnung: nur für Kunden/Gäste'; }
  if (reg?.truck || TRUCK_TXT.test(txt) || TRUCK_ADDR.test(st?.addr || '')) return { cls: 'restricted', kind: 'truck', text: 'nur für Lkw (Ladeplatz für schwere Nutzfahrzeuge)' };
  if (reg?.priv) { osmLimit = 'private'; how = 'Register-Standortangabe nennt nicht öffentlichen Zugang'; }
  const site = siteType(st), firmTxt = 'nur für Besucher oder Geschäftskunden eines Betriebs';
  if (site === 'firm' && (reg?.firm || reg?.cust || osmLimit === 'restricted')) return { cls: 'restricted', kind: 'company', text: `${firmTxt} (${reg?.firm || reg?.cust ? REG : 'OpenStreetMap'})` };
  // 3.5: „nur Kunden“ in OSM an einem im Register geführten Standort eines öffentlichen Ladenetzes (z. B. Handelsparkplatz) ist eine Parkbedingung, kein Widerspruch
  if (osmLimit === 'restricted' && a === 'customers' && reg?.cust && (reg.net || reg.road)) osmLimit = null; // Register und OSM nennen dieselbe Bedingung: unten entscheidet die Standortart
  if (osmLimit === 'restricted' && a === 'customers' && (reg?.k === 'net' || (reg?.k === 'reg' && (reg.net || reg.road)))) return { cls: 'public', level: 'reg', note: 'Kundenparkplatz (OSM)', text: `öffentlich (${regText(reg)}) · Kundenparkplatz` };
  // 2.26: widersprüchliche Quellen (AFIR/Register/OCM „öffentlich“ gegen Einschränkung) – die Meldung allein übersteuert nie; Ergebnis: nicht nachweislich öffentlich
  if (osmLimit && (saysPublic || afir)) return { cls: 'conflict', text: `widersprüchlich: ${official ? 'Register' : afir ? 'AFIR-Meldung' : 'OCM'} „öffentlich“, aber ${how}` };
  if (osmLimit === 'private' || /private|staff|residents|employees/.test(u)) return { cls: 'private', text: a || how ? `privat (${how})` : 'privat (OCM)' };
  // kind 'customers' (Kunden/Gäste/Besucher – per Einstellung „Kundenparkplätze“ freischaltbar) vs. 'permit' (Genehmigung/Lieferverkehr – nie)
  if (osmLimit === 'restricted') return { cls: 'restricted', kind: /^(customers|destination)$/.test(a) || /Kunden|Gäste/.test(how) ? (site === 'shop' || site === 'guest' ? 'customers' : 'company') : 'permit', text: a === 'customers' ? (site ? 'nur für Kunden (OSM)' : 'nur für Kunden eines Betriebs (OSM)') : a === 'permit' ? 'nur mit Genehmigung (OSM access=permit)' : `eingeschränkt (${how})` };
  if (/hotel|guest|customers|visitors/.test(u)) return { cls: 'restricted', kind: site === 'shop' || site === 'guest' ? 'customers' : 'company', text: `eingeschränkt (OCM: ${st.usage})` };
  if (reg && !proof) return { cls: 'unknown', reg: reg.k, text: reg.k === 'fail' ? `Zugang gerade nicht prüfbar (${reg.land ? 'Ländergrenzen' : 'Ladesäulenregister'} nicht erreichbar)` : reg.mix ? 'widersprüchlich: Der Betreiber meldet seine Standorte überwiegend „nur für Kunden/Besucher“ (Ladesäulenregister)' : reg.k === 'thin' ? `öffentlicher Zugang nicht belegt (Ladesäulenregister, Stand ${dDE(reg.stand)}: keine Angabe zur Zugangsbeschränkung, Firmen- oder Institutsstandort möglich)` : `öffentlicher Zugang nicht belegt (nicht im Ladesäulenregister der Bundesnetzagentur, Stand ${dDE(reg.stand)})` };
  if (afir && !proof) return { cls: 'unknown', text: 'öffentlicher Zugang nicht belegt (Preis-/Standortmeldung ist kein Zugangsnachweis)' };
  if (proof && reg) {
    // „Nur für Kunden/Besucher“ (Register) außerhalb öffentlicher Ladenetze und Schnelllader: bedingt zugänglich
    // 3.8.0 (Praxisfehler: Werksparkplatz als beste Empfehlung): Ist „nur Kunden/Besucher“ gemeldet, zählt die belegte Standortart. Öffentliche Ladenetze bleiben an Handel, Gastronomie, Parkhaus
    // und als Schnelllader sichtbar. Alle anderen Standorte mit dieser Angabe sind Betriebe: nie anzeigen, auch nicht mit der Einstellung „Kundenparkplätze“.
    // Schnelllader: Ladenetz oder ein nach seiner Art öffentlicher Betreiber. Meldet das Register einen anderen Betreiber, muss auch der Anbieter selbst einer sein oder die Standortart belegt.
    const fast = reg.hpc && (reg.net || (reg.open && (reg.by === 'op' || site || LADER.test(st.op || ''))));
    if (reg.cust && !reg.road && !fast && !(reg.net && site)) return site ? { cls: 'restricted', kind: 'customers', site, text: site === 'shop' ? `nur für Kunden des Markts (${REG})` : `nur für Gäste oder Parkkunden (${REG})` } : { cls: 'restricted', kind: 'company', text: `nur für Kunden/Besucher (${REG}), kein Beleg für allgemein nutzbaren Handels-, Gastronomie- oder Parkhausstandort${reg.mix ? '; Angaben des Betreibers widersprechen sich' : ''}` };
    return { cls: 'public', level: reg.k === 'net' ? 'net' : 'reg', note: reg.road ? null : reg.cust ? 'Parkplatz nur für Kunden/Besucher (Register)' : null, text: `öffentlich (${regText(reg)})${reg.road ? ' · Rastanlage' : reg.cust ? ' · Parkplatz nur für Kunden/Besucher' : ''}` };
  }
  if (/\b(business owner|private residence|private owner)\b/i.test(`${st?.op || ''}`)) return { cls: 'unknown', text: 'Betreiber ist ein Betrieb/Privatperson – öffentlicher Zugang nicht belegt' };
  if (/^(yes|permissive)$/.test(a) || saysPublic) return { cls: 'public', level: official ? 'reg' : 'dir', ...(st?.limUnk ? { note: 'Zugangseinschränkungen gerade nicht prüfbar' } : {}), text: official ? st?.limUnk ? 'öffentlich laut Verzeichnis; Einschränkungen gerade nicht prüfbar' : 'öffentlich' : 'öffentlich laut Verzeichnis (nicht amtlich bestätigt)' };
  // 3.9.1 Land ohne amtliches Verzeichnis, keine Angabe am Standort (access.js attachNets): Beleg ist das nachweislich öffentliche Ladenetz oder die Rastanlage bzw. Tankstelle. Auf Firmengelände genügt das nicht.
  if (st?.onet && !a && (!u || /unknown/.test(u))) {
    const firm = site === 'firm' || FIRM_KIND.test(st.osm?.kind || st.siteKind || '') || houseOf(st) || (site !== 'shop' && foreignFirm(st)), dc = (st.groups || []).some(g => g.cur === 'dc');
    if (firm) return { cls: 'unknown', kind: 'firm', text: 'Zugang ungeklärt (Standort eines Betriebs, keine Zugangsangabe)' };
    if (st.tight) return { cls: 'unknown', text: st.tight === '?' ? 'Zugang gerade nicht prüfbar (OpenStreetMap nicht erreichbar)' : `Zugang ungeklärt (Nachbarsäule laut OSM: ${st.tight})` }; // Säule desselben oder eines ungenannten Betreibers am selben Platz nennt eine Einschränkung
    if (st.onet.k !== 'dc' || dc) return { cls: 'public', level: 'onet', note: 'Zugang an dieser Station nicht einzeln angegeben', text: st.onet.k === 'road' ? 'öffentlich (Rastanlage oder Tankstelle, Zugang an dieser Station nicht einzeln angegeben)' : 'öffentliches Ladenetz (Zugang an dieser Station nicht einzeln angegeben)' };
  }
  return { cls: 'unknown', text: 'Zugang ungeklärt' };
}
// 2.26: einzige Regel für „darf in Ergebnissen/Karte/Empfehlungen erscheinen“: nachweislich öffentlich (oder Kundenparkplatz von Handel, Gastronomie, Hotel, Parkhaus mit ausdrücklicher Freigabe; Betriebe, Lkw-Plätze und genehmigungspflichtige nie)
export const accessShown = (acc, customerSites) => acc.cls === 'public' || (acc.cls === 'restricted' && acc.kind === 'customers' && !!customerSites);
// 3.5.1: dieselbe Regel für fertige Kandidatenlisten (Sammelpunkt vor jeder Ausgabe)
export const openOnly = (list, customerSites) => list.filter(c => accessShown(accessClass(c.st), customerSites));
