// Abnahme 2.3: dynamische Kartensuche – Kartenbewegungen Nürnberg→Bamberg, Frankfurt→Würzburg, Innsbruck→Bozen.
// Misst Ladezeit und Datenmenge je Bewegung, prüft Marker/Preise/Liste/Startpunkt, Cache, überholte Anfragen, Grenzen.
import { launch, open, searchRoute, OUT, BASE } from './e2e-lib.mjs';
import fs from 'node:fs';

const prof = '/tmp/claude-0/s/469257935097/scratchpad/prof-23';
fs.rmSync(prof, { recursive: true, force: true });
const { ctx, page, log } = await launch(prof);
const tag = BASE.startsWith('https') ? 'live' : 'lokal';
const R = {}; const fails = []; const M = [];
const check = (id, ok, msg) => { (R[id] ||= []).push((ok ? 'OK ' : 'FEHLER ') + msg); if (!ok) fails.push(`${id}: ${msg}`); };

// Netzverkehr je Host (Kartenkacheln getrennt)
let net = [];
page.on('requestfinished', async r => { try { const s = await r.sizes(); net.push({ host: new URL(r.url()).host, path: new URL(r.url()).pathname, b: s.responseBodySize + s.responseHeadersSize }); } catch { } });
const netSum = l => { const o = {}; for (const x of l) { const k = /tile\.openstreetmap/.test(x.host) ? 'Kartenkacheln' : x.host; o[k] = o[k] || { n: 0, kb: 0 }; o[k].n++; o[k].kb += x.b / 1024; } for (const k in o) o[k].kb = Math.round(o[k].kb); return o; };

await open(page);
await page.evaluate(() => { const S = window.CC.settings(); S.ocmKey = 'proxy-injected'; localStorage.setItem('cc2.settings', JSON.stringify(S)); });
await open(page);

// Ortssuche: wartet auf das neue Ergebnis (nicht auf den alten Statustext)
async function searchPlace(page, q) {
  const r0 = await page.evaluate(() => window.CC.runs);
  await page.click('.seg button[data-mode=place]'); await page.fill('#place', q); await page.click('#go');
  await page.waitForFunction(n => window.CC.runs > n && !window.CC.state().viewport && !document.querySelector('#go').disabled, r0, { timeout: 120000 });
  await page.waitForTimeout(800);
}
const state = () => page.evaluate(() => {
  const r = window.CC.state(), m = window.CC.map(), b = m.getBounds();
  const inB = c => b.contains([c.st.lat, c.st.lon]);
  return {
    runs: window.CC.runs, vp: !!r.viewport, origin: r.origin?.short, oLat: r.origin?.lat, oLon: r.origin?.lon,
    center: [+m.getCenter().lat.toFixed(4), +m.getCenter().lng.toFixed(4)], zoom: m.getZoom(),
    n: r.cands.length, priced: r.cands.filter(c => c.offer).length, outside: r.cands.filter(c => !inB(c)).length,
    recs: r.recs.map(x => x.c.st.id), recsIn: r.recs.every(x => r.cands.includes(x.c)),
    list: document.querySelectorAll('#all li').length, listTitle: document.querySelector('#allSum').textContent,
    status: document.querySelector('#status').textContent,
    markers: window.CC.markerInfo(),
    offers: r.cands.map(c => ({ id: c.st.id, price: c.offer ? (c.offer.energyHi ?? c.offer.energy) : null, kind: c.offer?.kind, status: c.offer?.status, tesla: !!c.st.isTesla, kinds: c.offers.map(o => o.kind), cur: c.cur, groups: c.groups.map(g => g.cur), dist: c.dist, roadKm: c.roadKm, unsure: !!c.unsure, sup: !!c.st.supplement })),
    zeroPrice: r.cands.some(c => c.offer && !(c.offer.energy > 0)),
  };
});

// eine Kartenbewegung wie der Nutzer (Verschieben/Zoomen, ohne Animation) und warten, bis der Ausschnitt neu berechnet ist
async function move(lat, lon, z) {
  const r0 = await page.evaluate(() => window.CC.runs);
  net = []; const t0 = Date.now();
  // Geste auf der Karte markieren (Tastendruck ohne Wirkung) und exakt positionieren; echte Ziehgeste separat geprüft
  await page.evaluate(([a, b, c]) => { document.querySelector('#map').dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift', bubbles: true })); window.CC.map().setView([a, b], c, { animate: false }); }, [lat, lon, z]);
  await page.waitForFunction(n => window.CC.runs > n || /zu groß|nicht geladen/.test(document.querySelector('#status').textContent), r0, { timeout: 90000 });
  const ms = Date.now() - t0;
  await page.waitForTimeout(400);
  return { ms, net: netSum(net) };
}

async function leg(id, from, steps, extra) {
  await searchPlace(page, from);
  const s0 = await state();
  check(id, !s0.vp && s0.n > 0, `Startsuche ${from}: ${s0.n} Stationen, ${s0.priced} mit Preis`);
  for (const [name, lat, lon, z] of steps) {
    const m = await move(lat, lon, z);
    const s = await state();
    const sid = `${id} · ${name}`;
    M.push({ strecke: id, schritt: name, ms: m.ms, stationen: s.n, mitPreis: s.priced, netz: m.net });
    check(sid, s.vp && s.origin === s0.origin, `Ausschnitt nachgeladen in ${(m.ms / 1000).toFixed(1)} s: ${s.n} Stationen, ${s.priced} mit Preis; Startpunkt bleibt ${s.origin}`);
    check(sid, Math.abs(s.center[0] - lat) < 0.002 && Math.abs(s.center[1] - lon) < 0.002 && s.zoom === z, `Karte nicht zurückgesetzt (Mitte ${s.center.join(', ')}, Zoom ${s.zoom})`);
    check(sid, s.outside === 0, 'alle Ergebnisse liegen im sichtbaren Ausschnitt');
    check(sid, s.list === Math.min(s.n, 300) && s.recsIn, `Liste synchron (${s.list} Einträge, „${s.listTitle}“), Empfehlungen aus dem Ausschnitt`);
    const mk = new Map(s.markers.map(x => [x.id, x.price]));
    const bad = s.offers.filter(o => !mk.has(o.id) || (mk.get(o.id) ?? null) !== (o.price ?? null));
    check(sid, s.markers.length === s.n && bad.length === 0, `je Station ein Marker, Markerpreis = Rangpreis (${s.markers.length} Marker, ${bad.length} Abweichungen)`);
    check(sid, !s.zeroPrice && s.offers.filter(o => o.price == null).every(o => !mk.get(o.id)), `unbekannte Preise ehrlich: ${s.offers.filter(o => o.price == null).length} ohne Preis, nie 0`);
    const tes = s.offers.filter(o => o.tesla);
    check(sid, tes.every(o => o.kind == null || o.kind === 'tesla'), `Tesla: Rangpreis nur Fahrertarif (${tes.filter(o => o.kind === 'tesla').length}/${tes.length} mit Fahrertarif)`);
    // 2.7: ergänzte Stationen mit unbekannter Stromart/Leistung bleiben sichtbar und sind als „Filter unbestätigt“ gekennzeichnet
    check(sid, s.offers.every(o => S_current === 'dc' ? o.cur === 'dc' || (o.unsure && o.sup) : true), `Filter DC eingehalten (${s.offers.filter(o => o.unsure).length} ergänzte mit unbekannter Leistung gekennzeichnet)`);
    await page.locator('#map').screenshot({ path: `${OUT}23-${tag}-${id}-${name.replace(/\W+/g, '_')}.png` });
  }
  if (extra) await extra(id);
}
let S_current = 'dc';

// Entfernungsprüfung braucht die Stationskoordinaten → im Browser rechnen
async function distCheck(id) {
  const r = await page.evaluate(() => { const s = window.CC.state(); const R = 6371, rad = x => x * Math.PI / 180; const h = (a, b) => 2 * R * Math.asin(Math.sqrt(Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2));
    const c = window.CC.map().getCenter(); const ctr = { lat: c.lat, lon: c.lng };
    return { maxErr: Math.max(...s.cands.map(x => Math.abs(x.dist - h(s.origin, x.st)))), nearerToCenter: s.cands.filter(x => h(ctr, x.st) < x.dist - 1).length, n: s.cands.length, detourMin: Math.min(...s.cands.map(x => x.detourKm)) }; });
  check(id, r.maxErr < 0.05 && r.nearerToCenter > 0, `Entfernungen ab Startpunkt (Abweichung ${r.maxErr.toFixed(3)} km; ${r.nearerToCenter}/${r.n} Stationen liegen näher an der Kartenmitte, werden aber ab Start gerechnet; kleinster Mehrweg ${Math.round(r.detourMin)} km)`);
}

// 0) echte Ziehgeste und eigene Kartenbewegungen der App
{
  const id = 'gesten';
  await searchPlace(page, 'Nürnberg');
  const r0 = await page.evaluate(() => window.CC.runs);
  await page.waitForTimeout(300);
  await page.locator('.rec').first().click(); await page.waitForTimeout(2500); // Auswahl aus der Liste bewegt die Karte (App) → kein Nachladen
  const r1 = await page.evaluate(() => window.CC.runs);
  check(id, r1 === r0, `Auswahl aus der Liste zentriert die Karte, löst aber kein Nachladen aus (Läufe ${r0} → ${r1})`);
  await page.locator('#map').scrollIntoViewIfNeeded();
  const bx = await page.locator('#map').boundingBox();
  const c0 = await page.evaluate(() => window.CC.map().getCenter());
  const t0 = Date.now();
  await page.mouse.move(bx.x + bx.width / 2, bx.y + bx.height * 0.75); await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(bx.x + bx.width / 2 - i * 8, bx.y + bx.height * 0.75 - i * 18);
  await page.mouse.up();
  await page.waitForFunction(n => window.CC.runs > n, r1, { timeout: 90000 });
  const s = await state(); const c1 = await page.evaluate(() => window.CC.map().getCenter());
  check(id, s.vp && Math.abs(c1.lat - c0.lat) > 0.005 && s.outside === 0, `echte Ziehgeste: Karte verschoben (${c0.lat.toFixed(3)} → ${c1.lat.toFixed(3)}), Ausschnitt nach ${((Date.now() - t0) / 1000).toFixed(1)} s nachgeladen (${s.n} Stationen)`);
  await page.locator('#map .pm, #map .pmdot').first().click({ force: true }).catch(() => {}); await page.waitForTimeout(2500);
  check(id, (await page.evaluate(() => window.CC.runs)) === s.runs, 'Tipp auf Marker (Popup) löst kein Nachladen aus');
}

// 1) Nürnberg → Bamberg
await leg('Nbg-Bamberg', 'Nürnberg', [['Erlangen', 49.60, 11.00, 12], ['Forchheim', 49.72, 11.06, 12], ['Bamberg', 49.89, 10.89, 12]], async id => {
  await distCheck(id + ' · Bamberg');
  // zurück in schon geladene Region: keine neuen Kacheln, OCM aus Zwischenspeicher
  const m = await move(49.72, 11.06, 12);
  const k = Object.keys(m.net);
  check(id + ' · Cache', !k.some(h => /uekala|openchargemap/.test(h)), `Rückkehr nach Forchheim ohne neue Stations-/OCM-Abrufe in ${(m.ms / 1000).toFixed(1)} s (Netz: ${JSON.stringify(m.net)})`);
  M.push({ strecke: id, schritt: 'zurück Forchheim (Cache)', ms: m.ms, netz: m.net });
  // schnelle Folge von Bewegungen: keine parallelen Abrufe, Ergebnis gehört zum letzten Ausschnitt
  const r0 = await page.evaluate(() => window.CC.runs);
  await page.evaluate(async () => { const m = window.CC.map(); document.querySelector('#map').dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift', bubbles: true })); m.setView([49.80, 10.95], 12, { animate: false }); await new Promise(r => setTimeout(r, 120)); m.setView([49.85, 10.92], 12, { animate: false }); await new Promise(r => setTimeout(r, 120)); m.setView([49.89, 10.89], 13, { animate: false }); });
  await page.waitForFunction(n => window.CC.runs > n, r0, { timeout: 90000 }); await page.waitForTimeout(2500);
  const s = await state(); const runs = s.runs - r0;
  check(id + ' · schnelle Folge', runs === 1 && s.outside === 0 && s.zoom === 13, `3 Bewegungen in 0,3 s → ${runs} Berechnung, passend zum letzten Ausschnitt (Zoom ${s.zoom})`);
  // Filterwechsel im Ausschnitt: AC
  S_current = 'ac';
  const r1 = await page.evaluate(() => window.CC.runs);
  await page.locator('details.opts').evaluate(d => d.open = true);
  await page.selectOption('#current', 'ac');
  await page.waitForFunction(n => window.CC.runs > n, r1, { timeout: 90000 }); await page.waitForTimeout(500);
  const a = await state();
  check(id + ' · Filter AC', a.vp && a.center[0] === s.center[0] && a.offers.every(o => o.cur === 'ac') && /AC \(Fahrzeug max/.test(await page.textContent('#verdict')), `AC-Filter im Ausschnitt: ${a.n} AC-Stationen, Karte bleibt (${a.center.join(', ')})`);
  await page.selectOption('#current', 'dc'); S_current = 'dc';
  await page.waitForFunction(n => window.CC.runs > n + 1, r1, { timeout: 90000 }); await page.waitForTimeout(500);
  // großer Ausschnitt (Zoom 9): wird geladen und gruppiert
  const g9 = await move(49.6, 10.95, 9); await page.waitForTimeout(1200);
  const grp = await page.evaluate(() => ({ pmc: document.querySelectorAll('#map .pmc').length, dom: document.querySelectorAll('#map .pm, #map .pmdot, #map .pmc').length, n: window.CC.state().cands.length, km: window.CC.state().viewport?.km }));
  await page.locator('#map').screenshot({ path: `${OUT}23-${tag}-zoom9.png` });
  check(id + ' · großer Ausschnitt', grp.n > 100 && grp.pmc > 0 && grp.dom < grp.n / 2, `Zoom 9 (≈ ${grp.km} km Diagonale) in ${(g9.ms / 1000).toFixed(1)} s: ${grp.n} Stationen als ${grp.dom} Kartensymbole (${grp.pmc} Sammelmarker)`);
  M.push({ strecke: id, schritt: 'Zoom 9 Nürnberg–Bamberg gesamt', ms: g9.ms, stationen: grp.n, netz: g9.net });
  // zu großer Ausschnitt (Zoom 7): kein Nachladen
  const big = await move(49.6, 10.9, 7);
  const st = await page.textContent('#status');
  check(id + ' · Grenze', /zu groß/.test(st) && !Object.keys(big.net).some(h => /uekala|openchargemap|osrm/.test(h)), `Zoom 7: „${st.slice(0, 60)}…“ – keine Datenabrufe, vorhandene Marker bleiben gruppiert`);
  // abschaltbar
  await page.uncheck('#autoMap');
  const r2 = await page.evaluate(() => window.CC.runs);
  await page.evaluate(() => { document.querySelector('#map').dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift', bubbles: true })); window.CC.map().setView([49.45, 11.08], 12, { animate: false }); }); await page.waitForTimeout(2500);
  check(id + ' · aus', (await page.evaluate(() => window.CC.runs)) === r2 && (await page.evaluate(() => JSON.parse(localStorage.getItem('cc2.settings')).autoMap)) === false, 'Automatik aus: Verschieben lädt nichts nach, Einstellung gespeichert');
  await page.check('#autoMap'); await page.waitForTimeout(3000);
});

// 2) Frankfurt → Würzburg
await leg('Ffm-Wuerzburg', 'Frankfurt am Main', [['Hanau', 50.13, 8.92, 12], ['Aschaffenburg', 49.97, 9.15, 12], ['Spessart A3', 49.85, 9.60, 11], ['Würzburg', 49.79, 9.93, 12]], distCheck);

// 3) Innsbruck → Bozen (OCM + Tesla-Fahrertarife)
await leg('Innsbruck-Bozen', 'Innsbruck', [['Brenner', 47.00, 11.50, 11], ['Sterzing', 46.90, 11.43, 12], ['Brixen', 46.72, 11.65, 12], ['Bozen', 46.50, 11.35, 12]], async id => {
  await distCheck(id + ' · Bozen');
  const t = await page.evaluate(() => window.CC.state().cands.filter(c => c.st.isTesla).map(c => ({ n: c.st.name || c.st.op, e: c.offer?.energy, k: c.offer?.kind, s: c.offer?.status })));
  check(id + ' · Tesla', t.length > 0 && t.some(x => x.k === 'tesla'), `Supercharger im Ausschnitt Bozen mit Fahrertarif: ${JSON.stringify(t)}`);
});

// 4) Streckenplanung unverändert: Kartenbewegung nach Routensuche lädt nichts nach
{
  const id = 'strecke-unverändert';
  await searchRoute(page, 'Nürnberg', 'München', [], { '#soc': 40 });
  const s0 = await page.evaluate(() => ({ runs: window.CC.runs, mode: window.CC.state().mode, n: window.CC.state().cands.length }));
  await page.evaluate(() => { document.querySelector('#map').dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift', bubbles: true })); window.CC.map().setView([48.9, 11.4], 12, { animate: false }); }); await page.waitForTimeout(2500);
  const s1 = await page.evaluate(() => ({ runs: window.CC.runs, mode: window.CC.state().mode, n: window.CC.state().cands.length, vp: !!window.CC.state().viewport }));
  check(id, s1.runs === s0.runs && s1.mode === 'route' && !s1.vp && s1.n === s0.n, `Strecke Nürnberg–München (${s0.n} Stationen): Verschieben ändert nichts`);
}
// 5) neue Ortssuche ersetzt den Ausschnitt-Modus
{
  const id = 'neue-suche';
  await searchPlace(page, 'Bamberg');
  const s = await state();
  check(id, !s.vp && s.origin.startsWith('Bamberg'), `neue Ortssuche: Startpunkt ${s.origin}, wieder Umkreissuche`);
}

check('konsole', !log.some(l => /pageerror/.test(l)), `keine Skriptfehler ${log.filter(l => /pageerror/.test(l)).join(' | ')}`);
await ctx.close();
fs.writeFileSync(OUT + `acceptance23-${tag}.json`, JSON.stringify({ when: new Date().toISOString(), base: BASE, R, M, fails }, null, 1));
for (const [k, v] of Object.entries(R)) { console.log(k); v.forEach(x => console.log('  ' + x)); }
console.log('MESSUNG'); M.forEach(m => console.log(' ', JSON.stringify(m)));
console.log('FEHLER:', fails.length, fails);
process.exit(fails.length ? 1 : 0);
