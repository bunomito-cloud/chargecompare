// Abnahme 2.6 Datenqualität, Tariftransparenz, Zahlungssicherheit – echte Daten, iPhone-Emulation.
// Referenzfall GETEC / E-Center Schätz (generisch geprüft, keine Sonderlösung im Code), Infrastruktur am Standort/Umgebung,
// Fußweg-Routing inkl. Ausfall, Empfehlungen mit Nutzbarkeit, Route, Datenerhalt.
import { launch, open, OUT, BASE } from './e2e-lib.mjs';
import fs from 'node:fs';

const prof = '/tmp/claude-0/s/469257935097/scratchpad/prof-26';
fs.rmSync(prof, { recursive: true, force: true });
const { ctx, page, log } = await launch(prof);
const tag = BASE.startsWith('https') ? 'live' : 'lokal';
const R = {}; const fails = []; const info = {};
const check = (id, ok, msg) => { (R[id] ||= []).push((ok ? 'OK ' : 'FEHLER ') + msg); if (!ok) fails.push(`${id}: ${msg}`); };
const errs = [];
page.on('pageerror', e => errs.push(e.message));
page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|blocked by CORS policy/.test(m.text())) errs.push(m.text()); }); // CORS-Abweisung externer Dienste = Netzstörung

await open(page);
await page.evaluate(() => { const S = window.CC.settings(); S.ocmKey = 'proxy-injected'; localStorage.setItem('cc2.settings', JSON.stringify(S)); });
await open(page);
check('S0', /^2\.[6-9]/.test(await page.evaluate(() => window.CC.version)), 'Version ab 2.6');

async function search(q, current = 'dc', radius = 3) {
  await page.locator('details.opts').evaluate(d => d.open = true);
  await page.selectOption('#current', current);
  await page.fill('#radius', String(radius));
  const r0 = await page.evaluate(() => window.CC.runs);
  await page.click('.seg button[data-mode=place]'); await page.fill('#place', q); await page.click('#go');
  await page.waitForFunction(n => window.CC.runs > n && !document.querySelector('#go').disabled, r0, { timeout: 120000 });
  await page.waitForTimeout(400);
}
// Prüfkarte einer Station in einen Testcontainer rendern und Texte auslesen
async function cardOf(id) {
  return page.evaluate(id => {
    let box = document.querySelector('#cc-test'); if (!box) { box = document.createElement('div'); box.id = 'cc-test'; document.querySelector('#recs').after(box); }
    box.innerHTML = window.CC.cardOf(id);
    box.querySelectorAll('details').forEach(d => d.open = true);
    const a = box.querySelector('article'); if (!a) return null;
    return { facts: a.querySelector('.facts').innerText, tdet: a.querySelector('.tdet')?.innerText || '', pm: [...a.querySelectorAll('table.pm tr')].map(r => [r.className, r.innerText.replace(/\s+/g, ' ')]),
      offers: a.querySelector('ul.offers')?.innerText || '', cf: a.querySelector('details.cfd')?.innerText || '' };
  }, id);
}

// ---- S1 Referenzfall GETEC: Tarifart, Zeitfenster, Zahlung, Voraussetzungen ----
await search('Kurt-Triest-Straße 5, 90441 Nürnberg', 'ac', 1);
const st = await page.evaluate(() => { const r = window.CC.state(); const c = r.cands.find(c => /GETEC/i.test(c.st.op) && /Kurt-Triest/.test(c.st.addr));
  return c && { id: c.st.id, energy: c.offer?.energy, kind: c.offer?.kind, use: c.offer?.use, src: c.offer?.source, payBasis: c.offer?.payBasis, osmPay: c.st.osm?.x?.pay || null, osmAuth: c.st.osm?.x?.auth || null, n: c.offers.length }; });
check('S1', !!st, `GETEC-Standort gefunden${st ? ` – Preis ${st.energy} €/kWh (${st.src}), Tarifart ${st.kind}, Stufe ${st.use}, OSM-Zahlungsangaben ${JSON.stringify(st.osmPay)}/${JSON.stringify(st.osmAuth)}` : ''}`);
if (st) {
  info.getec = st;
  check('S1', st.energy != null && Math.abs(st.energy - 0.32) < 0.005, `Ad-hoc-Preis laut AFIR-Meldung ${st.energy} €/kWh (Gegenprüfung Nutzerangabe 0,32 €/kWh)`);
  const k = await cardOf(st.id);
  check('S1', !!k, 'Detailkarte darstellbar');
  if (k) {
    check('S1', /Ad-hoc ohne Registrierung · Keine Zeitfenster ausgewiesen/.test(k.facts), `Hauptanzeige Tarif: ${k.facts.split('\n').find(l => /Zeitfenster/.test(l)) || ''} ${k.facts.match(/Tarif · Zeitfenster\s*\n?(.*)/)?.[1] || ''}`);
    const pay = await page.evaluate(() => document.querySelector('#cc-test .facts .pay')?.innerText.replace(/\s+/g, ' ') || '');
    check('S1', /gesetzlich vorgeschrieben/.test(pay) && /Kartenterminal oder QR\/Browser nicht gemeldet/.test(pay), `Hauptanzeige Zahlung: ${pay}`);
    const term = k.pm.find(r => /am Kartenterminal/.test(r[1]) && /Kredit/.test(r[1]));
    const osmCc = st.osmPay && Object.keys(st.osmPay).length;
    check('S1', term && term[0] === 'unk', `Kreditkarten-Terminal nicht behauptet (${term?.[1]})${osmCc ? ' – OSM-Angaben vorhanden, aber ohne Terminal-Form' : ''}`);
    check('S1', /Kein garantierter Festpreis/.test(k.tdet) && /AFIR Art\. 5/.test(k.tdet), 'Details: kein garantierter Festpreis, Rechtsgrundlage AFIR genannt');
    check('S1', /Kartenreservierung: Höhe einer möglichen Vorautorisierung auf der Karte nicht gemeldet/.test(k.tdet), 'Kartenreservierung als „nicht gemeldet“ ausgewiesen (kein erfundener Betrag)');
    check('S1', /Konto\/App\/Karte: kein Konto, keine App, keine Registrierung/.test(k.tdet), 'Voraussetzung Ad-hoc: kein Konto');
    check('S1', /Zeitfenster: Keine Zeitfenster ausgewiesen/.test(k.offers), 'Alle Preisangaben: Zeitfenster je Angebot');
    info.getecTdet = k.tdet.split('\n').slice(0, 30).join(' | ');
  }
  await page.evaluate(id => document.querySelector(`#st-${CSS.escape(id)}`)?.click(), st.id);
  await page.waitForTimeout(800);
  const pop = await page.evaluate(() => document.querySelector('.leaflet-popup-content')?.innerText || '');
  check('S1', /Zeitfenster: Keine Zeitfenster ausgewiesen/.test(pop) && /Zahlung: Ad-hoc gesetzlich/.test(pop), `Kartenpopup: ${pop.split('\n').filter(l => /Preis:|Zeitfenster|Zahlung/.test(l)).join(' | ')}`);
}

// ---- S2 Infrastruktur am Standort vs. Umgebung, gleichnamige Filialen getrennt ----
if (st) {
  await page.waitForFunction(id => !!window.CC.comfort(id), st.id, { timeout: 60000 }).catch(() => {});
  const cf = await page.evaluate(id => { const c = window.CC.comfort(id); return c && { items: c.items.map(i => ({ key: i.key, kat: i.kat, name: i.name, d: i.d, onsite: i.onsite, sameAddr: i.sameAddr, oh: i.oh, ad: i.x.ad || '', web: i.x.web || '', st: i.state?.text || '', known: i.state?.known, open: i.state?.open })), when: c.when }; }, st.id);
  check('S2', !!cf, `Infrastruktur geladen (${cf?.items.length || 0} Einträge)`);
  if (cf) {
    const bak = cf.items.filter(i => /Kalchreuther/i.test(i.name));
    const feihl = cf.items.filter(i => /Feihl/i.test(i.name));
    info.bakeries = [...bak, ...feihl];
    check('S2', bak.length >= 2 && new Set(bak.map(b => b.key)).size === bak.length, `Kalchreuther Bäcker: ${bak.length} getrennte Einträge – ${bak.map(b => `${b.d} m${b.onsite ? ' (am Standort)' : ''}: ${b.st || 'Zustand –'}`).join(' / ')}`);
    check('S2', feihl.length >= 1 && feihl.every(f => !f.onsite), `Bäcker Feihl getrennt, in der Umgebung: ${feihl.map(f => `${f.d} m, ${f.oh}: ${f.st}`).join(' / ')}`);
    check('S2', bak.every(b => b.oh || b.known === false), 'Filiale ohne Öffnungszeiten als „unbekannt“ (nicht geschlossen)');
    const k = await cardOf(st.id);
    check('S2', /Direkt am Ladestandort/.test(k.cf) && /In der Umgebung/.test(k.cf), 'Abschnitte „Direkt am Ladestandort“ und „In der Umgebung“');
    check('S2', /nicht live bestätigt/.test(k.cf), 'Öffnungszustand als „laut veröffentlichten Öffnungszeiten, nicht live bestätigt“ gekennzeichnet');
    check('S2', /Luftlinie|Fußweg/.test(k.cf), 'Entfernungsart (Luftlinie/Fußweg) ausgewiesen');
    info.withAddr = cf.items.filter(i => i.ad).length; info.withWeb = cf.items.filter(i => i.web).length; info.cfN = cf.items.length;
    check('S2', true, `Adressen ${info.withAddr}/${info.cfN}, Websites ${info.withWeb}/${info.cfN} (nur sofern im OSM-Datenstand vorhanden)`);
    const schema = await page.evaluate(async () => (await (await fetch('data/poi/meta.json', { cache: 'no-cache' })).json()).schema || 0);
    const leg = /noch nicht enthalten – sie werden mit der nächsten wöchentlichen Datenaufbereitung ergänzt/.test(k.cf);
    check('S2', schema >= 3 ? !leg : leg, schema >= 3 ? 'Datenbestand 2.6 (Schema 3): kein Hinweis auf fehlende Felder' : `Älterer Datenbestand (Schema ${schema || 'vor 3'}): fehlende Felder (Adressen, Websites, Prüfdaten, Zahlungsangaben) gekennzeichnet`);
  }
}

// ---- S3 Fußweg-Routing: Erfolg oder sauberer Rückfall; erzwungener Ausfall ----
async function walk(block) {
  if (block) await page.route('https://routing.openstreetmap.de/**', r => r.abort());
  const rec = await page.evaluate(() => document.querySelector('#recs .rec')?.dataset.id);
  if (!rec) return { rec: null };
  await page.evaluate(id => { const d = document.querySelector(`#rec-${CSS.escape(id)} details.cfd`); d.open = false; d.open = true; }, rec);
  await page.waitForFunction(id => { const w = document.querySelector(`#rec-${CSS.escape(id)} [data-walk]`); return w && w.textContent.trim().length > 0; }, rec, { timeout: 20000 }).catch(() => {});
  const r = await page.evaluate(id => ({ walk: document.querySelector(`#rec-${CSS.escape(id)} [data-walk]`)?.textContent || '', cf: document.querySelector(`#rec-${CSS.escape(id)} details.cfd`)?.innerText || '' }), rec);
  if (block) await page.unroute('https://routing.openstreetmap.de/**');
  return { rec, ...r };
}
await search('Nürnberg Hauptbahnhof', 'dc', 3);
const w1 = await walk(false);
check('S3', !!w1.rec && /Fußweg/.test(w1.cf), `Fußweg-Anzeige: ${w1.walk || '–'} · ${(w1.cf.match(/[^\n]*Fußweg[^\n]*/) || [''])[0].slice(0, 140)}`);
info.walk = w1.walk;
await search('Fürth Seeackerstraße', 'dc', 3);
const w2 = await walk(true);
check('S3', !!w2.rec && /geschätzt/.test(w2.cf), `Router blockiert → Schätzung Luftlinie × Faktor: ${w2.walk || '–'}`);

// ---- S4 Empfehlungen: Nutzbarkeit sichtbar, ungeklärte günstigere Option nicht versteckt ----
for (const [q, cur] of [['Nürnberg Hauptbahnhof', 'dc'], ['München Hauptbahnhof', 'dc'], ['Innsbruck', 'dc'], ['1012 AB Amsterdam', 'ac']]) {
  await search(q, cur, 3);
  const r = await page.evaluate(() => [...document.querySelectorAll('#recs .rec')].map(a => ({ lab: a.querySelector('.lab').innerText, pay: a.querySelector('.facts .pay')?.innerText || '', tz: (a.querySelector('.facts').innerText.match(/Tarif · Zeitfenster\s*\n?(.*)/) || [])[1] || '', use: a.querySelector('.facts .use')?.innerText || '' })));
  check('S4', r.length > 0 && r.every(x => x.use && x.tz), `${q}: ${r.length} Empfehlungen, je mit Tarifart/Zeitfenster und Nutzbarkeitsstufe – ${r.map(x => `${x.lab.replace(/^\d+/, '')} [${x.use}] ${x.tz}`).join(' / ')}`);
  const cheap = r.find(x => /Günstigste Option/.test(x.lab));
  check('S4', !cheap || /Zahlung belegt|Ad-hoc gesetzlich/.test(cheap.use), `„Günstigste Option“ nur mit belegtem/gesetzlichem Zahlungsweg (${cheap?.use || 'keine'})`);
  const t = await page.evaluate(() => window.CC.state().cands.filter(c => c.st.isTesla).map(c => c.offers.filter(o => o.kind === 'tesla').map(o => o.kwiRows ? 'kwi' : 'x')).flat().length);
  if (t) info['tesla_' + q] = t;
}

// ---- S5 Route: Ankunftszeit und Tarif je Stopp ----
{
  await page.click('.seg button[data-mode=route]');
  await page.fill('#from', 'Nürnberg'); await page.fill('#to', 'München');
  const r0 = await page.evaluate(() => window.CC.runs);
  await page.click('#go');
  await page.waitForFunction(n => window.CC.runs > n && !document.querySelector('#go').disabled, r0, { timeout: 240000 }).catch(() => {});
  await page.waitForTimeout(500);
  const r = await page.evaluate(() => [...document.querySelectorAll('#recs .rec')].map(a => ({ lage: [...a.querySelectorAll('.facts > div')].find(d => d.querySelector('span')?.textContent === 'Lage')?.innerText || '', tz: (a.querySelector('.facts').innerText.match(/Tarif · Zeitfenster\s*\n?(.*)/) || [])[1] || '', chg: /Tarifwechsel während des Ladens/.test(a.innerText) })));
  check('S5', r.length > 0 && r.every(x => /Preis zu dieser Zeit/.test(x.lage) && x.tz), `Route: ${r.length} Stopps mit Ankunftszeit und Tarif zur Ankunft – ${r.map(x => x.lage + ' · ' + x.tz + (x.chg ? ' [Wechsel während Laden]' : '')).join(' / ')}`);
  await page.click('.seg button[data-mode=place]');
}

// ---- S6 Datenerhalt: OCM-Schlüssel und Zahlungsprofil bleiben nach Neustart erhalten ----
await page.evaluate(() => { const S = window.CC.settings(); S.profile.googlepay = true; localStorage.setItem('cc2.settings', JSON.stringify(S)); });
await open(page);
const S = await page.evaluate(() => window.CC.settings());
check('S6', S.ocmKey === 'proxy-injected' && S.profile.googlepay === true && S.profile.visa === true, `nach Neustart: OCM-Schlüssel erhalten, Profil erhalten (Google Pay ${S.profile.googlepay}, PayPal ${S.profile.paypal})`);

check('Konsole', errs.length === 0, `keine JS-Fehler (${errs.length}) ${errs.slice(0, 3).join(' | ')}`);
await ctx.close();
for (const [k, v] of Object.entries(R)) { console.log(k); for (const l of v) console.log('  ' + l); }
console.log('Info:', JSON.stringify(info, null, 1).slice(0, 4000));
fs.writeFileSync(`${OUT}/acceptance26-${tag}.json`, JSON.stringify({ R, info, fails }, null, 1));
console.log(fails.length ? `FEHLER: ${fails.length}` : 'ALLE OK');
process.exit(fails.length ? 1 : 0);
