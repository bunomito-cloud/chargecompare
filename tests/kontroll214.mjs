// 2.14 Kontrollfälle Stationsdaten (Preis, Quelle, Stand, MwSt., Zugang, Betrieb) – Ausgabe tests/artifacts/kontroll214.json
import { launch, open, searchPlace, OUT } from './e2e-lib.mjs';
import fs from 'node:fs';
const CASES = [['Nürnberg', /Sigmundstr\S*\s+105\b/i, 'reev Sigmundstraße 105'], ['Nürnberg', /Sigmundstr\S*\s+147\b/i, 'reev Sigmundstraße 147'], ['Nürnberg', 'GEO:49.4529,11.0142,shell', 'Shell Sigmundstraße 104 (nur OSM, ohne Adresse)'],
  ['Nürnberg', /Rothenburger Str\S*\s+453\b/i, 'N-ERGIE Rothenburger Straße 453'], ['Frensdorf', /Kaulberg/i, 'Rathaus Frensdorf Kaulberg 1']];
const { ctx, page } = await launch('/tmp/claude-0/s/469257935097/scratchpad/prof-k214-' + Date.now());
await open(page);
await page.evaluate(() => { const S = window.CC.settings(); S.ocmKey = 'proxy-injected'; S.car.current = 'any'; S.car.minKw = 0; S.car.radiusKm = 10; S.contracts = { ewego: 'card', nergie: 'strom' }; Object.assign(S.profile, { tesla: true, visa: true, mastercard: true, girocard: true, applepay: true }); localStorage.setItem('cc2.settings', JSON.stringify(S)); });
await open(page);
const out = []; let lastPlace = null;
for (const [place, re, label] of CASES) {
  if (place !== lastPlace) { await searchPlace(page, place); lastPlace = place; }
  const r = await page.evaluate(src => { const geo = src[0] === 'GEO' ? src[1].slice(4).split(',') : null; const re = geo ? null : new RegExp(src[0], src[1]); return window.CC.state().cands.filter(c => geo ? new RegExp(geo[2], 'i').test(c.st.op || '') && Math.abs(c.st.lat - +geo[0]) < 0.002 && Math.abs(c.st.lon - +geo[1]) < 0.003 : re.test(c.st.addr || '')).map(c => ({ id: c.st.id, src: c.st.src, op: c.st.op, addr: c.st.addr, access: c.st.access, groups: c.st.groups.map(g => `${g.cur}${g.kw ?? '?'}×${g.n}`).join(' '),
    best: c.offer ? { p: c.offer.energy, hi: c.offer.energyHi, status: c.offer.status, label: c.offer.label, source: c.offer.source, updated: c.offer.updated, vat: c.offer.vatIncl, kind: c.offer.kind, mine: !!c.offer.mine } : null,
    offers: c.offers.map(o => ({ p: o.energy, status: o.status, kind: o.kind, src: o.source, upd: o.updated, vat: o.vatIncl, prov: o.provider })), betrieb: c.avail?.betrieb, xck: c.st.xcheck || null })); }, typeof re === 'string' ? ['GEO', re] : [re.source, re.flags]);
  out.push({ label, found: r }); console.log('==', label, r.length ? '' : '– nicht gefunden');
  for (const x of r) console.log(`  ${x.src} ${x.op} | ${x.groups} | best ${x.best ? x.best.p + (x.best.hi ? '–' + x.best.hi : '') + ' ' + x.best.status + ' ' + x.best.kind + ' ' + x.best.source + ' ' + (x.best.updated || '').slice(0, 10) + ' MwSt ' + x.best.vat : '–'} | offers ${x.offers.map(o => (o.p ?? '?') + '/' + o.status + '/' + o.kind + '/' + (o.src || '').slice(0, 25)).join('; ')} | ${x.betrieb}`);
}
fs.writeFileSync(`${OUT}kontroll214.json`, JSON.stringify(out, null, 1));
await ctx.close();
