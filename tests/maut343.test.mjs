// 3.4.3 Maut: Kurse sind „Fremdwährung je Euro“ (teilen, nicht malnehmen); befreite Abschnitte in Österreich; Vergleichstabelle zeigt den gewählten Plan.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tollModel } from '../app/js/tolls.js';
import { parseToll } from '../app/js/core.js';
const when = new Date('2026-12-28T08:00'), prof = (...p) => { const pts = []; for (let i = 0; i < p.length - 1; i++) for (let k = 0; k < 40; k++) pts.push({ lat: p[i][0] + (p[i + 1][0] - p[i][0]) * k / 40, lon: p[i][1] + (p[i + 1][1] - p[i][1]) * k / 40 }); pts.push({ lat: p.at(-1)[0], lon: p.at(-1)[1] }); return { km: 100, pts }; };
const at = (segs, pf, have = {}) => tollModel({ segments: segs.map(([ref, km, cc = 'AT']) => ({ cc, ref, km })), prof: pf, when, have }).items.find(x => x.key === 'vig-AT');
const lindau = [47.60, 9.75], hb = [47.555, 9.745], dornbirn = [47.425, 9.715], hohenems = [47.375, 9.67], diepoldsau = [47.385, 9.64], goetzis = [47.333, 9.625], feldkirch = [47.25, 9.59], bludenz = [47.155, 9.815];
test('Schweizer Vignette: 40 CHF bei 0,9249 CHF je Euro sind 43,25 €, nicht 37,00 €', () => {
  const x = tollModel({ segments: [{ cc: 'CH', ref: 'A1', km: 100 }], prof: prof(hb, dornbirn), when, fx: { CHF: 0.9249 } }).items[0];
  assert.equal(x.lo.toFixed(2), '43.25'); assert.match(x.why, /40 CHF.*1 EUR = 0,9249 CHF/);
});
test('Eigene Mautangabe in Fremdwährung: 300 CZK sind rund 12 €, nicht über 7.000 €', () => { assert.equal(parseToll('300 CZK', { CZK: 24.493 }).eur.toFixed(2), '12.25'); });
test('A14 nur bis Hohenems: keine Vignette; kurze Fremdkilometer an der Grenze stören nicht', () => {
  const x = at([['A14', 17], ['A96', 3], ['A13', 4]], prof(lindau, hb, dornbirn, hohenems, diepoldsau)); assert.equal(x.hi, 0); assert.match(x.label, /ohne Vignettenpflicht/); assert.match(x.why, /Hohenems/);
});
test('Im Zweifel bleibt die Vignette: Weiterfahrt, anderer Abschnitt, weitere Autobahn', () => {
  assert.ok(at([['A14', 24]], prof(hb, dornbirn, hohenems, goetzis)).lo > 9); assert.ok(at([['A14', 20]], prof(feldkirch, bludenz)).lo > 9); assert.ok(at([['A14', 17], ['A13', 9]], prof(hb, dornbirn, hohenems)).lo > 9); assert.ok(at([['A14', 17], ['S16', 2]], prof(hb, dornbirn, hohenems)).lo > 9); assert.ok(at([['A14', 17], ['S16', 20]], prof(hb, dornbirn, hohenems)).lo > 9);
  assert.ok(at([['A1', 60]], prof([47.783, 12.945], [47.845, 13.04], [47.872, 13.115])).lo > 9); assert.equal(at([['A1', 12], ['A8', 2]], prof([47.783, 12.945], [47.845, 13.04])).hi, 0); assert.equal(at([['A14', 17]], prof(hb, dornbirn, hohenems), { AT: true }).status, 'have');
});
