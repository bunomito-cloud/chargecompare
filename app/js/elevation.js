// 2.14: Höhenprofil entlang der Route aus offenen Terrain Tiles (AWS Open Data „Terrain Tiles“, Terrarium-Format;
// Quellen u. a. SRTM, GMTED, ETOPO1 – Attribution: Mapzen/Amazon). Kostenlos, ohne Schlüssel; bei Fehler ohne Höhenkorrektur.
import { fetchIn } from './config.js';
const Z = 9, BASE = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium';
const tiles = new Map();
function tileXY(lat, lon) {
  const n = 2 ** Z, x = (lon + 180) / 360 * n, r = lat * Math.PI / 180, y = (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n;
  return { tx: Math.floor(x), ty: Math.floor(y), px: Math.min(255, Math.floor((x % 1) * 256)), py: Math.min(255, Math.floor((y % 1) * 256)) };
}
async function loadTile(tx, ty) {
  const k = `${tx}/${ty}`; if (tiles.has(k)) return tiles.get(k);
  const p = (async () => {
    const bmp = await createImageBitmap(await fetchIn(`${BASE}/${Z}/${tx}/${ty}.png`, { mode: 'cors' }, 8000, r => r.blob()));
    const cv = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(256, 256) : Object.assign(document.createElement('canvas'), { width: 256, height: 256 });
    const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(bmp, 0, 0); return g.getImageData(0, 0, 256, 256).data;
  })();
  tiles.set(k, p); p.catch(() => tiles.delete(k)); return p;
}
// prof: routeProfile() – Stützpunkte {lat, lon, km}; Rückgabe [{km, h}] alle ~stepKm oder null
export async function elevationProfile(prof, stepKm = 1) {
  try {
    const pts = []; let next = 0;
    for (const p of prof.pts) if (p.km >= next) { pts.push(p); next = p.km + stepKm; }
    if (pts[pts.length - 1] !== prof.pts[prof.pts.length - 1]) pts.push(prof.pts[prof.pts.length - 1]);
    // 3.9.1: Kacheln höchstens zu fünft gleichzeitig laden – nacheinander (rund 0,2 s je Kachel) hielten sie den fertigen Ladeplan langer Strecken bis zu 3 s auf
    const at = pts.map(p => tileXY(p.lat, p.lon)), need = [...new Map(at.map(t => [`${t.tx}/${t.ty}`, t])).values()];
    const work = async () => { for (let t; (t = need.shift());) await loadTile(t.tx, t.ty); }; await Promise.all(Array.from({ length: 5 }, work));
    const out = [];
    for (let k = 0; k < pts.length; k++) { const { tx, ty, px, py } = at[k], d = await loadTile(tx, ty), i = (py * 256 + px) * 4;
      out.push({ km: pts[k].km, h: d[i] * 256 + d[i + 1] + d[i + 2] / 256 - 32768 }); }
    return out;
  } catch { return null; }
}
