// Zugangsgeschützte Version (Cloudflare Worker): App-Oberfläche geschützt, offene Ladedaten weiterhin von GitHub Pages.
// <meta name="cc-data" content="https://…/chargecompare/"> setzt den Datenursprung; ohne Angabe relative Pfade (bisheriges Verhalten).
const base = typeof document !== 'undefined' ? (document.querySelector('meta[name="cc-data"]')?.content || '') : '';
export const DATA_BASE = base.replace(/\/+$/, '');
export const dataUrl = p => DATA_BASE ? `${DATA_BASE}/${String(p).replace(/^\.?\//, '')}` : p;
// Benutzertrennung auf gemeinsam genutzten Geräten: in der geschützten Version eigener Speicherbereich je Benutzer
// (<meta name="cc-user" content="<zufällige Benutzer-ID>">); öffentliche Version: bisherige Schlüssel unverändert.
const uid = typeof document !== 'undefined' ? (document.querySelector('meta[name="cc-user"]')?.content || '') : '';
export const USER_ID = /^[A-Za-z0-9_-]{8,64}$/.test(uid) ? uid : '';
export const lsKey = name => USER_ID ? `cc2.u.${USER_ID}.${name}` : `cc2.${name}`;
export const PROTECTED = !!USER_ID;
// 3.9.0: Kein Abruf wartet ohne Ende. Eine Verbindung, die weder antwortet noch abbricht (Mobilfunk, Tunnel), hielt sonst die ganze Suche an. Gilt bis zum letzten Byte.
export async function fetchIn(url, opts = {}, ms = 12000, read = r => r.json()) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms);
  try { const r = await fetch(url, { ...opts, signal: ctl.signal }); if (!r.ok) throw new Error('HTTP ' + r.status); return await read(r); }
  catch (e) { throw ctl.signal.aborted ? new Error(`keine Antwort in ${Math.round(ms / 1000)} s`) : e; }
  finally { clearTimeout(t); }
}
