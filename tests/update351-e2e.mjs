// Übergang von einer offenen alten App zur neuen Auslieferung (nicht nur frische Browser): gleiche Adresse, Service Worker, Speicher und geöffnete Seite bleiben bestehen, der Server wechselt den Stand.
// Fall: Raum Schweinfurt, AC/DC, über Ort und GPS. Aufruf: node tests/update351-e2e.mjs [Teil 1|2]; LINK=<deploy_link.py>, sonst aus origin/main. Koordinaten sind öffentliche Ortsmitten.
import { chromium, devices } from '/opt/node-tools/node_modules/playwright/index.mjs';
import http from 'node:http'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { execFileSync as x } from 'node:child_process';
const root = new URL('..', import.meta.url).pathname, tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'upd351-')), PX = 'praxistest-0000000000', TX = 'techtest-0000000000', OLD = process.env.OLD || 'ec53abfc5c3afd8467c709da08681c01fd5e85a9';
const link = process.env.LINK || path.join(tmp, 'link.py'); if (!process.env.LINK) fs.writeFileSync(link, x('git', ['-C', root, 'show', 'origin/main:prototype/deploy_link.py']));
const mk = (name, ref, id) => { // wie .github/workflows/pages.yml
  const s = path.join(tmp, name + '.src'), out = path.join(tmp, name); fs.mkdirSync(s);
  if (ref) x('sh', ['-c', `git -C "${root}" archive ${ref} app prototype | tar -x -C "${s}"`]); else for (const d of ['app', 'prototype']) fs.cpSync(root + d, path.join(s, d), { recursive: true });
  x('python3', [s + '/prototype/deploy_tech.py', s + '/app', TX]); const d = `${s}/app/${TX}`, ed = (f, a, b) => { if (fs.existsSync(f)) fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replaceAll(a, b)); };
  ed(d + '/js/build.js', /BUILD = '[^']*'/g, `BUILD = '${id}'`); ed(d + '/sw.js', 'cc4t-shell-1', 'cc4t-shell-' + id.slice(0, 7)); fs.writeFileSync(d + '/build.json', JSON.stringify({ commit: id }));
  fs.mkdirSync(out); fs.renameSync(d, `${out}/${TX}`); for (const i of ['icon-180.png', 'icon-512.png']) fs.copyFileSync(`${s}/app/${i}`, `${out}/${i}`); x('python3', [link, out, PX, TX]); return out;
};
const dirs = { alt: mk('alt', OLD, '0'.repeat(40)), n1: mk('n1', '', '1'.repeat(40)), n2: mk('n2', '', '2'.repeat(40)) };
const MIME = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', png: 'image/png', webmanifest: 'application/manifest+json' };
const serve = first => new Promise(res => { const st = { dir: first, broken: false }; const s = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); if (u.endsWith('/')) u += 'index.html'; let d = st.dir; if (st.broken && !u.endsWith('build.json')) d = 'n1'; // Zwischenspeicher hängt nach
  fs.readFile(path.join(dirs[d], path.normalize(u)), (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': MIME[u.split('.').pop()] || 'application/octet-stream', 'cache-control': 'max-age=600' }); r.end(e ? '' : b); }); }).listen(0, '127.0.0.1', () => res({ st, url: `http://127.0.0.1:${s.address().port}/`, close: () => { s.closeAllConnections(); s.close(); } })); });
const b = await chromium.launch({ proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: '127.0.0.1,localhost' } : undefined }); let n = 0, good = 0;
const SW = '50.0459, 10.2305', firm = /techem|^skf/i;
async function flow(name, { page = PX + '/', tesla = false, from = 'n1', to = 'n2', how, gps = false }) {
  const ok = (t, v, d) => { n++; if (v) good++; console.log(`${v ? 'OK' : 'FEHLER'} ${name}: ${t}${v ? '' : ' · ' + JSON.stringify(d)}`); };
  const srv = await serve(from), c = await b.newContext({ ...(tesla ? { viewport: { width: 1200, height: 800 } } : devices['iPhone 15 Pro']), locale: 'de-DE', timezoneId: 'Europe/Berlin', geolocation: { latitude: 50.0459, longitude: 10.2305, accuracy: 20 }, permissions: ['geolocation'] }), p = await c.newPage(); let nav = 0; p.on('framenavigated', f => { if (f === p.mainFrame()) nav++; });
  try {
    const idle = async (need = true, max = 30000) => { const end = Date.now() + max; while (Date.now() < end) { await p.waitForTimeout(400); if (await p.evaluate(need => window.CC && !document.querySelector('#go').disabled && (!need || !!CC.state()?.recs), need).catch(() => false)) return true; } return false; };
    const st = () => p.evaluate(() => { const s = CC.state(); return { v: CC.version, b: CC.build || null, ort: document.querySelector('#place').value, kwh: document.querySelector('#kwh')?.value, cur: document.querySelector('#current').value, ops: [...(s?.cands || []), ...(s?.base || []), ...(s?.recs || []).map(r => r.c)].map(c => c.st.op), rec: s?.recs?.map(r => r.key + ': ' + r.c.st.op) || [], old: !!document.querySelector('#ccOld') }; });
    const search = async () => { await p.evaluate(([pos, gps]) => { const set = (i, v) => { const e = document.getElementById(i); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }; document.querySelector('#search .seg button[data-mode=place]').click(); set('current', 'any'); if (gps) return document.querySelector('#gpsBtn').click(); set('place', pos); document.querySelector('#search').requestSubmit(); }, [SW, gps]); await p.waitForTimeout(700); await idle(); };
    const vis = v => p.evaluate(v => { Object.defineProperty(document, 'visibilityState', { value: v, configurable: true }); Object.defineProperty(document, 'hidden', { value: v === 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }, v).catch(() => { });
    await p.goto(srv.url + page + (tesla ? '?ui=tesla' : '')); await idle(false); await p.waitForTimeout(2000); await search(); const v0 = await st(); nav = 0;
    if (from === 'alt') ok('alte Fassung zeigt den gemeldeten Fehler (sonst prüft dieser Fall nichts)', v0.rec.some(r => /techem/i.test(r)) && v0.rec.some(r => /: skf/i.test(r)), v0.rec);
    else ok('Ausgangslage: Ergebnis ohne Techem/SKF', v0.ops.length > 20 && !v0.ops.some(o => firm.test(o)), v0.rec);
    await vis('hidden'); srv.st.dir = to; if (how === 'hängt') srv.st.broken = true;
    if (how === 'suche') { await p.waitForTimeout(30500); await search(); } else await vis('visible');
    if (how === 'sw') await p.evaluate(() => navigator.serviceWorker.getRegistration(location.href).then(r => r.update())).catch(() => { }); // Browser prüft den Service Worker selbst (Neustart oder nach spätestens 24 Stunden)
    if (how === 'hängt') { for (let i = 0; i < 60 && !(await p.evaluate(() => !!document.querySelector('#ccOld')).catch(() => false)); i++) await p.waitForTimeout(500); await p.waitForTimeout(2500); const e = await st(); ok('nach zwei vergeblichen Neuladungen bleibender Warnhinweis statt Schleife', e.old && nav === 2, { nav, old: e.old }); return; }
    const want = (to === 'n2' ? '2' : '1').repeat(40); for (let i = 0; i < 60; i++) { if (await p.evaluate(w => window.CC?.build === w, want).catch(() => false)) break; await p.waitForTimeout(400); }
    await idle(how !== 'sw'); let e = await st(); ok('läuft von selbst mit der neuen Fassung weiter', e.b === want, e.b); ok('Eingaben bleiben erhalten', e.ort === v0.ort && e.kwh === v0.kwh && e.cur === (how === 'sw' ? e.cur : v0.cur), [v0, e].map(q => [q.ort, q.kwh, q.cur]));
    if (how === 'sw') { await search(); e = await st(); }
    ok('Ergebnis steht wieder da, ohne Techem/SKF in Empfehlung, Alternative, Liste und Karte', e.ops.length > 20 && !e.ops.some(o => firm.test(o)), e.rec);
    await p.waitForTimeout(3500); ok('genau eine Neuladung', nav === 1, nav);
    if (how === 'zurück' && !tesla) { // Sammelpunkt: verliert eine Station ihren Nachweis, verschwindet sie bei der Neubewertung überall
      const id = await p.evaluate(() => { const s = CC.state(), st = s.recs[0].c.st; st.usage = 'private'; const m = document.querySelector('#optMode'); m.value = [...m.options].map(o => o.value).find(v => v !== m.value && v !== 'auto'); m.dispatchEvent(new Event('change', { bubbles: true })); return st.id; }); await p.waitForTimeout(1200);
      const left = await p.evaluate(id => { const s = CC.state(); return [s.cands.some(c => c.st.id === id), s.recs.some(r => r.c.st.id === id), CC.markerInfo().some(m => m.id === id)]; }, id); ok('Station ohne Nachweis verschwindet aus Liste, Empfehlung und Karte', !left.some(Boolean), left);
    }
  } catch (e) { ok('Ablauf', false, e.message.split('\n')[0]); } finally { await c.close(); srv.close(); }
}
const part = process.argv[2] || '', P1 = [['iPhone, Rückkehr aus dem Hintergrund', { how: 'zurück' }], ['Tesla, Rückkehr aus dem Hintergrund', { how: 'zurück', tesla: true }], ['iPhone GPS, offene App, nächste Suche', { how: 'suche', gps: true }]], P2 = [['Technische Testadresse, Rückkehr', { how: 'zurück', page: TX + '/cockpit/' }], ['Alte Fassung 3.4.8, Service Worker erneuert sich', { how: 'sw', from: 'alt', to: 'n1' }], ['Server liefert noch alte Dateien', { how: 'hängt' }]];
if (part !== '2') await Promise.all(P1.map(a => flow(...a))); if (part !== '1') await Promise.all(P2.map(a => flow(...a)));
await b.close(); fs.rmSync(tmp, { recursive: true, force: true }); console.log(`${good}/${n}`); process.exit(good === n ? 0 : 1);
