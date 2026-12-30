// Gemeinsame Bausteine der Pflichtszenarien 3.9.0: gebaute App aus einem Verzeichnis, alle Netzabrufe abgefangen, erfundene Stationen. Kein echtes Gerät, keine Live-Dienste.
import { createRequire } from 'node:module'; import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path'; import zlib from 'node:zlib';
export const { chromium, devices } = createRequire('/')('/opt/node-tools/node_modules/playwright');
const MIME = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', png: 'image/png', webmanifest: 'application/manifest+json' };
export async function serve(root) { // eigener Server je Verzeichnis; root darf wechseln (Versionswechsel)
  const s = { root, hits: [] }, srv = http.createServer((q, a) => { let u = decodeURIComponent(q.url.split('?')[0]); if (u.endsWith('/')) u += 'index.html'; s.hits.push(u); const o = s.data?.(u);
    if (o === null) return; // hängt
    if (o !== undefined) { a.writeHead(o.status || 200, { 'content-type': 'application/json' }); return a.end(o.status ? '' : JSON.stringify(o)); }
    fs.readFile(path.join(s.root, path.normalize(u)), (e, b) => { a.writeHead(e ? 404 : 200, { 'content-type': MIME[u.split('.').pop()] || 'application/octet-stream', 'cache-control': 'no-cache' }); a.end(e ? '' : b); }); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); s.url = `http://127.0.0.1:${srv.address().port}/`; s.close = () => { srv.closeAllConnections?.(); srv.close(); }; return s;
}
export const hav = (a, b) => { const r = Math.PI / 180, x = Math.sin((b[1] - a[1]) * r / 2) ** 2 + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.sin((b[0] - a[0]) * r / 2) ** 2; return 12742 * Math.asin(Math.sqrt(x)); };
export const tileKey = (la, lo, d = 0.25) => `${Math.floor(la / d)}_${Math.floor(lo / d)}`;
const byTile05 = l => { const m = {}; for (const x of l) (m[tileKey(x[0], x[1], .5)] ||= []).push(x); return m; };
export const byTile = (l, la = x => x[0], lo = x => x[1]) => { const m = {}; for (const x of l) (m[tileKey(la(x), lo(x))] ||= []).push(x); return m; };
// access = { ops, rows } erfundener Auszug des Ladesäulenregisters (sonst gilt die mitgelieferte Datei); live = { Kennung: [[Zustand, Alter in Minuten], …] }
// Welt: osm = Zeilen [lat, lon, Name, Betreiber, Plätze, Standort, Art, {Merkmale}], tesla = Preisdatei-Standorte, afir = amtliche Stationen, ocm = Einträge
export function world({ osm = [], tesla = [], afir = [], ocm = [], access = null, live = null, gen = new Date(Date.now() - 36e5).toISOString(), osmGen = '2026-12-28T02:00:00Z', route = null, kmh = 110, steps = [], height = null } = {}) {
  const cs = byTile(osm), A = byTile(afir, x => x.la, x => x.lo), w = { fail: {}, log: [], osmGen, gen, live }; const R = access && byTile05(access.rows); // fail: { osmMeta|osm|tesla|afir|ocm|osrm|regions|geo: 'abort' | 'hang' | 503 }
  w.set = l => { const m = byTile(l); for (const k in cs) delete cs[k]; Object.assign(cs, m); };
  const bad = (k, f) => w.fail[k] ? w.fail[k] === 'hang' ? null : { status: w.fail[k] === 'abort' ? 599 : w.fail[k] } : f();
  // Dateien des eigenen Servers
  w.data = u => { const m = u.match(/\/data\/(.*)$/)?.[1]; if (!m) return undefined; w.log.push(m);
    if (m === 'poi/meta.json') return bad('osmMeta', () => ({ generated: w.osmGen, schema: 3, deg: 0.1, sources: { austria: { osm_timestamp: w.osmGen } }, tiles: [], cs_deg: 0.25, cs_tiles: Object.keys(cs), stats: {} }));
    if (m.startsWith('poi/')) return bad('osm', () => ({ c: cs[m.match(/(-?\d+_-?\d+)\.json/)?.[1]] || [], a: [] }));
    if (m === 'tesla/sites.json') return bad('tesla', () => ({ meta: { generated: w.gen, fx: {} }, sites: tesla.map(x => ({ checked: w.gen, cc: 'AT', cur: 'EUR', tz: 'Europe/Vienna', kw: 250, stalls: 12, open: 'all', model: 'static', T: [Array(24).fill(0.4)], N: [Array(24).fill(0.55)], ...x })) }));
    if (access && m === 'access/meta.json') return bad('access', () => ({ stand: '2026-12-08', rev: 1, n: access.rows.length, deg: .5, tiles: Object.keys(R), ops: access.ops }));
    if (access && m.startsWith('access/t/')) return bad('access', () => R[m.match(/(\d+_\d+)\.json/)[1]] || []);
    if (m === 'geo/regions.json' && w.fail.regions) return bad('regions'); return undefined; };
  const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
  w.attach = async (c, base) => c.route(x => x.href.startsWith('http') && !x.href.startsWith(base), async r => { const h = r.request().url(), J = o => r.fulfill({ contentType: 'application/json', headers: CORS, body: JSON.stringify(o) }); w.log.push(h);
    const via = async (k, f) => { const v = w.fail[k]; if (v === 'hang') return; if (v === 'abort') return r.abort(); if (v) return r.fulfill({ status: v, headers: CORS, body: '' }); return f(); };
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: CORS });
    if (/ladekrone/.test(h)) return via('afir', () => { if (/meta\.json/.test(h)) return J({ generated: w.gen, tiles: Object.keys(A) }); const k = /(\d+_\d+)\.json/.exec(h)?.[1]; return J({ v: 1, tile: k, generated: w.gen, stations: A[k] || [] }); });
    if (/openchargemap/.test(h)) return via('ocm', () => J(ocm));
    if (/\/(table|route)\/v1\/(driving|foot)\//.test(h)) return via('osrm', () => { const P = h.split(/\/(?:driving|foot)\//)[1].split('?')[0].split(';').map(s => s.split(',').map(Number)), q = new URL(h).searchParams, S = q.get('sources')?.split(';').map(Number) || P.map((_, i) => i), D = q.get('destinations')?.split(';').map(Number) || P.map((_, i) => i);
      if (/\/table\//.test(h)) return J({ code: 'Ok', distances: S.map(s => D.map(d => hav(P[s], P[d]) * 1000 * 1.2)) }); let km = 0; for (let i = 1; i < P.length; i++) km += hav(P[i - 1], P[i]); const L = route && km > 60 ? typeof route === 'function' ? route(P) : route : P; let lk = 0; for (let i = 1; i < L.length; i++) lk += hav(L[i - 1], L[i]);
      return J({ code: 'Ok', routes: [{ distance: lk * 1000, duration: lk / kmh * 3600, geometry: { type: 'LineString', coordinates: L }, legs: [{ steps: L === route ? steps.map(([ref, t]) => ({ ref, distance: lk * 1000 * t })) : [] }] }] }); });
    if (/elevation-tiles-prod\/terrarium/.test(h) && height) return via('elev', () => { const [z, x, y] = h.match(/(\d+)\/(\d+)\/(\d+)\.png/).slice(1).map(Number); return r.fulfill({ contentType: 'image/png', headers: CORS, body: terrain(z, x, y, height) }); });
    if (/api\.mobidata-bw/.test(h) && w.live) return via('live', () => { const iso = m => new Date(+new Date(w.now || Date.now()) - m * 6e4).toISOString(); if (/\/v1\/sources/.test(h)) return J({ items: ['chargecloud', 'enbw', 'ewe'].map(x => ({ uid: 'datex2_' + x, realtime_status: 'ACTIVE', realtime_data_updated_at: iso(w.liveAge ?? 1) })) });
      const q = new URL(h).searchParams, g = k => +q.get(k), hit = s => q.has('radius') ? hav([g('lon'), g('lat')], [s.lo, s.la]) * 1000 <= g('radius') : s.la >= g('lat_min') && s.la < g('lat_max') && s.lo >= g('lon_min') && s.lo < g('lon_max');
      return J({ items: afir.filter(s => w.live[s.id] && hit(s)).map(s => ({ source: 'datex2_' + s.id.split(':')[0], original_id: s.id.split(':')[1], charging_pool: [{ evses: w.live[s.id].map(([st, m]) => ({ status: st, presence: 'PRESENT', status_last_updated: iso(m), connectors: [{ power_type: s.g[0].c === 'dc' ? 'DC' : 'AC_3_PHASE' }] })) }] })) }); });
    if (/open-meteo/.test(h) && w.wx) return via('wx', () => J(w.wx(h)));
    return r.abort(); });
  return w;
}
// Höhenkachel im Terrarium-Format aus einer Höhenfunktion (Breite, Länge) → m
const chunk = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]), o = Buffer.alloc(d.length + 12); o.writeUInt32BE(d.length, 0); b.copy(o, 4); o.writeUInt32BE(zlib.crc32(b), d.length + 8); return o; };
const PNG = new Map();
function terrain(z, x, y, h) { const k = [z, x, y].join(), n = 2 ** z; if (PNG.has(h) && PNG.get(h).has(k)) return PNG.get(h).get(k); const raw = Buffer.alloc(256 * (1 + 256 * 3));
  for (let j = 0; j < 256; j++) { const lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * (y + (j + .5) / 256) / n))) * 180 / Math.PI; for (let i = 0; i < 256; i++) { const v = Math.max(0, h(lat, (x + (i + .5) / 256) / n * 360 - 180) + 32768), o = j * 769 + 1 + i * 3; raw[o] = v >> 8; raw[o + 1] = v & 255; raw[o + 2] = Math.floor((v % 1) * 256); } }
  const ih = Buffer.alloc(13); ih.writeUInt32BE(256, 0); ih.writeUInt32BE(256, 4); ih[8] = 8; ih[9] = 2; const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]); if (!PNG.has(h)) PNG.set(h, new Map()); PNG.get(h).set(k, png); return png; }
export function report() { let bad = 0, n = 0; return { ok(t, v, x = '') { n++; if (!v) bad++; console.log(v ? 'OK  ' : 'FEHL', t, v ? '' : (typeof x === 'string' ? x : JSON.stringify(x)).slice(0, 700)); return v; }, end() { console.log(bad ? `${bad} von ${n} FEHLER` : `ALLE ${n} OK`); return bad ? 1 : 0; } }; }
export const DEV = { iPhone: devices['iPhone 15 Pro'], Tesla: { viewport: { width: 1180, height: 820 } } };
export const ready = p => p.waitForFunction(() => window.CC?.map && document.querySelector('#go') && !document.querySelector('#go').disabled && document.querySelector('.ccx-pane, #summary'), null, { timeout: 40000 });
export async function open(b, srv, w, { dev = 'iPhone', page = dev === 'Tesla' ? 'tesla/' : '', store = {}, sw = 'block', tz = 'Europe/Vienna', ctx = null, now = null } = {}) {
  const c = ctx || await b.newContext({ ...DEV[dev], locale: 'de-DE', timezoneId: tz, serviceWorkers: sw }); if (!ctx) await w.attach(c, srv.url); srv.data = w.data;
  if (!ctx) await c.addInitScript(o => { try { if (!localStorage.getItem('__gate')) { localStorage.setItem('__gate', '1'); for (const [k, v] of Object.entries(o)) localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)); } } catch { } }, store);
  const p = await c.newPage(); p.err = []; p.on('pageerror', e => p.err.push(e.message)); if (now) await p.clock.setFixedTime(new Date(now)); await p.goto(srv.url + page); await ready(p); return p;
}
export const set = (p, id, v) => p.evaluate(([id, v]) => { const e = document.getElementById(id); if (e.type === 'checkbox') e.checked = v; else e.value = v; for (const x of ['input', 'change']) e.dispatchEvent(new Event(x, { bubbles: true })); }, [id, v]);
export const idle = async (p, ms = 60000) => { await p.waitForFunction(() => !document.querySelector('#go').disabled && !CC.state()?.partial, null, { timeout: ms }); await p.waitForTimeout(250); };
export async function search(p, q, ms) { await p.evaluate(() => document.querySelector('#search .seg button[data-mode=place]').click()); await set(p, 'place', q); await p.evaluate(() => { window.__r = CC.runs; document.querySelector('#search').requestSubmit(); }); await p.waitForFunction(() => CC.runs > window.__r || document.querySelector('#status').classList.contains('err'), null, { timeout: ms || 60000 }); await idle(p, ms); }
export async function trip(p, from, to, extra = {}) { await p.evaluate(() => document.querySelector('#search .seg button[data-mode=route]').click()); await set(p, 'from', from); await set(p, 'to', to); for (const [k, v] of Object.entries(extra)) await set(p, k, v); await p.evaluate(() => { window.__r = CC.runs; document.querySelector('#search').requestSubmit(); }); await p.waitForFunction(() => CC.runs > window.__r || document.querySelector('#status').classList.contains('err'), null, { timeout: 90000 }); await idle(p, 90000); }
// gezeigter Zustand: Kernergebnis und sichtbarer Text der Oberfläche
export const view = p => p.evaluate(() => { const s = CC.state(), t = e => e?.innerText || ''; return { field: document.querySelector('#current').value, n: s?.cands.length ?? -1, ops: (s?.cands || []).map(c => `${c.st.op || c.st.name}|${c.cur}`).sort(), ids: (s?.cands || []).map(c => c.st.id).sort(), recs: (s?.recs || []).map(r => r.c.st.op), gaps: s?.gaps || null, sources: (s?.sources || []).map(x => ({ n: x.name, ok: x.ok, i: x.info })), status: t(document.querySelector('#status')), pane: t(document.querySelector('.ccx-pane.on')), body: t(document.body), quer: document.documentElement.scrollWidth - innerWidth }; });
export const chip = (p, cur) => p.evaluate(c => document.querySelector(`[data-cur=${c}]`).click(), cur);
export const nav = async (p, k) => { await p.evaluate(k => document.querySelector(`.ccx-nav [data-nav=${k}]`).click(), k); await p.waitForTimeout(350); };
