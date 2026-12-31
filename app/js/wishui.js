// 3.6: Bausteine der Oberfläche für Favoriten, Komfortwünsche und Zugang (reines HTML, keine Bewertung – die steht in wish.js)
import { WANT, wants, wcOf, foodOf, shopOf, wantText, ratingOf, poiKey, gateOf, isFav, netOf, cheaperWindow, inCheapWindow, shiftDeparture, hotelBound } from './wish.js';
import { comparable, stationName } from './summary.js';
import { listedOnly } from './core.js';
import { CATS, comfortOf, recsFor } from './poi.js';
import { shortOp } from './sites.js';

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const n2 = v => Number(v).toFixed(2).replace('.', ',');
const uhr = d => new Date(d).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
const STAR = '<svg class="ic" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.6 9.7l5.8-.8z"/></svg>';
// Schnellauswahl; alles Weitere über das Eingabefeld daneben
export const CHIPS = {
  nets: ['Tesla', 'EnBW', 'IONITY', 'Aral', 'Shell', 'E.ON', 'Fastned', 'EWE Go', 'Allego', 'Mer', 'N-ERGIE'],
  shops: ['Kaufland', 'Lidl', 'Aldi', 'Rewe', 'Edeka', 'Penny', 'Netto', 'Globus', 'IKEA', 'dm'],
  food: ["McDonald's", 'Burger King', 'KFC', 'Subway', 'Starbucks', 'Nordsee', 'Serways', 'Pizza Hut'],
};
const HEAD = { nets: 'Ladeanbieter', shops: 'Handelsketten', food: 'Gastronomie' };
export const wantBar = () => `<div class="ccx-wants" id="ccxWants" role="group" aria-label="Wünsche für den Ladestopp">${[['t', 'WC'], ['f', 'Essen & Trinken'], ['s', 'Einkaufen']].map(([k, l]) => `<button type="button" data-want="${k}" aria-pressed="false" title="${esc(WANT[k])} am Ladestopp bevorzugen">${CATS[k === 'f' ? 'r' : k].sym}<span>${esc(l)}</span></button>`).join('')}<button type="button" data-favs title="Favoriten festlegen" aria-label="Favoriten festlegen">${STAR}<span class="cnt" hidden></span></button></div>`;
export const favCount = S => { const p = S.pref || {}, n = s => String(s || '').split(/[;,\n]/).filter(x => x.trim()).length; return (p.fav || []).length + n(p.nets) + n(p.shops) + n(p.food) + n(p.st); };
export function favChips(feld, S) {
  const on = String(S.pref?.[feld] || '').split(/[;,\n]/).map(x => x.trim()).filter(Boolean), has = n => on.some(x => x.toLowerCase() === n.toLowerCase());
  return [...CHIPS[feld], ...on.filter(x => !CHIPS[feld].some(c => c.toLowerCase() === x.toLowerCase()))].map(n => `<button type="button" class="ccx-fchip" data-fterm="${feld}" data-name="${esc(n)}" aria-pressed="${has(n)}">${esc(n)}</button>`).join('');
}
export const favStations = S => (S.pref?.fav || []).length ? S.pref.fav.map(f => `<button type="button" class="ccx-fchip" data-fdrop="${f.lat},${f.lon}" aria-pressed="true" aria-label="${esc(f.name || 'Station')} aus den Favoriten entfernen">${esc(f.name || 'Station')} ✕</button>`).join('') : '<span class="ccx-sub">Noch keine. In den Angaben einer Station auf „☆ Station“ tippen.</span>';
export const favPanel = () => `<div class="ccx-group ccx-favs" id="ccxFavs"><h3>Favoriten</h3><p class="ccx-sub">Werden bevorzugt, auch wenn das rund zehn Kilometer Umweg kostet. Akkureserve, Zugang und Schließzeiten gehen immer vor.</p>
  ${['nets', 'shops', 'food'].map(f => `<div class="ccx-favrow"><b>${HEAD[f]}</b><div class="ccx-fchips" data-fbox="${f}"></div><div data-finput="${f}"></div></div>`).join('')}
  <div class="ccx-favrow"><b>Ladestationen</b><div class="ccx-fchips" data-fbox="fav"></div><div data-finput="st"></div></div></div>`;

const GATE = { open: ['ok', 'offen'], always: ['ok', 'rund um die Uhr'], closed: ['bad', 'bei Ankunft geschlossen'], closing: ['bad', 'schließt vor Ladeende'], unsure: ['warn', 'Zufahrt ungewiss'], hotel: ['warn', 'Hotel: Zugang nicht belegt'], unk: ['unk', 'Zeiten nicht angegeben'] };
export function gateChip(gate) {
  const [cls, t] = GATE[gate?.k] || GATE.unk, u = gate?.k === 'open' && gate.until ? ` bis ${String(Math.floor(gate.until / 60) % 24).padStart(2, '0')}:${String(gate.until % 60).padStart(2, '0')}` : '';
  return `<span class="ccx-gate" data-g="${cls}" title="${esc(gate?.text || '')}"><b>Zufahrt</b> ${t}${u}</span>`;
}
// Zeile „passt zu dir“: Favorit, erfüllte bzw. fehlende Wünsche und Zufahrt zur Ankunft
export function fitHtml(c, res, S) {
  const i = res.wishInfo?.(c); if (!i) return '';
  const f = i.fav.map(x => `<span class="ccx-fit" data-f="fav">★ ${esc(x.text)}</span>`), w = i.want.parts.map(p => p.lvl == null ? `<span class="ccx-fit" data-f="unk">${WANT[p.k]}: keine Daten</span>` : p.text ? `<span class="ccx-fit" data-f="${p.sure ? 'yes' : 'maybe'}" title="${esc(p.text)}">${p.k === 't' ? (p.sure ? 'WC' : 'WC vermutet') : p.k === 'f' ? 'Essen' : 'Einkauf'}: ${esc(p.name)}</span>` : `<span class="ccx-fit" data-f="no">${WANT[p.k]}: nichts bekannt</span>`);
  return `<div class="ccx-fitrow">${gateChip(i.gate)}${f.join('')}${w.join('')}</div>`;
}
// eine Zeile in der zugeklappten Stoppkarte: Favorit und nur wenn nötig der Hinweis zur Zufahrt
export function favLine(c, res) { const i = res.wishInfo?.(c); if (!i) return ''; const g = i.gate.shut || i.gate.k === 'unsure' ? GATE[i.gate.k][1] : ''; return (i.fav.length ? `<span class="sub ccx-jfav">★ ${esc(i.fav.map(f => f.text).join(' · '))}</span>` : '') + (g ? `<span class="sub ccx-jgate">${esc(g)}</span>` : ''); }
export const shutText = c => c.gate?.shut ? GATE[c.gate.k][1] : '';

// 3.7 Hotelstandort: vier Fragen getrennt beantwortet; was keine Quelle nennt, bleibt unbekannt
function hotelFacts(c, gate, cf, S, at) {
  const wc = cf ? wcOf(cf, S)[0] : null, r = [['Ladezugang', c.access?.text || 'unbekannt'], ['Schranke / Parkplatz', gate.src === 'own' ? 'laut deiner Notiz frei' : 'keine Angabe'], ['Hotelzugang', 'nur für Gäste anzunehmen'], [`WC um ${uhr(at)}`, wc ? wantText('t', wc) : cf ? 'nichts Geöffnetes eingetragen' : 'unbekannt']];
  return `<dl class="ccx-hotel">${r.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>`;
}
// Angaben zur Station: Zufahrt und Umgebung getrennt, Favoriten, eigene Erfahrung, Bewertungen
export function placeHtml(c, res, S, note) {
  const st = c.st, at = res.arriveAt?.(c) || c.eta || res.when || new Date(), i = res.wishInfo?.(c), gate = i?.gate || c.gate || gateOf(st, at), recs = recsFor(st, S.comfortM), cf = recs && !recs.nodata ? comfortOf(st, recs, S.comfortM, at) : null;
  const op = st.isTesla ? 'Tesla' : (CHIPS.nets.find(n => netOf(n, st)) || shortOp(st.op) || st.op || ''), has = (f, n) => String(S.pref?.[f] || '').split(/[;,\n]/).some(x => x.trim().toLowerCase() === n.toLowerCase());
  const rows = [], seen = new Set(), add = (k, l, n) => { for (const x of l) { if (n <= 0) break; if (seen.has(k + x.i.key)) continue; seen.add(k + x.i.key); n--; rows.push({ k, x }); } };
  if (cf) { add('t', wcOf(cf, S), 2); add('f', foodOf(cf, S), 4); for (const lo of cf.items.filter(z => (z.kat === 'r' || z.kat === 'c') && ratingOf(S, z) === 'lo').slice(0, 2)) rows.push({ k: 'f', x: { i: lo }, lo: true }); add('s', shopOf(cf), 3); }
  const row = ({ k, x, lo }) => { const n = x.i.name, food = k === 'f', key = poiKey(x.i), r = ratingOf(S, x.i), feld = food ? 'food' : 's' === k ? 'shops' : null;
    return `<li data-k="${k}"${lo ? ' data-lo' : ''}>${CATS[x.i.kat]?.sym || CATS.t.sym}<span class="tx">${esc(lo ? `${n || x.i.art} – unter 4 Sterne (deine Angabe), wird nicht berücksichtigt` : wantText(k, x))}</span>${feld && n ? `<button type="button" class="ccx-mini" data-fterm="${feld}" data-name="${esc(n)}" aria-pressed="${has(feld, n)}" aria-label="${esc(n)} als Favorit">${has(feld, n) ? '★' : '☆'}</button>` : ''}
      ${food && n ? `<span class="rate"><a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${n} ${x.i.lat.toFixed(5)},${x.i.lon.toFixed(5)}`)}" target="_blank" rel="noopener">Google-Bewertung ansehen</a><button type="button" class="ccx-mini" data-rate="hi" data-key="${esc(key)}" aria-pressed="${r === 'hi'}">ab 4 ★</button><button type="button" class="ccx-mini" data-rate="lo" data-key="${esc(key)}" aria-pressed="${r === 'lo'}">unter 4 ★</button></span>` : ''}</li>`; };
  const nm = /(\d\d:\d\d)-(\d\d:\d\d)/.exec(note?.oh || '');
  return `<div class="ccx-place" data-place="${esc(st.id)}"><div class="ccx-favact"><button type="button" class="ccx-btn" data-fstation aria-pressed="${isFav(S, st)}">${isFav(S, st) ? '★ Station gemerkt' : '☆ Station'}</button>${op ? `<button type="button" class="ccx-btn" data-fterm="nets" data-name="${esc(op)}" aria-pressed="${has('nets', op)}">${has('nets', op) ? '★' : '☆'} Anbieter ${esc(op)}</button>` : ''}</div>
    <div class="ccx-h"><span>Zufahrt zur Ladestation</span></div><p class="ccx-gateline" data-g="${(GATE[gate.k] || GATE.unk)[0]}">${esc(gate.text)}</p>${hotelBound(st) ? hotelFacts(c, gate, cf, S, at) : ''}
    <details class="ccx-more ccx-note"${note ? ' open' : ''}><summary>${note ? 'Deine Notiz zur Zufahrt' : 'Schranke oder andere Zeiten? Eigene Notiz'}</summary><div class="ccx-noterow"><label>täglich von<input type="time" data-nfrom value="${nm?.[1] || '07:00'}"></label><label>bis<input type="time" data-nto value="${nm?.[2] === '24:00' ? '23:59' : nm?.[2] || '20:00'}"></label><button type="button" class="ccx-btn" data-nsave>Speichern</button>${note ? '<button type="button" class="ccx-btn" data-ndel>Löschen</button>' : ''}</div><p class="ccx-sub">Gilt nur für diesen Standort und nur auf diesem Gerät. Außerhalb dieser Zeit wird die Station nicht empfohlen.${hotelBound(st) ? ' Kennst du die Zufahrt? Trag die Zeiten ein, dann wird die Station wieder regulär berücksichtigt (rund um die Uhr: 00:00 bis 23:59).' : ''}</p></details>
    <div class="ccx-h"><span>Umgebung zur Ankunft (${uhr(at)} Uhr)</span></div>
    ${rows.length ? `<ul class="ccx-poi">${rows.map(row).join('')}</ul>` : `<p class="ccx-sub">${cf ? `Bis ${S.comfortM} m ist nichts Geöffnetes eingetragen.` : recs ? 'Für dieses Gebiet liegen keine Daten vor.' : 'Wird geladen …'}</p>`}
    <p class="ccx-sub">Quelle OpenStreetMap. Zur Sauberkeit von Toiletten gibt es keine belastbaren Angaben. Google-Bewertungen lassen sich ohne kostenpflichtige Schnittstelle nicht automatisch lesen; trag hier ein, was du gesehen hast.</p></div>`;
}

// ---------- Tarifzeitfenster aktiv empfehlen ----------
const isoLocal = d => { const p = n => String(n).padStart(2, '0'); d = new Date(d); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };
const planBtn = (at, label) => `<button type="button" class="ccx-btn" data-plan-at="${isoLocal(at)}">${label}</button>`;
export function laterTip(hero, res, { minEur = 1.5 } = {}) { // bestes späteres Fenster unter allen passenden Stationen gegenüber der jetzigen Empfehlung
  if (!hero?.cost || res.mode === 'route') return null; let best = null;
  for (const c of comparable(res)) {
    if (c.useOk === false || c.unsure || listedOnly(c.access)) continue;
    const at = res.arriveAt?.(c) || res.when, w = cheaperWindow(c.offer, at, { kWh: c.cost.bought, gate: (t, m) => c.gateAt?.(t, m), minutes: c.cost.minutes }); if (!w) continue;
    const total = c.cost.total - w.save, save = hero.cost.total - total; if (save >= minEur && (!best || save > best.save + 0.3)) best = { c, w, total, save, leave: new Date(+res.when + w.waitMin * 6e4) };
  }
  return best;
}
export function tariffHtml(hero, res) {
  const t = laterTip(hero, res), now = hero && inCheapWindow(hero.offer, res.arriveAt?.(hero) || res.when);
  return t ? `<div class="ccx-tip" role="note"><span><b>Ab ${uhr(t.w.at)} Uhr ${n2(t.save)} € günstiger</b>${t.c === hero ? 'An dieser Station' : esc(stationName(t.c.st))}: ${n2(t.w.energy)} statt ${n2(t.w.now)} €/kWh, gesamt ≈ ${n2(t.total)} €</span>${planBtn(t.leave, `Für ${uhr(t.w.at)} planen`)}</div>`
    : now ? `<div class="ccx-tip" data-now><span><b>Günstiges Zeitfenster bis ${uhr(now.until)} Uhr</b>${n2(now.energy)} €/kWh, sonst bis zu ${n2(now.high)} €/kWh</span></div>` : '';
}
export function departHtml(res) {
  if (res.back || !res.plan) return ''; const b = shiftDeparture(res.plan, res.when, { gate: (c, t, m) => c.gateAt?.(t, m) }); if (!b) return '';
  return `<div class="ccx-tip" role="note"><span><b>Abfahrt ${uhr(b.at)} spart ≈ ${n2(b.save)} €</b><small>${Math.abs(b.min)} min ${b.min > 0 ? 'später' : 'früher'}, gleiche Stopps, günstigere Tarifzeit</small></span>${planBtn(b.at, 'Übernehmen')}</div>`;
}
export function stopWindow(s, at) { const w = at && inCheapWindow(s.c.offer, at); return w ? `Ankunft im günstigen Zeitfenster (bis ${uhr(w.until)} Uhr, sonst bis ${n2(w.high)} €/kWh)` : ''; }
export { wants };
