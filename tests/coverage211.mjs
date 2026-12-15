// 2.11: erweiterte Praxis-Messung – AC (11 kW Fahrzeug), DC ≥ 50 kW, AC+DC; 12 Orte; Zahlungsprofile 1–5.
// Einheitlich: Ortssuche (Mittelpunkt protokolliert), 10 km, 50 kWh, 15.12.2026 14:00 (Gerätezeit Europe/Berlin), OCM-Zugang über den
// persönlichen Schlüssel (in dieser Messumgebung vom Proxy eingesetzt) – Verfügbarkeit je Suche protokolliert.
// Jede Station genau einmal: bestätigt / unverbindlich / Obergrenze / veraltet / unbekannt (+ Hauptursache bei fehlendem Preis).
import { launch, open, OUT, BASE } from './e2e-lib.mjs';
import fs from 'node:fs';
const PLACES = (process.env.PLACES || 'Nürnberg;Fürth;Wien;Innsbruck;Bozen;Udine;Mestre;Ljubljana;Zagreb;Zürich;Basel;Brüssel').split(';');
const IT = new Set(['Bozen', 'Udine', 'Mestre']);
const WHEN = '2026-12-15T14:00';
const MODES = { AC: { current: 'ac', minKw: 0 }, DC: { current: 'dc', minKw: 50 }, ALL: { current: 'any', minKw: 0 } };
const PAY = { visa: true, mastercard: true, girocard: true, maestro: true, applepay: true, googlepay: false, paypal: false, apps: false, rfid: false };
const P2 = { ewego: 'card', nergie: 'strom' }, P3 = { ...P2, maingau: 'standard', aral: 'klassik', shell: 'card' };
const PROFILES = {
  1: { profile: { ...PAY, tesla: false }, contracts: {}, places: null },
  2: { profile: { ...PAY, tesla: true }, contracts: P2, places: null },
  3: { profile: { ...PAY, tesla: true }, contracts: P3, places: null },
  4: { profile: { ...PAY, tesla: true }, contracts: { ...P3, enelx: 'ppu' }, places: IT },
  5: { profile: { ...PAY, tesla: true }, contracts: { ...P3, wienenergie: 'go' }, places: new Set(['Wien']) },
};
const only = (process.env.PROFILES || '1;2;3;4;5').split(';'), modes = (process.env.MODES || 'AC;DC;ALL').split(';');
const label = process.env.LABEL || 'messung';
const out = { label, base: BASE, at: new Date().toISOString(), when: WHEN, filter: 'Ortssuche, 10 km, 50 kWh', rows: [] };
for (const pk of only) {
  const P = PROFILES[pk];
  const { ctx, page } = await launch('/tmp/claude-0/s/469257935097/scratchpad/prof-cov211-' + pk + Date.now());
  await open(page);
  await page.evaluate(([p]) => { const S = window.CC.settings(); S.ocmKey = 'proxy-injected'; Object.assign(S.profile, p.profile); S.contracts = p.contracts; S.car.acMaxKw = 11; localStorage.setItem('cc2.settings', JSON.stringify(S)); }, [P]);
  await open(page);
  out.version = await page.evaluate(() => window.CC.version);
  out.catalogIds = await page.evaluate(() => fetch(((document.querySelector('meta[name=cc-data]')?.content || '.').replace(/\/$/, '')) + '/data/contracts/catalog.json').then(r => r.json()).then(c => c.providers.map(p => p.id)));
  for (const q of PLACES) {
    if (P.places && !P.places.has(q)) continue;
    for (const mk of modes) {
      const m = MODES[mk];
      for (let attempt = 0; attempt < 2; attempt++) {
        await page.waitForTimeout(1000);
        await page.locator('details.opts').evaluate(d => d.open = true);
        await page.selectOption('#current', m.current); if (m.current !== 'ac') await page.fill('#minKw', String(m.minKw)); await page.fill('#radius', '10'); await page.fill('#energy', '50'); await page.fill('#when', WHEN);
        const r0 = await page.evaluate(() => window.CC.runs);
        await page.click('.seg button[data-mode=place]'); await page.fill('#place', q); await page.click('#go');
        await page.waitForFunction(n => (window.CC.runs > n || document.querySelector('#status').classList.contains('err')) && !document.querySelector('#go').disabled, r0, { timeout: 150000 }).catch(() => {});
        const r = await page.evaluate(n => {
          if (window.CC.runs <= n) return null;
          const s = window.CC.state(), c = s.base || s.cands, cnt = { bestaetigt: 0, hinweis: 0, obergrenze: 0, veraltet: 0, unbekannt: 0 }, why = {}, ex = {};
          const generic = op => !op || /^(\(|unknown|unbekannt|business owner)/i.test(op);
          for (const x of c) {
            const o = x.offer; let k;
            if (o) k = (o.upTo || o.energyHi != null) ? 'obergrenze' : (o.status === 'BESTÄTIGT' && o.payOk === true) ? 'bestaetigt' : 'hinweis';
            else k = x.offers.some(v => v.energy != null && v.status === 'VERALTET') ? 'veraltet' : 'unbekannt';
            cnt[k]++;
            if (!o) {
              const priced = x.offers.filter(v => v.energy != null);
              const g = x.st.groups || [];
              const reason = priced.some(v => v.status === 'VERALTET') ? 'Preisquelle veraltet'
                : priced.some(v => v.payOk === false) ? 'Zahlungsweg nicht im Profil'
                : generic(x.st.op) ? 'Betreiber unbekannt'
                : !x.st.cc ? 'Land unbekannt'
                : g.every(v => v.cur === 'unk') ? 'Stromart unbekannt'
                : g.every(v => v.kw == null) ? 'Leistung unbekannt'
                : x.offers.some(v => v.kind === 'info') ? 'Tarif nicht zuordenbar (Hinweis)'
                : x.st.src === 'osm' ? 'nur OSM, kein Preis veröffentlicht/zugeordnet'
                : x.st.src === 'ocm' ? 'nur OCM, kein Preis veröffentlicht/zugeordnet'
                : `${x.st.src}: Register ohne Tarif`;
              why[reason] = (why[reason] || 0) + 1;
              const ok2 = `${x.st.op || '?'}|${x.st.cc || '-'}`; ex[ok2] = (ex[ok2] || 0) + 1;
            }
          }
          const ocm = (s.sources || []).find(v => /Open Charge Map/.test(v.name));
          return { where: s.where?.short, lat: +(+s.where?.lat).toFixed(4), lon: +(+s.where?.lon).toFixed(4), stations: c.length, supplement: c.filter(x => x.st.supplement).length, ...cnt,
            pctConfirmed: c.length ? Math.round(cnt.bestaetigt / c.length * 1000) / 10 : 0, gaps: why, topUnpriced: Object.entries(ex).sort((a, b) => b[1] - a[1]).slice(0, 6), ocm: ocm ? (ocm.ok ? 'ok' : 'Fehler: ' + ocm.info) : 'nicht genutzt' };
        }, r0);
        if (r) { out.rows.push({ profile: pk, mode: mk, q, ...r }); console.log(`P${pk} ${mk} ${q}: ${r.stations} St. · bestätigt ${r.bestaetigt} · ≈ ${r.hinweis} · ≤ ${r.obergrenze} · alt ${r.veraltet} · unbekannt ${r.unbekannt} · OCM ${r.ocm}`); break; }
        if (attempt) { out.rows.push({ profile: pk, mode: mk, q, error: await page.textContent('#status') }); console.log(`P${pk} ${mk} ${q}: Suche fehlgeschlagen`); }
      }
    }
  }
  await ctx.close();
}
fs.writeFileSync(`${OUT}coverage211-${label}.json`, JSON.stringify(out, null, 1));
process.exit(0);
