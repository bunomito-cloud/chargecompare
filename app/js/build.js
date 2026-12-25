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
let last = { at: -1e12, s: 'unknown', to: null }, running = null;
const ask = async () => {
  if (!live(BUILD)) return last = { at: Date.now(), s: 'unknown', to: null };
  try { const r = await fetch(new URL(`build.json?t=${Date.now()}`, document.baseURI), { cache: 'no-store' }); const j = r.ok ? await r.json() : null; last = { at: Date.now(), s: compare(BUILD, j), to: j?.commit || null }; }
  catch { last = { at: Date.now(), s: 'unknown', to: null }; }
  return last;
};
export function check(maxAge = 30e3) { return Date.now() - last.at < maxAge ? Promise.resolve(last) : running ||= ask().finally(() => { running = null; }); }
const wait = ms => new Promise(r => setTimeout(r, ms));
// Programmdateien am Zwischenspeicher vorbei neu holen, dann neu laden. false = Grenze erreicht (Hinweis statt Schleife)
export async function renew(to) {
  const KEY = lsKey('build'); let prev = null; try { prev = JSON.parse(sessionStorage.getItem(KEY) || 'null'); } catch { }
  const t = nextTry(prev, to); if (!t) return false;
  try { sessionStorage.setItem(KEY, JSON.stringify(t)); } catch { return false; } // ohne Merker keine Schleifensicherung
  const files = new Set([location.href.split('#')[0], ...performance.getEntriesByType('resource').map(e => e.name).filter(u => u.startsWith(location.origin) && /\.(js|css|html)(\?|$)/.test(u))]);
  await Promise.race([Promise.allSettled([...files].map(u => fetch(u, { cache: 'reload' }))), wait(6000)]);
  location.reload(); return true;
}
// Service Worker: eigener Zuständiger der Seite (nicht nur der des Programmverzeichnisses) sucht nach neuer Fassung; Antwort auf seine Nachfrage weist die App als „mit Wächter“ aus
export function watchWorker() {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.addEventListener('message', e => { if (e.data?.cc === 'build?') e.ports[0]?.postMessage(BUILD); }); navigator.serviceWorker.startMessages?.();
}
export const updateWorker = () => navigator.serviceWorker?.getRegistration?.(location.href).then(r => r?.update()).catch(() => { });
