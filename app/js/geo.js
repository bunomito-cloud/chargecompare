// 2.7: Standortbestimmung (Browser-Geolocation) – nur auf Anforderung bzw. bei aktivierter Startoption,
// keine Hintergrundüberwachung, keine Speicherung der Position. Für externe Abfragen wird auf 4 Nachkommastellen
// (≈ 10 m) gerundet.
import { lsKey } from './config.js';
export const GPS_LABEL = 'Aktueller Standort';
const round4 = v => Math.round(v * 1e4) / 1e4;

export function geoAvailable() { return typeof navigator !== 'undefined' && !!navigator.geolocation; }

// Umgebung: iOS führt Standortfreigaben für Safari, Home-Bildschirm-App und Seiten innerhalb anderer Apps getrennt
export function geoContext(nav = globalThis.navigator, doc = globalThis.document) {
  if (doc?.documentElement?.dataset?.ui === 'tesla') return 'tesla';
  const ua = nav?.userAgent || '', ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && nav?.maxTouchPoints > 1);
  if (!ios) return 'other';
  if (nav.standalone) return 'homescreen';
  return /Version\/[\d.]+.*Safari\//.test(ua) ? 'safari' : /CriOS|FxiOS|EdgiOS|OPT\//.test(ua) ? 'browser' : 'inapp';
}
// 3.4.4: iOS-Sperre. Außerhalb von Safari (Symbol auf dem Home-Bildschirm, andere Apps) zählt WebKit Ablehnungen je Hostname. Ab zwei lehnt es 24 Stunden lang ohne Nachfrage ab,
// und JEDER weitere Versuch startet diese 24 Stunden neu (WKWebGeolocationPolicyDecider: _denyActiveChallenge → _addChallengeCount). Deshalb: letzte Ablehnung merken (nur auf dem Gerät,
// keine Position), nie ungefragt abfragen und nach einer Ablehnung ohne Nachfrage bis zum Ablauf nicht mehr anfragen, außer der Nutzer verlangt es ausdrücklich.
const LOCK_MS = 24 * 36e5, SILENT_MS = 500, LOCKING = new Set(['homescreen', 'browser', 'inapp']);
const denial = () => { try { return JSON.parse(localStorage.getItem(lsKey('geo.deny'))) || null; } catch { return null; } };
const setDenial = d => { try { if (d) localStorage.setItem(lsKey('geo.deny'), JSON.stringify(d)); else localStorage.removeItem(lsKey('geo.deny')); } catch { } };
export const lastDenied = () => !!denial();
export function lockedUntil(now = Date.now()) { const d = denial(), c = geoContext(); return d?.silent && d.ctx === c && LOCKING.has(c) && now >= d.at && now < d.at + LOCK_MS ? d.at + LOCK_MS : 0; }
function noteDenial(e) { const n = (denial()?.n || 0) + 1; setDenial({ at: Date.now(), n, silent: e.ms < SILENT_MS, ctx: geoContext() }); e.n = n; e.until = lockedUntil(); }
const lockError = until => ({ code: 1, locked: true, until, n: denial()?.n || 0 });
const CTX = { tesla: 'Tesla', safari: 'Safari', homescreen: 'Home-Bildschirm-App', browser: 'Browser-App', inapp: 'in anderer App', other: 'Browser' };
// 3.4.5/3.7.3: Eine Ablehnung in unter 0,5 s hat niemand angetippt. Der Grund ist von hier aus nicht feststellbar; die Meldung nennt deshalb nur den nächsten Schritt.
const SITE_OFF = 'In Safari steht diese Website auf „Ablehnen“ (Seitenmenü neben der Adresse › Website-Einstellungen › Standort).';
export function errText(e) {
  if (!geoAvailable()) return 'Standortbestimmung wird von diesem Browser nicht unterstützt – bitte Ort manuell eingeben.';
  const c = geoContext(), diag = e?.code ? ` (Diagnose: G${e.code} · ${CTX[c]}${e.ms != null ? ` · ${e.ms} ms` : ''}${e.perm ? ` · ${e.perm}` : ''}${/Origin does not/.test(e.message || '') ? ' · Seite gesperrt' : ''}${e.auto ? ' · ohne Antippen' : ''}${e.n > 1 ? ` · ${e.n}× abgelehnt` : ''}${e.locked ? ' · nicht erneut gefragt' : ''}${globalThis.CC?.version ? ` · v${globalThis.CC.version}` : ''})` : '';
  if (e?.code === 1) {
    if (c === 'tesla') return 'Standortfreigabe verweigert – bitte Ort oder PLZ eingeben; die Suche funktioniert unverändert. Erneutes Antippen fragt neu; Freigabe ggf. in den Browser-Einstellungen des Fahrzeugs erlauben.' + diag;
    if (e.until) {
      const d = new Date(e.until), at = `${d.toLocaleDateString('de-DE', { weekday: 'long' })}, ${d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr`;
      return `iOS lehnt die Standortabfrage hier ohne Nachfrage ab${c === 'homescreen' ? ' (das Symbol hat eine eigene Freigabe, unabhängig von Safari)' : ''}. Jeder weitere Versuch verlängert diese Sperre um 24 Stunden. ChargeCompare fragt deshalb bis ${at} nicht mehr. Ohne Freigabe geht es sofort weiter: Standort auf der Karte wählen.` + diag;
    }
    if (c === 'safari' && e.ms < SILENT_MS) return `Der Standort wurde sofort abgelehnt. ${e.perm === 'denied' ? SITE_OFF : '„Neu abfragen“ öffnet eine einfache Seite, die direkt nach dem Antippen fragt; deine Eingaben bleiben.'}\nOhne Freigabe geht es weiter mit: Standort auf der Karte wählen.` + diag;
    return `Standort wurde nicht freigegeben. ${c === 'inapp' ? 'Die Seite läuft gerade innerhalb einer anderen App; dort gilt deren Standortfreigabe, nicht die von Safari. ' : ''}Bitte noch einmal antippen – ChargeCompare fragt dann neu. Die Suche nach Ort oder PLZ funktioniert unverändert.` + diag;
  }
  if (e?.code === 3) return 'Standort konnte nicht rechtzeitig bestimmt werden – bitte erneut versuchen oder Ort eingeben.' + diag;
  return 'Standort nicht verfügbar – bitte erneut versuchen oder Ort eingeben.' + diag;
}

const toPos = p => ({ lat: round4(p.coords.latitude), lon: round4(p.coords.longitude), acc: Math.round(p.coords.accuracy || 0), at: p.timestamp || Date.now() });

// WebKit (Safari, alle iOS-Browser) merkt sich eine Ablehnung für die Lebensdauer der geladenen Seite: Danach meldet jede weitere Abfrage sofort „verweigert“, ohne den Browser zu fragen
// (WebCore Geolocation::startRequest, isDenied()). Nötig ist dann ein neues Hauptdokument: standort.html, dort fragt wieder ein Antippen.
// 3.7.3: 3.4.1–3.7.2 fragten stattdessen über einen unsichtbaren Rahmen oder von selbst nach dem Neuladen. Beides hat auf dem echten iPhone nie einen Standort geliefert; entfernt.
let blocked = false, running = null;
const webkit = () => !['tesla', 'other'].includes(geoContext());
export const spent = () => blocked && webkit(), needsPage = () => spent() && !lockedUntil(); // Tesla und andere Browser fragen in derselben Seite wirklich neu
globalThis.addEventListener?.('pageshow', e => { if (e.persisted) blocked = false; }); // Rückkehr aus dem Seitenzwischenspeicher: WebKit setzt den Vermerk zurück
const permState = async () => { try { return (await navigator.permissions.query({ name: 'geolocation' })).state; } catch { return null; } };
// Abfragen ohne Antippen (Start, Mitführen) erst, wenn die Seite wirklich vorn ist: sichtbar, im Vordergrund und 2 s ruhig. Eine Ablehnung dabei sperrt sonst auch das spätere Antippen.
export function settled(ms = webkit() ? 2000 : 0) {
  return new Promise(res => { let since = null; const look = () => { if (document.visibilityState === 'hidden' || (ms && document.hasFocus && !document.hasFocus())) since = null; else { since ??= performance.now(); if (performance.now() - since >= ms) return res(); } setTimeout(look, 200); }; look(); });
}
const failure = (e, t0, auto) => ({ code: e?.code || 2, message: e?.message || '', auto, ms: Math.round(performance.now() - t0) });
export const deniedOnPage = ms => noteDenial({ ms }); export const granted = () => setDenial(null);
// 3.7.3: wie in 2.7 ohne await vor getCurrentPosition – die Abfrage gehört noch zum Antippen
function ask({ timeout, maxAge, force, auto }) {
  const until = force ? 0 : lockedUntil(); if (until) return Promise.reject(lockError(until));
  const t0 = performance.now(), once = o => new Promise((res, rej) => {
    const guard = setTimeout(() => rej({ code: 3, message: 'keine Antwort des Browsers' }), 60000 + o.timeout); guard.unref?.(); // unbeantwortete Freigabe-Abfrage: nicht endlos „wird bestimmt“
    navigator.geolocation.getCurrentPosition(p => { clearTimeout(guard); res(toPos(p)); }, e => { clearTimeout(guard); rej(failure(e, t0, auto)); }, o);
  });
  // HOTFIX: iPhone – genaue Ortung (GPS) kann in Gebäuden/nach der Freigabe-Abfrage ausbleiben: einmal mit Netzwerk-/WLAN-Ortung und längerem Zeitlimit nachfassen (nicht bei verweigerter Freigabe)
  return once({ enableHighAccuracy: true, timeout, maximumAge: maxAge }).catch(async e => {
    if (e.code === 1) throw e;
    if (e.code === 2) await new Promise(r => setTimeout(r, 700)); // „noch keine Position“ direkt nach der Freigabe: kurz warten
    return once({ enableHighAccuracy: false, timeout: Math.max(timeout, 20000), maximumAge: Math.max(maxAge, 120000) }).catch(x => Promise.reject(x.code === 1 ? x : e));
  }).then(pos => { granted(); return pos; }, async e => { if (e.code === 1) { blocked = true; noteDenial(e); e.perm = await permState(); } throw e; });
}
// Der Standort wird nur auf Anforderung bestimmt; nichts wird gespeichert. Doppeltes Antippen: eine gemeinsame Anfrage.
export function locate({ timeout = 15000, maxAge = 60000, force = false, auto = false } = {}) {
  if (!geoAvailable()) return Promise.reject({ code: 0 });
  return running ??= ask({ timeout, maxAge, force, auto }).finally(() => { running = null; });
}

// Mitführen nur bei geöffneter App (watchPosition endet beim Schließen/Pausieren); Rückgabe: Stopp-Funktion
export function follow(onPos, onErr, tap = false) {
  if (!geoAvailable()) { onErr?.({ code: 0 }); return () => { }; }
  const until = lockedUntil(); if (until) { onErr?.(lockError(until)); return () => { }; }
  let stopped = false, stop = () => { };
  const run = () => {
    if (stopped) return; if (spent()) { if (tap) onErr?.({ code: 1, ms: 0 }); return; } const g = navigator.geolocation, t0 = performance.now();
    const id = g.watchPosition(p => onPos(toPos(p)), e => { const x = failure(e, t0, !tap); if (x.code === 1) { blocked = true; noteDenial(x); } if (!stopped) onErr?.(x); }, { enableHighAccuracy: true, maximumAge: 10000, timeout: 30000 });
    stop = () => { try { g.clearWatch(id); } catch { } };
  };
  if (tap) run(); else settled().then(run);
  return () => { stopped = true; stop(); };
}

export function asPlace(pos) {
  return { lat: pos.lat, lon: pos.lon, short: `${GPS_LABEL} (±${pos.acc} m)`, name: GPS_LABEL, gps: true, acc: pos.acc };
}
