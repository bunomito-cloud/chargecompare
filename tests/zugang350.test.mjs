// 3.5: unabhängiger Praxisbefund (25.12.2026) als Regression: ein bestätigter Preis ist kein Zugangsnachweis. Dazu Preiszustände, Vorsichtsaufschläge, Zeitfenster, Tarife 2027.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { accessClass, accessShown } from '../app/js/tariff.js';
import { evidence, opTokens, hash, addrKey, attachAccess } from '../app/js/access.js';
import { recommend, placeProfile, CAR_DEFAULTS, STATUS, evalRate, inClock, priceState, riskEurKwh, planStops } from '../app/js/core.js';
import { normTile, teslaCheck, kwiSpan } from '../app/js/data.js';
import { infraOf } from '../app/js/poi.js';
const J = p => JSON.parse(fs.readFileSync(new URL('../app/data/' + p, import.meta.url), 'utf8'));
globalThis.fetch = async u => { const p = String(u).split('/data/access/')[1].split('?')[0]; return { ok: true, json: async () => J('access/' + p) }; };
const mk = (op, addr, lat, lon, cur = 'ac', kw = 22, x = {}) => ({ id: op + addr, src: 'afir', cc: 'DE', op, name: op, addr, lat, lon, groups: [{ n: 2, cur, kw, conn: [cur === 'dc' ? 'ccs' : 'type2'], r: [] }], ...x });
const FALL = [ // öffentliche AFIR-Meldungen (CC0), Stand 25.12.2026
  mk('SKF', 'Schrammstraße 5, 97421 Schweinfurt', 50.04006, 10.22423), mk('SKF', 'Uferstraße 2, 97421 Schweinfurt', 50.03294, 10.21886), mk('SKF', 'Hans-Böckler-Straße 1, 97421 Schweinfurt', 50.02909, 10.2284),
  mk('Techem Energy Services GmbH', 'Mainberger Straße 8, 97422 Schweinfurt', 50.0465, 10.23947), mk('Techem Energy Services GmbH', 'Conn Straße 2, 97505 Geldersheim', 50.05697, 10.16521),
  mk('FIRMENLADEN', 'Sigmundstr. 175/177, 90431 Nürnberg', 49.4444, 11.00772, 'ac', 3.7), mk('Data4', 'Sigmundstraße 1, 90431 Nürnberg', 49.4465, 11.0105)];
const OEFF = [mk('ALDI SE & Co. KG Helmstadt', 'Heckenweg 5, 97422 Schweinfurt', 50.0535, 10.2462), mk('ALDI SE & Co. KG Helmstadt', 'Schweinfurter Straße 122, 97464 Niederwerrn', 50.0592, 10.1846, 'dc', 150), mk('Kaufland', 'Hauptbahnhofstraße 4, 97424 Schweinfurt', 50.0353, 10.2085, 'dc', 60),
  mk('Lidl', 'In den Sutten 1, 97475 Zeil am Main', 50.0108, 10.5927, 'dc', 60), mk('Stadtwerke Schweinfurt', 'Schrammstraße 1, 97421 Schweinfurt', 50.04105, 10.22763), mk('Allego', 'Sigmundstr. 174, 90431 Nürnberg - Höfen', 49.4457, 11.00773, 'dc', 150),
  mk('reev GmbH', 'Sigmundstraße 147, 90431 Nürnberg', 49.4472, 11.01078)];

test('Praxisfälle Techem, SKF, FIRMENLADEN, Data4: kein Registerbeleg → nirgends angezeigt, auch nicht mit Kundenfreigabe', async () => {
  await attachAccess(FALL);
  for (const s of FALL) { const a = accessClass(s); assert.equal(s.reg.k, 'none', s.id); assert.notEqual(a.cls, 'public', s.id); assert.ok(!accessShown(a, true) && !accessShown(a, false), s.id); }
  assert.match(accessClass(FALL[0]).text, /nicht belegt \(nicht im Ladesäulenregister der Bundesnetzagentur, Stand \d/);
});
test('Institut im Register ohne Zugangsangabe (Würzburg, 250 kW): kein positiver Beleg, also ausgeblendet', async () => {
  const s = mk('Fraunhofer-Würzburg (ISC)', 'Neunerplatz 2, 97082 Würzburg', 49.79755, 9.91875, 'dc', 250); await attachAccess([s]); assert.equal(s.reg.k, 'thin'); assert.ok(!accessShown(accessClass(s), true));
});
test('Discounter, Stadtwerke, Ladenetze und Betreiber hinter einer Abrechnungsplattform bleiben sichtbar', async () => {
  await attachAccess(OEFF); for (const s of OEFF) { const a = accessClass(s); assert.equal(a.cls, 'public', `${s.id} ${a.text}`); assert.ok(accessShown(a, false)); }
  assert.equal(OEFF.at(-1).reg.by, 'site', 'Plattform: das Register nennt den Eigentümer am selben Standort');
});
test('Firmenlader mit Registereintrag wird nicht pauschal benachteiligt; „nur Kunden/Besucher“ = bedingt zugänglich', () => {
  const meta = { ops: {}, stand: '2026-12-08' }, st = mk('Muster Werke GmbH', 'Werkstraße 1, 12345 Ort', 50, 10), t = opTokens('Muster Werke GmbH').map(hash).join(' ');
  const cls = f => accessClass({ ...st, reg: evidence(st, [[50.0001, 10, f, t, '']], meta) }), cls2 = rows => accessClass({ ...st, reg: evidence(st, rows, meta) }).cls;
  assert.equal(cls(2).cls, 'public', '„Keine Beschränkung“ angegeben'); assert.equal(cls(32).cls, 'public', 'Betreiber nach seiner Art öffentlich');
  const thin = cls(0); assert.equal(thin.cls, 'unknown', 'eingetragen, aber ohne jede Zugangsangabe'); assert.match(thin.text, /keine Angabe zur Zugangsbeschränkung/); assert.ok(!accessShown(thin, true));
  assert.equal(accessClass({ ...st, osm: { how: 'op', x: { a: 'yes' } }, reg: evidence(st, [[50.0001, 10, 0, t, '']], meta) }).cls, 'public', 'amtlicher Eintrag und ausdrücklich access=yes');
  assert.equal(cls2([[50.0001, 10, 0, t, ''], [50.0005, 10, 2, t, '']]), 'public', 'gleicher Betreiber nennt am Standort „Keine Beschränkung“'); assert.equal(cls2([[50.0001, 10, 0, t, ''], [50.0005, 10, 1, t, ''], [50.0006, 10, 2, t, '']]), 'restricted', '„nur Kunden“ geht vor');
  const k = cls(1); assert.equal(k.cls, 'restricted'); assert.equal(k.kind, 'company', '3.8.0: Betrieb, auch mit Freigabe „Kundenparkplätze“ nie'); assert.ok(!accessShown(k, false) && !accessShown(k, true));
  assert.equal(cls(16 | 2).cls, 'conflict', 'Register nennt Mitarbeiterparkplatz'); assert.ok(!accessShown(cls(16), true));
  assert.equal(accessClass({ ...st, reg: evidence(st, [], meta) }).cls, 'unknown');
  assert.equal(evidence(st, [[50.0001, 10, 2, hash('andere'), '']], meta).k, 'none', 'fremder Betreiber nebenan ist kein Beleg');
  assert.equal(evidence(st, [[50.0001, 10, 2, hash('andere'), addrKey(st.addr)]], meta).by, 'site', 'gleiche Adresse und Ladeart');
  assert.equal(evidence(st, [[50.0001, 10, 6, hash('andere'), addrKey(st.addr)]], meta).k, 'none', 'dort nur Schnelllader registriert');
});
test('Preis- und Zugangsnachweis getrennt: Verzeichniseinträge und Preise belegen nichts; Widersprüche und Registerausfall bleiben draußen', () => {
  assert.equal(accessClass({ src: 'afir', op: 'X', offer: { status: STATUS.OK } }).cls, 'unknown');
  for (const src of ['ocm', 'osm']) assert.equal(accessClass({ src, cc: 'DE', op: 'Muster Werke', usage: 'Public', osm: { how: 'self', x: { a: 'yes' } }, reg: { k: 'none', stand: '2026-12-08' } }).cls, 'unknown', src);
  assert.equal(accessClass({ src: 'afir', reg: { k: 'reg', by: 'op' }, osm: { how: 'op', x: { a: 'private' } } }).cls, 'conflict');
  assert.equal(accessClass({ src: 'afir', reg: { k: 'reg', by: 'op' }, osm: { how: 'op', x: { a: 'customers' } } }).cls, 'conflict');
  const h = accessClass({ src: 'afir', reg: { k: 'reg', by: 'op', net: true }, osm: { how: 'op', x: { a: 'customers' } } }); assert.equal(h.cls, 'public'); assert.match(h.text, /Kundenparkplatz/);
  assert.match(accessClass({ src: 'afir', reg: { k: 'fail' } }).text, /nicht prüfbar/); assert.ok(!accessShown(accessClass({ src: 'afir', reg: { k: 'fail' } }), true));
  assert.equal(accessClass({ src: 'ocm', cc: 'AT', op: '(Business Owner at Location)', usage: 'Public' }).cls, 'unknown');
  assert.equal(accessClass({ src: 'ocm', cc: 'AT', op: 'Netz', usage: 'Public' }).level, 'dir');
});
test('Nachprüfung 25.12.: Regionalversorger und Autobahn-Rastanlagen sichtbar, Werke mit amtlichem Eintrag bleiben ausgeblendet', async () => {
  const vers = [mk('Ladenetz', 'Pendlerparkplatz A70, 97440 Werneck', 50.00391, 10.12094), mk('Ladenetz', 'Bahnhofstraße 27, 97490 Poppenhausen', 50.10024, 10.13947), mk('Ladenetz', 'Hofhaltung 2, 97505 Geldersheim', 50.04166, 10.15609)];
  const rast = [['A71 -  Maibacher Höhe West, 97490 Poppenhausen', 50.10151, 10.16167], ['A71 -  Maibacher Höhe Ost, 97490 Poppenhausen', 50.10091, 10.16378], ['A70 - Steinsäcker Süd, 97531 Theres', 50.00242, 10.42183], ['A70 - Steinsäcker Nord, 97531 Theres', 50.00359, 10.42005]].map(([a, la, lo]) => mk('Westfalen Weser Ladeservice GmbH', a, la, lo, 'dc', 400));
  const werk = [mk('Rexroth', 'Ernst-Sachs-Straße 100, 97424 Schweinfurt', 50.03011, 10.20577), mk('Rexroth', 'Röntgenstraße 5, 97424 Schweinfurt', 50.02572, 10.23343)];
  await attachAccess([...vers, ...rast, ...werk]);
  for (const s of [...vers, ...rast]) assert.equal(accessClass(s).cls, 'public', s.addr + JSON.stringify(s.reg));
  for (const s of rast) assert.match(accessClass(s).text, /Rastanlage/); for (const s of werk) { assert.equal(accessClass(s).cls, 'restricted', s.addr); assert.ok(!accessShown(accessClass(s), false), s.addr); } // Register: nur für Kunden/Besucher
  // „nur Kunden“ wird nur an amtlich benannten Rastanlagen und nur für Schnelllader zur Reisendeninfrastruktur
  const meta = { ops: {}, stand: '2026-12-08' }, X = mk('Muster GmbH', 'Weg 1, 12345 Ort', 50, 10, 'dc', 300), t = opTokens('Muster GmbH').map(hash).join(' '), c = (s, f) => accessClass({ ...s, reg: evidence(s, [[50, 10, f, t, '']], meta) }).cls;
  assert.equal(c(X, 4 | 1), 'restricted'); assert.equal(c(X, 4 | 1 | 64), 'public'); assert.equal(c(mk('Muster GmbH', 'Weg 1, 12345 Ort', 50, 10), 1), 'restricted');
  // fremder Eintrag an gleicher Stelle: Firmenname bleibt ohne Beleg, kommunaler Versorger (Register nennt die Tochterfirma) gilt
  const nb = o => evidence(mk(o, 'Weg, 12345 Ort', 50, 10, 'dc', 100), [[50.00005, 10, 4 | 2, 'fremd', '']], meta).k; assert.equal(nb('Stahlwerk Muster GmbH'), 'none'); assert.equal(nb('Stadtwerke Muster'), 'reg');
});
test('Registerabruf fällt ganz aus: bekannte Ladenetze bleiben sichtbar, alles Übrige ausgeblendet (nicht „privat“)', async () => {
  const f = globalThis.fetch; globalThis.fetch = async () => { throw new Error('offline'); };
  try {
    const A = await import('../app/js/access.js?ausfall'), L = [...OEFF, ...FALL].map(s => ({ ...s, reg: undefined })), r = await A.attachAccess(L); assert.equal(r.ok, false);
    const shown = L.filter(s => accessShown(accessClass(s), false)).map(s => s.op); for (const x of ['ALDI SE & Co. KG Helmstadt', 'Kaufland', 'Lidl', 'Allego']) assert.ok(shown.includes(x), x);
    for (const s of L.filter(s => FALL.some(x => x.id === s.id))) assert.ok(!accessShown(accessClass(s), true), s.id);
  } finally { globalThis.fetch = f; }
});
test('Stromart aus dem Register, wenn OSM keine nennt (AC/DC-Filter)', async () => {
  const s = mk('Stadtwerke Schweinfurt', '', 50.04128, 10.22736); s.src = 'osm'; s.groups = [{ n: 2, cur: 'unk', kw: null, conn: [], r: [] }]; await attachAccess([s]); assert.equal(s.groups[0].cur, 'ac'); assert.equal(s.groups[0].curSrc, 'reg');
});
const C = (id, total, minutes, x = {}) => ({ st: { id, op: id, name: id, lat: 50 + total / 1000, lon: 10, maxKw: minutes < 40 ? 150 : 50, src: 'afir' }, offer: { status: STATUS.OK, energy: .5, kind: 'adhoc', payOk: true }, cost: { total, minutes }, detourKm: 0, payOk: true, useOk: true, access: { cls: 'public', level: 'reg' }, ...x });
test('Hauptempfehlung vor Ort: Zugang nur laut Verzeichnis ist nie die „bestätigte“ Option', () => {
  const r = recommend([C('dir', 10, 30, { access: { cls: 'public', level: 'dir' } }), C('amtlich', 12, 30)], { mode: 'place', car: CAR_DEFAULTS, profile: 'price' });
  assert.equal(r[0].c.st.id, 'amtlich'); assert.match(r[0].label, /bestätigte/);
});
test('Lokale Empfehlung folgt dem Ladeprofil: Preis, Zeit, Komfort – innerhalb der Komfortgrenze', () => {
  const car = { ...CAR_DEFAULTS, current: 'dc', comfortPct: 15 }, L = [C('billig', 19, 83), C('flott', 20, 24), C('teuer', 25, 15)], top = (p, k = car) => recommend(L, { mode: 'place', car: k, profile: p })[0];
  assert.equal(top('price').c.st.id, 'billig'); const b = top('balanced'); assert.equal(b.c.st.id, 'flott'); assert.equal(b.key, 'best'); assert.match(b.why, /59 min schneller.*1,00 € mehr/);
  assert.equal(top('comfort').c.st.id, 'flott'); assert.equal(top('balanced', { ...car, comfortPct: 2 }).c.st.id, 'billig', 'eigene Komfortgrenze gilt'); assert.equal(top('balanced', { ...car, timeEurH: 0 }).c.st.id, 'billig', 'Zeitwert 0');
  assert.equal(recommend(L, { mode: 'place', car, profile: 'balanced' })[1].key, 'cheap', 'günstigste Option bleibt als Alternative sichtbar');
  assert.equal(placeProfile({ optMode: 'balanced', current: 'ac' }), 'price'); assert.equal(placeProfile({ optMode: 'balanced', current: 'dc' }), 'balanced'); assert.equal(placeProfile({ optMode: 'balanced', optChosen: true, current: 'ac' }), 'balanced'); assert.equal(placeProfile({ optMode: 'price', current: 'dc' }), 'price');
});
test('Zugangsdaten enthalten keine Betreibernamen; Kürzel in Pipeline und App identisch', () => {
  const m = J('access/meta.json'); assert.match(m.license, /CC BY 4\.0/); assert.ok(m.n > 90000 && m.tiles.length > 150);
  assert.ok(J('access/t/100_20.json').every(r => (r.length === 5 || (r.length === 6 && /^[A-Z][A-Za-z0-9 :;,-]*$/.test(r[5]))) && /^[a-z0-9 ]*$/.test(r[3] + r[4]) && r[3].split(' ').every(x => x.length <= 6)));
  assert.equal(m.ops[opTokens('Techem Energy Services GmbH').map(hash).sort().join('+')], 'none'); assert.equal(m.ops['*' + hash('aldi')], 'net');
});
test('Preiszustand: aktuell bestätigt, zuletzt bekannt, veraltet, widersprüchlich, unbekannt', () => {
  assert.equal(priceState({ status: STATUS.OK, energy: .5, kind: 'adhoc', payOk: true, useOk: true }).k, 'ok'); assert.equal(priceState(null).k, 'unk');
  const a = (d, s) => priceState({ status: STATUS.HINT, aged: true, agedDays: d, energy: .39, fetched: new Date(Date.now() - d * 864e5).toISOString(), check: s ? { state: s } : null }).k;
  assert.equal(a(15), 'last'); assert.equal(a(90), 'old'); assert.equal(a(90, 'same'), 'last'); assert.equal(a(15, 'changed'), 'conflict');
  const k = (d, s) => riskEurKwh({ aged: true, agedDays: d, check: s ? { state: s } : null }); assert.ok(k(15, 'same') < k(15) && k(15) < k(90) && k(90) < k(90, 'changed'), 'älter = vorsichtiger, nie ausgeschlossen');
});
test('Zeitfenster mit Sekunden (Frankreich): die volle Stunde gehört zum neuen Fenster', () => {
  assert.equal(inClock('10:00', '04:00:00', '10:00:00'), false); assert.equal(inClock('10:00', '10:00:00', '20:00:00'), true); assert.equal(inClock('23:59', '20:00', '23:59:59'), true); assert.equal(inClock('00:00', '20:00:00', '00:00:00'), false); assert.equal(inClock('02:00', '22:00', '04:00'), true);
  const r = { p: [{ t: 'kwh', v: .3, w: { in: [{ t: [['04:00:00', '10:00:00']] }] } }, { t: 'kwh', v: .57, w: { in: [{ t: [['10:00:00', '20:00:00']] }] } }] };
  assert.equal(evalRate(r, new Date('2026-12-25T09:00:00Z'), 'Europe/Paris').energy, .57);
});
test('Infrastruktur: ohne geladene Daten nie „nicht vorhanden“', () => { for (const x of infraOf({ id: 'x', lat: 1, lon: 1 }, 500, new Date())) assert.ok(['load', 'unk'].includes(x.state)); });
test('„Sparsam“ ist nie teurer als ein anderes Ladeprofil, auch wenn ein längerer Stopp in ein teureres Zeitfenster führt', async () => {
  const { planMain, planRest } = await import('../app/js/planner.js'); let seed = 11, adopted = 0, n = 0; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const st = (id, km, price, kw) => ({ st: { id, op: id, name: id, addr: '', maxKw: kw, lat: 49 - km / 111, lon: 11 }, kmAlong: km, detourKm: 0, detourDir: true, cur: 'dc', offer: { energy: price, status: STATUS.OK, payOk: true, kind: 'adhoc' }, payOk: true, useOk: true, access: { cls: 'public', level: 'reg' }, offers: [] });
  for (let i = 0; i < 150; i++) {
    const cands = [90, 150, 230, 300, 380].map((k, j) => st('S' + j, k, 0.3 + Math.round(rnd() * 20) / 100, [150, 250][Math.floor(rnd() * 2)])), at = 20 + Math.round(rnd() * 40);
    const reprice = (c, d) => c.kmAlong > 200 && d > at ? { ...c, offer: { ...c.offer, energy: c.offer.energy + 0.12 } } : c;
    const res = { mode: 'route', routeKm: 470, routeMin: 290, trip: { noStop: false }, cands, reprice, when: '2026-12-26T08:00:00Z' };
    const S = { car: { ...CAR_DEFAULTS, optMode: 'price', socPct: 80, minStopPct: 10 }, trip: {}, rt: {} }; planMain(res, S); const first = res.outPlan.total; planRest(res, S);
    const pr = res.cmp.find(x => x.mode === 'price'); if (!pr.feasible) continue; n++; const alone = planStops(cands, { ...CAR_DEFAULTS, optMode: 'price', socPct: 80, minStopPct: 10 }, 470, { mode: 'price', reprice: (c, d) => reprice(c, Math.round(d / 10) * 10), minPerKm: 290 / 470 }); /* wie im Planer: 10-Minuten-Schritte */ adopted += alone.total > pr.cost + 0.05; assert.ok(first <= pr.cost + 0.5, `erste Anzeige ${first} gegen ${pr.cost}`);
    for (const x of res.cmp) if (x.feasible) assert.ok(pr.cost <= x.cost + 0.051, `Fall ${i}: Sparsam ${pr.cost} > ${x.label} ${x.cost}`);
    assert.ok(Math.abs(res.outPlan.total - pr.cost) < 1e-9, 'angezeigter Plan = Zeile „Sparsam“');
  }
  assert.ok(n > 100 && adopted > 0, `geprüft ${n}, übernommen ${adopted}`);
});
test('Alternative „günstiger“ nur bei gleichem Akkustand am Ziel: gleicher Preis, früher gelegen → keine Schein-Ersparnis durch Kappen an der Ladegrenze', async () => {
  const { stopAdvice } = await import('../app/js/advice.js');
  const st = (id, km, price) => ({ st: { id, op: id, name: id, addr: '', maxKw: 250, lat: 49 - km / 111, lon: 11 }, kmAlong: km, detourKm: 0, detourDir: true, cur: 'dc', points: 12, offer: { energy: price, status: STATUS.OK, payOk: true, kind: 'adhoc' }, payOk: true, useOk: true, access: { cls: 'public', level: 'reg' }, offers: [] });
  const car = { ...CAR_DEFAULTS, optMode: 'price', optChosen: true, capacityKWh: 57.5, consumption: 17, socPct: 80, reservePct: 20, targetPct: 20, minStopPct: 10, maxChargePct: 90 };
  const adv = (alt, routeKm) => { const plan = planStops([st('B', 210, 0.39)], car, routeKm, { mode: 'price' }), cands = [st('A', 180, alt), st('B', 210, 0.39)]; assert.ok(!plan.infeasible && plan.stops.length === 1); return [stopAdvice({ mode: 'route', routeKm, trip: {}, plan, cands, profile: 'price' }, { car }).stops[0], plan]; };
  const [knapp, p] = adv(0.39, 440); assert.ok(p.stops[0].departPct > 85, 'Fall muss nahe der Ladegrenze liegen'); assert.equal(knapp.benefit, null); assert.equal(knapp.alternative, null);
  const [echt] = adv(0.29, 380); assert.equal(echt.benefit?.kind, 'cheaper'); assert.ok(echt.benefit.deltaCostEUR < -2 && echt.benefit.departPct <= 90.01); // echte Ersparnis bleibt sichtbar
});
