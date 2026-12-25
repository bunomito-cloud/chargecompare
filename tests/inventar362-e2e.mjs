// 3.6.2: Funktionserhalt beim optischen Feinschliff. Vergleicht alle Bedienelemente, Eingaben und Warnhinweise zweier Fassungen in sechs Ansichten.
// ALT=<Adresse bisher> NEU=<Adresse neu> [UI=?ui=tesla] node tests/inventar362-e2e.mjs
import { createRequire } from 'node:module';
const { chromium, devices } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const { ALT, NEU } = process.env, b = await chromium.launch({ proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: '127.0.0.1,localhost' } : undefined });
let bad = 0, n = 0; const ok = (t, c, x = '') => { n++; if (!c) bad++; console.log(`${c ? 'OK' : 'FEHLER'} ${t}${c ? '' : ' · ' + x}`); };
// Kennung ohne Werte, die von Station oder Zeit abhängen
const scan = p => p.evaluate(() => {
  const root = document.querySelector('#ccx'), all = new Set(), now = new Set(), warn = [], vis = e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && !e.closest('details:not([open])>:not(summary)'); };
  for (const e of root.querySelectorAll('button,a[href],input,select,textarea,summary')) {
    if (e.closest('.ccx-pane') && !e.closest('.ccx-pane.on')) continue;
    const fix = ['data-mode', 'data-cur', 'data-prof', 'data-want', 'data-nav', 'data-open', 'data-act', 'data-sort', 'data-lq', 'data-theme', 'data-rate', 'data-fterm'], nur = ['data-favs', 'data-share', 'data-price', 'data-fstation', 'data-tp-skip', 'data-tp-fav', 'data-tp-profile', 'data-tp-use', 'data-back', 'data-done', 'data-nsave', 'data-geo-map', 'data-hello', 'data-go'];
    const a = fix.find(k => e.hasAttribute(k)), m = nur.find(k => e.hasAttribute(k));
    const id = e.id ? '#' + e.id : a ? `${a}=${e.getAttribute(a)}${a === 'data-fterm' && e.classList.contains('ccx-fchip') ? ':' + e.dataset.name : ''}` : m || (e.matches('.ccx-jstop>summary') ? 'summary:Ladestopp' : e.tagName === 'SUMMARY' ? 'summary:' + e.closest('details').className.split(' ')[0] + ':' + e.textContent.replace(/[\d,≈€()·–].*$/, '').trim().slice(0, 30) : e.tagName === 'A' ? 'link:' + (e.host === location.host ? 'eigene Seite' : e.host || '') : e.tagName + ':' + (e.className || e.name || ''));
    all.add(id); if (vis(e)) now.add(id);
  }
  return { all: [...all], now: [...now] };
});
// Wirklich bedienbar: ins Bild rollen und prüfen, ob ein Antippen das Element träfe. Vorhandensein allein genügt nicht (Befund 3.6.2: Profilwahl in der großen Ansicht fehlte, obwohl die verdeckte Leiste oben „da“ war)
const touch = p => p.evaluate(async () => {
  const hit = new Set(), body = document.querySelector('#ccxBody');
  for (const e of document.querySelectorAll('#ccx button,#ccx a[href],#ccx input,#ccx select,#ccx summary')) {
    if (e.closest('details:not([open])>:not(summary)') || !e.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
    if (body?.contains(e)) e.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }); const r = e.getBoundingClientRect(), t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    if (!t || !(e === t || e.contains(t) || t.contains(e) && t.closest('label'))) continue;
    const d = e.dataset, prof = d.prof || d.tpProfile; hit.add(prof ? 'Ladeprofil ' + prof : d.want ? 'Wunsch ' + d.want : e.id ? '#' + e.id : d.nav ? 'Leiste ' + d.nav : d.open ? 'öffnen ' + d.open : e.matches('.ccx-jstop>summary') ? 'aufklappen Ladestopp' : e.tagName === 'SUMMARY' ? 'aufklappen ' + e.textContent.replace(/^(Kosten im Einzelnen|Reisekosten).*/, 'Kosten').replace(/[\d,≈€()·–].*$/, '').trim().slice(0, 30) : e.tagName === 'A' ? 'Link' : Object.keys(d)[0] ? Object.keys(d)[0] : e.className.split(' ')[0] || e.tagName);
  }
  body && (body.scrollTop = 0); return [...hit];
});
const VIEWS = ['Start', 'Empfehlung', 'Stationen', 'Angaben', 'Mehr', 'Einstellungen', 'Streckenformular', 'Reiseplan'];
async function run(L) {
  const c = await b.newContext({ ...(process.env.UI ? { viewport: { width: 1180, height: 919 } } : devices['iPhone 15 Pro']), locale: 'de-DE', timezoneId: 'Europe/Berlin', serviceWorkers: 'block' }), p = await c.newPage(), out = {}, txt = {}, tch = {}; p.setDefaultTimeout(12000);
  const snap = async k => { await p.waitForTimeout(500); out[k] = await scan(p); txt[k] = await p.evaluate(() => document.querySelector('#ccx .ccx-pane.on').textContent); };
  const go = () => p.evaluate(() => { window.__r = CC.runs; document.querySelector('#search').requestSubmit(); }).then(() => p.waitForFunction(() => CC.runs > window.__r && !document.querySelector('#go').disabled, null, { timeout: 45000 }));
  const set = v => p.evaluate(v => { for (const [i, x] of Object.entries(v)) { const e = document.getElementById(i); e.value = x; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); } }, v);
  const js = s => p.evaluate(s => document.querySelector(s).click(), s);
  await p.goto(L + (process.env.UI || '')); await p.waitForFunction(() => window.CC && !document.querySelector('#go').disabled, null, { timeout: 30000 }); await p.waitForTimeout(700); await js('#search .seg button[data-mode=place]'); await snap('Start');
  await set({ current: 'any', when: '2026-12-29T14:00', place: '91522 Ansbach' }); await go(); await p.waitForTimeout(2000); await snap('Empfehlung'); tch['Empfehlung'] = await touch(p); if (!process.env.UI) { await p.click('.ccx-grip'); await p.waitForTimeout(900); tch['Empfehlung groß'] = await touch(p); await p.click('.ccx-grip'); await p.waitForTimeout(900); }
  await js('[data-nav=list]'); await snap('Stationen'); await js('.ccx-row'); await p.waitForTimeout(1500); await snap('Angaben'); tch['Angaben'] = await touch(p);
  await js('[data-nav=more]'); await snap('Mehr'); await js('[data-nav=decide]'); await js('[data-open=filter]'); await snap('Einstellungen'); await js('[data-done]');
  await js('#search .seg button[data-mode=route]'); await set({ from: '49.4521, 11.0767', to: '53.5511, 9.9937', soc: 80, socR: 80 }); await p.evaluate(() => { const e = document.querySelector('#wxPct'); if (e) { e.value = '13'; e.dispatchEvent(new Event('change', { bubbles: true })); } }); /* ab 3.7: gleicher Verbrauch wie bisher (2 °C), damit beide denselben Plan zeigen */ await snap('Streckenformular'); await go(); await p.waitForFunction(() => ['done', 'off', 'error'].includes(CC.state()?.optSet?.status), null, { timeout: 25000 }).catch(() => { }); await p.waitForTimeout(1500); await snap('Reiseplan');
  tch['Reiseplan'] = await touch(p); if (!process.env.UI) { await p.click('.ccx-grip'); await p.waitForTimeout(900); tch['Reiseplan groß'] = await touch(p); await p.click('.ccx-grip'); await p.waitForTimeout(900); }
  // Spartipp (nur zu manchen Uhrzeiten vorhanden) darf die Navigation zum ersten Ladestopp nicht aus dem Bild schieben – war bis 3.6.1 so
  const nav = process.env.UI ? null : await p.evaluate(async () => { if (!document.querySelector('.ccx-journey-main .ccx-tip')) document.querySelector('#ccxBetter').insertAdjacentHTML('afterend', '<div class="ccx-tip" role="note"><span><b>Abfahrt 18:25 spart ≈ 4,12 €</b><small>30 min später, gleiche Stopps, günstigere Tarifzeit</small></span><button type="button" class="ccx-btn">Übernehmen</button></div>'); dispatchEvent(new Event('resize')); await new Promise(r => setTimeout(r, 900)); return { knopf: document.querySelector('.ccx-nextact').getBoundingClientRect().bottom, leiste: document.querySelector('.ccx-nav').getBoundingClientRect().top }; });
  await c.close(); return { out, txt, nav, tch };
}
const [A, N] = await Promise.all([run(ALT), run(NEU)]);
for (const v of VIEWS) {
  const ersetzt = x => x === 'data-tp-profile' && N.out[v].now.some(y => y.startsWith('data-prof=')) || x.startsWith('summary:tp-more:Kosten im Einzelnen') && N.out[v].now.some(y => /^summary:tp-more:Reisekosten/.test(y)); // dieselbe Funktion bzw. Aufschlüsselung an der bereits sichtbaren Stelle
  const abfahrt = x => x === '#when' && N.out.Start.all.includes('#when'); // seit 3.7 im Formular statt in den Einstellungen
  const fehlt = A.out[v].all.filter(x => !N.out[v].all.includes(x) && !ersetzt(x)), tiefer = A.out[v].now.filter(x => !N.out[v].now.includes(x) && !ersetzt(x) && !abfahrt(x));
  ok(`${v}: alle ${A.out[v].all.length} Arten von Bedienelementen vorhanden`, !fehlt.length, fehlt.join(' | ')); ok(`${v}: nichts Sichtbares ist in ein Untermenü gewandert`, !tiefer.length, tiefer.join(' | '));
}
for (const v of Object.keys(A.tch)) { const f = A.tch[v].filter(x => !N.tch[v].includes(x)); ok(`${v}: alle ${A.tch[v].length} direkt antippbaren Bedienelemente weiter direkt antippbar`, !f.length, f.join(' | ')); }
const T = N.txt, has = (v, ...r) => r.filter(x => !x.test(T[v])).map(String).join(' ');
for (const [v, ...r] of [['Empfehlung', /€\/kWh/, /Mehrweg/, /Laden/, /kW/, /Zufahrt/, /Zugang/, /Belegung/, /Zahlung/, /WC/, /Essen/, /Einkauf/, /vergleichbar/, /bestätigt|zuletzt bekannt|unverbindlich/], ['Angaben', /Zugang – Grundlage/, /Preis – Herkunft und Gültigkeit/, /Betreiber/, /Mehrweg/, /Ladeverluste/, /Zufahrt zur Ladestation/, /Umgebung zur Ankunft/, /Sauberkeit/], ['Reiseplan', /Ankunft/, /Reisezeit/, /Reisekosten/, /Zielreserve/, /ungünstigem Verbrauch/, /Laden · geschätzt/, /€\/kWh/]]) { const m = has(v, ...r); ok(`${v}: Angaben zu Kosten, Zeit, Zugang, Umgebung und Datenqualität weiter genannt`, !m, m); }
ok('Reiseplan: Hinweis auf ältere Preise unverändert', /ältere Preise/.test(A.txt.Reiseplan) === /ältere Preise/.test(T.Reiseplan));
if (N.nav) ok('Reiseplan mit Spartipp: Navigation zum ersten Ladestopp ohne Scrollen sichtbar', N.nav.knopf <= N.nav.leiste, JSON.stringify(N.nav));
console.log(`${n - bad}/${n} Prüfpunkte bestanden`); await b.close(); process.exit(bad ? 1 : 0);
