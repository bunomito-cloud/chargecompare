// Fahrzeugdaten-Adapter (3.1): eine Stelle, an der ein Akkustand in die Planung gelangt. Heute nur lokale Quellen (Eingabe, Link);
// eine spätere Fahrzeugschnittstelle müsste dieselbe Form liefern. Keine Netzabfrage, keine Zugangsdaten.
// Form: { socPct: 1–100, source: 'link'|…, at: ISO-Zeit|null }
const MAX_AGE_MIN = 180; // älterer Akkustand wird nicht übernommen
export function fromHash(hash, now = new Date()) { // …#soc=63 oder …#soc=63&at=2026-06-10T08:00:00Z – der Teil hinter # wird nie an einen Server gesendet
  const q = new URLSearchParams(String(hash || '').replace(/^#/, '')), raw = q.get('soc'); if (raw == null || !/^\d{1,3}([.,]\d+)?$/.test(raw)) return null;
  const v = Math.round(Number(raw.replace(',', '.'))); if (!(v >= 1 && v <= 100)) return null;
  const at = q.get('at'), t = at ? new Date(at) : null; if (at && (isNaN(t) || (now - t) / 6e4 > MAX_AGE_MIN || t - now > 5 * 6e4)) return null;
  return { socPct: v, source: 'link', at: t ? t.toISOString() : null };
}
