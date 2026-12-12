// Speicher-Abnahme: OCM-Schlüssel und Einstellungen bei zweitem Fenster, Neuladen, Browser-Neustart,
// Versionswechsel (Service-Worker-Update), bewusstem Löschen und nicht beschreibbarem Speicher (privater Modus simuliert).
import { launch, open, OUT, BASE } from './e2e-lib.mjs';
import fs from 'node:fs';

const prof = '/tmp/claude-0/s/469257935097/scratchpad/prof-storage';
fs.rmSync(prof, { recursive: true, force: true });
const tag = BASE.startsWith('https') ? 'live' : 'lokal';
const R = []; const fails = [];
const check = (ok, msg) => { R.push((ok ? 'OK ' : 'FEHLER ') + msg); if (!ok) fails.push(msg); };
const stored = pg => pg.evaluate(() => JSON.parse(localStorage.getItem('cc2.settings') || '{}'));
async function saveKey(pg, key, extra = async () => { }) {
  await pg.click('#btnSettings'); await pg.fill('#sOcm', key); await extra();
  await pg.evaluate(() => document.querySelector('#dlgSettings').close('save')); await pg.waitForTimeout(300);
}
async function search(pg, q) {
  const r0 = await pg.evaluate(() => window.CC.runs);
  await pg.click('.seg button[data-mode=place]'); await pg.fill('#place', q); await pg.click('#go');
  await pg.waitForFunction(n => window.CC.runs > n || /Fehler|nicht gefunden/.test(document.querySelector('#status').textContent), r0, { timeout: 120000 });
}

let { ctx, page: A } = await launch(prof);
await open(A);
const B = await ctx.newPage(); await open(B);
await saveKey(B, 'TESTKEY-123', async () => { await B.fill('#sCap', '55'); });
await B.locator('details.opts').evaluate(d => d.open = true); await B.fill('#soc', '42'); await search(B, '90402 Nürnberg');
check((await stored(B)).ocmKey === 'TESTKEY-123', 'Schlüssel gespeichert');
// 1. älteres zweites Fenster sucht -> darf den Schlüssel nicht löschen und soll ihn übernehmen
await search(A, '91054 Erlangen');
check((await stored(A)).ocmKey === 'TESTKEY-123', 'zweites, älteres Fenster: Schlüssel bleibt nach Suche erhalten');
check(await A.evaluate(() => window.CC.settings().ocmKey) === 'TESTKEY-123', 'zweites Fenster übernimmt den Schlüssel ohne Neuladen');
check((await stored(A)).car.capacityKWh === 55, 'zweites Fenster überschreibt geänderte Fahrzeugdaten nicht');
await A.close();
// 2. Neuladen
await B.reload({ waitUntil: 'domcontentloaded' }); await B.waitForFunction(() => window.CC);
check(await B.evaluate(() => window.CC.settings().ocmKey) === 'TESTKEY-123', 'nach Neuladen vorhanden');
// 3. Browser-Neustart
await ctx.close();
({ ctx, page: A } = await launch(prof));
await open(A);
const s3 = await A.evaluate(() => window.CC.settings());
check(s3.ocmKey === 'TESTKEY-123' && s3.car.capacityKWh === 55 && s3.car.socPct == null, `nach Browser-Neustart: Schlüssel, Kapazität 55 und die Eingaben der letzten Suche (Akku leer, Erlangen) erhalten (${s3.ocmKey}, ${s3.car.capacityKWh}, ${s3.car.socPct})`);
// 4. Versionswechsel: alte Shell-Caches werden gelöscht, localStorage bleibt
if (BASE.startsWith('https') || true) {
  await A.evaluate(async () => { await caches.open('cc2-shell-v1.0'); });
  await A.evaluate(async () => { const r = await navigator.serviceWorker?.getRegistration(); await r?.update(); });
  await A.reload({ waitUntil: 'domcontentloaded' }); await A.waitForFunction(() => window.CC); await A.waitForTimeout(800);
  check(await A.evaluate(() => window.CC.settings().ocmKey) === 'TESTKEY-123', 'nach Service-Worker-Update/Neuladen: Schlüssel erhalten');
}
// 5. Speicherhinweis in den Einstellungen
await A.click('#btnSettings'); await A.waitForTimeout(400);
const hint = await A.textContent('#sStore');
check(/Safari|Home-Bildschirm/.test(hint), `Speicherhinweis: „${hint}“`);
await A.evaluate(() => document.querySelector('#dlgSettings').close('cancel'));
// 6. bewusstes Löschen bleibt gelöscht (auch gegen ein älteres Fenster mit Schlüssel)
const C = await ctx.newPage(); await open(C);
await saveKey(A, '');
await search(C, '90402 Nürnberg');
check(!(await stored(C)).ocmKey, 'bewusst gelöschter Schlüssel wird von einem älteren Fenster nicht wiederhergestellt');
await saveKey(A, 'TESTKEY-123');
// 7. Sicherung ohne Schlüssel
await A.click('#btnSettings'); await A.click('#exportBtn'); await A.waitForTimeout(200);
check(!(await A.inputValue('#backup')).includes('TESTKEY'), 'Sicherung enthält den Schlüssel nicht');
await A.evaluate(() => document.querySelector('#dlgSettings').close('cancel'));
await ctx.close();
// 8. nicht beschreibbarer Speicher (wie privater Modus/voll): verständliche Meldung
({ ctx, page: A } = await launch(prof + '-ro'));
await A.addInitScript(() => { const o = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (String(k).startsWith('cc2.')) throw new DOMException('QuotaExceededError', 'QuotaExceededError'); return o.call(this, k, v); }; });
await open(A);
await saveKey(A, 'X');
const st = await A.textContent('#status');
check(/nicht dauerhaft gespeichert/.test(st), `nicht beschreibbarer Speicher erkannt: „${st.slice(0, 90)}…“`);
await A.click('#btnSettings'); await A.waitForTimeout(400);
check(/Speichern nicht möglich/.test(await A.textContent('#sStore')), 'Einstellungen zeigen „Speichern nicht möglich“');
await ctx.close();

fs.writeFileSync(`${OUT}storage-${tag}.json`, JSON.stringify({ R, fails }, null, 1));
R.forEach(x => console.log(x)); console.log(fails.length ? `FEHLER: ${fails.length}` : 'ALLE OK');
