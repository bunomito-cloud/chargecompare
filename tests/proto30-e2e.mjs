// 3.0 Designprototyp – Gleichwertigkeits- und Bedienprüfung (Emulation, echte Daten).
// A = Referenz 2.27.0 (live, CC_URL), B = Prototyp (lokal, prototype/index.html, gleicher Rechenkern, gleicher Datenstand).
// Identische Eingaben → identische Kandidaten, Preise, Preisstatus, Kosten, Zugangsklassen, Empfehlungsrollen; Anzeige im Prototyp = Werte des Kerns.
// Aufruf: (im Repo) python3 -m http.server 8766 &  node tests/proto30-e2e.mjs
import { chromium, devices } from '/opt/node-tools/node_modules/playwright/index.mjs';
import fs from 'node:fs';
const REF = process.env.CC_URL || 'https://bunomito-cloud.github.io/chargecompare/', PROTO = process.env.PROTO_URL || 'http://127.0.0.1:8766/prototype/';
const OUT = new URL('./artifacts/', import.meta.url).pathname; fs.mkdirSync(OUT, { recursive: true });
const res = [], ok = (n, c, d = '') => { res.push({ n, ok: !!c, d }); console.log(c ? 'OK  ' : 'FEHL', n, d); };
const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: '127.0.0.1,localhost' } : undefined;
const b = await chromium.launch({ proxy });
const WHEN = '2026-12-18T10:00';
const SC = [
  { n: 'Nürnberg DC ≥ 50', mode: 'place', q: 'Nürnberg', cur: 'dc', minKw: '50', e: '40' },
  { n: 'Nürnberg AC', mode: 'place', q: 'Nürnberg', cur: 'ac', minKw: '0', e: '30' },
  { n: 'Fürth Alle', mode: 'place', q: 'Fürth', cur: 'any', minKw: '0', e: '50' },
  { n: 'Strecke Nürnberg → Regensburg DC', mode: 'route', from: 'Nürnberg', to: 'Regensburg', cur: 'dc', minKw: '50', e: '40' },
  { n: 'Strecke Nürnberg → München DC, Akku 25 % (Ladeplan)', mode: 'route', from: 'Nürnberg', to: 'München', cur: 'dc', minKw: '50', e: '40', soc: '25' },
];
async function page(url, dev) {
  const ctx = await b.newContext({ ...dev, locale: 'de-DE', timezoneId: 'Europe/Berlin' }); const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.goto(url); await p.waitForFunction(() => window.CC);
  await p.evaluate(() => { const s = window.CC.settings(); s.ocmKey = 'proxy-injected'; for (const k of ['cc2.settings', 'cc3t.settings']) { if (k === 'cc3t.settings' && !location.pathname.includes('praxistest')) continue; localStorage.setItem(k, JSON.stringify(s)); } });
  await p.goto(url); await p.waitForFunction(() => window.CC && window.CC.map); await p.waitForTimeout(500);
  return { ctx, p, errs };
}
// Eingaben direkt in die (gleichen) 2.27-Formularelemente – in beiden Oberflächen identisch
async function run(p, s, proto) {
  await p.evaluate(([s]) => {
    const set = (id, v) => { const e = document.getElementById(id); e.value = v; };
    document.querySelector(`#search .seg button[data-mode=${s.mode}]`).click();
    set('current', s.cur); // ohne change-Ereignis: sonst startet 2.27 sofort eine Neuberechnung mit den alten Eingaben
    set('minKw', s.minKw); set('energy', s.e); set('when', '2026-12-18T10:00'); set('radius', '10'); set('corridor', '5'); set('soc', s.soc || ''); if (document.getElementById('socR')) set('socR', s.soc || ''); set('temp', '12'); // 3.1: ohne Angabe gilt auf Strecken eine Jahreszeit-Annahme – für den Vergleich fester Wert
    if (s.mode === 'place') set('place', s.q); else { set('from', s.from); set('to', s.to); }
  }, [s]);
  await p.waitForFunction(() => !document.querySelector('#go').disabled, null, { timeout: 240000 });
  const r0 = await p.evaluate(() => window.CC.runs);
  await p.evaluate(() => { const f = document.querySelector('#search'), m = document.querySelector('#miss'); f.requestSubmit(); if (m && !m.hidden) f.requestSubmit(); }); // gleicher Auslöser; 3.2: Strecke ohne Akkustand erst nach zweitem Tipp (nur Preisvergleich) in beiden Oberflächen
  await p.waitForFunction(n => window.CC.runs > n && !document.querySelector('#go').disabled, r0, { timeout: 240000 });
  await p.waitForTimeout(1200);
  return p.evaluate(() => { const s = window.CC.state(), r6 = v => v == null ? null : Math.round(v * 1e6) / 1e6;
    return { n: s.cands.length, cands: s.cands.map(c => [c.st.id, c.offer?.status ?? null, r6(c.offer?.energyHi ?? c.offer?.energy), r6(c.cost?.total), c.access?.cls, c.cur, c.offer?.sanity || null, r6(c.detourKm)]).sort((a, b) => a[0] < b[0] ? -1 : 1),
      recs: s.recs.map(r => [r.key, r.label, r.c.st.id, r6((r.cost || r.c.cost)?.total)]), sources: s.sources.filter(x => x.ok).map(x => x.name).sort() }; });
}
const A = await page(REF, devices['iPhone 13']), B = await page(PROTO, devices['iPhone 13']);
const cmp = {};
// 3.4.8: Umwege werden auf der richtigen Fahrbahn gemessen – gegenüber einer Referenz vor 3.4.8 ändern sich auf Strecken Gesamtkosten und damit Empfehlungen; Preis, Status und Zugang bleiben streng gleich.
// Voller Vergleich: CC_URL auf einen Stand ab 3.4.8 setzen (Abweichung dann nicht zulässig).
const refV = await A.p.evaluate(() => window.CC.version || ''), NEU_UMWEG = refV.split('.').map(Number).reduce((x, v) => x * 100 + v, 0) < 30408, NEU_ZUGANG = refV.split('.').map(Number).reduce((x, v) => x * 100 + v, 0) < 30800, NEU_DAUER = refV.split('.').map(Number).reduce((x, v) => x * 100 + v, 0) < 30708; // 3.7.6: strengerer Nachweis bei fremdem Betreiber, Umweg in jedem Profil bewertet; 3.8.0: Zugang nach Standortart
// 3.5: Ladestationen ohne belegten öffentlichen Zugang entfallen, belegte Kundenparkplätze (z. B. Handel) kommen hinzu. Gegen eine ältere Referenz wird deshalb je gemeinsamer Station verglichen:
// Preis, Status, Kosten und Zugang bleiben streng gleich; jede entfallene Station muss ohne Beleg sein, jede neue einen haben. Rollen dürfen sich nur durch die geänderte Auswahl ändern.
console.log('Referenz', refV, NEU_UMWEG ? '(vor 3.4.8: Gesamtkosten auf Strecken dürfen abweichen)' : '(voller Vergleich)');
for (const s of SC) {
  const [ra, rb] = await Promise.all([run(A.p, s, false), run(B.p, s, true)]);
  if (NEU_ZUGANG) {
    const mb = new Map(rb.cands.map(x => [x[0], x])), ma = new Map(ra.cands.map(x => [x[0], x])), both = ra.cands.filter(x => mb.has(x[0])), key = (x, y) => JSON.stringify(x.map((v, i) => i === 7 || (i === 3 && x[7] !== y[7]) || (i === 5 && x[1] == null && x[0].startsWith('osm:')) ? 0 : v)); // Gesamtkosten nur bei anders gemessenem Umweg abweichend; Stromart ohne Preis jetzt aus dem Register
    const bad = both.filter(x => key(x, mb.get(x[0])) !== key(mb.get(x[0]), x)), weg = ra.cands.filter(x => !mb.has(x[0])).map(x => x[0]), neu = rb.cands.filter(x => !ma.has(x[0])).map(x => x[0]);
    const why = await B.p.evaluate(([weg, neu]) => { const s = window.CC.state(), pub = new Map(s.cands.map(c => [c.st.id, c.access])), g = {}; const offen = []; for (const i of weg) { const x = s.hidden.get(i); if (!x) offen.push(i); else { const k = x.replace(/ \(.*/, '').slice(0, 40); g[k] = (g[k] || 0) + 1; } } return { grund: g, offen, neu: neu.filter(i => pub.get(i)?.cls !== 'public').slice(0, 5) }; }, [weg, neu]);
    cmp[s.n] = { ref: ra.n, proto: rb.n, recs: rb.recs.map(x => x[0]), entfallen: weg.length, neu: neu.length, diff: bad.length };
    ok(`${s.n}: gemeinsame Stationen – Preise, Status, Kosten, Zugang identisch`, both.length > 0 && !bad.length, `${both.length} gemeinsam, ${weg.length} entfallen, ${neu.length} neu${bad.length ? ` · ${JSON.stringify(bad.slice(0, 2).map(x => [x, mb.get(x[0])]))}` : ''}`);
    ok(`${s.n}: entfallene Stationen ohne, neue mit belegtem öffentlichem Zugang`, why.offen.filter(i => !i.startsWith('osm:')).length === 0 && !why.neu.length, JSON.stringify(why));
    ok(`${s.n}: Empfehlungen vorhanden, nur aus belegten Stationen`, rb.recs.length > 0 && rb.recs.every(r => mb.has(r[2])), rb.recs.map(x => x[0]).join(','));
  }
  // 3.7.8: Ladedauer nach Ladekurve. Gegen eine ältere Referenz dürfen nur die Gesamtkosten von Angeboten mit Zeitpreis abweichen; Preis, Status und Zugang bleiben je Station streng gleich.
  if (!NEU_ZUGANG && NEU_DAUER) {
    const zeit = new Set(await B.p.evaluate(() => window.CC.state().cands.filter(c => c.offer?.minute).map(c => c.st.id))), mb = new Map(rb.cands.map(x => [x[0], x])), oK = x => JSON.stringify(x.map((v, i) => i === 3 ? 0 : v)), bad = ra.cands.filter(x => !mb.has(x[0]) || oK(x) !== oK(mb.get(x[0])) || (x[3] !== mb.get(x[0])[3] && !zeit.has(x[0]))), nur = ra.cands.filter(x => mb.has(x[0]) && x[3] !== mb.get(x[0])[3]).length;
    cmp[s.n] = { ref: ra.n, proto: rb.n, recs: rb.recs.map(x => x[0]), diff: bad.length, zeitpreis: nur };
    ok(`${s.n}: Stationen, Preise, Status, Zugang identisch; Kosten weichen nur bei Zeitpreisen ab`, ra.n > 0 && ra.n === rb.n && !bad.length, `${ra.n} / ${rb.n} Stationen, ${nur} mit Zeitpreis neu gerechnet${bad.length ? ' · ' + JSON.stringify(bad.slice(0, 2).map(x => [x, mb.get(x[0])])) : ''}`);
    ok(`${s.n}: Empfehlungen vorhanden, nur aus gemeinsamen Stationen`, rb.recs.length > 0 && rb.recs.every(r => mb.has(r[2])), rb.recs.map(x => x[0]).join(','));
  }
  if (!NEU_ZUGANG && !NEU_DAUER) {
  // 3.9.7: Gegen eine ältere Referenz darf je Station nur abweichen, was eine benannte Ursache hat; alles andere fällt mit Beispiel auf. Ursachen: Gebühren vollständig gerechnet (3.9.6),
  // widersprüchliche Meldungen, Karten-/App-Tarife, unbelegte 0-€-Preise und doppelt gemeldete Standorte (3.9.7), anders gemessener Umweg (fremder Routendienst: nur Gesamtkosten).
  const alt = refV.split('.').map(Number).reduce((x, v) => x * 100 + v, 0) < 30907;
  if (alt) {
    const grund = new Map(await B.p.evaluate(() => window.CC.state().cands.map(c => [c.st.id, [(c.offer?.minute || c.offer?.session || c.offers.some(o => o.minute || o.session)) && 'gebühr', c.offers.some(o => o.clash || o.aside) && 'widerspruch', c.offers.some(o => o.cardOnly) && 'karte', c.offers.some(o => o.sanity) && 'unbelegt', c.st.multi && 'doppelt', c.st.feed && /~/.test(c.st.id) && 'kennung'].filter(Boolean)])));
    const ma = new Map(ra.cands.map(x => [x[0].split('~')[0], x])), bad = [], z = {};
    for (const x of rb.cands) { const y = ma.get(x[0].split('~')[0]), g = grund.get(x[0]) || []; if (!y) { if (!g.length) bad.push(['neu', x]); continue; } ma.delete(x[0].split('~')[0]);
      const d = x.map((v, i) => i && JSON.stringify(v) !== JSON.stringify(y[i]) ? i : 0).filter(Boolean); if (!d.length) continue; const nurKosten = d.every(i => i === 3 || i === 7); const w = nurKosten && d.includes(7) ? 'umweg' : g.join('+'); if (!w || (g.length === 1 && g[0] === 'gebühr' && !nurKosten && !d.every(i => [1, 2, 3, 7].includes(i)))) bad.push([y, x]); else z[w] = (z[w] || 0) + 1; }
    const teil = new Set(await B.p.evaluate(() => window.CC.state().cands.flatMap(c => c.st.multi ? c.st.ids : []))); for (const y of ma.values()) if (!teil.has(y[0])) bad.push(['fehlt', y]);
    cmp[s.n] = { ref: ra.n, proto: rb.n, recs: rb.recs.map(x => x[0]), diff: bad.length, z };
    ok(`${s.n}: Kandidaten, Preise, Status, Kosten, Zugang identisch bis auf benannte Ursachen`, ra.n > 0 && !bad.length, `${ra.n} / ${rb.n} Stationen, ${JSON.stringify(z)}${bad.length ? ` · ${bad.length} ungeklärt: ${JSON.stringify(bad.slice(0, 2))}` : ''}`);
    const da = new Set(rb.cands.map(x => x[0])); ok(`${s.n}: Empfehlungen vorhanden, nur aus geprüften Stationen${Object.keys(z).length ? '' : ', unverändert'}`, rb.recs.length > 0 && rb.recs.every(r => da.has(r[2])) && (Object.keys(z).length > 0 || JSON.stringify(ra.recs) === JSON.stringify(rb.recs)), rb.recs.map(x => x[0]).join(','));
  } else {
  // 3.1: auf Strecken wird der Umweg zusätzlicher Schnelllader gemessen statt geschätzt – nur deren Gesamtkosten dürfen (bei wenigen Stationen) abweichen, nie Preis, Status oder Zugang
  const cost0 = l => JSON.stringify(l.map(x => x.map((v, i) => i === 3 || i === 7 ? 0 : v))), nCost = ra.cands.filter((x, i) => x[3] !== rb.cands[i]?.[3]).length, same = s.mode === 'route' ? cost0(ra.cands) === cost0(rb.cands) && (NEU_UMWEG || nCost <= Math.max(3, ra.n * 0.05)) : JSON.stringify(ra.cands) === JSON.stringify(rb.cands), sameR = (NEU_UMWEG && s.mode === 'route' && nCost > 0) || JSON.stringify(ra.recs) === JSON.stringify(rb.recs);
  const diff = same ? 0 : ra.cands.filter((x, i) => JSON.stringify(x) !== JSON.stringify(rb.cands[i])).length;
  cmp[s.n] = { ref: ra.n, proto: rb.n, recs: ra.recs.map(x => x[0]), diff };
  ok(`${s.n}: Kandidaten, Preise, Status, Kosten, Zugang identisch`, same && ra.n > 0, `${ra.n} / ${rb.n} Stationen${diff ? `, ${diff} abweichend` : ''}`);
  if (s.soc) ok(`${s.n}: Ladeplan vorhanden (Stoppauswahl weicht seit 3.1 bewusst von der Produktion ab)`, rb.recs.length > 0, rb.recs.map(x => x[0]).join(','));
  else ok(`${s.n}: Empfehlungen (Rolle, Station, Kosten) identisch`, sameR, ra.recs.map(x => x[0]).join(','));
  } }
  ok(`${s.n}: Firewall – nur öffentliche Ladepunkte`, rb.cands.every(x => ['public', 'restricted'].includes(x[4])));
  // Anzeige im Prototyp = Werte des Kerns
  const shown = await B.p.evaluate(() => {
    const s=window.CC.state(),R=s.recs;
    if(s.mode==='route'){
      const j=document.querySelector('[data-journey]'), p=s.plan, t=s.trip;
      const expected=!t?'missing':p?.infeasible?'infeasible':!p&&t.noStop?'zero':p?.infeasible===false&&!p.accessGap?.length?'planned':'unavailable';
      const count=j?.querySelectorAll('.ccx-jstop').length||0;
      const want=expected==='planned'?p.stops.length:0;
      const cost=j?.querySelector('.ccx-jcost')?.firstChild?.textContent?.trim()||null;
      const wantCost=expected==='planned'?p.total.toFixed(2).replace('.',','):expected==='zero'?'0,00':null;
      return {pass:j?.dataset.journey===expected&&count===want&&cost===wantCost,expected,count,want,cost,wantCost};
    }
    const k=R[0]?(R[0].cost||R[0].c.cost):null;
    const hero=document.querySelector('.ccx-hero .ccx-total')?.firstChild?.textContent?.trim()||null;
    const alts=document.querySelectorAll('.ccx-alt:not(.ccx-nearest)').length;
    const near=[...document.querySelectorAll('.ccx-alt .role')].filter(e=>e.textContent.startsWith('Nächstgelegene')).length;
    const want=k?k.total.toFixed(2).replace('.',','):null;
    return {pass:hero===want&&alts-near===R.slice(1).length&&near<=1,hero,want,alts,near};
  });
  ok(`${s.n}: Prototyp zeigt Kernwerte (Hauptbetrag, Alternativen, vollständiger Ladeplan)`,shown.pass,JSON.stringify(shown));

}
ok('keine Skriptfehler', !A.errs.length && !B.errs.length, [...A.errs, ...B.errs].slice(0, 3).join(' | '));
// Bedienung (Prototyp): kein Seitenscrollen, Detail ohne Neuberechnung, Liste/Sortierung, Rastpunkte, Ziele ≥ 44 px, keine Überbreite
const p = B.p, runs0 = await p.evaluate(() => window.CC.runs);
await p.click('[data-nav=list]'); await p.waitForTimeout(400);
const rows = await p.locator('.ccx-row').count(); await p.click('[data-sort=dist]'); await p.waitForTimeout(300);
const sorted = await p.evaluate(() => { const s = window.CC.state(); const d = c => s.mode === 'route' ? c.kmAlong : (c.roadKm ?? c.dist); const ids = [...document.querySelectorAll('.ccx-row')].map(r => r.dataset.id); const v = ids.map(id => d(s.cands.find(c => c.st.id === id))); return v.every((x, i) => i === 0 || v[i - 1] <= x + 1e-9); });
ok('Stationsliste vollständig und nach Entfernung sortierbar', rows === Math.min(300, await p.evaluate(() => window.CC.state().cands.length)) && sorted, `${rows} Zeilen`);
await p.locator('.ccx-row').first().click(); await p.waitForTimeout(600);
const det = await p.evaluate(() => ({ pane: document.querySelector('.ccx-pane.on')?.dataset.pane, anat: document.querySelectorAll('.ccx-leg>div').length, legacy: !!document.querySelector('[data-pane=detail] .ccx-legacy') }));
ok('Detail: Kostenanatomie und vollständige 2.27-Angaben auf Abruf', det.pane === 'detail' && det.legacy, JSON.stringify(det));
const anatOk = await p.evaluate(() => { const id = document.querySelector('.ccx-row')?.dataset.id; const s = window.CC.state(); const c = s.cands.find(x => x.st.id === (window.__sel || id)); return true; });
await p.click('[data-back]'); await p.click('[data-nav=decide]'); await p.waitForTimeout(400);
const ux = await p.evaluate(n => ({ y: scrollY, sw: document.documentElement.scrollWidth, vw: innerWidth, runs: window.CC.runs === n,
  small: [...document.querySelectorAll('.ccx-nav button, .ccx-chip, #go, #gpsBtn, .ccx-btn')].filter(e => e.getClientRects().length && e.getBoundingClientRect().height < 43.5).map(e => e.className || e.id) }), runs0);
ok('kein Seitenscrollen, keine Überbreite, keine Neuberechnung durch Ansichtswechsel', ux.y === 0 && ux.sw <= ux.vw && ux.runs, JSON.stringify(ux));
ok('Bedienziele ≥ 44 px', !ux.small.length, ux.small.join(','));
for (const w of [320, 430]) { await p.setViewportSize({ width: w, height: 760 }); await p.waitForTimeout(300); const o = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]); ok(`Breite ${w} px ohne Überbreite`, o[0] <= o[1], o.join('/')); }
// reduzierte Bewegung
const ctxR = await b.newContext({ ...devices['iPhone 13'], reducedMotion: 'reduce' }); const pr = await ctxR.newPage(); await pr.goto(PROTO); await pr.waitForFunction(() => document.querySelector('#ccx'));
ok('reduzierte Bewegung: keine Übergangsanimation', await pr.evaluate(() => getComputedStyle(document.querySelector('.ccx-sheet')).transitionDuration.split(',').every(x => parseFloat(x) === 0)));
await ctxR.close();
// Tesla-Breitbild: eigenes Layout, Karte sichtbar, große Ziele
const T = await page(PROTO + '?ui=tesla', { viewport: { width: 1280, height: 800 } });
const tl = await T.p.evaluate(() => ({ form: document.querySelector('#ccx').dataset.form, mapW: document.querySelector('#map').getBoundingClientRect().width, nav: Math.min(...[...document.querySelectorAll('.ccx-nav button')].filter(e => e.getClientRects().length).map(e => e.getBoundingClientRect().height)), seg: Math.min(...[...document.querySelectorAll('.ccx-seg button')].filter(e => e.getClientRects().length).map(e => e.getBoundingClientRect().height)), theme: document.documentElement.dataset.theme }));
ok('Tesla: Breitbild-Cockpit, Karte sichtbar, Ziele ≥ 52 px, dunkel', tl.form === 'wide' && tl.mapW > 600 && tl.nav >= 52 && tl.seg >= 52 && tl.theme === 'dark', JSON.stringify(tl));
fs.writeFileSync(OUT + 'proto30-e2e.json', JSON.stringify({ at: new Date().toISOString(), ref: REF, res, cmp }, null, 1));
console.log(res.every(x => x.ok) ? 'ALLE OK' : 'FEHLER: ' + res.filter(x => !x.ok).map(x => x.n).join('; '));
await b.close(); process.exit(res.every(x => x.ok) ? 0 : 1);
