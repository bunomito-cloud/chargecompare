// Gemeinsame Hilfen für echte End-to-End-Läufe (echte Netzwerke, iPhone-Emulation, persistentes Profil)
import { chromium, devices } from '/opt/node-tools/node_modules/playwright/index.mjs';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

export const BASE = process.env.CC_URL || 'http://127.0.0.1:8765/';
export const OUT = new URL('./artifacts/', import.meta.url).pathname;
fs.mkdirSync(OUT, { recursive: true });

// 2.27: Testvoraussetzung Ortsverzeichnis (Orts-/PLZ-Vorschläge): wird in der CI gebaut/geholt und liegt lokal nicht im Repository.
// Fehlt es, wird der veröffentlichte Stand (gleiche Dateien wie live) einmalig geladen – ohne Konto, ohne Kosten.
export function ensurePlaces() {
  const dir = new URL('../app/data/places/', import.meta.url).pathname;
  if (fs.existsSync(dir + 'places.json') && fs.existsSync(dir + 'plz.json')) return true;
  fs.mkdirSync(dir, { recursive: true });
  const live = process.env.PLACES_URL || 'https://bunomito-cloud.github.io/chargecompare/data/places/';
  try { for (const f of ['places.json', 'plz.json']) execFileSync('curl', ['-sf', '--max-time', '120', live + f, '-o', dir + f]); return true; }
  catch (e) { for (const f of ['places.json', 'plz.json']) fs.rmSync(dir + f, { force: true }); console.error('Ortsverzeichnis nicht verfügbar – Vorschlagstests nicht aussagekräftig:', e.message); return false; }
}

export async function launch(profileDir, { timezoneId = 'Europe/Berlin' } = {}) {
  ensurePlaces();
  const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: '127.0.0.1,localhost' } : undefined;
  const ctx = await chromium.launchPersistentContext(profileDir, { ...devices['iPhone 13'], proxy, locale: 'de-DE', timezoneId, ignoreHTTPSErrors: false });
  const page = ctx.pages()[0] || await ctx.newPage();
  const log = [];
  page.on('console', m => { if (['error', 'warning'].includes(m.type())) log.push(`[${m.type()}] ${m.text()}`); });
  page.on('pageerror', e => log.push(`[pageerror] ${e.message}`));
  page.on('requestfailed', r => log.push(`[reqfail] ${r.url().slice(0, 120)} ${r.failure()?.errorText}`));
  return { ctx, page, log };
}

export async function open(page) {
  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.CC);
}

// Ergebnis-Zusammenfassung aus dem App-Zustand (für das Protokoll)
export async function summary(page) {
  return page.evaluate(() => {
    const r = window.CC.state(); if (!r) return null;
    const statusCount = {};
    for (const c of r.cands) { const s = c.offer ? c.offer.status : (c.offers.find(o => o.energy != null)?.status || 'UNBEKANNT'); statusCount[s] = (statusCount[s] || 0) + 1; }
    const ops = {}; for (const c of r.cands) ops[c.st.src] = (ops[c.st.src] || 0) + 1;
    return {
      mode: r.mode, where: r.where?.short || r.pts?.map(p => p.short).join(' → '), routeKm: r.routeKm && Math.round(r.routeKm),
      stations: r.cands.length, bySource: ops, priced: r.cands.filter(c => c.offer).length, statusCount,
      kmCoverage: r.mode === 'route' ? [Math.round(Math.min(...r.cands.map(c => c.kmAlong))), Math.round(Math.max(...r.cands.map(c => c.kmAlong)))] : null,
      pricedKm: r.mode === 'route' ? r.cands.filter(c => c.offer).map(c => Math.round(c.kmAlong)).sort((a, b) => a - b) : null,
      trip: r.trip ? { arrivePct: Math.round(r.trip.arrivePct), noStop: r.trip.noStop } : null,
      sources: r.sources.map(s => `${s.ok ? 'OK' : 'FEHLER'} ${s.name}: ${s.info}`),
      recs: r.recs.map(x => ({ label: x.label, op: x.c.st.op, addr: x.c.st.addr, cc: x.c.st.cc, price: x.c.offer.energyHi ?? x.c.offer.energy, status: x.c.offer.status, tarif: x.c.offer.label, pay: x.c.offer.payText, source: x.c.offer.source, updated: x.c.offer.updated, total: Math.round((x.cost || x.c.cost).total * 100) / 100, energyKWh: Math.round(x.E || window.CC.settings().car.energyKWh), detourKm: x.c.detourKm && Math.round(x.c.detourKm * 10) / 10, kmAlong: x.c.kmAlong && Math.round(x.c.kmAlong), kw: x.c.st.maxKw, why: x.why })),
    };
  });
}

export async function searchPlace(page, q, opts = {}, retry = 1) {
  await page.click('.seg button[data-mode=place]');
  await page.fill('#place', q);
  for (const [k, v] of Object.entries(opts)) await page.fill(k, String(v));
  await page.click('#go');
  await page.waitForFunction(() => /Empfehlungen · berechnet|nicht gefunden|Fehler|HTTP|nicht erreichbar|antwortet nicht/.test(document.querySelector('#status').textContent), null, { timeout: 120000 });
  // Netzwerkstörung der Testumgebung beim Geocoding: einmal wiederholen (App meldet den Fehler korrekt)
  if (retry && /nominatim.*(nicht erreichbar|antwortet nicht)/.test(await page.textContent('#status'))) { await page.waitForTimeout(3000); return searchPlace(page, q, opts, retry - 1); }
}

export async function searchRoute(page, from, to, vias = [], opts = {}) {
  await page.click('.seg button[data-mode=route]');
  await page.fill('#from', from); await page.fill('#to', to);
  await page.evaluate(() => { document.querySelector('#vias').innerHTML = ''; });
  for (const v of vias) { await page.click('#addVia'); await page.locator('.viaIn').last().fill(v); }
  await page.locator('details.opts').evaluate(d => d.open = true);
  for (const [k, v] of Object.entries(opts)) await page.fill(k, String(v));
  await page.click('#go');
  await page.waitForFunction(() => /Empfehlungen · berechnet|nicht gefunden|Fehler|HTTP/.test(document.querySelector('#status').textContent), null, { timeout: 240000 });
}
