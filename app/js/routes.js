// 3.0: relevante Straßenalternativen. Es werden nie Strecken erfunden: Jede Alternative wird vom Routingdienst als Straßenroute berechnet
// (Alternative des Dienstes, vom Nutzer gewünschte Strecke „über …“ oder Autobahnkorridor über einen anderen Alpenübergang).
const KM = (a, b) => { const p = Math.PI / 180, x = Math.sin((b.lat - a.lat) * p / 2) ** 2 + Math.cos(a.lat * p) * Math.cos(b.lat * p) * Math.sin((b.lon - a.lon) * p / 2) ** 2; return 12742 * Math.asin(Math.sqrt(x)); };
// Stützpunkte auf der Autobahnachse (OSM/OSRM-Geometrie, 23.12.2026) mit Fahrtrichtung (Grad) für Nord→Süd (S) und Süd→Nord (N)
export const CORRIDORS = [
  { id: 'brenner', name: 'Brenner', S: [47.050067, 11.481883, 182], N: [47.050067, 11.482024, 359] },
  { id: 'tauern', name: 'Tauern', S: [47.29997, 13.392268, 171], N: [47.300075, 13.392395, 356] },
  { id: 'gotthard', name: 'Gotthard', S: [46.71983, 8.61712, 215], N: [46.719786, 8.617211, 35] },
  { id: 'sanbernardino', name: 'San Bernardino', S: [46.499593, 9.181328, 181], N: [46.499593, 9.181328, 1] },
  { id: 'pyhrn', name: 'Pyhrn', S: [47.631214, 14.33395, 149], N: [47.628595, 14.33757, 329] },
];
export const minDist = (coords, p) => { let d = 1e9; for (const c of coords) { if (Math.abs(c[1] - p.lat) > 0.3) continue; d = Math.min(d, KM({ lat: c[1], lon: c[0] }, p)); } return d; };
export const corridorOf = coords => CORRIDORS.find(k => minDist(coords, { lat: k.S[0], lon: k.S[1] }) < 6) || null;
// Weitere Korridore für eine Route zwischen Start und Ziel (nur direkte Strecken ohne eigene Zwischenziele), sortiert nach Umwegfaktor
export function corridorCandidates(pts, coords, max = 2) {
  if (pts.length !== 2) return [];
  const [s, e] = pts, dir = s.lat > e.lat ? 'S' : 'N', [n, z] = dir === 'S' ? [s, e] : [e, s];
  if (!(n.lat > 47.15 && z.lat < 46.75)) return []; // keine Alpenquerung
  const base = KM(s, e);
  return CORRIDORS.map(k => { const v = { lat: k[dir][0], lon: k[dir][1], bearing: k[dir][2] }; return { ...k, via: v, f: (KM(s, v) + KM(v, e)) / base, on: minDist(coords, v) }; })
    .filter(k => k.on > 6 && k.f <= 1.12).sort((a, b) => a.f - b.f).slice(0, max);
}
// Anteil von B, der nicht auf A liegt (Stichprobe je ≈ 1 % der Punkte, 1,5 km Toleranz)
export function difference(a, b) {
  const st = Math.max(1, Math.floor(b.length / 120)); let n = 0, off = 0; const sa = a.filter((_, i) => i % Math.max(1, Math.floor(a.length / 3000)) === 0);
  for (let i = 0; i < b.length; i += st) { n++; if (minDist(sa, { lat: b[i][1], lon: b[i][0] }) > 1.5) off++; }
  return n ? off / n : 0;
}
// Sinnvolle Alternativen: deutlich andere Führung, höchstens 25 % langsamer, nicht von einer anderen Route in Strecke UND Zeit klar übertroffen
export function relevantRoutes(main, alts, max = 2) {
  const out = [];
  for (const a of [...alts].sort((x, y) => (y.wanted ? 1 : 0) - (x.wanted ? 1 : 0) || x.min - y.min)) {
    if (!a.wanted && a.min > main.min * 1.25) continue;
    if (difference(main.coords, a.coords) < 0.08) continue;
    if (!a.wanted && [main, ...out].some(o => o.min <= a.min * 0.97 && o.km <= a.km * 1.005)) continue;
    if (out.some(o => difference(o.coords, a.coords) < 0.08)) continue;
    out.push(a); if (out.length >= max) break;
  }
  return out;
}
// Name aus tatsächlich befahrenen Straßen: Übergang bzw. die Autobahnen, die nur diese Route nutzt
export function routeLabel(r, others = []) {
  const k = corridorOf(r.coords), refs = x => { const m = {}; for (const s of x.segments || []) if (s.ref) m[s.ref] = (m[s.ref] || 0) + s.km; return m; };
  const mine = refs(r), oth = others.map(refs), uniq = Object.entries(mine).filter(([ref, km]) => km > 15 && !oth.some(o => (o[ref] || 0) > km * 0.6)).sort((a, b) => b[1] - a[1]).slice(0, 2).map(x => x[0]);
  if (r.wantedVia) return `über ${r.wantedVia}`;
  return k ? `über ${k.name}${uniq.length ? ` (${uniq.join(', ')})` : ''}` : uniq.length ? `über ${uniq.join(' und ')}` : null;
}
