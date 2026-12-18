// Messung Kartenansicht bei hoher Stationsdichte (Emulation iPhone 13, 4× CPU-Drosselung wie HW-schwaches Gerät): sichtbare Marker, überlappende Beschriftungen, Langläufer, Zeit für Zoom.
// Aufruf: PROTO_URL=<Prototyp> node tests/perf-map02.mjs
import { chromium, devices } from '/opt/node-tools/node_modules/playwright/index.mjs';
const PROTO = process.env.PROTO_URL, proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: '127.0.0.1,localhost' } : undefined;
const b = await chromium.launch({ proxy }); const ctx = await b.newContext({ ...devices['iPhone 13'], locale: 'de-DE', timezoneId: 'Europe/Berlin' }), p = await ctx.newPage();
await p.goto(PROTO); await p.waitForFunction(() => window.CC);
await p.evaluate(() => { const s = window.CC.settings(); s.ocmKey = 'proxy-injected'; for (const k of ['cc2.settings', 'cc3t.settings']) { if (k === 'cc3t.settings' && !location.pathname.includes('praxistest')) continue; localStorage.setItem(k, JSON.stringify(s)); } });
await p.goto(PROTO); await p.waitForFunction(() => window.CC && window.CC.map && document.querySelector('#ccx')); await p.waitForTimeout(600);
const cdp = await ctx.newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
await p.evaluate(() => { window.__lt = 0; new PerformanceObserver(l => { for (const e of l.getEntries()) window.__lt += e.duration; }).observe({ entryTypes: ['longtask'] }); });
await p.evaluate(() => { const set = (id, v) => { document.getElementById(id).value = v; }; set('current', 'any'); set('minKw', '0'); set('energy', '40'); set('radius', '15'); set('place', 'Nürnberg'); });
const r0 = await p.evaluate(() => window.CC.runs); await p.evaluate(() => document.querySelector('#search').requestSubmit());
await p.waitForFunction(n => window.CC.runs > n && !document.querySelector('#go').disabled, r0, { timeout: 300000 }); await p.waitForTimeout(3000);
const snap = () => p.evaluate(() => { const vis = [...document.querySelectorAll('.leaflet-marker-pane .pm, .leaflet-marker-pane .pmc, .leaflet-marker-pane .ccx-cl')].map(e => ({ e, r: e.getBoundingClientRect() })).filter(x => x.r.width > 0 && x.r.right > 0 && x.r.left < innerWidth && x.r.bottom > 0 && x.r.top < innerHeight);
  const full = vis.filter(x => x.r.width > 22 || x.r.height > 22); let ov = 0, recOv = 0; for (let i = 0; i < full.length; i++) for (let j = i + 1; j < full.length; j++) { const a = full[i].r, c = full[j].r; if (a.left < c.right - 2 && c.left < a.right - 2 && a.top < c.bottom - 2 && c.top < a.bottom - 2) { if (full[i].e.classList.contains('pmrec') || full[j].e.classList.contains('pmrec')) recOv++; else ov++; } }
  const clusters = [...document.querySelectorAll('.leaflet-marker-pane .pmc, .leaflet-marker-pane .ccx-cl')], abText = clusters.filter(e => /ab\s?\d/.test(e.textContent)).length;
  return { visible: vis.length, labels: full.length, overlapPairs: ov, recOverCluster: recOv, clusters: clusters.length, clusterWithAb: abText, dom: document.querySelectorAll('.leaflet-marker-pane *').length, zoom: window.CC.map().getZoom() }; });
const out = { atSearch: await snap() };
const t0 = Date.now(); for (const dz of [-1, -1, 1, 1, 1]) { await p.evaluate(dz => window.CC.map().setZoom(window.CC.map().getZoom() + dz, { animate: false }), dz); await p.waitForTimeout(700); out['zoom' + (dz > 0 ? '+' : '-') + Date.now()] = null; }
Object.keys(out).filter(k => k.startsWith('zoom')).forEach(k => delete out[k]);
out.afterZoom = await snap(); out.zoomCycleMs = Date.now() - t0 - 3500; out.longTaskMsTotal = Math.round(await p.evaluate(() => window.__lt));
out.heapMB = Math.round((await cdp.send('Runtime.getHeapUsage')).usedSize / 1e5) / 10;
await p.evaluate(() => window.CC.map().setZoom(13, { animate: false })); await p.waitForTimeout(900); out.zoom13 = await snap();
await p.evaluate(() => window.CC.map().setZoom(11, { animate: false })); await p.waitForTimeout(900); out.zoom11 = await snap();
console.log(JSON.stringify(out)); await b.close();
