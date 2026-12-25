// 3.4.1 Standortabfrage: WebKit merkt sich eine Ablehnung für die geladene Seite – danach muss ein frisches Dokument gefragt werden, genau einmal je Antippen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
const POS = { coords: { latitude: 49.45214, longitude: 11.07672, accuracy: 25 }, timestamp: 1 };
let allowed = false, prompts = 0, frames = 0, live = 0;
// Nachbildung des WebKit-Verhaltens: ein Vermerk je Dokument; „verweigert“ bleibt, ohne den Browser zu fragen
const geolocation = () => { let denied = false; const run = (ok, err) => { if (denied) return err({ code: 1 }); prompts++; if (!allowed) { denied = true; return err({ code: 1 }); } ok(POS); }; return { getCurrentPosition: run, watchPosition: (ok, err) => { run(ok, err); return 1; }, clearWatch() { } }; };
const nav = { geolocation: geolocation(), userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1', permissions: { query: async () => ({ state: allowed ? 'granted' : 'denied' }) } };
Object.defineProperty(globalThis, 'navigator', { value: nav, configurable: true });
const store = new Map(); globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
const doc = { querySelector: () => null, visibilityState: 'visible', documentElement: { dataset: {} }, L: new Set(), addEventListener(n, f) { this.L.add(f); }, removeEventListener(n, f) { this.L.delete(f); }, body: { append(f) { live++; setTimeout(() => f.onload(), 0); } },
  createElement() { frames++; return { style: {}, setAttribute() { }, remove() { live--; }, contentWindow: { navigator: { geolocation: geolocation() } } }; } };
globalThis.document = doc;
const { locate, follow, errText, geoContext } = await import('../app/js/geo.js?341');
test('Ablehnung, danach Freigabe: nächstes Antippen fragt neu und liefert den Standort', async () => {
  await assert.rejects(locate(), e => e.code === 1 && e.fresh === false); assert.equal(prompts, 1); assert.equal(frames, 0, 'nach einer echten Entscheidung keine sofortige zweite Anfrage');
  await assert.rejects(locate(), e => e.code === 1 && e.fresh === true); assert.equal(prompts, 2, 'genau eine echte Anfrage je Antippen'); assert.equal(live, 0, 'abgelehntes Dokument wird verworfen');
  allowed = true; assert.equal((await locate()).lat, 49.4521); assert.equal(prompts, 3);
  assert.equal((await locate()).lat, 49.4521); assert.equal(frames, 2, 'freigegebenes Dokument wird weiterverwendet');
});
test('Mitführen verwendet nach einer Ablehnung ebenfalls das freigegebene Dokument', async () => { const p = await new Promise((res, rej) => { const stop = follow(x => { res(x); }, rej); setTimeout(() => stop(), 50); }); assert.equal(p.lat, 49.4521); });
test('Doppeltes Antippen: eine Anfrage; Seite im Hintergrund: Anfrage erst bei Sichtbarkeit', async () => {
  const n = prompts, a = locate(), b = locate(); assert.equal(a, b); await a; assert.equal(prompts, n + 1);
  doc.visibilityState = 'hidden'; let done = false; const w = locate().then(() => { done = true; }); await new Promise(r => setTimeout(r, 20)); assert.equal(done, false); assert.equal(prompts, n + 1); doc.visibilityState = 'visible'; for (const f of doc.L) f(); await w; assert.equal(prompts, n + 2);
});
test('Meldungen: Einstellungen werden erst nach erneut abgelehnter Anfrage genannt; Umgebungen getrennt', () => {
  assert.doesNotMatch(errText({ code: 1 }), /Einstellung/); assert.match(errText({ code: 1 }), /noch einmal antippen/); assert.match(errText({ code: 1, fresh: true, ms: 12 }), /Safari-Websites.*Diagnose: G1n · Safari · 12 ms/s);
  nav.standalone = true; const h = errText({ code: 1, fresh: true }); nav.standalone = false; assert.match(h, /Home-Bildschirm getrennt von Safari/); assert.doesNotMatch(h, /Ortungsdienste/);
  const ua = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';
  assert.equal(geoContext({ userAgent: ua, standalone: true }, doc), 'homescreen'); assert.equal(geoContext({ userAgent: ua }, doc), 'inapp'); assert.equal(geoContext(nav, doc), 'safari'); assert.equal(geoContext({ userAgent: 'X11; Linux' }, doc), 'other');
});
test('3.4.2 Nach dem Neuladen für die Standortabfrage zählt eine Ablehnung sofort als neue Entscheidung', async () => {
  allowed = false; nav.geolocation = geolocation(); const g = await import('../app/js/geo.js?342'); g.afterReload(); await assert.rejects(g.locate(), e => e.code === 1 && e.fresh === true); allowed = true; assert.equal((await g.locate()).lat, 49.4521);
});
test('3.4.4 Symbol auf dem Home-Bildschirm: Ablehnung ohne Nachfrage → bis 24 h keine weitere Anfrage, die iOS-Sperre wird nicht verlängert', async () => {
  allowed = false; nav.geolocation = geolocation(); store.clear(); nav.standalone = true; const g = await import('../app/js/geo.js?344'), n0 = prompts;
  await assert.rejects(g.locate(), e => e.code === 1 && e.until > Date.now() + 23.9 * 36e5 && /Jeder weitere Versuch verlängert.*auf der Karte wählen/s.test(g.errText(e))); assert.equal(prompts, n0 + 1); assert.equal(g.lastDenied(), true);
  for (let i = 0; i < 3; i++) await assert.rejects(g.locate(), e => e.locked === true && /nicht erneut gefragt/.test(g.errText(e))); let err = null; g.follow(() => { }, e => { err = e; }); assert.equal(err.locked, true); assert.equal(prompts, n0 + 1, 'keine weitere Anfrage an iOS');
  await assert.rejects(g.locate({ force: true }), e => !e.locked); assert.equal(prompts, n0 + 2, 'nur auf ausdrücklichen Wunsch');
  assert.equal(g.lockedUntil(Date.now() + 24.1 * 36e5), 0, 'nach 24 h wieder frei'); nav.standalone = false; assert.equal(g.lockedUntil(), 0, 'Safari hat keine solche Sperre');
  nav.standalone = true; allowed = true; assert.equal((await g.locate({ force: true })).lat, 49.4521); assert.equal(g.lastDenied(), false); assert.equal(g.lockedUntil(), 0); nav.standalone = false;
});
test('3.4.4 Vom Nutzer selbst abgelehnte Nachfrage gilt nicht als stille Sperre', async () => {
  store.clear(); nav.standalone = true; nav.geolocation = { getCurrentPosition: (ok, err) => setTimeout(() => err({ code: 1 }), 650) }; const g = await import('../app/js/geo.js?344b');
  await assert.rejects(g.locate(), e => e.code === 1 && !e.until); assert.equal(g.lockedUntil(), 0); assert.equal(g.lastDenied(), true); nav.standalone = false; store.clear();
});
test('3.4.5 Safari ohne Nachfrage abgelehnt: nennt den zuständigen Schalter statt „noch einmal antippen“', () => {
  const g = errText({ code: 1, ms: 12, perm: 'granted' }), d = errText({ code: 1, fresh: true, ms: 12, perm: 'denied' });
  assert.match(g, /Website ist erlaubt.*aus einer anderen App geöffnet.*In Safari öffnen/s); assert.doesNotMatch(g, /noch einmal antippen|Einstellungen|Ortungsdienste/); assert.match(d, /1\. .*Safari-Websites.*\n2\. .*Website-Einstellungen/); for (const x of [g, d]) assert.match(x, /auf der Karte wählen/);
  assert.match(errText({ code: 1, ms: 2400 }), /noch einmal antippen/, 'vom Nutzer selbst abgelehnt'); assert.match(errText({ code: 1, ms: 1, message: 'Origin does not have permission to use Geolocation service' }), /Seite gesperrt/);
});
test('3.7.2 Direkt in Safari abgelehnt: eigene Aussage, kein erneuter Wechsel, Kennzeichen in der Diagnose', async () => {
  const g = await import('../app/js/geo.js?372'); g.openedInSafari(); const t = g.errText({ code: 1, fresh: true, ms: 7, perm: 'granted' }); assert.match(t, /nur für diese Adresse.* · direkt in Safari/s); assert.doesNotMatch(t, /„In Safari öffnen“|Ortungsdienste/);
});
test('3.7.1 Rückkehr aus den Einstellungen: von selbst neu fragen nur, wenn Safari erlaubt und iOS ohne Nachfrage abgelehnt hat', async () => {
  const { retryOnReturn: r } = await import('../app/js/geo.js?341'), e = { code: 1, ms: 7, perm: 'granted' };
  assert.equal(r(e), true); for (const x of [{ ...e, perm: 'denied' }, { ...e, ms: 2400 }, { ...e, code: 3 }, null]) assert.equal(!!r(x), false);
  nav.standalone = true; assert.equal(r(e), false, 'Symbol: iOS zählt jeden Versuch'); nav.standalone = false;
});
