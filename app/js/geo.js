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
// 3.7.1: Hat Safari die Website erlaubt und nur iOS ohne Nachfrage abgelehnt, liegt die Lösung in den Einstellungen: nach der Rückkehr einmal von selbst neu fragen. Nur in Safari, dort gibt es keine 24-Stunden-Zählung.
export const retryOnReturn = e => e?.code === 1 && e.perm === 'granted' && e.ms < SILENT_MS && geoContext() === 'safari';
const setDenial = d => { try { if (d) localStorage.setItem(lsKey('geo.deny'), JSON.stringify(d)); else localStorage.removeItem(lsKey('geo.deny')); } catch { } };
export const lastDenied = () => !!denial();
export function lockedUntil(now = Date.now()) { const d = denial(), c = geoContext(); return d?.silent && d.ctx === c && LOCKING.has(c) && now >= d.at && now < d.at + LOCK_MS ? d.at + LOCK_MS : 0; }
function noteDenial(e) { const n = (denial()?.n || 0) + 1; setDenial({ at: Date.now(), n, silent: e.ms < SILENT_MS, ctx: geoContext() }); e.n = n; e.until = lockedUntil(); }
const lockError = until => ({ code: 1, fresh: true, locked: true, until, n: denial()?.n || 0 });
const CTX = { tesla: 'Tesla', safari: 'Safari', homescreen: 'Home-Bildschirm-App', browser: 'Browser-App', inapp: 'in anderer App', other: 'Browser' };
// 3.7.2: „Safari“ ist nur die Browserkennung. Dieselbe Kennung hat die Browseransicht, in der andere Apps Links öffnen; ihre Ortung läuft getrennt (iOS: „In-App-Webbrowsing“). Unterscheiden kann eine Seite das nicht.
// Außerdem fragt WebKit die Ortungsdienste je Domain (WKGeolocationProviderIOS → CoreLocationGeolocationProvider::requestAuthorization(registrableDomain)): Eine Domain kann gesperrt sein, während andere Websites funktionieren.
// Erst der Wechsel nach Safari (openSafari, Kennzeichen „standort“ in der Adresse) trennt beide Fälle.
let direct = false; export const openedInSafari = () => { direct = true; };
// 3.4.5 Safari: Vor der Website-Einstellung entscheiden die iOS-Ortungsdienste (WKGeolocationProviderIOS „Step 1“: CoreLocation; bei Ablehnung ohne Nachfrage sofort Code 1).
// Eine Ablehnung in unter 0,5 s hat deshalb niemand angetippt: Dann hilft kein erneutes Antippen, sondern nur einer der beiden Schalter. Erlaubt die Website (perm), ist es der von iOS.
const safariSteps = perm => { const ios = 'iOS-Einstellungen › Datenschutz & Sicherheit › Ortungsdienste: einschalten, darunter „Safari-Websites“ auf „Beim Verwenden der App“', site = 'In Safari Seitenmenü neben der Adresse › Website-Einstellungen › Standort: „Erlauben“';
  return perm === 'granted' ? (direct ? 'Auch direkt in Safari wurde der Standort sofort abgelehnt, obwohl diese Website erlaubt ist. Die Sperre gilt dann nur für diese Adresse, nicht für andere Websites. Bitte „Diagnose kopieren“ und senden.' : 'Diese Website ist erlaubt, trotzdem wurde der Standort sofort abgelehnt. Möglicherweise wurde die Seite aus einer anderen App geöffnet: Das sieht aus wie Safari, hat aber eine eigene Standortfreigabe. „In Safari öffnen“ fragt dort neu.') : `Der Standort wurde ohne Nachfrage abgelehnt. Beide Schalter müssen erlauben:\n1. ${ios}.\n2. ${site}.`; };
// Erste Ablehnung: nur erneutes Antippen nötig. Hinweise auf Einstellungen erst, wenn der Browser bei einer nachweislich neuen Anfrage wieder abgelehnt hat.
export function errText(e) {
  if (!geoAvailable()) return 'Standortbestimmung wird von diesem Browser nicht unterstützt – bitte Ort manuell eingeben.';
  const c = geoContext(), diag = e?.code ? ` (Diagnose: G${e.code}${e.fresh ? 'n' : ''} · ${CTX[c]}${e.ms != null ? ` · ${e.ms} ms` : ''}${e.perm ? ` · ${e.perm}` : ''}${/Origin does not/.test(e.message || '') ? ' · Seite gesperrt' : ''}${direct ? ' · direkt in Safari' : ''}${e.n > 1 ? ` · ${e.n}× abgelehnt` : ''}${e.locked ? ' · nicht erneut gefragt' : ''}${globalThis.CC?.version ? ` · v${globalThis.CC.version}` : ''})` : '';
  if (e?.code === 1) {
    if (c === 'tesla') return 'Standortfreigabe verweigert – bitte Ort oder PLZ eingeben; die Suche funktioniert unverändert. Erneutes Antippen fragt neu; Freigabe ggf. in den Browser-Einstellungen des Fahrzeugs erlauben.' + diag;
    if (e.until) {
      const d = new Date(e.until), at = `${d.toLocaleDateString('de-DE', { weekday: 'long' })}, ${d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr`;
      return `iOS lehnt die Standortabfrage hier ohne Nachfrage ab${c === 'homescreen' ? ' (das Symbol hat eine eigene Freigabe, unabhängig von Safari)' : ''}. Jeder weitere Versuch verlängert diese Sperre um 24 Stunden. ChargeCompare fragt deshalb bis ${at} nicht mehr. Ohne Freigabe geht es sofort weiter: Standort auf der Karte wählen.` + diag;
    }
    if (c === 'safari' && e.ms < SILENT_MS) return `${safariSteps(e.perm)}\nSofort ohne Freigabe: Standort auf der Karte wählen.` + diag;
    if (!e.fresh) return 'Standort wurde nicht freigegeben. Bitte noch einmal antippen – ChargeCompare fragt dann neu. Die Suche nach Ort oder PLZ funktioniert unverändert.' + diag;
    const why = c === 'homescreen' ? 'iOS führt die Freigabe für das Symbol auf dem Home-Bildschirm getrennt von Safari. In Safari geöffnet gilt deren eigene Freigabe.'
      : c === 'inapp' ? 'Die Seite läuft gerade innerhalb einer anderen App; dort gilt deren Standortfreigabe, nicht die von Safari. Bitte die Adresse in Safari öffnen.'
        : c === 'safari' ? 'Neben der Website-Einstellung gibt es einen zweiten Schalter: iOS-Einstellungen › Datenschutz & Sicherheit › Ortungsdienste › Safari-Websites.'
          : 'Bitte die Standortfreigabe für diesen Browser prüfen.';
    return `Der Browser hat auch eine neue Standortanfrage abgelehnt. ${why} Die Suche nach Ort oder PLZ funktioniert unverändert.` + diag;
  }
  if (e?.code === 3) return 'Standort konnte nicht rechtzeitig bestimmt werden – bitte erneut versuchen oder Ort eingeben.' + diag;
  return 'Standort nicht verfügbar – bitte erneut versuchen oder Ort eingeben.' + diag;
}

const toPos = p => ({ lat: round4(p.coords.latitude), lon: round4(p.coords.longitude), acc: Math.round(p.coords.accuracy || 0), at: p.timestamp || Date.now() });

// 3.4.1: WebKit (Safari, alle iOS-Browser) merkt sich eine Ablehnung für die gesamte Lebensdauer der geladenen Seite: Danach meldet jede weitere Abfrage sofort
// „verweigert“, ohne den Browser zu fragen – auch wenn die Freigabe inzwischen erteilt ist (WebCore Geolocation::startRequest, isDenied()). ChargeCompare bleibt oft
// tagelang geladen. Nach einer Ablehnung fragt deshalb ein frisches, unsichtbares Dokument derselben Adresse (geo.html); der Browser entscheidet dann wirklich neu.
// Pro Antippen höchstens eine neue Freigabe-Anfrage, kein automatisches Wiederholen: iOS kann wiederholte Ablehnungen 24 Stunden sperren, jede Anfrage verlängert das.
let blocked = false, frame = null, running = null, reloaded = false;
export const afterReload = () => { reloaded = true; }; // Seite wurde für die Abfrage neu geladen: eine Ablehnung ist dann bereits eine neue Entscheidung
const dropFrame = () => { frame?.remove(); frame = null; };
globalThis.addEventListener?.('pageshow', e => { if (e.persisted) { blocked = false; dropFrame(); } }); // Rückkehr aus dem Seitenzwischenspeicher: WebKit setzt den Vermerk zurück
async function source() {
  if (!blocked || typeof document === 'undefined' || !document.body) return navigator.geolocation;
  if (!frame) {
    const f = document.createElement('iframe'); f.src = 'geo.html'; f.title = 'Standortabfrage'; f.tabIndex = -1; f.setAttribute('aria-hidden', 'true'); f.allow = 'geolocation';
    f.style.cssText = 'position:fixed;left:0;bottom:0;width:1px;height:1px;border:0;opacity:0;pointer-events:none';
    const ready = await new Promise(r => { f.onload = () => r(true); f.onerror = () => r(false); setTimeout(() => r(false), 6000); document.body.append(f); });
    let ok = false; try { ok = ready && !!f.contentWindow.navigator.geolocation; } catch { }
    if (!ok) { f.remove(); return navigator.geolocation; }
    frame = f;
  }
  return frame.contentWindow.navigator.geolocation;
}
const isFresh = g => reloaded || (!!frame && g !== navigator.geolocation);
const permState = async () => { try { return (await navigator.permissions.query({ name: 'geolocation' })).state; } catch { return null; } };
// Anfragen aus dem Hintergrund (Start, Rückkehr) gehen auf dem iPhone verloren oder gelten als abgelehnt: warten, bis die Seite sichtbar ist
const visible = () => typeof document === 'undefined' || document.visibilityState !== 'hidden' ? Promise.resolve() : new Promise(r => { const f = () => { if (document.visibilityState !== 'hidden') { document.removeEventListener('visibilitychange', f); r(); } }; document.addEventListener('visibilitychange', f); });
const failure = (e, fresh, t0) => ({ code: e?.code || 2, message: e?.message || '', fresh, ms: Math.round(performance.now() - t0) });
function refused() { dropFrame(); blocked = true; } // nächstes Antippen: neues Dokument

async function ask({ timeout, maxAge, force }) {
  const until = force ? 0 : lockedUntil(); if (until) throw lockError(until);
  await visible(); const g = await source(), fresh = isFresh(g), t0 = performance.now();
  const once = o => new Promise((res, rej) => {
    const guard = setTimeout(() => rej({ code: 3, message: 'keine Antwort des Browsers' }), 60000 + o.timeout); guard.unref?.(); // unbeantwortete Freigabe-Abfrage: nicht endlos „wird bestimmt“
    g.getCurrentPosition(p => { clearTimeout(guard); res(toPos(p)); }, e => { clearTimeout(guard); rej(failure(e, fresh, t0)); }, o);
  });
  try {
    // HOTFIX: iPhone – genaue Ortung (GPS) kann in Gebäuden/nach der Freigabe-Abfrage ausbleiben: einmal mit Netzwerk-/WLAN-Ortung und längerem Zeitlimit nachfassen (nicht bei verweigerter Freigabe)
    const pos = await once({ enableHighAccuracy: true, timeout, maximumAge: maxAge }).catch(async e => {
      if (e.code === 1) throw e;
      if (e.code === 2) await new Promise(r => setTimeout(r, 700)); // „noch keine Position“ direkt nach der Freigabe: kurz warten
      return once({ enableHighAccuracy: false, timeout: Math.max(timeout, 20000), maximumAge: Math.max(maxAge, 120000) }).catch(x => Promise.reject(x.code === 1 ? x : e));
    });
    setDenial(null); return pos;
  } catch (e) { if (e.code === 1) { refused(); noteDenial(e); e.perm = await permState(); } throw e; }
}
// Der Standort wird nur auf Anforderung bestimmt; nichts wird gespeichert. Doppeltes Antippen: eine gemeinsame Anfrage.
export function locate({ timeout = 15000, maxAge = 60000, force = false } = {}) {
  if (!geoAvailable()) return Promise.reject({ code: 0 });
  return running ??= ask({ timeout, maxAge, force }).finally(() => { running = null; });
}

// Mitführen nur bei geöffneter App (watchPosition endet beim Schließen/Pausieren); Rückgabe: Stopp-Funktion
export function follow(onPos, onErr) {
  if (!geoAvailable()) { onErr?.({ code: 0 }); return () => { }; }
  const until = lockedUntil(); if (until) { onErr?.(lockError(until)); return () => { }; }
  let stopped = false, stop = () => { };
  visible().then(source).then(g => {
    if (stopped) return; const fresh = isFresh(g), t0 = performance.now();
    const id = g.watchPosition(p => onPos(toPos(p)), e => { const x = failure(e, fresh, t0); if (x.code === 1) { refused(); noteDenial(x); } if (!stopped) onErr?.(x); }, { enableHighAccuracy: true, maximumAge: 10000, timeout: 30000 });
    stop = () => { try { g.clearWatch(id); } catch { } };
  });
  return () => { stopped = true; stop(); };
}

export function asPlace(pos) {
  return { lat: pos.lat, lon: pos.lon, short: `${GPS_LABEL} (±${pos.acc} m)`, name: GPS_LABEL, gps: true, acc: pos.acc };
}
