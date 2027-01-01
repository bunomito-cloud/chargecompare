// 3.9.8: Safari verwirft Seitenaufrufe, die der Service Worker mit einer weitergeleiteten Antwort beantwortet (…/tesla → …/tesla/).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const code = fs.readFileSync(new URL('../app/sw.js', import.meta.url), 'utf8'), S = 'https://x.example/chargecompare/';
const moved = url => { const r = new Response('<html>', { status: 200 }); Object.defineProperties(r, { redirected: { value: true }, url: { value: url } }); r.clone = () => moved(url); return r; };
async function ask(path, { net, cached, mode = 'navigate' }) {
  const on = {}; let out;
  vm.runInNewContext(code, { URL, Response, Request, setTimeout, clearTimeout, crypto, location: { origin: 'https://x.example', href: S + 'sw.js' },
    self: { registration: { scope: S }, addEventListener: (t, f) => { on[t] = f; } }, fetch: async () => { if (!net) throw new TypeError('offline'); return net; },
    caches: { match: async () => cached, open: async () => ({ put: async () => { } }) } });
  on.fetch({ request: { url: S + path, method: 'GET', mode }, respondWith: p => { out = p; }, waitUntil() { } });
  return out;
}

test('Seitenaufruf mit Weiterleitung: der Browser bekommt die Weiterleitung, nie die weitergeleitete Antwort', async () => {
  for (const [path, to] of [['tesla', 'tesla/'], ['tesla?x=1', 'tesla/?x=1'], ['cockpit', 'cockpit/']]) {
    const r = await ask(path, { net: moved(S + to) });
    assert.equal(r.redirected, false, path); assert.equal(r.status, 302, path); assert.equal(r.headers.get('location'), S + to);
  }
});

test('Auch aus dem Gerätespeicher (ohne Netz) nie eine weitergeleitete Antwort auf einen Seitenaufruf', async () => {
  const r = await ask('tesla', { net: null, cached: moved(S + 'tesla/') });
  assert.equal(r.status, 302); assert.equal(r.headers.get('location'), S + 'tesla/');
});

test('Direkte Seiten und Programmdateien bleiben unverändert', async () => {
  const ok = new Response('<html>', { status: 200 });
  assert.equal(await ask('tesla/', { net: ok }), ok);
  const js = moved(S + 'js/app.js'); assert.equal(await ask('js/x.js', { net: js, mode: 'cors' }), js);
});
