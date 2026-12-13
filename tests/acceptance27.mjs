// Abnahme 2.7 – echte Daten, iPhone-Emulation (Playwright/Chromium mit iPhone-13-Profil). Kein Test auf echtem Gerät.
// Referenzstandorte, Abdeckung, Tesla-Kennzeichnung, Filter, GPS (erlaubt/verweigert), Ladeprotokoll, Datenerhalt.
import { launch, open, OUT, BASE } from './e2e-lib.mjs';
import fs from 'node:fs';

const prof = '/tmp/claude-0/s/469257935097/scratchpad/prof-27';
fs.rmSync(prof, { recursive: true, force: true });
const { ctx, page } = await launch(prof);
const tag = BASE.startsWith('https') ? 'live' : 'lokal';
const R = {}, fails = [], info = {};
const check = (id, ok, msg) => { (R[id] ||= []).push((ok ? 'OK ' : 'FEHLER ') + msg); if (!ok) fails.push(`${id}: ${msg}`); };
const errs = [];
page.on('pageerror', e => errs.push(e.message));
page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|routing\.openstreetmap|blocked by CORS policy|nominatim\.openstreetmap\.org nicht erreichbar/.test(m.text())) errs.push(m.text()); });

await open(page);
await page.evaluate(() => { const S = window.CC.settings(); S.ocmKey = 'proxy-injected'; localStorage.setItem('cc2.settings', JSON.stringify(S)); });
await open(page);
check('S0', /^2\.([7-9]|\d\d)/.test(await page.evaluate(() => window.CC.version)), 'Version ab 2.7');

async function setOpts({ current = 'dc', radius = 3, soc = '', sc = false, term = false } = {}) {
  await page.locator('details.opts').evaluate(d => d.open = true);
  await page.selectOption('#current', current); await page.fill('#radius', String(radius)); await page.fill('#soc', String(soc));
  for (const [id, v] of [['#fSc', sc], ['#fTerm', term]]) if ((await page.isChecked(id)) !== v) await page.click(id);
}
async function search(q, o = {}) {
  await page.waitForTimeout(1500); // Nominatim: höchstens 1 Anfrage/s (Nutzungsrichtlinie)
  await setOpts(o);
  const r0 = await page.evaluate(() => window.CC.runs);
  await page.click('.seg button[data-mode=place]'); await page.fill('#place', q); await page.click('#go');
  await page.waitForFunction(n => (window.CC.runs > n || document.querySelector('#status').classList.contains('err')) && !document.querySelector('#go').disabled, r0, { timeout: 120000 });
  const st = await page.evaluate(() => document.querySelector('#status').classList.contains('err') ? document.querySelector('#status').textContent : '');
  if (st) console.log('Suche', q, 'Fehler:', st);
  if (st && /nicht erreichbar|antwortet nicht/.test(st) && !o._retry) { await page.waitForTimeout(3000); return search(q, { ...o, _retry: true }); }
  await page.waitForTimeout(500);
}
const state = () => page.evaluate(() => { const s = window.CC.state(); return { n: s.cands.length, recs: s.recs.map(r => ({ key: r.key, op: r.c.st.op, id: r.c.st.id, sc: window.CC.isSC(r.c.st), price: r.c.offer?.energy })), verdict: document.querySelector('#verdict').innerText }; });

// ---- S1 Abdeckung: Shell Recharge Sigmundstraße 104 + Allego/ATU Sigmundstraße 174 (DC-Filter) ----
await search('Sigmundstraße 104, 90431 Nürnberg', { current: 'dc', radius: 2 });
const cov = await page.evaluate(() => { const s = window.CC.state();
  const shell = s.cands.filter(c => /shell/i.test(c.st.op) && Math.abs(c.st.lat - 49.4529) < 0.002 && Math.abs(c.st.lon - 11.0142) < 0.003);
  const allego = s.cands.filter(c => /allego/i.test(c.st.op) && /Sigmundstr\. 174/.test(c.st.addr));
  return { shell: shell.map(c => ({ id: c.st.id, src: c.st.src, sup: c.st.supplement, unsure: c.unsure, marker: !!document.querySelector(`.leaflet-marker-icon .pm.unk.nop.sup`) })), allego: allego.map(c => ({ id: c.st.id, kw: c.st.maxKw, price: c.offer?.energy })), cov: (document.querySelector('#verdict').innerText.match(/Abdeckung:[^\n]*/) || [''])[0] }; });
check('S1', cov.shell.length === 1, `Shell Recharge Sigmundstr. 104 als auswählbare Station (${JSON.stringify(cov.shell)}) – nur in OpenStreetMap erfasst, in AFIR und OCM nicht gemeldet`);
check('S1', cov.allego.length === 1 && cov.allego[0].kw >= 50, `Allego/ATU Sigmundstr. 174 mit DC-Filter sichtbar (${JSON.stringify(cov.allego)})`);
check('S1', /ausgeblendet/.test(cov.cov) && /nur ergänzend erfasst/.test(cov.cov) && /ohne aktuellen Preis/.test(cov.cov), `Abdeckung erklärt: ${cov.cov}`);
if (cov.shell[0]) {
  await page.evaluate(id => document.querySelector(`#st-${CSS.escape(id)}`)?.click(), cov.shell[0].id);
  await page.waitForFunction(() => /OpenStreetMap erfasst/.test(document.querySelector('.leaflet-popup-content')?.innerText || ''), null, { timeout: 8000 }).catch(() => {});
  const pop = await page.evaluate(() => document.querySelector('.leaflet-popup-content')?.innerText || '');
  check('S1', /Nur in OpenStreetMap erfasst/.test(pop) && /Filter nicht bestätigt/.test(pop) && /UNBEKANNT/.test(pop), `Popup kennzeichnet Erfassungslücke, unbestätigten Filter und unbekannten Preis (${pop.replace(/\s+/g, ' ').slice(0, 200)})`);
}
// 2.7.3: Preis unbekannt = graues Ladesymbol; jeder Marker (Preis, unbekannt, ergänzt, Tesla) öffnet per Antippen die Details
await page.evaluate(() => window.CC.map().setView([49.4529, 11.0142], 16)); await page.waitForTimeout(1500);
const mk = await page.evaluate(() => { const s = window.CC.state(), out = { bolt: 0, qOnly: 0 };
  for (const [id] of window.CC.markerInfo().map(m => [m.id])) { const c = s.cands.find(x => x.st.id === id); if (!c || c.offer) continue; }
  document.querySelectorAll('#map .leaflet-marker-icon .pm.unk.nop').forEach(e => { if (e.querySelector('.bolt')) out.bolt++; });
  return out; });
check('S1', mk.bolt > 0, `Stationen ohne Preis mit grauem Ladesymbol ⚡ (${mk.bolt} sichtbar), Betriebsstatus separat`);
const shellEl = page.locator('#map .leaflet-marker-icon .pm.unk.nop.sup').first();
await page.evaluate(() => window.CC.map().closePopup()); await shellEl.click(); await page.waitForTimeout(800);
const popShell = await page.evaluate(() => document.querySelector('.leaflet-popup-content')?.innerText || '');
check('S1', /Shell Recharge/.test(popShell) && /Nur in OpenStreetMap erfasst/.test(popShell), `Shell-Marker antippbar, Details öffnen sich („${popShell.split('\n')[0]}“)`);
const box = await shellEl.boundingBox();
check('S1', box && box.width >= 24 && box.height >= 20, `Tippfläche des Markers ohne Preis ${box && Math.round(box.width)}×${box && Math.round(box.height)} px`);
await page.keyboard.press('Escape');
const allClick = await page.evaluate(async () => { const els = [...document.querySelectorAll('#map .leaflet-marker-icon')].filter(e => e.querySelector('.pm')).slice(0, 12); let ok = 0;
  for (const e of els) { window.CC.map().closePopup(); e.dispatchEvent(new MouseEvent('click', { bubbles: true })); await new Promise(r => setTimeout(r, 250)); if (document.querySelector('.leaflet-popup-content')?.innerText.length > 20) ok++; }
  return { n: els.length, ok }; });
check('S1', allClick.n > 0 && allClick.ok === allClick.n, `Alle geprüften Stationsmarker öffnen Details (${allClick.ok}/${allClick.n})`);
await page.screenshot({ path: `${OUT}27-${tag}-sigmundstr.png` });
// 2.7.1: Einzelausfall einer OSM-Kachel im Suchgebiet (Mobilfunk) darf die Ergänzung nicht insgesamt abschalten
await page.route(/data\/poi\/cs\/197_45\.json/, r => r.abort());
await search('Nürnberg', { current: 'dc', radius: 15 });
const part = await page.evaluate(() => { const s = window.CC.state(); return { shell: s.cands.filter(c => /shell/i.test(c.st.op) && Math.abs(c.st.lat - 49.4529) < 0.002 && Math.abs(c.st.lon - 11.0142) < 0.003).length, osm: s.sources.find(x => /OpenStreetMap-Standort/.test(x.name)) }; });
await page.unroute(/data\/poi\/cs\/197_45\.json/);
check('S1', part.shell === 1 && part.osm?.ok && /nicht ladbar – dort Abgleich und Ergänzung ausgesetzt/.test(part.osm.info), `Eine OSM-Kachel gestört (20 km entfernt): Shell bleibt sichtbar; Quelle: ${part.osm?.info}`);

// ---- S2 GETEC: Preis, Kartenterminal nicht belegt (AFIR-Pflicht kein Nachweis) ----
await search('Kurt-Triest-Straße 5, 90441 Nürnberg', { current: 'ac', radius: 1 });
const g = await page.evaluate(() => { const s = window.CC.state(); const c = s.cands.find(c => /GETEC/i.test(c.st.op) && /Kurt-Triest/.test(c.st.addr)); return c && { id: c.st.id, energy: c.offer?.energy, term: window.CC.term(c.st.id) }; });
check('S2', g && Math.abs(g.energy - 0.32) < 0.005, `GETEC ${g?.energy} €/kWh (AFIR)`);
check('S2', g && !g.term.confirmed && /AFIR-Pflicht ist kein Nachweis/.test(g.term.text), `Kartenterminal: ${g?.term.text}`);
if (g) {
  const t = await page.evaluate(id => { const b = document.createElement('div'); b.innerHTML = window.CC.cardOf(id); b.querySelectorAll('details').forEach(d => d.open = true); document.body.append(b); const x = b.innerText; b.remove(); return x; }, g.id);
  check('S2', /Abrechnung bei Tarifwechsel: Wie ein laufender Ladevorgang/.test(t) && /Kartenterminal/.test(t), 'Karte: Abrechnungsregel „nicht veröffentlicht“ und Kartenterminal-Zeile');
}
await search('Kurt-Triest-Straße 5, 90441 Nürnberg', { current: 'ac', radius: 1, term: true });
const tf = await page.evaluate(() => { const s = window.CC.state(); return { n: s.cands.length, ok: s.cands.every(c => window.CC.term(c.st.id).confirmed), base: s.base.length }; });
check('S2', tf.ok && tf.n < tf.base, `Filter „Kartenterminal bestätigt“: ${tf.n} von ${tf.base} Stationen mit positiv belegtem Terminal, unbekannte ausgeblendet`);
info.terminalConfirmed = `${tf.n}/${tf.base} (Nürnberg-Gebiet 1 km, AC)`;

// ---- S3 Tesla Supercharger Fürth: T-Kennzeichnung, Abrechnung bei Anschluss, Gebührenhinweise ----
for (const [soc, warn] of [[5, false], [20, true]]) {
  await search('Fürth', { current: 'dc', radius: 5, soc });
  const t = await page.evaluate(() => { const s = window.CC.state(); const sc = s.cands.filter(c => window.CC.isSC(c.st));
    const ttN = document.querySelectorAll('.leaflet-marker-icon .tt, .leaflet-marker-pane .tt').length;
    const c = sc.find(c => c.offer?.kind === 'tesla');
    let txt = ''; if (c) { const b = document.createElement('div'); b.innerHTML = window.CC.cardOf(c.st.id); b.querySelectorAll('details').forEach(d => d.open = true); document.body.append(b); txt = b.innerText; b.remove(); }
    return { sc: sc.length, ttN, priced: !!c, txt, nonScT: s.cands.filter(c => !window.CC.isSC(c.st) && c.st.isTesla).length }; });
  if (!warn) {
    check('S3', t.sc >= 1 && t.ttN >= 1, `Fürth: ${t.sc} Supercharger, ${t.ttN} Marker mit „T“ (sichtbar/ungeclustert)`);
    check('S3', /Tesla: Es gilt der Tarif zum Anschlusszeitpunkt/.test(t.txt), 'Tesla-Karte: Abrechnungsregel „Tarif zum Anschlusszeitpunkt“');
    check('S3', /Nach Ladeende/.test(t.txt) && !/Geplantes Ladeende ≈ \d+ %: Ab 80/.test(t.txt), 'SoC 5 % + 40 kWh (≈ 75 %): nur Hinweis auf Gebühr nach Ladeende, keine 80-%-Warnung');
  } else check('S3', /Geplantes Ladeende ≈ \d+ %: Ab 80 %/.test(t.txt), 'SoC 20 % + 40 kWh (≈ 90 %): Warnung Überlastungsgebühr ab 80 %');
}

// ---- S4 Schnellfilter nur Supercharger; schwarzer Empfehlungsmarker unverändert; keine T für Destination Charger ----
await search('Nürnberg', { current: 'dc', radius: 15, sc: true });
const f = await state();
const allSc = await page.evaluate(() => window.CC.state().cands.every(c => window.CC.isSC(c.st)));
check('S4', f.n > 0 && allSc && f.recs.every(r => r.sc), `Filter „nur Tesla Supercharger“: ${f.n} Stationen, alle Supercharger; Empfehlungen ${f.recs.map(r => r.key).join(', ')}`);
const rec = await page.evaluate(() => document.querySelectorAll('#map .leaflet-marker-pane .pm.pmrec').length);
check('S4', rec === f.recs.length && rec > 0, `Schwarze Empfehlungsmarker: ${rec} (= Anzahl Empfehlungen)`);
await search('Nürnberg', { current: 'any', radius: 15, sc: false });
const dest = await page.evaluate(() => { const s = window.CC.state(); const d = s.cands.filter(c => c.st.isTesla && !c.st.groups.some(g => g.cur === 'dc')); return { n: d.length, t: d.filter(c => window.CC.isSC(c.st)).length }; });
check('S4', dest.t === 0, `Tesla-Stationen nur mit AC (Destination Charger): ${dest.n}, davon mit T: ${dest.t}`);

// ---- S5 GPS: erlaubt (Nürnberg Plärrer) und verweigert ----
await ctx.grantPermissions(['geolocation'], { origin: new URL(BASE).origin });
await ctx.setGeolocation({ latitude: 49.44854, longitude: 11.06275, accuracy: 25 });
await setOpts({ current: 'dc', radius: 3 });
const r0 = await page.evaluate(() => window.CC.runs);
await page.waitForFunction(n => !document.querySelector('#go').disabled, null, { timeout: 120000 }); await page.waitForTimeout(1500);
await page.click('.seg button[data-mode=place]'); await page.click('#gpsBtn');
await page.waitForFunction(() => /Aktueller Standort/.test(window.CC.state()?.where?.short || '') && !document.querySelector('#go').disabled, null, { timeout: 120000 });
const gp = await page.evaluate(() => { const s = window.CC.state(); return { where: s.where.short, gps: window.CC.gps(), n: s.cands.length, dot: document.querySelectorAll('.leaflet-overlay-pane path').length, place: document.querySelector('#place').value, last: localStorage.getItem('cc2.last') }; });
check('S5', /Aktueller Standort \(±25 m\)/.test(gp.where) && gp.n > 0, `GPS-Suche: ${gp.where}, ${gp.n} Stationen`);
check('S5', !/49\.44|11\.06/.test(gp.last || ''), 'Position nicht gespeichert (letzte Suche enthält keine Koordinaten)');
check('S5', gp.gps.lat === 49.4485 && gp.gps.lon === 11.0628, `Koordinaten auf ≈ 10 m gerundet (${gp.gps.lat}, ${gp.gps.lon})`);
// 2.7.1: Zentrieren per Kartenschaltfläche / Antippen des Standortpunkts; Zoom bleibt; Ausschnitt wird nachgeladen; kein Zurückspringen
const mapBox = await page.locator('#map').boundingBox();
const drag = async (dx, dy) => { await page.locator('#map').scrollIntoViewIfNeeded(); const mapBox = await page.locator('#map').boundingBox(); const x = mapBox.x + mapBox.width * 0.3, y = mapBox.y + mapBox.height * 0.7; /* nicht auf dem Standortpunkt in der Mitte beginnen */ await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx, y + dy, { steps: 8 }); await page.mouse.up(); };
await page.locator('#map').scrollIntoViewIfNeeded();
await drag(-160, -220); await page.waitForTimeout(1500);
const z0 = await page.evaluate(() => window.CC.map().getZoom());
const far = await page.evaluate(() => { const c = window.CC.map().getCenter(), g = window.CC.gps(); return Math.round(window.CC.map().distance(c, [g.lat, g.lon])); });
const vp0 = await page.evaluate(() => window.CC.runs);
await page.click('.gpsctl');
await page.waitForFunction(n => window.CC.runs > n && window.CC.state()?.viewport, vp0, { timeout: 60000 }).catch(() => {});
const ctr = await page.evaluate(() => { const m = window.CC.map(), c = m.getCenter(), g = window.CC.gps(); return { d: Math.round(m.distance(c, [g.lat, g.lon])), z: m.getZoom(), vp: !!window.CC.state()?.viewport, cur: window.CC.settings().car.current }; });
check('S5', far > 300 && ctr.d < 30 && ctr.z === z0 && ctr.vp && ctr.cur === 'dc', `Standort-Schaltfläche: Karte von ${far} m Abstand auf Standort zentriert (Rest ${ctr.d} m), Zoom ${z0} → ${ctr.z} unverändert, Ausschnitt nachgeladen, Filter DC erhalten`);
await drag(200, 120);
const justAfter = await page.evaluate(() => { const m = window.CC.map(), g = window.CC.gps(); return Math.round(m.distance(m.getCenter(), [g.lat, g.lon])); });
await page.waitForTimeout(2500);
const after = await page.evaluate(() => { const m = window.CC.map(), g = window.CC.gps(); return Math.round(m.distance(m.getCenter(), [g.lat, g.lon])); });
check('S5', after > 300, `Nach manuellem Verschieben keine automatische Zentrierung (Abstand ${after} m)`);
await page.evaluate(() => window.CC.map().setView([window.CC.gps().lat + 0.004, window.CC.gps().lon], window.CC.map().getZoom()));
await page.waitForTimeout(800);
const dot = await page.evaluate(() => { const p = window.CC.map().latLngToContainerPoint([window.CC.gps().lat, window.CC.gps().lon]); const r = document.querySelector('#map').getBoundingClientRect(); return { x: r.left + p.x, y: r.top + p.y }; });
await page.mouse.click(dot.x, dot.y); await page.waitForTimeout(1500);
const dotC = await page.evaluate(() => { const m = window.CC.map(), g = window.CC.gps(); return Math.round(m.distance(m.getCenter(), [g.lat, g.lon])); });
check('S5', dotC < 30, `Antippen des blauen Standortpunkts zentriert die Karte (Rest ${dotC} m)`);
await ctx.clearPermissions();
await page.reload({ waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => window.CC);
await page.click('.seg button[data-mode=place]'); await page.click('#gpsBtn');
await page.waitForFunction(() => /verweigert|nicht verfügbar|nicht rechtzeitig/.test(document.querySelector('#status').textContent), null, { timeout: 30000 }).catch(() => {});
const den = await page.evaluate(() => document.querySelector('#status').textContent);
check('S5', /verweigert|nicht verfügbar/.test(den) && /manuelle Suche|Ort eingeben/.test(den), `Verweigerte Freigabe: „${den.slice(0, 90)}…“`);
await search('Fürth', { current: 'dc', radius: 5 });
check('S5', (await state()).n > 0, 'Manuelle Suche nach verweigerter Freigabe unverändert');

// ---- S6 Ladeprotokoll: Prognose speichern, Ist erfassen, Auswertung, Export, Löschen ----
const recId = await page.evaluate(() => document.querySelector('#recs .rec')?.dataset.id);
await page.click(`#rec-${recId.replace(/[^a-zA-Z0-9_-]/g, c => '\\' + c)} [data-snap]`).catch(async () => page.evaluate(id => document.querySelector(`#rec-${CSS.escape(id)} [data-snap]`).click(), recId));
const j1 = await page.evaluate(() => JSON.parse(localStorage.getItem('cc2.journal') || '[]'));
check('S6', j1.length === 1 && j1[0].forecast.total > 0 && j1[0].forecast.kWh > 0, `Prognose gespeichert: ${j1[0]?.station.name}, ${j1[0]?.forecast.kWh} kWh, ≈ ${j1[0]?.forecast.total} €`);
await page.locator('#journal').evaluate(d => d.open = true);
const f0 = j1[0].forecast;
await page.fill('form.jact [name=kWh]', String(Math.round(f0.kWh * 0.8 * 10) / 10));
await page.fill('form.jact [name=amount]', String(Math.round(f0.energy * f0.kWh * 0.8 * 100) / 100 + 0.5));
await page.click('form.jact button');
const jt = await page.evaluate(() => document.querySelector('#journal').innerText);
check('S6', /normalisiert auf/.test(jt) && /Abweichung/.test(jt) && /effektiv/.test(jt) && /nur 1 Ladevorgang/.test(jt), 'Soll-Ist: normalisierte Prognose, Abweichung €/%, Effektivpreis, Anzahl/keine Scheinsicherheit');
await page.fill('#jObsPlace', 'Teststation'); await page.fill('#jObsNote', 'Säule 3 außer Betrieb (Test)'); await page.click('#jObs button');
const nObs = await page.evaluate(() => JSON.parse(localStorage.getItem('cc2.journal')).filter(e => e.type === 'note').length);
check('S6', nObs === 1, 'Störungsbeobachtung ohne Ladevorgang gespeichert');
const exp = await page.evaluate(async () => { document.querySelector('#btnSettings, [data-open=settings], #settingsBtn')?.click(); return null; });
const ex = await page.evaluate(() => import('./js/store.js').then(m => m.exportAll({ withJournal: true })));
check('S6', /PERSÖNLICHE VERLAUFSDATEN/.test(ex) && !/proxy-injected/.test(ex), 'Export: Ladeprotokoll gekennzeichnet, ohne API-Schlüssel');

// ---- S7 Datenerhalt nach Neustart, OCM-Schlüssel ----
await page.reload({ waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => window.CC);
const keep = await page.evaluate(() => ({ key: window.CC.settings().ocmKey, j: JSON.parse(localStorage.getItem('cc2.journal') || '[]').length, sc: window.CC.settings().filt }));
check('S7', keep.key === 'proxy-injected' && keep.j === 2, `Nach Neustart: OCM-Schlüssel erhalten, Ladeprotokoll ${keep.j} Einträge`);
await page.evaluate(() => { const b = document.querySelector('#jList [data-jdel]'); b.click(); });
check('S7', (await page.evaluate(() => JSON.parse(localStorage.getItem('cc2.journal')).length)) === 1, 'Einzelnen Eintrag gelöscht');

// ---- S8 Referenzorte DE/AT/IT/NL ----
for (const [q, cur] of [['Darmstadt', 'dc'], ['Heidelberg', 'dc'], ['Cottbus', 'dc'], ['Innsbruck', 'dc'], ['Bozen', 'dc'], ['Amsterdam', 'dc']]) {
  await search(q, { current: cur, radius: 10 });
  const s = await state();
  const cvx = (s.verdict.match(/Abdeckung:[^\n]*/) || [''])[0];
  check('S8', s.n > 0, `${q}: ${s.n} Stationen, ${s.recs.length} Empfehlungen${s.recs[0] ? ` (1.: ${s.recs[0].op} ${s.recs[0].price} €/kWh)` : ''} · ${cvx.slice(0, 140)}`);
}

check('S9', errs.length === 0, `keine JS-Fehler (${errs.slice(0, 3).join(' | ')})`);
const out = { tag, base: BASE, at: new Date().toISOString(), R, fails, info };
fs.writeFileSync(`${OUT}acceptance27-${tag}.json`, JSON.stringify(out, null, 1));
for (const [k, v] of Object.entries(R)) { console.log(k); for (const l of v) console.log('  ' + l); }
console.log(fails.length ? `FEHLER: ${fails.length}` : 'ALLE OK');
await ctx.close(); process.exit(fails.length ? 1 : 0);
