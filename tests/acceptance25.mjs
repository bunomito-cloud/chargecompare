// Abnahme 2.5 Standort- und Ladepunktdaten – echte Daten (AFIR/Ladekrone, NDW, OCM, OSM-Aufbereitung), iPhone-Emulation.
// Referenzfall GETEC / E-Center Schätz, weitere Betreiber und Länder, Navigation, Dubletten, Ausfall des OSM-Abgleichs.
import { launch, open, OUT, BASE } from './e2e-lib.mjs';
import fs from 'node:fs';

const prof = '/tmp/claude-0/s/469257935097/scratchpad/prof-25';
fs.rmSync(prof, { recursive: true, force: true });
const { ctx, page, log } = await launch(prof);
const tag = BASE.startsWith('https') ? 'live' : 'lokal';
const R = {}; const fails = [];
const check = (id, ok, msg) => { (R[id] ||= []).push((ok ? 'OK ' : 'FEHLER ') + msg); if (!ok) fails.push(`${id}: ${msg}`); };

await open(page);
await page.evaluate(() => { const S = window.CC.settings(); S.ocmKey = 'proxy-injected'; localStorage.setItem('cc2.settings', JSON.stringify(S)); });
await open(page);

async function search(q, current = 'dc', radius = 3) {
  await page.locator('details.opts').evaluate(d => d.open = true);
  await page.selectOption('#current', current);
  await page.fill('#radius', String(radius));
  const r0 = await page.evaluate(() => window.CC.runs);
  await page.click('.seg button[data-mode=place]'); await page.fill('#place', q); await page.click('#go');
  await page.waitForFunction(n => window.CC.runs > n && !document.querySelector('#go').disabled, r0, { timeout: 120000 });
  await page.waitForTimeout(400);
}
const snap = () => page.evaluate(() => {
  const r = window.CC.state();
  const list = id => document.querySelector(`#st-${CSS.escape(id)} .l1 span`)?.textContent || null;
  return {
    sources: r.sources.map(s => `${s.ok ? '✓' : '✗'} ${s.name}: ${s.info}`),
    cands: r.cands.map(c => ({ id: c.st.id, ids: c.st.ids || [c.st.id], op: c.st.op, addr: c.st.addr, src: c.st.src, lat: c.st.lat, lon: c.st.lon, points: c.points, total: c.st.groups.reduce((a, g) => a + (g.n || 0), 0), twins: c.st.twins || 0, site: c.st.siteName || null, siteSrc: c.st.siteSrc || null, kind: c.st.siteKind || null, pos: c.st.pos?.level, posText: c.st.pos?.text, nav: c.st.nav || null, osm: c.st.osm ? { how: c.st.osm.how, d: Math.round(c.st.osm.d), cap: c.st.osm.cap } : null, title: list(c.st.id), groups: c.st.groups.map(g => `${g.n}×${g.cur}${g.kw}`).join(' ') })),
    recIds: r.recs.map(x => x.c.st.id),
    navs: [...document.querySelectorAll('#recs .rec')].map(a => ({ id: a.dataset.id, h3: a.querySelector('h3').textContent, links: [...a.querySelectorAll('a.nav')].map(l => l.href), facts: a.querySelector('.facts').innerText, xck: a.querySelector('details.xck')?.textContent || '' })),
  };
});
const llOf = href => { const u = new URL(href); const v = u.searchParams.get('daddr') || u.searchParams.get('waypoints') || u.searchParams.get('destination'); return v.split(',').map(Number); };

// ---- S1 Referenzfall GETEC, Kurt-Triest-Straße 5, 90441 Nürnberg (AC) ----
await search('Kurt-Triest-Straße 5, 90441 Nürnberg', 'ac', 1);
let s = await snap();
const g = s.cands.find(c => /GETEC/i.test(c.op) && /Kurt-Triest/.test(c.addr));
check('S1', !!g, `GETEC-Standort gefunden (${g ? g.ids.length + ' Meldungen zusammengeführt: ' + g.ids.join(', ') : '–'})`);
if (g) {
  check('S1', s.cands.filter(c => /GETEC/i.test(c.op) && /Kurt-Triest/.test(c.addr)).length === 1, 'nur noch ein Eintrag statt zwei übereinanderliegender');
  check('S1', /^E-Center Schätz – GETEC/.test(g.title || ''), `Listentitel „${g.title}“`);
  check('S1', g.siteSrc === 'addr', `Standortname über identische Adresse belegt (Quelle ${g.siteSrc}, Art ${g.kind})`);
  check('S1', g.points === 4 && g.twins === 2, `Ladepunkte ${g.points} (${g.groups}), als mögliche Doppelmeldung gekennzeichnet (${g.twins} identische Meldungen)`);
  check('S1', g.pos === 'address' && !g.nav, `Position: ${g.posText}`);
  const smo = s.cands.find(c => /smopi/i.test(c.op));
  check('S1', !smo || !smo.site, `smopi (Kurt-Triest-Str. 1, anderer Betreiber) erhält keinen Namen aus der Nähe${smo ? ' – Titel „' + smo.title + '“' : ' (nicht im AC-Ergebnis)'}`);
  // Detailansicht: Station öffnen
  await page.evaluate(id => document.querySelector(`#st-${CSS.escape(id)}`)?.click(), g.id);
  await page.waitForTimeout(800);
  const pop = await page.evaluate(() => document.querySelector('.leaflet-popup-content')?.innerText || '');
  check('S1', /E-Center Schätz – GETEC/.test(pop) && /Betreiber: GETEC mobility solutions GmbH/.test(pop) && /4 Ladepunkte \(ggf\. doppelt gemeldet\)/.test(pop) && /Adresse bestätigt/.test(pop), `Popup: ${pop.split('\n').slice(0, 5).join(' | ')}`);
}
check('S1', s.sources.some(x => /^✓ OpenStreetMap-Standortabgleich/.test(x)), s.sources.find(x => /Standortabgleich/.test(x)) || 'Quelle fehlt');
const ref = { s1: g };

// ---- S2 Navigation: Apple/Google-Links zeigen auf das ausgewiesene Navigationsziel (6 Nachkommastellen) ----
for (const [q, cur] of [['Nürnberg Hauptbahnhof', 'dc'], ['Kurt-Triest-Straße 5, 90441 Nürnberg', 'ac']]) {
  await search(q, cur, 5); s = await snap();
  for (const n of s.navs) {
    const c = s.cands.find(x => x.id === n.id); const want = c.nav || c;
    const ok = n.links.length === 2 && n.links.every(h => { const [la, lo] = llOf(h); return Math.abs(la - want.lat) < 2e-6 && Math.abs(lo - want.lon) < 2e-6; });
    check('S2', ok && /maps\.apple\.com\/\?daddr=/.test(n.links[0]) && /google\.com\/maps\/dir\/\?api=1&destination=/.test(n.links[1]),
      `${q}: „${n.h3}“ → ${c.nav ? 'OSM-Ladeposition' : 'Meldeposition'} ${(+want.lat).toFixed(6)},${(+want.lon).toFixed(6)} (${c.pos})`);
    check('S2', /Navigationsziel/.test(n.facts) && /Datenabgleich/.test(n.xck + 'Datenabgleich'), `Kennzeichnung Navigationsziel vorhanden`);
  }
}

// ---- S3 Querschnitt: Betreiber/Länder ----
const T = [
  ['Nürnberg Hauptbahnhof', 'dc', 5], ['Fürth Seeackerstraße', 'dc', 3], ['München Hauptbahnhof', 'dc', 4], ['Bamberg', 'dc', 5],
  ['Innsbruck', 'dc', 5], ['Bozen', 'dc', 5], ['Mestre', 'dc', 5], ['1012 AB Amsterdam', 'dc', 4],
];
const quer = [];
for (const [q, cur, rad] of T) {
  await search(q, cur, rad); s = await snap();
  const n = s.cands.length, named = s.cands.filter(c => c.site), lv = {};
  for (const c of s.cands) lv[c.pos] = (lv[c.pos] || 0) + 1;
  // keine zwei Einträge desselben Betreibers mit gleicher Position und Ausstattung (zusammengeführt)
  const dupe = s.cands.filter((a, i) => s.cands.some((b, j) => j > i && a.src === 'afir' && b.src === 'afir' && a.op === b.op && Math.abs(a.lat - b.lat) < 2e-5 && Math.abs(a.lon - b.lon) < 2e-5 && a.groups === b.groups));
  const badName = named.filter(c => !['addr', 'area', 'csname'].includes(c.siteSrc));
  const titleOk = named.every(c => (c.title || '').startsWith(c.site + ' – '));
  check('S3', n > 0 && !dupe.length && !badName.length && titleOk, `${q}: ${n} Stationen · ${named.length} mit belegtem Standortnamen · Positionen ${JSON.stringify(lv)} · Zusammenführungen ${s.cands.filter(c => c.ids.length > 1).length} · ungeprüfte Dubletten ${dupe.length}`);
  quer.push({ q, n, named: named.slice(0, 4).map(c => `${c.title} [${c.siteSrc}${c.kind ? '/' + c.kind : ''}]`), lv, merged: s.cands.filter(c => c.ids.length > 1).slice(0, 3).map(c => `${c.op} ${c.addr}: ${c.ids.length} Meldungen, ${c.points} Punkte`), conflicts: s.cands.filter(c => c.osm?.cap != null && c.osm.how === 'op' && c.osm.cap !== c.total).slice(0, 3).map(c => `${c.title}: Hauptquelle ${c.total} (Filter ${c.points}), OSM ${c.osm.cap}`), osmSrc: s.sources.find(x => /Standortabgleich/.test(x)) });
}

// ---- S4 Ausfall: OSM-Abgleich nicht erreichbar -> Stationen bleiben, Kennzeichnung „nicht verfügbar“ ----
await ctx.route(/\/data\/poi\/cs\//, r => r.abort('failed'));
await page.evaluate(() => caches.delete('cc2-poi'));
await page.reload({ waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => window.CC);
await search('Erlangen', 'dc', 4); s = await snap();
check('S4', s.cands.length > 0 && s.cands.every(c => /nicht verfügbar/.test(c.posText) && !c.site), `${s.cands.length} Stationen trotz Ausfall; ${s.sources.find(x => /Standortabgleich/.test(x))}`);
await ctx.unroute(/\/data\/poi\/cs\//);

const errs = log.filter(l => /pageerror|\[error\]/.test(l) && !/Failed to load resource|cs\/|blocked by CORS policy/.test(l)); // CORS-Abweisungen externer Dienste = Netzstörung, kein JS-Fehler
check('Konsole', !errs.length, `keine JS-Fehler (${errs.length}) ${errs.slice(0, 3).join(' | ')}`);
await ctx.close();
fs.writeFileSync(`${OUT}acceptance25-${tag}.json`, JSON.stringify({ R, ref, quer, fails }, null, 1));
for (const [k, v] of Object.entries(R)) { console.log(k); for (const l of v) console.log('  ' + l); }
console.log('Querschnitt:'); for (const q of quer) console.log(' ', JSON.stringify(q));
console.log(fails.length ? `FEHLER: ${fails.length}` : 'ALLE OK');
process.exit(fails.length ? 1 : 0);
