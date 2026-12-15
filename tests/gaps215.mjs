// 2.15 Ursachenanalyse fehlender Preise: je Ort Stationen ohne bewerteten Preis nach Betreiber, Quelle, Land, veraltetem Preis, Ursache
import { launch, open, searchPlace, OUT } from './e2e-lib.mjs';
import fs from 'node:fs';
const PLACES = (process.env.PLACES || 'Innsbruck;Bozen;Udine;Mestre;Villach;Salzburg;Brenner;Ljubljana;Zagreb;Zürich').split(';');
const { ctx, page } = await launch('/tmp/claude-0/s/469257935097/scratchpad/prof-gaps-' + Date.now());
await open(page);
await page.evaluate(() => { const S = window.CC.settings(); S.ocmKey = 'proxy-injected'; S.car.current = 'any'; S.car.minKw = 0; S.car.radiusKm = 10; S.contracts = { ewego: 'card', nergie: 'strom' }; Object.assign(S.profile, { tesla: true, visa: true, mastercard: true, girocard: true, maestro: true, applepay: true }); localStorage.setItem('cc2.settings', JSON.stringify(S)); });
await open(page);
const rows = [];
for (const q of PLACES) {
  await searchPlace(page, q);
  const r = await page.evaluate(() => window.CC.state().cands.map(c => ({ id: c.st.id, lat: c.st.lat, lon: c.st.lon, addr: c.st.addr, op: c.st.op, src: c.st.src, cc: c.st.cc, sup: !!c.st.supplement, kw: c.st.maxKw || null, cur: c.cur, priced: !!c.offer, pclass: c.offer ? (c.offer.status) : null,
    old: c.offers.some(o => o.status === 'VERALTET' && o.energy != null), info: c.offers.filter(o => o.kind === 'info').map(o => o.provider), npoints: c.points, access: (c.st.access || '').slice(0, 60), usage: c.st.usage || null, ocmOp: c.st.ocmOp || null })));
  for (const x of r) rows.push({ q, ...x });
  console.log(q, r.length, 'ohne Preis', r.filter(x => !x.priced).length);
}
fs.writeFileSync(`${OUT}gaps215.json`, JSON.stringify(rows));
await ctx.close();
