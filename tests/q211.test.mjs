// 2.11: Betreiberzuordnung, Länderbindung, Wien Energie, EnBW-Geltungsbereich, Tarifwechsel 15.12.2026,
// Belegung bei Zukunftsplanung, Qualität von Alternativen, Doppelungen. Stationen SYNTHETISCH, Tarife aus dem Katalog.
import test from 'node:test'; import assert from 'node:assert/strict';
import fs from 'node:fs';
import { offersFor } from '../app/js/data.js';
import { costOf, CAR_DEFAULTS, STATUS, priceClass, recommend, withFullAlt, occRelevant } from '../app/js/core.js';
import { operatorIds, planStatus } from '../app/js/contracts.js';
import { ocmDuplicate } from '../app/js/sites.js';
const catalog = { ...JSON.parse(fs.readFileSync(new URL('../app/data/contracts/catalog.json', import.meta.url))), status: {} };
const REG = catalog.operators;
const now = new Date('2026-12-14T12:00:00+01:00');
const base = { date: now, now, filters: { current: 'any', minKw: 0, ccsOnly: false }, research: [], profile: { visa: true, mastercard: true, applepay: true }, fxRates: {} };
const stn = (op, cc, groups = [['ac', 22]], o = {}) => ({ id: 'x:' + op + cc + JSON.stringify(groups), src: 'ocm', op, name: op, addr: o.addr || 'Teststraße 1', lat: o.lat ?? 48.2, lon: o.lon ?? 16.37, cc, ocmOp: o.ocmOp ?? null, groups: groups.map(([cur, kw]) => ({ n: 2, cur, kw, conn: [cur === 'dc' ? 'ccs' : 'type2'], r: [] })), rates: [], extra: [] });
const run = (st, mine = {}, extra = {}) => offersFor(st, { ...base, contracts: { catalog, mine }, ...extra });
const by = (r, id, kind) => r.all.find(o => o.providerId === id && (!kind || o.kind === kind));
const car0 = { ...CAR_DEFAULTS, lossPct: 0, tempC: 20 };

test('TankE Deutschland vs. TANKE Wien Energie: Betreiberliste mit Land und Schreibweise', () => {
  assert.deepEqual(operatorIds(stn('TankE GmbH', 'DE', undefined, { lat: 50.7, lon: 7.1 }), REG), ['tanke-de']);
  assert.ok(!operatorIds(stn('TANKE Wien Energie', 'AT'), REG).includes('tanke-de'), 'Großschreibung TANKE ist nicht TankE');
  assert.ok(operatorIds(stn('TANKE Wien Energie', 'AT'), REG).includes('wienenergie'));
  assert.ok(!operatorIds(stn('TankE GmbH', 'AT'), REG).includes('tanke-de'), 'TankE nur in Deutschland');
  // MAINGAU: deutsche Station mit Tarif, Wiener Station ohne – aktiviert und deaktiviert
  const de = stn('TankE GmbH', 'DE', [['ac', 22]], { lat: 50.7, lon: 7.1 });
  assert.equal(by(run(de, { maingau: 'standard' }), 'maingau', 'contract')?.energy, 0.52);
  assert.equal(by(run(de, {}), 'maingau'), undefined, 'MAINGAU deaktiviert -> kein MAINGAU-Preis');
  const at = run(stn('TANKE Wien Energie', 'AT'), { maingau: 'standard' });
  assert.equal(by(at, 'maingau', 'contract'), undefined, 'kein deutscher MAINGAU-Preis an österreichischer Station');
});

test('Wien Energie vs. TANKE Wien Energie, OCM-Betreiber-ID, gleiche Namen in anderen Ländern', () => {
  for (const op of ['TANKE Wien Energie', 'Wien Energie', 'Wien Energie GmbH']) assert.equal(by(run(stn(op, 'AT')), 'wienenergie')?.energy, 0.56, op);
  assert.equal(by(run(stn('Ladestation Karlsplatz', 'AT', [['ac', 11]], { ocmOp: 142 })), 'wienenergie')?.energy, 0.56, 'Zuordnung über OCM-Betreiber-ID 142');
  assert.equal(by(run(stn('Wien Energie', 'DE', [['ac', 22]], { lat: 48.1, lon: 11.5 })), 'wienenergie'), undefined, 'nicht außerhalb Österreichs');
  assert.ok(!operatorIds(stn('EVN (Bulgaria)', 'BG'), REG).includes('evn-at')); assert.ok(operatorIds(stn('EVN', 'AT'), REG).includes('evn-at'));
  assert.ok(!operatorIds(stn('Jet Charge (UK)', 'GB'), REG).includes('jet-de'));
  const lidlAT = stn('Lidl', 'AT'); assert.equal(by(run(lidlAT, { maingau: 'standard' }), 'maingau', 'contract'), undefined, 'Lidl Österreich: kein deutscher Tarif');
});

test('Deutsche Vertragstarife an österreichischen Ladepunkten: keine Übertragung', () => {
  const mine = { ewego: 'card', nergie: 'strom', aral: 'klassik', enbw: 's', ladeverbund: 'standard', maingau: 'vorteil' };
  for (const op of ['EWE Go', 'N-ERGIE', 'Aral pulse', 'EnBW (D)', 'Mainova', 'Allego']) {
    const r = run(stn(op, 'AT', [['dc', 150]]), mine, { filters: { current: 'dc', minKw: 50 } });
    assert.equal(r.all.filter(o => o.kind === 'contract').length, 0, op);
  }
  assert.ok(catalog.providers.every(p => p.plans.every(pl => (pl.rules || []).every(r => r.scope === 'partner' || r.cc))), 'jede Tarifregel hat eine Länderbindung');
});

test('Wien Energie: Direct Payment (unverbindlich, nur mit QR-Code) vs. Vertragstarif; bekannte/unbekannte Leistung; Standzeitzuschläge', () => {
  const r0 = run(stn('TANKE Wien Energie', 'AT', [['ac', 11]]));
  // 2.12: Direct Payment laut offizieller FAQ an allen öffentlich zugänglichen Ladesäulen -> Zahlungsweg belegt (QR + Kreditkarte)
  const d = by(r0, 'wienenergie'); assert.equal(d.energy, 0.56); assert.equal(d.payOk, true); assert.equal(d.preauth, 50);
  assert.equal(by(run(stn('TANKE Wien Energie', 'AT', [['ac', null]])), 'wienenergie').energy, 0.56, 'AC/DC gleicher Preis: unbekannte Leistung kostet den Preis nicht');
  const go = by(run(stn('TANKE Wien Energie', 'AT', [['ac', 11]]), { wienenergie: 'go' }), 'wienenergie', 'contract');
  assert.equal(go.energy, 0.43); assert.deepEqual(go.minute, { v: 0.05, from: 300, cap: 25 }); assert.equal(go.status, STATUS.HINT, 'ohne automatische Bestätigung -> unverbindlich');
  const dc = by(run(stn('TANKE Wien Energie', 'AT', [['dc', 150]]), { wienenergie: 'pro' }, { filters: { current: 'dc', minKw: 50 } }), 'wienenergie', 'contract');
  assert.equal(dc.energy, 0.36); assert.equal(dc.minute.from, 180); assert.equal(dc.monthly, 29.9);
  const unk = by(run({ ...stn('TANKE Wien Energie', 'AT', [['unk', null]]), src: 'osm', supplement: true }, { wienenergie: 'go' }), 'wienenergie', 'contract');
  assert.equal(unk.energy, 0.43); assert.equal(unk.minute.from, 180, 'Stromart unbekannt: frühester Zuschlag');
  assert.equal(Math.round(costOf(go, { energyKWh: 50, kw: 11, current: 'ac', car: car0, occupancyMin: 400 }).timeFee * 100) / 100, 5);
  assert.equal(costOf(go, { energyKWh: 50, kw: 11, current: 'ac', car: car0, occupancyMin: 2000 }).timeFee, 25, 'Obergrenze 25 €');
  assert.equal(by(run(stn('SMATRICS', 'AT'), { wienenergie: 'go' }), 'wienenergie', 'contract'), undefined, 'Partnernetz ohne Preis');
});

test('EnBW: Eigennetz vs. Fremdnetz, Tarifwechsel zum 15.12.2026, Geltungsbereich der Prüfung', () => {
  const own = stn('EnBW (D)', 'DE', [['dc', 300]], { lat: 49.0, lon: 8.4, ocmOp: 86 });
  const at = d => by(run(own, { enbw: 's' }, { date: new Date(d), filters: { current: 'dc', minKw: 50 } }), 'enbw', 'contract');
  assert.equal(at('2026-12-14T20:00:00+01:00').energy, 0.56); assert.equal(at('2026-12-15T08:00:00+01:00').energy, 0.54);
  assert.notEqual(at('2026-12-15T08:00:00+01:00').energy, 0.89, 'variable Fremdnetzpreise nie als Eigennetzpreis');
  const foreign = run(stn('Allego', 'DE', [['dc', 300]], { lat: 49.0, lon: 8.4 }), { enbw: 's' }, { date: new Date('2026-12-15T08:00:00+01:00'), filters: { current: 'dc', minKw: 50 } });
  const info = by(foreign, 'enbw'); assert.equal(info.kind, 'info'); assert.equal(info.energy, null); assert.match(info.why, /0,54–0,89/);
  // 2.12: Ladereport 2026 (S. 18) belegt L 0,39 bis 14.12.; ab 15.12. 0,37 rechnerisch abgeleitet
  assert.equal(by(run(own, { enbw: 'l' }, { date: new Date('2026-12-14T08:00:00+01:00'), filters: { current: 'dc', minKw: 50 } }), 'enbw', 'contract').energy, 0.39);
  assert.equal(by(run(own, { enbw: 'l' }, { date: new Date('2026-12-15T08:00:00+01:00'), filters: { current: 'dc', minKw: 50 } }), 'enbw', 'contract').energy, 0.37);
  // Regelweise Bestätigung: Prüfangabe zum Fremdnetz bestätigt NICHT den Eigennetzpreis
  const P = catalog.providers.find(p => p.id === 'enbw'), S = P.plans.find(p => p.id === 's');
  const cat = { ...catalog, status: { 'enbw/s': { ok: true, at: now.toISOString(), rules: [2, 3], failedRules: [] } } };
  assert.equal(planStatus(P, S, cat, now, 1).status, STATUS.HINT); assert.equal(planStatus(P, S, cat, now, 3).status, STATUS.OK);
  const bad = { ...catalog, status: { 'enbw/s': { ok: false, at: now.toISOString(), rules: [], failedRules: [3] } } };
  assert.equal(planStatus(P, S, bad, now, 3).status, STATUS.OLD); assert.equal(planStatus(P, S, bad, now, 1).status, STATUS.HINT, 'Abweichung betrifft nur die zugeordnete Regel');
  assert.ok(catalog.providers.every(p => p.plans.every(pl => [].concat(pl.verify || []).every(v => ['checks', 'rows', 'csv'].every(k => (v[k] || []).every(i => Array.isArray(i.rules)))))), 'jede Prüfangabe ist Regeln zugeordnet');
});

test('Zukünftige Reiseplanung bei aktuell belegter Station; Ersatzlader mit ungeklärter Zahlung', () => {
  const t = Date.now();
  const mk = (id, v, kind, o = {}) => ({ st: { id, op: 'Op' + id, lat: 47.37 + (o.d || 0), lon: 8.54, maxKw: 150 }, cur: 'dc', payOk: true, useOk: o.useOk ?? true, when: o.when ?? new Date(t), offer: { energy: v, status: STATUS.OK, kind: 'adhoc', payOk: o.useOk === false ? null : true }, offers: [], cost: { total: v * 50, minutes: 30 }, detourKm: 2, avail: { kind, live: true } });
  const car = { ...CAR_DEFAULTS, energyKWh: 50 };
  const later = new Date(t + 3 * 36e5);
  const r1 = recommend([mk('f', 0.40, 'full', { when: later }), mk('x', 0.58, 'free', { d: 0.01, when: later })], { mode: 'place', car });
  assert.equal(r1[0].c.st.id, 'f'); assert.match(r1[0].why, /ohne Aussagekraft/); assert.equal(r1[0].fullAlt, undefined, 'keine Ausweichempfehlung für Ladebeginn in 3 h');
  assert.equal(occRelevant(mk('f', 0.4, 'full', { when: later }), t), false); assert.equal(occRelevant(mk('f', 0.4, 'full'), t), true);
  const r2 = recommend([mk('f', 0.40, 'full'), mk('u', 0.58, 'free', { d: 0.01, useOk: false })], { mode: 'place', car });
  assert.match(r2[0].why, /unverbindliche Möglichkeit/); assert.equal(r2[0].fullAltFirm, false);
  assert.ok(!r2.some(r => r.key === 'backup' && r.c.st.id === 'u'), 'Ersatzlader nie mit ungeklärter Zahlung');
  const r3 = recommend([mk('f', 0.40, 'full'), mk('x', 0.58, 'free', { d: 0.01 })], { mode: 'place', car });
  assert.match(r3[0].why, /Alternative: Opx/); assert.equal(r3[0].fullAltFirm, true);
  const unsure = { ...mk('q', 0.30, 'free', { d: 0.02 }), unsure: true };
  assert.ok(!recommend([unsure, mk('x', 0.58, 'free')], { mode: 'place', car }).some(r => r.c.st.id === 'q' && r.key !== 'unclear'), 'unbekannte Leistung nie als sichere Empfehlung');
});

test('Doppelungen zwischen Datenquellen (OCM/ODH/Register)', () => {
  const reg = { lat: 46.4983, lon: 11.3548, op: 'Neogy', name: 'Neogy' };
  assert.equal(ocmDuplicate({ lat: 46.49832, lon: 11.35482, op: 'Alperia (IT)', name: 'Via Galvani' }, [reg]), true, '≤ 25 m: gleiche Ladestation trotz anderer Betreiberbezeichnung');
  assert.equal(ocmDuplicate({ lat: 46.4990, lon: 11.3548, op: 'Alperia (IT)', name: 'X' }, [reg]), false, '≈ 80 m, anderer Betreiber: keine stille Zusammenführung');
  assert.ok(!operatorIds({ op: 'Alperia (IT)', cc: 'IT', name: '' }, REG).includes('neogy'), 'Alperia ≠ Neogy');
});

test('Belegung bei unbekannter Stromart (Open Data Hub) wird ausgewertet', async () => {
  const { stationStatus } = await import('../app/js/core.js');
  const t = new Date();
  const s = stationStatus({ status: { src: 'odh', at: t.toISOString(), u: [2, 1, 0, 0] } }, 'dc', t);
  assert.equal(s.live, true); assert.equal(s.kind, 'part'); assert.match(s.betrieb + s.belegung, /Open Data Hub|frei/);
});

test('2.12: EnBW direkt veröffentlicht vs. rechnerisch abgeleitet; Wien Energie Partnernetz nur Hinweis', () => {
  const P = catalog.providers.find(p => p.id === 'enbw'), S = P.plans.find(p => p.id === 's');
  const cat = { ...catalog, status: { 'enbw/s': { ok: true, at: now.toISOString(), rules: [0, 1, 2, 3], failedRules: [] } } };
  const own = stn('EnBW (D)', 'DE', [['dc', 300]], { lat: 49.0, lon: 8.4, ocmOp: 86 });
  const at = d => offersFor(own, { ...base, date: new Date(d), filters: { current: 'dc', minKw: 50 }, contracts: { catalog: cat, mine: { enbw: 's' } } }).all.find(o => o.providerId === 'enbw' && o.kind === 'contract');
  const before = at('2026-12-14T20:00:00+01:00'), after = at('2026-12-15T08:00:00+01:00');
  assert.equal(before.status, STATUS.OK, 'direkt im Ladereport veröffentlicht'); assert.equal(before.derived, null);
  assert.equal(after.energy, 0.54); assert.equal(after.status, STATUS.HINT, 'abgeleitet -> nie als direkt bestätigt'); assert.match(after.why, /rechnerisch abgeleitet/);
  const go = by(run(stn('SMATRICS', 'AT'), { wienenergie: 'go' }), 'wienenergie');
  assert.equal(go.kind, 'info'); assert.match(go.why, /0,70/);
  assert.equal(by(run(stn('TANKE Wien Energie', 'AT')), 'wienenergie').payText.includes('allen öffentlich zugänglichen'), true);
});
