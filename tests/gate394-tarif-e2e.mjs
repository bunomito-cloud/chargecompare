// Pflichtszenario Betreibertarif (3.9.4): Station ohne amtlichen Preis, Tarif nur mit Vertrag, eigene Direktzahlungs-Ablesung – geprüft am sichtbaren Text.
// node tests/gate394-tarif-e2e.mjs <gebautes app-Verzeichnis> · erfundene Station, Netz abgefangen, Emulation von iPhone und Tesla-Bildschirm
import { chromium, serve, world, open, search, nav, set, report } from './gate390-lib.mjs';
const ROOT = process.argv[2], O = { la: 47.8, lo: 13.04 }, Q = `${O.la}, ${O.lo}`, R = report(), OP = 'Salzburg AG';
const P = [O.la + .002, O.lo];
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME, args: ['--no-sandbox'] } : {});
const run = async (dev, mine) => {
  const srv = await serve(ROOT), w = world({ osm: [[...P, '', OP, 2, '', '', { a: 'yes', dc: 1 }]] });
  const p = await open(b, srv, w, { dev, store: { 'cc2.settings': { v: 4, car: { current: 'dc', minKw: 0, energyKWh: 40, capacityKWh: 60, socPct: 30 }, contracts: mine, filt: { grey: false } } } });
  return { p, end: async () => { R.ok(`${dev}: keine Programmfehler`, !p.err.length, p.err); await p.context().close(); srv.close(); } };
};
const row = p => p.evaluate(() => [...document.querySelectorAll('.ccx-pane.on .ccx-row[data-id]')].find(e => /Salzburg AG/.test(e.innerText))?.innerText.replace(/\s+/g, ' ') || '');
const detail = async p => { await nav(p, 'list'); await p.evaluate(() => [...document.querySelectorAll('.ccx-pane.on .ccx-row[data-id]')].find(e => /Salzburg AG/.test(e.innerText))?.click()); await p.waitForTimeout(700); return (await p.evaluate(() => document.body.innerText)).replace(/\s+/g, ' '); };
await Promise.all(['iPhone', 'Tesla'].flatMap(dev => { const T = t => `${dev}: ${t}`; return [
  (async () => { const { p, end } = await run(dev, {}); await search(p, Q); await nav(p, 'list'); R.ok(T('ohne Vertrag: Station sichtbar, ohne erfundenen Preis'), /Salzburg AG/.test(await row(p)) && !/0,\d\d/.test(await row(p)), await row(p));
    const d = await detail(p); R.ok(T('… nennt den Vertragstarif als Grund'), /Preis nur mit Vertrag: Salzburg AG Stromladen[^.]*EASY 0,58 €\/kWh[^.]*PRO 0,52 €\/kWh/.test(d) && !/Ladeleistung nicht gemeldet/.test(d), d.slice(0, 900)); await end(); })(),
  (async () => { const { p, end } = await run(dev, { salzburgag: 'easy' }); await search(p, Q); await nav(p, 'list'); R.ok(T('mit EASY: 0,58 an der Station'), /0,58/.test(await row(p)), await row(p));
    // eigene Ablesung der Direktzahlung über den normalen Dialog
    await detail(p); await p.evaluate(() => document.querySelector('[data-price]')?.click()); await p.waitForTimeout(500); await set(p, 'pVal', '0.70'); await set(p, 'pKind', 'adhoc'); await p.evaluate(() => document.querySelector('#priceForm button.primary').click()); await p.waitForTimeout(1200);
    const c = await p.evaluate(() => { const c = CC.state().cands.find(c => c.st.op === 'Salzburg AG'); return { best: c.offer?.energy, all: c.offers.filter(o => o.energy != null).map(o => o.energy).sort() }; });
    R.ok(T('… eigene Direktzahlung 0,70 gespeichert, Vertragstarif bleibt maßgeblich'), c.best === .58 && c.all.join() === '0.58,0.7', c);
    await p.evaluate(() => { const e = document.querySelector('#fGrey'); e.checked = true; e.dispatchEvent(new Event('change', { bubbles: true })); }); await search(p, Q); await nav(p, 'list'); R.ok(T('… auch mit „Stationen ohne Preis ausblenden“ sichtbar'), /0,58/.test(await row(p)), await row(p)); await end(); })(),
  // 3.9.6: gemeldet, aber nicht wertbar – der wahre Grund statt „meldet keinen Tarif“
  (async () => { const { p, end } = await run(dev, {}); const g = await p.evaluate(() => { const gap = (offers, st = {}) => CC.priceGap({ st: { op: 'Musterwerke', cc: 'DE', groups: [{ cur: 'ac', kw: 22, r: [0] }], rates: [{}], ...st }, filters: { current: 'ac', minKw: 0 }, offers });
      return [gap([{ energy: 2.5, sanity: 'Arbeitspreis 2,50 €/kWh ungewöhnlich hoch' }]), gap([{ energy: .55, kind: 'tesla-adhoc' }], { isTesla: true }), gap([])]; });
    R.ok(T('Grund bei auffälligem Preis, Fremdfahrzeugpreis und Tarif ohne kWh-Preis'), /auffällig/.test(g[0]) && /Fremdfahrzeuge/.test(g[1]) && /ohne derzeit gültigen Preis je kWh/.test(g[2]), g); await end(); })(),
]; }).map(x => x.catch(e => R.ok('Ablauf ohne Abbruch', false, String(e.message).slice(0, 400)))));
await b.close(); process.exit(R.end());
