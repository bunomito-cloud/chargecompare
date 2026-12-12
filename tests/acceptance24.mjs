// Abnahme 2.4 Infrastruktur & Ladekomfort – echte OSM-Daten (Geofabrik-Aufbereitung), echte Ladedaten, iPhone-Emulation.
import { launch, open, searchRoute, OUT, BASE } from './e2e-lib.mjs';
import fs from 'node:fs';

const prof = '/tmp/claude-0/s/469257935097/scratchpad/prof-24';
fs.rmSync(prof, { recursive: true, force: true });
const { ctx, page, log } = await launch(prof);
const tag = BASE.startsWith('https') ? 'live' : 'lokal';
const R = {}; const fails = [];
const check = (id, ok, msg) => { (R[id] ||= []).push((ok ? 'OK ' : 'FEHLER ') + msg); if (!ok) fails.push(`${id}: ${msg}`); };
const reqs = []; page.on('request', r => reqs.push(r.url()));
const poiReq = () => reqs.filter(u => u.includes('/data/poi/t/')).length;
const stationReq = () => reqs.filter(u => /uekala|openchargemap|\/data\/nl\//.test(u)).length;

await open(page);
await page.evaluate(() => { const S = window.CC.settings(); S.ocmKey = 'proxy-injected'; localStorage.setItem('cc2.settings', JSON.stringify(S)); });
await open(page);

async function searchPlace(q) {
  const r0 = await page.evaluate(() => window.CC.runs);
  await page.click('.seg button[data-mode=place]'); await page.fill('#place', q); await page.click('#go');
  await page.waitForFunction(n => window.CC.runs > n && !document.querySelector('#go').disabled, r0, { timeout: 120000 });
  await waitCf();
}
const waitCf = async () => { await page.waitForFunction(() => { const r = window.CC.state(); return r && r.recs.every(x => window.CC.comfort(x.c.st.id) !== null); }, null, { timeout: 90000 }).catch(() => { }); await page.waitForTimeout(500); };
const st = () => page.evaluate(() => {
  const r = window.CC.state(), S = window.CC.settings();
  const cf = id => { const v = window.CC.comfort(id); return v === null ? null : v && { n: v.items.length, nodata: !!v.nodata, kats: Object.keys(v.has), wc: !!(v.has.t?.length || v.wcIn.length), food: !!(v.has.c?.length || v.has.r?.length), shop: !!v.has.s?.length, maxD: Math.max(0, ...v.items.map(i => i.d)), unknownOH: v.items.filter(i => i.state && !i.state.known).length, withOH: v.items.filter(i => i.state?.known).length, first: v.items.slice(0, 4).map(i => `${i.kat} ${i.name || '(ohne Namen)'} ${i.d} m ${i.state?.text || ''}`) }; };
  return {
    n: r.cands.length, base: r.base.length, radius: S.comfortM,
    recs: r.recs.map(x => ({ id: x.c.st.id, key: x.key, label: x.label, op: x.c.st.op, addr: x.c.st.addr, ll: [x.c.st.lat.toFixed(5), x.c.st.lon.toFixed(5)].join(','), total: x.c.cost?.total, why: x.why, cf: cf(x.c.st.id) })),
    cands: r.cands.map(c => ({ id: c.st.id, cf: cf(c.st.id) })),
    comfort: r.comfort ? { id: r.comfort.c.st.id, extra: r.comfort.extra, cheapest: r.comfort.cheapest.cost.total } : null,
    verdict: document.querySelector('#verdict').innerText, status: document.querySelector('#status').textContent,
    card0: document.querySelector('#recs .rec')?.innerText || '', listIcons: document.querySelectorAll('#all .cfi').length,
    sources: document.querySelector('#srcList').textContent, poi: window.CC.poiStats(),
  };
});

// ---- 1. Tesla Fürth (Stichprobe aus der Machbarkeitsprüfung) ----
await searchPlace('Fürth Hornschuchpromenade');
let s = await st();
const r0 = s.recs[0];
check('I1 Fürth', s.recs.length > 0 && s.recs.every(r => r.cf), `${s.n} Stationen, ${s.recs.length} Empfehlungen, Infrastruktur für alle Empfehlungen geladen`);
check('I1 Fürth', /Infrastruktur ≤ 500 m/.test(s.card0), `Karte zeigt Infrastruktur-Zeile: „${s.card0.match(/Infrastruktur ≤ 500 m[^\n]*\n?[^\n]*/)?.[0]?.replace(/\n/g, ' ') || ''}“`);
check('I1 Fürth', s.recs.every(r => !r.cf || r.cf.maxD <= 500), `alle Einträge ≤ 500 m (max ${Math.max(...s.recs.map(r => r.cf?.maxD || 0))} m)`);
check('I1 Fürth', s.listIcons > 0, `Symbole in der Stationsliste: ${s.listIcons}`);
check('I1 Fürth', /OpenStreetMap via Geofabrik, ODbL/.test(s.sources) && /Stand \d/.test(s.sources), `Quelle & Datenstand: ${s.sources.split('\n').find(l => /Geofabrik/.test(l))}`);
for (const r of s.recs.slice(0, 3)) check('I1 Fürth', true, `${r.label}: ${r.op} – ${r.cf?.n} Einträge [${r.cf?.kats.join(',')}] · Öffnungszeiten bekannt ${r.cf?.withOH}, unbekannt ${r.cf?.unknownOH} · ${r.cf?.first.join(' | ')}`);
// Details beim Öffnen: Popup
const pop = await page.evaluate(async id => { const m = window.CC.map(); let el = null; m.eachLayer(l => { if (!el && l.options?.title && l.getPopup && l.getLatLng) el = l; }); el.openPopup(); await new Promise(r => setTimeout(r, 1500)); return document.querySelector('.leaflet-popup-content')?.innerText || ''; });
check('I1 Fürth', /Infrastruktur ≤ 500 m/.test(pop) && /(Luftlinie|Keine Einträge|keine Infrastrukturdaten)/.test(pop), `Popup: ${pop.split('Infrastruktur')[1]?.replace(/\n/g, ' | ').slice(0, 260)}`);
await page.evaluate(() => window.CC.map().closePopup());

// ---- 2. Umkreis umstellen: keine neue Stationssuche, Einträge passen zum Umkreis ----
const sr0 = stationReq();
await page.locator('details.opts').evaluate(d => d.open = true);
for (const m of [100, 250, 1000, 500]) {
  await page.selectOption('#cfRadius', String(m)); await waitCf();
  s = await st();
  check('I2 Umkreis', s.radius === m && s.recs.every(r => !r.cf || r.cf.maxD <= m), `${m} m: Empfehlung 1 ${s.recs[0]?.cf?.n} Einträge, max ${Math.max(0, ...s.recs.map(r => r.cf?.maxD || 0))} m`);
}
check('I2 Umkreis', stationReq() === sr0, `keine erneute Stationsabfrage beim Umstellen (${stationReq() - sr0} Anfragen)`);

// ---- 3. Filter Toilette / Gastronomie / Einkauf ----
const nAll = s.base;
for (const [id, k, name] of [['#cfT', 'wc', 'Toilette'], ['#cfF', 'food', 'Gastronomie'], ['#cfS', 'shop', 'Einkauf']]) {
  await page.check(id); await page.waitForFunction(() => !/wird geladen/.test(document.querySelector('#status').textContent), null, { timeout: 120000 }); await waitCf();
  s = await st();
  check('I3 Filter', s.cands.every(c => c.cf && c.cf[k]) && s.recs.every(r => r.cf && r.cf[k]), `nur mit ${name}: ${s.n} von ${s.base} Stationen, alle Empfehlungen erfüllen es (${s.recs.length})`);
  check('I3 Filter', /ausgeblendet/.test(s.verdict), `Hinweis: ${s.verdict.match(/Filter „[^·]*/)?.[0]}`);
  await page.uncheck(id); await page.waitForTimeout(600);
}
s = await st();
check('I3 Filter', s.n === nAll, `Filter aus: wieder alle ${s.n} Stationen`);
const persisted = await page.evaluate(() => JSON.parse(localStorage.getItem('cc2.settings')).comfortM);
check('I3 Filter', persisted === 500, `Umkreis gespeichert (${persisted} m)`);

// ---- 4. Komfortempfehlung mit Mehrkosten (Nürnberg, größere Auswahl) ----
await searchPlace('Nürnberg Hauptbahnhof');
s = await st();
const cr = s.recs.find(r => r.key === 'comfort') || s.recs.find(r => /Komfortstopp/.test(r.why));
check('I4 Komfort', !!s.comfort && !!cr, s.comfort ? `Komfortstopp ${cr?.op}: „${(cr?.why.match(/Im Umkreis[^]*$/) || [cr?.why])[0]}“` : 'kein Komfortstopp ermittelt');
check('I4 Komfort', !s.comfort || s.comfort.extra >= -0.005, `Mehrkosten ${s.comfort?.extra?.toFixed(2)} € (günstigste ${s.comfort?.cheapest?.toFixed(2)} €)`);

// ---- 5. Kartenbewegung: keine erneuten Infrastrukturabrufe für bereits geladene Gebiete ----
const p0 = poiReq();
await page.evaluate(() => { const m = window.CC.map(); m.panBy([60, 0]); });
await page.waitForTimeout(2500);
await page.evaluate(() => { const m = window.CC.map(); m.panBy([-60, 0]); });
await page.waitForTimeout(2500);
check('I5 Karte', poiReq() - p0 === 0, `eigene Kartenbewegungen: ${poiReq() - p0} Infrastrukturabrufe`);

// ---- 6. Gerätespeicher: nach Neustart aus dem Cache, ohne erneuten Download ----
await open(page);
const f0 = poiReq();
await searchPlace('Fürth Hornschuchpromenade');
s = await st();
check('I6 Gerätespeicher', s.recs.every(r => r.cf) && poiReq() - f0 === 0 && s.poi.fromDevice > 0, `nach Neustart: ${poiReq() - f0} Kachel-Downloads, ${s.poi.fromDevice} aus dem Gerätespeicher`);

// ---- 7. Weitere Orte (DE/AT/IT/NL) und außerhalb der Abdeckung ----
for (const q of ['Nürnberg Hauptbahnhof', 'Bamberg', 'Schweinfurt', 'Innsbruck', 'Bozen', 'Venezia Mestre', '1012 AB Amsterdam', 'Madrid']) {
  await searchPlace(q);
  s = await st();
  const r = s.recs[0];
  if (q === 'Madrid') check('I7 Orte', s.recs.every(x => x.cf?.nodata), `Madrid (nicht aufbereitet): ${s.recs.length} Empfehlungen, Infrastruktur als „keine Daten für dieses Gebiet“ gekennzeichnet`);
  else check('I7 Orte', s.recs.length > 0 && s.recs.every(x => x.cf && !x.cf.nodata), `${q}: ${s.recs.length} Empfehlungen · Empfehlung 1 (${r?.op}, ${r?.addr}, ${r?.ll}): ${r?.cf?.n} Einträge [${r?.cf?.kats.join(',')}] · ${r?.cf?.first.slice(0, 2).join(' | ')}`);
}

// ---- 8. Route mit Filter Toilette (Nürnberg → München) ----
await open(page);
await page.locator('details.opts').evaluate(d => d.open = true);
await page.check('#cfT');
await searchRoute(page, 'Nürnberg', 'München', [], { '#soc': 30 });
await page.waitForFunction(() => !/wird geladen/.test(document.querySelector('#status').textContent), null, { timeout: 180000 }).catch(() => { });
await waitCf();
s = await st();
check('I8 Route', s.recs.length > 0 && s.recs.every(r => r.cf?.wc), `Nürnberg→München, nur mit Toilette: ${s.n} von ${s.base} Stationen, ${s.recs.length} Empfehlungen, alle mit Toilette · ${s.recs.map(r => r.label).join(' / ')}`);
await page.uncheck('#cfT'); await page.waitForTimeout(800);

const errs = log.filter(l => /pageerror|TypeError|ReferenceError/.test(l));
check('Konsole', !errs.length, `keine JS-Fehler (${errs.length})${errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''}`);
await page.screenshot({ path: `${OUT}acceptance24-${tag}.png`, fullPage: false });
fs.writeFileSync(`${OUT}acceptance24-${tag}.json`, JSON.stringify({ R, fails }, null, 1));
for (const [k, v] of Object.entries(R)) { console.log(k); for (const x of v) console.log('  ' + x); }
console.log(fails.length ? `FEHLER: ${fails.length}` : 'ALLE OK');
await ctx.close();
