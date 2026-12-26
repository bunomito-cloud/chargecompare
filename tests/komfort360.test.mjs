// 3.6 Favoriten, Komfortwünsche, Zugang zur Ladestation und Tarifzeitfenster. Register- und Zugangszeiten stammen aus den ausgelieferten Kacheln.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CAR_DEFAULTS, STATUS, planStops, recommend } from '../app/js/core.js';
import { ohText, parseOH, ohState } from '../app/js/oh.js';
import { normTile } from '../app/js/data.js';
import { attachAccess } from '../app/js/access.js';
import { gateOf, wcOf, foodOf, shopOf, wantOf, wants, ratingOf, poiKey, prefSpec, prefBonus, favOf, isPref, netOf, cheaperWindow, inCheapWindow, shiftDeparture, PREF_EUR, WANT_EUR } from '../app/js/wish.js';
const berlin = s => new Date(`${s}:00+01:00`); // Winterzeit
const TUE = '2027-01-12', SUN = '2027-01-17', NEUJAHR = '2027-01-01';
const st = (op, x = {}) => ({ id: op, op, name: op, addr: '', lat: 49.3, lon: 10.57, cc: 'DE', maxKw: 150, ...x });
const poi = (kat, name, d, x = {}) => ({ kat, name, art: name, raw: x.raw || { t: 'toilets', r: 'restaurant', c: 'cafe', s: 'supermarket', g: 'fuel' }[kat], d, lat: 49.3 + d / 111000, lon: 10.57, x: x.x || {}, oh: x.oh, onsite: d < 60, state: x.state ?? { known: true, open: true, until: 1320 } });
const cf = (...items) => ({ items });

test('Zugang: Registerzeit eines einzelnen Standorts sperrt nach 20 Uhr – ohne Übertragung auf die Kette', () => {
  const kauf = st('Kaufland', { reg: { oh: 'Mo-Sa 07:00-20:00', stand: '2026-12-08' } }), anderer = st('Kaufland', { lat: 50, lon: 11 });
  assert.equal(gateOf(kauf, berlin(`${TUE}T14:00`), 30).k, 'open');
  const zu = gateOf(kauf, berlin(`${TUE}T20:30`), 30); assert.equal(zu.k, 'closed'); assert.equal(zu.shut, true); assert.match(zu.text, /Ladesäulenregister \(Stand 08\.12\.2026\)/);
  const knapp = gateOf(kauf, berlin(`${TUE}T19:45`), 30); assert.equal(knapp.k, 'closing'); assert.equal(knapp.shut, true);
  assert.equal(gateOf(kauf, berlin(`${SUN}T12:00`), 30).k, 'closed');
  const g = gateOf(anderer, berlin(`${TUE}T20:30`), 30); assert.equal(g.shut, false); assert.equal(g.k, 'unsure'); assert.match(g.text, /nicht belegt/);
  const src = fs.readFileSync(new URL('../app/js/wish.js', import.meta.url), 'utf8'), body = src.slice(src.indexOf('export function gateOf'), src.indexOf('// ---------- Komfort')); assert.doesNotMatch(body, /kaufland|lidl|aldi|ansbach/i);
});
test('Zugang: Feiertag, unbekannt, rund um die Uhr und eigene Notiz bleiben unterscheidbar', () => {
  const r = st('Betreiber', { reg: { oh: 'Mo-Sa 07:00-20:00' } }), f = gateOf(r, berlin(`${NEUJAHR}T12:00`), 30); assert.equal(f.k, 'unsure'); assert.equal(f.shut, false);
  assert.equal(gateOf(st('Stadtwerke'), berlin(`${TUE}T23:00`), 30).k, 'unk');
  assert.equal(gateOf(st('Stadtwerke', { reg: { always: true } }), berlin(`${TUE}T23:00`), 30).k, 'always');
  const notes = [{ lat: 49.3, lon: 10.57, oh: 'Mo-Su,PH 07:00-20:00' }], own = gateOf(st('Stadtwerke', { reg: { always: true } }), berlin(`${TUE}T21:00`), 30, { notes });
  assert.equal(own.k, 'closed'); assert.match(own.text, /Zugang täglich 07:00–20:00 laut deiner Notiz/); // die strengere Angabe gilt
  assert.equal(gateOf(st('Stadtwerke', { lat: 49.31 }), berlin(`${TUE}T21:00`), 30, { notes }).k, 'unk'); // 1,1 km weiter: gilt nicht
});
test('Registerkacheln: Zugangszeiten sind auswertbar; Kaufland Ansbach nach 20 Uhr zu, Kaufland Feuchtwangen nicht belegt', async () => {
  let n = 0; const bad = []; for (const f of fs.readdirSync(new URL('../app/data/access/t/', import.meta.url))) for (const r of JSON.parse(fs.readFileSync(new URL(`../app/data/access/t/${f}`, import.meta.url)))) if (r[5]) { n++; if (!parseOH(r[5])) bad.push(r[5]); }
  assert.ok(n > 1000, String(n)); assert.deepEqual(bad, []); assert.equal(JSON.parse(fs.readFileSync(new URL('../app/data/access/meta.json', import.meta.url))).rev, 4);
  globalThis.fetch = async u => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(new URL('../app/data/access/' + String(u).split('/data/access/')[1].split('?')[0], import.meta.url))) });
  const mkK = (addr, lat, lon, kw) => ({ id: addr + kw, src: 'afir', cc: 'DE', op: 'Kaufland', name: 'Kaufland', addr, lat, lon, groups: [{ n: 2, cur: 'dc', kw, conn: ['ccs'], r: [] }] });
  const an = mkK('Ritter-von-Lang-Allee 7, 91522 Ansbach', 49.306436, 10.589467, 180), alt = mkK('Ritter-von-Lang-Allee 7, 91522 Ansbach', 49.305606, 10.588904, 93), fw = mkK('Dinkelsbühler Str. 34, 91555 Feuchtwangen', 49.161871, 10.326288, 82);
  await attachAccess([an, alt, fw]); const spaet = berlin(`${TUE}T20:30`);
  for (const x of [an, alt]) { assert.equal(gateOf(x, spaet, 20).k, 'closed'); assert.equal(gateOf(x, berlin(`${TUE}T14:00`), 20).k, 'open'); }
  assert.equal(gateOf(fw, spaet, 20).k, 'unsure'); assert.equal(gateOf(fw, spaet, 20).shut, false);
});
test('Zugangszeiten aus Betreibermeldungen: AFIR-Objekt und OCPI-Text werden lesbar, Unvollständiges bleibt unbekannt', () => {
  const week = (a, b, days) => ({ in: days.map(d => ({ t: [[a, b]], d: [d] })) });
  assert.equal(ohText(week('07:00', '20:00', [0, 1, 2, 3, 4, 5])), 'Mo-Sa 07:00-20:00'); assert.equal(ohText(week('00:00', '23:59', [0, 1, 2, 3, 4, 5, 6])), '24/7');
  assert.equal(ohText(week('06:00', '22:00', [0])), null); assert.equal(ohText({ x: 1 }), null); assert.equal(ohText(null), null); assert.equal(ohText('24/7'), '24/7');
  assert.equal(ohText('Mo 07:00-12:00; Mo 13:00-18:00; Tu 07:00-18:00; We 07:00-18:00'), 'Mo 07:00-12:00,13:00-18:00; Tu-We 07:00-18:00');
  const n = normTile({ id: 'x', o: 'Lidl', la: 49, lo: 11, oh: week('06:45', '20:15', [0, 1, 2, 3, 4, 5]) }, 'afir'); assert.equal(n.oh, 'Mo-Sa 06:45-20:15'); // vorher: Objekt → Absturz bei der Auswertung
  assert.equal(ohState(n.oh, berlin(`${TUE}T21:00`), { cc: 'DE' }).open, false); assert.equal(gateOf(n, berlin(`${TUE}T21:00`), 20).k, 'closed');
});
test('WC: bestätigt vor vermutet, Vermutung bleibt gekennzeichnet, geschlossene und private zählen nicht', () => {
  const l = wcOf(cf(poi('r', 'Gasthof', 40), poi('t', '', 120, { x: {} }))); assert.equal(l[0].sure, true); assert.equal(l[1].sure, false);
  const S = { comfortReq: { t: true } };
  const nur = wantOf(cf(poi('s', 'Kaufland', 80)), S); assert.equal(nur.parts[0].sure, false); assert.match(nur.parts[0].text, /WC vermutet/); assert.ok(nur.eur > 0 && nur.eur < WANT_EUR);
  assert.equal(wcOf(cf(poi('s', 'Kaufland', 80, { state: { known: true, open: false } }))).length, 0);
  assert.equal(wcOf(cf(poi('t', '', 50, { x: { a: 'private' } }))).length, 0);
  assert.equal(wcOf(cf(poi('s', 'Lidl', 50))).length, 0); // Discounter ohne übliches Kunden-WC: keine Vermutung
  const none = wantOf(cf(), S); assert.equal(none.parts[0].text, ''); assert.equal(none.eur, WANT_EUR); const unk = wantOf(null, S); assert.equal(unk.parts[0].lvl, null); assert.ok(unk.eur < WANT_EUR);
});
test('Gastronomie: unter vier Sternen scheidet aus, ohne Bewertung bleibt gekennzeichnet, nichts wird erfunden', () => {
  const a = poi('r', 'Lokal A', 50), b = poi('r', 'Lokal B', 90), c = cf(a, b), S = { comfortReq: { f: true }, ratings: { [poiKey(a)]: 'lo', [poiKey(b)]: 'hi' } };
  assert.deepEqual(foodOf(c, S).map(x => x.i.name), ['Lokal B']); assert.match(wantOf(c, S).parts[0].text, /ab 4 Sterne \(deine Angabe\)/);
  assert.match(wantOf(c, { comfortReq: { f: true } }).parts[0].text, /ohne Bewertung/); assert.equal(ratingOf({ ratings: { [poiKey(a)]: '4.7' } }, a), null);
  assert.equal(wcOf(c, S).some(x => x.i.name === 'Lokal A'), false);
});
test('Mehrfachauswahl: Wünsche addieren sich; Einkauf bevorzugt Märkte', () => {
  const S = { comfortReq: { t: true, f: true, s: true } }; assert.deepEqual(wants(S), ['t', 'f', 's']);
  const voll = wantOf(cf(poi('t', '', 40), poi('r', 'Lokal', 60), poi('s', 'Markt', 80)), S), leer = wantOf(cf(), S); assert.ok(voll.eur < 1); assert.equal(leer.eur, 3 * WANT_EUR);
  assert.equal(shopOf(cf(poi('s', 'Kiosk', 50, { raw: 'kiosk' }), poi('s', 'Markt', 90)))[0].i.name, 'Markt');
});
test('Favoriten: Anbieter, Station, Handelskette und Gastronomie; Marken nur als ganze Wörter', () => {
  const S = { pref: { nets: 'Aral; Mer', shops: 'dm; Kaufland', food: "McDonald's", fav: [{ name: 'X', lat: 49.3, lon: 10.57 }] } }, s = prefSpec(S);
  assert.ok(netOf('Aral', st('BP Europa SE'))); assert.ok(!netOf('Mer', st('Mercedes-Benz AG'))); assert.ok(netOf('Mer', st('Mer Germany GmbH'))); assert.ok(isPref(s, st('Egal')));
  const far = { lat: 50, lon: 12 }, t = l => favOf(s, st(l[0], far), cf(...(l[1] || []))).map(x => x.kind);
  assert.deepEqual(t(['Stadtwerke', [poi('r', 'McDonald’s', 90)]]), ['brand']); assert.deepEqual(t(['Stadtwerke', [poi('s', 'Edmund Moden', 90)]]), []); assert.deepEqual(t(['Kaufland']), ['brand']);
  assert.deepEqual(t(['Stadtwerke', [poi('s', 'dm', 90, { state: { known: true, open: false } })]]), []); // geschlossen: kein Mehrwert
});

// ---------- Wirkung in Planung und Ortssuche ----------
const mk = (id, km, price, x = {}) => ({ st: { id, op: x.op || id, name: id, addr: '', maxKw: x.kw || 150, lat: 49 - km / 111, lon: 11, cc: 'DE' }, kmAlong: km, detourKm: x.det ?? 0, detourDir: true, cur: 'dc', offer: { energy: price, status: STATUS.OK, payOk: true, kind: 'adhoc' }, payOk: true, useOk: true, avail: { kind: 'free' }, access: { cls: 'public' }, offers: [], ...x.o });
const car = { ...CAR_DEFAULTS, capacityKWh: 60, consumption: 18, socPct: 80, reservePct: 10, targetPct: 10, minStopPct: 10, tempC: null, lossDcPct: 0 };
test('Reiseplan: Favorit mit 10 km Mehrweg wird genommen, ein unsinnig weiter nicht; Reserven bleiben', () => {
  const run = det => { const c = [mk('Nah', 150, 0.45), mk('Fav', 152, 0.45, { det })], spec = prefSpec({ pref: { fav: [{ lat: c[1].st.lat, lon: 11 }] } }); assert.ok(!isPref(spec, c[0].st)); return planStops(c, car, 350, { pref: prefBonus(spec, { car }) }); };
  const p = run(10); assert.deepEqual(p.stops.map(s => s.c.st.id), ['Fav']); assert.ok(p.stops.every(s => s.arrivePct >= 10 - 1e-6) && p.arrivePct >= 10 - 1e-6);
  assert.deepEqual(run(45).stops.map(s => s.c.st.id), ['Nah']); // Umweg frisst mehr als 15 % der Ladeenergie
  const weit = planStops([mk('Nah', 150, 0.45), mk('Fav', 285, 0.45)], car, 350, { pref: c => c.st.id === 'Fav' ? 10 : 0 }); assert.ok(weit.stops.every(s => s.arrivePct >= 10 - 1e-6)); assert.equal(weit.stops[0].c.st.id, 'Nah'); // unerreichbarer Favorit ändert nichts an der Reserve
});
test('Reiseplan: zur Ankunft geschlossener Favorit wird übergangen, auch wenn erst der Plan die Ankunftszeit kennt', () => {
  const shut = { k: 'closed', shut: true, text: '' }, c = [mk('Offen', 150, 0.60), mk('Zu', 152, 0.30, { o: { eta: berlin(`${TUE}T21:00`), gateAt: t => t > berlin(`${TUE}T20:00`) ? shut : { k: 'open', shut: false } } })];
  const p = planStops(c, car, 350, { pref: x => x.st.id === 'Zu' ? PREF_EUR.station : 0 }); assert.deepEqual(p.stops.map(s => s.c.st.id), ['Offen']);
  const auf = planStops([c[0], { ...c[1], eta: berlin(`${TUE}T12:00`) }], car, 350, {}); assert.deepEqual(auf.stops.map(s => s.c.st.id), ['Zu']);
});
const place = (id, total, x = {}) => ({ st: st(id, { addr: x.addr || id }), cur: 'dc', distKm: x.km ?? 2, roadKm: x.km ?? 2, offer: { energy: total / 40, status: STATUS.OK, payOk: true, kind: 'adhoc' }, offers: [], payOk: true, useOk: true, avail: { kind: 'free' }, access: { cls: 'public', level: 'reg' }, cost: { total, minutes: x.min ?? 30, bought: 40, energy: total, trip: 0, fee: 0 }, ...x.o });
test('Ortssuche: Favorit und Wunsch bestimmen die Empfehlung mit offenem Mehrpreis; Geschlossenes nie', () => {
  const A = place('A', 20), B = place('B', 23), Z = place('Z', 12, { o: { gate: { k: 'closed', shut: true, text: '' } } }), wish = { eur: c => c.st.id === 'B' ? -4 : 0, fav: c => c.st.id === 'B', why: c => c.st.id === 'B' ? ['★ dein Anbieter B'] : [] }, o = { mode: 'place', car, profile: 'balanced' };
  assert.equal(recommend([A, B, Z], o)[0].c.st.id, 'A');
  const r = recommend([A, B, Z], { ...o, wish }); assert.equal(r[0].c.st.id, 'B'); assert.match(r[0].label, /Favorit/); assert.match(r[0].why, /3,00 € mehr/); assert.ok(!r.some(x => x.c.st.id === 'Z'));
  assert.equal(r.find(x => x.key === 'cheap').c.st.id, 'A'); // die günstigste Option bleibt sichtbar
});

// Unabhängiger Befund 25.12.2026: Kaufland Ansbach (Registerzeit Mo–Sa) stand am Feiertag auf Platz 1, weil „ungewiss“ nur ein Gewicht von 4 € war
test('Ungewisse Zufahrt ist nie Platz 1, solange es eine Option ohne diese Unsicherheit gibt – auch nicht als Favorit; sonst steht sie an der Überschrift', () => {
  const uns = { gate: { k: 'unsure', shut: false, text: 'heute Feiertag' } }, K = place('K', 12, { o: uns }), L = place('L', 13, { o: uns }), N = place('N', 30), U = place('U', 31, { o: { gate: { k: 'unk', shut: false, text: '' } } }), o = { mode: 'place', car };
  for (const profile of ['price', 'balanced', 'comfort', null]) { const r = recommend([K, L, N, U], { ...o, profile }); assert.equal(r[0].c.st.id, 'N', String(profile)); assert.match(r[0].why, /18,00 € billiger, aber: heute Feiertag/); const k = r.find(x => x.c.st.id === 'K'); assert.equal(k.key, 'cheap'); assert.match(k.label, /Zufahrt ungewiss$/); assert.equal(r.find(x => x.key === 'noapp').c.st.id, 'U'); assert.ok(r.every(x => (x.c.gate?.k === 'unsure') === /Zufahrt ungewiss$/.test(x.label))); }
  const wish = { eur: c => c.st.id === 'K' ? -10 : 0, fav: c => c.st.id === 'K', why: c => c.st.id === 'K' ? ['★ deine Station'] : [], risk: c => c.gate?.k === 'unsure' ? c.gate.text : '' }; assert.equal(recommend([K, N], { ...o, profile: 'balanced', wish })[0].c.st.id, 'N');
  const nur = recommend([K, L], { ...o, profile: 'balanced' }); assert.equal(nur[0].c.st.id, 'K'); assert.match(nur[0].label, /Zufahrt ungewiss$/);
  assert.equal(recommend([U, N], { ...o, profile: 'price' })[0].label, 'Günstigste bestätigte Option'); assert.equal(recommend([place('X', 10, { o: { gate: { k: 'unk', shut: false, text: '' } } }), N], { ...o, profile: 'price' })[0].c.st.id, 'X'); // „nicht angegeben“ bleibt unberührt
});
test('Reiseplan: Stopp mit ungewisser Zufahrt wird ersetzt; ohne Alternative bleibt er (mit Kennzeichnung) statt „kein Plan“', () => {
  const o = { eta: berlin(`${NEUJAHR}T12:00`), gateAt: () => ({ k: 'unsure', shut: false, text: '' }) }, U = mk('U', 150, 0.30, { o }), T = mk('T', 152, 0.70);
  assert.deepEqual(planStops([U, T], car, 350, { pref: c => c.st.id === 'U' ? 10 : 0 }).stops.map(s => s.c.st.id), ['T']); const p = planStops([U], car, 350, {}); assert.ok(!p.infeasible); assert.deepEqual(p.stops.map(s => s.c.st.id), ['U']);
});
test('Feiertag: täglich gleiche Zeiten gelten weiter, Mo–Sa nicht; Händlerparkplatz am Sonntag und Feiertag ungewiss', () => {
  const g = (oh, t, op = 'Stadtwerke') => gateOf(st(op, oh ? { oh } : {}), berlin(t), 30).k;
  assert.equal(g('Mo-Su 06:00-22:00', `${NEUJAHR}T12:00`), 'open'); assert.equal(g('Mo-Su 06:00-22:00', `${NEUJAHR}T23:00`), 'closed'); assert.equal(g('Mo-Sa 07:00-20:00', `${NEUJAHR}T12:00`), 'unsure'); assert.equal(g('Mo-Fr 07:00-20:00; Sa-Su 09:00-18:00', `${NEUJAHR}T12:00`), 'unsure'); assert.equal(g('Mo-Su 06:00-22:00; PH off', `${NEUJAHR}T12:00`), 'closed');
  assert.equal(g('', `${NEUJAHR}T12:00`, 'Lidl'), 'unsure'); assert.equal(g('', `${SUN}T12:00`, 'Lidl'), 'unsure'); assert.equal(g('', `${NEUJAHR}T12:00`), 'unk');
});

// ---------- Tarifzeitfenster ----------
const hour = t => +new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone: 'Europe/Berlin' }).format(t);
const zeit = { tod: true, energy: 0.6, status: STATUS.OK, priceAt: t => hour(t) >= 22 || hour(t) < 6 ? 0.3 : 0.6 };
test('Tarifzeitfenster: späteres günstiges Fenster wird gefunden, nicht aber hinter einer Schließzeit', () => {
  const at = berlin(`${TUE}T20:00`), w = cheaperWindow(zeit, at, { kWh: 40 }); assert.ok(w, 'Fenster fehlt'); assert.equal(hour(w.at), 22); assert.ok(Math.abs(w.save - 12) < 0.01);
  assert.equal(cheaperWindow(zeit, at, { kWh: 40, gate: () => ({ shut: true }) }), null); assert.equal(cheaperWindow(zeit, berlin(`${TUE}T07:00`), { kWh: 40 }), null); // 15 h warten: kein Vorschlag
  assert.ok(inCheapWindow(zeit, berlin(`${TUE}T23:00`))); assert.equal(inCheapWindow(zeit, at), null); assert.equal(cheaperWindow({ energy: 0.5, priceAt: () => 0.5 }, at, { kWh: 40 }), null);
});
test('Abfahrt verschieben: nur bei spürbarer Ersparnis und offenem Zugang', () => {
  const when = berlin(`${TUE}T20:15`), c = { ...mk('T', 100, 0.6), offer: zeit, eta: berlin(`${TUE}T21:15`) }, plan = { stops: [{ c, E: 30, cost: { bought: 30, minutes: 25 } }] }, now = berlin(`${TUE}T12:00`);
  const b = shiftDeparture(plan, when, { now }); assert.equal(b.min, 60); assert.ok(Math.abs(b.save - 9) < 0.01);
  assert.equal(shiftDeparture(plan, when, { now, gate: () => ({ shut: true }) }), null); assert.equal(shiftDeparture({ stops: [{ ...plan.stops[0], c: { ...c, offer: { energy: 0.6, priceAt: () => 0.6 } } }] }, when, { now }), null);
});
test('Anzeige: vermutetes WC ist nie als vorhanden ausgewiesen; Tabelle und Oberfläche trennen Zufahrt und Umgebung', () => {
  const ui = fs.readFileSync(new URL('../app/js/wishui.js', import.meta.url), 'utf8'); assert.match(ui, /Zufahrt zur Ladestation/); assert.match(ui, /Umgebung zur Ankunft/); assert.match(ui, /keine belastbaren Angaben/); assert.match(ui, /ohne kostenpflichtige Schnittstelle/);
  const src = fs.readFileSync(new URL('../app/js/poi.js', import.meta.url), 'utf8'); assert.match(src, /state: 'maybe'/); assert.match(src, /WC vermutet \(nicht eingetragen\)/);
});
