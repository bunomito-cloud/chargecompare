// 2.13.1 gezielte Abnahme: (1) Kartenverschiebung Wien → Nürnberg, (2) Altersregel Betriebsmeldung, (3) unbelegte Zahlungswege, (4) iPhone-Darstellung
import { launch, open, searchPlace, OUT } from './e2e-lib.mjs';
const { ctx, page, log } = await launch('/tmp/claude-0/s/469257935097/scratchpad/prof-2131-' + Date.now());
let fail = 0; const check = (n, ok, info = '') => { console.log(`${ok ? 'OK  ' : 'FEHL'} ${n}${info ? ' – ' + info : ''}`); if (!ok) fail++; };
await open(page);
await page.evaluate(() => { const S = window.CC.settings(); S.ocmKey = 'proxy-injected'; S.contracts = { ewego: 'card', nergie: 'strom' }; Object.assign(S.profile, { tesla: true, visa: true, mastercard: true, girocard: true, applepay: true }); S.car.current = 'any'; S.car.minKw = 0; localStorage.setItem('cc2.settings', JSON.stringify(S)); });
await open(page);
const runs = () => page.evaluate(() => window.CC.runs);
const waitRun = n => page.waitForFunction(n => window.CC.runs > n && !document.querySelector('#go').disabled, n, { timeout: 120000 });

// (1) Wien suchen, dann Karte per Nutzergeste nach Nürnberg (Sigmundstraße) verschieben
await searchPlace(page, 'Wien');
let n = await runs();
await page.evaluate(() => { document.getElementById('map').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); window.CC.map().setView([49.4365, 11.0335], 14); });
await waitRun(n);
let r = await page.evaluate(() => { const s = window.CC.state(); const cap = window.CC.settings().car.capacityKWh;
  const reev = s.cands.filter(c => /reev/i.test(c.st.op || '') && /Sigmund/.test(c.st.addr || ''));
  return { vp: !!s.viewport, far: s.farFrom?.km, n: s.cands.length, tooFar: s.cands.filter(c => c.tooFar).length, recs: s.recs.length,
    recBad: s.recs.filter(x => (x.c.cost?.bought || 0) > cap || x.c.tooFar).length, btn: !!document.getElementById('vpRebase'), box: document.querySelector('.farbox')?.textContent || '',
    reev: reev.map(c => ({ tooFar: c.tooFar, row: document.querySelector(`li[data-id="${CSS.escape(c.st.id)}"]`)?.textContent?.slice(0, 260) || '' })) }; });
check('1 Ausschnitt Nürnberg bei Startpunkt Wien: Entfernung erkannt', r.vp && r.far > 400, `${r.far} km, ${r.n} Stationen`);
check('1 Keine technisch unmöglichen Empfehlungen (Mehrweg > Akku)', r.recs === 0 && r.recBad === 0 && r.tooFar === r.n, `Empfehlungen ${r.recs}, als zu weit markiert ${r.tooFar}/${r.n}`);
check('1 Hinweis + Angebot „Startpunkt auf Kartenmitte setzen“', r.btn && /nicht sinnvoll/.test(r.box), r.box.slice(0, 120));
check('1 reev Sigmundstraße: kein Kosten-/Ladezeitwert, Kennzeichnung', r.reev.length ? r.reev.every(x => x.tooFar && !/€/.test(x.row.split('·').pop())) : true, r.reev.length ? r.reev[0].row.slice(-90) : 'Station im Ausschnitt nicht geladen');
await page.screenshot({ path: OUT + 't2131-far.png' });
n = await runs(); await page.click('#vpRebase'); await waitRun(n);
r = await page.evaluate(() => { const s = window.CC.state(); const cap = window.CC.settings().car.capacityKWh;
  return { vp: !!s.viewport, o: s.origin?.short, recs: s.recs.map(x => ({ kw: x.c.st.maxKw, cur: x.c.cur, op: x.c.st.op, km: x.c.roadKm ?? x.c.dist, kWh: x.c.cost.bought, min: x.c.cost.minutes, eur: x.c.cost.total })), cap,
    maxDist: Math.max(...s.cands.map(c => c.dist)) }; });
check('1 Startpunktwechsel: neue Suche ab Kartenmitte', !r.vp && /Kartenpunkt 49\.4/.test(r.o || ''), r.o);
check('1 Empfehlungen plausibel (Energie ≤ Akku, Ladezeit ≤ Energie/min(Station, 11 kW) AC bzw. < 90 min DC, Entfernung < 40 km)', r.recs.length > 0 && r.recs.every(x => x.kWh <= r.cap && x.min <= (x.cur === 'ac' ? x.kWh / Math.min(x.kw || 11, 11) * 60 * 1.05 : 90) && x.km < 40), r.recs.map(x => `${x.op} ${x.cur} ${x.kw} kW ${x.km.toFixed(1)} km ${x.kWh.toFixed(1)} kWh ${Math.round(x.min)} min ${x.eur.toFixed(2)} €`).join(' | '));

// (2)+(3) Frensdorf, Shell Recharge Kaulberg 1
await searchPlace(page, 'Frensdorf');
r = await page.evaluate(() => window.CC.state().cands.filter(c => /Kaulberg/.test(c.st.addr || '')).map(c => ({ betrieb: c.avail.betrieb, kind: c.avail.kind, info: c.offers.filter(o => o.kind === 'info').map(o => o.payText) })));
check('2 Meldung von 2017 suggeriert keinen Betrieb', r.length && r.every(x => /^unbekannt – letzte Meldung „in Betrieb“ ist über \d+ Jahre alt/.test(x.betrieb) && x.kind === 'unk'), r[0]?.betrieb);
check('3 EWE Go/N-ERGIE ohne belegte Zugehörigkeit nicht als Zahlungsweg', r.length && r.every(x => x.info.length && x.info.every(t => /nicht belegt/.test(t) && !/deine Ladekarte/.test(t))), r[0]?.info.join(' | '));
// Stationsfenster öffnen (Liste → Karte)
const id = await page.evaluate(() => window.CC.state().cands.find(c => /Kaulberg/.test(c.st.addr || ''))?.st.id);
await page.evaluate(() => { const d = document.getElementById('allWrap'); if (d) { d.hidden = false; d.open = true; } });
await page.locator(`li[data-id="${id}"]`).first().click();
for (let i = 0; i < 3; i++) { await page.waitForTimeout(2500); if (await page.locator('.leaflet-popup-content').count()) break; await page.locator(`li[data-id="${id}"]`).first().click(); }
await page.waitForSelector('.leaflet-popup-content', { timeout: 15000 });
const pop = await page.evaluate(() => { const p = document.querySelector('.leaflet-popup-content').innerText; const ctl = document.querySelector('.leaflet-top.leaflet-left'); const pb = document.querySelector('.leaflet-popup').getBoundingClientRect(), mb = document.getElementById('map').getBoundingClientRect(), cb = document.querySelector('.leaflet-popup-close-button').getBoundingClientRect(); return { txt: p, ctlHidden: getComputedStyle(ctl).visibility === 'hidden', inside: pb.left >= mb.left - 1 && pb.right <= mb.right + 1 && cb.right <= mb.right + 1 && cb.left >= mb.left }; });
check('3 Stationsfenster: Zahlung ohne „deine Ladekarte“', /Zahlung: kein belegter Zahlungsweg/.test(pop.txt) && !/deine Ladekarte/.test(pop.txt), (pop.txt.match(/Zahlung:[^\n]*/) || [''])[0]);
check('2 Stationsfenster: Betrieb „unbekannt“ mit Alter', /Betrieb: unbekannt – letzte Meldung/.test(pop.txt), (pop.txt.match(/Betrieb:[^\n]*/) || [''])[0].slice(0, 120));
check('4 Zoom/GPS während geöffnetem Stationsfenster ausgeblendet', pop.ctlHidden);
check('4 Stationsfenster vollständig in der Karte (inkl. Schließen)', pop.inside);
await page.screenshot({ path: OUT + 't2131-popup.png' });
// (4) Kontrast (WCAG): graue Texte hell und dunkel ≥ 4,5:1
const contrast = async scheme => { await page.emulateMedia({ colorScheme: scheme }); return page.evaluate(() => {
  const lum = c => { const [r, g, b] = c.match(/\d+(\.\d+)?/g).slice(0, 3).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const bgOf = el => { while (el) { const b = getComputedStyle(el).backgroundColor; if (!/rgba\(0, 0, 0, 0\)|transparent/.test(b)) return b; el = el.parentElement; } return 'rgb(255,255,255)'; };
  return ['.status', '.small', '.addr', '.leaflet-popup-content small', 'label', '.ver'].map(s => { const el = document.querySelector(s); return el ? [s, +ratio(getComputedStyle(el).color, bgOf(el)).toFixed(2)] : [s, null]; }); }); };
for (const sch of ['light', 'dark']) { const c = await contrast(sch); check(`4 Kontrast graue Texte (${sch}) ≥ 4,5:1`, c.every(([, v]) => v == null || v >= 4.5), c.map(([s, v]) => `${s} ${v}`).join(', ')); }
await page.emulateMedia({ colorScheme: 'light' });
console.log('JS-Fehler:', log.filter(l => l.startsWith('[pageerror]')).slice(0, 3).join(' | ') || 'keine');
console.log(fail ? `\n${fail} FEHLER` : '\nALLE OK');
await ctx.close(); process.exit(fail ? 1 : 0);
