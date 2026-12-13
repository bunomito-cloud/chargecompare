// Abnahme 2.1: Tesla-Fahrertarife, Preisrangfolge, Komfortgrenze, Kartenpreise, Filterwechsel, Zahlungsprofil,
// unbekannte Preise, Datenquellenausfall, Datenerhalt – echte Live-Daten, iPhone-13-Emulation.
import { launch, open, summary, OUT } from './e2e-lib.mjs';
import fs from 'node:fs';

const PROFILE = '/tmp/claude-0/s/469257935097/scratchpad/prof-21';
fs.rmSync(PROFILE, { recursive: true, force: true });
let { ctx, page, log } = await launch(PROFILE);
await open(page);
// Bestandsprofil wie auf dem iPhone simulieren: alte Version mit Reserve 15 % und OCM-Schlüssel (Testumgebung injiziert den echten)
await page.evaluate(() => localStorage.setItem('cc2.settings', JSON.stringify({ car: { reservePct: 15, consumption: 16 }, ocmKey: 'proxy-injected', profile: {} })));
await open(page);

const R = {}; const fails = [];
const check = (id, ok, msg) => { (R[id].checks ||= []).push((ok ? 'OK ' : 'FEHLER ') + msg); if (!ok) fails.push(`${id}: ${msg}`); };

async function run(fn) {
  const n0 = await page.evaluate(() => window.CC.runs);
  await fn();
  await page.waitForFunction(n => window.CC.runs > n && !document.querySelector('#go').disabled || /nicht gefunden|Fehler/.test(document.querySelector('#status').textContent), n0, { timeout: 240000 });
  await page.waitForTimeout(300);
}
async function opts(o) {
  await page.locator('details.opts').evaluate(d => d.open = true);
  for (const [k, v] of Object.entries(o)) {
    const el = page.locator(k);
    if (await el.evaluate(e => e.tagName) === 'SELECT') await el.selectOption(String(v)); else await el.fill(String(v));
  }
}
async function place(id, q, o = {}, when) {
  await page.click('.seg button[data-mode=place]');
  await page.fill('#place', q);
  if (when) await page.fill('#when', when);
  await opts(o);
  await run(() => page.click('#go'));
  R[id] = { status: await page.textContent('#status'), summary: await summary(page) };
  return R[id];
}
async function route(id, from, to, vias, o = {}, when) {
  await page.click('.seg button[data-mode=route]');
  await page.fill('#from', from); await page.fill('#to', to);
  await page.evaluate(() => { document.querySelector('#vias').innerHTML = ''; });
  for (const v of vias) { await page.click('#addVia'); await page.locator('.viaIn').last().fill(v); }
  if (when) await page.fill('#when', when);
  await opts(o);
  await run(() => page.click('#go'));
  R[id] = { status: await page.textContent('#status'), summary: await summary(page) };
  return R[id];
}
const st = () => page.evaluate(() => window.CC.state());
async function shot(name) {
  await page.waitForFunction(() => window.CC.tilesReady, null, { timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(700);
  await page.locator('#map').screenshot({ path: `${OUT}21-${name}-map.png` });
}
// Tesla-Stationen eines Ergebnisses
const teslaInfo = () => page.evaluate(() => window.CC.state().cands.filter(c => c.st.isTesla).map(c => ({ name: c.st.name || c.st.op, addr: c.st.addr, src: c.st.src, driver: c.offers.filter(o => o.kind === 'tesla').map(o => ({ e: o.energy, s: o.status, src: o.source })), foreign: c.offers.filter(o => o.kind === 'tesla-adhoc').map(o => o.energy), unknown: c.offers.some(o => o.kind === 'tesla-unknown'), best: c.offer ? { kind: c.offer.kind, e: c.offer.energy } : null })));
const mapInfo = () => page.evaluate(() => {
  const q = s => document.querySelectorAll('#map ' + s).length;
  return { cheap: q('.pm.cheap'), mid: q('.pm.mid'), dear: q('.pm.dear'), rec: q('.pm.pmrec'), old: q('.pm.old'), unkDots: q('.pm.unk.nop'), clusters: q('.pmc') };
});

// 1) Migration: Reserve 15 -> 20, Schlüssel bleibt
R.migration = {};
const set0 = await page.evaluate(() => window.CC.settings());
check('migration', set0.car.reservePct === 20, `Sicherheitsreserve nach Update ${set0.car.reservePct} % (erwartet 20)`);
check('migration', set0.ocmKey === 'proxy-injected', 'vorhandener OCM-Schlüssel erhalten');

// 2) Fürth zu verschiedenen Tageszeiten (Tesla-Fahrertarif + Ranking)
for (const [h, when] of [['02', '2026-12-14T02:00'], ['06', '2026-12-14T06:00'], ['12', '2026-12-14T12:00'], ['21', '2026-12-14T21:00']]) {
  const id = 'fuerth-' + h + 'uhr';
  await place(id, 'Fürth', { '#current': 'dc', '#minKw': 50, '#radius': 15 }, when);
  const t = await teslaInfo(); R[id].tesla = t;
  const se = t.find(x => /Seeacker|EDEKA/i.test((x.addr || '') + x.name));
  check(id, !!se, 'Supercharger Fürth Seeackerstraße gefunden');
  if (se) {
    check(id, se.driver.length && se.driver[0].e != null, `Fahrertarif ${se.driver[0]?.e} €/kWh (${se.driver[0]?.s}, ${se.driver[0]?.src})`);
    check(id, se.best?.kind === 'tesla', 'Rangpreis ist der Fahrertarif, nicht der Fremdfahrzeugpreis');
    check(id, !se.foreign.length || se.foreign[0] !== se.best?.e, `Fremdfahrzeugpreis ${se.foreign[0]} getrennt`);
  }
  const all = await page.evaluate(() => window.CC.state().cands.filter(c => c.cost).map(c => c.cost.total));
  const recs = R[id].summary.recs;
  check(id, recs[0] && Math.abs(recs[0].total - Math.min(...all)) < 0.01, `Günstigste Empfehlung = Minimum der Gesamtkosten (${recs[0]?.total} €)`);
  if (h === '12' || h === '02') await shot(id);
}

// 3) Orte
for (const q of ['Erlangen', 'Bamberg', 'Schweinfurt', 'München', 'Weiden in der Oberpfalz', 'Innsbruck', 'Bozen']) {
  const id = 'ort-' + q.split(' ')[0];
  await place(id, q, { '#current': 'dc', '#minKw': 50, '#radius': 15 }, '2026-12-14T12:00');
  const s = await st();
  const recs = s.recs; const cheap = recs.find(r => r.key === 'cheap'), fast = recs.find(r => r.key === 'fast');
  if (fast && cheap) {
    const lim = (await page.evaluate(() => window.CC.settings().car.comfortPct)) / 100;
    const tf = c => c.cost.minutes + (c.detourKm || 0) / 1.2;
    check(id, fast.c.cost.total <= cheap.c.cost.total * (1 + lim) + 1e-9, `Bequemste ${fast.c.cost.total.toFixed(2)} € ≤ Komfortgrenze (${(cheap.c.cost.total * (1 + lim)).toFixed(2)} €)`);
    check(id, tf(fast.c) < tf(cheap.c), `Bequemste schneller (${Math.round(tf(fast.c))} < ${Math.round(tf(cheap.c))} min)`);
    const pct = ((fast.c.cost.total - cheap.c.cost.total) / cheap.c.cost.total * 100).toFixed(1).replace('.', ',');
    check(id, fast.why.includes(pct + ' %') || fast.c.cost.total <= cheap.c.cost.total, `Aufpreis im Text korrekt (${pct} %)`);
  } else check(id, true, 'keine „bequemste“ Option nötig (günstigste ist zugleich schnell genug oder nichts im Komfortrahmen)');
  check(id, recs.every(r => r.c.offer && ['BESTÄTIGT', 'HINWEIS'].includes(r.c.offer.status)), 'Empfehlungen nur mit aktuellen Preisen');
  check(id, recs.every(r => !r.c.st.isTesla || r.c.offer.kind === 'tesla'), 'Tesla-Empfehlungen nur mit Fahrertarif');
  R[id].tesla = await teslaInfo(); R[id].map = await mapInfo();
  check(id, R[id].map.cheap + R[id].map.mid + R[id].map.dear + R[id].map.rec + R[id].map.clusters > 0 || !s.cands.some(c => c.offer), `Preise auf der Karte: ${JSON.stringify(R[id].map)}`);
  if (['Bozen', 'München', 'Innsbruck'].includes(q)) await shot(id);
}

// 4) AC-Suche 90431 Nürnberg + Filterwechsel synchron
{
  const id = 'ac-90431';
  await place(id, '90431', { '#current': 'ac', '#radius': 5 }, '2026-12-14T12:00');
  const sum = await page.textContent('#optSummary'), verdict = await page.textContent('#verdict');
  const s = await st();
  check(id, /AC/.test(sum) && !/DC/.test(sum), `Suchübersicht: „${sum.trim()}“`);
  check(id, /AC/.test(verdict) && !/DC ≥/.test(verdict), 'Urteil nennt AC');
  check(id, s.cands.every(c => c.groups.every(g => g.cur === 'ac') || (c.unsure && c.st.supplement)), `alle ${s.cands.length} Ergebnisse AC (${s.cands.filter(c => c.unsure).length} ergänzte mit unbekannter Stromart gekennzeichnet)`);
  check(id, s.cands.every(c => c.cur === 'ac'), 'Kosten mit AC-Ladeleistung (max. 11 kW) gerechnet');
  await shot(id);
  // Filterwechsel AC -> DC ohne erneutes Tippen auf „berechnen“
  await page.locator('details.opts').evaluate(d => d.open = true);
  await run(() => page.locator('#current').selectOption('dc'));
  const sum2 = await page.textContent('#optSummary'); const s2 = await st();
  R[id].switch = { summary: sum2, stations: s2.cands.length, cur: [...new Set(s2.cands.map(c => c.cur))] };
  check(id, /DC ≥ 50 kW/.test(sum2) && s2.cands.every(c => c.groups.some(g => g.cur === 'dc') || (c.unsure && c.st.supplement)), `nach Wechsel automatisch neu berechnet: „${sum2.trim()}“, ${s2.cands.length} DC-Stationen`);
}

// 5) Strecken
{
  const id = 'strecke-Nbg-Muc';
  await route(id, 'Nürnberg', 'München', [], { '#soc': 35, '#current': 'dc', '#minKw': 50 }, '2026-12-14T07:00');
  const s = await st();
  check(id, !!s.plan && !s.plan.infeasible, `Ladeplan mit ${s.plan?.stops.length} Stopp(s)`);
  for (const p of s.plan?.stops || []) check(id, p.arrivePct >= 10, `Stopp km ${Math.round(p.c.kmAlong)}: Ankunft ${Math.round(p.arrivePct)} % ≥ 10 % (erreichbar), Preis zur Ankunft ${new Date(p.c.eta).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}`);
  for (const r of s.recs.filter(r => ['alt', 'backup'].includes(r.key))) check(id, r.c.socArrive >= 10, `${r.label}: erreichbar mit ${Math.round(r.c.socArrive)} %`);
  check(id, s.trip && s.trip.arrivePct != null, `Reserve-Einstellung ${s.trip ? (await page.evaluate(() => window.CC.settings().car.reservePct)) : '-'} %`);
  await shot(id);
}
{
  const id = 'strecke-Nbg-Venedig';
  await route(id, 'Nürnberg', 'Venedig', ['Brennerpass'], { '#soc': 80, '#current': 'dc', '#minKw': 50 }, '2026-12-14T08:00');
  const s = await st();
  check(id, !!s.plan && !s.plan.infeasible, `Ladeplan ${s.plan?.stops.map(p => 'km ' + Math.round(p.c.kmAlong) + ' ' + (p.c.offer.label) + ' ' + p.c.offer.energy.toFixed(2)).join(' | ')}`);
  for (const p of s.plan?.stops || []) check(id, p.arrivePct >= 10, `Stopp km ${Math.round(p.c.kmAlong)} erreichbar (${Math.round(p.arrivePct)} %)`);
  for (const r of s.recs.filter(r => ['alt', 'backup'].includes(r.key))) check(id, r.c.socArrive >= 10, `${r.label}: erreichbar mit ${Math.round(r.c.socArrive)} %`);
  const tes = s.cands.filter(c => c.st.isTesla);
  R[id].teslaAlong = { total: tes.length, withDriver: tes.filter(c => c.offer?.kind === 'tesla').length, byCc: Object.entries(tes.reduce((a, c) => { const k = c.st.cc || '?'; a[k] = (a[k] || 0) + (c.offer?.kind === 'tesla' ? 1 : 0); return a; }, {})) };
  check(id, tes.filter(c => c.offer?.kind === 'tesla').length > 0, `Supercharger entlang der Route mit Fahrertarif: ${R[id].teslaAlong.withDriver}/${tes.length}`);
  await shot(id);
}

// 6) Zahlungsprofil: nur Tesla-Konto
{
  const id = 'zahlung-nur-tesla';
  await page.evaluate(() => { const S = window.CC.settings(); Object.keys(S.profile).forEach(k => S.profile[k] = k === 'tesla'); localStorage.setItem('cc2.settings', JSON.stringify(S)); });
  await open(page);
  await place(id, 'Nürnberg', { '#current': 'dc', '#minKw': 50, '#radius': 15 }, '2026-12-14T12:00');
  const s = await st();
  check(id, s.recs.length > 0 && s.recs.every(r => r.c.offer.kind === 'tesla'), `nur Tesla-Fahrertarife empfohlen (${s.recs.length})`);
  await page.evaluate(() => { const S = window.CC.settings(); Object.keys(S.profile).forEach(k => S.profile[k] = k !== 'rfid'); localStorage.setItem('cc2.settings', JSON.stringify(S)); });
  await open(page);
}

// 7) Datenquellenausfall: AFIR-Quelle blockiert
{
  const id = 'ausfall-afir';
  await page.route('**/uekala.github.io/**', r => r.abort());
  await page.evaluate(() => caches?.keys().then(k => k.forEach(x => caches.delete(x))));
  await open(page);
  await place(id, 'Fürth', { '#current': 'dc', '#minKw': 50, '#radius': 15 }, '2026-12-14T12:00');
  const s = await st();
  check(id, s.sources.some(x => !x.ok && /AFIR/.test(x.name)), 'Ausfall wird als Quellenfehler angezeigt');
  check(id, s.cands.length > 0, `App arbeitet mit verbleibenden Quellen weiter (${s.cands.length} Stationen, ${s.cands.filter(c => c.offer).length} mit Preis)`);
  await page.unroute('**/uekala.github.io/**');
}

// 8) Export ohne Schlüssel, Datenerhalt nach Neustart
{
  const id = 'datenerhalt';
  R[id] = {};
  await page.evaluate(() => { const S = window.CC.settings(); S.car.comfortPct = 12; S.car.reservePct = 25; localStorage.setItem('cc2.settings', JSON.stringify(S)); });
  const exp = await page.evaluate(async () => (await import('./js/store.js')).exportAll());
  check(id, !/proxy-injected|ocmKey/.test(exp), 'Sicherung enthält keinen API-Schlüssel');
  await ctx.close();
  ({ ctx, page, log } = await launch(PROFILE)); await open(page);
  const S = await page.evaluate(() => window.CC.settings());
  check(id, S.car.comfortPct === 12 && S.car.reservePct === 25 && S.ocmKey === 'proxy-injected', `nach Neustart: Komfortgrenze ${S.car.comfortPct} %, Reserve ${S.car.reservePct} %, Schlüssel vorhanden`);
}
await ctx.close();
R._console = log.filter(l => !/reqfail.*uekala|ERR_FAILED|tile\.openstreetmap/.test(l)).slice(0, 20);
R._fails = fails;
fs.writeFileSync(OUT + 'acceptance21.json', JSON.stringify(R, null, 1));
for (const [k, v] of Object.entries(R)) if (v.checks) console.log(k, '\n  ' + v.checks.join('\n  '));
console.log('FEHLER:', fails.length, fails);
