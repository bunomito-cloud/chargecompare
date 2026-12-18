// 2.20: Tesla-Modus/Sprachassistenten – Zusammenfassung nur aus vorhandenen Berechnungen, Prüfzahl, Tesla-Seite synchron,
// keine veralteten Ergebnisse, abgesicherte Roaming-Dublettenregel
import test from 'node:test'; import assert from 'node:assert/strict';
import fs from 'node:fs'; import { execFileSync } from 'node:child_process';
import { decisionSummary, stationFacts, factsSentence, summaryHtml, nextCheckCode, stationName } from '../app/js/summary.js';
import { ocmDuplicate } from '../app/js/sites.js';
import { STATUS, recommend } from '../app/js/core.js';
const S = { car: { energyKWh: 50, current: 'any', radiusKm: 10 } };
const mk = (id, op, total, o = {}, x = {}) => ({ st: { id, op, name: op, addr: `${id}str. 1, 90762 Fürth`, lat: 49.47, lon: 10.99, groups: [{ cur: 'dc', kw: 150 }], ...x.st },
  offer: { energy: 0.4, status: STATUS.OK, payOk: true, kind: 'adhoc', source: 'AFIR', updated: '2026-11-01', fetched: '2026-12-16', ...o }, payOk: o.payOk ?? true, cost: { total, minutes: 40, bought: 55, preKWh: 0, timeFee: 0, session: 0 },
  detourKm: 2 * (x.road ?? 4), roadKm: x.road ?? 4, dist: 3, cur: 'dc', access: { cls: 'public', text: 'öffentlich' }, avail: { kind: 'unk' }, ...x.c });
const res = { mode: 'place', where: { short: 'Fürth' }, cands: [
  mk('sc', 'Tesla, Inc.', 25.71, { kind: 'tesla', status: STATUS.HINT, ahead: { at: new Date('2026-12-16T20:00:00+01:00'), energy: 0.3 } }, { st: { isTesla: true, siteName: 'Fürth-Ronhof' }, road: 3.95 }),
  mk('lvp', 'N-ERGIE Aktiengesellschaft', 28.52, { kind: 'contract', mine: true, label: 'LadeVerbundPlus' }),
  mk('ad', 'Stadtwerke X', 29.10),
  mk('own', 'Tesla, Inc.', 22.00, { kind: 'tesla', userEntry: true }, { st: { isTesla: true, siteName: 'Erlangen' } }),
  mk('pv', 'Privat', 10, {}, { c: { restricted: true } }),
] };
res.recs = recommend(res.cands, { mode: res.mode, car: S.car });
test('Zusammenfassung übernimmt Kosten unverändert, nennt Preisqualität und Zeitfenster; gesperrte Stationen nie', () => {
  const sum = decisionSummary(res, S);
  assert.equal(sum.priced, 4, 'eingeschränkte Station nicht vergleichbar');
  assert.deepEqual(sum.top.map(f => f.total), [28.52, 22, 25.71, 29.1]);
  const sc = stationFacts(res.cands[0], res, S);
  assert.equal(sc.detourKind, 'Hin- und Rückfahrt ab Startpunkt'); assert.equal(sc.detourKm, 7.9);
  assert.ok(Math.abs(sc.savingVsRef - (28.52 - 25.71)) < 1e-9, 'Ersparnis gegen günstigste bestätigte Alternative');
  const txt = factsSentence(sc);
  assert.match(txt, /Tesla Supercharger Fürth-Ronhof ist 4,0 km entfernt/); assert.match(txt, /einschließlich Hin- und Rückfahrt 25,71 €/);
  assert.match(txt, /Ersparnis gegenüber N-ERGIE Aktiengesellschaft, lvpstr. 1 \(bestätigt\) beträgt 2,81 €/); assert.match(txt, /Preis ist unverbindlich/); assert.match(txt, /Ab 20:00/);
  assert.match(factsSentence(stationFacts(res.cands[3], res, S)), /eigenen Ablesung und ist nicht offiziell bestätigt/);
  const ans = Object.fromEntries(sum.answers.map(a => [a.q, a.a]));
  assert.match(ans['Welche Alternative ist mit meinen Ladekarten günstiger?'], /LadeVerbundPlus: 28,52 €, 0,58 € günstiger als die günstigste Ad-hoc-Zahlung/);
  assert.match(ans['Wo lade ich am günstigsten?'], /N-ERGIE.*28,52 €/);
  assert.match(ans['Potenziell günstiger – Preis vor dem Laden prüfen'], /Tesla Supercharger Erlangen/);
  assert.match(ans['Lohnt sich der nächste Supercharger?'], /Tesla Supercharger Erlangen kostet im Einzelvergleich 22,00 €.*Hauptempfehlung: N-ERGIE/);
});
test('Streckenplanung: nur tatsächlicher Zusatzweg, keine Hin- und Rückfahrt', () => {
  const r = { ...res, mode: 'route' }; const f = stationFacts({ ...res.cands[2], detourKm: 1.2 }, r, S);
  assert.equal(f.detourKind, 'Zusatzweg ab Route'); assert.equal(f.detourKm, 1.2);
});
test('HTML: semantisch, Text statt Grafik, Prüfzahl nur im Testmodus und stets neu', () => {
  const h = summaryHtml(decisionSummary(res, S), { checkCode: '4821' });
  assert.match(h, /<h2 id="sumTitle">Ladeentscheidung<\/h2>/); assert.match(h, /<table class="sumTop"><caption>/); assert.match(h, /Prüfzahl: <strong>4821<\/strong>/);
  assert.doesNotMatch(summaryHtml(decisionSummary(res, S)), /Prüfzahl/);
  let p = '1234'; for (let i = 0; i < 200; i++) { const n = nextCheckCode(p); assert.match(n, /^\d{4}$/); assert.notEqual(n, p); p = n; }
  assert.equal(nextCheckCode('1000', () => 0) !== '1000', true);
});
test('App: während Berechnung/Fehler keine alten Ergebnisse; Tesla-Seite identisch zur Hauptseite (nur Modus)', () => {
  const app = fs.readFileSync(new URL('../app/js/app.js', import.meta.url), 'utf8');
  assert.match(app, /summaryState\('busy'\)/); assert.match(app, /summaryState\('error'/); assert.match(app, /vorherige Ergebnisse sind nicht mehr gültig/);
  execFileSync('python3', [new URL('../pipeline/make_tesla_page.py', import.meta.url).pathname, '--check']);
  const t = fs.readFileSync(new URL('../app/tesla/index.html', import.meta.url), 'utf8');
  assert.match(t, /<base href="\.\.\/">/); assert.match(t, /data-ui="tesla"/); assert.match(t, /id="tDc"[^>]*>DC</);
});
test('Roaming-Dublette (80 m) nicht über Fahrbahnseiten, Nachbargrundstücke oder unterschiedliche Stromart', () => {
  const s = { lat: 49.45, lon: 11.08, op: 'E.ON Drive', addr: 'Hornschuchpromenade 17, 90762 Fürth', groups: [{ cur: 'ac' }] };
  const o = { lat: 49.4504, lon: 11.0801, op: 'Shell Recharge Solutions (DE)', name: 'Parkhaus', addr: 'Hornschuchpromenade 17, Fürth', groups: [{ cur: 'ac' }] };
  assert.ok(ocmDuplicate(o, [s]), 'gleiche Adresse, gleiche Stromart');
  assert.ok(!ocmDuplicate({ ...o, addr: 'Königstraße 3, Fürth' }, [s]), 'Nachbargrundstück (andere Straße)');
  assert.ok(!ocmDuplicate({ ...o, name: 'Rastanlage Feucht Ost A9' }, [s]), 'Autobahn: gegenüberliegende Fahrbahn möglich');
  assert.ok(!ocmDuplicate({ ...o, groups: [{ cur: 'dc' }] }, [s]), 'andere Stromart');
  assert.ok(!ocmDuplicate({ ...o, op: 'Stadtwerke Fürth' }, [s]), 'anderer echter Betreiber');
  assert.ok(ocmDuplicate({ ...o, lat: 49.45005, lon: 11.08005, op: 'Stadtwerke Fürth', addr: 'Königstraße 3' }, [s]), '≤ 25 m bleibt Dublette');
});
test('Stationsname eindeutig: Supercharger mit Standort, sonst Standort + Betreiber', () => {
  assert.equal(stationName({ isTesla: true, siteName: 'Fürth-Ronhof', groups: [{ cur: 'dc', kw: 250 }] }), 'Tesla Supercharger Fürth-Ronhof');
  assert.equal(stationName({ op: 'N-ERGIE', siteName: 'Kaufland' }), 'Kaufland (N-ERGIE)');
  assert.equal(stationName({ op: 'ALDI SE & Co. KG', addr: 'Hauptstr. 5, 91074 Herzogenaurach' }), 'ALDI SE & Co. KG, Hauptstr. 5');
  assert.equal(stationName({ isTesla: true, siteName: 'Fürth-Ronhof Supercharger', groups: [{ cur: 'dc', kw: 250 }] }), 'Tesla Supercharger Fürth-Ronhof');
});

// TECH 01: bestehende CI führt auch die neuen Paritäts- und Navigationsregressionen aus.
import "./tech301.test.mjs";
