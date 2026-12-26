// Standortabfrage: WebKit merkt sich eine Ablehnung für die geladene Seite. 3.7.3: antippen → direkte Abfrage im Hauptdokument (wie 2.7), nach einer Ablehnung ein neues Hauptdokument (standort.html), nie ein Rahmen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
const POS = { coords: { latitude: 49.45214, longitude: 11.07672, accuracy: 25 }, timestamp: 1 };
let allowed = false, prompts = 0, frames = 0, live = 0;
// Nachbildung des WebKit-Verhaltens: ein Vermerk je Dokument; „verweigert“ bleibt, ohne den Browser zu fragen
const geolocation = () => { let denied = false; const run = (ok, err) => { if (denied) return err({ code: 1 }); prompts++; if (!allowed) { denied = true; return err({ code: 1 }); } ok(POS); }; return { getCurrentPosition: run, watchPosition: (ok, err) => { run(ok, err); return 1; }, clearWatch() { } }; };
const nav = { geolocation: geolocation(), userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1', permissions: { query: async () => ({ state: allowed ? 'granted' : 'denied' }) } };
Object.defineProperty(globalThis, 'navigator', { value: nav, configurable: true });
const store = new Map(); globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
const doc = { querySelector: () => null, visibilityState: 'visible', hasFocus: () => true, documentElement: { dataset: {} }, addEventListener() { }, removeEventListener() { }, body: {}, createElement() { frames++; return {}; } };
globalThis.document = doc;
const { locate, follow, errText, geoContext, needsPage, settled } = await import('../app/js/geo.js?341');
test('3.7.3 Antippen fragt sofort und direkt im Hauptdokument, ohne Rahmen und ohne Vorab-Prüfung der Berechtigung', async () => {
  allowed = true; const n = prompts, a = locate(), b = locate(); assert.equal(prompts, n + 1, 'Abfrage noch im selben Ereignis, doppeltes Antippen zählt einmal'); assert.equal(a, b); assert.equal((await a).lat, 49.4521); assert.equal(frames, 0); assert.equal(needsPage(), false);
});
test('3.7.3 Nach einer Ablehnung braucht WebKit ein neues Hauptdokument; andere Browser fragen in derselben Seite neu', async () => {
  allowed = false; await assert.rejects(locate(), e => e.code === 1); assert.equal(needsPage(), true); doc.documentElement.dataset.ui = 'tesla'; assert.equal(needsPage(), false); delete doc.documentElement.dataset.ui; assert.equal(frames, 0); store.clear();
  let err = null; follow(() => { }, e => { err = e; }, true); assert.equal(err.code, 1, 'eingeschaltetes Mitführen meldet die Sperre sofort'); nav.geolocation = geolocation(); allowed = true;
  const g = await import('../app/js/geo.js?373'), p = await new Promise((res, rej) => g.follow(res, rej, true)); assert.equal(p.lat, 49.4521);
});
test('3.7.3 Abfrage ohne Antippen wartet: sichtbar, im Vordergrund und zwei Sekunden ruhig', async () => {
  doc.visibilityState = 'hidden'; const t0 = performance.now(); let at = 0; const w = settled(300).then(() => { at = performance.now() - t0; }); await new Promise(r => setTimeout(r, 400)); assert.equal(at, 0); doc.visibilityState = 'visible'; doc.hasFocus = () => false; await new Promise(r => setTimeout(r, 400)); assert.equal(at, 0, 'ohne Fokus nicht'); doc.hasFocus = () => true; await w; assert.ok(at >= 1100);
});
test('Meldungen nennen nur Belegtes; Umgebungen getrennt', () => {
  assert.match(errText({ code: 1 }), /noch einmal antippen/); assert.match(errText({ code: 1, ms: 12, auto: true }), /Diagnose: G1 · Safari · 12 ms · ohne Antippen/);
  const ua = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';
  assert.equal(geoContext({ userAgent: ua, standalone: true }, doc), 'homescreen'); assert.equal(geoContext({ userAgent: ua }, doc), 'inapp'); assert.equal(geoContext(nav, doc), 'safari'); assert.equal(geoContext({ userAgent: 'X11; Linux' }, doc), 'other');
});
test('3.4.4 Symbol auf dem Home-Bildschirm: Ablehnung ohne Nachfrage → bis 24 h keine weitere Anfrage, die iOS-Sperre wird nicht verlängert', async () => {
  allowed = false; nav.geolocation = geolocation(); store.clear(); nav.standalone = true; const g = await import('../app/js/geo.js?344'), n0 = prompts;
  await assert.rejects(g.locate(), e => e.code === 1 && e.until > Date.now() + 23.9 * 36e5 && /Jeder weitere Versuch verlängert.*auf der Karte wählen/s.test(g.errText(e))); assert.equal(prompts, n0 + 1); assert.equal(g.lastDenied(), true);
  for (let i = 0; i < 3; i++) await assert.rejects(g.locate(), e => e.locked === true && /nicht erneut gefragt/.test(g.errText(e))); let err = null; g.follow(() => { }, e => { err = e; }); assert.equal(err.locked, true); assert.equal(prompts, n0 + 1, 'keine weitere Anfrage an iOS');
  nav.geolocation = geolocation(); await assert.rejects(g.locate({ force: true }), e => !e.locked); assert.equal(prompts, n0 + 2, 'nur auf ausdrücklichen Wunsch');
  assert.equal(g.lockedUntil(Date.now() + 24.1 * 36e5), 0, 'nach 24 h wieder frei'); nav.standalone = false; assert.equal(g.lockedUntil(), 0, 'Safari hat keine solche Sperre');
  nav.geolocation = geolocation(); nav.standalone = true; allowed = true; assert.equal((await g.locate({ force: true })).lat, 49.4521); assert.equal(g.lastDenied(), false); assert.equal(g.lockedUntil(), 0); nav.standalone = false;
});
test('3.4.4 Vom Nutzer selbst abgelehnte Nachfrage gilt nicht als stille Sperre', async () => {
  store.clear(); nav.standalone = true; nav.geolocation = { getCurrentPosition: (ok, err) => setTimeout(() => err({ code: 1 }), 650) }; allowed = false; const g = await import('../app/js/geo.js?344b');
  await assert.rejects(g.locate(), e => e.code === 1 && !e.until); assert.equal(g.lockedUntil(), 0); assert.equal(g.lastDenied(), true); nav.standalone = false; store.clear();
});
test('3.7.3 Safari lehnt sofort ab: nächster Schritt statt pauschaler Einstellungshinweise', () => {
  const g = errText({ code: 1, ms: 7, perm: 'granted' }), d = errText({ code: 1, ms: 12, perm: 'denied' }); assert.match(g, /Neu abfragen/); assert.doesNotMatch(g, /Einstellungen|Ortungsdienste|anderen App/); assert.match(d, /diese Website auf „Ablehnen“/); for (const x of [g, d]) assert.match(x, /auf der Karte wählen/);
  assert.match(errText({ code: 1, ms: 2400 }), /noch einmal antippen/, 'vom Nutzer selbst abgelehnt'); assert.match(errText({ code: 1, ms: 1, message: 'Origin does not have permission to use Geolocation service' }), /Seite gesperrt/);
});
