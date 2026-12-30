import test from 'node:test';
import assert from 'node:assert/strict';
import {journeyView,socSeries} from '../prototype/journey.js';
import { planMetrics, tripModel, planStops, CAR_DEFAULTS, STATUS, occText } from '../app/js/core.js';
import { wxLine, wxDetail, WX_SOURCE } from '../app/js/weather.js';

const car={...CAR_DEFAULTS,socPct:80,targetPct:30};
const c=(id,offer={status:STATUS.OK,energy:.5,payOk:true})=>({st:{id,op:'Test'},offer,access:{cls:'public'},kmAlong:100,detourKm:2});
const stop=(id,offer)=>({c:c(id,offer),E:20,arrivePct:25,departPct:65,cost:{total:12,minutes:20,bought:24}});
const route=(p,trip={noStop:false,arrivePct:5})=>({mode:'route',routeKm:300,routeMin:160,pts:[{short:'Start'},{short:'Ziel'}],trip,plan:p});
const plan=(stops)=>({stops,infeasible:false,arrivePct:35,total:stops.length*12,minutes:stops.length*20});
test('Ortsansicht durch neues Reiseinstrument nicht verändert',()=>assert.equal(journeyView({mode:'place'},car),null));
test('Kern liefert bei noStop kein res.plan: vollständige Null-Stopp-Entscheidung',()=>{
  const t=tripModel(car,30), v=journeyView(route(null,t),car);
  assert.equal(t.noStop,true);assert.equal(v.state,'zero');assert.equal(v.cost,0);assert.equal(v.chargeMin,0);assert.equal(v.arrive,t.arrivePct);assert.equal(v.totalMin,160);assert.equal(v.quality,null);
});
test('Fehlender Akkustand wird nicht als 100% oder planbarer Null-Stopp gezeigt',()=>{
  for(const x of [null,undefined,'']) {const v=journeyView(route(null,null),{...car,socPct:x});assert.equal(v.state,'missing');assert.equal(v.start,null);assert.equal(v.cost,null);assert.equal(v.arrive,null);}
});
test('Keine vollständige Route: Teilplan wird nicht als Empfehlung ausgegeben',()=>{
  const v=journeyView(route({...plan([stop('partial')]),infeasible:true,atKm:120}),car);
  assert.equal(v.state,'infeasible');assert.equal(v.atKm,120);assert.equal(v.cost,null);assert.equal(v.stops.length,0);
});
test('Alle Stopps, auch mehr als 3; exakte Kosten / Ladezeit / Ziel-SOC statt eigener Berechnung',()=>{
  const p=plan(Array.from({length:5},(_,i)=>stop(String(i)))), res=route(p), before=JSON.stringify(res);
  const v=journeyView(res,car), m=planMetrics([p],res.routeMin);
  assert.equal(v.state,'planned');assert.deepEqual(v.stops,p.stops);assert.equal(v.cost,p.total);assert.equal(v.chargeMin,p.minutes);assert.equal(v.arrive,p.arrivePct);assert.equal(v.driveMin,m.driveMin);assert.equal(v.totalMin,m.tripMin);assert.equal(v.quality,'ok');assert.equal(JSON.stringify(res),before);
});
test('Preisqualität nicht mit bestätigten Werten vermischt',()=>{
  for(const [offer,want] of [[{status:STATUS.HINT,energy:.4,payOk:true},'hint'],[{status:STATUS.OK,energyHi:.6,payOk:true},'cap'],[{status:STATUS.OK,energy:.4,payOk:true,userEntry:true},'own'],[{status:STATUS.OLD,energy:.4,payOk:true},'old']]){
    const v=journeyView(route(plan([stop('a'),stop('b',offer)])),car);
    assert.equal(v.quality,want);assert.notEqual(v.qualityText,'Alle Ladepreise bestätigt');
  }
});
test('Preis mit unklarem Zahlungsweg bleibt unverbindlich',()=>{
 const v=journeyView(route(plan([stop('x',{status:STATUS.OK,energy:.5,payOk:false})])),car);assert.equal(v.quality,'hint');
});
test('Unklare Zugangs- und unvollständige Zahlenlage erzeugt keine angeblich sichere Reise',()=>{
  const p=plan([stop('x')]);p.stops[0].c.access.cls='conflict';assert.equal(journeyView(route(p),car).state,'unavailable');
  const q=plan([stop('x')]);q.stops[0].cost.bought=undefined;assert.equal(journeyView(route(q),car).state,'unavailable');
  assert.equal(journeyView(route({...plan([]),arrivePct:null}),car).state,'unavailable');
});
test('Unbekannte Fahrzeit nicht durch Null oder Fantasiewert ersetzen',()=>{
  const v=journeyView({...route(plan([stop('x')])),routeMin:null},car);
  assert.equal(v.driveMin,null);assert.equal(v.totalMin,null);assert.equal(v.chargeMin,20);
});
test('Wirkliche Kernberechnung mit Ladestopp: Zahlen unverändert',()=>{
  const vehicle={...CAR_DEFAULTS,socPct:45,targetPct:20,consumption:16,capacityKWh:57.5};
  const candidates=[80,140,200,260].map((km,i)=>({st:{id:String(i),op:'Test',maxKw:150},offer:{energy:.5,status:STATUS.OK,payOk:true},cur:'dc',kmAlong:km,detourKm:0,detourDir:true,useOk:true,payOk:true,access:{cls:'public'}}));
  const p=planStops(candidates,vehicle,300);assert.equal(p.infeasible,false);assert.ok(p.stops.length);
  const v=journeyView(route(p,tripModel(vehicle,300)),vehicle);assert.equal(v.state,'planned');assert.equal(v.cost,p.total);assert.equal(v.arrive,p.arrivePct);
});

// Render the actual cockpit renderer in an isolated deterministic DOM stub.
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('../prototype/cockpit.js',import.meta.url),'utf8');
const renderer=source.slice(source.indexOf('// UX 12: ein Reiseinstrument'),source.indexOf('// ---------- Fadenkarte'));
function htmlFor(res, vehicle=car){
 const ui={p:{decide:{innerHTML:''}},dock:{innerHTML:''}};
 const context={wxLine,wxDetail,WX_SOURCE,occText,occHtml:()=>'unbekannt',priceState:()=>({k:'ok',text:'aktuell bestätigt'}),stateTxt:()=>'aktuell bestätigt',stateNote:()=>'',infraHtml:st=>`<span class="infra" data-infra="${st.id}"></span>`,infraOf:()=>[{state:'yes'}],ensureFor:async()=>({}),tripHtml:()=>"",scHintHtml:()=>"",gapHtml:()=>"",custTxt:()=>"",noticeHtml:()=>"",fitHtml:()=>"",departHtml:()=>"",stopWindow:()=>"",favLine:()=>"",PNAME:{},isFav:()=>false,stopTimes:()=>[],socBar:()=>"",cityOf:()=>"",stopAdvice:()=>null,PCLASS:{},ui,res,S:{car:vehicle},journeyView,socSeries,betterOption:()=>null,qcls:()=> 'ok',qChip:()=> '<span>bestätigt</span>',navLinks:()=>'<button>Navigation</button>',priceTxt:()=> '0,50',readableName:s=>s.id,legacyBlock:()=>'',syncDock:()=>{},esc:s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;'),hm:n=>n==null?'–':String(n)+' min',km:n=>String(n),n2:n=>String(n),recsOf:()=>[],distTxt:()=>''};
 vm.runInNewContext(renderer+'\nrenderJourney();',context); return ui.p.decide.innerHTML;
}
test('Reiseinstrument rendert alle fünf Stopps, nächsten Stopp mit Navigation und SOC-Faden',()=>{
 const html=htmlFor(route(plan(Array.from({length:5},(_,i)=>stop('station-'+i)))));
 assert.match(html,/data-journey="planned"/);assert.match(html,/5 Stopps/);assert.match(html,/class="ccx-soc"/); // 3.4: alle Stopps in einer Liste, Akkukurve
 assert.equal((html.match(/class="ccx-jstop"/g)||[]).length,5);
 assert.equal((html.match(/<button>Navigation<\/button>/g)||[]).length,5);
 assert.match(html,/station-4/);assert.match(html,/60 <small>€/);
});
test('Null-Stopp, fehlende Eingabe und unvollständiges Ergebnis im tatsächlichen Renderer getrennt',()=>{
 assert.match(htmlFor(route(null,{noStop:true,arrivePct:60})),/Kein Ladestopp erforderlich/);
 assert.match(htmlFor(route(null,null),{...car,socPct:null}),/Start-Akkustand angeben/);
 const html=htmlFor(route({...plan([stop('partial')]),infeasible:true,atKm:120}));
 assert.match(html,/Kein lückenloser Ladeplan möglich/);assert.doesNotMatch(html,/<button>Navigation/);
});
