#!/usr/bin/env node
// 3.9.1: öffentliche Ladenetze in Ländern ohne amtliches Ladepunktverzeichnis – abgeleitet aus den ausdrücklichen Zugangsangaben in OpenStreetMap (access=…).
// Ein Betreiber gilt als öffentliches Netz, wenn seine gekennzeichneten Standorte fast durchgehend öffentlich sind (Schwellen unten). Keine Auswahl von Namen, keine Orte.
// Abrechnungsplattformen und Betreiber, deren Standorte in Deutschland nicht im Register stehen, scheiden aus (Klassen „plat“ und „none“ aus build_access.py).
// Aufruf: node pipeline/build_osmnets.mjs <Ordner mit cs-Kacheln> [--places app/data/places/places.json] [--geo app/data/geo/regions.json] [--reg app/data/access/meta.json] [--out app/js/osmnets.js]
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { netKey, BIKE, hash, opKind, freeOfRegister } from '../app/js/access.js'; import { prep } from '../app/js/region.js';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
// Schreibweisen desselben Betreibers zusammenführen: Rechtsform und Ladewörter weglassen. Bleibt nur ein Orts-, Länder- oder Gattungswort („Linz AG“, „Energie GmbH“), zählt die volle Schreibweise für sich.
const LEGAL = /^(gmbh|mbh|gesmbh|ges|ag|co|kg|ohg|og|se|eg|egen|gen|reg|ev|eu|spa|srl|snc|sas|bv|nv|ltd|inc|[a-z])$/, CHARGE = /^(\w*lade\w*|\w*charg\w*|ricarica|colonnina|stazione|ccs|hpc|emobil\w*|e?mobility|elektro\w*|parkplatz)$/;
const GENERIC = /^(energie|energy|energia|strom|netz|service|services|solution|solutions|mobil|mobility|mobilità|gemeinde|stadt|stadtwerke|comune|power|green|auto|garage|parking|electric|elettrica|elektrizitätswerk|e-?werk|österreich|austria|italia|italy|deutschland|alto|adige|südtirol|tirol|kärnten|steiermark|vorarlberg|burgenland|niederösterreich|oberösterreich|trentino|lombardia|veneto|toscana|sicilia|sardegna|puglia|piemonte|friuli|liguria|umbria|lazio|marche|abruzzo|molise|campania|calabria|basilicata)$/;
export const nameKey = (op, places = new Set()) => { const t = [...new Set(String(op || '').toLowerCase().split(/[^a-z0-9äöüßàèéìòù]+/).filter(Boolean))], b = t.filter(w => !LEGAL.test(w) && !CHARGE.test(w)); return b.length > 1 || (b.length === 1 && b[0].length > 2 && !GENERIC.test(b[0]) && !places.has(b[0])) ? b.sort().join('+') : `=${netKey(op)}`; };
export const RULE = { min: 8, minClean: 5, places: 3, share: .9, open: .8 };
const YES = /^(yes|permissive)$/, NO = /^(private|no|employees|staff|residents|permit|military|restricted|key|car_sharing|bus|delivery|appointment|destination)$/;
export const passes = (e, r = RULE) => e.y >= (e.x + e.c ? r.min : r.minClean) && e.g.size >= r.places && e.y / (e.y + e.x) >= r.share && e.y / (e.y + e.x + e.c) >= r.open;
export function networks(rows, geo, regOps = {}, { rule = RULE, places } = {}) {
  const m = new Map(), neu = () => ({ y: 0, x: 0, c: 0, u: 0, g: new Set(), s: new Set() });
  for (const r of rows) {
    const x = r[7] || {}, op = r[3] || x.b || '', k = nameKey(op, places); if (!netKey(op) || BIKE.test(`${r[2]} ${op} ${x.b || ''}`) || !freeOfRegister(geo, { lat: r[0], lon: r[1] })) continue;
    if (/^(plat|none)$/.test(opKind(op, regOps))) continue;
    const e = m.get(k) || m.set(k, { k, op, keys: new Set(), wd: new Map(), all: neu(), dc: neu(), ac: neu() }).get(k), a = x.a || ''; e.keys.add(netKey(op)); if (x.wd) e.wd.set(x.wd, (e.wd.get(x.wd) || 0) + 1);
    const f = YES.test(a) ? 'y' : a === 'customers' ? 'c' : NO.test(a) ? 'x' : 'u', at = `${f}${Math.round(r[0] * 500)}_${Math.round(r[1] * 350)}`; // gezählt werden Standorte (rund 200 m), nicht Säulen
    for (const p of [e.all, x.dc || (x.kw || 0) >= 40 ? e.dc : e.ac]) { if (!p.s.has(at)) { p.s.add(at); p[f]++; } if (f === 'y') p.g.add(`${Math.round(r[0] * 20)}_${Math.round(r[1] * 20)}`); }
  }
  // Schreibweisen desselben Betreibers über die Wikidata-Kennung zusammenführen (nur bei klarer Mehrheit)
  const group = new Map();
  for (const e of m.values()) { const n = [...e.wd.values()].reduce((a, b) => a + b, 0), [w, c] = [...e.wd].sort((a, b) => b[1] - a[1])[0] || []; const id = w && c / n >= .8 && c >= 3 ? w : `k:${e.k}`; (group.get(id) || group.set(id, []).get(id)).push(e); }
  const add = (a, b) => { for (const f of ['y', 'x', 'c', 'u']) a[f] += b[f]; for (const g of b.g) a.g.add(g); }, out = {}, info = [];
  for (const [id, l] of group) {
    const s = { all: neu(), dc: neu(), ac: neu() }; for (const e of l) for (const p of ['all', 'dc', 'ac']) add(s[p], e[p]);
    const said = p => p.y + p.x + p.c, k = passes(s.all, rule) && (said(s.ac) < 5 || s.ac.y / said(s.ac) >= rule.open && s.ac.y / (s.ac.y + s.ac.x) >= rule.share) ? 'net' : passes(s.dc, rule) ? 'dc' : ''; // „dc“: nur die Schnelllader sind durchgehend öffentlich
    info.push({ id, ops: l.map(e => e.op), k, ...s }); if (!k) continue;
    for (const e of l) for (const n of e.keys) out[hash(n)] = k; if (!id.startsWith('k:')) out[hash(id)] = k;
  }
  return { ops: Object.fromEntries(Object.entries(out).sort()), info };
}
export const placeWords = j => new Set(j.p.flatMap(p => [p[0], ...p.slice(6).filter(x => typeof x === 'string')]).flatMap(n => { const w = n.toLowerCase().split(/[^a-z0-9äöüßàèéìòù]+/).filter(x => x.length > 2); return w.length === 1 ? w : []; }));
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = process.argv[2], opt = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : path.join(root, d); }, J = f => JSON.parse(fs.readFileSync(f, 'utf8'));
  const files = fs.readdirSync(dir).filter(f => /^-?\d+_-?\d+\.json$/.test(f)), rows = files.flatMap(f => { const t = J(path.join(dir, f)); return Array.isArray(t) ? t : t.c || []; });
  const { ops, info } = networks(rows, prep(J(opt('--geo', 'app/data/geo/regions.json'))), J(opt('--reg', 'app/data/access/meta.json')).ops, { places: placeWords(J(opt('--places', 'app/data/places/places.json'))) }), n = info.filter(e => e.k);
  if (n.length < 20) { console.error(`nur ${n.length} Ladenetze ableitbar – Datenbestand unvollständig, Liste bleibt unverändert`); process.exit(1); }
  fs.writeFileSync(opt('--out', 'app/js/osmnets.js'), `// erzeugt von pipeline/build_osmnets.mjs aus OpenStreetMap (© OpenStreetMap-Mitwirkende, ODbL): Betreiber, deren gekennzeichnete Standorte in Ländern ohne amtliches Verzeichnis fast durchgehend öffentlich sind (Prüfkürzel)\nexport const OSMNETS = ${JSON.stringify({ stand: new Date().toISOString().slice(0, 10), ops })};\n`);
  if (process.argv.includes('--info')) for (const e of info.filter(e => e.all.u + e.all.y >= 8).sort((a, b) => b.all.u - a.all.u)) console.log(e.k || '–', e.ops.slice(0, 4).join(' / '), `${e.all.y}/${e.all.x}/${e.all.c}→${e.all.u}`, `dc ${e.dc.y}/${e.dc.x}/${e.dc.c}→${e.dc.u}`);
  console.log(`${n.length} Ladenetze aus ${rows.length} Einträgen, ${n.reduce((a, e) => a + (e.k === 'dc' ? e.dc.u : e.all.u), 0)} bisher ungeklärte Standorte belegt`);
}
