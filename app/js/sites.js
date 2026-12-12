// Standortdaten: Zusammenführen von Meldungen desselben Standorts, Abgleich mit OpenStreetMap-Ladestationen,
// Standortname getrennt vom Betreiber, Navigationsziel und Kennzeichnung der Positionsqualität.
// Grundsätze: Ein Standortname wird nur übernommen, wenn die OSM-Ladestation desselben Betreibers auf der
// benannten Fläche liegt (Parkplatz, Markt, Hotel …) oder selbst so benannt ist – nie wegen bloßer Nähe.
// Widersprüche zwischen Quellen werden angezeigt, nicht still aufgelöst.
import { haversine } from './core.js';

export const SDEG = 0.25;
const STOP = new Set(('gmbh ag se co kg mbh kgaa ug aktiengesellschaft gesellschaft und the of service services solutions solution mobility emobility e mobil mobilität elektromobilität energie energy energies charging charge charger stadtwerke werke gruppe group deutschland germany holding international europe netz netze strom ladeinfrastruktur smart power plus inc ltd bv b v nv sa spa srl s r l stations station de der die das für fuer').split(' '));
export const opTokens = s => new Set(String(s || '').toLowerCase().replace(/n-ergie/g, 'nergie').replace(/[^a-z0-9äöüß]+/g, ' ').split(' ').filter(w => w.length >= 3 && !STOP.has(w)));
const meet = (a, b) => { for (const x of a) if (b.has(x)) return true; return false; };
export const sameOperator = (a, b) => !!a && !!b && (a.trim().toLowerCase() === b.trim().toLowerCase() || meet(opTokens(a), opTokens(b)));
const normAddr = a => String(a || '').toLowerCase().replace(/straße/g, 'str').replace(/[^a-z0-9äöüß]/g, '');
// Rechtsform am Ende weglassen – der vollständige Betreibername bleibt in den Details sichtbar
export const shortOp = op => String(op || '').replace(/\s*(?:&\s*Co\.?\s*)?\b(GmbH(?:\s*&\s*Co\.?\s*KG)?|AG\s*(?:und|&)\s*Co\.?\s*KG|mbH|AG|SE|KG|KGaA|UG(?:\s*\(haftungsbeschränkt\))?|e\.\s?K\.|S\.p\.A\.|SpA|S\.r\.l\.|Srl|B\.V\.|BV|N\.V\.|Ltd\.?)\s*$/i, '').replace(/[,\s]+$/, '').trim() || String(op || '');
const m = km => Math.round(km * 1000);

// Preisgleichheit je Stromart: nur Meldungen mit identischen Tarifen werden zu einem Standort zusammengeführt
function priceSig(st) {
  const by = {};
  for (const g of st.groups) for (const i of g.r) (by[g.cur] ||= new Set()).add(JSON.stringify(st.rates[i]?.p || null));
  return by;
}
const sigCompatible = (a, b) => Object.keys(a).every(c => !b[c] || (a[c].size === b[c].size && [...a[c]].every(x => b[c].has(x))));
const groupSig = st => JSON.stringify(st.groups.map(g => [g.cur, g.kw, [...g.conn].sort(), g.n, g.r.map(i => st.rates[i]?.p)]).sort());

// AFIR-Meldungen desselben Betreibers an derselben Stelle (≤ 30 m oder gleiche Adresse ≤ 120 m) zu einem Standort zusammenführen.
// Unterschiedliche Betreiber, Preise oder Fahrzeugtypen (Tesla) bleiben getrennte Einträge; Leistungsstufen bleiben getrennte Gruppen.
export function groupSites(list) {
  const out = [], grid = new Map(), key = (la, lo) => `${Math.round(la * 500)}_${Math.round(lo * 500)}`;
  for (const st of list) {
    if (st.src !== 'afir') { out.push(st); continue; }
    const [ky, kx] = key(st.lat, st.lon).split('_').map(Number), sig = priceSig(st);
    let host = null;
    for (let a = -1; a <= 1 && !host; a++) for (let b = -1; b <= 1 && !host; b++) for (const h of grid.get(`${ky + a}_${kx + b}`) || []) {
      if (h.isTesla !== st.isTesla || !sameOperator(h.op, st.op) || !sigCompatible(h._sig, sig) || !sigCompatible(sig, h._sig)) continue;
      const d = haversine(h, st) * 1000;
      if (d <= 30 || (d <= 120 && h.addr && normAddr(h.addr) === normAddr(st.addr))) { host = h; break; }
    }
    if (!host) { const h = { ...st, ids: [st.id], reports: [{ id: st.id, lat: st.lat, lon: st.lon, sig: groupSig(st), n: st.groups.reduce((s, g) => s + (g.n || 0), 0) }], _sig: sig }; out.push(h); (grid.get(key(st.lat, st.lon)) || grid.set(key(st.lat, st.lon), []).get(key(st.lat, st.lon))).push(h); continue; }
    // zusammenführen: Tarife entdoppeln, Gruppen umnummerieren
    const rates = [...host.rates], rkey = rates.map(r => JSON.stringify(r?.p || null));
    const map = st.rates.map(r => { const k = JSON.stringify(r?.p || null); let i = rkey.indexOf(k); if (i < 0) { i = rates.push(r) - 1; rkey.push(k); } else if (r?.u && (!rates[i].u || r.u > rates[i].u)) rates[i] = { ...rates[i], u: r.u }; return i; });
    host.groups = [...host.groups, ...st.groups.map(g => ({ ...g, r: g.r.map(i => map[i]) }))];
    host.rates = rates; host.ids.push(st.id);
    host.reports.push({ id: st.id, lat: st.lat, lon: st.lon, sig: groupSig(st), n: st.groups.reduce((s, g) => s + (g.n || 0), 0) });
    if (st.updated > host.updated) host.updated = st.updated;
  }
  for (const h of out) {
    if (!h.reports) continue;
    delete h._sig;
    // identische Tarife entdoppeln (AFIR meldet je Ladepunkt einen eigenen Tarifeintrag)
    const rk = [], rates = [], map = h.rates.map(r => { const k = JSON.stringify(r?.p || null); let i = rk.indexOf(k); if (i < 0) { i = rates.push(r) - 1; rk.push(k); } else if (r?.u && (!rates[i].u || r.u > rates[i].u)) rates[i] = { ...rates[i], u: r.u }; return i; });
    h.rates = rates; h.groups = h.groups.map(g => ({ ...g, r: [...new Set(g.r.map(i => map[i]))] }));
    if (h.reports.length === 1) { delete h.reports; delete h.ids; }
    // gleiche Stromart/Leistung/Stecker/Tarif -> eine Gruppe; Steckertypen zählen nie als zusätzliche Ladepunkte
    const gm = new Map();
    for (const g of h.groups) { const k = JSON.stringify([g.cur, g.kw, [...g.conn].sort(), [...new Set(g.r)].sort()]); const x = gm.get(k); if (x) x.n += g.n || 0; else gm.set(k, { ...g, r: [...new Set(g.r)] }); }
    h.groups = [...gm.values()];
    if (!h.reports) continue;
    // identische Meldungen an exakt gleicher Position: möglicherweise doppelt gemeldet – nicht still abziehen, sondern kennzeichnen
    const same = h.reports.filter(r => haversine(r, h.reports[0]) * 1000 < 3 && r.sig === h.reports[0].sig).length;
    h.twins = same >= 2 ? same : 0;
  }
  return out;
}

// OCM-Einträge, die eine Maschinendaten-Station doppeln: gleicher Betreiber ≤ 80 m, Betreiber unbekannt ≤ 80 m, oder ≤ 25 m in jedem Fall
export function ocmDuplicate(o, near) {
  for (const s of near) {
    const d = haversine(o, s) * 1000;
    if (d <= 25) return true;
    if (d <= 80 && (!o.op || !s.op || sameOperator(o.op, s.op) || o.op === o.name)) return true;
  }
  return false;
}

// OSM-Ladestationen (Pipeline-Datensätze [lat, lon, name, op, cap, site, kind, x])
const csObj = r => ({ lat: r[0], lon: r[1], name: r[2] || '', op: r[3] || '', cap: r[4] ?? null, site: r[5] || '', kind: r[6] || '', x: r[7] || {} });
export function attachOSM(stations, csTiles, ok) {
  const stats = { checked: 0, matched: 0, named: 0, moved: 0 };
  for (const st of stations) {
    st.pos = posInfo(st, null, ok); if (!ok) continue;
    const y = Math.floor(st.lat / SDEG), x = Math.floor(st.lon / SDEG), near = [];
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const r of csTiles.get(`${y + a}_${x + b}`) || []) if (Math.abs(r[0] - st.lat) < 0.0015 && Math.abs(r[1] - st.lon) < 0.0025) near.push(csObj(r));
    stats.checked++;
    const ot = opTokens(st.op), hit = [], anon = [];
    for (const c of near) {
      const d = haversine(st, c) * 1000, ct = new Set([...opTokens(c.op), ...opTokens(c.x.b)]);
      if (ct.size && ot.size && meet(ot, ct) && d <= 80) hit.push({ ...c, d });
      else if (!ct.size && d <= 25) anon.push({ ...c, d });
    }
    let osm = null;
    if (hit.length) {
      hit.sort((a, b) => a.d - b.d);
      // mehrere OSM-Objekte desselben Betreibers am Standort: zusammen betrachten (Kapazität nur, wenn bei allen angegeben)
      const same = hit.filter(c => haversine(c, hit[0]) * 1000 <= 60);
      osm = { ...hit[0], how: 'op', n: same.length, cap: same.every(c => c.cap != null) ? same.reduce((s, c) => s + c.cap, 0) : null, site: same.find(c => c.site)?.site || '', kind: same.find(c => c.site)?.kind || '', name: same.find(c => c.name)?.name || '' };
    } else if (anon.length === 1) osm = { ...anon[0], how: 'near', n: 1 };
    if (!osm) { st.pos = posInfo(st, null, ok); continue; }
    stats.matched++;
    st.osm = osm;
    if (osm.how === 'op') {
      const sn = osm.site || osm.name;
      if (sn && !sameOperator(sn, st.op)) { st.siteName = sn; st.siteKind = osm.site ? osm.kind : ''; stats.named++; }
      st.nav = { lat: osm.lat, lon: osm.lon, src: 'osm' };
      if (osm.d > 25) stats.moved++;
    }
    st.pos = posInfo(st, osm, ok);
  }
  return stats;
}

function posInfo(st, osm, ok) {
  const base = st.src === 'afir' ? 'Betreibermeldung (AFIR)' : st.src === 'ndw' ? 'Betreibermeldung (NDW)' : st.src === 'ocm' ? 'Community-Angabe (Open Charge Map)' : st.src === 'kwi' ? 'Kilowatt Index' : 'Quelle';
  if (!osm) return { level: 'unconfirmed', text: `Position laut ${base}, nicht unabhängig bestätigt${ok ? ' – keine passende Ladestation in OpenStreetMap' : ' (OSM-Abgleich nicht verfügbar)'}` };
  if (osm.how === 'near') return { level: 'near', text: `Position laut ${base}; ${m(osm.d / 1000)} m daneben ist in OpenStreetMap eine Ladestation ohne Betreiberangabe erfasst – Zuordnung nicht gesichert` };
  if (osm.d <= 25) return { level: 'confirmed', text: `Ladeposition durch OpenStreetMap bestätigt (Abweichung ${Math.round(osm.d)} m)` };
  return { level: 'moved', text: `${base} liegt ${Math.round(osm.d)} m neben der in OpenStreetMap erfassten Ladestation desselben Betreibers – Navigation führt zur OSM-Ladeposition` };
}

// Anzeige: „Standort – Betreiber“ (Standort nur, wenn belegt)
export const stTitle = st => st.siteName ? `${st.siteName} – ${shortOp(st.op) || st.name}` : (st.op || st.name || '');
export const navPoint = st => st.nav || { lat: st.lat, lon: st.lon, src: st.src };
const KIND = { Parkplatz: 'Parkplatz', Parkhaus: 'Parkhaus' };
export const siteLine = st => st.siteName ? `${st.siteName}${st.siteKind ? ' (' + (KIND[st.siteKind] || st.siteKind) + ')' : ''} · Betreiber ${st.op}` : '';

// Ladepunkte: Zahl laut Hauptquelle + Abgleich mit OSM-Kapazität; Widersprüche werden genannt
export function pointsInfo(st, points) {
  const notes = [];
  if (st.reports?.length > 1) notes.push(`${st.reports.length} Meldungen am selben Standort zusammengefasst`);
  if (st.twins >= 2) notes.push(`${st.twins} Meldungen mit identischer Position und Ausstattung – mögliche Doppelmeldung`);
  if (st.npoints && st.nconn > st.npoints) notes.push(`${st.nconn} Anschlüsse, ${st.npoints} gleichzeitig nutzbare Ladepunkte laut OCM`);
  const cap = st.osm?.how === 'op' ? st.osm.cap : null;
  let state = 'single';
  if (cap != null) {
    if (cap === points) { state = 'agree'; notes.push(`OpenStreetMap nennt ebenfalls ${cap}`); }
    else { state = 'conflict'; notes.push(`OpenStreetMap nennt ${cap} – Angaben widersprechen sich`); }
  } else if (st.twins >= 2) state = 'doubt';
  return { n: points, state, notes, text: `${points} Ladepunkt${points === 1 ? '' : 'e'}${state === 'conflict' ? ` (OSM: ${cap})` : state === 'doubt' ? ' (ggf. doppelt gemeldet)' : ''}` };
}

// Quellenabgleich für die Detailansicht
export function crossCheck(st, points) {
  const rows = [], osm = st.osm;
  const pi = pointsInfo(st, points);
  if (st.siteName) rows.push(['Standort', `${st.siteName}${st.siteKind ? ' (' + st.siteKind + ')' : ''} – laut OpenStreetMap liegt die Ladestation des Betreibers ${osm.site ? 'auf dieser Fläche' : 'unter diesem Namen'}`, 'ok']);
  else rows.push(['Standort', osm?.how === 'op' ? 'OpenStreetMap nennt keinen Standortnamen' : 'kein Standortname belegt (Name wird nicht aus bloßer Nähe abgeleitet)', 'unk']);
  if (osm?.how === 'op') rows.push(['Betreiber', `${st.op}${osm.op || osm.x.b ? ' · OSM: ' + (osm.op || osm.x.b) : ''}`, 'ok']);
  else rows.push(['Betreiber', `${st.op || 'unbekannt'} (nur eine Quelle)`, 'unk']);
  rows.push(['Position', st.pos?.text || '–', st.pos?.level === 'confirmed' ? 'ok' : st.pos?.level === 'moved' ? 'warn' : 'unk']);
  rows.push(['Ladepunkte', `${pi.text}${pi.notes.length ? ' – ' + pi.notes.join('; ') : ''}`, pi.state === 'agree' ? 'ok' : pi.state === 'conflict' || pi.state === 'doubt' ? 'warn' : 'unk']);
  if (osm?.how === 'op' && osm.x.a && /private|customers|no/.test(osm.x.a)) rows.push(['Zugang (OSM)', osm.x.a === 'customers' ? 'nur für Kunden' : osm.x.a, 'warn']);
  return rows;
}
