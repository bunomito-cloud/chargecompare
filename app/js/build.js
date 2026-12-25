// 3.5.1 Versionswächter. Praxisfehler 25.12.2026: Eine offene bzw. aus dem Hintergrund geholte App rechnete nach einer Auslieferung mit dem alten Programm
// weiter (alte Zugangsregel, frische Daten). Jetzt vergleicht die App ihre eigene Kennung mit build.json der Auslieferung: beim Start, bei jeder Rückkehr und vor jeder Suche.
// BUILD setzt die Auslieferung (prototype/deploy_tech.py, deploy_prod.py). Ohne Kennung (Entwicklung) ist der Wächter aus.
import { lsKey } from './config.js';
export const BUILD = '__CC_BUILD__';
export const live = b => /^[0-9a-f]{7,40}$/.test(b);
// 'ok' | 'old' | 'unknown' (offline, Datei fehlt, unlesbar: nie sperren)
export function compare(own, remote) { const r = remote && typeof remote.commit === 'string' ? remote.commit : ''; return !live(own) || !live(r) ? 'unknown' : r === own ? 'ok' : 'old'; }
export const MAX_TRIES = 2, TRY_MS = 10 * 60e3;
// Schutz vor Endlosschleifen: höchstens zwei Neuladungen je Zielstand in zehn Minuten (Zwischenspeicher des Servers kann kurz nachhinken)
export function nextTry(prev, to, now = Date.now()) { const n = prev?.to === to && now - prev.at < TRY_MS ? prev.n : 0; return n >= MAX_TRIES ? null : { to, n: n + 1, at: now }; }
// Kennungen aller geladenen Programmdateien (prototype/stamp.py): weicht eine ab, stammt das laufende Programm aus zwei Fassungen
export const mixed = (own, seen) => live(own) && (seen || []).some(x => x !== own);
let last = { at: -1e12, s: 'unknown', to: null }, running = null;
const ask = async () => {
  if (!live(BUILD)) return last = { at: Date.now(), s: 'unknown', to: null };
  try { const r = await fetch(new URL(`build.json?t=${Date.now()}`, document.baseURI), { cache: 'no-store' }); const j = r.ok ? await r.json() : null; last = { at: Date.now(), s: live(j?.commit) && mixed(BUILD, globalThis.__ccb) ? 'old' : compare(BUILD, j), to: j?.commit || null }; }
  catch { last = { at: Date.now(), s: 'unknown', to: null }; }
  return last;
};
export function check(maxAge = 30e3) { return Date.now() - last.at < maxAge ? Promise.resolve(last) : running ||= ask().finally(() => { running = null; }); }
const wait = ms => new Promise(r => setTimeout(r, ms));
// Liegt die neue Fassung vollständig bereit? Prüfsummen aller Programmdateien; der Abruf erneuert zugleich den Zwischenspeicher. Ohne bestand.json (ältere Auslieferung) nicht prüfbar: true
export async function complete(to, base = document.baseURI) {
  try {
    const q = await fetch(new URL(`bestand.json?t=${Date.now()}`, base), { cache: 'no-store' }); if (q.status === 404) return true;
    const j = await q.json(); if (j.commit !== to) return false;
    return (await Promise.all(Object.entries(j.files).map(async ([f, want]) => { const r = await fetch(new URL(f, base), { cache: 'reload' }); return r.ok && [...new Uint8Array(await crypto.subtle.digest('SHA-256', await r.arrayBuffer()))].map(x => x.toString(16).padStart(2, '0')).join('') === want; }))).every(Boolean);
  } catch { return false; }
}
// Erst neu laden, wenn alles bereitliegt. false = Grenze erreicht (Hinweis statt Schleife), 'later' = Auslieferung noch unvollständig
export async function renew(to) {
  const KEY = lsKey('build'); let prev = null; try { prev = JSON.parse(sessionStorage.getItem(KEY) || 'null'); } catch { }
  const t = nextTry(prev, to); if (!t) return false;
  const end = Date.now() + 20e3; while (!(await Promise.race([complete(to), wait(12e3)]))) { if (Date.now() > end) return 'later'; await wait(3000); }
  try { sessionStorage.setItem(KEY, JSON.stringify(t)); } catch { return false; } // ohne Merker keine Schleifensicherung
  location.reload(); return true;
}
// Service Worker: eigener Zuständiger der Seite (nicht nur der des Programmverzeichnisses) sucht nach neuer Fassung; Antwort auf seine Nachfrage weist die App als „mit Wächter“ aus
export function watchWorker() {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.addEventListener('message', e => { if (e.data?.cc === 'build?') e.ports[0]?.postMessage(BUILD); }); navigator.serviceWorker.startMessages?.();
}
export const updateWorker = () => navigator.serviceWorker?.getRegistration?.(location.href).then(r => r?.update()).catch(() => { });
