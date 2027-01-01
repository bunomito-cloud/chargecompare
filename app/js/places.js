// 2.22: Orts-/PLZ-Vorschläge (Autocomplete) – lokal aus dem GeoNames-Verzeichnis (data/places, CC BY 4.0).
// Keine Abfrage externer Dienste je Tastendruck; die bestehende Geocodierung (Nominatim/Photon beim Absenden) bleibt unverändert.
import { dataUrl, fetchIn } from './config.js';

export const CC_DE = { DE: 'Deutschland', AT: 'Österreich', CH: 'Schweiz', LU: 'Luxemburg', FR: 'Frankreich', IT: 'Italien', NL: 'Niederlande', BE: 'Belgien', DK: 'Dänemark', PL: 'Polen', CZ: 'Tschechien', SI: 'Slowenien', HR: 'Kroatien' };
const HOME = { DE: 1, AT: 0.6, CH: 0.6 }; // leichte Bevorzugung der Kernländer bei gleich guter Übereinstimmung

// Normalisierung: Kleinschreibung, Akzente weg, ß→ss, ä/ae→a usw. (beide Schreibweisen finden einander)
export function norm(s) {
  return String(s || '').toLowerCase().replace(/ß/g, 'ss').normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/ae/g, 'a').replace(/oe/g, 'o').replace(/ue/g, 'u').replace(/[^a-z0-9]+/g, ' ').trim();
}

// Damerau-Levenshtein (optimal string alignment) mit Abbruch über max
export function dist(a, b, max = 2) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev2 = null, prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]; let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (prev2 && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
      cur[j] = v; if (v < rowMin) rowMin = v;
    }
    if (rowMin > max) return max + 1;
    prev2 = prev; prev = cur;
  }
  return prev[b.length];
}

const SANKT = /\b(st|sankt|saint)\b/, st = s => norm(s).replace(/\b(sankt|saint)\b/g, 'st');
// Index aus den Rohdaten (auch für Tests ohne Netz nutzbar)
export function buildIndex(data) {
  const admin = data.admin || {};
  const items = (data.p || []).map(r => {
    const [name, lat, lon, cc, a1, pop, orig] = r;
    const keys = [norm(name), ...(orig ? [norm(orig)] : [])];
    const k2 = keys.filter(k => SANKT.test(k)).map(st); // 3.9.1: „St.“, „Sankt“ und „Saint“ finden einander
    return { name, lat, lon, cc, ...(k2.length ? { k2 } : {}), region: admin[cc]?.[a1] || '', pop: pop || 0, keys };
  });
  return { items, zips: null };
}
export function addZips(idx, data) {
  const pop = new Map(); for (const it of idx.items) { const k = it.cc + '|' + it.keys[0]; if (!pop.has(k) || pop.get(k) < it.pop) pop.set(k, it.pop); }
  idx.zips = (data.z || []).map(([plz, name, lat, lon, cc, region]) => ({ plz, name, lat, lon, cc, region, pop: pop.get(cc + '|' + norm(name)) || 0 })); // Hauptort vor Ortsteilen
  return idx;
}

export const label = x => [x.plz ? `${x.plz} ${x.name}` : x.name, x.region, CC_DE[x.cc] || x.cc].filter(Boolean).join(', ');

// bis zu `limit` Vorschläge ab 3 Zeichen: Wortanfang > Teilwort > tippfehlertolerant; innerhalb nach Einwohnerzahl
export function suggest(idx, q, limit = 5) {
  const raw = String(q || '').trim();
  if (raw.length < 3 || !idx) return [];
  if (/^\d{3,5}$/.test(raw)) {
    if (!idx.zips) return [];
    const seen = new Set(), out = [];
    for (const z of idx.zips) if (z.plz.startsWith(raw)) { const k = z.plz + '|' + z.name; if (!seen.has(k)) { seen.add(k); out.push(z); } }
    out.sort((a, b) => (a.plz === raw ? 0 : 1) - (b.plz === raw ? 0 : 1) || (HOME[b.cc] || 0) - (HOME[a.cc] || 0) || a.plz.localeCompare(b.plz) || b.pop - a.pop);
    return out.slice(0, limit).map(z => ({ ...z, label: label(z), short: `${z.plz} ${z.name}` }));
  }
  const qn = norm(raw); if (qn.length < 3) return [];
  const maxD = qn.length <= 4 ? 1 : 2, scored = [], qs = SANKT.test(qn) ? st(qn) : '';
  for (const it of idx.items) {
    let s = null;
    for (const k of it.keys) {
      let t = null;
      if (k === qn) t = 0;
      else if (k.startsWith(qn)) t = 1;
      else if (k.includes(' ' + qn)) t = 2;
      else {
        const d = Math.min(dist(qn, k.slice(0, qn.length), maxD), dist(qn, k, maxD));
        if (d <= maxD) t = 3 + d;
      }
      if (t != null && (s == null || t < s)) s = t;
    }
    if (qs && it.k2 && (s == null || s > 1)) for (const k of it.k2) { const t = k === qs ? 1.5 : k.startsWith(qs) ? 1.6 : null; if (t != null && (s == null || t < s)) s = t; } // andere Schreibweise: nach der getippten
    if (s != null) scored.push({ it, s });
  }
  scored.sort((a, b) => a.s - b.s || (b.it.pop * (1 + (HOME[b.it.cc] || 0))) - (a.it.pop * (1 + (HOME[a.it.cc] || 0))));
  const out = [], seen = new Set();
  for (const { it } of scored) { const l = label(it); if (seen.has(l)) continue; seen.add(l); out.push({ ...it, label: l, short: it.name }); if (out.length >= limit) break; }
  return out;
}

// ---------- Laden (einmal, verzögert) ----------
let idxP = null, zipP = null;
const fetchJSON = u => fetchIn(u, {}, 15000).catch(e => { throw new Error(`Ortsverzeichnis: ${e.message}`); });
export function loadIndex() { idxP ??= fetchJSON(dataUrl('data/places/places.json')).then(buildIndex).catch(e => { idxP = null; throw e; }); return idxP; }
export function loadZips(idx) { zipP ??= fetchJSON(dataUrl('data/places/plz.json')).then(d => addZips(idx, d)).catch(e => { zipP = null; throw e; }); return zipP; }

// Ort aus dem lokalen Verzeichnis, nur bei genau passendem Namen bzw. genau passender PLZ (Rückfall, wenn der Ortsdienst ausfällt oder zu lange braucht)
export function exactPlace(idx, q) {
  const raw = String(q || '').trim(), x = suggest(idx, raw.split(',')[0], 5).find(y => (y.plz ? y.plz === raw.split(',')[0].trim() : norm(y.name) === norm(raw.split(',')[0])) && (!raw.includes(',') || norm(y.label) === norm(raw)));
  return x ? { lat: x.lat, lon: x.lon, short: x.short, name: x.plz ? `${x.plz} ${x.name}` : x.name, cc: x.cc, label: x.label, via: 'geonames' } : null;
}
// 3.9.1: Ort ohne Auswahl aus der Liste abgeschickt. Der Ortsdienst kennt zu „St. …“ oder „Bad …“ auch Kirchen, Bäche und Orte in Übersee. Liefert er nichts, etwas in Übersee oder nur ein einzelnes Objekt,
// gilt der oberste Vorschlag, den der Anwender beim Tippen gesehen hat (nur bei gleichem Wortanfang, nie bei bloßer Ähnlichkeit).
const TOWN = /^(city|town|village|municipality|hamlet|suburb|borough|quarter|city_district|neighbourhood|locality|isolated_dwelling|island|county|state|province|region|state_district|country|district|postcode)$/;
export const named = (r, q) => !!r && TOWN.test(r.type || '') && [r.nm, r.label?.split(',')[0]].some(n => n && st(n).startsWith(st(q)));
// Eine Ortschaft, ein See oder ein Berg in Europa bleibt immer das Ergebnis des Ortsdienstes – er kennt auch „Cologne“ oder „Padova“, die im eigenen Verzeichnis ein anderer Ort wären
const THING = /^(amenity|building|house|shop|office|craft|highway|road|street|bus_stop|platform|waterway|stream|river|ditch|canal|farm|farmyard|landuse|man_made|emergency|healthcare|club|mountain_pass|saddle|other)$/;
// „St. …“ und „Sankt …“ sind deutsche Schreibweisen: Treffer wie „Saint-…“ in Frankreich gelten nur, wenn das eigene Verzeichnis keinen solchen Ort kennt
// Bekannte Ziele wie ein Freizeitpark oder Bahnhof bleiben das Ergebnis; nur zu „St. …“ steht dort meist eine gleichnamige Kapelle
const SPOT = /^(tourism|historic|leisure|railway|station)$/, GERMAN = /^(DE|AT|CH|LI|LU|IT)$/i, SANKT_Q = /^\s*(st\.?|sankt)\s/i;
export const doubtful = (r, q, europe) => !r || (!named(r, q) && (!europe(r.cc) || THING.test(r.type || ''))) || (SANKT_Q.test(q) && (!GERMAN.test(r.cc || '') || SPOT.test(r.type || '')));
export function typedPlace(idx, q, part = false) { // part: auch angefangene Wörter (wenn der Ortsdienst gar nichts findet)
  const raw = String(q || '').trim(), n = norm(raw); if (/[\d,]/.test(raw) || n.length < 3) return null;
  const q2 = st(raw), hit = (k, q) => k === q || k.startsWith(q + (part ? '' : ' ')), x = suggest(idx, raw, 5).find(y => y.keys.some(k => hit(k, n)) || y.k2?.some(k => hit(k, q2))); return x ? { lat: x.lat, lon: x.lon, short: x.short, name: x.name, cc: x.cc, label: x.label, via: 'geonames' } : null;
}
export const localTyped = (q, part) => loadIndex().then(i => typedPlace(i, q, part));
export async function localExact(q) { const idx = await loadIndex(); if (/^\d{3,5}$/.test(String(q).trim()) && !idx.zips) await loadZips(idx); return exactPlace(idx, q); }

// ---------- Eingabefeld (ARIA-Combobox, Touch und Tastatur) ----------
let uid = 0;
// HOTFIX Standort mobil: Auswahl/Standort darf nie durch nachlaufende Browser-Ereignisse (iOS: Autokorrektur-/Texteingabe-Abschluss beim Verlassen des Feldes,
// nachgeholter „Geister“-Klick auf das darunterliegende Element) überschrieben oder ausgelöst werden.
const picks = new WeakMap();           // Eingabefeld → gewählter Vorschlag (überlebt Eingabe-Ereignisse ohne Textänderung)
const GUARD_MS = 700;                  // Schutzfenster nach programmatischem Setzen
let shieldUntil = 0, shielding = false;
export const guardNow = () => { shieldUntil = Date.now() + 450; if (!shielding && typeof document !== 'undefined') { shielding = true; document.addEventListener('click', e => { if (Date.now() < shieldUntil && !e.target.closest?.('.acList')) { e.preventDefault(); e.stopPropagation(); } }, true); } };
// Wert programmatisch setzen: Tastatur/Texteingabe zuerst beenden (kein nachträgliches Überschreiben), Wert nach dem nächsten Bild bestätigen
export function setFieldValue(el, value) {
  if (!el) return; const t0 = Date.now();
  if (typeof document !== 'undefined' && document.activeElement === el) el.blur?.();
  el.value = value; el.dataset.setAt = String(t0); el.dataset.setVal = value;
  (typeof requestAnimationFrame === 'function' ? requestAnimationFrame : f => setTimeout(f, 16))(() => { if (el.value !== value && Date.now() - t0 < GUARD_MS) el.value = value; });
}
export function attachAutocomplete(input, { limit = 5, onPick = null } = {}) {
  if (!input || input.dataset.acOn) return; input.dataset.acOn = '1';
  const id = `ac${++uid}`, list = document.createElement('ul');
  list.id = id; list.className = 'acList'; list.setAttribute('role', 'listbox'); list.hidden = true;
  input.setAttribute('role', 'combobox'); input.setAttribute('aria-autocomplete', 'list'); input.setAttribute('aria-expanded', 'false'); input.setAttribute('aria-controls', id);
  input.setAttribute('autocomplete', 'off'); input.setAttribute('autocorrect', 'off'); input.setAttribute('autocapitalize', 'off'); input.setAttribute('spellcheck', 'false'); // keine Autokorrektur, die die Auswahl überschreibt
  (input.closest('label') || input.parentElement).classList.add('acWrap');
  input.insertAdjacentElement('afterend', list);
  let items = [], active = -1, timer = 0, seq = 0;
  const close = () => { list.hidden = true; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); active = -1; };
  const show = () => {
    list.innerHTML = items.map((x, i) => `<li role="option" id="${id}o${i}" aria-selected="${i === active}">${x.label.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])}</li>`).join('');
    list.hidden = !items.length; input.setAttribute('aria-expanded', String(!!items.length));
    if (active >= 0) input.setAttribute('aria-activedescendant', `${id}o${active}`); else input.removeAttribute('aria-activedescendant');
  };
  const pick = i => {
    const x = items[i]; if (!x) return;
    const data = { label: x.label, lat: x.lat, lon: x.lon, short: x.short, name: x.plz ? `${x.plz} ${x.name}` : x.name, cc: x.cc };
    picks.set(input, data); guardNow(); clearTimeout(timer); seq++;
    setFieldValue(input, x.label);
    input.dataset.ac = JSON.stringify(data);
    close(); onPick?.(x, input); input.dispatchEvent(new CustomEvent('ccpick', { bubbles: true }));
  };
  const run = async () => {
    const q = input.value, my = ++seq;
    if (q.trim().length < 3) { items = []; close(); return; }
    try {
      const idx = await loadIndex();
      if (/^\s*\d{3,5}\s*$/.test(q)) await loadZips(idx);
      if (my !== seq) return; // veraltete Antwort (schneller weitergetippt)
      items = suggest(idx, q, limit); active = -1; show();
    } catch { items = []; close(); } // Verzeichnis nicht verfügbar: Eingabe funktioniert wie bisher
  };
  input.addEventListener('input', () => {
    const pk = picks.get(input);
    if (pk && input.dataset.setAt && Date.now() - +input.dataset.setAt < GUARD_MS && input.value !== pk.label) { input.value = pk.label; return; } // nachlaufendes iOS-Ereignis: Auswahl behalten
    if (pk && input.value === pk.label) { input.dataset.ac = JSON.stringify(pk); return; } // Ereignis ohne Textänderung: Auswahl bleibt gültig
    picks.delete(input); delete input.dataset.ac; clearTimeout(timer); timer = setTimeout(run, 120);
  });
  input.addEventListener('focus', () => { loadIndex().catch(() => { }); });
  input.addEventListener('keydown', e => {
    if (list.hidden || !items.length) return;
    if (e.key === 'ArrowDown') { active = (active + 1) % items.length; show(); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { active = (active - 1 + items.length) % items.length; show(); e.preventDefault(); }
    else if (e.key === 'Enter' && active >= 0) { pick(active); e.preventDefault(); }
    else if (e.key === 'Escape') { close(); e.preventDefault(); }
  });
  // pointerdown statt click: Auswahl vor dem Fokusverlust (iPhone/Tesla-Touch)
  list.addEventListener('pointerdown', e => { const li = e.target.closest('li[role=option]'); if (!li) return; e.preventDefault(); pick([...list.children].indexOf(li)); });
  input.addEventListener('blur', () => setTimeout(close, 150));
  input.form?.addEventListener('submit', () => { clearTimeout(timer); seq++; close(); }); // beim Absenden keine offene Liste
}

// gewählten Vorschlag direkt verwenden (keine erneute Geocodierung), sonst null
export function pickedPlace(q, inputs) {
  for (const el of inputs) {
    if (el.value !== q) continue;
    try { const a = (typeof el === 'object' && picks.get(el)) || (el.dataset?.ac && JSON.parse(el.dataset.ac)); if (!a) continue; if (a.label === q) return { lat: a.lat, lon: a.lon, short: a.short, name: a.name, label: a.label, cc: a.cc, src: 'geonames' }; } catch { }
  }
  return null;
}
