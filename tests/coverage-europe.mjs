// 2.17 Europa-Prüfskript Preisabdeckung (wiederverwendbar, maschinenlesbar). Je Ort und Modus: Stationen, Preisqualität,
// Abdeckung %, Zugang, Live-Belegung, Ursachen fehlender Preise. Aufruf:
//   CC_URL=<App> SET=de|nb|ext|all MODES='ALL;DC' LABEL=<name> node tests/coverage-europe.mjs
// Ergebnis: tests/artifacts/coverage-europe-<LABEL>.json  · Vergleich: node tests/coverage-compare.mjs <ref> <neu>
import { launch, open, OUT, BASE } from './e2e-lib.mjs';
import fs from 'node:fs';
const SETS = {
  de: ['Nürnberg', 'Fürth', 'Erlangen', 'Forchheim', 'Bamberg', 'Frensdorf', 'Schweinfurt', 'Würzburg', 'Regensburg', 'München', 'Stuttgart', 'Frankfurt am Main', 'Köln', 'Düsseldorf', 'Berlin', 'Hamburg', 'Hannover', 'Leipzig', 'Dresden'],
  nb: ['Salzburg', 'Innsbruck', 'Wien', 'Zürich', 'Basel', 'Prag', 'Pilsen', 'Breslau', 'Stettin', 'Kopenhagen', 'Padborg', 'Utrecht', 'Amsterdam', 'Brüssel', 'Antwerpen', 'Luxembourg Ville', 'Straßburg', 'Paris'],
  ext: ['Bozen', 'Brixen', 'Udine', 'Mestre', 'Ljubljana', 'Zagreb'],
};
const PLACES = process.env.PLACES ? process.env.PLACES.split(';') : (process.env.SET || 'all').split(',').flatMap(k => k === 'all' ? [...SETS.de, ...SETS.nb, ...SETS.ext] : SETS[k]);
const MODES = { AC: { current: 'ac', minKw: 0 }, DC: { current: 'dc', minKw: 50 }, ALL: { current: 'any', minKw: 0 } };
const modes = (process.env.MODES || 'ALL').split(';'), label = process.env.LABEL || 'messung';
const out = { label, base: BASE, at: new Date().toISOString(), when: '2026-12-15T14:00', filter: (process.env.PROFILE === 'none' ? 'Ortssuche 10 km, 50 kWh, ohne Ladekarten (nur Bankkarten/Ad-hoc, kein Tesla-Konto, keine Verträge)' : 'Ortssuche 10 km, 50 kWh, Kernprofil (Tesla, EWE Go, N-ERGIE, Bankkarten)') + (process.env.CONTRACTS_EXTRA ? ' + ' + process.env.CONTRACTS_EXTRA : ''), profile: process.env.PROFILE || 'kern', rows: [] };
const { ctx, page } = await launch('/tmp/claude-0/s/469257935097/scratchpad/prof-ce-' + Date.now());
await open(page);
await page.evaluate(([extra, none]) => { const S = window.CC.settings(); S.ocmKey = 'proxy-injected'; Object.assign(S.profile, { tesla: true, visa: true, mastercard: true, girocard: true, maestro: true, applepay: true, apps: false, rfid: false }); S.contracts = none ? { ...extra } : { ewego: 'card', nergie: 'strom', ...extra }; if (none) S.profile.tesla = false; S.car.acMaxKw = 11; S.filt = { sc: false, term: false, grey: false }; localStorage.setItem('cc2.settings', JSON.stringify(S)); }, [JSON.parse(process.env.CONTRACTS_EXTRA || '{}'), process.env.PROFILE === 'none']);
await open(page);
out.version = await page.evaluate(() => window.CC.version);
for (const q of PLACES) for (const mk of modes) {
  const m = MODES[mk]; let r = null;
  for (let attempt = 0; attempt < 2 && !r; attempt++) {
    await page.waitForTimeout(800);
    await page.locator('details.opts').evaluate(d => d.open = true);
    await page.selectOption('#current', m.current); if (await page.isEnabled('#minKw')) await page.fill('#minKw', String(m.minKw)); /* bei AC gesperrt */ await page.fill('#radius', '10'); await page.fill('#energy', '50'); await page.fill('#when', out.when);
    const r0 = await page.evaluate(() => window.CC.runs);
    await page.click('.seg button[data-mode=place]'); await page.fill('#place', q); await page.click('#go');
    await page.waitForFunction(n => (window.CC.runs > n || document.querySelector('#status').classList.contains('err')) && !document.querySelector('#go').disabled, r0, { timeout: 150000 }).catch(() => {});
    r = await page.evaluate(n => {
      if (window.CC.runs <= n) return null;
      const s = window.CC.state(), c = s.base || s.cands, cnt = { bestaetigt: 0, eigene: 0, hinweis: 0, obergrenze: 0, veraltet: 0, unbekannt: 0 }, why = {}, ops = {}, idc = {}, acc = { oeffentlich: 0, widerspruechlich: 0, eingeschraenkt: 0, privat: 0, unbekannt: 0 };
      const tariffOps = new Set(window.CC.tariffOps('adhoc')), contractOps = new Set(window.CC.tariffOps('contract')), mine = new Set(Object.keys(window.CC.settings().contracts || {}));
      const generic = op => !op || /^(\(|unknown|unbekannt|business owner|\?)/i.test(op);
      // Zugang wie in der App (2.17: c.access.cls); ältere Versionen: gleiche Regeln über Text (Mitgliedschaft = Zahlungsfrage, kein Zugang)
      const accessOf = x => { if (x.access?.cls) return ({ public: 'oeffentlich', conflict: 'widerspruechlich', restricted: 'eingeschraenkt', private: 'privat', unknown: 'unbekannt' })[x.access.cls];
        const a = `${x.st.access || ''} ${x.st.usage || ''}`.toLowerCase();
        if (/private|staff|residents|privat\b/.test(a)) return 'privat';
        if (/customers|kunden|hotel|guest|gäste|visitors/.test(a)) return 'eingeschraenkt';
        if (/öffentlich|public/.test(a)) return 'oeffentlich'; return 'unbekannt'; };
      const HIST = /^(innogy|rwe|newmotion|the new motion|allego bv \(nl\))/i;
      for (const x of c) {
        const o = x.offer; let k;
        if (o) k = (o.upTo || o.energyHi != null) ? 'obergrenze' : o.userEntry ? 'eigene' : (o.status === 'BESTÄTIGT' && o.payOk === true) ? 'bestaetigt' : 'hinweis';
        else k = x.offers.some(v => v.energy != null && v.status === 'VERALTET') ? 'veraltet' : 'unbekannt';
        cnt[k]++; acc[accessOf(x)]++; idc[x.st.id] = k[0] + (x.st.cc || ''); // 2.19: je Station Klasse+Land für entdoppelte Summen
        if (!o) {
          const priced = x.offers.filter(v => v.energy != null && v.kind !== 'info'), g = x.st.groups || [], ids = window.CC.opIds(x.st);
          const reason = priced.some(v => v.status === 'VERALTET') ? 'Quelle veraltet'
            : priced.some(v => v.payOk === false || v.payOk == null) ? 'Zahlungsweg ungeklärt/nicht im Profil'
            : accessOf(x) === 'privat' || accessOf(x) === 'eingeschraenkt' ? 'Zugang eingeschränkt'
            : x.st.src === 'ocm' && (HIST.test(x.st.op || '') || (x.st.verified && (Date.now() - new Date(x.st.verified)) / 864e5 > 1095)) ? 'möglicher historischer Eintrag (alter Betreibername bzw. > 3 Jahre unbestätigt)'
            : generic(x.st.op) ? 'Betreiber unbekannt'
            : ids.some(i => tariffOps.has(i)) ? 'Ad-hoc-Tarif vorhanden, Zuordnung fehlt (Leistung/Region)'
            : ids.some(i => contractOps.has(i)) ? 'Tarif nur mit (nicht gewähltem) Vertrag'
            : g.length && g.every(v => v.cur === 'unk' || v.kw == null) ? 'Leistung oder Stromart unbekannt'
            : 'Betreiber erkannt, kein Tarif/keine Preisquelle';
          why[reason] = (why[reason] || 0) + 1;
          const ok2 = `${(x.st.op || '?').slice(0, 40)}|${x.st.cc || '-'}|${x.st.src}`; ops[ok2] = (ops[ok2] || 0) + 1;
        }
      }
      return { where: s.where?.short, cc: (c.map(x => x.st.cc).filter(Boolean).sort((a, b) => c.filter(y => y.st.cc === b).length - c.filter(y => y.st.cc === a).length)[0]) || null, stations: c.length, ...cnt,
        pct: c.length ? Math.round((c.length - cnt.unbekannt - cnt.veraltet) / c.length * 1000) / 10 : 0, pctConfirmed: c.length ? Math.round(cnt.bestaetigt / c.length * 1000) / 10 : 0,
        access: acc, live: c.filter(x => x.avail?.live).length, causes: why, topUnpriced: Object.entries(ops).sort((a, b) => b[1] - a[1]).slice(0, 8),
        sources: (s.sources || []).map(v => `${v.ok ? 'ok' : 'FEHLER'}:${v.name}`), ids: idc };
    }, r0);
    // 2.19: Ergebnis muss zur gesuchten Ortschaft gehören (sonst Zustand der vorigen Suche gelesen -> wiederholen)
    if (r && r.where && !r.where.toLowerCase().startsWith(q.split(' ')[0].toLowerCase().slice(0, 5))) { console.log(`  verworfen: ${q} lieferte ${r.where}`); r = null; }
  }
  out.rows.push(r ? { mode: mk, q, ...r } : { mode: mk, q, error: 'Suche fehlgeschlagen' });
  console.log(r ? `${mk} ${q}: ${r.stations} · best ${r.bestaetigt} · ≈${r.hinweis} · ≤${r.obergrenze} · alt ${r.veraltet} · ? ${r.unbekannt} · ${r.pct}% · live ${r.live}` : `${mk} ${q}: FEHLER`);
  fs.writeFileSync(`${OUT}coverage-europe-${label}.json`, JSON.stringify(out, null, 1));
}
await ctx.close(); process.exit(0);
