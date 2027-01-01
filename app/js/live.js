// 3.7.9: Belegung und Störungen für Deutschland. Quelle: MobiData BW (NVBW, Land Baden-Württemberg), offene Schnittstelle OCPDB, Datenlizenz Deutschland – Namensnennung 2.0,
// ohne Schlüssel und Registrierung. Sie bündelt die amtlichen AFIR-Zustandsmeldungen der Betreiber bundesweit.
// Zuordnung ausschließlich über die amtliche Kennung derselben Betreibermeldung – nie über Nähe oder Namen. Ohne Treffer bleibt der Zustand „unbekannt“.
// Schonender Abruf: höchstens 3 gleichzeitig, je Antwort unter 500 Einträge, 4 min Zwischenspeicher, bei „zu viele Anfragen“ sofort Schluss. Abgefragt werden Stationspunkte und feste Gitterfelder, nie der eigene Standort.
export const LIVE_HOST = 'https://api.mobidata-bw.de/ocpdb/api/public', LIVE_SOURCE = 'MobiData BW (dl-de/by-2-0)';
const UID = { chargecloud: 'datex2_chargecloud', eco_movement: 'datex2_ecomovement', enbw: 'datex2_enbw', wirelane: 'datex2_wirelane', ewe: 'datex2_ewe', e_clearing: 'datex2_e_clearing_net', tesla: 'datex2_tesla', smatrics: 'datex2_smatrics', eulektro: 'datex2_eulektro', inergia: 'datex2_inergia' };
export const FRESH_MS = 4 * 6e4, CELL = [0.05, 0.08], MAX_CELLS = 24, STUCK_H = 48, OUT_MAX_H = 24, OLD_D = 30, LIMIT = 450;
// Kennung unserer Station („chargecloud:<id>“) → Schlüssel der Statusquelle; null = Betreiber dort nicht enthalten
export function liveKey(id) { const i = String(id || '').indexOf(':'), u = i > 0 && Object.hasOwn(UID, id.slice(0, i)) && UID[id.slice(0, i)]; return u ? `${u}|${id.slice(i + 1)}` : null; }
const keysOf = st => (st.ids?.length ? st.ids : [st.id]).map(liveKey);
export const hasLive = st => st.src === 'afir' && keysOf(st).some(Boolean);

const FREE = new Set(['AVAILABLE']), BUSY = new Set(['CHARGING', 'BLOCKED', 'RESERVED']), DOWN = new Set(['OUTOFORDER', 'INOPERATIVE']), GONE = new Set(['REMOVED', 'PLANNED']);
// Zustand eines Ladepunkts: 0 frei, 1 belegt, 2 gestört, 3 unbekannt, null = nicht (mehr) vorhanden. Seit Tagen „lädt“ oder seit Wochen unverändert „frei“ ist keine verlässliche Meldung; eine Störung gilt nur 24 h als aktuell.
// 4 = ältere Störungsmeldung: Die Quelle behält einen Zustand, bis genau dieser Ladepunkt neu gemeldet wird. Ein frischer Datenstrom belegt deshalb nicht, dass eine alte Störung noch besteht.
export function pointState(e, now = Date.now()) {
  if (GONE.has(e.status) || (e.presence && e.presence !== 'PRESENT')) return null;
  const h = e.status_last_updated ? (now - new Date(e.status_last_updated)) / 36e5 : NaN; if (!Number.isFinite(h)) return 3; if (DOWN.has(e.status)) return h <= OUT_MAX_H ? 2 : 4; if (h > OLD_D * 24) return 3;
  return FREE.has(e.status) ? 0 : BUSY.has(e.status) ? (h > STUCK_H ? 3 : 1) : 3;
}
const blank = at => ({ at, dc: [0, 0, 0, 0], ac: [0, 0, 0, 0], old: { dc: 0, ac: 0 }, oldAt: null }); // old: davon früher gestört gemeldet, in „unbekannt“ mitgezählt
// Antwort → Map Schlüssel → { at, dc:[frei, belegt, gestört, unbekannt], ac:[…] }; Stand = letzter Eingang der Betreibermeldung bei der Quelle
export function parseLive(items, stamps, now = Date.now()) {
  const out = new Map();
  for (const l of Array.isArray(items) ? items : []) {
    const at = stamps[l.source]; if (!at || !l.original_id) continue; const all = blank(at), pools = l.charging_pool || [];
    for (const p of pools) {
      const own = blank(at);
      for (const e of p.evses || []) { const s = pointState(e, now); if (s == null) continue; const k = (e.connectors || []).some(c => /^DC/.test(c.power_type || '')) ? 'dc' : 'ac'; for (const x of [own, all]) { x[k][s === 4 ? 3 : s]++; if (s === 4) { x.old[k]++; if (!x.oldAt || e.status_last_updated > x.oldAt) x.oldAt = e.status_last_updated; } } }
      if (p.original_uid) out.set(`${l.source}|${p.original_uid}`, own);
    }
    out.set(`${l.source}|${l.original_id}`, all);
  }
  return out;
}
// Eintrag im gemeinsamen Statusformat (core.stationStatus). Mehrere zusammengefasste Meldungen werden addiert; fehlt eine, zählen ihre Ladepunkte als „ohne Meldung“.
// 3.9.7: Melden zwei Plattformen dieselben Säulen (st.multi), zählt je Stromart die mit den meisten Zustandsangaben, nicht die Summe.
export function liveStatus(st, map) {
  if (st.multi && st.ids?.length) {
    const by = new Map(); for (const id of st.ids) { const f = id.split(':')[0]; (by.get(f) || by.set(f, []).get(f)).push(id); }
    const l = [...by.values()].map(ids => liveStatus({ ...st, multi: false, ids }, map)).filter(Boolean); if (!l.length) return null;
    const n = a => a.reduce((x, y) => x + y, 0), said = a => a[0] + a[1] + a[2], best = k => l.reduce((a, b) => said(b[k]) - said(a[k]) || n(b[k]) - n(a[k]) ? (said(b[k]) - said(a[k]) || n(b[k]) - n(a[k])) > 0 ? b : a : a), dc = best('dc'), ac = best('ac'), total = (st.groups || []).reduce((s, g) => s + (g.n || 0), 0), open = Math.max(0, total - n(dc.dc) - n(ac.ac));
    const used = n(dc.dc) && n(ac.ac) ? [dc, ac] : n(dc.dc) ? [dc] : [ac], at = used.map(x => x.at).sort()[0], oldAt = used.map(x => x.oldAt).filter(Boolean).sort().pop() || null;
    return { src: 'bw', at, dc: dc.dc, ac: ac.ac, old: { dc: dc.old.dc, ac: ac.old.ac }, oldAt, ...(open ? { u: [0, 0, 0, open] } : {}) };
  }
  const sum = { src: 'bw', ...blank(null) }; let hit = 0, open = 0; const ids = st.ids?.length ? st.ids : [st.id];
  for (const id of ids) { const x = map.get(liveKey(id)); if (!x) { open += st.reports?.find(r => r.id === id)?.n || 1; continue; } hit++; for (const k of ['dc', 'ac']) x[k].forEach((n, i) => { sum[k][i] += n; }); for (const k of ['dc', 'ac']) sum.old[k] += x.old[k]; if (x.oldAt && (!sum.oldAt || x.oldAt > sum.oldAt)) sum.oldAt = x.oldAt; if (!sum.at || x.at < sum.at) sum.at = x.at; }
  if (!hit) return null; if (open) sum.u = [0, 0, 0, open]; return sum;
}

// ---------- Abruf ----------
const store = new Map(), done = new Map(), flight = new Map(); let stamps = null, stampAt = 0, pause = 0; // store: Schlüssel → Zustand; done: Abfrage → Zeitpunkt
const get = async (path, { ms = 15000, f = globalThis.fetch } = {}) => {
  const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
  try { const r = await f(LIVE_HOST + path, { signal: c.signal, credentials: 'omit', referrerPolicy: 'no-referrer' }); if (r.status === 429) pause = Date.now() + 2 * 6e4; if (!r.ok) throw new Error(`HTTP ${r.status}`); return await r.json(); } finally { clearTimeout(t); }
};
const Q = '&exclude_source_uid=bnetza_api';
export const pointQuery = st => `/ocpi/3.0/locations?lat=${st.lat.toFixed(4)}&lon=${st.lon.toFixed(4)}&radius=150&limit=60${Q}`;
export const cellOf = st => `${Math.floor(st.lat / CELL[0])}_${Math.floor(st.lon / CELL[1])}`;
export function cellQuery(k) { const [a, b] = k.split('_').map(Number), n = (v, s) => (v * s).toFixed(2); return `/ocpi/3.0/locations?lat_min=${n(a, CELL[0])}&lat_max=${n(a + 1, CELL[0])}&lon_min=${n(b, CELL[1])}&lon_max=${n(b + 1, CELL[1])}&limit=${LIMIT}${Q}`; }
const fresh = (q, now) => now - (done.get(q) || -1e12) < FRESH_MS;
const cellSt = st => fresh(cellQuery(cellOf(st)), Date.now()) || fresh(pointQuery(st), Date.now());
export const needPoints = sts => sts.filter(st => hasLive(st) && !cellSt(st));
export function needCells(sts, now = Date.now()) { // dichteste und nächste zuerst: Reihenfolge der übergebenen Liste
  const c = []; for (const st of sts) if (hasLive(st)) { const k = cellOf(st); if (!c.includes(k) && !fresh(cellQuery(k), now)) c.push(k); if (c.length >= MAX_CELLS) break; } return c;
}
// Gemeinsame Warteschlange: nie mehr als 3 Abfragen gleichzeitig, dieselbe Abfrage läuft nur einmal, einzelne Stationen gehen vor Gitterfeldern
const jobs = []; let active = 0, stampRun = null;
const pump = () => { while (active < 3 && jobs.length) { const j = jobs.shift(); active++; j().finally(() => { active--; pump(); }); } };
const loadStamps = opt => (stamps && Date.now() - stampAt <= FRESH_MS ? Promise.resolve() : stampRun ||= get('/v1/sources', opt).then(j => { stamps = Object.fromEntries((j.items || []).filter(s => s.realtime_status === 'ACTIVE' && s.realtime_data_updated_at).map(s => [s.uid, s.realtime_data_updated_at])); stampAt = Date.now(); }).finally(() => { stampRun = null; }));
const load = (q, opt) => { if (!flight.has(q)) flight.set(q, new Promise((ok, no) => {
  jobs[q.includes('radius=') ? 'unshift' : 'push'](async () => { try { if (Date.now() < pause) throw new Error('Pause'); const j = await get(q, opt); for (const [k, v] of parseLive(j.items, stamps)) store.set(k, v); done.set(q, Date.now()); ok(); } catch (e) { no(e); } finally { flight.delete(q); } }); pump(); })); return flight.get(q); };
// Lädt die Abfragen; Fehler werden gezählt, nie geworfen
export async function loadLive(queries, opt = {}) {
  if (!queries.length) return { ok: 0, bad: 0 }; if (Date.now() < pause) return { ok: 0, bad: queries.length };
  try { await loadStamps(opt); } catch { return { ok: 0, bad: queries.length }; }
  const r = await Promise.allSettled(queries.map(q => load(q, opt))), ok = r.filter(x => x.status === 'fulfilled').length; return { ok, bad: r.length - ok };
}
export const liveOf = st => hasLive(st) ? liveStatus(st, store) : null;
export function resetLive() { store.clear(); done.clear(); stamps = null; stampAt = 0; pause = 0; }
