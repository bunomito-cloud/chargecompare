import test from 'node:test';
import assert from 'node:assert/strict';
import { recommend, STATUS, CAR_DEFAULTS } from '../app/js/core.js';
import { decisionSummary, comparable, validNavPoint, shareData, mapLinks, summaryHtml, factsHtml, stationFacts } from '../app/js/summary.js';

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
