// 2.7: Standortbestimmung (Browser-Geolocation) – nur auf Anforderung bzw. bei aktivierter Startoption,
// keine Hintergrundüberwachung, keine Speicherung der Position. Für externe Abfragen wird auf 4 Nachkommastellen
// (≈ 10 m) gerundet.
export const GPS_LABEL = 'Aktueller Standort';
const round4 = v => Math.round(v * 1e4) / 1e4;

export function geoAvailable() { return typeof navigator !== 'undefined' && !!navigator.geolocation; }

export function errText(e) {
  if (!geoAvailable()) return 'Standortbestimmung wird von diesem Browser nicht unterstützt – bitte Ort manuell eingeben.';
  if (e?.code === 1) return (typeof document !== 'undefined' && document.documentElement.dataset.ui === 'tesla') ? 'Standortfreigabe verweigert – bitte Ort oder PLZ eingeben; die Suche funktioniert unverändert. Freigabe ggf. in den Browser-Einstellungen des Fahrzeugs erlauben.' : 'Standortfreigabe verweigert – die manuelle Suche funktioniert unverändert. Freigabe ggf. in iOS-Einstellungen › Datenschutz › Ortungsdienste › Safari bzw. für die Web-App erlauben.';
  if (e?.code === 3) return 'Standort konnte nicht rechtzeitig bestimmt werden – bitte erneut versuchen oder Ort eingeben.';
  return 'Standort nicht verfügbar – bitte Ort eingeben.';
}

const toPos = p => ({ lat: round4(p.coords.latitude), lon: round4(p.coords.longitude), acc: Math.round(p.coords.accuracy || 0), at: p.timestamp || Date.now() });

export function locate({ timeout = 15000, maxAge = 60000 } = {}) {
  if (!geoAvailable()) return Promise.reject({ code: 0 });
  const once = o => new Promise((res, rej) => navigator.geolocation.getCurrentPosition(p => res(toPos(p)), rej, o));
  // HOTFIX: iPhone – genaue Ortung (GPS) kann in Gebäuden/nach der Freigabe-Abfrage ausbleiben: einmal mit Netzwerk-/WLAN-Ortung und längerem Zeitlimit nachfassen
  // (nicht bei verweigerter Freigabe). Der Standort wird nur auf Anforderung bestimmt; nichts wird gespeichert.
  return once({ enableHighAccuracy: true, timeout, maximumAge: maxAge })
    .catch(e => (e?.code === 2 || e?.code === 3) ? once({ enableHighAccuracy: false, timeout: Math.max(timeout, 20000), maximumAge: Math.max(maxAge, 120000) }).catch(() => Promise.reject(e)) : Promise.reject(e));
}

// Mitführen nur bei geöffneter App (watchPosition endet beim Schließen/Pausieren); Rückgabe: Stopp-Funktion
export function follow(onPos, onErr) {
  if (!geoAvailable()) { onErr?.({ code: 0 }); return () => { }; }
  const id = navigator.geolocation.watchPosition(p => onPos(toPos(p)), e => onErr?.(e), { enableHighAccuracy: true, maximumAge: 10000, timeout: 30000 });
  return () => navigator.geolocation.clearWatch(id);
}

export function asPlace(pos) {
  return { lat: pos.lat, lon: pos.lon, short: `${GPS_LABEL} (±${pos.acc} m)`, name: GPS_LABEL, gps: true, acc: pos.acc };
}
