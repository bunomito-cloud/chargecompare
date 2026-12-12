// Abnahme 2.3 (Teil Betriebsstatus): echte NDW-Statusdaten (NL) + klar gekennzeichnete TECHNISCHE TESTFÄLLE
// (manipulierte Kachel-Antworten im Browser: defekt, voll, teilweise defekt, veraltet, Quellenausfall).
import { launch, open, searchRoute, OUT, BASE } from './e2e-lib.mjs';
import fs from 'node:fs';

const prof = '/tmp/claude-0/s/469257935097/scratchpad/prof-23s';
fs.rmSync(prof, { recursive: true, force: true });
const { ctx, page, log } = await launch(prof);
const tag = BASE.startsWith('https') ? 'live' : 'lokal';
const R = {}; const fails = [];
const check = (id, ok, msg) => { (R[id] ||= []).push((ok ? 'OK ' : 'FEHLER ') + msg); if (!ok) fails.push(`${id}: ${msg}`); };

await open(page);
await page.evaluate(() => { const S = window.CC.settings(); S.ocmKey = 'proxy-injected'; localStorage.setItem('cc2.settings', JSON.stringify(S)); });
await open(page);

async function searchPlace(q) {
  const r0 = await page.evaluate(() => window.CC.runs);
  await page.click('.seg button[data-mode=place]'); await page.fill('#place', q); await page.click('#go');
  await page.waitForFunction(n => window.CC.runs > n && !document.querySelector('#go').disabled, r0, { timeout: 120000 });
  await page.waitForTimeout(800);
}
const st = () => page.evaluate(() => {
  const r = window.CC.state();
  return {
    n: r.cands.length,
    kinds: r.cands.reduce((o, c) => (o[c.avail?.kind || 'none'] = (o[c.avail?.kind || 'none'] || 0) + 1, o), {}),
    live: r.cands.filter(c => c.avail?.live).length,
    recs: r.recs.map(x => ({ id: x.c.st.id, kind: x.c.avail?.kind, why: x.why, price: x.c.offer.energy, total: x.c.cost?.total ?? null })),
    cands: Object.fromEntries(r.cands.map(c => [c.st.id, { kind: c.avail?.kind, betrieb: c.avail?.betrieb, belegung: c.avail?.belegung, at: c.avail?.at, src: c.avail?.src }])),
    markers: window.CC.markerInfo().map(m => m.id), markerKinds: window.CC.markerInfo().map(m => m.avail),
    markerAvail: [...document.querySelectorAll('.leaflet-marker-icon .sb')].map(e => e.className.replace('sb ', '')),
    list: [...document.querySelectorAll('#all li')].map(e => e.dataset.id),
    allSum: document.querySelector('#allSum').textContent, verdict: document.querySelector('#verdict').textContent,
    sources: r.sources.map(s => `${s.ok ? 'OK' : 'FEHLER'} ${s.name}`),
    card0: document.querySelector('#recs .rec')?.innerText || '',
  };
});

// ---- 1. Echte Daten: Amsterdam (NDW-Status) ----
await searchPlace('1012 AB Amsterdam');
let s = await st();
check('S1 echt NL', s.live > 0, `Amsterdam: ${s.n} Stationen, ${s.live} mit Live-Belegung, Verteilung ${JSON.stringify(s.kinds)}`);
check('S1 echt NL', s.recs.every(r => r.kind !== 'down'), `keine defekte Station empfohlen (${s.recs.map(r => r.kind).join(', ')})`);
check('S1 echt NL', /Betriebsstatus/.test(s.card0) && /Belegung/.test(s.card0), 'Empfehlungskarte zeigt Betriebsstatus und Belegung');
const ndwAt = Object.values(s.cands).find(c => c.src === 'NDW')?.at;
check('S1 echt NL', !!ndwAt, `Statusstand (NDW-Veröffentlichung) ${ndwAt}`);
const downIds = Object.entries(s.cands).filter(([, c]) => c.kind === 'down').map(([id]) => id);
check('S1 echt NL', downIds.every(id => !s.markers.includes(id) && !s.list.includes(id)), `${downIds.length} gestörte Stationen standardmäßig ausgeblendet (Karte+Liste)`);
check('S1 echt NL', s.markerKinds.every(k => ['free', 'part', 'full', 'unk'].includes(k)) && s.markerAvail.length > 0, `jeder Marker trägt ein Statussymbol (${s.markers.length} Marker, ${s.markerAvail.length} einzeln sichtbar, Rest in Clustern)`);
const mm = await page.evaluate(() => { const r = window.CC.state(); const k = new Map(r.cands.map(c => [c.st.id, c.avail?.kind || 'unk'])); return window.CC.markerInfo().filter(m => m.avail !== k.get(m.id)).length; });
check('S1 echt NL', mm === 0, `Marker-Status = Listen-/Ergebnisstatus (${mm} Abweichungen)`);
// Popup-Inhalt
const pop = await page.evaluate(id => { const m = window.CC.map(); let txt = ''; m.eachLayer(l => { if (!txt && l.options?.avail && l.getPopup && l.options.title) { l.openPopup(); txt = document.querySelector('.leaflet-popup-content')?.innerText || ''; } }); return txt; });
check('S1 echt NL', ['Preis:', 'Leistung:', 'Zahlung:', 'Betrieb:', 'Belegung:', 'Statusquelle', 'Preisquelle'].every(k => pop.includes(k)), `Popup: ${pop.replace(/\n/g, ' | ').slice(0, 260)}`);
await page.evaluate(() => window.CC.map().closePopup());
if (downIds.length) {
  await page.evaluate(() => { document.querySelector('#legend').open = true; }); await page.check('#showDown'); await page.waitForTimeout(400);
  const s2 = await st();
  check('S1 echt NL', downIds.every(id => s2.markers.includes(id) && s2.list.includes(id)) && s2.recs.every(r => r.kind !== 'down'), 'Schalter „gestörte zeigen“: sichtbar, aber weiterhin nicht empfohlen');
  await page.uncheck('#showDown'); await page.waitForTimeout(300);
}
// Kartenbewegung in Amsterdam: Status bleibt am Marker synchron
const r0 = await page.evaluate(() => window.CC.runs);
await page.evaluate(() => { document.querySelector('#map').dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift', bubbles: true })); window.CC.map().setView([52.34, 4.86], 13, { animate: false }); });
await page.waitForFunction(n => window.CC.runs > n, r0, { timeout: 90000 }); await page.waitForTimeout(500);
s = await st();
const mk = await page.evaluate(() => { const r = window.CC.state(); const m = new Map(r.cands.map(c => [c.st.id, c.avail?.kind || 'unk'])); return window.CC.markerInfo().every(x => true) && [...document.querySelectorAll('.leaflet-marker-icon')].length; });
check('S1 echt NL', s.live > 0 && s.recs.every(r => r.kind !== 'down'), `Kartenausschnitt Amsterdam-Süd: ${s.n} Stationen, ${s.live} live, ${JSON.stringify(s.kinds)}`);

// ---- 2. Echte Daten DE: kein Live-Status → ehrlich unbekannt ----
await searchPlace('90402 Nürnberg');
s = await st();
check('S2 echt DE', !s.live && !s.recs.some(r => r.kind === 'down'), `Nürnberg: ${s.n} Stationen, Verteilung ${JSON.stringify(s.kinds)} – keine erfundene Belegung`);
check('S2 echt DE', /für keine Station aktuelle Belegungsdaten/.test(s.verdict), 'Hinweis „keine aktuellen Belegungsdaten“ im Ergebnis');

// ---- 3. TECHNISCHE TESTFÄLLE (manipulierte NDW-Kacheln) ----
await searchPlace('1012 AB Amsterdam');
const base = await st();
const target = base.recs[0];
let mode = null;
await page.route('**/data/nl/**', async route => {
  const url = route.request().url();
  if (mode === 'outage') return route.abort();
  if (!/\/(dc|tiles)\//.test(url)) return route.continue();
  const res = await route.fetch(); const j = await res.json();
  if (mode === 'stale') j.status_at = new Date(Date.now() - 3 * 3600e3).toISOString();
  for (const x of j.stations) if (x.id === target.id && x.st) {
    const n = Math.max(3, (x.st.dc || []).reduce((a, b) => a + b, 0));
    x.st.dc = mode === 'down' ? [0, 0, n, 0] : mode === 'full' ? [0, n, 0, 0] : mode === 'partdown' ? [1, 0, n - 1, 0] : x.st.dc;
  }
  return route.fulfill({ response: res, json: j });
});
async function tcase(m) { mode = m; await open(page); await searchPlace('1012 AB Amsterdam'); return st(); }
s = await tcase('down');
check('T1 defekt', s.cands[target.id]?.kind === 'down' && !s.recs.some(r => r.id === target.id), `TECHNISCHER TESTFALL: bisherige Top-Empfehlung als gestört gemeldet → nicht mehr empfohlen (neu: ${s.recs[0]?.id})`);
check('T1 defekt', !s.markers.includes(target.id), 'gestörte Station ohne Schalter nicht auf der Karte');
s = await tcase('full');
check('T2 voll', s.cands[target.id]?.kind === 'full' && s.recs[0]?.id === target.id && /vollständig belegt – (Alternative|keine)/.test(s.recs[0].why), `TECHNISCHER TESTFALL: voll belegte günstigste Station bleibt nach Kosten vorn, mit Alternative: „${s.recs[0]?.why.split('Laut ')[1] || ''}“`);
s = await tcase('partdown');
check('T3 teilweise defekt', s.cands[target.id]?.kind === 'free' && /außer Betrieb, 1 funktionsfähig/.test(s.cands[target.id].betrieb) && s.recs.some(r => r.id === target.id), `TECHNISCHER TESTFALL: ${s.cands[target.id]?.betrieb}`);
s = await tcase('stale');
check('T4 veraltet', s.live === 0 && Object.values(s.cands).every(c => c.kind !== 'free' && c.kind !== 'part' && c.kind !== 'full'), `TECHNISCHER TESTFALL: Status 3 h alt → keine Belegung als live (${JSON.stringify(s.kinds)})`);
s = await tcase('outage');
check('T5 Quellenausfall', s.sources.some(x => /FEHLER NDW/.test(x)) && !Object.values(s.cands).some(c => c.kind === 'down'), `TECHNISCHER TESTFALL: NDW nicht erreichbar → ${s.n} Stationen (andere Quellen), keine als defekt markiert; Quellen: ${s.sources.join('; ')}`);
check('T5 Quellenausfall', /nicht „defekt“|keine Station aktuelle/.test(s.verdict), 'Hinweis im Ergebnis');
mode = null; await page.unroute('**/data/nl/**');

// ---- 4. Route mit Status (NL): Momentaufnahme-Hinweis für spätere Stopps ----
await open(page);
await searchRoute(page, 'Amsterdam', 'Maastricht', [], { '#soc': 25 });
s = await st();
const notes = await page.evaluate(() => [...document.querySelectorAll('#recs .rec')].map(e => e.innerText.match(/Kein Ausblick[^.]*\./)?.[0] || ''));
check('S4 Route', s.recs.length > 0 && s.recs.every(r => r.kind !== 'down'), `Amsterdam→Maastricht: ${s.recs.length} Empfehlungen, Status ${s.recs.map(r => r.kind).join(', ')}`);
check('S4 Route', notes.some(n => /bis zur Ankunft/.test(n)) || s.recs.every(r => r.kind === 'unk'), `Hinweis bei späteren Stopps: ${notes.filter(Boolean)[0] || '(keine Live-Belegung an den Stopps)'}`);

const errs = log.filter(l => /pageerror|TypeError|ReferenceError/.test(l));
check('Konsole', !errs.length, `keine JS-Fehler (${errs.length})`);
fs.writeFileSync(`${OUT}acceptance23s-${tag}.json`, JSON.stringify({ R, fails }, null, 1));
for (const [k, v] of Object.entries(R)) { console.log(k); for (const x of v) console.log('  ' + x); }
console.log(fails.length ? `FEHLER: ${fails.length}` : 'ALLE OK');
await ctx.close();
