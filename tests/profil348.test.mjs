// 3.4.8 Praxisfehler: Ladeprofil nicht auffindbar, kein Supercharger im Plan, erster Stopp bis 98 % – ausschließlich synthetische Daten
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { planStops, STATUS, HIGH_SOC_MIN, STOP_OVERHEAD_MIN } from '../app/js/core.js';
import { planRoute, superchargerHint } from '../app/js/planner.js';
import { scHintHtml } from '../app/js/tripview.js';

const car = { capacityKWh: 57.5, consumption: 18, socPct: 80, targetPct: 20, reservePct: 20, minStopPct: 15, maxChargePct: 90, acMaxKw: 11, dcMaxKw: 170, energyKWh: 40, massKg: 1900, optMode: 'balanced', optChosen: true };
const mk = (id, km, price, x = {}) => ({ st: { id, op: x.op || 'Netz ' + id, name: 'Station ' + id, lat: 50, lon: 10 + km / 70, maxKw: x.kw ?? 250, groups: [{ cur: 'dc', kw: x.kw ?? 250 }], isTesla: !!x.tesla }, points: x.pt ?? 8, cur: 'dc', kmAlong: km, detourKm: x.det ?? 0.5, detourDir: true, offRoute: false, offers: [], payOk: true, useOk: true, access: { cls: 'public' }, offer: { kind: 'adhoc', energy: price, session: 0, minute: null, status: STATUS.OK, payOk: true, use: 'ja' }, cost: { total: price * 40, minutes: 25 } });
const sc = (id, km, price, x = {}) => { const c = mk(id, km, price, { ...x, op: 'Tesla', tesla: true }), o = { ...c.offer, kind: 'tesla', status: STATUS.HINT, aged: true, agedDays: 15 }; return { ...c, offer: null, cost: null, saved: x.leer ? null : o, savedCost: { total: price * 40, minutes: 25 } }; };
const res = (cands, x = {}) => ({ mode: 'route', routeKm: 400, routeMin: 240, cands, trip: { noStop: false }, when: new Date('2026-12-25T08:00:00+01:00'), sources: [], ...x });
const S = x => ({ car: { ...car, ...x?.car }, trip: { saved: true, ...x?.trip }, pref: {}, rt: {}, profile: { tesla: true, ...x?.profile }, filt: x?.filt || {}, tariffMode: x?.tariffMode || 'all' });
const over = p => p.stops.filter(s => s.departPct > 90.5);
const dur = p => p.minutes + p.stops.reduce((a, s) => a + STOP_OVERHEAD_MIN + s.c.detourKm / 1.2, 0);

test('Ladegrenze: über 90 % nur ohne anderen Plan oder bei echtem Zeitgewinn – über viele Strecken', () => {
  let r = 7, n = 0, hoch = 0; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  for (let t = 0; t < 150; t++) {
    const km = 300 + rnd() * 500, l = Array.from({ length: 24 }, (_, i) => mk('s' + i, 10 + rnd() * (km - 20), 0.3 + rnd() * 0.55, { kw: rnd() < 0.3 ? 100 : 250 }));
    const c = { ...car, socPct: 40 + rnd() * 60, optMode: ['balanced', 'comfort'][t % 2] }, p = planStops(l, c, km), g = planStops(l, c, km, { noAlt: true });
    if (p.infeasible) continue; n++; if (!over(p).length) continue; hoch++;
    if (!g.infeasible) assert.ok(dur(g) - dur(p) >= HIGH_SOC_MIN - 1e-6, `Fall ${t}: ${over(p).map(s => Math.round(s.departPct))} % ohne Zeitgewinn`);
  }
  assert.ok(n > 100, 'genügend Fälle'); assert.ok(hoch < n * 0.2, `${hoch} von ${n} über der Ladegrenze`);
});
test('Praxisfall nachgestellt: günstige eigene Ladekarte am ersten Stopp führt nicht mehr zu 98 %', () => {
  const p = planStops([mk('KARTE', 60, 0.52, { kw: 300 }), mk('B', 240, 0.78), mk('C', 330, 0.75), mk('D', 500, 0.75)], { ...car, socPct: 55, optMode: 'comfort' }, 620);
  assert.ok(!p.infeasible); assert.ok(p.stops[0].departPct <= 90.5, `${Math.round(p.stops[0].departPct)} %`);
});
test('Ohne anderen Plan bleibt Laden über 90 % möglich', () => {
  const p = planStops([mk('A', 100, 0.5)], { ...car, socPct: 60 }, 338); assert.ok(!p.infeasible); assert.ok(p.stops[0].departPct > 90.5);
});
test('Gespeicherte Tesla-Preise: Supercharger steht im Plan, wenn er günstiger ist; dann kein Hinweis', () => {
  const r = planRoute(res([sc('SC', 200, 0.44), mk('X', 202, 0.75)]), S()); assert.equal(r.plan.stops[0].c.st.id, 'SC'); assert.equal(superchargerHint(r, S()), null);
});
test('Supercharger werden nie stillschweigend ausgeschlossen: Grund und Abhilfe je Ursache', () => {
  const L = () => [sc('SC', 200, 0.44), mk('X', 202, 0.75)], leer = () => [sc('SC', 200, 0.44, { leer: true }), mk('X', 202, 0.75)];
  const t = (s, l = L(), x = {}) => { const st = S(s), r = planRoute(res(l, x), st); return superchargerHint(r, st); };
  assert.equal(t({ trip: { saved: false } }).code, 'gespeichert'); assert.ok(t({ trip: { saved: false } }).act);
  assert.equal(t({ profile: { tesla: false } }, leer()).code, 'konto');
  assert.equal(t({ filt: { term: true } }, L(), { base: L(), cands: [L()[1]] }).code, 'terminal');
  assert.equal(t({ tariffMode: 'mine' }, L(), { base: L(), cands: [L()[1]] }).code, 'karten');
  assert.equal(t({ car: { optMode: 'confirmed' } }).code, 'bestaetigt');
  assert.equal(t({}, [L()[1]], { sources: [{ name: 'Kilowatt Index (Tesla-Preise)', ok: false, info: '' }] }).code, 'daten');
  assert.equal(t({}, leer()).code, 'preis'); assert.equal(t({}, leer()).act, null);
  assert.equal(t({ car: { minKw: 300 } }, [L()[1]]).code, 'leistung'); assert.equal(t({}, [L()[1]]), null);
  const st = S({ trip: { saved: false } }), h = scHintHtml(planRoute(res(L()), st), st); assert.match(h, /role="status"/); assert.match(h, /data-tp-sc="gespeichert"/);
});
test('Filter „Stationen ohne Preis ausblenden“ behält Supercharger mit gespeichertem Preis; Umweg für bis zu 5 je Abschnitt gemessen', () => {
  const a = fs.readFileSync(new URL('../app/js/app.js', import.meta.url), 'utf8');
  assert.match(a, /!S\.filt\.grey \|\| c\.offer \|\| \(c\.saved && S\.trip\?\.saved !== false\)/); assert.match(a, /!x\.offer && x\.st\.maxKw >= 150\)\.slice\(0, 5\)/);
});
test('Ladeprofil steht in der Routenplanung (nicht nur in den Einstellungen) und nutzt das gespeicherte Feld', () => {
  const c = fs.readFileSync(new URL('../prototype/cockpit.js', import.meta.url), 'utf8');
  assert.match(c, /form\.insertBefore\(pr, \$\('#go'\)\)/); for (const m of ['auto', 'price', 'balanced', 'comfort']) assert.ok(c.includes(`['${m}', '`)); assert.match(c, /dispatchEvent\(new Event\('change'/);
});
test('Umwegmessung: Messpunkt liegt exakt auf der Fahrbahn (auch in Kurven) und trägt die Fahrtrichtung, zurück gegenläufig', async () => {
  const { exactRoute, routeProfile, pointAtKm, haversine } = await import('../app/js/core.js');
  const coords = Array.from({ length: 400 }, (_, i) => { const w = i / 400 * Math.PI; return [11 + 0.02 * Math.cos(w * 6) + i * 1e-4, 48 + 0.02 * Math.sin(w * 6)]; }), at = exactRoute(coords), prof = routeProfile(coords);
  const off = p => Math.min(...coords.slice(1).map((c, i) => { const a = coords[i], f = Math.cos(48 * Math.PI / 180), x = [(c[0] - a[0]) * f, c[1] - a[1]], y = [(p.lon - a[0]) * f, p.lat - a[1]], t = Math.max(0, Math.min(1, (x[0] * y[0] + x[1] * y[1]) / (x[0] ** 2 + x[1] ** 2))); return Math.hypot(y[0] - t * x[0], y[1] - t * x[1]) * 111320; }));
  let grob = 0; for (let k = 0.3; k < prof.km; k += 0.7) { assert.ok(off(at(k)) < 1, `km ${k}: ${off(at(k))} m`); grob = Math.max(grob, off(pointAtKm(prof, k))); const v = at(k).brg, r = at(k, true).brg; assert.equal((v + 180) % 360, r); }
  assert.ok(grob > 10, `vereinfachter Verlauf wich bis ${Math.round(grob)} m ab (Gegenfahrbahn ab ≈ 10 m)`); assert.equal(exactRoute([[11, 48], [11, 48.1]])(5).brg, 0); assert.equal(exactRoute([[11, 48], [11.1, 48]])(3).brg, 90); assert.ok(haversine(at(0), { lat: coords[0][1], lon: coords[0][0] }) < 1e-6);
});
test('Umwegmessung: Fahrtrichtung geht an den Dienst; lehnt er sie ab, folgt derselbe Abruf ohne Richtung', async () => {
  const { detoursDir } = await import('../app/js/data.js'), f0 = globalThis.fetch, urls = [], it = [{ a: { lat: 48, lon: 11, brg: 90 }, b: { lat: 48, lon: 11.1, brg: 95 }, st: { lat: 48.001, lon: 11.05 }, baseKm: 6 }];
  const mk = strict => async u => { urls.push(String(u)); const bad = strict && /bearings/.test(u); return { ok: !bad, status: bad ? 400 : 200, json: async () => ({ distances: [[5000, 9], [9, 3000]] }) }; };
  try { globalThis.fetch = mk(false); assert.deepEqual(await detoursDir(it), [2]); assert.ok(urls.some(u => /bearings=90,45;;95,45$/.test(u) && /sources=0;1&destinations=1;2/.test(u)), urls.join(' ')); // 3.9.1: Hinweg (A → Station) und Rückweg (Station → B) in einer Abfrage, beide mit Fahrtrichtung
    urls.length = 0; globalThis.fetch = mk(true); assert.deepEqual(await detoursDir(it), [2]); assert.ok(urls.some(u => !/bearings/.test(u))); urls.length = 0; const l = Array.from({ length: 70 }, () => it[0]); await detoursDir(l); assert.ok(urls.length >= 3 && urls.every(u => u.split('driving/')[1].split('?')[0].split(';').length <= 100), 'höchstens 100 Punkte je Abfrage'); } finally { globalThis.fetch = f0; }
});
