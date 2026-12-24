// TECH 02 – Ergebnisparität (Browser, Emulation): canonicalResult ↔ Kern (res.recs) ↔ Standardoberfläche (Empfehlungen, Liste) ↔ Karte (Marker) ↔ Cockpit (Instrument, Tickets, Detail, Ladeplan) ↔ Sprachzusammenfassung.
// Aufruf: PROTO_URL=http://127.0.0.1:<port>/prototype/ node tests/tech302-e2e.mjs   (Server im Repository-Wurzelverzeichnis)
import { chromium, devices } from '/opt/node-tools/node_modules/playwright/index.mjs';
import fs from 'node:fs';
const U = process.env.PROTO_URL || 'http://127.0.0.1:8770/prototype/';
const OUT = new URL('./artifacts/', import.meta.url).pathname; fs.mkdirSync(OUT, { recursive: true });
const res = [], ok = (n, c, d = '') => { res.push({ n, ok: !!c, d }); console.log(c ? 'OK  ' : 'FEHL', n, d); };
const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: '127.0.0.1,localhost' } : undefined;
const b = await chromium.launch({ proxy }); const errs = [];
const ctx = await b.newContext({ ...devices['iPhone 13'], locale: 'de-DE', timezoneId: 'Europe/Berlin' }), p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
await p.goto(U); await p.waitForFunction(() => window.CC); await p.evaluate(() => { const s = window.CC.settings(); s.ocmKey = 'proxy-injected'; localStorage.setItem('cc2.settings', JSON.stringify(s)); });
await p.goto(U); await p.waitForFunction(() => document.querySelector('#ccx'));
async function search(route) {
  await p.waitForFunction(() => !document.querySelector('#go').disabled, null, { timeout: 240000 });
  await p.evaluate(r => { const set = (id, v) => { document.getElementById(id).value = v; }; document.querySelector(`#search .seg button[data-mode=${r ? 'route' : 'place'}]`).click(); set('current', r ? 'dc' : 'any'); set('minKw', r ? '50' : '0'); set('energy', '40'); set('when', '2026-12-18T10:00'); set('radius', '15'); set('corridor', '5'); set('soc', r ? '25' : ''); set('socR', r ? '25' : ''); if (r) { set('from', 'Nürnberg'); set('to', 'München'); } else set('place', 'Nürnberg'); }, route);
  const r0 = await p.evaluate(() => window.CC.runs); await p.evaluate(() => document.querySelector('#search').requestSubmit()); await p.waitForTimeout(200);
  const busy = await p.evaluate(() => ({ stale: window.CC.result?.stale, items: window.CC.result?.items?.length, hero: !!document.querySelector('.ccx-hero'), sum: document.querySelector('#summary')?.textContent || '' }));
  await p.waitForFunction(n => window.CC.runs > n && !document.querySelector('#go').disabled, r0, { timeout: 240000 }); await p.waitForTimeout(3000); return busy;
}
const n2 = v => v.toFixed(2).replace('.', ',');
// ---------- Ortssuche ----------
const busy = await search(false);
ok('Stale: während der Berechnung ist das Ergebnis markiert/leer, Cockpit zeigt kein altes Instrument, Standardoberfläche nennt Ungültigkeit', busy.stale === true && busy.items === 0 && /nicht mehr gültig|läuft/.test(busy.sum), JSON.stringify({ stale: busy.stale, items: busy.items, hero: busy.hero }));
const d = await p.evaluate(async () => {
  const r = window.CC.result, st = window.CC.state(), S = window.CC.settings(), sm = await import('/app/js/summary.js'), cx = await import('/app/js/context.js');
  const ids = r.items.map(x => x.stationId), ds = sm.decisionSummary(st, S);
  const rec = [...document.querySelectorAll('#recs article.rec')].map(a => ({ id: a.dataset.id, txt: a.textContent })), list = [...document.querySelectorAll('li.st')].map(l => l.dataset.id);
  const mk = window.CC.markerInfo().filter(m => /pmrec/.test(m.html)).map(m => m.id);
  const hero = document.querySelector('.ccx-hero'), alts = [...document.querySelectorAll('.ccx-alt[data-id]')].map(a => a.dataset.id), qcls = e => e && [...e.classList].find(k => ['ok', 'own', 'hint', 'cap', 'old', 'unk'].includes(k));
  const ctxo = cx.buildContext(r, S), errs = cx.validateContext(ctxo);
  return { stale: r.stale, order: JSON.stringify(r.items.map(x => x.role)) === JSON.stringify(st.recs.map(x => x.key)), idsEq: JSON.stringify(ids) === JSON.stringify(st.recs.map(x => x.c.st.id)), n: r.items.length, ids, totals: r.items.map(x => x.totalEUR), q: r.items.map(x => x.priceQuality), recIds: rec.map(x => x.id), recTxt: rec.map(x => x.txt), list, mk, heroId: hero?.dataset.id, heroTotal: hero?.querySelector('.ccx-total')?.textContent, heroQ: qcls(hero?.querySelector('.ccx-q')), alts, vPrimary: ds.decision.primary?.stationId ?? null, vTotal: ds.decision.primary?.totalEUR ?? null, primaryRef: r.primaryRef, primaryId: r.items.find(x => x.ref === r.primaryRef)?.stationId ?? null, primaryTotal: r.items.find(x => x.ref === r.primaryRef)?.totalEUR ?? null, ctxErr: errs, ctxItems: ctxo.items.length, ctxPersonal: ctxo.personal };
});
ok('Kanon ↔ Kern: Reihenfolge, Rollen und Stations-IDs identisch zu res.recs', d.stale === false && d.order && d.idsEq && d.n >= 3, JSON.stringify({ n: d.n }));
ok('Standardoberfläche – Empfehlungskarten: gleiche Stationen in gleicher Reihenfolge, Gesamtkosten identisch dargestellt', JSON.stringify(d.recIds) === JSON.stringify(d.ids) && d.recTxt.every((t, i) => t.includes(n2(d.totals[i]))), JSON.stringify({ rec: d.recIds.length }));
ok('Standardoberfläche – Stationsliste enthält jede empfohlene Station', d.ids.every(id => d.list.includes(id)), `${d.list.length} Listeneinträge`);
ok('Karte: Empfehlungsmarken = empfohlene Stationen (gleiche IDs)', JSON.stringify([...d.mk].sort()) === JSON.stringify([...d.ids].sort()), JSON.stringify({ marker: d.mk.length }));
ok('Cockpit – Instrument: Station, Gesamtkosten und Preisqualität identisch zum Kanon (erste Empfehlung)', d.heroId === d.ids[0] && d.heroTotal.replace(/[^\d,]/g, '') === n2(d.totals[0]) && d.heroQ === d.q[0], JSON.stringify({ hero: d.heroTotal, q: d.heroQ }));
ok('Cockpit – Tickets: nur kanonische Stationen in kanonischer Reihenfolge (die „nächstgelegene Option“ darf zusätzlich erscheinen)', JSON.stringify(d.alts.filter(id => d.ids.includes(id))) === JSON.stringify(d.ids.slice(1).filter(id => d.alts.includes(id))) && d.alts.filter(id => d.ids.includes(id)).length >= 1, JSON.stringify({ alts: d.alts.length }));
ok('Sprachzusammenfassung/Faktenbasis: Hauptempfehlung und Gesamtkosten wie Kanon', d.vPrimary === d.primaryId && d.vTotal === d.primaryTotal, JSON.stringify({ id: d.primaryId }));
ok('Context-Builder auf dem echten Ergebnis: valide, nur Whitelist, keine persönlichen Daten ohne Opt-in', d.ctxErr.length === 0 && d.ctxItems === d.n && d.ctxPersonal === null, JSON.stringify(d.ctxErr));
// Detail je kanonischer Station (Cockpit)
const det = await p.evaluate(async () => {
  const r = window.CC.result, out = []; document.querySelector('[data-nav=list]').click(); await new Promise(x => setTimeout(x, 400));
  for (const it of r.items.slice(0, 3)) { const row = document.querySelector(`.ccx-row[data-id="${CSS.escape(it.stationId)}"]`); if (!row) { out.push({ id: it.stationId, missing: true }); continue; } row.click(); await new Promise(x => setTimeout(x, 1100));
    const pane = document.querySelector('[data-pane=detail]'), q = pane.querySelector('.ccx-q'); out.push({ id: it.stationId, total: pane.querySelector('.ccx-total')?.textContent.replace(/[^\d,]/g, ''), want: it.totalEUR.toFixed(2).replace('.', ','), q: q && [...q.classList].find(k => ['ok', 'own', 'hint', 'cap', 'old', 'unk'].includes(k)), wantQ: it.priceQuality });
    document.querySelector('[data-back]')?.click(); await new Promise(x => setTimeout(x, 500)); }
  return out;
});
ok('Cockpit – Detail: Gesamtkosten und Preisqualität der ersten drei empfohlenen Stationen identisch zum Kanon', det.length === 3 && det.every(x => !x.missing && x.total === x.want && x.q === x.wantQ), JSON.stringify(det.map(x => [x.id.slice(0, 12), x.total, x.want, x.q, x.wantQ])));
// ---------- Strecke ----------
await search(true);
const rt = await p.evaluate(() => { const r = window.CC.result, st = window.CC.state(), plan = [...document.querySelectorAll('.ccx-jstop .ccx-jname[data-id]')].map(l => l.dataset.id), planItems = r.items.filter(x => /^plan/.test(x.role)); return { status: r.status, mode: r.mode, planIds: plan, canon: planItems.map(x => x.stationId), E: planItems.map(x => x.energyKWh), order: JSON.stringify(r.items.map(x => x.role)) === JSON.stringify(st.recs.map(x => x.key)), dur: planItems.every(x => x.durationIsEstimate === true), recsPlan: st.recs.filter(x => /^plan/.test(x.key)).map(x => x.c.st.id), txt: [...document.querySelectorAll('.ccx-jstop')].map(l => l.textContent), tot: planItems.map(x => x.totalEUR) }; });
ok('Strecke: Reiseinstrument (UX 12): Ladestopps = kanonische Stopps (IDs, Reihenfolge, kWh und Kosten je Stopp), Rollen wie res.recs, Ladezeiten als Schätzung', rt.mode === 'route' && rt.order && JSON.stringify(rt.planIds) === JSON.stringify(rt.canon) && JSON.stringify(rt.canon) === JSON.stringify(rt.recsPlan) && rt.txt.every((t, i) => (rt.E[i] == null || t.includes(`${rt.E[i].toFixed(1).replace('.', ',')} kWh`)) && (rt.tot[i] == null || t.includes(`${rt.tot[i].toFixed(2).replace('.', ',')} €`))) && rt.dur, JSON.stringify({ status: rt.status, ids: [rt.planIds.length, rt.canon.length, rt.recsPlan.length], same: JSON.stringify(rt.planIds) === JSON.stringify(rt.canon), E: rt.E, txt: rt.txt.map(t => t.replace(/\s+/g, ' ').slice(0, 90)), order: rt.order, dur: rt.dur }));
ok('keine Skriptfehler', !errs.length, errs.slice(0, 2).join('|'));
fs.writeFileSync(OUT + 'tech302-e2e.json', JSON.stringify({ at: new Date().toISOString(), proto: U, res }, null, 1));
console.log(res.every(x => x.ok) ? 'ALLE OK' : 'FEHLER: ' + res.filter(x => !x.ok).map(x => x.n).join('; ')); await b.close(); process.exit(res.every(x => x.ok) ? 0 : 1);
