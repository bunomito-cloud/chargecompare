import test from 'node:test';
import assert from 'node:assert/strict';
import { recommend, STATUS, CAR_DEFAULTS } from '../app/js/core.js';
import { decisionSummary, comparable, validNavPoint, shareData, mapLinks, summaryHtml, factsHtml, stationFacts, canonicalResult, staleResult, validateResult, RESULT_SCHEMA } from '../app/js/summary.js';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawnSync } from 'node:child_process';
import { buildContext, validateContext, personalContext, INTELLIGENCE_CORE, ITEM_FIELDS, CONTEXT_SCHEMA } from '../app/js/context.js';
import { normTile, offersFor } from '../app/js/data.js'; import { accessClass, accessShown } from '../app/js/tariff.js';

const S = { car: { ...CAR_DEFAULTS, energyKWh: 40 } };
const c = (id, total, status=STATUS.OK, extra={}) => ({
  st: { id, op: id, lat: 49, lon: 11, addr: id+' Straße 1', maxKw: 50, groups: [{cur:'dc',kw:50}] },
  offer: { status, energy: 0.4, payOk: true, kind:'adhoc', source:'Fixture' },
  cost: { total, minutes: 82, bought: 44.6 }, cur:'dc', detourKm: 12, roadKm:6, payOk:true, useOk:true, ...extra
});
const result = cands => ({mode:'place',cands,recs:recommend(cands,{mode:'place',car:S.car})});
test('Primärentscheidung exakt wie Kern, günstigere unverbindliche Alternative getrennt',()=>{
  const r=result([c('Confirmed',20),c('Hint',15,STATUS.HINT)]);
  const d=decisionSummary(r,S);
  assert.equal(d.decision.primary.stationId,'Confirmed');
  assert.equal(d.top[0].id,'Confirmed');
  assert.equal(d.decision.primary.totalEUR,20);
  assert.equal(d.decision.potential.stationId,'Hint');
  assert.equal(d.decision.potential.priceQuality,'hint');
  assert.match(d.answers[0].a,/Confirmed.*20,00 €/);
  assert.match(d.answers[1].a,/unverbindlich/);
});
test('Zahlung ungeklärt, Filter unsicher, privat, nicht erreichbar, außer Betrieb oder zu weit: nie sichere Hauptempfehlung',()=>{
  const blocked=[{useOk:false},{unsure:true},{restricted:true},{reachable:false},{avail:{kind:'down'}},{tooFar:true},{payOk:false}].map((x,i)=>c('blocked'+i,1,STATUS.OK,x));
  const r=result([...blocked,c('safe',25)]);
  assert.deepEqual(comparable(r).map(x=>x.st.id),['safe']);
  assert.equal(decisionSummary(r,S).decision.primary.stationId,'safe');
  const empty=decisionSummary(result(blocked),S);
  assert.equal(empty.decision.primary,null);
  assert.equal(empty.top.length,0);
  assert.match(empty.answers[0].a,/Keine sichere Hauptempfehlung/);
});
test('Keine bestätigte Option: unverbindliche Hauptempfehlung bleibt gekennzeichnet',()=>{
  const d=decisionSummary(result([c('hint',15,STATUS.HINT)]),S);
  assert.equal(d.decision.primary.priceQuality,'hint');
  assert.match(d.answers[0].a,/unverbindlich/);
});
test('Eigene Ablesung nicht als offizieller Preis',()=>{
  const a=c('own',15);a.offer.userEntry=true;
  const d=decisionSummary(result([a]),S);
  assert.equal(d.decision.primary.priceQuality,'own');
  assert.match(d.answers[0].a,/nicht offiziell bestätigt/);
});
test('Leere oder fehlende Empfehlung wird nicht durch zweite Rangfolge erfunden',()=>{
  assert.equal(decisionSummary(null,S),null);
  assert.equal(decisionSummary({mode:'place',cands:[c('x',10)],recs:[]},S).decision.primary,null);
});
test('Neue Energiemenge und Ergebnis: nur aktuelle Zahlen',()=>{
  const d=decisionSummary(result([c('x',10)]),{car:{energyKWh:30}});
  assert.equal(d.decision.primary.energyKWh,30);
  assert.equal(d.decision.primary.totalEUR,10);
  assert.match(d.answers[0].a,/30 kWh/);
});
test('Route: konkrete Stopps mit planbezogenen kWh, SoC, Kosten und Reihenfolge',()=>{
  const a=c('A',20), b=c('B',22);
  const plan={stops:[{c:a,E:23.5,cost:{total:10,minutes:19},arrivePct:15,departPct:65},{c:b,E:10,cost:{total:5,minutes:9},arrivePct:20,departPct:42}],total:15,arrivePct:35};
  const d=decisionSummary({mode:'route',cands:[a,b],plan,recs:[]},S);
  assert.equal(d.decision.status,'plan');
  assert.equal(d.decision.primary,null);
  assert.deepEqual(d.decision.stops.map(x=>[x.stationId,x.energyKWh,x.totalEUR,x.durationMinutesEstimate,x.arrivePct,x.departPct]),[['A',23.5,10,19,15,65],['B',10,5,9,20,42]]);
  assert.equal(d.decision.routeCostEUR,15); assert.equal(d.decision.routeArrivalPct,35);
  assert.match(d.answers[1].a,/23,5 kWh.*19 min.*10,00 €/);
});
test('Route ohne Akkustand / ohne nötigen Stopp / nicht machbar sind getrennt',()=>{
  const base={mode:'route',cands:[c('x',10)],recs:[]};
  assert.equal(decisionSummary(base,S).decision.status,'missing_soc');
  const no=decisionSummary({...base,trip:{noStop:true,arrivePct:40}},S);
  assert.equal(no.decision.status,'no_stop'); assert.equal(no.decision.routeCostEUR,0);
  const fail=decisionSummary({...base,trip:{noStop:false},plan:{infeasible:true,stops:[{c:base.cands[0]}]}},S);
  assert.equal(fail.decision.status,'infeasible'); assert.equal(fail.decision.stops.length,0);
});
test('Navigation: fehlende, nichtnumerische, ungültige und Nullinsel-Koordinaten blockieren',()=>{
  for(const f of [{},{lat:null,lon:11},{lat:'49',lon:11},{lat:NaN,lon:11},{lat:49,lon:Infinity},{lat:91,lon:11},{lat:49,lon:-181},{lat:0,lon:0}]){
    assert.equal(validNavPoint(f),null); assert.equal(shareData(f),null);
    assert.deepEqual(mapLinks(f),{google:'',apple:''});
  }
  const f={lat:49.1234567,lon:11.2,name:'A',address:'A Straße'};
  assert.match(shareData(f).url,/49\.123457,11\.200000/);
  assert.match(mapLinks(f).apple,/49\.123457,11\.200000/);
});
test('Ungültige Koordinaten: keine irreführenden Kartenlinks; Ladezeit ausdrücklich Schätzung',()=>{
  const a=c('A',20);a.st.lat=null;
  const f=stationFacts(a,{mode:'place',cands:[a]},S);
  const html=factsHtml(f);
  assert.doesNotMatch(html,/href=|data-share=/); assert.match(html,/Navigation nicht verfügbar/);
  assert.match(html,/Ladezeit \(Schätzung\)/);
  assert.match(summaryHtml(decisionSummary(result([c('A',20)]),S)),/Hauptempfehlung zuerst/);
});
test('Abfahrt, Ankunft und Energie stammen aus vorhandener Planbilanz und Zeitmodell',()=>{
  const a=c('A',20); a.detourKm=12;
  const plan={stops:[{c:a,E:20,cost:{total:10,minutes:20,bought:22},arrivePct:15,departPct:55}],minutes:20,total:10,arrivePct:35,energy:{chargedKWh:20,paidKWh:22}};
  const r={mode:'route',cands:[a],trip:{noStop:false},plan,routeKm:200,routeMin:100,when:new Date('2026-12-19T08:00:00Z'),pts:[{short:'Start'},{short:'Ziel'}]};
  const d=decisionSummary(r,S);
  assert.equal(d.decision.itinerary.departure,'2026-12-19T08:00:00.000Z');
  assert.equal(d.decision.itinerary.arrival,'2026-12-19T10:20:00.000Z');
  assert.equal(d.decision.itinerary.durationMinutesEstimate,140);
  assert.equal(d.decision.itinerary.chargedKWh,20);
  assert.equal(d.decision.itinerary.paidKWh,22);
  assert.match(d.answers.find(x=>x.q==='Abfahrt und voraussichtliche Ankunft').a,/2 h 20 min/);
  const impossible=decisionSummary({...r,plan:{...plan,infeasible:true}},S);
  assert.equal(impossible.decision.itinerary.arrival,null);
});

// ---- TECH 01 (Ergänzung): kanonisches Ergebnisobjekt ----
const NOW = new Date('2026-12-22T10:00:00Z');
test('Kanon: Reihenfolge, Rollen und Primärempfehlung exakt aus res.recs, keine zweite Rangfolge', () => {
  const r = result([c('Confirmed', 20), c('Hint', 15, STATUS.HINT), c('Dear', 30)]);
  const k = canonicalResult(r, S, { now: NOW, runId: 3 });
  assert.deepEqual(k.items.map(x => x.role), r.recs.map(x => x.key));
  assert.deepEqual(k.items.map(x => x.stationId), r.recs.map(x => x.c.st.id));
  assert.equal(k.primaryRef, 'stn:Confirmed|cheap');
  assert.equal(k.items.find(x => x.role === 'potential').priceQuality, 'hint');
  assert.equal(k.items.find(x => x.role === 'potential').confirmed, false);
  assert.equal(k.schemaVersion, RESULT_SCHEMA); assert.equal(k.runId, 3); assert.equal(k.generatedAt, NOW.toISOString()); assert.equal(k.stale, false);
  assert.deepEqual(validateResult(k), []);
});
test('Kanon: unveränderlich (tief eingefroren), Ergebnis-ID deterministisch und von Inhalt abhängig', () => {
  const a = canonicalResult(result([c('A', 20)]), S, { now: NOW }), b = canonicalResult(result([c('A', 20)]), S, { now: new Date('2027-01-01') }), d = canonicalResult(result([c('A', 21)]), S, { now: NOW });
  assert.equal(a.resultId, b.resultId); assert.notEqual(a.resultId, d.resultId);
  assert.throws(() => { a.items[0].totalEUR = 1; }, TypeError); assert.throws(() => { a.items.push({}); }, TypeError); assert.ok(Object.isFrozen(a.facts[0]));
});
test('Kanon: fehlende Werte sind null (nie undefined/NaN); Ladezeit immer als Schätzung; Faktenanker nur für vorhandene Werte', () => {
  const x = c('NoPrice', NaN, STATUS.OK, { cost: { total: NaN, minutes: undefined } }); x.offer.energy = undefined;
  const k = canonicalResult({ mode: 'place', cands: [x], recs: [{ key: 'cheap', label: 'Test', c: x, cost: x.cost }] }, { car: { ...CAR_DEFAULTS, energyKWh: undefined } }, { now: NOW });
  const it = k.items[0]; assert.equal(it.totalEUR, null); assert.equal(it.durationMinutes, null); assert.equal(it.energyKWh, null);
  for (const v of Object.values(it)) assert.notEqual(v, undefined);
  assert.equal(it.durationIsEstimate, true); assert.equal(k.facts.length, 0);
  const ok = canonicalResult(result([c('A', 20)]), S, { now: NOW });
  assert.ok(ok.facts.every(f => f.ref.startsWith('stn:A|cheap#')) && ok.facts.some(f => f.ref.endsWith('#duration') && /Schätzung/.test(f.unit)));
  assert.deepEqual(validateResult(ok), []);
});
test('Kanon: ungültige Koordinaten werden null (Nullinsel, NaN, außerhalb), Navigation nie aus ungültigem Ziel', () => {
  for (const [lat, lon] of [[0, 0], [NaN, 11], [91, 11], [49, 181], [undefined, 11]]) {
    const x = c('Bad', 20); x.st.lat = lat; x.st.lon = lon; x.st.nav = undefined;
    const k = canonicalResult({ mode: 'place', cands: [x], recs: [{ key: 'cheap', label: 'T', c: x, cost: x.cost }] }, S, { now: NOW }); assert.equal(k.items[0].coordinates, null, `${lat},${lon}`); assert.equal(shareData({ lat, lon, name: 'x' }), null);
  }
  assert.deepEqual(canonicalResult(result([c('Good', 20)]), S, { now: NOW }).items[0].coordinates, { lat: 49, lon: 11 });
});
test('Kanon: veraltete Ergebnisse – markierter leerer Platzhalter, Validierung erkennt Datenreste und Schemafehler', () => {
  const s = staleResult('Berechnung läuft', { now: NOW, runId: 4 });
  assert.equal(s.stale, true); assert.equal(s.items.length, 0); assert.equal(s.primaryRef, null); assert.equal(s.resultId, null); assert.deepEqual(validateResult(s), []);
  assert.ok(validateResult({ ...s, items: [{}] }).length); assert.ok(validateResult(null).length); assert.ok(validateResult({ ...canonicalResult(result([c('A', 20)]), S, { now: NOW }), schemaVersion: 2 }).includes('schemaVersion'));
  const k = JSON.parse(JSON.stringify(canonicalResult(result([c('A', 20)]), S, { now: NOW }))); k.items[0].confirmed = true; k.items[0].priceQuality = 'hint'; k.items[0].coordinates = { lat: 0, lon: 0 }; delete k.items[0].source;
  const e = validateResult(k); assert.ok(e.some(x => /confirmed/.test(x)) && e.some(x => /Koordinaten/.test(x)) && e.some(x => /source fehlt/.test(x)));
});
test('Kanon: Routenmodus – Ladeplan-Stopps tragen Energie je Stopp und Plan-Rolle; kein Plan → no_plan', () => {
  const a = c('Stop1', 12), b = c('Stop2', 9);
  const k = canonicalResult({ mode: 'route', cands: [a, b], recs: [{ key: 'plan1', label: 'Stopp 1', c: a, E: 22.5, cost: a.cost }, { key: 'plan2', label: 'Stopp 2', c: b, E: 18, cost: b.cost }] }, S, { now: NOW });
  assert.equal(k.status, 'plan'); assert.deepEqual(k.items.map(x => x.energyKWh), [22.5, 18]); assert.equal(k.primaryRef, null); assert.ok(k.items.every(x => x.recommendable));
  assert.equal(canonicalResult({ mode: 'route', cands: [a], recs: [] }, S, { now: NOW }).status, 'no_plan');
});
test('Anbindung: app.js setzt das Ergebnis nach jeder Berechnung und markiert es bei laufender/fehlgeschlagener Suche; Cockpit schützt Navigation und zeigt die Ergebnis-ID', () => {
  const app = fs.readFileSync(new URL('../app/js/app.js', import.meta.url), 'utf8'), cock = fs.readFileSync(new URL('../prototype/cockpit.js', import.meta.url), 'utf8');
  assert.match(app, /app\.result = canonicalResult\(res, S/); assert.match(app, /app\.result = staleResult\(kind === 'busy'/); assert.match(app, /window\.CC = \{ result: null/);
  assert.match(cock, /resultId = CC\.result\?\.resultId/); assert.match(cock, /if \(!l\.google\) return/); assert.match(cock, /const d = shareData\(f\); if \(!d\)/);
});

// ================= TECH 02 =================
test('TECH02-1 Koordinaten: Station ohne numerische Koordinaten löst in recommend() keinen Fehler mehr aus und wird nie empfohlen; Ranking gültiger Stationen unverändert', () => {
  const good = [c('A', 20), c('B', 25), c('C', 31, STATUS.HINT)];
  const base = recommend(good, { mode: 'place', car: S.car });
  for (const [lat, lon] of [[undefined, 11], [49, undefined], [NaN, 11], [null, null], ['49', '11']]) {
    const bad = c('Bad', 5); bad.st.lat = lat; bad.st.lon = lon;
    let recs; assert.doesNotThrow(() => { recs = recommend([bad, ...good], { mode: 'place', car: S.car }); }, `${lat},${lon}`);
    assert.deepEqual(recs.map(r => [r.key, r.c.st.id]), base.map(r => [r.key, r.c.st.id]), 'Ranking/Rollen unverändert');
    assert.ok(!recs.some(r => r.c.st.id === 'Bad'));
  }
});
test('TECH02-3 Context: Whitelist, Datenminimierung (keine Adresse/Quelle/Schlüssel), Aktualität, Faktenreferenzen, Determinismus, eingefroren', () => {
  const r = result([c('A', 20), c('H', 15, STATUS.HINT), c('Z', 33)]), S2 = { car: { ...CAR_DEFAULTS, energyKWh: 40 }, ocmKey: 'GEHEIM', contracts: { nergie: 'strom' }, profile: { visa: true }, hist: [{ label: 'x' }] };
  const k = canonicalResult(r, S2, { now: NOW, runId: 7 }), ctx = buildContext(k, S2, { now: new Date(NOW.getTime() + 60000) });
  assert.deepEqual(validateContext(ctx), []);
  assert.equal(ctx.contextSchemaVersion, CONTEXT_SCHEMA); assert.equal(ctx.freshness.state, 'current'); assert.equal(ctx.freshness.ageSeconds, 60);
  for (const it of ctx.items) { assert.deepEqual(Object.keys(it).sort(), [...ITEM_FIELDS].sort()); assert.ok(!('address' in it) && !('source' in it)); }
  assert.ok(!JSON.stringify(ctx).includes('GEHEIM') && !/Straße 1/.test(JSON.stringify(ctx)) && ctx.personal === null);
  assert.deepEqual(ctx.items.map(x => x.ref), k.items.map(x => x.ref)); assert.equal(ctx.primaryRef, k.primaryRef);
  assert.ok(ctx.facts.length > 0 && ctx.facts.every(f => ctx.items.some(i => i.ref === f.ref.split('#')[0])));
  assert.equal(JSON.stringify(ctx), JSON.stringify(buildContext(k, S2, { now: new Date(NOW.getTime() + 60000) })));
  assert.throws(() => { ctx.items[0].totalEUR = 1; }, TypeError);
  assert.equal(ctx.items[0].coordinates.lat, 49);
});
test('TECH02-3 Context: persönliche Daten nur mit Opt-in und nur Whitelist-Felder (nie Schlüssel, Verträge im Klartext, Historie); Adresse/Quelle nur auf Wunsch', () => {
  const S2 = { car: { ...CAR_DEFAULTS, energyKWh: 40, socPct: 25 }, ocmKey: 'GEHEIM', contracts: { nergie: 'strom' }, profile: { visa: true, paypal: false, tesla: true }, hist: [{ label: 'x' }], journal: [1] };
  const k = canonicalResult(result([c('A', 20)]), S2, { now: NOW });
  const ctx = buildContext(k, S2, { now: NOW, includePersonal: true, includeAddress: true, includeSource: true });
  assert.deepEqual(validateContext(ctx), []); assert.equal(ctx.privacy.personalIncluded, true);
  assert.deepEqual(ctx.personal.payment, { methodsActive: ['tesla', 'visa'], contractCount: 1 }); assert.equal(ctx.personal.vehicle.socPct, 25);
  const s = JSON.stringify(ctx); assert.ok(!s.includes('GEHEIM') && !s.includes('strom') && !/hist|journal/i.test(Object.keys(ctx.personal).join()));
  assert.match(ctx.items[0].address, /Straße 1/); assert.equal(ctx.items[0].source, 'Fixture');
  const tampered = JSON.parse(JSON.stringify(ctx)); tampered.personal.vehicle.ocmKey = 'x'; tampered.items[0].internal = 1; tampered.privacy.personalIncluded = false;
  const e = validateContext(tampered); assert.ok(e.some(x => /ocmKey/.test(x)) && e.some(x => /internal/.test(x)) && e.some(x => /Opt-in/.test(x)));
  assert.deepEqual(Object.keys(personalContext(S2)), ['vehicle', 'payment']);
});
test('TECH02-3 Context: veraltete/fehlende/abgelaufene Ergebnisse liefern keine Daten; Budget kürzt gekennzeichnet; externe KI gesperrt bis zur GTA-Pilotvalidierung', () => {
  const S2 = S, k = canonicalResult(result([c('A', 20), c('B', 25), c('C', 30)]), S2, { now: NOW });
  const stale = buildContext(staleResult('Berechnung läuft', { now: NOW }), S2, { now: NOW }), old = buildContext(k, S2, { now: new Date(NOW.getTime() + 3600e3) }), none = buildContext(null, S2, { now: NOW });
  for (const [x, st] of [[stale, 'stale'], [old, 'expired'], [none, 'missing']]) { assert.equal(x.freshness.state, st); assert.equal(x.items.length, 0); assert.equal(x.primaryRef, null); assert.deepEqual(x.facts, []); assert.deepEqual(validateContext(x), []); }
  const small = buildContext(k, S2, { now: NOW, maxItems: 2 }); assert.equal(small.items.length, 2); assert.equal(small.limits.truncated, true); assert.deepEqual(validateContext(small), []);
  assert.equal(INTELLIGENCE_CORE.gtaPilotValidated, false); assert.equal(INTELLIGENCE_CORE.externalAI, false);
  assert.throws(() => buildContext(k, S2, { purpose: 'external-ai' }), /GTA-Pilotvalidierung/);
  const src = fs.readFileSync(new URL('../app/js/context.js', import.meta.url), 'utf8'); assert.ok(!/fetch\(|XMLHttpRequest|sendBeacon|WebSocket/.test(src), 'keine Netzwerkaufrufe im Context-Builder');
});
test('TECH02-4 TEVI/Firmenlader (Befund, keine Regel-/Tarifänderung): Zugangskonflikt und nicht öffentliche Lader erreichen nie die Empfehlung, auch wenn sie am günstigsten sind; Tarifprofil ist davon unabhängig', () => {
  const fx = JSON.parse(fs.readFileSync(new URL('./fixtures/praxisfall-kundenparkplatz.json', import.meta.url), 'utf8')), cat = JSON.parse(fs.readFileSync(new URL('../app/data/contracts/catalog.json', import.meta.url), 'utf8'));
  const tevi = { ...normTile(fx.stationen[0], 'afir'), cc: 'DE', gen: '2026-12-17T17:00:00+00:00', siteName: fx.osmSite, osm: { how: 'op', x: {} } };
  const firm = JSON.parse(fs.readFileSync(new URL('./fixtures/nbg-osm-nonpublic.json', import.meta.url), 'utf8')).punkte.find(p => p[7]?.a);
  const firmSt = { src: 'osm', name: firm[2] || 'Firmenlader', op: firm[3] || '', lat: firm[0], lon: firm[1], osm: { how: 'self', x: firm[7], name: firm[2] }, groups: [{ cur: 'dc', kw: 50 }] };
  assert.equal(accessClass(tevi).cls, 'conflict'); assert.ok(!accessShown(accessClass(tevi), true)); assert.ok(!accessShown(accessClass(firmSt), true), 'Firmenlader mit Zugangsbeschränkung ausgeschlossen');
  const mk = (st, total) => ({ ...c('x', total), st: { ...c('x', total).st, ...st, id: st.id || st.name, lat: 49, lon: 11 } });
  const cands = [mk({ ...tevi, id: 'TEVI', lat: 49, lon: 11 }, 8), mk({ ...firmSt, id: 'FIRMA' }, 7), (() => { const p = c('PUBLIC', 25); p.st.src = 'afir'; p.st.reg = { k: 'reg', by: 'op' }; return p; })()].filter(x => accessShown(accessClass(x.st), false));
  const rs = recommend(cands, { mode: 'place', car: S.car }); assert.deepEqual(rs.map(r => r.c.st.id), ['PUBLIC']);
  const pid = cat.providers.find(p => /n-?ergie/i.test(p.name)).id, ctx = m => ({ date: new Date('2026-12-18T10:00'), now: new Date('2026-12-18T10:00'), filters: { current: 'any', minKw: 0, ccsOnly: true }, research: [], profile: { visa: true, mastercard: true, girocard: true, apps: true }, fxRates: {}, tariffMode: 'all', contracts: { catalog: cat, mine: m } });
  assert.equal(offersFor(tevi, ctx({ [pid]: 'strom' })).best.energy, 0.42); assert.equal(offersFor(tevi, ctx({})).best.energy, 0.52, 'Tarif unabhängig vom Zugang – keine Tarifänderung');
});
test('TECH02-5 Isolierte Fahrzeug-Testversion: nur neues Unterverzeichnis (Smartphone + /tesla/), eigener Speicher/Service Worker, bestehende Dateien und Links unverändert, kein Überschreiben', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tech02-')), app = path.join(tmp, 'app'); fs.cpSync(new URL('../app', import.meta.url).pathname, app, { recursive: true });
  const idx0 = fs.readFileSync(path.join(app, 'index.html'), 'utf8'), tes0 = fs.readFileSync(path.join(app, 'tesla/index.html'), 'utf8');
  const run = () => spawnSync('python3', [new URL('../prototype/deploy_tech.py', import.meta.url).pathname, app, 'techtest-1234567890'], { encoding: 'utf8' });
  const r = run(); assert.equal(r.status, 0, r.stderr + r.stdout);
  const out = path.join(app, 'techtest-1234567890'), rd = f => fs.readFileSync(path.join(out, f), 'utf8');
  assert.equal(fs.readFileSync(path.join(app, 'index.html'), 'utf8'), idx0); assert.equal(fs.readFileSync(path.join(app, 'tesla/index.html'), 'utf8'), tes0);
  assert.ok(!/techtest-1234567890/.test(idx0 + tes0), 'kein Link/Verweis in bestehenden Seiten');
  assert.match(rd('js/config.js'), /cc4t\./); assert.ok(!/cc2\./.test(rd('js/config.js'))); assert.match(rd('js/poi.js'), /cc4t-poi/);
  for (const f of ['index.html', 'tesla/index.html']) { assert.match(rd(f), /noindex/); assert.match(rd(f), /cc-data" content="https:\/\/bunomito-cloud\.github\.io\/chargecompare\//); assert.match(rd(f), /nicht freigegeben/); }
  assert.match(rd('sw.js'), /cc4t-shell/); assert.ok(!/cc2-shell/.test(rd('sw.js'))); assert.match(rd('manifest.webmanifest'), /"scope":"\.\/"/);
  assert.match(rd('js/summary.js'), /canonicalResult/);
  const again = run(); assert.notEqual(again.status, 0, 'vorhandenes Verzeichnis wird nicht überschrieben');
  assert.equal(spawnSync('python3', [new URL('../prototype/deploy_tech.py', import.meta.url).pathname, app, 'kurz'], { encoding: 'utf8' }).status !== 0, true);
  fs.rmSync(tmp, { recursive: true, force: true });
});

// ================= HOTFIX Standort mobil =================
import { locate } from '../app/js/geo.js';
import { pickedPlace, setFieldValue } from '../app/js/places.js';
const withGeo = async (impl, fn) => { const had = Object.getOwnPropertyDescriptor(globalThis.navigator, 'geolocation'); Object.defineProperty(globalThis.navigator, 'geolocation', { value: { getCurrentPosition: impl }, configurable: true }); try { return await fn(); } finally { if (had) Object.defineProperty(globalThis.navigator, 'geolocation', had); else delete globalThis.navigator.geolocation; } };
const okPos = { coords: { latitude: 49.45214, longitude: 11.07672, accuracy: 25 }, timestamp: 1 };
test('HOTFIX locate: Zeitüberschreitung/nicht verfügbar → ein zweiter Versuch ohne Hochgenauigkeit; verweigert → kein Wiederholen; beide scheitern → ursprünglicher Fehler', async () => {
  const calls = []; const impl = (script) => (ok, err, o) => { calls.push(o.enableHighAccuracy); const r = script[calls.length - 1]; r === 'ok' ? ok(okPos) : err({ code: r }); };
  for (const first of [3, 2]) { calls.length = 0; const p = await withGeo(impl([first, 'ok']), () => locate()); assert.deepEqual(calls, [true, false]); assert.equal(p.lat, 49.4521); }
  calls.length = 0; await withGeo(impl([1]), async () => { await assert.rejects(locate(), e => e.code === 1); }); assert.deepEqual(calls, [true]);
  calls.length = 0; await withGeo(impl([3, 2]), async () => { await assert.rejects(locate(), e => e.code === 3); }); assert.deepEqual(calls, [true, false]);
});
test('HOTFIX pickedPlace/setFieldValue: Auswahl überlebt Ereignisse ohne Textänderung; Wert wird gesetzt und nach dem nächsten Bild bestätigt', async () => {
  const el = { value: '', dataset: {}, blur() { this.blurred = true; } }; globalThis.requestAnimationFrame = f => setTimeout(f, 0);
  setFieldValue(el, 'Bamberg, Bayern, Deutschland'); el.dataset.ac = JSON.stringify({ label: el.value, lat: 49.9, lon: 10.9, short: 'Bamberg', name: 'Bamberg', cc: 'DE' });
  assert.equal(pickedPlace('Bamberg, Bayern, Deutschland', [el]).short, 'Bamberg'); assert.equal(pickedPlace('Bamb', [el]), null);
  el.value = 'Bamb'; await new Promise(r => setTimeout(r, 5)); assert.equal(el.value, 'Bamberg, Bayern, Deutschland', 'nachlaufendes Überschreiben im selben Bild wird zurückgesetzt');
  el.value = 'Fürth'; await new Promise(r => setTimeout(r, 5)); assert.equal(el.value, 'Fürth', 'spätere Nutzereingabe wird nie überschrieben'); assert.equal(el.blurred, undefined);
});

// ================= Routing-Fehlerdiagnose =================
import { route, probeRouters, RouteError, ROUTERS, routeErrorText } from '../app/js/data.js';
const PTS = [{ lat: 49.4521, lon: 11.0767 }, { lat: 48.8566, lon: 2.3522 }];
const okBody = { code: 'Ok', routes: [{ distance: 760000, duration: 27600, geometry: { coordinates: [[11.07, 49.45], [2.35, 48.85]] } }] };
const resp = (status, body) => ({ status, ok: status >= 200 && status < 300, json: async () => { if (body === undefined) throw new SyntaxError('x'); return body; } });
const withFetch = async (impl, fn) => { const o = globalThis.fetch; const calls = []; globalThis.fetch = async (u, init) => { calls.push(String(u)); return impl(String(u), calls.length, init); }; try { return await fn(calls); } finally { globalThis.fetch = o; } };
const netErr = () => { throw new TypeError('Failed to fetch'); };
test('ROUTING: Erfolg beim ersten Dienst; keine Wiederholung nötig; Geometrie/Distanz aus dem Dienst', async () => {
  await withFetch(() => resp(200, okBody), async calls => { const r = await route(PTS, { backoffMs: 0 }); assert.equal(r.service, 'osrm'); assert.equal(r.km, 760); assert.equal(calls.length, 1); assert.match(calls[0], /router\.project-osrm\.org\/route\/v1\/driving\/11\.07670,49\.45210;2\.35220,48\.85660/); });
});
test('ROUTING: Netzwerkfehler → 2. Versuch → Rückfall auf zweiten Dienst; Antwort stammt vom Dienst (service=fossgis), keine Luftlinie', async () => {
  await withFetch((u, n) => /router\.project-osrm/.test(u) ? netErr() : resp(200, okBody), async calls => { const r = await route(PTS, { backoffMs: 0 }); assert.equal(r.service, 'fossgis'); assert.equal(calls.filter(u => /osrm/.test(u)).length, 2); assert.match(calls.at(-1), /routing\.openstreetmap\.de\/routed-car\/route\/v1\/driving/); });
  await withFetch((u, n) => n === 1 ? resp(503, {}) : resp(200, okBody), async () => { assert.equal((await route(PTS, { backoffMs: 0 })).service, 'osrm'); }); // vorübergehend: Wiederholung beim selben Dienst
});
test('ROUTING: beide Dienste ausgefallen → klare Meldung nach Ursache, Selbsttest, „Erneut versuchen“, retryable, keine Luftlinie', async () => {
  await withFetch(netErr, async () => { await assert.rejects(route(PTS, { backoffMs: 0 }), e => { assert.ok(e instanceof RouteError); assert.equal(e.kind, 'network'); assert.equal(e.retryable, true); assert.match(e.message, /nicht erreichbar \(Netzwerkfehler\)/); assert.match(e.message, /Selbsttest: kein Routingdienst erreichbar/); assert.match(e.message, /keine Luftlinie/); assert.match(e.message, /Erneut versuchen/); assert.deepEqual(e.probe, { osrm: 'network', fossgis: 'network' }); return true; }); });
  await withFetch(() => resp(429, {}), async () => { await assert.rejects(route(PTS, { backoffMs: 0, probe: false }), e => e.kind === 'busy' && /ausgelastet/.test(e.message)); });
  await withFetch(() => resp(502, {}), async () => { await assert.rejects(route(PTS, { backoffMs: 0, probe: false }), e => e.kind === 'server' && /HTTP 502/.test(e.message)); });
});
test('ROUTING: Dienst erreichbar, aber Anfrage fehlgeschlagen → Selbsttest trennt Serverausfall von Strecken-/Anwendungsfehler', async () => {
  await withFetch(u => /overview=false/.test(u) ? resp(200, okBody) : netErr(), async () => { await assert.rejects(route(PTS, { backoffMs: 0 }), e => /OSRM \(router\.project-osrm\.org\) und OSM-Deutschland-Routing \(routing\.openstreetmap\.de\) sind erreichbar – nur die Anfrage für diese Strecke/.test(e.message)); });
  assert.deepEqual(await withFetch(() => resp(200, okBody), () => probeRouters()), { osrm: 'ok', fossgis: 'ok' });
});
test('ROUTING: keine Straßenverbindung / ungültige Anfrage = kein Serverausfall, keine Wiederholung, kein zweiter Dienst, nicht „retryable“', async () => {
  await withFetch(() => resp(200, { code: 'NoRoute' }), async calls => { await assert.rejects(route(PTS, { backoffMs: 0 }), e => e.kind === 'noroute' && e.retryable === false && /kein Serverausfall/.test(e.message)); assert.equal(calls.length, 1); });
  await withFetch(() => resp(400, { code: 'InvalidQuery' }), async calls => { await assert.rejects(route(PTS, { backoffMs: 0 }), e => e.kind === 'request' && !e.retryable && /Anwendungsfehler/.test(e.message)); assert.equal(calls.length, 1); });
});
test('ROUTING: Zeitüberschreitung (lange Strecke bekommt mehr Zeit als kurze), offline wird erkannt', async () => {
  const seen = []; const slow = (u, n, init) => new Promise((_, rej) => { seen.push(init.signal); init.signal.addEventListener('abort', () => rej(new DOMException('aborted', 'AbortError'))); });
  const short = [{ lat: 49.45, lon: 11.07 }, { lat: 49.60, lon: 11.0 }]; const t0 = Date.now();
  await withFetch(slow, async () => { await assert.rejects(route(short, { backoffMs: 0, budgetMs: 5200, probe: false }), e => e.kind === 'timeout' && /nicht rechtzeitig/.test(e.message)); });
  assert.ok(Date.now() - t0 < 8000);
  const o = Object.getOwnPropertyDescriptor(globalThis.navigator, 'onLine'); Object.defineProperty(globalThis.navigator, 'onLine', { value: false, configurable: true });
  try { await withFetch(netErr, async () => { await assert.rejects(route(PTS, { backoffMs: 0, probe: false }), e => e.kind === 'offline' && /keine Internetverbindung/.test(e.message)); }); } finally { o ? Object.defineProperty(globalThis.navigator, 'onLine', o) : delete globalThis.navigator.onLine; }
  assert.equal(ROUTERS.length, 2); assert.ok(routeErrorText(new RouteError('timeout')).length > 20);
});
test('ROUTING: Einbindung – Wiederholen-Angebot in Standardoberfläche und Cockpit; CSP erlaubt beide Dienste; Luftlinien-Rückfall nur als „geschätzt“ beim Umweg (nie als Route)', () => {
  const app = fs.readFileSync(new URL('../app/js/app.js', import.meta.url), 'utf8'), cock = fs.readFileSync(new URL('../prototype/cockpit.js', import.meta.url), 'utf8');
  assert.match(app, /if \(err\.retryable\) retryOffer\(\)/); assert.match(cock, /Erneut versuchen/);
  for (const f of ['../app/index.html', '../app/tesla/index.html']) { const h = fs.readFileSync(new URL(f, import.meta.url), 'utf8'); assert.match(h, /connect-src[^;]*router\.project-osrm\.org/); assert.match(h, /connect-src[^;]*routing\.openstreetmap\.de/); }
  const data = fs.readFileSync(new URL('../app/js/data.js', import.meta.url), 'utf8'); assert.doesNotMatch(data.slice(data.indexOf('export async function route('), data.indexOf('// Straßen-Distanzen')), /haversine|Luftlinie/);
});

// ================= TECH 03 – Ladeempfehlung je Stopp =================
import { planStops, tripModel, priceClass } from '../app/js/core.js';
import { stopAdvice } from '../app/js/advice.js';
const carR = { ...CAR_DEFAULTS, socPct: 90, reservePct: 20, targetPct: 20, minStopPct: 10, tempC: 15 };
const mkS = (id, km, price, ok = true, kw = 150, detour = 2) => ({ st: { id, op: id, maxKw: kw, lat: 49 + km / 1000, lon: 11, addr: id + ' Str. 1' }, kmAlong: km, detourKm: detour, detourDir: true, cur: 'dc', offer: { energy: price, status: ok ? STATUS.OK : STATUS.HINT, payOk: true, kind: 'adhoc', source: 'Fixture' }, payOk: true, useOk: true, access: { cls: 'public' }, avail: { kind: 'free' } });
const STN = [mkS('A1', 230, 0.45), mkS('A2', 240, 0.47), mkS('A3', 255, 0.40, false), mkS('B1', 470, 0.44), mkS('B2', 480, 0.46), mkS('B3', 455, 0.62)];
const routeRes = (cands, car, km) => ({ mode: 'route', routeKm: km, cands, plan: planStops(cands, car, km), trip: tripModel(car, km), elev: null, recs: [], pts: [{ short: 'Start' }, { short: 'Ziel' }] });
test('TECH03 ohne Stopp / ohne SoC: keine Ladeempfehlung, klare Meldung', () => {
  const a = stopAdvice(routeRes(STN, carR, 120), { car: carR }); assert.equal(a.status, 'no_stop'); assert.equal(a.stops.length, 0); assert.match(a.notes[0], /Kein Ladestopp nötig.*Reserve 20 %/);
  const c2 = { ...carR, socPct: null }, b = stopAdvice(routeRes(STN, c2, 600), { car: c2 }); assert.equal(b.status, 'missing_soc'); assert.match(b.notes[0], /Akkustand beim Start fehlt/);
});
test('TECH03 je Stopp genau eine Empfehlung mit Ankunft → Abfahrt → danach; Werte unverändert aus dem Ladeplan (keine zweite Rechnung)', () => {
  const r = routeRes(STN, carR, 700), S = { car: carR }, a = stopAdvice(r, S);
  assert.equal(a.status, 'stops'); assert.ok(a.stops.length >= 2, `Stopps: ${a.stops.length}`);
  a.stops.forEach((s, i) => { const p = r.plan.stops[i]; assert.equal(s.stationId, p.c.st.id); assert.equal(s.costEUR, p.cost.total); assert.equal(s.chargeKWh, p.E); assert.equal(s.arrivePct, p.arrivePct); assert.equal(s.departPct, p.departPct); assert.equal(s.of, a.stops.length); assert.ok(s.departPct > s.arrivePct); assert.equal(s.afterPct, i + 1 < a.stops.length ? r.plan.stops[i + 1].arrivePct : r.plan.arrivePct); assert.equal(s.afterLabel, i + 1 < a.stops.length ? 'dem nächsten Ladestopp' : 'dem Ziel'); assert.ok(s.reasons.length >= 3); assert.match(s.reasons[0], /Laden auf \d+ %.*nicht mehr als nötig/); });
  assert.equal(a.totalCostEUR, r.plan.total); assert.ok(a.arrivePct >= 19.5);
  assert.equal(stopAdvice(r, S), a, 'gleiches Objekt bei gleicher Eingabe'); assert.notEqual(stopAdvice(r, { car: { ...carR, socPct: 85 } }), a, 'neu berechnet bei geändertem Akkustand');
});
test('TECH03 Alternative: höchstens eine je Stopp, andere Station, gleicher Folgeplan (SoC-Kette bleibt gültig), Differenz nachvollziehbar; unsinnige Alternativen entfallen', () => {
  const r = routeRes(STN, carR, 700), a = stopAdvice(r, { car: carR }), withAlt = a.stops.filter(s => s.alternative);
  assert.ok(withAlt.length >= 1);
  for (const s of withAlt) { const x = s.alternative; assert.notEqual(x.stationId, s.stationId); assert.ok(Math.abs(x.kmAlong - s.kmAlong) <= 40); assert.ok(x.departPct <= 100 && x.arrivePct >= 10 && x.departPct > x.arrivePct); assert.ok(Math.abs(x.deltaCostEUR - (x.costEUR - s.costEUR)) < 1e-9); assert.match(s.reasons.join(' '), /Gegenüber „/); assert.ok(!('alternatives' in s)); }
  const far = [mkS('A1', 230, 0.45), mkS('X', 240, 2.5), mkS('B1', 470, 0.44), mkS('Y', 480, 2.6)], r2 = routeRes(far, carR, 700), a2 = stopAdvice(r2, { car: carR });
  assert.ok(a2.stops.every(s => s.alternative === null)); assert.ok(a2.stops.every(s => /keine sinnvolle Alternative|keinen weiteren nutzbaren Lader/.test(s.reasons.at(-1))));
});
test('TECH03 Unsicherheiten: unverbindlicher Preis, ungeprüfte Richtung, unbekannte Belegung und die Zeitschätzung werden je Stopp ausgewiesen; bestätigter Preis nie als unsicher', () => {
  const hint = [mkS('H1', 240, 0.30, false), mkS('B1', 470, 0.44)]; hint[1].detourDir = false; hint[1].avail = { kind: 'unk' };
  const a = stopAdvice(routeRes(hint, carR, 700), { car: carR }), byId = Object.fromEntries(a.stops.map(s => [s.stationId, s]));
  assert.ok(a.stops.every(s => s.uncertainties.some(u => /Ladezeit ist eine Schätzung/.test(u))));
  if (byId.H1) assert.ok(byId.H1.uncertainties.some(u => /unverbindlich/.test(u))); if (byId.B1) { assert.ok(byId.B1.uncertainties.some(u => /Belegung unbekannt/.test(u))); assert.ok(byId.B1.uncertainties.some(u => /Fahrtrichtung/.test(u))); assert.ok(!byId.B1.uncertainties.some(u => /Preis bestätigt/.test(u))); }
  const ok = stopAdvice(routeRes(STN.filter(s => priceClass(s.offer) === 'ok'), carR, 700), { car: carR }); assert.ok(ok.stops.every(s => !s.uncertainties.some(u => /^Preis /.test(u))));
});
test('TECH03 Einbindung: kanonisches Ergebnis enthält ALLE Ladestopps (nicht nur 3) mit Empfehlungsdetails; Sprachzusammenfassung nennt Folge-SoC, Alternative und Unsicherheit', () => {
  const r = routeRes(STN, carR, 700), S = { car: carR }, adv = stopAdvice(r, S);
  r.recs = r.plan.stops.slice(0, 2).map((p, i) => ({ key: 'plan' + i, label: 'x', c: p.c, E: p.E, cost: p.cost }));
  const k = canonicalResult(r, S, { now: NOW, advice: adv }), pi = k.items.filter(x => /^plan/.test(x.role));
  assert.equal(pi.length, r.plan.stops.length); assert.deepEqual(validateResult(k), []); assert.ok(pi.every((x, i) => x.advice && x.advice.departPct === adv.stops[i].departPct && Array.isArray(x.advice.reasons) && x.durationIsEstimate === true));
  const d = decisionSummary(r, S, adv), stopAns = d.answers.filter(a => /^Ladestopp \d+ von/.test(a.q));
  assert.equal(stopAns.length, adv.stops.length); assert.ok(stopAns.every(a => /Danach ca\. \d+ % bei dem/.test(a.a) && /Unsicher:/.test(a.a))); assert.ok(stopAns.some(a => /Alternative:/.test(a.a)));
  assert.match(decisionSummary(r, S).answers.find(a => /^Ladestopp 1 von/.test(a.q)).a, /Kosten .* €, Preis/); // ohne Advice unverändertes Verhalten
});
test('TECH03 Kern unverändert: advice.js enthält keine Planungsschleife über Ladezustände und ändert res/plan nie', () => {
  const src = fs.readFileSync(new URL('../app/js/advice.js', import.meta.url), 'utf8'); assert.doesNotMatch(src, /planStops\(|dpPlan|chargeMinutes\(/);
  const r = routeRes(STN, carR, 700), snap = JSON.stringify(r.plan.stops.map(s => [s.c.st.id, s.E, s.cost.total, s.arrivePct])); stopAdvice(r, { car: carR }); assert.equal(JSON.stringify(r.plan.stops.map(s => [s.c.st.id, s.E, s.cost.total, s.arrivePct])), snap);
});

// ---- Journey-Planner-Abschluss: Alternative Straßenroute + abgesicherte Alternativenbewertung ----
import { altRouteInfo } from '../app/js/summary.js';
test('JP Alternative Straßenroute: Differenz Strecke/Zeit, nur mit echter Geometrie; ohne Alternative keine Aussage; im kanonischen Ergebnis', () => {
  assert.equal(altRouteInfo({ routeKm: 100, routeMin: 60 }), null);
  const ai = altRouteInfo({ routeKm: 100, routeMin: 60, altRoute: { km: 112, min: 55, coords: [[0, 0], [1, 1]] } });
  assert.equal(Math.round(ai.deltaKm), 12); assert.equal(Math.round(ai.deltaMin), -5); assert.match(ai.text, /\+12 km und −5 min.*Ladeplan.*Hauptroute/);
  const r = routeRes(STN, carR, 700); r.routeMin = 420; r.altRoute = { km: 712, min: 430, coords: [[0, 0], [1, 1]] };
  const d = decisionSummary(r, { car: carR }); assert.equal(Math.round(d.decision.itinerary.routeAlternative.deltaKm), 12); assert.deepEqual(validateResult(canonicalResult(r, { car: carR }, { now: NOW })), []);
  assert.ok(decisionSummary(r, { car: carR }).answers.some(a => a.q === 'Alternative Straßenroute'));
});
test('JP route(): alternatives=true angefragt; Alternative nur bei deutlichem Unterschied und plausibler Länge; Hauptroute bleibt Primärroute', async () => {
  const { route } = await import('../app/js/data.js'); const g = n => ({ coordinates: Array.from({ length: n }, (_, i) => [11 + i * .01, 49]) });
  const mk = alts => async url => { mk.url = url; return { ok: true, status: 200, json: async () => ({ code: 'Ok', routes: [{ distance: 100000, duration: 3600, geometry: g(5) }, ...alts] }) }; };
  const old = globalThis.fetch;
  try {
    globalThis.fetch = mk([{ distance: 112000, duration: 3500, geometry: g(4) }]); let r = await route([{ lat: 49, lon: 11 }, { lat: 50, lon: 12 }], { probe: false });
    assert.match(mk.url, /alternatives=true/); assert.equal(r.km, 100); assert.equal(Math.round(r.alt.km), 112);
    globalThis.fetch = mk([{ distance: 100500, duration: 3620, geometry: g(4) }]); r = await route([{ lat: 49, lon: 11 }, { lat: 50, lon: 12 }], { probe: false }); assert.equal(r.alt, null, 'kaum anders → keine Alternative');
    globalThis.fetch = mk([{ distance: 400000, duration: 9000, geometry: g(4) }]); r = await route([{ lat: 49, lon: 11 }, { lat: 50, lon: 12 }], { probe: false }); assert.equal(r.alt, null, 'unplausibel lang → keine Alternative');
  } finally { globalThis.fetch = old; }
});
test('JP Alternativenbewertung: nie hinter dem Folgestopp; Risikoaufschlag/Richtungsprüfung wirken auf Empfehlung und Alternative gleich; SoC-Kette gültig', () => {
  const st = [mkS('A1', 230, 0.45), mkS('A2', 236, 0.40), mkS('A3', 300, 0.30), mkS('B1', 470, 0.44), mkS('B2', 440, 0.40)];
  const r = routeRes(st, carR, 700), a = stopAdvice(r, { car: carR });
  a.stops.forEach((s, i) => { const nxt = a.stops[i + 1], x = s.alternative; if (x && nxt) assert.ok(x.kmAlong < nxt.kmAlong - 5, `Alternative ${x.name} (km ${x.kmAlong}) hinter Folgestopp ${nxt.kmAlong}`); if (x) { assert.ok(x.arrivePct >= 10 - 1e-6 && x.departPct <= 100 + 1e-6); if (nxt) assert.ok(x.departPct >= s.departPct - 40); } });
  const hintCheap = [mkS('P', 240, 0.45), mkS('Q', 244, 0.44, false), mkS('B1', 470, 0.44)], a2 = stopAdvice(routeRes(hintCheap, carR, 700), { car: carR });
  const s1 = a2.stops.find(s => s.stationId === 'P' || s.stationId === 'Q'); assert.ok(s1);
  if (s1.alternative) assert.ok(s1.reasons.join(' ').includes('Aufschlag für unverbindliche Preise'), 'Bewertungsgrundlage genannt');
  const un = mkS('U', 244, 0.30); un.detourDir = false; un.detourKm = 8; const r3 = routeRes([mkS('P', 240, 0.45), un, mkS('B1', 470, 0.44)], carR, 700), a3 = stopAdvice(r3, { car: carR });
  assert.ok(a3.stops.every(s => s.alternative?.stationId !== 'U' || s.stationId !== 'P' || /ungeprüften Umweg/.test(s.reasons.join(' '))));
});
