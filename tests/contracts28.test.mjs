// 2.8 Persönliche Ladekarten & Vertragstarife – Referenzfall EWE Go Ansbach (echter AFIR-Datensatz) + Zuordnungsregeln
import test from 'node:test'; import assert from 'node:assert/strict';
import fs from 'node:fs';
import { normTile, offersFor } from '../app/js/data.js';
import { costOf, CAR_DEFAULTS, STATUS } from '../app/js/core.js';
import { contractSaving, planStatus } from '../app/js/contracts.js';

const catalog = { ...JSON.parse(fs.readFileSync(new URL('../app/data/contracts/catalog.json', import.meta.url))), status: {} };
const fx = JSON.parse(fs.readFileSync(new URL('./fixtures/ewego-ansbach.json', import.meta.url)));
const now = new Date('2026-12-13T12:00:00+01:00');
const st = normTile({ ...fx.station, _gen: '2026-12-13T02:29:38Z' }, 'afir');
const base = { date: now, now, filters: { current: 'dc', minKw: 50, ccsOnly: true }, research: [], profile: { visa: true, mastercard: true, apps: true }, fxRates: {} };
const car = { ...CAR_DEFAULTS, lossPct: 0 };
const cost = (o, kWh) => costOf(o, { energyKWh: kWh, detourKm: 0, kw: 150, current: 'dc', car }).total;

test('Ohne EWE-Go-Tarif: Ad-hoc-Preis laut AFIR 0,85 €/kWh', () => {
  const r = offersFor(st, { ...base, contracts: { catalog, mine: {} } });
  assert.equal(r.best.kind, 'adhoc'); assert.equal(r.best.energy, 0.85);
  assert.ok(!r.all.some(o => o.mine));
});

test('Mit EWE-Go-Ladekarte: eigener Tarif 0,52 €/kWh wird bewertet; 50 kWh 26,00 € statt 42,50 € (−16,50 €)', () => {
  const r = offersFor(st, { ...base, contracts: { catalog, mine: { ewego: 'card' } } });
  assert.equal(r.best.kind, 'contract'); assert.equal(r.best.energy, 0.52); assert.equal(r.best.use, 'belegt'); assert.equal(r.best.status, STATUS.HINT);
  assert.equal(Math.round(cost(r.best, 50) * 100) / 100, 26.00);
  assert.equal(Math.round(cost(r.all.find(o => o.kind === 'adhoc'), 50) * 100) / 100, 42.50);
  const sv = contractSaving(r.all, 50); assert.equal(Math.round(sv.diff * 100) / 100, 16.50);
  assert.equal(r.best.idle, null, 'keine Blockiergebühr an eigenen EWE-Go-Stationen');
});

test('Nur Ad-hoc-Angebote: persönlicher Tarif sichtbar, aber nicht bewertet', () => {
  const r = offersFor(st, { ...base, contracts: { catalog, mine: { ewego: 'card' } }, tariffMode: 'adhoc' });
  assert.equal(r.best.kind, 'adhoc'); assert.ok(r.all.some(o => o.mine && o.energy === 0.52));
});

test('Partner-/Roamingtarife ohne belegte Stationszugehörigkeit werden keiner Station als Preis zugeordnet', () => {
  const other = { ...st, op: 'Stadtwerke Irgendwo GmbH', id: 'x' };
  const r = offersFor(other, { ...base, contracts: { catalog, mine: { ewego: 'card', maingau: 'standard', shell: 'card' } } });
  const mine = r.all.filter(o => o.mine);
  assert.ok(mine.length >= 3 && mine.every(o => o.energy == null && o.kind === 'info'), 'nur Hinweise ohne Preis');
  assert.match(mine.find(o => o.providerId === 'ewego').why, /0,62/);
  assert.equal(r.best.kind, 'adhoc');
  // 2.9: MAINGAU nennt Betreiber je Preisstufe namentlich -> EnBW = Hochpreis 0,82 (belegt)
  const enbw = offersFor({ ...st, op: 'ENBW', id: 'y' }, { ...base, contracts: { catalog, mine: { maingau: 'standard' } } });
  assert.equal(enbw.all.find(o => o.mine && o.kind === 'contract')?.energy, 0.82);
});

test('Leistungsstufen, Grundgebühr, Statusregeln', () => {
  const aral = { ...st, op: 'Aral pulse', groups: [{ n: 2, cur: 'dc', kw: 300, conn: ['ccs'], r: [] }], rates: [] };
  const a = offersFor(aral, { ...base, contracts: { catalog, mine: { aral: 'klassik' } } });
  assert.equal(a.best.energy, 0.62, 'HPC > 50 kW');
  // 2.9: IONITY Passport nur „ab 0,39 €/kWh“ (standortabhängig) -> kein Ladepunktpreis, nur Hinweis mit Grundgebühr
  const ion = { ...st, op: 'IONITY', cc: 'DE', groups: [{ n: 4, cur: 'dc', kw: 350, conn: ['ccs'], r: [] }], rates: [] };
  const i = offersFor(ion, { ...base, contracts: { catalog, mine: { ionity: 'power' } } });
  const io = i.all.find(o => o.providerId === 'ionity' && o.mine);
  assert.equal(io.energy, null); assert.match(io.why, /Mindestpreis/); assert.equal(io.monthly, 11.99);
  const p = catalog.providers.find(x => x.id === 'ewego'), pl = p.plans[0];
  assert.equal(planStatus(p, pl, { status: { 'ewego/card': { ok: true, at: '2026-12-12T04:00:00Z' } } }, now).status, STATUS.OK);
  assert.equal(planStatus(p, pl, { status: { 'ewego/card': { ok: false, at: '2026-12-12T04:00:00Z' } } }, now).status, STATUS.OLD);
  assert.equal(planStatus(p, pl, { status: {} }, new Date('2027-06-01')).status, STATUS.OLD);
});
