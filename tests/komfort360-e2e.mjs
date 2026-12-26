// 3.6 im Browser (iPhone- und Tesla-Größe, echte Datenquellen): Wünsche, Favoriten, Zufahrt zur Ladestation, eigene Notiz, Tarifzeitfenster. Orte sind öffentliche Ortsmitten.
import { chromium, devices } from '/opt/node-tools/node_modules/playwright/index.mjs';
const B = process.env.BASE || 'http://127.0.0.1:8772/chargecompare/techtest-0000000000/cockpit/', SHOT = process.env.SHOT || '';
const b = await chromium.launch({ proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: '127.0.0.1,localhost' } : undefined }); let n = 0, good = 0;
const tue = (() => { const d = new Date(); do d.setDate(d.getDate() + 1); while (d.getDay() !== 2 || /-(12-2[4-6]|12-31|01-0[1-6])$/.test(d.toISOString().slice(0, 10))); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })(); // nächster gewöhnlicher Dienstag
const run = async (name, opt, q) => {
  const ok = (t, v, x) => { n++; if (v) good++; console.log(`${v ? 'OK' : 'FEHLER'} ${name}: ${t}${v ? '' : ' · ' + JSON.stringify(x)}`); };
  const c = await b.newContext({ ...opt, locale: 'de-DE', timezoneId: 'Europe/Berlin' }), p = await c.newPage(), errs = []; p.setDefaultTimeout(10000); p.on('pageerror', e => errs.push(e.message));
  const open = async () => { await p.goto(B + q); await p.waitForFunction(() => window.CC && !document.querySelector('#go').disabled, null, { timeout: 30000 }); };
  const idle = async () => { await p.waitForTimeout(500); await p.waitForFunction(() => !document.querySelector('#go').disabled, null, { timeout: 40000 }); await p.waitForTimeout(1200); };
  const search = async (pos, when, cur = 'any') => { await p.evaluate(([pos, when, cur]) => { window.__r0 = CC.result?.runId ?? null; const set = (i, v) => { const e = document.getElementById(i); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); };
      document.querySelector('#search .seg button[data-mode=place]').click(); set('place', pos); set('radius', 15); set('current', cur); set('when', when); if (!document.querySelector('#go').disabled) document.querySelector('#search').requestSubmit(); }, [pos, when, cur]);
    await p.waitForTimeout(400); await p.waitForFunction(w => !document.querySelector('#go').disabled && CC.result && CC.result.runId !== window.__r0 && +new Date(CC.state().when) === +new Date(w), when, { timeout: 40000 }); /* ab 3.7: Ergebnis zur gewünschten Abfahrt */ await p.waitForTimeout(900); };
  const st = () => p.evaluate(() => { const s = CC.state(), k = s.cands.find(c => /kaufland/i.test(c.st.op) && /Ansbach/.test(c.st.addr)); return { recs: s.recs.map(r => ({ k: r.key, l: r.label, op: r.c.st.op, shut: !!r.c.gate?.shut, why: r.why, fav: s.wishInfo(r.c).fav.length })), kauf: k && k.gate, id: k?.st.id, req: CC.settings().comfortReq, pref: CC.settings().pref, when: document.querySelector('#when').value }; });
  await open();
  const bar = await p.evaluate(() => [...document.querySelectorAll('#ccxWants button')].map(e => { const r = e.getBoundingClientRect(), t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return { w: r.width, h: r.height, on: !!t && e.contains(t), over: e.scrollWidth > e.clientWidth + 1, in: r.left >= 0 && r.right <= innerWidth }; }));
  ok('drei Wünsche und Favoriten sofort sichtbar, antippbar (≥ 44 px), ohne Textüberlauf', bar.length === 4 && bar.every(x => x.h >= 44 && x.w >= 40 && x.on && !x.over && x.in), bar);
  await search('91522 Ansbach', `${tue}T14:00`); const tag = await st(); ok('Kaufland Ansbach nachmittags zugänglich (Ladesäulenregister)', tag.kauf?.k === 'open' && /Ladesäulenregister/.test(tag.kauf.text), tag.kauf);
  await search('91522 Ansbach', `${tue}T20:30`); const ab = await st(); ok('… nach 20 Uhr als geschlossen erkannt und nicht empfohlen', ab.kauf?.k === 'closed' && !ab.recs.some(r => r.shut || /kaufland/i.test(r.op)), ab);
  await p.click('[data-want=t]'); await p.click('[data-want=s]'); await p.waitForTimeout(2500); await idle(); const w = await st();
  ok('Mehrfachauswahl wirkt ohne neue Suche; Empfehlung nennt erfüllte Wünsche oder deren Fehlen', w.req.t && w.req.s && !w.req.f && await p.evaluate(() => { const e = document.querySelector('.ccx-fitrow'); return !!e && /WC/.test(e.textContent) && /Zufahrt/.test(e.textContent); }), w.recs[0]);
  if (SHOT) await p.screenshot({ path: `${SHOT}komfort-${name}-wunsch.png` });
  await p.click('[data-favs]'); await p.click('[data-fterm=shops][data-name=Kaufland]'); await p.waitForTimeout(500);
  ok('Favorit mit einem Tipp gesetzt, Ansicht bleibt stehen', /Kaufland/.test((await st()).pref.shops) && await p.evaluate(() => document.querySelector('[data-fterm=shops][data-name=Kaufland]').getAttribute('aria-pressed') === 'true' && document.querySelector('#ccxFavs').getBoundingClientRect().height > 100), null);
  if (SHOT) await p.screenshot({ path: `${SHOT}komfort-${name}-favoriten.png` });
  await open(); const re = await p.evaluate(() => ({ t: document.querySelector('[data-want=t]').getAttribute('aria-pressed'), f: document.querySelector('[data-want=f]').getAttribute('aria-pressed'), s: document.querySelector('[data-want=s]').getAttribute('aria-pressed'), n: document.querySelector('#ccxWants .cnt').textContent }));
  ok('Wünsche und Favoriten nach Neustart erhalten', re.t === 'true' && re.f === 'false' && re.s === 'true' && re.n === '1', re);
  await search('91522 Ansbach', `${tue}T14:00`); await idle(); const fv = await st(); ok('Favorit Kaufland wird tagsüber empfohlen und begründet', fv.recs[0]?.fav > 0 && /Kaufland/.test(fv.recs[0].why), fv.recs[0]);
  await search('91522 Ansbach', `${tue}T20:30`); await idle(); const fz = await st(); ok('Favorit setzt die Schließzeit nicht außer Kraft', fz.kauf?.shut && !fz.recs.some(r => r.shut), fz.recs);
  await p.evaluate(() => document.querySelector('[data-nav=list]').click()); await p.waitForTimeout(500);
  const id = await p.evaluate(() => { const c = CC.state().cands.find(c => !c.gate?.shut && !/kaufland/i.test(c.st.op) && c.gate?.k === 'unk'), e = c && document.querySelector(`.ccx-row[data-id="${CSS.escape(c.st.id)}"]`); e?.click(); return e ? c.st.id : null; }); await p.waitForTimeout(1800);
  const d = await p.evaluate(() => document.querySelector('.ccx-place')?.innerText || ''); ok('Stationsangaben trennen Zufahrt und Umgebung, nennen Grenzen', /Zufahrt zur Ladestation/.test(d) && /Umgebung zur Ankunft/.test(d) && /keine belastbaren Angaben/.test(d), d.slice(0, 200));
  await p.evaluate(() => { document.querySelector('.ccx-note').open = true; }); await p.click('[data-nsave]'); await p.waitForTimeout(900);
  ok('eigene Zugangsnotiz sperrt genau diese Station', await p.evaluate(id => { const s = CC.state(), z = s.cands.filter(c => c.gate?.src === 'own'); return z.some(c => c.st.id === id && c.gate.shut) && z.length <= 4 && /Notiz/.test(document.querySelector('.ccx-gateline').textContent); }, id), id);
  if (SHOT) await p.screenshot({ path: `${SHOT}komfort-${name}-station.png` });
  await p.click('[data-ndel]'); await p.waitForTimeout(700); ok('Notiz wieder löschbar', await p.evaluate(() => !CC.state().cands.some(c => c.gate?.src === 'own')));
  const f = p.locator('.ccx-place [data-fstation]'); await f.click(); await p.waitForTimeout(500); ok('Station als Favorit gemerkt', (await st()).pref.fav.length === 1);
  await p.evaluate(() => { document.querySelector('#prefShops').value = 'Kaufland; Lidl'; document.querySelector('#prefShops').dispatchEvent(new Event('change', { bubbles: true })); });
  for (const [t, w] of [['Feiertag', `${new Date().getFullYear() + 1}-01-01T14:00`], ['Sonntag', (() => { const d = new Date(`${tue}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + 5); return `${d.toISOString().slice(0, 10)}T14:00`; })()]]) for (const prof of ['auto', 'price', 'comfort']) {
    await p.evaluate(v => { const e = document.querySelector('#optMode'); e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); }, prof); await search('91522 Ansbach', w); await idle();
    const r = await p.evaluate(() => { const s = CC.state(); return { g: s.recs.map(r => [r.label, r.c.st.op, s.wishInfo(r.c).gate.k]), frei: s.cands.some(c => c.cost && s.wishInfo(c).gate.k !== 'unsure' && !s.wishInfo(c).gate.shut) }; });
    ok(`${t}, ${prof}: Platz 1 ohne ungewisse Zufahrt trotz Favorit; Ungewisses steht an der Überschrift`, r.frei && !['unsure', 'closed', 'closing'].includes(r.g[0][2]) && r.g.every(x => (x[2] === 'unsure') === /Zufahrt ungewiss$/.test(x[0])), r.g); }
  await p.evaluate(() => { const e = document.querySelector('#optMode'); e.value = 'auto'; e.dispatchEvent(new Event('change', { bubbles: true })); });
  await search('Nürnberg', `${tue}T18:30`, 'dc'); const tip = await p.evaluate(() => document.querySelector('.ccx-hero .ccx-tip')?.textContent || ''), btn = await p.$('.ccx-hero [data-plan-at]');
  if (btn) { const v = await btn.getAttribute('data-plan-at'); await btn.click(); await idle(); const s = await st(); ok('günstigeres Tarifzeitfenster vorgeschlagen und mit einem Tipp übernommen', s.when === v && /günstiger/.test(tip), [tip, v, s.when]); } else console.log(`INFO ${name}: kein Zeitfenster-Vorschlag (${tip || 'keine günstigere Zeit'})`);
  ok('keine Skriptfehler', !errs.length, errs); await c.close();
};
await Promise.all([run('iPhone', devices['iPhone 15 Pro'], ''), run('Tesla', { viewport: { width: 1180, height: 919 } }, '?ui=tesla')]);
console.log(`${good}/${n} Prüfpunkte bestanden`); await b.close(); process.exit(good === n ? 0 : 1);
