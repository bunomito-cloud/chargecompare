// 3.9.8: Safari verwirft Seitenaufrufe, die der Service Worker mit einer weitergeleiteten Antwort beantwortet (…/tesla → …/tesla/).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

// Alle ausgelieferten Service Worker, so erzeugt wie im Workflow: Produktion, Technik-Testversion, Praxistest-Link.
const root = new URL('..', import.meta.url).pathname, tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'swr-')), app = path.join(tmp, 'app'), T = 'techtest-0000000000', L = 'praxistest-0000000000';
const py = (...a) => execFileSync('python3', a, { env: { ...process.env, CC_BUILD: '0'.repeat(40) }, stdio: 'pipe' });
fs.cpSync(root + 'app', app, { recursive: true }); py(root + 'prototype/deploy_tech.py', app, T); fs.writeFileSync(path.join(app, T, 'build.json'), '{}'); py(root + 'prototype/deploy_link.py', app, L, T);
const B = 'https://x.example/chargecompare/', read = f => fs.readFileSync(path.join(app, f), 'utf8');
const WORKERS = [['Produktion', read('sw.js'), B], ['Technik-Testversion', read(T + '/sw.js'), B + T + '/'], ['Praxistest-Link', read(L + '/sw.js'), B + L + '/']];
fs.rmSync(tmp, { recursive: true, force: true });
const moved = url => { const r = new Response('<html>', { status: 200 }); Object.defineProperties(r, { redirected: { value: true }, url: { value: url } }); r.clone = () => moved(url); return r; };
async function ask([, code, S], path, { net, cached, mode = 'navigate' }) {
  const on = {}; let out;
  vm.runInNewContext(code, { URL, Response, Request, setTimeout, clearTimeout, crypto, location: { origin: 'https://x.example', href: S + 'sw.js' },
    self: { registration: { scope: S }, addEventListener: (t, f) => { on[t] = f; } }, fetch: async () => { if (!net) throw new TypeError('offline'); return net; },
    caches: { match: async () => cached, open: async () => ({ put: async () => { } }) } });
  on.fetch({ request: { url: S + path, method: 'GET', mode }, respondWith: p => { out = p; }, waitUntil() { } });
  return out;
}

for (const w of WORKERS) { const [name, , S] = w;
test(name + ': Seitenaufruf mit Weiterleitung: der Browser bekommt die Weiterleitung, nie die weitergeleitete Antwort', async () => {
  for (const [path, to] of [['tesla', 'tesla/'], ['tesla?x=1', 'tesla/?x=1'], ['cockpit', 'cockpit/']]) {
    const r = await ask(w, path, { net: moved(S + to) });
    assert.equal(r.redirected, false, path); assert.equal(r.status, 302, path); assert.equal(r.headers.get('location'), S + to);
  }
});

test(name + ': Auch aus dem Gerätespeicher (ohne Netz) nie eine weitergeleitete Antwort auf einen Seitenaufruf', async () => {
  const r = await ask(w, 'tesla', { net: null, cached: moved(S + 'tesla/') });
  assert.equal(r.status, 302); assert.equal(r.headers.get('location'), S + 'tesla/');
});

test(name + ': Direkte Seiten und Programmdateien bleiben unverändert', async () => {
  const ok = new Response('<html>', { status: 200 });
  assert.equal(await ask(w, 'tesla/', { net: ok }), ok);
  const js = moved(S + 'js/app.js'); assert.equal(await ask(w, 'js/x.js', { net: js, mode: 'cors' }), js);
});
}
