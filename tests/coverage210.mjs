// 2.10: Vorher-Nachher-Messung der Preisqualität je Referenzort und Zahlungsprofil.
// Einheitlich: Ortssuche (Mittelpunkt wird protokolliert), Radius 10 km, DC ≥ 50 kW, 50 kWh, Zeitpunkt 15.12.2026 14:00 (Gerätezeit Europe/Berlin).
// Jede Station wird genau einmal gezählt – nach dem Angebot, das die App für sie bewertet (sonst nach dem besten vorhandenen Hinweis):
//   bestätigt  = BESTÄTIGT, keine Obergrenze, Zahlungsweg im Profil belegt
//   hinweis    = HINWEIS oder Zahlungsweg unklar (unverbindliche Orientierung)
//   obergrenze = nur „bis zu“-Preis
//   veraltet   = nur veraltete Preise
//   unbekannt  = kein Preis
// Die Einstufung nutzt nur Felder, die 2.9.2 und 2.10 gleichermaßen liefern (status, energy, energyHi/upTo, payOk).
import { launch, open, OUT, BASE } from './e2e-lib.mjs';
import fs from 'node:fs';
const PLACES = (process.env.PLACES || 'Nürnberg;Fürth;Ansbach;Wien;Innsbruck;Bozen;Udine;Mestre;Ljubljana;Zagreb;Zürich;Basel;Brüssel').split(';');
const IT = new Set(['Bozen', 'Udine', 'Mestre']);
const WHEN = process.env.WHEN || '2026-12-15T14:00';
const PAY = { visa: true, mastercard: true, girocard: true, maestro: true, applepay: true, googlepay: false, paypal: false, apps: false, rfid: false };
const PROFILES = {
  A: { profile: { ...PAY, tesla: false }, contracts: {} },
  B: { profile: { ...PAY, tesla: true }, contracts: { ewego: 'card', nergie: 'strom' } },
  C: { profile: { ...PAY, tesla: true }, contracts: { ewego: 'card', nergie: 'strom', enelx: 'ppu' } },
};
const only = (process.env.PROFILES || 'A;B;C').split(';');
const label = process.env.LABEL || 'messung';
const out = { label, base: BASE, at: new Date().toISOString(), when: WHEN, filter: 'Ortssuche, 10 km, DC ≥ 50 kW, 50 kWh', rows: [] };
for (const pk of only) {
  const { ctx, page } = await launch('/tmp/claude-0/s/469257935097/scratchpad/prof-cov210-' + pk + Date.now(), { timezoneId: 'Europe/Berlin' });
  await open(page);
  await page.evaluate(([p]) => { const S = window.CC.settings(); S.ocmKey = 'proxy-injected'; Object.assign(S.profile, p.profile); S.contracts = p.contracts; localStorage.setItem('cc2.settings', JSON.stringify(S)); }, [PROFILES[pk]]);
  await open(page);
  out.version = await page.evaluate(() => window.CC.version);
  for (const q of PLACES) {
    if (pk === 'C' && !IT.has(q)) continue;
    for (let attempt = 0; attempt < 2; attempt++) {
      await page.waitForTimeout(1200);
      await page.locator('details.opts').evaluate(d => d.open = true);
      await page.selectOption('#current', 'dc'); await page.fill('#minKw', '50'); await page.fill('#radius', '10'); await page.fill('#energy', '50'); await page.fill('#when', WHEN);
      const r0 = await page.evaluate(() => window.CC.runs);
      await page.click('.seg button[data-mode=place]'); await page.fill('#place', q); await page.click('#go');
      await page.waitForFunction(n => (window.CC.runs > n || document.querySelector('#status').classList.contains('err')) && !document.querySelector('#go').disabled, r0, { timeout: 150000 }).catch(() => {});
      const r = await page.evaluate(n => {
        if (window.CC.runs <= n) return null;
        const s = window.CC.state(), c = s.base || s.cands, cnt = { bestaetigt: 0, hinweis: 0, obergrenze: 0, veraltet: 0, unbekannt: 0 }, bySrc = {}, ex = [];
        for (const x of c) {
          const o = x.offer; let k;
          if (o) k = (o.upTo || o.energyHi != null) ? 'obergrenze' : (o.status === 'BESTÄTIGT' && o.payOk === true) ? 'bestaetigt' : 'hinweis';
          else k = x.offers.some(v => v.energy != null && v.status === 'VERALTET') ? 'veraltet' : 'unbekannt';
          cnt[k]++; if (o) { const sk = `${k}: ${o.source}`; bySrc[sk] = (bySrc[sk] || 0) + 1; }
          if (o && ex.length < 3 && k !== 'bestaetigt') ex.push(`${x.st.op} ${(o.energyHi ?? o.energy)?.toFixed?.(2)} ${o.status}${o.upTo ? ' ≤' : ''}`);
        }
        return { where: s.where?.short, lat: +s.where?.lat?.toFixed?.(4), lon: +s.where?.lon?.toFixed?.(4), stations: c.length, ...cnt, pctConfirmed: c.length ? Math.round(cnt.bestaetigt / c.length * 1000) / 10 : 0, pctAnyPrice: c.length ? Math.round((cnt.bestaetigt + cnt.hinweis + cnt.obergrenze) / c.length * 1000) / 10 : 0, bySrc, ex };
      }, r0);
      if (r) { out.rows.push({ profile: pk, q, ...r }); console.log(`${pk} ${q}: ${r.stations} St. · bestätigt ${r.bestaetigt} · Hinweis ${r.hinweis} · ≤ ${r.obergrenze} · veraltet ${r.veraltet} · unbekannt ${r.unbekannt} (${r.pctConfirmed} % bestätigt)`); break; }
      if (attempt) { out.rows.push({ profile: pk, q, error: await page.textContent('#status') }); console.log(`${pk} ${q}: Suche fehlgeschlagen`); }
    }
  }
  await ctx.close();
}
fs.writeFileSync(`${OUT}coverage210-${label}.json`, JSON.stringify(out, null, 1));
process.exit(0);
