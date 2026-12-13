// 2.6 – Tariftransparenz und Zahlungssicherheit.
// Tarifart, zeitliche Gültigkeit, konkrete Zahlungswege, Nutzungsvoraussetzungen und Nutzbarkeitsstufe je Angebot.
// Grundsatz: nur ausweisen, was eine Quelle belegt. Ad-hoc-Laden wird nie mit physischer Bankkartenzahlung gleichgesetzt,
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

const hhmm = d => d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Berlin' });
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
  if (o.rate) return hasWin(o.rate.w) || (o.rate.p || []).some(c => hasWin(c.w));
  if (o.kwiRows) return o.kwiRows.some(r => r && r.some(v => v !== o.kwiRows[0][0]));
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
  const list = segs.slice(0, 8).map(s => `${hhmm(s.from)}–${hhmm(s.to)}: ${num(s.energy)}`).join(' · ');
  const nx = segs[1];
  return { timed: true, vat, segs, next: { at: nx.from, energy: nx.energy },
    text: `Jetzt ${num(cur.energy)} bis ${hhmm(nx.from)}, danach ${num(nx.energy)}. Nächste 24 h: ${list}.${until}`,
    short: `bis ${hhmm(nx.from)}, danach ${num(nx.energy)}` };
}

// Preiswechsel während des Ladevorgangs (Route/Ankunft)
export function changeDuring(o, start, minutes) {
  if (!o.priceAt || !isTimed(o) || !(minutes > 0)) return null;
  const seg = segments(o.priceAt, start, { hours: minutes / 60, step: 15 });
  if (seg.length < 2) return null;
  const n = seg[1];
  return { at: n.from, energy: n.energy, text: `Tarifwechsel während des Ladens um ${hhmm(n.from)} auf ${num(n.energy)}; wie der Betreiber einen laufenden Ladevorgang abrechnet (Startpreis oder anteilig), ist nicht veröffentlicht – gerechnet mit dem Preis bei Ankunft.` };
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
  const fees = [o.session ? `Start-/Grundgebühr ${eurS(o.session)} €` : '', o.minute ? `Zeitpreis ${eurS(o.minute.v)} €/min${o.minute.from ? ' ab ' + o.minute.from + ' min' : ''}` : '', o.idle ? `Blockiergebühr ${eurS(o.idle.v)} €/min ab ${o.idle.from} min` : '', o.idleNote || ''].filter(Boolean);
  out.push(['Gebühren', fees.length ? fees.join(' · ') : 'keine Start-, Zeit- oder Blockiergebühr gemeldet (nicht ausgeschlossen)']);
  const x = st?.osm?.how === 'op' ? st.osm.x : null;
  const park = [x?.pf ? `Parken ${x.pf === 'no' ? 'kostenlos' : x.pf === 'yes' ? 'kostenpflichtig' : x.pf}` : '', x?.ms ? `Höchstparkdauer ${x.ms}` : '', x?.chg ? `Preistext: ${x.chg}` : ''].filter(Boolean);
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
