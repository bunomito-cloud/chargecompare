// ChargeCompare 3.0 – Cockpit (Designprototyp). Reine Darstellungs- und Bedienebene über dem unveränderten 2.27-Kern.
// Grundsatz: keine eigene Preis-, Kosten-, Zugangs- oder Rangfolgelogik. Alle Werte stammen aus window.CC.state()
// (candidate/offersFor/costOf/recommend von 2.27) und den 2.27-Modulen summary.js/core.js (gleiche Modulinstanzen).
import { stationName, stationFacts, comparable, mapLinks, shareData, factsHtml } from '../app/js/summary.js';
import { tripHtml, scHintHtml, stopTimes, socBar, betterOption } from '../app/js/tripview.js';
import { isFav, placeSuperchargerHint } from '../app/js/planner.js';
import { stopAdvice } from '../app/js/advice.js';
import { priceClass, PCLASS, priceState, isSC, effPerKWh, occText, overfull } from '../app/js/core.js';
import { wxLine, wxDetail, WX_SOURCE } from '../app/js/weather.js';
import { infraHtml, infraOf, ensureFor } from '../app/js/poi.js';
import { shortOp, placeNamed } from '../app/js/sites.js';
import { wantBar, favCount, favChips, favStations, favPanel, fitHtml, placeHtml, shutText, tariffHtml, departHtml, stopWindow, favLine } from '../app/js/wishui.js';
import { teslaCheckText } from '../app/js/data.js';
import { lsKey } from '../app/js/config.js';
import { lockedUntil } from '../app/js/geo.js';
import * as P30 from './profile30.js';
import { journeyView, socSeries } from './journey.js';
// Speicherschutz nur auf der Testadresse (Präfix cc3t.): Produktionsspeicher nie schreiben, unbekannte Einstellungsfelder behalten, Rückfall-Sicherung beim Start.
const DEPLOYED = lsKey('settings').startsWith('cc3t.');
if (DEPLOYED) { try { P30.installGuard(); P30.snapshot(localStorage, 'Stand beim Öffnen'); P30.touch(localStorage); navigator.storage?.persist?.().catch(() => { }); } catch { } }

const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const n2 = (v, d = 2) => (v == null || !isFinite(v) ? '–' : v.toFixed(d).replace('.', ','));
const km = v => (v == null || !isFinite(v) ? '–' : v < 10 ? v.toFixed(1).replace('.', ',') : String(Math.round(v)));
const hm = m => { if (m == null || !isFinite(m)) return '–'; m = Math.round(m); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`; };
const RM = matchMedia('(prefers-reduced-motion: reduce)');
// Anzeigezeichen wie die 2.27-Karte: ≈ unverbindlich, ≤ Obergrenze, ✎ eigene Ablesung
const QMARK = { hint: '≈ ', cap: '≤ ', own: '✎ ' };
const AVTXT = { free: 'frei', part: 'teilweise belegt', full: 'vollständig belegt', down: 'außer Betrieb', unk: 'Status unbekannt' }; // = 2.27 (AV)
const WARN_ROLES = new Set(['potential', 'unclear']); // 2.27: unverbindliche bzw. ungeklärte Optionen – nie als sichere Empfehlung
const warnRole = r => WARN_ROLES.has(r.key) || / · Zufahrt ungewiss$/.test(r.label);
const REL = document.documentElement.dataset.release || ''; // Produktivversion (deploy_prod.py): keine Testkennzeichen, Produktivspeicher
const testLabel = () => `Test ${CC.version}<span class="ccx-build"> · Vorschau</span>`; // 3.9.3: aus dem laufenden Programm; ein von Hand gepflegter Text blieb bei 3.9.1 stehen, während 3.9.2 lief
// Lesbare Stationsnamen: Rechtsformen und Doppelungen entfernen (nur Anzeige); die Originalangabe steht unverändert im Detail.
const clean = t => String(t ?? '').replace(/\s+/g, ' ').trim();
const LEGAL = /\s*(?:SE\s*&\s*Co\.?\s*KG|&\s*Co\.?\s*KG|GmbH\s*&\s*Co\.?\s*KG|GmbH|mbH|AG|SE|KGaA|KG|UG(?:\s*\(haftungsbeschränkt\))?|e\.\s?V\.|Aktiengesellschaft)(?=[\s,.]|$)/gi;
const stripLegal = t => { let o = clean(t), p; do { p = o; o = clean(o.replace(LEGAL, ' ')); } while (o !== p); return o.replace(/^[,.\s&-]+|[,.\s&-]+$/g, ''); };
// Alltagsnamen: Rechtsform und angehängter Verwaltungsort entfernen („ALDI SE & Co. KG Adelsdorf“ → Marke + Ort aus der Adresse), Bereichsnamen
// („Gewerbegebiet …“) nie als Stationsname, sondern Betreiber + Straße; Standortnamen mit Betrieb („McDonald's“) bleiben. Alle Originalangaben stehen im Detail.
const AREA = /^(gewerbe(gebiet|park|hof)|industrie(gebiet|park)|ortsmitte|innenstadt|stadtteil|parkplatz|parkhaus|einkaufszentrum|rastplatz)\b/i;
const REGIONAL = /^(.*?\b(?:SE\s*&\s*Co\.?\s*KG|GmbH\s*&\s*Co\.?\s*KG|&\s*Co\.?\s*KG|GmbH|mbH|AG|KG|SE))\s+([A-ZÄÖÜ][\wäöüß.-]+(?:\s+[A-ZÄÖÜ][\wäöüß.-]+)?)$/;
const cityOf = st => clean(String(st.addr || '').split(',').pop().replace(/^\s*\d{4,5}\s*/, '').replace(/^\s*(?:Kreisfreie Stadt|Landeshauptstadt|Stadt)\s+(?=\S)/i, '').replace(/\s+-.*$/, ''));
const siteOf = st => st.siteName && !/^lade/i.test(st.siteName) ? clean(st.siteName.replace(/\s*(tesla\s*)?supercharger\s*/ig, ' ').replace(/,\s*(?:Kreisfreie Stadt|Landeshauptstadt|Stadt)\s.*$/i, '')) : '';
function readableName(st) {
  const rawOp = clean(st.op || st.name || 'Ladestation'), rm = rawOp.match(REGIONAL), base = rm ? rm[1] : rawOp;
  const brand = placeNamed(base) ? base : clean(stripLegal(shortOp(base) || base) || stripLegal(base) || base), street = clean(String(st.addr || '').split(',')[0]), city = cityOf(st), site = siteOf(st);
  if (st.isTesla && isSC(st)) return `Tesla Supercharger ${site || street || ''}`.trim();
  if (site && !AREA.test(site)) return `${site} · ${brand}`;
  const withStreet = street && !brand.toLowerCase().includes(street.toLowerCase()) ? ` · ${street}` : '';
  if (rm && city && !brand.toLowerCase().includes(city.toLowerCase())) return `${brand} ${city}${withStreet}`;
  return `${brand}${withStreet}`;
}
// Zusatzangaben für das Detail: Bereichsname, Betreiber laut Register, Adresse – nichts geht verloren
function originals(st) {
  const rows = [['Betreiber laut Quelle', clean(st.op || st.name)], ['Standort/Bereich (OpenStreetMap)', siteOf(st) || ''], ['Adresse', clean(st.addr)]].filter(r => r[1]);
  return rows;
}
const fullName = st => clean(stationName(st));
const ICON = {
  logo: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 20 9 7.5l3.2 5.6L15 8.5 21.5 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><path d="M13.6 2.5 10.8 8h3l-2.6 5.2" fill="none" stroke="var(--accent)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  decide: '<svg viewBox="0 0 24 24"><path d="M13 2 4.5 13.5H11L10 22l8.5-11.5H12z"/></svg>',
  list: '<svg viewBox="0 0 24 24"><path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/></svg>',
  map: '<svg viewBox="0 0 24 24"><path d="m9 4-6 2.5v13.5l6-2.5 6 2.5 6-2.5V4l-6 2.5z M9 4v13.5 M15 6.5V20"/></svg>',
  more: '<svg viewBox="0 0 24 24"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></svg>',
};

let CC, S, map, res = null, seenRuns = -1, sel = null, sort = 'cost', listQ = 'all', pane = 'decide', detent = 'peek';
const ui = {};

queueMicrotask(boot); // nach vollständiger Modulauswertung starten
async function boot() {
  while (!window.CC || !window.CC.map) await new Promise(r => setTimeout(r, 30));
  CC = window.CC; S = CC.settings(); map = CC.map();
  if (!REL) document.title = `ChargeCompare ${CC.version} – Praxistest`;
  applyTheme(); build(); wire(); tuneMap(); layout();
  radiusLabel();
  const r = CC.state(); if (r) { res = r; seenRuns = CC.runs; render(); } else renderHello(); wantPick();
}

// ---------- Aufbau: 2.27-Bausteine in die neue Bühne übernehmen (nicht kopieren – gleiche Elemente, gleiche Ereignisse) ----------
// Suchradius: Luftlinie um den Suchpunkt; Straßenentfernung nur für berechnete Stationen (Kern unverändert)
function radiusLabel() {
  const l = $('#radius')?.closest('label'); if (!l || l.dataset.ccx) return; l.dataset.ccx = '1';
  l.firstChild.textContent = 'Suchradius (km, Luftlinie)';
  l.insertAdjacentHTML('beforeend', '<small class="ccx-hint">Luftlinie; „km Straße“ kann größer sein.</small>');
}
function build() {
  const root = document.createElement('div'); root.className = 'ccx'; root.id = 'ccx';
  root.innerHTML = `
  <div class="ccx-stage"></div>
  <div class="ccx-mapctx" aria-hidden="true"></div>
  <div class="ccx-mapnote" id="ccxMapNote" role="status"></div>
  <header class="ccx-top">
    <div class="ccx-brandrow"><div class="ccx-brand">${ICON.logo}<span>ChargeCompare</span>${REL ? '' : `<em class="ccx-badge">${testLabel()}</em>`}</div><div class="ccx-ctx" id="ccxCtx"></div></div>
    <div class="ccx-capsule" id="ccxCapsule">
    <div class="ccx-chips" role="toolbar" aria-label="Suche einstellen">
      <div class="ccx-seg" id="ccxModeSeg" role="group" aria-label="Suchart"><button type="button" data-mode="place" aria-pressed="true">Ort</button><button type="button" data-mode="route" aria-pressed="false">Strecke</button></div>
      <div class="ccx-seg" role="group" aria-label="Stromart"><button type="button" data-cur="ac">AC</button><button type="button" data-cur="dc">DC</button><button type="button" data-cur="any">Alle</button></div>
      <i class="ccx-vsep" aria-hidden="true"></i>
      <label class="ccx-chip ccx-kwh"><span class="sr">Energie</span><select id="ccxEnergy" aria-label="Zu ladende Energie in kWh" style="all:unset;font-weight:var(--fw-bold);cursor:pointer"></select><span hidden><input id="ccxEnergyOwn" inputmode="decimal" enterkeyhint="done" autocomplete="off" aria-label="Eigene Energiemenge in kWh, 5 bis 80"> kWh</span></label>
      <button type="button" class="ccx-chip" data-open="filter"><span class="dot" hidden></span><span class="lbl">Filter</span></button>
    </div></div>
    ${wantBar()}
  </header>
  <div class="ccx-sheetclip"><section class="ccx-sheet" id="ccxSheet" aria-label="Ladeentscheidung">
    <div class="ccx-progress" aria-hidden="true"></div>
    <div class="ccx-grip" role="button" tabindex="0" aria-label="Bereich vergrößern oder verkleinern"></div>
    <div class="ccx-body" id="ccxBody">
      <div class="ccx-where" id="ccxWhere"></div>
      <div class="ccx-pane on" data-pane="decide" aria-live="polite"></div>
      <div class="ccx-pane" data-pane="list"></div>
      <div class="ccx-pane" data-pane="detail"></div>
      <div class="ccx-pane" data-pane="filter"></div>
      <div class="ccx-pane" data-pane="more"></div>
    </div>
  </section></div>
  <div class="ccx-dock" id="ccxDock" hidden></div>
  <nav class="ccx-nav" aria-label="Hauptnavigation">
    <button type="button" data-nav="decide" aria-current="page">${ICON.decide}<span>Empfehlung</span></button>
    <button type="button" data-nav="list">${ICON.list}<span>Stationen</span></button>
    <button type="button" data-nav="map">${ICON.map}<span>Karte</span></button>
    <button type="button" data-nav="more">${ICON.more}<span>Mehr</span></button>
  </nav>`;
  document.body.prepend(root);
  ui.root = root; ui.dock = $('#ccxDock'); ui.sheet = $('#ccxSheet'); ui.clip = ui.sheet.parentElement; ui.body = $('#ccxBody'); ui.top = $('.ccx-top', root);
  ui.p = Object.fromEntries([...root.querySelectorAll('.ccx-pane')].map(p => [p.dataset.pane, p]));
  // Karte und Suchformular (2.27) umziehen
  $('.ccx-stage', root).append($('#map'));
  const form = $('#search'); $('#ccxCapsule').prepend(form);
  // 3.4.8 Ladeprofil direkt in der Routenplanung (vorher nur in den Einstellungen und weit unten im Reiseergebnis): im Formular über „Reise planen“, danach unter der Streckenzeile
  const pr = document.createElement('div'); pr.id = 'ccxProfile'; pr.className = 'ccx-profile'; pr.innerHTML = `<span class="ccx-plabel" id="ccxPLabel">Ladeprofil</span><div class="ccx-pseg" role="group" aria-labelledby="ccxPLabel">${PROF.map(([m, l, t]) => `<button type="button" data-prof="${m}" title="${t}" aria-pressed="false">${l}</button>`).join('')}</div>`;
  form.insertBefore(pr, $('#go')); form.insertBefore($('#dep'), pr); // 3.7 Reiseantritt direkt im Formular (vorher in den Einstellungen)
  // Filterbereich: Datum/Energie, alle 2.27-Filter, Karten-Schalter, Legende
  const f = ui.p.filter;
  f.innerHTML = `<div class="ccx-panehead"><b>Einstellungen</b><button type="button" class="ccx-done" data-done>Fertig</button></div>${favPanel()}<div id="ccxF1"></div><div class="ccx-group"><h3>Karte</h3><div id="ccxF2"></div></div>`;
  $('#ccxF1', f).append($('#search .row'), $('#carOpts'), $('#tripOpts'), $('#fltOpts')); $('#ccxCapsule').append($('#cancelRun'));
  for (const [k, id] of [['nets', '#prefNets'], ['shops', '#prefShops'], ['food', '#prefFood'], ['st', '#prefSt']]) { const l = $(id).closest('label'); l.firstChild.textContent = k === 'st' ? 'Weitere nach Name oder Ort' : 'Weitere, mit ; trennen'; $(`[data-finput=${k}]`, f).append(l); }
  $('#ccxF2', f).append($('label.automap'), $('#legend'));
  // Mehr
  const m = ui.p.more;
  m.innerHTML = `<div class="ccx-group ccx-version"><p class="ccx-vnum" id="ccxVer"></p><p class="ccx-sub" id="ccxVerInfo"></p><div id="ccxTestDiff"></div></div>
    <div class="ccx-group"><h3>Darstellung</h3><div class="ccx-seg" role="group" aria-label="Farbschema" id="ccxTheme"><button type="button" data-theme="auto">Automatisch</button><button type="button" data-theme="light">Hell</button><button type="button" data-theme="dark">Dunkel</button></div></div>
    <div class="ccx-group"><h3>Profil &amp; Daten</h3>
      <button type="button" class="ccx-link" data-act="settings">Fahrzeug, Zahlungsprofil, Ladekarten<span>Einstellungen</span></button>
      <button type="button" class="ccx-link" data-act="settings">Eigene Preise, Ladeprotokoll, Sicherung<span>Einstellungen</span></button>
      <div id="ccxTcheck"></div></div>
    ${REL ? '' : '<div class="ccx-group" id="ccxData"><h3>Meine Daten in der Testversion</h3><div id="ccxDataBody"></div></div>'}
    <div class="ccx-group"><h3>Kartensymbole</h3><ul class="ccx-sym">
      <li><span class="pm cheap"><span>0,44</span></span><span><b>Preismarke</b> – Preis je kWh, Ring = Preisstufe (grün günstig, gelb mittel, rot teuer); Rand: durchgezogen bestätigt, gestrichelt unverbindlich, gepunktet Obergrenze; * = inkl. Zeit-/Startgebühr</span></li>
      <li><span class="pm pmrec"><i class="rnum">1</i>0,29</span><span><b>Empfehlung</b> – dunkle Marke mit heller Umrandung und heller Nummer (Rolle, nicht Preisqualität); die Nummer steht auch an der Empfehlungskarte, in der Stationsliste die Rolle</span></li>
      <li><span class="ccx-cl"><b>12</b><span class="strip"><i style="flex:3;background:var(--tier-cheap)"></i><i style="flex:2;background:var(--tier-mid)"></i><i style="flex:1;background:var(--tier-dear)"></i></span></span><span><b>Gruppe</b> – Anzahl Stationen, Streifen = Verteilung der Preisstufen (kein Preis); zum Aufteilen hineinzoomen</span></li>
      <li><span class="ccx-tmark">T</span><span><b>Tesla Supercharger</b> – Preise für Tesla-Fahrer, bei unverbindlichem Stand mit Quelle und Datum gekennzeichnet</span></li>
      <li><span class="ccx-st">✓ ● ✕</span><span><b>Belegung</b> – frei, belegt, außer Betrieb (nur mit Echtzeitdaten). Ohne Symbol: Belegung unbekannt – steht im Detail unter „Belegung“</span></li>
    </ul><p class="ccx-sub" style="margin-top:8px"><span class="ccx-q hint" style="vertical-align:middle"><span class="qm"><i class="on"></i><i class="on"></i><i></i><i></i></span><span class="qt">Preisqualität</span></span> Vier Stufen zeigen die Statusklasse der Preisangabe (bestätigt 4 · unverbindlich/Obergrenze 2 · veraltet 1 · unbekannt 0) – kein Prozentwert; der Klartext steht immer daneben. Farbe: Mint = gesichert, Bernstein = nicht gesichert, Grau = veraltet/unbekannt.</p></div>
    <div class="ccx-group"><h3>Preisqualität – die Lichtnaht</h3><ul class="ccx-qleg">
      <li class="seam" data-q="ok"><b>bestätigt</b><span>durchgehend mint – aktueller, bestätigter Preis, mit deinem Zahlungsprofil nutzbar</span></li>
      <li class="seam" data-q="own"><b>eigene Ablesung</b><span>doppelte Linie – von dir erfasst, nicht offiziell bestätigt</span></li>
      <li class="seam" data-q="hint"><b>unverbindlich</b><span>gestrichelt bernstein – Hinweis aus Sekundärquelle oder Zahlungsweg unklar</span></li>
      <li class="seam" data-q="cap"><b>Obergrenze</b><span>gepunktet bernstein – „bis zu“-Preis; gerechnet wird mit der Obergrenze</span></li>
      <li class="seam" data-q="old"><b>veraltet</b><span>grau – nie im Vergleich, nur auf Wunsch sichtbar</span></li>
      <li class="seam" data-q="unk"><b>unbekannt</b><span>grau gepunktet – kein aktueller Preis</span></li></ul></div>
    <div class="ccx-group"><h3>Datenquellen dieser Suche</h3><div id="ccxSources" class="ccx-legacy"><p class="ccx-sub">Noch keine Suche.</p></div></div>
    ${REL ? '' : `<div class="ccx-group"><h3>Ansicht</h3><a class="ccx-link" href="./?ansicht=klassisch" target="_blank" rel="noopener">Klassische Ansicht öffnen<span>neues Fenster</span></a></div>`}`;
  const tc = $('#tCheck')?.closest('label'); if (tc) $('#ccxTcheck', m).append(tc);
  $('#ccxVer', m).textContent = REL ? `Version ${CC.version}` : `Testversion ${CC.version}${$('.ccx-build')?.textContent || ''} · nicht freigegeben`;
  // Energie-Auswahl (Werte wie 2.27-Eingabefeld, 5–80 kWh)
  const sel = $('#ccxEnergy'), cur = +($('#energy').value || S.car.energyKWh || 40);
  const vals = [...new Set([10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 70, 80, cur])].sort((a, b) => a - b);
  sel.innerHTML = vals.map(v => `<option value="${v}"${v === cur ? ' selected' : ''}>${String(v).replace('.', ',')} kWh</option>`).join('') + '<option value="x">Eigener Wert …</option>';
  syncChips();
  requestAnimationFrame(() => map.invalidateSize());
}

// ---------- Ereignisse ----------
function wire() {
  // Suchfeld: Löschen-Schaltfläche (wie im Referenzbild) – nur Bedienkomfort, setzt das 2.27-Feld leer und fokussiert es
  const place = $('#place'), mp = $('.mode-place');
  if (place && mp && !$('.ccx-clear')) {
    const x = document.createElement('button'); x.type = 'button'; x.className = 'ccx-clear'; x.setAttribute('aria-label', 'Eingabe löschen'); x.innerHTML = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5.5 5.5 9 9m0-9-9 9" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
    mp.insertBefore(x, $('#gpsBtn')); const sync = () => { x.hidden = !place.value; };
    place.addEventListener('input', sync); x.addEventListener('click', () => { place.value = ''; place.dispatchEvent(new Event('input', { bubbles: true })); place.focus(); }); sync();
    new MutationObserver(sync).observe(place, { attributes: true, attributeFilter: ['value'] }); setInterval(sync, 800);
  }
  const form = $('#search');
  // Ergebnis-, Lade- und Fehlerzustand des 2.27-Kerns beobachten (keine eigene Berechnung, kein Polling von Netzdaten)
  const obs = recs => {
    const busy = $('#go').disabled; ui.root.toggleAttribute('data-busy', busy);
    if (!busy && (CC.runs !== seenRuns || recs)) { const fresh = CC.runs !== seenRuns; seenRuns = CC.runs; res = CC.state(); if (res) { render(fresh); return; } }
    if (busy) renderBusy(); else if ($('#status').classList.contains('err')) renderError($('#status').textContent);
  };
  const mo = new MutationObserver(() => obs(false));
  mo.observe($('#go'), { attributes: true, attributeFilter: ['disabled'] });
  mo.observe($('#status'), { childList: true, characterData: true, subtree: true, attributes: true });
  // 2.27 gibt Empfehlungen auch ohne neuen Lauf neu aus (z. B. nach Nachladen der Standortinfrastruktur) – immer dem aktuellen Stand folgen
  new MutationObserver(() => obs(true)).observe($('#recs'), { childList: true });
  form.addEventListener('submit', () => { document.activeElement?.blur?.(); });
  // Straßenalternativen treffen nach dem Hauptergebnis ein: nur diesen Bereich erneuern (Scrollposition und geöffnete Details bleiben)
  document.addEventListener('cc:trip', () => { const b = $('#ccxTrip'); if (!b || CC.state() !== res) return; const o = new Map([...b.querySelectorAll('details[data-tp]')].map(d => [d.dataset.tp, d.open])); b.innerHTML = tripBox(); const bt = $('#ccxBetter'); if (bt) bt.innerHTML = betterHtml(); b.querySelectorAll('details[data-tp]').forEach(d => { if (o.has(d.dataset.tp)) d.open = o.get(d.dataset.tp); }); if (pane === 'decide') { const c = journeyView(res, S.car).stops[0]?.c || null; drawThread(c); } });
  // Chips
  ui.top.addEventListener('click', e => {
    const pb = e.target.closest('[data-prof]'); if (pb) { pickProfile(pb.dataset.prof); return; }
    const m = e.target.closest('.ccx-seg [data-mode]'); if (m) { $('#ccxCapsule').classList.remove('collapsed'); $(`#search .seg button[data-mode=${m.dataset.mode}]`).click(); syncChips(); return; }
    const c = e.target.closest('[data-cur]'); if (c) { const s = $('#current'); if (s.value !== c.dataset.cur) { s.value = c.dataset.cur; s.dispatchEvent(new Event('change')); } syncChips(); return; }
    const o = e.target.closest('[data-open]'); if (o) { openOptions(); return; }
    const w = e.target.closest('[data-want]'); if (w) { const b = $({ t: '#cfT', f: '#cfF', s: '#cfS' }[w.dataset.want]); b.checked = !b.checked; b.dispatchEvent(new Event('change', { bubbles: true })); syncWants(); return; }
    if (e.target.closest('[data-favs]')) { const open = pane === 'filter' && ui.p.filter.classList.contains('on'); if (open) show('decide', 'peek'); else { show('filter', 'full'); ui.body.scrollTop = 0; } }
  });
  for (const id of ['#cfT', '#cfF', '#cfS', '#prefNets', '#prefShops', '#prefFood', '#prefSt']) $(id).addEventListener('change', syncWants); syncWants();
  $('#current').addEventListener('change', syncChips); $('#optMode').addEventListener('change', syncProfile);
  new MutationObserver(syncChips).observe($('#search .seg'), { subtree: true, attributes: true, attributeFilter: ['class'] }); // Suchart kann auch aus der letzten Sitzung stammen
  // 3.7.8: jede Energiemenge von 5 bis 80 kWh frei eingeben; das Feld ersetzt so lange die Auswahl an derselben Stelle
  const ownE = $('#ccxEnergyOwn'), swap = on => { $('#ccxEnergy').hidden = on; ownE.parentElement.hidden = !on; }, done = () => {
    if (ownE.parentElement.hidden) return; const v = Math.round(+ownE.value.trim().replace(',', '.') * 10) / 10, s = $('#ccxEnergy'), ok = v >= 5 && v <= 80; swap(false); s.value = String(+$('#energy').value);
    if (ownE.value.trim() && !ok) { CC.store.say('Bitte 5 bis 80 kWh eingeben.', true); return; } if (!ok || v === +$('#energy').value) return;
    if (![...s.options].some(o => +o.value === v)) s.add(new Option(`${String(v).replace('.', ',')} kWh`, String(v)), s.options.length - 1); s.value = String(v); s.dispatchEvent(new Event('change', { bubbles: true })); };
  ownE.addEventListener('blur', done); ownE.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); ownE.blur(); } });
  $('#ccxEnergy').addEventListener('change', e => { if (e.target.value === 'x') { swap(true); ownE.value = ''; ownE.placeholder = $('#energy').value.replace('.', ','); ownE.focus(); return; } $('#energy').value = e.target.value; $('#energy').dispatchEvent(new Event('change', { bubbles: true })); if (CC.state() && !$('#go').disabled) form.requestSubmit(); });
  $('#energy').addEventListener('change', () => { const v = $('#energy').value; const s = $('#ccxEnergy'); if (![...s.options].some(o => o.value === v)) s.add(new Option(`${v.replace('.', ',')} kWh`, v), s.options.length - 1); s.value = v; });
  // 3.1: Bedienfelder reagieren aufeinander – Eingabe: Ergebnisfläche weicht; Einstellungen/Details: Suchkapsel weicht; danach zurück zum Ergebnis
  document.addEventListener('cc:prices', e => toast(e.detail));
  document.addEventListener('cc:missing', e => { if (e.detail === 'options') openOptions(); else { setCompact(false); if (pane === 'more') show('decide', 'peek'); } });
  document.addEventListener('cc:options', e => { e.preventDefault(); openOptions(e.detail); });
  // 3.4: Straßenroute sofort zeichnen, während Stationen und Preise noch geladen werden
  document.addEventListener('cc:route', e => {
    dropPreview(); const r = e.detail, pts = r.coords.map(([lo, la]) => [la, lo]); if (pts.length < 2) return;
    const lay = L.layerGroup([L.polyline(pts, { color: '#4C7DFF', weight: 5, opacity: .95, lineCap: 'round', interactive: false, className: 'ccx-preview' })]).addTo(map); lay.eachLayer(l => l.getElement?.()?.setAttribute('pathLength', '1'));
    ui.preview = { km: r.km, min: r.min, lay }; if (!wide()) setDetent('peek'); setTimeout(() => { if (ui.preview?.lay !== lay) return; const p = pads(); map.fitBounds(pts, { paddingTopLeft: p.tl, paddingBottomRight: p.br, animate: !RM.matches }); }, 30);
  });
  for (const ev of ['pointermove', 'pointerdown']) ui.p.decide.addEventListener(ev, socHover, { passive: true }); ui.p.decide.addEventListener('pointerleave', socLeave);
  const near = () => ui.root.toggleAttribute('data-near', map.getZoom() >= 11); map.on('zoomend', near); near(); ui.root.dataset.view = pane;
  document.addEventListener('cc:early', () => { if (!CC.state()) return; res = CC.state(); ui.early = true; render(true); });
  document.addEventListener('cc:mapfit', e => { if (e.detail?.route && res?.mode === 'route' && pane === 'decide') { e.preventDefault(); fit(); } }); // Karte wird nachgelagert gezeichnet – Ausschnitt danach an die Bedienflächen anpassen
  document.addEventListener('cc:live', () => { const x = ui.p.list.querySelector('.ccx-noocc'); if (x) x.textContent = noOccTxt(); });
  document.addEventListener('cc:cancel', () => { dropPreview(); ui.early = false; res = null; ui.root.removeAttribute('data-busy'); renderHello(); $('#ccxCapsule').classList.remove('collapsed'); });
  form.addEventListener('submit', () => { ui.early = false; ui.root.removeAttribute('data-typing'); if (pane !== 'decide') show('decide', 'peek'); else if (!wide()) setDetent('peek'); });
  form.addEventListener('focusin', e => { if (wide() || !e.target.matches('#place,#from,#to,.viaIn,#socR')) return; clearTimeout(ui.typT); if (!ui.root.hasAttribute('data-typing')) { ui.root.setAttribute('data-typing', ''); setDetent('min'); } });
  form.addEventListener('focusout', () => { clearTimeout(ui.typT); ui.typT = setTimeout(() => { if (form.contains(document.activeElement) && document.activeElement.matches('input')) return; ui.root.removeAttribute('data-typing'); if (detent === 'min' && pane === 'decide') setDetent('peek'); refit(); }, 400); });
  // Navigation
  $('.ccx-nav').addEventListener('click', e => { const b = e.target.closest('[data-nav]'); if (!b) return; const k = b.dataset.nav;
    if (k === 'map') { show(pane === 'detail' || pane === 'list' ? pane : 'decide', 'min'); setNav('map'); refit(); } else show(k, k === 'decide' ? 'peek' : 'full'); });
  // Sheet-Inhalte
  const onClick = e => {
    const t = e.target;
    const nt = t.closest('[data-notice]'); if (nt) { CC.notice(nt.dataset.notice); syncChips(); return; }
    if (wishAction(t)) return;
    if (CC.tripAction?.(t)) { syncWants(); return; } // Stopp auslassen, Option übernehmen (Kern plant neu)
    const ts = t.closest('[data-tp-station]'); if (ts) { openDetail(ts.dataset.tpStation); return; }
    const open = t.closest('[data-id]'); if (open && !t.closest('a,button:not([data-id]),details>summary')) { openDetail(open.dataset.id); return; }
    const pick = t.closest('.sumPick'); if (pick) { openDetail(pick.dataset.id); return; } // 2.27-Zusammenfassung: Station antippen
    if (t.closest('[data-back]')) { show(ui.backTo || 'decide', detent === 'min' ? 'peek' : detent); return; }
    if (t.closest('[data-wx-edit]')) { openOptions('carOpts'); $('#wxPct').focus(); return; }
    if (t.closest('[data-ask-yes]')) { if (CC.store.answer(true)) location.reload(); return; }
    if (t.closest('[data-ask-no]')) { CC.store.answer(false); document.querySelectorAll('[data-ask]').forEach(x => x.remove()); renderVersion(); return; }
    if (t.closest('[data-take-test]')) { if (CC.store.take()) location.reload(); return; }
    const ef = t.closest('[data-energy-fit]'); if (ef) { const s = $('#ccxEnergy'), v = ef.dataset.energyFit; if (![...s.options].some(o => o.value === v)) s.add(new Option(`${v.replace('.', ',')} kWh`, v)); s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); return; }
    const ar = t.closest('[data-arrive]'); if (ar) { const s = $('#arrive'); s.value = ar.dataset.arrive; s.dispatchEvent(new Event('change', { bubbles: true })); return; }
    if (t.closest('[data-act=journey-full]')) { setDetent('full'); return; }
    if (t.closest('[data-done]')) { document.activeElement?.blur?.(); show('decide', 'peek'); if (CC.wish.stale()) CC.restart(); return; }
    if (t.closest('#cancelRun2')) { $('#cancelRun').click(); return; }
    if (t.closest('[data-go]')) { if (!$('#go').disabled) $('#search').requestSubmit(); show('decide', 'peek'); return; }
    const so = t.closest('[data-sort]'); if (so) { sort = so.dataset.sort; renderList(); return; }
    const lq = t.closest('[data-lq]'); if (lq) { listQ = lq.dataset.lq; renderList(); return; }
    if (t.closest('[data-act=settings]')) { $('#btnSettings').click(); return; }
    if (t.closest('[data-act=import]')) { importDialog(); return; }
    if (t.closest('[data-act=first-dismiss]')) { try { localStorage.setItem('cc3t.firstDismissed', '1'); } catch { } renderHello(); return; }
    if (t.closest('[data-act=copyBackup]')) { const txt = P30.exportBackup(localStorage); const b = t.closest('button'); (navigator.clipboard?.writeText(txt) || Promise.reject()).then(() => { b.firstChild.textContent = 'Sicherung kopiert – '; setTimeout(() => renderData(), 2500); }).catch(() => { $('#ccxBk').hidden = false; $('#ccxBk').value = txt; $('#ccxBk').select(); }); return; }
    const rs = t.closest('[data-restore]'); if (rs && confirm('Einstellungen der Testversion auf diesen Stand zurücksetzen? Der aktuelle Stand wird vorher gesichert.')) { P30.restore(localStorage, +rs.dataset.restore); location.reload(); return; }
    const th = t.closest('button[data-theme]'); if (th) { try { localStorage.setItem('ccx.theme', th.dataset.theme); } catch { } applyTheme(); return; }
    const sh = t.closest('[data-share]'); if (sh) { const c = findC(sh.dataset.share); if (c) share(stationFacts(c, res, S)); return; }
    if (t.closest('[data-geo-map]')) { startPick(); return; }
    if (t.closest('[data-geo-force]')) { CC.geoForce(); return; }
    if (t.closest('[data-geo-copy]')) { const b = t.closest('[data-geo-copy]'), x = `${(ui.p.decide.querySelector('.ccx-msg')?.textContent.match(/\(Diagnose:[^)]*\)/) || [''])[0]} [${innerWidth}×${innerHeight}/${screen.height} · ${navigator.standalone ? 'Symbol' : 'Browser'} · ${isSecureContext ? 'https' : 'unsicher'} · SW ${navigator.serviceWorker?.controller ? 'ja' : 'nein'} · von ${document.referrer ? 'Seite' : 'außen'}] ${navigator.userAgent}`; Promise.resolve(navigator.clipboard?.writeText(x)).then(() => { b.textContent = 'Kopiert ✓'; }, () => { b.textContent = 'Kopieren nicht möglich'; }); return; }
    if (t.closest('[data-geo-safari]')) { openSafari(); return; }
    if (t.closest('[data-geo]')) { $($('#search .seg button.on')?.dataset.mode === 'route' ? '#gpsFrom' : '#gpsBtn').click(); return; }
    if (t.closest('[data-hello=gps]')) { $('#gpsBtn').click(); return; }
    if (t.closest('[data-hello=focus]')) { $($('#search .seg button.on')?.dataset.mode === 'route' ? '#from' : '#place').focus(); }
  };
  ui.body.addEventListener('click', onClick); ui.dock.addEventListener('click', onClick);
  // Kartenmarke antippen → Detail im Entscheidungsbereich (statt Popup)
  map.on('popupopen', e => { const ll = e.popup.getLatLng(); const c = (res?.cands || []).find(x => Math.abs(x.st.lat - ll.lat) < 1e-7 && Math.abs(x.st.lon - ll.lng) < 1e-7); if (!c) return; map.closePopup(); openDetail(c.st.id, { pan: false }); });
  // Rastpunkte per Ziehen
  dragSheet(); wireCompact();
  ui.sheet.addEventListener('click', e => { if (!wide() && detent === 'min' && !e.target.closest('.ccx-grip')) setDetent('peek'); }, true);
  addEventListener('resize', layout);
  new ResizeObserver(layout).observe(ui.top);
  // Kommen Angaben zum Stopp nach (Gastronomie, Preisprüfung), wächst die Fläche mit – sonst rutscht der Navigationsknopf unter die Kante
  new ResizeObserver(() => { if (wide() || detent !== 'peek' || pane !== 'decide' || ui.sheet.classList.contains('drag') || ui.body.scrollTop) return; const o = offsets().peek; if (Math.abs(o - GL.to) > 2) glide(sheetY(), o); }).observe(ui.p.decide);
  RM.addEventListener?.('change', () => { });
}

// Einstellungen öffnen; Abschnitt passend zum Anlass aufklappen
function openOptions(id) {
  const route = $('#search .seg button.on')?.dataset.mode === 'route', first = id || (route ? 'carOpts' : 'fltOpts');
  for (const k of ['carOpts', 'tripOpts', 'fltOpts']) $('#' + k).open = k === first;
  show('filter', 'full');
}
// 3.4.8 Ladeprofil: eine Quelle der Wahrheit ist das Einstellungsfeld #optMode – es speichert dauerhaft und plant eine vorhandene Strecke sofort neu
const PROF = [['auto', 'Auto', 'Wählt selbst: ab 300 km Reisekomfort, sonst Ausgewogen'], ['price', 'Sparsam', 'Niedrigste Ladekosten'], ['balanced', 'Ausgewogen', 'Kosten und Zeit im Gleichgewicht'], ['comfort', 'Reisekomfort', 'Große Schnellladeparks mit Toiletten und Gastronomie bevorzugt']];
const PNAME = { price: 'Sparsam', balanced: 'Ausgewogen', comfort: 'Reisekomfort', time: 'Schnellste', confirmed: 'Nur bestätigte Preise' };
function syncProfile() {
  const box = $('#ccxProfile'); if (!box) return;
  const v = $('#optMode').value || 'auto', eff = v === 'auto' && res ? res.profile : null, cap = $('#ccxCapsule'), col = cap.classList.contains('collapsed');
  box.querySelectorAll('[data-prof]').forEach(b => { b.setAttribute('aria-pressed', String(b.dataset.prof === v)); b.toggleAttribute('data-eff', b.dataset.prof === eff); });
  const other = !PROF.some(p => p[0] === v); $('#ccxPLabel').textContent = other ? `Ladeprofil: ${PNAME[v] || v}` : eff ? `Ladeprofil: automatisch ${PNAME[eff]}` : 'Ladeprofil'; box.toggleAttribute('data-other', other);
  if (col && box.parentElement !== cap) $('#ccxRouteSum').after(box); else if (!col && box.parentElement === cap) $('#search').insertBefore(box, $('#go'));
}
// 3.6 Wünsche und Favoriten: Quelle der Wahrheit sind die Einstellungsfelder (#cfT/#cfF/#cfS, #pref…) – dauerhaft gespeichert, sofort wirksam
function syncWants() {
  const b = $('#ccxWants'); if (!b) return;
  for (const [k, id] of [['t', '#cfT'], ['f', '#cfF'], ['s', '#cfS']]) b.querySelector(`[data-want=${k}]`).setAttribute('aria-pressed', String($(id).checked));
  const n = favCount(S), c = b.querySelector('.cnt'); c.textContent = n; c.hidden = !n; b.querySelector('[data-favs]').toggleAttribute('data-has', n > 0);
  for (const f of ['nets', 'shops', 'food']) $(`[data-fbox=${f}]`).innerHTML = favChips(f, S); $('[data-fbox=fav]').innerHTML = favStations(S);
}
// Tipp auf Favorit, Bewertung, Zugangsnotiz oder Tarifzeitfenster
function wishAction(t) {
  const W = CC.wish, c = sel && findC(sel), again = () => { syncWants(); if (pane === 'detail' && sel) openDetail(sel, { pan: false, keep: true }); };
  const ft = t.closest('[data-fterm]'); if (ft) { W.term(ft.dataset.fterm, ft.dataset.name); again(); return true; }
  const fd = t.closest('[data-fdrop]'); if (fd) { W.drop(...fd.dataset.fdrop.split(',').map(Number)); again(); return true; }
  const ra = t.closest('[data-rate]'); if (ra) { W.rate(ra.dataset.key, ra.dataset.rate); again(); return true; }
  if (c && t.closest('[data-fstation]')) { W.station(c.st); again(); return true; }
  if (c && t.closest('[data-ndel]')) { W.note(c.st, null); again(); return true; }
  if (c && t.closest('[data-nsave]')) { const b = t.closest('.ccx-noterow'), v = k => b.querySelector(`[data-${k}]`).value; if (v('nfrom') && v('nto') && v('nfrom') !== v('nto')) { W.note(c.st, `Mo-Su,PH ${v('nfrom')}-${v('nto') === '23:59' ? '24:00' : v('nto')}`); again(); } return true; }
  const pa = t.closest('[data-plan-at]'); if (pa) { if ($('#go').disabled) return true; const w = $('#when'); w.value = pa.dataset.planAt; w.dispatchEvent(new Event('change', { bubbles: true })); CC.restart(); return true; }
  return false;
}
function pickProfile(m) {
  const s = $('#optMode'); if (s.value === m) return;
  s.value = m; s.dispatchEvent(new Event('change', { bubbles: true })); syncProfile();
}
function syncChips() {
  const mode = $('#search .seg button.on')?.dataset.mode || 'place', cur = $('#current').value;
  ui.top.querySelectorAll('.ccx-seg [data-mode]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
  ui.top.querySelectorAll('[data-cur]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.cur === cur)));
  ui.root.dataset.smode = mode; const lb = ui.top.querySelector('[data-open=filter] .lbl'); if (lb) lb.textContent = mode === 'route' ? 'Einstellungen' : 'Filter'; if (!res && pane === 'decide' && !ui.root.hasAttribute('data-busy') && ui.helloMode !== mode && ui.p?.decide?.childElementCount) renderHello();
  $('#go').dataset.place = mode; $('#go').textContent = mode === 'route' ? 'Reise planen' : 'Empfehlung berechnen';
  // Filter-Hinweis: aktive Sonderfilter (Werte unverändert aus dem 2.27-Formular)
  const any = ['#fSc', '#fGrey', '#fCust', '#fTerm', '#cfStrict'].some(id => $(id)?.checked) || $('#fTarif')?.value !== 'all';
  const dot = ui.top.querySelector('[data-open=filter] .dot'); if (dot) dot.hidden = !any;
}

// ---------- Ansichten & Rastpunkte ----------
function show(name, d = detent) {
  if (name !== 'decide' || res || ui.root.hasAttribute('data-busy')) ui.root.removeAttribute('data-empty');
  pane = name === 'map' ? pane : name; ui.root.dataset.view = name; ui.declutterQueue?.();
  for (const [k, el] of Object.entries(ui.p)) el.classList.toggle('on', k === pane);
  setNav(name === 'detail' ? (ui.backTo === 'list' ? 'list' : 'decide') : name === 'filter' ? 'more' : name);
  if (name === 'decide' && res?.mode === 'route' && !ui.root.hasAttribute('data-busy')) { const c=journeyView(res,S.car).stops[0]?.c || null; markSelected(c); drawThread(c); }
  if (name === 'list') renderList();
  if (name === 'more') renderMore();
  setDetent(d); ui.body.scrollTop = 0; syncDock();
}
function syncDock() { const on = wide() && ui.dock.innerHTML.trim() && (pane === 'decide' || pane === 'detail'); ui.dock.hidden = !on; ui.root.toggleAttribute('data-dock', !!on); }
function setNav(k) { document.querySelectorAll('.ccx-nav [data-nav]').forEach(b => b.dataset.nav === k ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')); updateNote(); }
const wide = () => document.documentElement.dataset.ui === 'tesla' || matchMedia('(min-width: 1000px) and (min-aspect-ratio: 5/4)').matches;
function layout() {
  ui.root.dataset.form = wide() ? 'wide' : 'phone';
  // Suchart-Umschalter: in der Kopfzeile (Smartphone und Tesla) – so bleibt die Kapsel einzeilig und nichts wird abgeschnitten
  const seg = $('#ccxModeSeg'), row = $('.ccx-brandrow'), chips = $('.ccx-chips'), want = row;
  if (seg && seg.parentElement !== want) { want === row ? row.append(seg) : chips.prepend(seg); }
  syncDock(); syncProfile();
  const mapBtn = ui.root.querySelector('[data-nav=map]'); if (mapBtn) mapBtn.hidden = wide(); // Breitbild: Karte ist immer sichtbar – kein funktionsloser Eintrag
  topH();
  setDetent(detent); setTimeout(() => map.invalidateSize(), 60);
}
function offsets() {
  const H = (wide() ? ui.sheet : ui.clip).getBoundingClientRect().height, body = ui.body.getBoundingClientRect();
  // Ansicht „Empfehlung“: so hoch, dass Betrag, Qualität, Name, Kennzahlen, Hauptaktion und – wenn es passt – die Alternativtickets ohne Scrollen sichtbar sind
  // (Geometrie wird unabhängig von der aktuellen Verschiebung gemessen: getBoundingClientRect bleibt relativ zum Body)
  const act = pane === 'decide' ? (ui.p.decide.querySelector('.ccx-geomore') || ui.p.decide.querySelector('.ccx-nextact') || ui.p.decide.querySelector('.ccx-journey-main') || ui.p.decide.querySelector('.ccx-actions') || ui.p.decide.querySelector('.ccx-band')) : null;
  const rail = pane === 'decide' && !wide() ? ui.p.decide.querySelector('.ccx-rail') : null;
  const rel = el => (el.getBoundingClientRect().bottom - body.top) + ui.body.scrollTop;
  let need = act ? rel(act) + 26 + 14 : 300; const withRail = rail ? rel(rail) + 14 : 0; if (withRail && withRail <= H * .9) need = Math.max(need, withRail);
  // Im Reiseinstrument ist die Karte Teil der Entscheidung: der Peek bleibt kompakt,
  // Details sind per Griff/Wischen oder Details-Taste jederzeit erreichbar.
  // 3.4.2: hoch genug für Ladestopp und Navigation, aber über der Fläche bleiben immer mindestens 101 px Karte frei (seit 3.6 mit Viertelstufen-Zoom)
  const phoneRoute = res?.mode === 'route' && !wide(); if (phoneRoute && act) need += 8;
  const free = phoneRoute ? H - Math.max(0, ui.top.getBoundingClientRect().bottom + 101 - (ui.sheet.getBoundingClientRect().top - new DOMMatrixReadOnly(getComputedStyle(ui.sheet).transform === 'none' ? '' : getComputedStyle(ui.sheet).transform).m42)) : 0;
  const cap = phoneRoute ? Math.max(260, Math.min(H * .86, free)) : H;
  return { over: phoneRoute && act ? need - cap : act && !wide() && res ? rel(act) + 34 - H + 24 : 0, // Ortssuche (3.7.6): Griff 27 px, darunter der Knopf mit 7 px Luft; 24 = Schwelle in fitPeek
     full: 0, peek: Math.max(0, Math.round(H - Math.min(cap, Math.max(250, need)))), min: Math.max(0, Math.round(H - 112)) };
}
// Vollbild auf dem Smartphone: Suchkapsel ausblenden, damit Einstellungen, Listen und Details den ganzen Bildschirm nutzen
// 3.7.4: „Navigation starten“ muss ohne Scrollen ganz zu sehen sein. Nur wenn der Platz nicht reicht, wird der erste Stopp gekürzt: erst die Zeile „Schneller/Günstiger möglich“, dann der Name auf eine Zeile (aufgeklappt steht beides vollständig da).
function fitPeek() { for (const k of ['', '1', '2']) { if (k) ui.root.dataset.tight = k; else delete ui.root.dataset.tight; if (offsets().over <= 24) return; } }
// 3.8.0 Bewegung der Fläche: immer von der sichtbaren Lage zur neuen, auch mitten in einer laufenden Bewegung und auch dann, wenn dabei der Suchkopf weicht oder zurückkommt
// (vorher sprang die Fläche um dessen Höhe). Nur transform, Feder ohne Nachschwingen mit dem Schwung des Fingers; der Browser rechnet sie unabhängig von laufender Arbeit.
const GL = { to: null, a: null, hold: 0, miss: false }; // hold: Finger liegt auf der Fläche – Nachladen verschiebt sie nicht unter ihm weg
function spring(from, to, v = 0, W = 28) {
  const A = from - to, B = v + W * A, K = [];
  for (let t = 0; t < .5; t += 1 / 60) { const x = (A + B * t) * Math.exp(-W * t); if (t > .1 && Math.abs(x) < .4) break; K.push({ transform: `translate3d(0,${(to + x).toFixed(1)}px,0)` }); }
  K.push({ transform: `translate3d(0,${to}px,0)` }); return [K, { duration: (K.length - 1) * 1000 / 60, easing: 'linear' }];
}
const still = () => RM.matches || document.documentElement.dataset.fx === 'low';
const sheetY = () => GL.a ? new DOMMatrixReadOnly(getComputedStyle(ui.sheet).transform).m42 : GL.to || 0;
function place(y) { GL.a?.cancel(); GL.a = null; GL.to = y; ui.sheet.style.bottom = ''; ui.sheet.style.transform = `translate3d(0,${y}px,0)`; }
function glide(from, to, v) {
  if (GL.hold && performance.now() - GL.hold < 1500) { GL.miss = true; return; }
  if (GL.a && Math.abs(to - GL.to) < 1 && Math.abs(from - sheetY()) < 1) return; // läuft bereits dorthin
  const first = GL.to == null; place(to); if (first || still() || Math.abs(from - to) < 1) return;
  if (from < 0) ui.sheet.style.bottom = `${from}px`; // Inhalt reicht während der Bewegung bis zur Unterkante
  const a = GL.a = ui.sheet.animate(...spring(from, to, v)); a.onfinish = () => { if (GL.a === a) { GL.a = null; ui.sheet.style.bottom = ''; } };
}
const topH = () => ui.root.style.setProperty('--top-h', `${Math.round(ui.top.getBoundingClientRect().height + (wide() ? 18 : 14))}px`);
function setDetent(d, v = 0) {
  if (d === 'half') d = 'full'; const w = wide(), y0 = ui.sheet.getBoundingClientRect().top, focus = !w && d === 'full', turn = !w && focus !== ui.root.hasAttribute('data-focus'), wants = $('.ccx-wants'), w0 = turn && wants?.getBoundingClientRect().top;
  detent = d; ui.root.toggleAttribute('data-focus', focus); ui.sheet.dataset.detent = d; if (turn) topH();
  if (d === 'peek' && !w) fitPeek(); else delete ui.root.dataset.tight;
  if (w) { GL.a?.cancel(); GL.a = null; GL.to = null; ui.sheet.style.removeProperty('transform'); return; }
  if (d !== 'full' && ui.body.scrollTop && (pane === 'decide' || pane === 'detail')) ui.body.scrollTop = 0; // abgesenkt steht wieder Betrag und Name da
  const to = offsets()[d] ?? 0, moved = GL.to != null; glide(y0 - ui.clip.getBoundingClientRect().top, to, v);
  if (turn && moved && !still()) {
    if (wants) { const dy = w0 - wants.getBoundingClientRect().top; if (dy) wants.animate(...spring(dy, 0)); }
    if (!focus) $('#ccxCapsule')?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'ease-out' });
  }
}
// Flüssiges Sheet: Ziehen auf der gesamten Fläche (Griff, Kopf, Inhalt), Achsenerkennung gegen Konflikte mit vertikalem Scrollen
// und den horizontalen Alternativkarten, Fingerfolge ohne Übergang, Einrasten mit Geschwindigkeit. Eine laufende Bewegung lässt sich jederzeit abfangen.
function dragSheet() {
  const sh = ui.sheet, THR = 7; let g = null, raf = 0, pend = null;
  const clampRubber = (v, lo, hi) => v < lo ? lo + (v - lo) * .25 : v > hi ? hi + (v - hi) * .25 : v; // Gummiband an den Enden
  const flush = () => { raf = 0; if (pend != null) { GL.to = pend; sh.style.transform = `translate3d(0,${pend}px,0)`; pend = null; } };
  const follow = v => { pend = v; if (!raf) raf = requestAnimationFrame(flush); };
  const begin = (x, y) => {
    if (wide()) return false; const y0 = sheetY(), held = !!GL.a; if (held) place(y0);
    // Nach oben folgt die Fläche dem Finger bis über den Suchkopf, der in der vollen Ansicht weicht
    const O = offsets(), up = ui.root.hasAttribute('data-focus') ? 0 : ($('#ccxCapsule')?.getBoundingClientRect().height || -10) + 10; O.full = -up; delete O.over;
    g = { x, y, o0: y0, O, up, held, axis: null, s: [{ t: performance.now(), y }], cur: y0 }; GL.hold = performance.now(); GL.miss = false; return true;
  };
  const move = (x, y, prevent) => {
    if (!g) return; const dx = x - g.x, dy = y - g.y; GL.hold = performance.now();
    if (!g.axis) {
      if (Math.hypot(dx, dy) < THR) return;
      if (Math.abs(dx) > Math.abs(dy) * 1.15) { g.axis = 'h'; return; }                    // horizontale Alternativkarten: nativ
      if (detent === 'full' && !(ui.body.scrollTop <= 0 && dy > 0)) { g.axis = 's'; return; } // im Detail erst scrollen, dann herunterziehen
      g.axis = 'v'; sh.classList.add('drag'); if (g.up) sh.style.bottom = `${-g.up}px`;
    }
    if (g.axis !== 'v') return; prevent();
    g.cur = clampRubber(g.o0 + dy, g.O.full, g.O.min); follow(g.cur);
    const now = performance.now(); g.s.push({ t: now, y }); while (g.s.length > 2 && now - g.s[0].t > 110) g.s.shift();
  };
  let dragEnd = 0;
  const end = () => {
    if (!g) return; const s = g; g = null; GL.hold = 0; if (s.axis !== 'v') { if (s.held || GL.miss) setDetent(detent); return; } dragEnd = performance.now(); sh.classList.remove('drag'); cancelAnimationFrame(raf); raf = 0; pend = null; place(s.cur); sh.style.bottom = '';
    const a = s.s[0], b = s.s[s.s.length - 1], v = b.t > a.t && performance.now() - b.t < 90 ? (b.y - a.y) / (b.t - a.t) : 0; // px/ms, positiv = nach unten; angehalten = kein Schwung
    const O = s.O, proj = s.cur + v * 240, order = Object.entries(O).sort((p, q) => p[1] - q[1]);
    let best = order.reduce((m, e) => Math.abs(e[1] - proj) < Math.abs(m[1] - proj) ? e : m)[0];
    if (Math.abs(v) > .55) { const i = order.findIndex(e => e[0] === best); const base = order.findIndex(e => e[0] === detent); const want = Math.max(0, Math.min(order.length - 1, base + (v > 0 ? 1 : -1))); best = order[(v > 0 ? Math.max(i, want) : Math.min(i, want))][0]; }
    setDetent(best, v * 1000); if (best === 'peek' || best === 'min') setTimeout(() => revealSelected(), 320);
  };
  // Touch (iPhone): nicht passiv, damit das Ziehen das Scrollen sicher übersteuert
  const touch = e => { if (g && e.touches.length === 1) move(e.touches[0].clientX, e.touches[0].clientY, () => e.cancelable && e.preventDefault()); };
  sh.addEventListener('touchstart', e => {
    if (e.touches.length !== 1) { end(); return; } if (!begin(e.touches[0].clientX, e.touches[0].clientY)) return;
    // Wird das berührte Element während der Geste neu gezeichnet, meldet der Browser nur noch dort – sonst bliebe die Fläche auf halber Höhe stehen
    const t = e.target, out = f => x => { if (!sh.contains(t)) f(x); }; t.addEventListener('touchmove', out(touch), { passive: false }); for (const k of ['touchend', 'touchcancel']) t.addEventListener(k, out(end), { once: true });
  }, { passive: true });
  sh.addEventListener('touchmove', touch, { passive: false });
  sh.addEventListener('touchend', end); sh.addEventListener('touchcancel', end);
  // Maus/Stift: nur am Griff (Entwicklung, Tests ohne Touch)
  const gr = $('.ccx-grip');
  gr.addEventListener('pointerdown', e => { if (e.pointerType === 'touch' || !begin(e.clientX, e.clientY)) return; gr.setPointerCapture(e.pointerId); g.mouse = true; });
  gr.addEventListener('pointermove', e => { if (g?.mouse) move(e.clientX, e.clientY, () => { }); });
  gr.addEventListener('pointerup', () => { if (g?.mouse) end(); }); gr.addEventListener('pointercancel', end);
  // Antippen des Griffs: nächste Ansicht (Karte → Empfehlung → Details → Empfehlung)
  // 3.7.5: Vergleich, Symbolzeile und Kopfzeile kommen erst nach dem ersten Plan – bei jeder Größenänderung neu einpassen
  let fitRaf = 0; const ro = new ResizeObserver(() => { cancelAnimationFrame(fitRaf); fitRaf = requestAnimationFrame(() => { if (!wide() && detent === 'peek' && pane === 'decide' && res && !ui.body.scrollTop && !sh.classList.contains('drag')) setDetent('peek'); }); }); ro.observe(ui.p.decide); ro.observe(ui.top);
  const cycle = () => setDetent(detent === 'min' ? 'peek' : detent === 'peek' ? 'full' : 'peek');
  gr.addEventListener('click', () => { if (performance.now() - dragEnd > 350) cycle(); });
  gr.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); cycle(); } });
}

// ---------- Darstellung der 2.27-Ergebnisse ----------
const recsOf = () => (res?.recs || []);
const findC = id => (res?.plan?.infeasible===false ? res.plan.stops?.find(s=>s.c.st.id===id)?.c : null) || (res?.cands || []).find(c => c.st.id === id) || (res?.base || []).find(c => c.st.id === id);
const recOf = id => { const r=recsOf().find(r=>r.c.st.id===id); const p=res?.plan?.infeasible===false?res.plan.stops?.find(s=>s.c.st.id===id):null; return p ? {...r,key:'plan',label:r?.label||'Geplanter Ladestopp',c:p.c,cost:p.cost,E:p.E} : r; };
const qcls = o => o ? priceClass(o) : 'unk';
const priceTxt = o => o ? `${o.aged ? '≈ ' : QMARK[priceClass(o)] || ''}${n2(o.energyHi ?? o.energy)}` : '–';
const distOf = c => res?.mode === 'route' ? c.kmAlong : (c.roadKm ?? c.dist);
const distKind = c => res?.mode === 'route' ? 'Strecke' : c.roadKm != null ? 'Straße' : 'Luftlinie';
const distTxt = c => res?.mode === 'route' ? `km ${Math.round(c.kmAlong ?? 0)}` : `${km(c.roadKm ?? c.dist)} km ${distKind(c) === 'Straße' ? 'Straße' : 'Luftlinie'}`;
const curTxt = c => !c.offer && c.groups?.length && c.groups.every(g => g.cur === 'unk') ? 'AC/DC unbekannt' : `${c.st.maxKw ? Math.round(c.st.maxKw) + ' kW ' : ''}${String(c.cur || '').toUpperCase()}`;
// Preisqualität als Instrument: vier Stufen = Statusklasse der Preisangabe (bestätigt/eigener Wert 4, unverbindlich/Obergrenze 2, veraltet 1, unbekannt 0).
// Keine Vertrauens- oder Prozentwerte – reine Einordnung der vorhandenen Klasse; der Klartext bleibt immer daneben.
const QSTEP = { ok: 4, own: 4, hint: 2, cap: 2, old: 1, unk: 0 };
const qMeter = k => `<span class="qm" aria-hidden="true">${[1, 2, 3, 4].map(n => `<i${n <= (QSTEP[k] ?? 0) ? ' class="on"' : ''}></i>`).join('')}</span>`;
function qChip(o) { const k = qcls(o); return `<span class="ccx-q ${k}" title="Preisqualität: ${esc(PCLASS[k])} – Stufe ${QSTEP[k] ?? 0} von 4 (Statusklasse der Preisangabe, kein Prozentwert)">${qMeter(k)}<span class="qt">${esc(stateTxt(o))}</span></span>`; }
// 3.5: eine Aussage je Preis in Karte, Stoppübersicht, Liste und Detail (core.priceState)
const stateTxt = o => { const s = priceState(o); return `${s.text}${s.k !== 'ok' && s.k !== 'unk' && s.at ? ` ${s.at}` : ''}`; };
const stateNote = o => priceState(o).note;
const shownOf = c => c.offer || c.saved || null; // letzter bekannter Preis (≈) auch ohne aktuellen Preis sichtbar, außerhalb der Rangfolge
const REGSRC = { afir: 'AFIR-Register', ndw: 'NDW-Register', ch: 'BFE-Register', fr: 'IRVE-Register', mobi: 'AFIR (Mobilithek)', odh: 'Open Data Hub', kwi: 'Kilowatt Index (Tesla)' };
function accessBasis(c) {
  const st = c.st, a = st.osm?.x?.a || '';
  if (a) return `OpenStreetMap: access=${a}${REGSRC[st.src] ? ' · zusätzlich im Register als öffentlich gemeldet' : ''}`;
  if (st.usage) return `Open Charge Map: ${st.usage}`;
  if (REGSRC[st.src]) return `${REGSRC[st.src]}: als öffentlich gemeldet${st.osm ? '; OpenStreetMap ohne Zugangsangabe' : '; keine unabhängige Gegenprobe (kein OpenStreetMap-Eintrag)'}`;
  return 'Quelle ohne Zugangsangabe';
}
const dDE = d => (d ? new Date(d).toLocaleDateString('de-DE') : null);
// Herkunft und zeitliche Gültigkeit des Preises (nur vorhandene Angaben des Kerns); für Tesla/unverbindliche Preise immer sichtbar
function provText(c) {
  const f = stationFacts(c, res, S), o = c.offer; if (!o) return c.saved ? `${c.saved.why}${c.st.noPrice ? `. ${c.st.noPrice}` : ''}` : `Kein aktueller Preis. ${CC.priceGap(c)}`;
  const parts = [`Quelle: ${f.source || 'nicht angegeben'}`, f.sourceFetched ? `Datenstand ${f.sourceFetched}` : null, f.tariffChanged ? `letzte Preisänderung ${f.tariffChanged}` : null, f.validUntil ? `gültig bis ${f.validUntil}` : 'Gültigkeitsende nicht angegeben'].filter(Boolean);
  if (c.st.isTesla && /kilowatt/i.test(f.source || '') && qcls(o) !== 'ok') parts.push('automatische Aktualisierung ausgesetzt – Preis kann abweichen', ...[teslaCheckText(c.st, true)].filter(Boolean));
  return parts.join(' · ');
}
// Belegung: Zahlen mit Uhrzeit nur aus aktueller Momentaufnahme, sonst „unbekannt“; für spätere Ankunft ausdrücklich ohne Prognose
const occHtml = c => { const o = occText(c); return o.k === 'unk' ? (c.avail?.total && c.avail.at ? `unbekannt (letzte Betreibermeldung ${new Date(c.avail.at).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })})` : 'unbekannt (keine Echtzeitdaten)') : esc(o.text + (o.note ? ` · ${o.note}` : '')); };
// 3.7.9: Kurzform für die Empfehlung – Zahlen nur aus aktueller Meldung; die Hauptempfehlung sagt auch, wenn der Zustand unbekannt ist
const occShort = (c, hero = false) => { const o = occText(c), a = c.avail || {}; if (o.k === 'unk') return hero ? '<span class="ccx-occ" data-k="unk">Status unbekannt</span>' : ''; if (o.k === 'hint') return '<span class="ccx-occ" data-k="hint">evtl. gestört</span>'; const n = (a.total || 0) - (a.down || 0); return `<span class="ccx-occ" data-k="${o.k}">${o.k === 'down' ? 'außer Betrieb' : `${o.soon ? '' : 'jetzt '}${o.k === 'full' ? 'voll belegt' : `${a.free} von ${n} frei`}${a.down ? `<i> · ${a.down} defekt</i>` : ''}`}</span>`; };
const noOccTxt = () => res?.live?.state === 'load' ? 'Belegung wird abgefragt …' : res?.live?.state === 'err' ? 'Belegung unbekannt: Die Statusquelle antwortet gerade nicht.' : res?.mode === 'route' ? 'Belegung hier unbekannt. Abgefragt werden die geplanten Stopps und jede geöffnete Station.' : 'Belegung unbekannt: hier gibt es keine freien Echtzeitdaten.';
const lab = (k, v, cls = '') => `<span class="ccx-tag lab${cls ? ' ' + cls : ''}"><b>${k}</b>${v}</span>`;
// Preisqualität (Chip), Zugang und Belegung getrennt – jeweils mit eigener Beschriftung
function tagsFor(c, noQ = false) {
  const t = noQ ? [] : [qChip(c.offer)], acc = c.access || {};
  t.push(lab('Zugang', esc(acc.text || 'unbekannt'), acc.cls === 'restricted' ? 'warn' : ''));
  t.push(lab('Belegung', occHtml(c), c.avail?.kind === 'down' || c.avail?.kind === 'full' || c.avail?.outHint ? 'warn' : ''));
  t.push(c.useOk === true ? lab('Zahlung', 'passt zu deinem Profil') : lab('Zahlung', 'ungeklärt', 'warn'));
  if (isSC(c.st)) t.push('<span class="ccx-tag">Tesla Supercharger</span>');
  if (c.offer?.feesUnknown) t.push('<span class="ccx-tag warn">weitere Gebühren möglich</span>');
  if (c.unsure) t.push('<span class="ccx-tag warn">Stromart/Leistung unbestätigt</span>');
  if (c.st.ownKw) t.push(`<span class="ccx-tag">${Math.round(c.st.ownKw)} kW selbst erfasst</span>`);
  return t.join('');
}
function figure(c, k, E) {
  const o = shownOf(c), sv = !c.offer && c.saved ? c.savedCost : null, eff = o && (o.minute || o.session) && k?.bought > 0 ? effPerKWh(k) : null; // 3.9.3: letzter bekannter Preis steht im Detail wie in Liste und Karte (≈, mit Datum)
  const unit = `<div class="ccx-unit">${priceTxt(o)} <small>€/kWh</small><span class="ccx-usub">${k ? ` · für ${E} kWh${eff != null ? ` · effektiv ${n2(eff)} €/kWh*` : ''}${res.mode !== 'route' && E === S.car.energyKWh && overfull(c, S.car) ? ` · <b class="ccx-ovr">Akku fasst ${String(overfull(c, S.car).fit).replace('.', ',')} kWh</b>` : ''}` : sv ? ` · für ${S.car.energyKWh} kWh, unverbindlich` : ' · Preis unbekannt'}</span></div>`;
  return `<div class="ccx-figure"><div class="ccx-total">${k ? n2(k.total) : sv ? `≈ ${n2(sv.total)}` : '–'}<small>€</small></div>
    <div class="ccx-fcol">${unit}${qChip(o)}</div></div>`;
}
function metrics(c, k) {
  const f = stationFacts(c, res, S), route = res.mode === 'route';
  return `<div class="ccx-metrics">
    <div class="ccx-metric"><b>${route ? Math.round(c.kmAlong ?? 0) : km(f.distanceKm)}<small> km</small></b><span>${route ? 'Strecke' : esc(f.distanceKind)}</span></div>
    <div class="ccx-metric"><b>${km(c.detourKm)}<small> km</small></b><span>Mehrweg</span></div>
    <div class="ccx-metric"><b>${k ? hm(k.minutes) : '–'}</b><span>Laden</span></div>
    <div class="ccx-metric"><b>${c.st.maxKw ? Math.round(c.st.maxKw) : '–'}<small> kW</small></b><span>${esc(String(c.cur || '').toUpperCase())}</span></div></div>`;
}
const IS_APPLE = /iPhone|iPad|Macintosh/.test(navigator.userAgent) && !/Tesla/.test(navigator.userAgent);
function navLinks(c) {
  const f = stationFacts(c, res, S), l = mapLinks(f);
  if (!l.google) return '<p class="ccx-sub">Navigation nicht verfügbar: Koordinaten fehlen oder sind ungültig.</p>'; // TECH 01: nie ein Ziel ohne gültige Koordinaten
  // Bezeichnung nur für tatsächlich ausgeführte Übergaben: Link in die Karten-App bzw. Web Share/Kopieren der Zielkoordinaten (keine Tesla-Schnittstelle vorausgesetzt)
  return `<a class="ccx-btn primary" href="${esc(IS_APPLE ? l.apple : l.google)}" target="_blank" rel="noopener">${IS_APPLE ? 'In Apple Karten' : 'In Google Maps'}</a><button type="button" class="ccx-btn" data-share="${esc(c.st.id)}">${navigator.share ? 'Ziel teilen' : 'Ziel kopieren'}</button>`;
}
async function share(f) { const d = shareData(f); if (!d) { toast('Navigation nicht verfügbar: Koordinaten fehlen oder sind ungültig'); return; } try { if (navigator.share) await navigator.share(d); else { await navigator.clipboard.writeText(d.text + '\n' + d.url); toast('Ziel kopiert – in die Navigation einfügen'); } } catch { } }
function toast(t) { const m = document.createElement('div'); m.className = 'ccx-msg'; m.textContent = t; m.style.cssText = 'position:fixed;left:50%;bottom:90px;transform:translateX(-50%);z-index:20'; document.body.append(m); setTimeout(() => m.remove(), 1800); }

// Adaptive Suchkapsel: nach abgeschlossener Suche kompakt (Kopfzeile ausgeblendet, engere Zeilen) – Suchort, AC/DC/Alle, Energie und Filter bleiben direkt erreichbar;
// Antippen des Suchfelds erweitert, nach dem Bearbeiten wird wieder verdichtet.
function setCompact(on) {
  on = !!on && !!res; if (ui.top.classList.contains('compact') === on) return;
  ui.top.classList.toggle('compact', on); ui.capsule?.classList.toggle('compact', on); requestAnimationFrame(() => { layout(); if (on && res && !res.viewport && pane === 'decide') setTimeout(fit, 120); }); // Kartenausschnitt an die neue Kopfhöhe anpassen
}
function wireCompact() {
  const cap = ui.capsule = $('#ccxCapsule'); let t = 0;
  cap.addEventListener('focusin', e => { clearTimeout(t); if (e.target.matches('input[type=text],input:not([type]),input[type=search]')) setCompact(false); });
  cap.addEventListener('focusout', () => { clearTimeout(t); t = setTimeout(() => { if (res && res.mode !== 'route' && !cap.contains(document.activeElement)) setCompact(true); }, 350); });
  cap.addEventListener('click', e => { if (cap.classList.contains('compact') && e.target.closest('#ccxMore,.ccx-expand')) setCompact(false); });
}
function renderHello() {
  ui.root.removeAttribute("data-mode"); setCompact(false);
  if (askHtml() && !ui.askNamed) { ui.askNamed = true; CC.store.named?.then(() => document.querySelectorAll('[data-ask]').forEach(x => { x.outerHTML = askHtml(); })); } // Tarifnamen stehen erst nach dem Laden des Katalogs fest
  const fr = firstRunCard(), sm = $('#search .seg button.on')?.dataset.mode; ui.helloMode = sm;
  if (sm === 'route') { ui.p.decide.innerHTML = `${fr}<div class="ccx-hello"><h2>Wohin geht die Reise?</h2><p>Start, Ziel und Akkustand genügen.</p></div>`; ui.root.toggleAttribute('data-empty', !fr && !wide()); setDetent('peek'); return; }
  ui.root.removeAttribute('data-empty');
  ui.p.decide.innerHTML = `${askHtml()}${fr}<div class="ccx-hello"><h2>Wo möchtest du laden?</h2><p>Vergleich der Gesamtkosten inklusive Umweg, Ladeverlusten und Gebühren.</p>
    <div class="ccx-actions"><button type="button" class="ccx-btn primary" data-hello="gps">Mein Standort</button><button type="button" class="ccx-btn" data-geo-map>Auf Karte wählen</button></div></div>`;
  setDetent('peek');
}
function renderBusy() {
  ui.root.removeAttribute('data-empty');
  if (ui.early) return; // Hauptplan ist schon sichtbar – nicht wieder verdecken
  ui.dock.innerHTML=''; syncDock(); ++threadSeq; threadLayer?.clearLayers(); markSelected(null);
  const st = $('#status').textContent || 'Berechnung läuft …', route = $('#search .seg button.on')?.dataset.mode === 'route', step = /Ladeplan/.test(st) ? 4 : /Umwege/.test(st) ? 3 : /Ladestationen entlang/.test(st) ? 2 : 1, pv = ui.preview;
  ui.p.decide.innerHTML = `<div class="ccx-busy"><div class="ccx-bhead">${pv ? `<h2>${Math.round(pv.km)} km · ${hm(pv.min)} Fahrt</h2>` : `<h2>${route ? 'Reise wird geplant' : 'Suche läuft'}</h2>`}<button type="button" id="cancelRun2" class="ccx-textbtn">Abbrechen</button></div>${route ? `<ol class="ccx-steps" aria-hidden="true">${['Route', 'Stationen', 'Umwege', 'Ladeplan'].map((x, i) => `<li class="${i + 1 < step ? 'done' : i + 1 === step ? 'on' : ''}">${x}</li>`).join('')}</ol>` : ''}<div class="ccx-eyebrow">${esc(st)}</div></div><div class="ccx-skel" style="height:72px"></div><div class="ccx-skel" style="height:52px"></div><div class="ccx-skel" style="height:52px"></div>`;
  if (pane === 'detail' || pane === 'list') show('decide', detent === 'min' ? 'peek' : detent); // keine alten Ergebnisse als aktuell zeigen (wie 2.27)
}
function dropPreview() { ui.preview?.lay.remove(); ui.preview = null; }
// Standort abgelehnt: „Neu abfragen“ öffnet in Safari standort.html (neues Hauptdokument), sonst fragt dieselbe Seite neu
function geoActions(t) {
  const m = t.match(/\(Diagnose: G(\d) · ([^·)]+)/); if (!m) return '';
  const btn = (k, x, p) => `<button type="button" class="ccx-btn${p ? ' primary nogo' : ''}" data-geo${k}>${x}</button>`, home = /Home/.test(m[2]);
  const row = (h, x = '') => `<div class="ccx-geo"><h2>${m[1] === '1' ? 'Standort nicht freigegeben' : 'Standort nicht verfügbar'}</h2><div class="ccx-actions">${h}</div><div class="ccx-msg err">${esc(t)}</div></div><div class="ccx-geomore">${x}<button type="button" class="ccx-textbtn" data-geo-copy>Diagnose kopieren</button></div>`;
  if (lockedUntil()) return row(btn('-map', 'Auf Karte wählen', true) + (home ? btn('-safari', 'In Safari öffnen') : ''), '<button type="button" class="ccx-textbtn" data-geo-force>Trotzdem abfragen</button>');
  return row(btn('', m[1] === '1' ? 'Neu abfragen' : 'Erneut abfragen', true) + btn('-map', 'Auf Karte wählen'), home ? '<button type="button" class="ccx-textbtn" data-geo-safari>In Safari öffnen</button>' : '');
}
function renderPicked() { const h = ui.p.decide.querySelector('.ccx-hello'); if (h) h.innerHTML = '<h2>Start gesetzt</h2><p>Gewählter Kartenpunkt als Start. Jetzt Ziel und Akkustand eingeben.</p>'; }
// 3.4.4: Standort ohne Browser-Freigabe wählen: Karte unter das feste Kreuz schieben, bestätigen. Gilt für Umkreissuche und Start der Strecke.
const wantPick = () => { if (CC.wantPick && ui.root) { CC.wantPick = false; setTimeout(startPick, 60); } }; document.addEventListener('cc:pick', wantPick); // von standort.html: „Auf Karte wählen“
function startPick() {
  if (CC.picking) return; const box = $('.ccx-stage', ui.root), el = document.createElement('div'), old = { c: map.getCenter(), z: map.getZoom() }; CC.picking = true; ui.root.classList.add('ccx-picking');
  el.id = 'ccxPick'; el.innerHTML = '<i class="cross" aria-hidden="true"></i><p class="hint">Karte verschieben, bis das Kreuz auf deinem Standort liegt</p><div class="bar"><button type="button" class="ccx-btn" data-x>Abbrechen</button><button type="button" class="ccx-btn primary nogo" data-ok>Hier bin ich</button></div>';
  box.append(el); L.DomEvent.disableClickPropagation(el.querySelector('.bar'));
  const p = CC.lastPick?.(), g = CC.gps?.(); setTimeout(() => { map.invalidateSize({ animate: false }); if (g) map.setView([g.lat, g.lon], 15, { animate: false }); else if (p) map.setView(p, 14, { animate: false }); }, 60);
  const label = () => { const far = map.getZoom() < 10; el.querySelector('[data-ok]').textContent = far ? 'Näher heran' : 'Hier bin ich'; if (!far) el.querySelector('.hint').textContent = 'Karte verschieben, bis das Kreuz auf deinem Standort liegt'; }; map.on('zoomend', label); setTimeout(label, 120); // weit herausgezoomt: der Knopf sagt, was er tut
  const end = () => { map.off('zoomend', label); el.remove(); ui.root.classList.remove('ccx-picking'); setTimeout(() => { CC.picking = false; layout(); }, 80); };
  el.querySelector('[data-x]').onclick = () => { map.setView(old.c, old.z, { animate: false }); end(); };
  el.querySelector('[data-ok]').onclick = () => { const c = map.getCenter().wrap(); if (map.getZoom() < 10) { el.querySelector('.hint').textContent = 'Bitte näher heranzoomen, damit der Standort genau genug ist'; map.setZoom(Math.min(map.getZoom() + 3, 12)); return; } end(); if (!res) renderHello(); show('decide', 'peek'); CC.pickHere(c); if ($('#search .seg button.on')?.dataset.mode === 'route') { if (!res) renderPicked(); if (!$('#to').value.trim()) $('#to').focus({ preventScroll: true }); } }; // 3.4.7: die Ablehnung ist erledigt, die rote Meldung verschwindet
}
// Home-Bildschirm-App → Safari: iOS reicht nur x-safari-https an Safari weiter (nicht dokumentiert); bleibt die App sichtbar, normaler neuer Tab
function openSafari() { const x = new URL(location.href); x.hash = ''; x.searchParams.set('standort', $('#search .seg button.on')?.dataset.mode === 'route' ? 'route' : 'place'); const u = x.href; location.href = u.replace(/^http/, 'x-safari-http'); setTimeout(() => { if (document.visibilityState === 'visible') open(u, '_blank'); }, 1500); }
function renderError(t) { dropPreview(); ui.root.removeAttribute('data-empty'); res=null; ui.root.removeAttribute("data-mode"); ui.dock.innerHTML=''; syncDock(); ++threadSeq; threadLayer?.clearLayers(); markSelected(null); const geo = geoActions(t); ui.p.decide.innerHTML = geo || `<div class="ccx-msg err">${esc(t)}</div>${/erneut versuchen\.?$|Erneut versuchen/.test(t) && !/Diagnose/.test(t) ? '<div class="ccx-actions"><button type="button" class="ccx-btn primary" data-go>Erneut versuchen</button></div>' : ''}`; pane='decide'; for(const [k,e] of Object.entries(ui.p))e.classList.toggle('on',k==='decide'); setNav('decide'); setDetent('peek'); }

function render(fresh = false) {
  dropPreview(); if (!res) return renderHello();
  if (fresh && ui.early && !res.partial) { ui.early = false; fresh = false; } // Hauptplan war schon sichtbar: Einzelheiten ergänzen, Ansicht des Nutzers nicht zurücksetzen
  const flt = ($('#optSummary')?.textContent || '').trim(), ctx = [res.where?.short || (res.pts || []).map(p => p.short).join(' → '), flt].filter(Boolean).join(' · ');
  $('#ccxCtx').textContent = ctx; $('.ccx-mapctx').textContent = flt; // Tesla-Karte: nur Umkreis und Filter – der Ort steht im Suchfeld bzw. Reisetitel
  $('#ccxWhere').textContent = wide() ? '' : ctx;
  // Strecke: nach der Berechnung Eingabe zu einer Zeile verdichten (antippen = bearbeiten), damit Karte und Ladeplan Raum haben
  const cap = $('#ccxCapsule'); let sum = $('#ccxRouteSum');
  if (res.mode === 'route' && fresh) { if (!sum) { sum = document.createElement('button'); sum.type = 'button'; sum.id = 'ccxRouteSum'; sum.className = 'ccx-routesum'; cap.prepend(sum); sum.addEventListener('click', () => { cap.classList.remove('collapsed'); layout(); $('#from').focus(); }); }
    sum.innerHTML = `<b>${esc((res.pts || []).map(p => p.short?.split(' · ')[0]).join(' → '))}</b><span>bearbeiten</span>`; sum.setAttribute('aria-label', `Strecke bearbeiten: ${sum.querySelector('b').textContent}`); if (CC.softRun !== CC.runs) cap.classList.add('collapsed'); layout(); } // Nachgerechnetes klappt eine gerade offene Eingabe nicht zu
  if (res.mode !== 'route') { cap.classList.remove('collapsed'); if (fresh) setCompact(true); }
  ui.root.dataset.mode = res.mode; ui.root.dataset.resultId = CC.result?.resultId || ''; renderDecide(); if (pane === 'list') renderList(); if (pane === 'more') renderMore(); syncProfile();
  tuneMap2(); if (CC.softRun !== CC.runs) setTimeout(() => revealSelected(), 700); // Nachgeholtes oder Nachgerechnetes verschiebt die Karte nicht
  if (pane !== 'detail' && !(fresh && !res.viewport && res.mode==='route')) { const j = journeyView(res, S.car); const c = j ? j.stops[0]?.c : recsOf()[0]?.c; drawThread(c || null); markSelected(c || null); }
  if (pane === 'detail' && sel && findC(sel)) openDetail(sel, { pan: false, keep: true });
  else if (fresh && !res.viewport && (CC.softRun !== CC.runs || ui.fitFor !== (res.coords || res.where))) { ui.fitFor = res.coords || res.where; show('decide', wide() ? detent : 'peek'); fit(); } // Nachrechnen derselben Suche lässt Ansicht und Karte stehen, die erste Anzeige passt sie immer ein
}

// 3.7.6: frei gewählte Vergleichsmenge und tatsächlich ladbare Energie auseinanderhalten; die eigene Eingabe ändert nur ein Tippen
const overHtml = c => { const o = overfull(c, S.car); return o ? `<div class="ccx-over"><p><b>${n2(o.want, 0)} kWh ist deine Vergleichsmenge.</b> In dein Fahrzeug passen höchstens ${String(o.fit).replace('.', ',')} kWh: hier ${n2(o.cost.total)} €, ${hm(o.cost.minutes)}.</p><button type="button" class="ccx-btn" data-energy-fit="${o.fit}">Mit ${String(o.fit).replace('.', ',')} kWh rechnen</button></div>` : ''; };
// 3.7.8: Supercharger mit zu altem Preis – außerhalb der Rangfolge, aber sichtbar und mit einem Tippen aus der Tesla-App bestätigt
const scPlaceHtml = () => { const x = placeSuperchargerHint(res, S); return x ? `<div class="ccx-over" data-sc-place><p><b>Supercharger ${esc(x.c.st.addr?.match(/\b\d{5} ([^,]+)$/)?.[1] || x.c.st.addr?.split(',').pop().trim() || '')} ist nicht in der Rangfolge:</b> Der Fahrertarif ist vom ${new Date(x.at).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' })} und zu alt. Zuletzt ${n2(x.price)} €/kWh, das wären ${n2(x.eur)} €, ${hm(x.min)} Laden, ${km(x.km)} km Mehrweg.</p><button type="button" class="ccx-btn" data-price="${esc(x.c.st.id)}">Mit Preis aus der Tesla-App vergleichen</button></div>` : ''; };
// 3.9.0: Lücke in den Daten oder Stationen durch eigene Filter ausgeblendet: Grund steht am Ergebnis, ein Tippen genügt
const gapHtml = () => !res.partial && CC.notices(res).some(x => x.act === 'again') ? ' · <b class="ccx-gap">Datenlücke</b>' : '';
const noticeHtml = (list = false) => { const l = CC.notices(res).filter(x => list || x.big || !['any', 'kw', 'plug', 'hid'].includes(x.act) || (res.cands || []).length < 4); return `<div data-notices="${list ? 1 : ''}">${l.map(x => x.html ? `<div class="ccx-sub ccx-nt" data-nt="${x.act}">${x.html}</div>` : x.big ? `<div class="ccx-over" data-nt="${x.act}"><p>${esc(x.text)}</p><button type="button" class="ccx-btn" data-notice="${x.act}">${esc(x.label)}</button></div>` : `<p class="ccx-sub ccx-nt" data-nt="${x.act}">${esc(x.text)} <button type="button" class="ccx-textbtn" data-notice="${x.act}">${esc(x.label)}</button></p>`).join('')}</div>`; };
document.addEventListener('cc:notice', () => { if (res) document.querySelectorAll('[data-notices]').forEach(x => { x.outerHTML = noticeHtml(!!x.dataset.notices); }); });
function renderDecide() {
  if (res.mode === 'route') { renderJourney(); return; }
  const R = recsOf(), E = S.car.energyKWh, el = ui.p.decide;
  const nC = (res.cands || []).length, nP = comparable(res).length;
  const rest = R;
  if (!R.length) { ui.dock.innerHTML = ''; syncDock(); el.innerHTML = `<div class="ccx-eyebrow">${nC} Stationen · ${nP} mit nutzbarem Preis</div><div class="ccx-msg">${nC ? 'Kein nutzbarer Preis, deshalb keine Empfehlung.' : 'Keine Empfehlung möglich.'}</div>${noticeHtml(true)}${unpricedHtml(new Set())}${legacyBlock('Was wurde gefunden?', '#verdict', !nC)}`; return; }
  let h = '', why = '';
  {
    const r = rest[0], c = r.c, k = r.cost || c.cost;
    h += `<article class="ccx-hero seam" data-q="${qcls(c.offer)}" data-id="${esc(c.st.id)}">
      <div class="ccx-eyebrow"><span class="role${warnRole(r) ? ' warn' : ''}">${rnum(c.st.id)}${esc(r.label)}${nearestOption()?.st.id === c.st.id ? '<span class="ccx-also"> · zugleich nächstgelegen</span>' : ''}</span>${occShort(c, true)}</div>
      ${figure(c, k, r.E ? Math.round(r.E) : E)}
      <div class="ccx-name">${esc(readableName(c.st))}</div>
      ${metrics(c, k)}
      ${infraHtml(c.st, S.comfortM, res.arriveAt?.(c) || res.when)}
      <div class="ccx-actions">${navLinks(c)}</div>${overHtml(c)}${fitHtml(c, res, S)}${tariffHtml(c, res)}
      ${['ok', 'own'].includes(qcls(c.offer)) ? '' : `<p class="ccx-prov"><b>${esc(PCLASS[qcls(c.offer)])}.</b> ${esc(provText(c))}</p>`}
      <div class="ccx-tags">${tagsFor(c, true)}</div></article>
      `; why = `<details class="ccx-more"><summary>Warum diese Station?</summary><p class="ccx-why">${esc(r.why || '')}</p></details>`;
  }
  const alts = rest.slice(1), base = rest[0].cost || rest[0].c.cost;
  // nächstgelegene Option: Referenz für die Mehrkosten = günstigste (bestätigte) Option der Empfehlungen; nicht doppelt anzeigen, wenn schon als Empfehlung/Alternative sichtbar
  const near = nearestOption(), shownIds = new Set(R.map(r => r.c.st.id)), cheapRec = R.find(r => r.key === 'cheap') || R[0];
  const nearCard = near && !shownIds.has(near.st.id) && cheapRec ? nearestCard(near, cheapRec.cost || cheapRec.c.cost, priceClass(cheapRec.c.offer) === 'ok', (recsOf().find(x => !/^plan/.test(x.key)) || cheapRec).c) : '';
  const nearIsShown = near && shownIds.has(near.st.id);
  const rail = alts.map(r => altCard(r, base, nearIsShown && r.c.st.id === near.st.id)).join('') + nearCard;
  const railBlock = rail ? `<div class="ccx-h"><span>Alternativen</span><span>${alts.length + (nearCard ? 1 : 0)}</span></div><div class="ccx-rail">${rail}</div>` : '';
  // Tesla-Breitbild: Alternativen als Tickets am unteren Kartenrand (Entscheidung ohne Scrollen); Smartphone: unter dem Hauptinstrument
  h += noticeHtml() + askHtml() + scPlaceHtml() + unpricedHtml(new Set([...shownIds, ...(nearCard ? [near.st.id] : [])]));
  if (wide()) { ui.dock.innerHTML = railBlock; h += why; } else { ui.dock.innerHTML = ''; h += railBlock + why; } // Alternativtickets direkt unter dem Hauptinstrument, Begründung danach
  syncDock();
  h += legacyBlock('Antworten auf die Leitfragen', '#summary', false, 'sum');
  h += legacyBlock('Datenlage und Abdeckung', '#verdict', false, '', `${nP} von ${nC} vergleichbar`);
  el.innerHTML = h;
  { const st = rest[0].c.st, my = ++infraSeq; if (infraOf(st, S.comfortM)[0].state === 'load') { const put = () => { const x = my === infraSeq && el.querySelector('.ccx-hero [data-infra]'); if (x) x.outerHTML = infraHtml(st, S.comfortM, res.when, { failed: true }); }; ensureFor([st], S.comfortM).then(put, put); } }
}
// „Nächstgelegene nutzbare Option“: gleiche Auswahlkriterien wie die Empfehlungen (comparable + Zahlungsprofil passt, Filter bestätigt); kleinste Entfernung
// (Ortssuche: Straße bzw. Luftlinie ab Startpunkt; Strecke: kleinster Mehrweg), bei Gleichstand niedrigere Gesamtkosten. Keine Komfortgewichtung, keine eigene Preisrechnung.
// Ersparnis nur bei bestätigtem Preis als Vorteil (Mint) darstellen; unverbindliche/veraltete Preise neutral-bernstein
const r2 = v => Math.round(v * 100) / 100;
const dRound = (a, b) => (Math.round(a * 100) - Math.round(b * 100)) / 100; // Differenz der ANGEZEIGTEN (gerundeten) Beträge – sichtbar konsistent
const recNo = id => recsOf().findIndex(r => r.c.st.id === id) + 1;
const rnum = id => { const n = recNo(id); return n ? `<i class="rnum" title="Empfehlung ${n} (Nummer auf der Karte)">${n}</i>` : ''; };
const ROLE_SHORT = { best: 'Empfohlen', fav: 'Favorit', cheap: 'Günstigste', potential: 'Potenziell günstiger', fast: 'Schnellste', noapp: 'Ohne App', backup: 'Ersatz', later: 'Später günstiger', strategic: 'Strategisch', unclear: 'Nutzbarkeit ungeklärt', comfort: 'Komfort' };
const roleShort = id => { const r = recOf(id); return r ? (ROLE_SHORT[r.key] || r.label.replace(/\s*\(±.*\)$/, '')) : ''; };
// konkreter Vorteil gegenüber der Referenz (Hauptempfehlung bzw. günstigste Option): Ladezeit, Nähe oder Preis – aus den Anzeigewerten des Kerns
function advLine(c, k, refC, refK) {
  if (!k || !refK) return '';
  const dMin = Math.round(refK.minutes) - Math.round(k.minutes), dC = dRound(k.total, refK.total);
  const dist = x => res.mode === 'route' ? x.detourKm : (x.roadKm ?? x.dist), dKm = Math.round(((dist(refC) ?? 0) - (dist(c) ?? 0)) * 10) / 10;
  const cost = dC > 0.004 ? ` für ${n2(dC)} € mehr` : dC < -0.004 ? ` und ${n2(-dC)} € günstiger` : ' ohne Aufpreis';
  if (dMin >= 5) return `${dMin} min kürzere Ladezeit${cost}`;
  if (dKm >= 0.3) return `${km(dKm)} km ${res.mode === 'route' ? 'weniger Umweg' : 'näher'}${cost}`;
  const more = Math.round(((c.detourKm ?? 0) - (refC.detourKm ?? 0)) * 10) / 10; // Preisvorteil nie ohne den Mehrweg nennen, den er kostet
  if (more >= 2 && dC < -0.004) return `${n2(-dC)} € günstiger bei ${km(more)} km mehr Umweg${dMin <= -5 ? ` und ${-dMin} min längerer Ladezeit` : ''}`;
  if (dMin <= -5 && dC < -0.004) return `${n2(-dC)} € günstiger bei ${-dMin} min längerer Ladezeit`;
  if (dC < -0.004) return `${n2(-dC)} € günstiger`;
  return '';
}
const dcls = (c, d) => (qcls(c.offer) === 'ok' || qcls(c.offer) === 'own') ? (d > 0.005 ? 'up' : 'down') : 'cau';
function nearestOption() {
  const key = c => res.mode === 'route' ? (c.detourKm ?? 1e9) : (c.roadKm ?? c.dist ?? 1e9);
  const pool = comparable(res).filter(c => c.useOk !== false && !c.unsure);
  return pool.sort((a, b) => key(a) - key(b) || a.cost.total - b.cost.total)[0] || null;
}
const staleTxt = c => { const q = qcls(c.offer), f = c.offer?.fetched || c.offer?.updated, d = f && new Date(f).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' }); return q !== 'ok' && q !== 'own' && f && !stateTxt(c.offer).includes(d) ? ` · Stand ${d}` : ''; }; // nicht doppelt nennen
function nearestCard(c, ref, refConfirmed, heroC) {
  const k = c.cost, d = ref && k ? dRound(k.total, ref.total) : null, adv = advLine(c, k, heroC, heroRefK());
  return `<button type="button" class="ccx-alt seam" data-q="${qcls(c.offer)}" data-id="${esc(c.st.id)}"><span class="role">Nächstgelegene nutzbare Option</span>
    <span class="t">${k ? n2(k.total) + ' €' : '–'}</span>${d != null ? `<span class="d ${dcls(c, d)}">${d > 0.005 ? '+' : d < -0.005 ? '−' : '±'}${n2(Math.abs(d))} € ${d > 0.005 ? 'mehr' : d < -0.005 ? 'weniger' : ''} als ${refConfirmed ? 'die günstigste bestätigte Option' : 'die günstigste Option'}</span>` : ''}
    ${adv ? `<span class="adv">${esc(adv)}</span>` : ''}
    <span class="n">${esc(readableName(c.st))}</span><span class="m">${priceTxt(c.offer)} €/kWh · ${res.mode === 'route' ? `Mehrweg ${km(c.detourKm)} km` : distTxt(c).replace(' Straße', '')} · ${k ? hm(k.minutes).replace(/ /g, '\u00a0') : '–'}${staleTxt(c)}${custTxt(c)}</span><span>${qChip(c.offer)}</span></button>`;
}
const heroRefK = () => { const r = recsOf().find(x => !/^plan/.test(x.key)); return r ? (r.cost || r.c.cost) : null; };
function altCard(r, base, alsoNearest = false) {
  const c = r.c, k = r.cost || c.cost, d = base && k ? dRound(k.total, base.total) : null, hero = recsOf().find(x => !/^plan/.test(x.key)), adv = hero && hero.c !== c ? advLine(c, k, hero.c, heroRefK()) : '';
  return `<button type="button" class="ccx-alt seam" data-q="${qcls(c.offer)}" data-id="${esc(c.st.id)}"><span class="role${warnRole(r) ? ' warn' : ''}">${rnum(c.st.id)}${esc(r.label)}${alsoNearest ? ' · zugleich nächstgelegen' : ''}</span>
    <span class="t">${k ? n2(k.total) + ' €' : '–'}</span>${d != null && !adv ? `<span class="d ${dcls(c, d)}">${d > 0.005 ? '+' : d < -0.005 ? '−' : '±'}${n2(Math.abs(d))} € zur Empfehlung${qcls(c.offer) === 'ok' || qcls(c.offer) === 'own' ? '' : ' · ' + esc(PCLASS[qcls(c.offer)])}</span>` : ''}
    ${adv ? `<span class="adv">${esc(adv)}</span>` : ''}
    <span class="n">${esc(readableName(c.st))}</span><span class="m">${priceTxt(c.offer)} €/kWh · ${distTxt(c).replace(' Straße', '')} · ${k ? hm(k.minutes).replace(/ /g, '\u00a0') : '–'}${staleTxt(c)}${custTxt(c)}</span><span>${qChip(c.offer)}${occShort(c)}</span></button>`;
}
// 2.27-Inhalt auf Abruf: identischer Text/HTML der Referenz (Zusammenfassung, Bilanz, Abdeckung), nur neu eingekleidet
function legacyBlock(title, sel, open, cls = '', note = '') {
  const src = $(sel); if (!src || !src.innerHTML.trim()) return '';
  const html = src.innerHTML.replace(/\sid="[^"]*"/g, '');
  return `<details class="ccx-more"${open ? ' open' : ''}><summary><span>${esc(title)}${note ? `<small>${esc(note)}</small>` : ''}</span></summary><div class="ccx-legacy ${cls}">${html}</div></details>`;
}

// 3.9.0: Kundenparkplätze (nur mit eigener Freigabe sichtbar) sind auch in Liste, Alternativen und Reisestopps gekennzeichnet, nicht erst im Detail
const custTxt = c => c.access?.cls === 'restricted' ? ' · <em class="ccx-cust">nur für Kunden</em>' : '';
const QRANK = { ok: 0, own: 1, hint: 2, cap: 3, old: 4, unk: 5 }, QGROUP = { ok: 'ok', last: 'unsure', old: 'none', conflict: 'none', unk: 'none' }, qGroup = c => QGROUP[priceState(shownOf(c)).k];
const rowHtml = (c, n, noOcc) => { const k = c.cost, q = qcls(c.offer); return `<div class="ccx-row seam" data-q="${q}" data-id="${esc(c.st.id)}" role="button" tabindex="0">
      <span class="c"><span class="n">${res.wishInfo?.(c).fav.length ? '<i class="ccx-favst" title="Favorit">★</i>' : ''}${n ? `<i class="rtag" title="Empfehlung: ${esc(recOf(c.st.id).label)}">${esc(roleShort(c.st.id))}</i>` : ''}${esc(readableName(c.st))}</span><span class="m">${distTxt(c)} · ${esc(curTxt(c))}${custTxt(c)}${shutText(c) || !noOcc ? ' · ' : ''}<span class="ccx-nb">${esc(shutText(c) || (noOcc ? '' : occText(c).text))}</span></span><span class="m ccx-jpr" data-ps="${priceState(shownOf(c)).k}"><i aria-hidden="true"></i>${esc(stateTxt(shownOf(c)))}</span></span>
      <span class="r">${k ? n2(k.total) + ' €' : c.savedCost ? `≈ ${n2(c.savedCost.total)} €` : '–'}<small>${shownOf(c) ? `${priceTxt(shownOf(c))} €/kWh` : 'Preis unbekannt'}</small></span></div>`; };
// 3.9.1: Stationen ohne nutzbaren Preis stehen außerhalb der Empfehlung; gibt es kaum Alternativen, nennt die Empfehlung die nächsten davon, statt sie nur in der Liste zu führen
function unpricedHtml(shown) {
  if (res.mode === 'route' || shown.size > 3) return '';
  const L = (res.cands || []).filter(c => !c.cost && !shown.has(c.st.id) && c.avail?.kind !== 'down' && !c.tooFar).sort((a, b) => (distOf(a) ?? 1e9) - (distOf(b) ?? 1e9)); if (!L.length) return '';
  return `<div class="ccx-h"><span>In der Nähe, Preis unbekannt</span><span>${L.length}</span></div>${L.slice(0, 3).map(c => rowHtml(c, 0, true)).join('')}`;
}
function renderList() {
  if (!res) { ui.p.list.innerHTML = '<p class="ccx-sub">Noch keine Suche.</p>'; return; }
  const recN = new Map(recsOf().map((r, i) => [r.c.st.id, i + 1])), all = res.cands || [];
  const cnt = { ok: 0, unsure: 0, none: 0 }; for (const c of all) cnt[qGroup(c)]++;
  const d = c => distOf(c) ?? 1e9, t = c => c.cost?.total ?? c.savedCost?.total ?? 1e9; // 3.5: Supercharger mit letztem bekannten Preis stehen an ihrer Preisstelle (gekennzeichnet), nicht hinter allen anderen
  const cmp = sort === 'dist' ? (a, b) => d(a) - d(b) : sort === 'q' ? (a, b) => QRANK[qcls(shownOf(a))] - QRANK[qcls(shownOf(b))] || t(a) - t(b) || d(a) - d(b) : (a, b) => t(a) - t(b) || d(a) - d(b);
  const noOcc = !all.some(c => c.avail && (c.avail.kind !== 'unk' || c.avail.outHint)); // im ganzen Gebiet keine Echtzeitdaten: einmal oben statt in jeder Zeile
  const L = all.filter(c => listQ === 'all' || qGroup(c) === listQ).sort(cmp);
  const sortLbl = { cost: 'Gesamtkosten, günstigste zuerst', dist: (res.mode === 'route' ? 'Streckenkilometer' : 'Entfernung') + ', nächste zuerst', q: 'Preisqualität, bestätigte zuerst, dann Gesamtkosten' }[sort];
  ui.p.list.innerHTML = `<div class="ccx-h${L.length === all.length ? ' sr' : ''}" style="margin-top:6px"><span>${L.length} von ${all.length} Stationen</span></div>${noticeHtml(true)}
    <div class="ccx-seg ccx-sort" role="group" aria-label="Sortierung"><button type="button" data-sort="cost" aria-pressed="${sort === 'cost'}">Kosten</button><button type="button" data-sort="dist" aria-pressed="${sort === 'dist'}">${res.mode === 'route' ? 'Strecke' : 'Entfernung'}</button><button type="button" data-sort="q" aria-pressed="${sort === 'q'}">Bestätigt zuerst</button></div>
    <div class="ccx-qf" role="group" aria-label="Preisqualität filtern"><button type="button" data-lq="all" aria-pressed="${listQ === 'all'}">Alle ${all.length}</button><button type="button" data-lq="ok" aria-pressed="${listQ === 'ok'}">bestätigt ${cnt.ok}</button><button type="button" data-lq="unsure" title="letzter bekannter Preis mit Datum, nicht offiziell bestätigte Preise und Obergrenzen" aria-pressed="${listQ === 'unsure'}">zuletzt bekannt ${cnt.unsure}</button><button type="button" data-lq="none" title="veraltete oder unbekannte Preise" aria-pressed="${listQ === 'none'}">unbekannt ${cnt.none}</button></div>
    ${noOcc && all.length ? `<p class="ccx-sub ccx-noocc">${noOccTxt()}</p>` : ''}<p class="ccx-sub ccx-sortnote sr">Sortiert nach ${esc(sortLbl)}. Alle Preisarten bleiben abrufbar.</p>
    ${L.slice(0, 300).map(c => rowHtml(c, recN.get(c.st.id), noOcc)).join('')}
    ${L.length > 300 ? `<p class="ccx-sub">Weitere ${L.length - 300} Stationen: Filter oder Sortierung verwenden.</p>` : ''}`;
}

function openDetail(id, { pan = true, keep = false } = {}) {
  const c = findC(id); if (!c) return;
  if (!keep) ui.backTo = pane === 'detail' ? ui.backTo : pane;
  if (!keep) document.dispatchEvent(new CustomEvent('cc:detail', { detail: id }));
  sel = id; const r = recOf(id), k = r?.cost || c.cost, E = r?.E ? Math.round(r.E) : S.car.energyKWh, f = stationFacts(c, res, S);
  const p = k ? (c.offer.energyHi ?? c.offer.energy) : 0;
  const seg = k ? [['c-e', 'Strom für nutzbare Energie', E * p], ['c-d', `Mehrweg (${n2(k.detourKWh, 1)} kWh)`, k.detourKWh * p], ['c-l', `Ladeverluste (${n2(k.lossKWh, 1)} kWh)`, k.lossKWh * p], ['c-p', `Vorkonditionierung (${n2(k.preKWh, 1)} kWh)`, k.preKWh * p], ['c-t', 'Zeitgebühr', k.timeFee], ['c-s', 'Startgebühr', k.session]].filter(x => x[2] > 0.0049) : [];
  const legacy = document.getElementById('rec-' + id) || document.getElementById('st-' + id);
  ui.p.detail.innerHTML = `<div class="ccx-detailhead seam" data-q="${qcls(shownOf(c))}"><button type="button" class="ccx-back" data-back>‹ ${ui.backTo === 'list' ? 'Stationen' : 'Empfehlung'}</button>
    <div class="ccx-eyebrow">${r ? `<span class="role${warnRole(r) ? ' warn' : ''}">${rnum(c.st.id)}${esc(r.label)}</span>` : ''}</div>
    ${figure(c, k, E)}
    <div class="ccx-name">${esc(readableName(c.st))}</div><div class="ccx-sub">${esc(c.st.addr || '')}</div>
    ${metrics(c, k)}<div class="ccx-tags">${tagsFor(c, true)}</div></div>
    ${infraHtml(c.st, S.comfortM, res.arriveAt?.(c) || c.eta || res.when)}
    <div class="ccx-actions">${navLinks(c)}<button type="button" class="ccx-btn" data-price="${esc(c.st.id)}">${shownOf(c) ? 'Preis prüfen' : 'Preis eintragen'}</button></div>
    <dl class="ccx-orig">${originals(c.st).filter(([, v]) => v !== c.st.addr).map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}<div><dt>Zugang – Grundlage</dt><dd>${esc(accessBasis(c))}</dd></div><div><dt>Preis – Herkunft und Gültigkeit</dt><dd>${esc(provText(c))}</dd></div></dl>
    ${k ? `<div class="ccx-h"><span>Woraus sich ${n2(k.total)} € zusammensetzen</span></div>
      <div class="ccx-anat" role="img" aria-label="Kostenanteile">${seg.map(([cl, , v]) => `<i class="${cl}" style="width:${(v / k.total * 100).toFixed(2)}%"></i>`).join('')}</div>
      <div class="ccx-leg">${seg.map(([cl, l, v]) => `<div><i class="${cl}"></i><span>${esc(l)}</span><b>${n2(v)} €</b></div>`).join('')}
        <div><i></i><span>Bezahlte Energie gesamt</span><b>${n2(k.bought, 1)} kWh</b></div></div>` : ''}
    <div data-placebox>${placeHtml(c, res, S, CC.wish.noteOf(c.st))}</div>
    ${r?.why ? `<details class="ccx-more" open><summary>Warum diese Station?</summary><p class="ccx-why">${esc(r.why)}</p></details>` : ''}
    <details class="ccx-more"><summary>Alle Angaben</summary><div class="ccx-legacy">${factsHtml(f).replace(/\sid="[^"]*"/g, '')}${legacy ? legacy.outerHTML.replace(/\sid="[^"]*"/g, '') : ''}</div></details>`;
  if (infraOf(c.st, S.comfortM)[0].state === 'load') { const again = () => { const el = sel === id && ui.p.detail.querySelector('[data-infra]'); if (el) el.outerHTML = infraHtml(c.st, S.comfortM, res.arriveAt?.(c) || c.eta || res.when, { failed: true }); const pb = sel === id && ui.p.detail.querySelector('[data-placebox]'); if (pb) pb.innerHTML = placeHtml(c, res, S, CC.wish.noteOf(c.st)); }; ensureFor([c.st], S.comfortM).then(again, again); }
  for (const [kk, el] of Object.entries(ui.p)) el.classList.toggle('on', kk === 'detail');
  pane = 'detail'; setNav(ui.backTo === 'list' ? 'list' : 'decide');
  if (!keep) { setDetent(wide() ? detent : 'full'); ui.body.scrollTop = 0; }
  if (pan) focusMap(c);
  markSelected(c); drawThread(c); syncDock();
}

// 3.7.7: installierte Fassung oben unter „Mehr“: Nummer, Abgleich mit der Auslieferung, Speicherort; Abweichungen vom Testzugang nur, wenn beide denselben Speicher haben
// 3.7.8: Rückfrage nach dem ersten Abgleich – steht nur, solange sie offen ist; eine Antwort genügt
const askHtml = () => { const n = REL ? CC.store?.ask() || [] : []; return n.length ? `<div class="ccx-over" data-ask><p><b>Nur im Testzugang vorhanden: ${n.map(esc).join(', ')}.</b> Hier gelöscht oder noch nicht übernommen?</p><button type="button" class="ccx-btn" data-ask-yes>Übernehmen</button><button type="button" class="ccx-btn" data-ask-no>Nicht übernehmen</button></div>` : ''; };
async function renderVersion() {
  const i = $('#ccxVerInfo'), box = $('#ccxTestDiff'); if (!i || !CC.store) return;
  const [s, m] = await Promise.all([CC.store.state().catch(() => null), CC.store.info().catch(() => null)]), d = REL ? CC.store.diff() : null, gone = REL ? CC.store.gone() : [], ask = askHtml();
  i.textContent = [s?.s === 'ok' ? 'aktuell' : s?.s === 'old' ? 'neue Version wird bei der nächsten Suche geladen' : 'Aktualität gerade nicht prüfbar', REL ? 'Produktion' : 'Testzugang', m?.standalone ? 'Home-Bildschirm-App mit eigenem Speicher' : 'Browser', ...(REL && d && !d.length && !gone.length && !ask ? ['Einstellungen wie im Testzugang'] : [])].join(' · ');
  box.innerHTML = ask + (gone.length ? `<p class="ccx-sub">Hier entfernt und nicht wiederhergestellt: ${gone.map(esc).join(', ')}</p>` : '') + (d?.length ? `<p class="ccx-sub">Anders als im Testzugang: ${d.map(esc).join(', ')}</p><button type="button" class="ccx-btn" data-take-test>Werte aus dem Testzugang übernehmen</button>` : '');
}
function renderMore() {
  renderVersion();
  const s = $('#ccxSources'); if (!s) return;
  s.innerHTML = res?.sources?.length ? `<div class="facts">${res.sources.map(x => `<div><span>${x.off ? 'AUS' : x.ok ? 'OK' : 'FEHLER'}</span><b style="font-weight:var(--fw-medium)">${esc(x.name)}<br><small class="ccx-sub">${esc(x.info || '')}</small></b></div>`).join('')}</div>${CC.perfText ? `<p class="ccx-sub">${esc(CC.perfText)}</p>` : ''}` : '<p class="ccx-sub">Noch keine Suche.</p>';
  renderData();
  const t = currentTheme(); document.querySelectorAll('#ccxTheme [data-theme]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.theme === t)));
}

// ---------- Karte: Inhalte frei von Kopf und Entscheidungsfläche halten ----------
function pads() {
  if (wide()) return { tl: [28, 28], br: [28, 28] };
  // Endlage der Fläche rechnen (nicht die gerade laufende Bewegung), Karte behält immer mindestens 160 px
  const top = ui.top.getBoundingClientRect().bottom + 12, m = new DOMMatrixReadOnly(getComputedStyle(ui.sheet).transform === 'none' ? '' : getComputedStyle(ui.sheet).transform), sheetTop = ui.sheet.getBoundingClientRect().top - m.m42 + offsets()[detent];
  return { tl: [24, top], br: [24, Math.max(24, Math.min(innerHeight - sheetTop + 24, innerHeight - top - (res?.mode === 'route' ? 70 : 160)))] };
}
function fit() {
  const pts = [];
  if (res.coords) for (const [lo, la] of res.coords) pts.push([la, lo]);
  else { if (res.where) pts.push([res.where.lat, res.where.lon]); for (const r of recsOf()) pts.push([r.c.st.lat, r.c.st.lon]); }
  if (!pts.length) return;
  const go = () => { const p = pads(), z = map.options.zoomSnap; ui.moved = ui.shifted = false; ui.fitPad = [p.tl[1], p.br[1]]; if (res?.mode === 'route' && !wide()) map.options.zoomSnap = .25; map.fitBounds(pts, { paddingTopLeft: p.tl, paddingBottomRight: p.br, maxZoom: 14, animate: !RM.matches }); map.options.zoomSnap = z; }; clearTimeout(ui.fitT); ui.fitT = setTimeout(() => map._animatingZoom ? map.once('zoomend', go) : go(), 80); // Leaflet verwirft Ausschnitte während einer laufenden Zoombewegung // Viertelstufen: die Strecke füllt auch einen flachen Kartenausschnitt
}
// Kopf und Fläche ändern nach der Suche noch ihre Höhe (Tastatur zu, Karte geöffnet): Ausschnitt nachziehen, solange niemand die Karte selbst bewegt hat
function refit() {
  if (!res || res.mode === 'route' || res.viewport || wide() || ui.moved || !ui.fitPad || pane === 'detail') return;
  const p = pads(); if (ui.shifted || Math.abs(p.tl[1] - ui.fitPad[0]) + Math.abs(p.br[1] - ui.fitPad[1]) > 40) fit();
}
function focusMap(c) {
  setTimeout(() => { const p = pads(), H = map.getSize().y, yVis = (p.tl[1] + (H - p.br[1])) / 2;
    map.setView([c.st.lat, c.st.lon], Math.max(map.getZoom(), 14), { animate: false }); map.panBy([0, H / 2 - yVis], { animate: !RM.matches }); }, 60);
}

// ---------- Meine Daten im Prototyp: Speicherstatus, einmalige bestätigte Übernahme aus der Produktion, Rückfall-Sicherung ----------
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const sumLines = s => [s.vehicle ? `Fahrzeug: ${esc(s.vehicle)}` : '', plural(s.cards, 'Zahlungsprofil/Ladekarte aktiv', 'Zahlungsprofile/Ladekarten aktiv'), plural(s.contracts, 'Energievertrag', 'Energieverträge'), plural(s.own + s.hist, 'eigener Preis/Vergleichswert', 'eigene Preise/Vergleichswerte'), plural(s.filters, 'Filter gesetzt', 'Filter gesetzt'), plural(s.journal, 'Ladeprotokoll-Eintrag', 'Ladeprotokoll-Einträge')].filter(Boolean);
function renderData() {
  const b = $('#ccxDataBody'); if (!b) return;
  if (!DEPLOYED) { b.innerHTML = '<p class="ccx-sub">Entwicklungsansicht: Speicher der Produktivversion wird gemeinsam genutzt, keine Übernahmefunktion.</p>'; return; }
  const mine = P30.summarize(P30.readSet(localStorage, P30.PROTO)), last = P30.lastImport(localStorage), sn = P30.snapshots(localStorage);
  const mm = P30.meta(localStorage); let persisted = null; navigator.storage?.persisted?.().then(v => { persisted = v; const e = $('.ccx-diag'); if (e) e.innerHTML = e.innerHTML.replace('dauerhafter Speicher: unbekannt', `dauerhafter Speicher: ${v ? 'ja' : 'nein (iOS kann Safari-Tab-Daten nach 7 Tagen ohne Nutzung löschen; Home-Bildschirm-App ist ausgenommen)'}`); }).catch(() => { });
  b.innerHTML = `<p class="ccx-sub">Die Testversion hat einen <b>eigenen Speicher</b> (getrennt von der Produktivversion). Aktualisierungen ändern ihn nicht; unbekannte Felder bleiben erhalten, vor jeder Änderung liegt eine Rückfall-Sicherung.</p>
    <div class="ccx-facts">${!mine.untouched ? sumLines(mine).map(x => `<span>${x}</span>`).join('') : '<span>Noch keine eigenen Einstellungen in der Testversion (Standardprofil).</span>'}</div>
    <p class="ccx-sub">${last ? `Übernahme aus der Produktion am ${new Date(last.at).toLocaleDateString('de-DE')}.` : 'Noch nichts aus der Produktion übernommen.'}</p>
    <button type="button" class="ccx-link" data-act="import">Einstellungen aus der Produktivversion übernehmen<span>einmalig · mit Bestätigung</span></button>
    <button type="button" class="ccx-link" data-act="copyBackup">Meine Einstellungen sichern<span>Text kopieren</span></button><textarea id="ccxBk" rows="3" hidden readonly aria-label="Sicherungstext"></textarea>
    <p class="ccx-sub ccx-diag">Speicherbereich: ${ctxName()} · erster Start hier ${mm ? new Date(mm.born).toLocaleDateString('de-DE') : '–'} · ${mm ? mm.opens : 0} Öffnungen · dauerhafter Speicher: ${persisted == null ? 'unbekannt' : persisted ? 'ja' : 'nein (iOS kann Safari-Tab-Daten nach 7 Tagen ohne Nutzung löschen; Home-Bildschirm-App ist ausgenommen)'}</p>
    ${sn.length ? `<details class="ccx-snaps"><summary>Rückfall-Sicherungen (${sn.length})</summary>${sn.map(x => `<div class="ccx-snap"><span>${new Date(x.at).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })} · ${esc(x.label)}<small>${x.sum.hasSettings ? sumLines(x.sum).slice(0, 3).join(' · ') : 'ohne Einstellungen'}</small></span><button type="button" data-restore="${x.i}">Wiederherstellen</button></div>`).join('')}</details>` : ''}`;
}
function firstRunCard() {
  if (!DEPLOYED) return '';
  try { const mine = P30.summarize(P30.readSet(localStorage, P30.PROTO)); if (!mine.untouched || P30.lastImport(localStorage) || localStorage.getItem('cc3t.firstDismissed') || !navigator.standalone) return ''; } catch { return ''; }
  return `<div class="ccx-first"><b>Einstellungen aus Safari übernehmen?</b><p>Die Home-Bildschirm-App hat einen eigenen Speicher und findet dort keine Fahrzeugwerte.</p>
    <div class="ccx-actions"><button type="button" class="ccx-btn primary" data-act="import">Einstellungen übernehmen</button><button type="button" class="ccx-btn" data-act="first-dismiss">Später</button></div></div>`;
}
const ctxName = () => (navigator.standalone || matchMedia('(display-mode: standalone)').matches) ? 'Home-Bildschirm-App' : 'Safari-Tab (oder anderer Browser)';
function importDialog() {
  let d = $('#ccxImp'); if (d) d.remove(); d = document.createElement('dialog'); d.id = 'ccxImp'; d.className = 'ccx-dlg'; document.body.append(d);
  const mine = P30.summarize(P30.readSet(localStorage, P30.PROTO)), users = P30.protectedUsers(localStorage);
  let src = null; // { data, source: 'cc2' | 'backup', label }
  const found = P30.readSet(localStorage, P30.PROD); if (!P30.isEmpty(P30.summarize(found))) src = { data: found, source: 'cc2', label: 'Gefunden in der Produktivversion (wird nur gelesen, nie verändert)' };
  const preview = () => { const sum = P30.summarize(src.data); return `<p>${src.label}:</p><ul class="ccx-implist">${sumLines(sum).map(x => `<li>${x}</li>`).join('')}</ul>
    <label class="ccx-chk"><input type="checkbox" id="ccxImpKey" ${sum.key ? 'checked' : 'disabled'}><span>Open-Charge-Map-Zugangsschlüssel mitnehmen${sum.key ? '' : ' (in dieser Quelle nicht enthalten – bleibt, wie hier eingestellt)'}</span></label>
    ${!sum.key && !mine.key ? `<label class="ccx-key">Open-Charge-Map-Schlüssel (optional – Sicherungen enthalten ihn nie; ohne Schlüssel weichen die Treffer von der Produktivversion ab)<input id="ccxImpKeyIn" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Schlüssel eintragen"></label>` : ''}
    ${!mine.untouched ? `<label class="ccx-chk"><input type="checkbox" id="ccxImpRep"><span>Vorhandene Einstellungen der Testversion durch diese <b>ersetzen</b> (sonst nur Fehlendes ergänzen)</span></label>` : ''}
    <p class="ccx-sub">Vorher wird eine Rückfall-Sicherung dieses Stands angelegt. Eigene Preise und Ladeprotokoll werden zusammengeführt, nichts wird gelöscht.</p>
    <div class="ccx-actions"><button value="x" class="ghost">Abbrechen</button><button type="button" id="ccxImpGo" class="primary">Jetzt übernehmen</button></div>`; };
  const manual = () => `<div class="ccx-howto"><p><b>${src ? 'Oder aus einer Sicherung' : 'Die Produktivversion ist in diesem Speicherbereich nicht sichtbar.'}</b>${src ? '' : ` Du öffnest die Testversion gerade in: <b>${ctxName()}</b>. iOS trennt die Speicher von Safari-Tab und Home-Bildschirm-App – die Produktivversion liegt vermutlich im anderen. Daher einmal über die Sicherung:`}</p>
    <ol><li>Produktivversion dort öffnen, wo deine Einstellungen sind → <b>Einstellungen → Sicherung → „Daten exportieren“</b> (der Text wird kopiert).</li><li>Hierher zurückkehren und <b>einfügen</b>.</li></ol>
    <div class="ccx-actions"><button type="button" id="ccxImpPaste" class="primary">Aus Zwischenablage einfügen</button><label class="ccx-file">Datei wählen<input type="file" id="ccxImpFile" accept=".json,.txt,application/json,text/plain"></label></div>
    <textarea id="ccxImpText" rows="3" placeholder="…oder Sicherungstext hier einfügen" aria-label="Sicherungstext"></textarea><p class="ccx-err" id="ccxImpErr" role="alert" hidden></p>
    ${users ? '<p class="ccx-sub">Hinweis: geschützte Benutzerbereiche der Produktivversion werden nicht gelesen.</p>' : ''}</div>`;
  const draw = () => { d.innerHTML = `<form method="dialog"><h3>Einstellungen aus der Produktivversion übernehmen</h3>${src ? preview() : ''}${src && src.source === 'cc2' ? '<details class="ccx-alt-src"><summary>Stattdessen eine Sicherung einfügen</summary>' + manual() + '</details>' : manual()}${src ? '' : '<div class="ccx-actions"><button value="x" class="ghost">Schließen</button></div>'}</form>`; wire(); };
  const take = text => { const e = $('#ccxImpErr', d); try { src = { data: P30.parseBackup(text), source: 'backup', label: 'Aus der Sicherung gelesen' }; if (P30.isEmpty(P30.summarize(src.data))) { src = null; throw new Error('Die Sicherung enthält keine Einstellungen.'); } draw(); } catch (x) { e.textContent = x.message; e.hidden = false; } };
  const wire = () => {
    $('#ccxImpGo', d)?.addEventListener('click', () => { const plan = P30.planImport(src.data, P30.readSet(localStorage, P30.PROTO), { mode: $('#ccxImpRep', d)?.checked || mine.untouched ? 'replace' : 'fill', withKey: !!$('#ccxImpKey', d)?.checked, source: src.source }); const kin = ($('#ccxImpKeyIn', d)?.value || '').trim(); if (kin && plan.settings) plan.settings.ocmKey = kin; P30.applyImport(localStorage, plan); d.close(); location.reload(); });
    $('#ccxImpPaste', d)?.addEventListener('click', async () => { try { take(await navigator.clipboard.readText()); } catch { const e = $('#ccxImpErr', d); e.textContent = 'Zwischenablage nicht lesbar – bitte den Text in das Feld einfügen (lang drücken → Einfügen).'; e.hidden = false; $('#ccxImpText', d).focus(); } });
    $('#ccxImpText', d)?.addEventListener('input', e => { if (e.target.value.trim().length > 20) take(e.target.value); });
    $('#ccxImpFile', d)?.addEventListener('change', async e => { const f = e.target.files[0]; if (f) take(await f.text()); });
  };
  draw(); d.showModal(); d.addEventListener('close', () => setTimeout(() => d.remove(), 300));
}

// ---------- Farbschema (automatisch | hell | dunkel; Tesla standardmäßig dunkel) ----------
function currentTheme() { try { return localStorage.getItem('ccx.theme') || (document.documentElement.dataset.ui === 'tesla' ? 'dark' : 'auto'); } catch { return 'auto'; } }
function applyTheme() { const t = currentTheme(), h = document.documentElement; if (t === 'auto') delete h.dataset.theme; else h.dataset.theme = t; if (ui.p) renderMore(); }

// ---------- Intelligente Karte: zoomabhängige Dichte, ehrliche Cluster, Überlappungsvermeidung (nur Darstellung; Marker/Preise kommen unverändert aus dem 2.27-Kern) ----------
const tierOfHtml = h => /\bpmrec\b/.test(h) ? 'rec' : /\bcheap\b/.test(h) ? 'cheap' : /\bmid\b/.test(h) ? 'mid' : /\bdear\b/.test(h) ? 'dear' : 'unk';
const SEG = { cheap: 'var(--tier-cheap)', mid: 'var(--tier-mid)', dear: 'var(--tier-dear)', unk: 'var(--olymp-slate-2)' };
function clusterIcon(cl) {
  const ms = cl.getAllChildMarkers(), n = ms.length, c = { cheap: 0, mid: 0, dear: 0, unk: 0 }; let rec = 0, sc = 0;
  for (const m of ms) { const t = tierOfHtml(m.options.icon?.options?.html || ''); if (t === 'rec') rec++; else c[t]++; if (m.options.sc) sc++; if (t === 'rec' && !m.options.price) c.unk++; else if (t === 'rec') c.cheap += 0; }
  const tot = Math.max(1, c.cheap + c.mid + c.dear + c.unk), strip = ['cheap', 'mid', 'dear', 'unk'].filter(k => c[k]).map(k => `<i style="flex:${c[k]};background:${SEG[k]}"></i>`).join('');
  const title = `${n} Stationen (${c.cheap} günstig, ${c.mid} mittel, ${c.dear} teuer, ${c.unk} ohne Preisstufe${rec ? `, ${rec} Empfehlung${rec > 1 ? 'en' : ''}` : ''}) – hineinzoomen für Preise`;
  return L.divIcon({ className: 'pmi', html: `<div class="ccx-cl${rec ? ' hasrec' : ''}" title="${esc(title)}" aria-label="${esc(title)}"><b>${n}</b>${sc ? '<i class="tt">T</i>' : ''}<span class="strip">${strip}</span></div>`, iconSize: null });
}
let clusterLayer = null;
function tuneMap() {
  map.eachLayer(l => { if (L.MarkerClusterGroup && l instanceof L.MarkerClusterGroup) clusterLayer = l; });
  if (clusterLayer) { clusterLayer.options.maxClusterRadius = z => (z < 11 ? 110 : z < 13 ? 84 : 52); clusterLayer.options.iconCreateFunction = clusterIcon;
    // 3.9.3: Bei wenigen Stationen keine Sammelmarken: verschiedene Betreiber am selben Platz standen in der Startansicht sonst nur als Zahl auf der Karte
    CC.soloZoom = n => n <= 40 ? 12 : n <= 150 ? 14 : 15;
    // Antippen einer Sammelmarke zeigt immer ihre Stationen am wahren Ort im freien Teil der Karte – kein Auffächern zu namenlosen Kleinstmarken
    clusterLayer.options.spiderfyOnMaxZoom = clusterLayer.options.zoomToBoundsOnClick = false;
    clusterLayer.on('clusterclick clusterkeypress', e => { if (e.type === 'clusterkeypress' && e.originalEvent?.keyCode !== 13) return;
      const p = pads(), rand = L.point(40, 0), tl = L.point(p.tl).add(rand), br = L.point(p.br).add(rand), b = e.layer.getBounds(), z = Math.min(17, Math.max(map.getZoom() + 1, map.getBoundsZoom(b, false, tl.add(br)))); ui.moved = true;
      map.setView(map.unproject(map.project(b.getCenter(), z).add(br.subtract(tl).divideBy(2)), z), z, { animate: !RM.matches }); });
  }
  const zl = () => { const z = map.getZoom(); map.getContainer().dataset.zl = z < 12 ? 'far' : z < 14 ? 'mid' : 'near'; };
  zl(); map.on('zoomend', zl);
  let t = 0; const queue = () => { clearTimeout(t); t = setTimeout(() => requestAnimationFrame(declutter), 90); };
  map.on('moveend zoomend layeradd layerremove', e => { if (/^layer/.test(e.type) && !(e.layer instanceof L.Marker)) return; queue(); });
  clusterLayer?.on('animationend', queue); // 3.9.3: Beim Hineinzoomen verdrängten noch ausblendende Sammelmarken die Stationen; ohne neue Anordnung danach blieben sie als Punkte auf freier Fläche stehen
  ui.declutterQueue = queue;
  for (const ev of ['pointerdown', 'touchstart', 'wheel']) map.getContainer().addEventListener(ev, () => { ui.moved = true; }, { passive: true, capture: true });
}
// Prioritäten: ausgewählt > Empfehlung > bestätigt günstig/mittel/teuer > übrige; kollidierende Beschriftungen werden zum Punkt verdichtet (bleiben antippbar, Liste enthält alle)
// Empfehlungsnummer als eigenes Abzeichen (statt „1 · 0,29“); Platzhalter „?“ (Betriebsstatus unbekannt) wird per CSS ausgeblendet – die Angabe steht im Detail
function decorateMarkers() {
  for (const el of document.querySelectorAll('.leaflet-marker-pane .pm.pmrec:not([data-dec])')) {
    el.dataset.dec = '1'; const tn = [...el.childNodes].find(n => n.nodeType === 3), m = tn && tn.data.match(/^(\d+)\s*·\s*(.*)$/);
    if (m) { const i = document.createElement('i'); i.className = 'rnum'; i.textContent = m[1]; tn.data = m[2]; el.insertBefore(i, tn); }
  }
}
// 3.9.3: Jede Station im Bild behält eine eigene, erkennbare Marke. Praxisfehler: Berührte sie ein anderes Schild nur am Rand, schrumpfte sie zum 12-px-Punkt; lag sie mitten darunter, rückte sie ohne Bezug zur Position weg.
// Jetzt rückt sie an den nächsten freien Platz, eine Linie zeigt auf die echte Position, und ohne Preis steht der Betreiber darauf. Punkt nur noch, wenn in der Nähe kein Platz ist (dichte Innenstadt).
const over = (a, b, g = 0) => a.left < b.right + g && b.left < a.right + g && a.top < b.bottom + g && b.top < a.bottom + g;
const under = (r, k) => { const x = (r.left + r.right) / 2, y = (r.top + r.bottom) / 2; return x > k.left - 2 && x < k.right + 2 && y > k.top - 2 && y < k.bottom + 2; };
const RING = [26, 36, 48, 62, 78, 96, 116].flatMap(d => Array.from({ length: 12 }, (_, i) => [d * Math.sin(i * Math.PI / 6), d * Math.cos(i * Math.PI / 6)]));
function spot(r, taken, far, w2 = r.width, h2 = r.height) {
  const w = w2 / 2, h = h2 / 2, x = (r.left + r.right) / 2, y = (r.top + r.bottom) / 2, mv = (cx, cy) => ({ dx: cx - x, dy: cy - y, d: Math.hypot(cx - x, cy - y), left: cx - w, right: cx + w, top: cy - h, bottom: cy + h, width: w2, height: h2 });
  const here = mv(x, y), near = taken.filter(t => over(here, t, far + 4)), free = c => !near.some(t => over(c, t, 2)); if (free(here)) return here;
  const l = near.filter(t => over(here, t, 2)).flatMap(k => { const lx = k.left - w - 4, rx = k.right + w + 4, ty = k.top - h - 4, by = k.bottom + h + 4; return [[x, by], [x, ty], [lx, y], [rx, y], [lx, by], [rx, by], [lx, ty], [rx, ty]]; }).concat(RING.map(([dx, dy]) => [x + dx, y + dy]));
  return l.map(c => mv(...c)).filter(c => c.d <= far).sort((a, b) => a.d - b.d).find(free) || null;
}
// Marke versetzen; ab 16 px zeigt eine Linie auf die echte Position (Mitte des Trägers)
function nudge(it, c) {
  it.r = c; if (!c.dx && !c.dy) return; it.e.style.translate = `${Math.round(c.dx)}px ${Math.round(c.dy)}px`; if (it.cluster) return;
  const x = Math.max(0, Math.abs(c.dx) - c.width / 2), y = Math.max(0, Math.abs(c.dy) - c.height / 2); if (Math.hypot(x, y) < 4) return; // Position liegt unter der Marke selbst
  const i = document.createElement('i'); i.className = 'ccx-lead'; i.setAttribute('aria-hidden', 'true'); i.style.width = `${Math.round(c.d)}px`; i.style.transform = `rotate(${Math.atan2(c.dy, c.dx).toFixed(3)}rad)`; it.e.before(i);
}
function declutter() {
  if (!res) return;
  updateNote(); decorateMarkers(); // auch ohne eine einzige Marke aktuell
  const pane = '.leaflet-marker-pane', els = [...document.querySelectorAll(`${pane} .pm`)]; if (!els.length) return;
  for (const e of document.querySelectorAll(`${pane} .ccx-lead`)) e.remove(); for (const e of els) e.classList.remove('ccx-dot', 'ccx-dup', 'ccx-nm'); for (const e of document.querySelectorAll(`${pane} :is(.pm,.ccx-cl)[style*=translate]`)) e.style.translate = '';
  // Strecke: geplante Stopps haben eine eigene Marke – dieselbe Station nicht zusätzlich als Empfehlungsmarke zeigen
  if (res.mode === 'route') { const at = journeyView(res, S.car).stops.map(s => map.latLngToLayerPoint([s.c.st.lat, s.c.st.lon])); for (const e of els) { const p = e.closest('.leaflet-marker-icon')?._leaflet_pos; if (p && at.some(q => Math.abs(q.x - p.x) < 2 && Math.abs(q.y - p.y) < 2)) e.classList.add('ccx-dup'); } }
  // Ort aus der Karte statt vom Bildschirm: Während Marken aus einer Sammelmarke herausgleiten, misst der Browser Zwischenpositionen, und die Anordnung bliebe falsch stehen
  const vw = innerWidth, vh = innerHeight, zl = map.getContainer().dataset.zl, box = map.getContainer().getBoundingClientRect(), o = map.layerPointToContainerPoint([0, 0]);
  const at = (e, w = e.offsetWidth, h = e.offsetHeight) => { const p = e.closest('.leaflet-marker-icon')?._leaflet_pos; if (!p) return e.getBoundingClientRect(); const x = box.left + o.x + p.x, y = box.top + o.y + p.y; return { left: x - w / 2, right: x + w / 2, top: y - h / 2, bottom: y + h / 2, width: w, height: h }; };
  const inView = (q, f = at) => [...document.querySelectorAll(q)].map(e => ({ e, r: f(e) })).filter(({ r }) => r.width && r.right > -20 && r.left < vw + 20 && r.bottom > -20 && r.top < vh + 20);
  const items = inView(`${pane} .pm`).map(({ e, r }) => { const k = e.classList, hint = k.contains('hint'); return { e, r, p: k.contains('sel') || k.contains('ccx-sel') ? 0 : k.contains('pmrec') ? 1 : k.contains('cheap') && !hint ? 3 : k.contains('mid') && !hint ? 4 : k.contains('dear') && !hint ? 5 : /\b(cheap|mid|dear)\b/.test(e.className) ? 6 : 7 }; }).concat(inView(`${pane} .ccx-cl`).map(i => ({ ...i, p: 2, cluster: true }))).sort((a, b) => a.p - b.p);
  // feste Hindernisse: eigener Standort und Streckenstopps
  const kept = inView(`${pane} .ccx-origin, ${pane} .ccx-route-stop, .leaflet-gps-pane path`, e => e.getBoundingClientRect()).map(i => i.r).filter(r => r.width < 200 && r.height < 40), n = items.length, room = zl === 'near' ? (n > 40 ? 48 : 92) : zl === 'mid' && n <= 40 ? 64 : 0; let dotted = 0; const tops = [];
  for (const it of items) {
    const top = it.p < 2, c = spot(it.r, kept, top || it.cluster ? 130 : room || (tops.some(t => under(it.r, t)) ? 64 : 0));
    if (c) nudge(it, c); else if (!top && !it.cluster) { it.e.classList.add('ccx-dot'); it.dot = true; dotted++; continue; }
    kept.push(it.r); if (top) tops.push(it.r);
  }
  // auch ein verdichteter Punkt darf nicht unter einem Schild verschwinden
  for (const it of items) if (it.dot) { it.r = at(it.e, 12, 12); if (kept.some(t => under(it.r, t))) { const c = spot(it.r, kept, 90); if (c) nudge(it, c); } kept.push(it.r); }
  // Stationen ohne Preis tragen den Namen des Betreibers, solange die Karte dafür Platz hat
  const nameless = zl === 'far' ? [] : items.filter(i => i.p === 7 && !i.dot && i.e.querySelector('.nm'));
  if (nameless.length && nameless.length <= 16) {
    for (const it of nameless) it.e.classList.add('ccx-nm'); const wide = nameless.map(it => it.e.offsetWidth);
    nameless.forEach((it, i) => {
      const rest = kept.filter(t => t !== it.r), r = it.r, g = (wide[i] - r.width) / 2, dx = r.dx || 0, dy = r.dy || 0, base = { left: r.left - dx, right: r.right - dx, top: r.top - dy, bottom: r.bottom - dy, width: r.width, height: r.height };
      const c = [0, g, -g].map(s => ({ ...r, dx: dx + s, dy, d: Math.hypot(dx + s, dy), left: r.left + s - g, right: r.right + s + g, width: wide[i] })).find(c => !rest.some(t => over(c, t, 2))) || spot(base, rest, room || 48, wide[i]);
      if (!c) { it.e.classList.remove('ccx-nm'); return; }
      it.e.parentNode.querySelector('.ccx-lead')?.remove(); it.e.style.translate = ''; kept[kept.indexOf(r)] = c; nudge(it, c);
    });
  }
  ui.dotted = dotted;
}
// 3.9.3/3.9.5: Fehlt auf der Grundkarte eine Ladestation wegen eines Filters, der Auswahl AC/DC oder fehlender Angaben, steht der Grund auch auf der Karte – auf beiden Geräten (bisher nur am Telefon und nur zu AC/DC)
function updateNote() {
  const n = $('#ccxMapNote'); if (!n) return; let why = [];
  if (res && res.mode !== 'route' && (wide() || $('.ccx-nav [data-nav=map][aria-current]'))) { const l = CC.notices(res), kurz = t => t?.split('. ')[0].replace('durch Filter', '').replace(' :', ':').replace(/\.$/, ''), f = CC.cfWait(res) ? '' : kurz(l.find(x => x.act === 'filter')?.text), ac = S.car.current === 'ac' ? l.find(x => x.act === 'any')?.text || '' : '';
    // zwei Gründe zugleich: der zweite in Kurzform, damit der Hinweis die Kartenmitte freilässt
    why = [f, S.car.current === 'ac' ? f ? ac.replace(/Schnellladestation(en)? ausgeblendet: Auswahl „AC“\./, 'Schnelllader: Auswahl „AC“') : ac : !res.noCur ? '' : f ? `${res.noCur} ohne Angabe zu AC/DC` : `${res.noCur} Station${res.noCur === 1 ? '' : 'en'} ohne Angabe zu AC/DC ausgeblendet – unter „Alle“ sichtbar`].filter(Boolean); }
  n.textContent = [ui.threadNote, ...why].filter(Boolean).join(' · ');
}
function tuneMap2() { decorateMarkers(); if (clusterLayer) { try { clusterLayer.refreshClusters(); } catch { } } ui.declutterQueue?.(); }

// UX 12: ein Reiseinstrument, alle Stopps, alternative Stationen nur als Einzelvergleich.
const pc = v => v == null ? '–' : `≈ ${Math.round(v)} %`;
function socChart(j) {
  const P = socSeries(j, res, S.car); if (P.length < 2) return '';
  const X = k => (k / j.km * 100).toFixed(2), Y = s => (100 - s).toFixed(2), line = P.map((p, i) => `${i ? 'L' : 'M'}${X(p.km)} ${Y(p.soc)}`).join('');
  const rises = j.stops.map(s => `<path class="up" d="M${X(Math.min(j.km, s.c.kmAlong))} ${Y(s.arrivePct)}V${Y(s.departPct)}"/>`).join('');
  ui.soc = { P, km: j.km };
  // Stopp dicht am Start bzw. Ziel: Wert in die Beschriftungszeile, sonst überdeckt er die Stoppnummer
  const nearA = j.stops.some(s => s.c.kmAlong / j.km < .2), nearZ = j.stops.some(s => s.c.kmAlong / j.km > .8);
  return `<figure class="ccx-soc" id="ccxSoc" role="img" aria-label="Prognostizierter Akkustand: Start ${Math.round(j.start)} Prozent, ${j.stops.map((s, i) => `Stopp ${i + 1} ${Math.round(s.arrivePct)} auf ${Math.round(s.departPct)} Prozent, `).join('')}Ziel ${Math.round(j.arrive)} Prozent">
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path class="fill" d="${line}V100H0Z"/>${j.target == null ? '' : `<path class="res" d="M0 ${Y(j.target)}H100"/>`}<path class="ln" d="${line}"/>${rises}</svg>
    ${j.stops.map((s, i) => `<i class="n" style="left:${X(Math.min(j.km, s.c.kmAlong))}%;top:${Y(s.departPct)}%">${i + 1}</i>`).join('')}
    ${nearA ? '' : `<b class="a" style="top:${Y(j.start)}%">${Math.round(j.start)} %</b>`}${nearZ ? '' : `<b class="z" style="top:${Y(j.arrive)}%">${Math.round(j.arrive)} %</b>`}
    <i class="cur" hidden></i><span class="tip" hidden></span></figure>
    <div class="ccx-socx"><span>${nearA ? `Start ${Math.round(j.start)} %` : 'Akku am Start'}</span>${j.target == null ? '' : `<span class="rl">Zielreserve ${j.target} %</span>`}<span>${nearZ ? `Ziel ${Math.round(j.arrive)} %` : 'am Ziel · Prognose'}</span></div>`;
}
function socHover(e) {
  const f = e.target.closest?.('#ccxSoc'); if (!f || !ui.soc) return; const b = f.getBoundingClientRect(), k = Math.max(0, Math.min(1, (e.clientX - b.left) / b.width)) * ui.soc.km;
  const p = ui.soc.P.reduce((a, x) => Math.abs(x.km - k) < Math.abs(a.km - k) ? x : a), c = f.querySelector('.cur'), t = f.querySelector('.tip'), x = p.km / ui.soc.km * 100;
  c.hidden = t.hidden = false; c.style.left = x + '%'; t.style.left = Math.max(12, Math.min(88, x)) + '%'; t.textContent = `km ${Math.round(p.km)} · ${Math.round(p.soc)} %`;
}
const socLeave = () => document.querySelectorAll('#ccxSoc .cur,#ccxSoc .tip').forEach(e => { e.hidden = true; });
// Deutlich bessere Variante auf einer anderen Straßenroute: oben anbieten statt unter den Stopps verstecken; gewechselt wird nur auf Antippen
function betterHtml() {
  const b = res?.partial ? null : betterOption(res, S); if (!b) return ''; const d = [];
  if (Math.abs(b.eur) >= 0.5) d.push(`${n2(Math.abs(b.eur))} € ${b.eur < 0 ? 'günstiger' : 'teurer'}`); if (Math.abs(b.min) >= 1) d.push(`${Math.round(Math.abs(b.min))} min ${b.min < 0 ? 'schneller' : 'länger'}`); if (b.stops) d.push(`${Math.abs(b.stops)} ${Math.abs(b.stops) === 1 ? 'Stopp' : 'Stopps'} ${b.stops < 0 ? 'weniger' : 'mehr'}`);
  return `<div class="ccx-better" role="status"><div><b>Bessere Route: ${esc(b.label)}</b><span>${esc(d.join(' · '))}${b.comparable ? '' : ' · Maut nicht vollständig bekannt'}</span></div><button type="button" class="ccx-btn primary" data-tp-use="${esc(b.use)}">Übernehmen</button></div>`;
}
let JADV = null;
// 3.0: Reiseoptionen, Kosten, Ziel & Rückfahrt – gleiche Ansicht wie im Standard (tripview.js); ausgelassene Stopps stammen aus dem Kern
const tripBox = () => tripHtml(res, S, { head: false, stops: false, skipped: [...(res.skip || [])] });
const sgn2 = v => `${v > 0.004 ? '+' : v < -0.004 ? '−' : '±'}${n2(Math.abs(v))}`;
// TECH 03: Begründung, eine Alternative, Unsicherheiten (Text aus advice.js)
function adviceHtml(i) {
  const a = JADV?.status === 'stops' ? JADV.stops[i] : null; if (!a) return '';
  const alt = a.alternative;
  return `<details class="ccx-more ccx-jadv"><summary>Begründung${alt ? ' und Alternative' : ''}</summary><ul>${a.reasons.map(x => `<li>${esc(x)}</li>`).join('')}</ul>${alt ? `<div class="ccx-jalt"><b>Alternative</b> · ${esc(alt.name)}<br><span>${sgn2(alt.deltaCostEUR)} € Ladekosten · ${alt.deltaMinutes > 0.5 ? '+' : alt.deltaMinutes < -0.5 ? '−' : '±'}${Math.round(Math.abs(alt.deltaMinutes))} min · ${Math.round(alt.arrivePct)} → ${Math.round(alt.departPct)} % · Preis ${esc(PCLASS[alt.priceQuality])}</span></div>` : ''}<p class="ccx-junc"><b>Unsicher:</b> ${a.uncertainties.map(esc).join(' ')}</p></details>`;
}
function journeyStop(s, i, at) {
  const c = s.c, k = s.cost, a = JADV?.status === 'stops' ? JADV.stops[i] : null, wish = (res.prefInfo || []).some(p => p.state === 'used' && p.index === i + 1), hi = s.departPct > 90.5 ? ' · über 90 %, weil das insgesamt einen Ladestopp bzw. Umweg spart' : '';
  const o = c.offer, sc = /supercharger/i.test(readableName(c.st)), short = n => sc ? n.replace(/^(Tesla\s+)?Supercharger\s+(?=\S)/i, '') : n, name = `${esc(readableName(c.st))}${cityOf(c.st) && !readableName(c.st).includes(cityOf(c.st)) ? `, ${esc(cityOf(c.st))}` : ''}`, time = at ? at.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) : '';
  return `<li><details class="ccx-jstop" data-q="${qcls(o)}" data-stop="${esc(c.st.id)}"><summary><span class="ccx-jindex">${i+1}</span>
      <span class="m"><b class="nm">${short(name)}</b><span class="sub">${sc ? 'Supercharger · ' : ''}${time ? `${time} · ` : ''}${Math.round(s.arrivePct)} → ${Math.round(s.departPct)} %${c.points === 1 ? ' · <em>nur 1 Ladepunkt</em>' : ''}${custTxt(c)}</span><span class="sub ccx-jpr" data-ps="${priceState(o).k}"><i aria-hidden="true"></i>${o.assumed ? 'Preis unbekannt' : `${priceTxt(o)} €/kWh · ${esc(stateTxt(o))}`}</span>${occText(c).k === 'unk' ? '' : `<span class="sub ccx-jocc" data-k="${occText(c).k}">${esc(occText(c).text)}</span>`}<span class="sub ccx-jwhy">${esc(wish ? 'Deine Wunschstation' : a?.short || '')}</span>${favLine(c, res)}${a?.benefit ? `<span class="sub ccx-jben">${esc(a.benefit.text)}</span><span class="sub ccx-jbenk">${a.benefit.kind === 'cheaper' ? 'Günstiger' : 'Schneller'} möglich: ${sgn2(a.benefit.deltaCostEUR)} €, ${a.benefit.deltaMinutes < 0 ? '−' : '+'}${Math.round(Math.abs(a.benefit.deltaMinutes))} min</span>` : ''}</span>
      <span class="v"><b>${hm(k.minutes)}</b><span>${o.assumed ? '– €' : `${n2(k.total)} €`}</span></span>${infraHtml(c.st, S.comfortM, at || c.eta || res.when)}</summary>
    <div class="ccx-jbody"><div class="ccx-jsoc"><b>${Math.round(s.arrivePct)} %</b>${socBar(s.arrivePct, s.departPct)}<b>${Math.round(s.departPct)} %</b></div>
    <div class="ccx-jstopfacts">${time ? `<span>Ankunft <b>${time} Uhr</b></span>` : ''}${c.st.maxKw ? `<span><b>${Math.round(c.st.maxKw)} kW</b></span>` : ''}<span>km <b>${c.kmAlong == null ? '–' : Math.round(c.kmAlong)}</b></span><span><b>${n2(s.E,0)} kWh</b></span><span>${c.detourKm==null?'Mehrweg unbekannt':`<b>${km(c.detourKm)} km</b> Mehrweg${c.detourKm>0&&!c.detourDir?' (Richtung ungeprüft)':''}`}</span><span>Belegung: ${occText(c).k === 'unk' ? occHtml(c) : esc(occText(c).note || occText(c).text)}</span></div>
    ${fitHtml(c, res, S)}${stopWindow(s, at) ? `<p class="ccx-jwhy">${esc(stopWindow(s, at))}</p>` : ''}
    ${hi ? `<p class="ccx-jwhy">${esc(hi.slice(3))}</p>` : ''}
    <div class="ccx-jstopqual"><span>${esc([o.aged && teslaCheckText(c.st) || stateNote(o), c.wrongSide ? 'Gegenrichtung prüfen' : ''].filter(Boolean).join(' · '))}</span></div>
    <div class="ccx-actions">${i===0?'':navLinks(c)}<button type="button" class="ccx-btn" data-price="${esc(c.st.id)}"${at ? ` data-at="${+at}"` : ''}>${o.assumed ? 'Preis eintragen' : 'Preis prüfen'}</button><button type="button" class="ccx-btn" data-tp-skip="${esc(c.st.id)}">Auslassen</button><button type="button" class="ccx-btn" data-tp-fav="${esc(c.st.id)}" aria-pressed="${isFav(S,c.st)}">${isFav(S,c.st)?'★ gemerkt':'☆ merken'}</button></div>
    ${adviceHtml(i)}<button class="ccx-jname" type="button" data-id="${esc(c.st.id)}">Station im Detail: ${name}</button></div></details></li>`;
}
// 3.5: Infrastruktur für alle geplanten Stopps in jedem Profil nachladen (nur wenige Kacheln, nach dem Plan, ohne ihn zu verzögern); danach wird nur die Symbolzeile ersetzt
let infraSeq = 0;
function fillInfra(stops, jt) {
  const my = ++infraSeq, need = stops.filter(s => infraOf(s.c.st, S.comfortM)[0].state === 'load'); if (!need.length) return;
  const put = failed => { if (my !== infraSeq) return; stops.forEach((s, i) => { const el = [...ui.p.decide.querySelectorAll('.ccx-jstop [data-infra]')].find(x => x.dataset.infra === s.c.st.id); if (!el) return; el.outerHTML = infraHtml(s.c.st, S.comfortM, jt[i] || res.when, { failed }); }); };
  ensureFor(need.map(s => s.c.st), S.comfortM).then(() => put(true), () => put(true));
}
// 3.7 Abfahrt und Verbrauch (Basis → Prognose mit Wetter) in je einer Zeile
const depTxt = () => { const d = new Date(res.when); if (isNaN(d)) return ''; const t = d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }), days = Math.round((new Date(d).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 864e5); return `<span class="ccx-jdep">ab ${days ? `${days > 0 && days < 7 ? d.toLocaleDateString('de-DE', { weekday: 'short' }) : d.toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric' })} ` : ''}${t}</span> · `; };
function wxHtml() {
  const l = wxLine(res.wxInfo); if (!l) return ''; const b = res.wxBack && wxLine(res.wxBack);
  const flat = res.elevSamples ? '' : 'ohne Höhenprofil'; // 3.9.2: fehlende Höhenmeter stehen am Verbrauch, nicht nur bei den Quellen
  return `<details class="ccx-wx" data-warn="${l.warn || !!flat}"><summary><span><b>${l.base} → ${l.total} kWh/100 km</b> <span>${esc([l.text, flat].filter(Boolean).join(' · '))}</span></span></summary><p>${esc(wxDetail(res.wxInfo))}${b ? `<br>Rückfahrt ${b.total} kWh/100 km: ${esc(b.text)}` : ''}${res.wxInfo.why ? `<br>${esc(res.wxInfo.why)}.` : ''}${res.wxInfo.state === 'ok' ? `<br>Vorhersage zur Durchfahrtszeit: ${WX_SOURCE}, Abruf ${new Date(res.wxInfo.at).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}.` : ''}</p><button type="button" class="ccx-btn" data-wx-edit>Selbst anpassen</button></details>`;
}
function renderJourney() {
  JADV = res.partial ? null : stopAdvice(res, S); const jt = stopTimes(res, res.plan, res.when);
  const el=ui.p.decide, wasOpen=el.querySelectorAll?.('.ccx-jstop[open]')||[], j=journeyView(res,S.car), good=j.state==='planned'||j.state==='zero', zero=j.state==='zero';
  const bare=x=>String(x).split(' · ')[0].replace(/^Kartenpunkt (-?\d+\.\d\d)\d*, (-?\d+\.\d\d)\d*$/, '$1, $2'), title=j.from&&j.to?`${bare(j.from)} → ${bare(j.to)}`:'Strecke';
  const msg={ missing:'Start-Akkustand angeben, um einen Ladeplan zu berechnen.', infeasible:'Kein lückenloser Ladeplan möglich.', unavailable:'Kein vollständiger, nutzbarer Ladeplan verfügbar.' };
  const selected=new Set(j.stops.map(s=>s.c.st.id));
  const alternatives=recsOf().filter(r=>!/^plan/.test(r.key)&&!selected.has(r.c.st.id));
  const arr=res.when&&j.totalMin!=null?new Date(+new Date(res.when)+j.totalMin*6e4).toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'}):'–', open=new Set([...wasOpen].map(d=>d.dataset.stop));
  let h=`<section class="ccx-journey" data-journey="${j.state}" data-q="${j.quality||'unk'}">
    <div class="ccx-journey-main">
      <div class="ccx-jtopline"><h2 class="ccx-jtitle">${esc(title)}</h2><button type="button" class="ccx-jexpand" data-act="journey-full">Details</button></div>
      <div class="ccx-jlabel">${depTxt()}${j.km==null?'–':Math.round(j.km)+' km'}${res.profile?`<span class="ccx-jprof"> · ${PNAME[res.profile]||''}</span>`:''}${good?zero?' · kein Ladestopp':` · ${j.stops.length} ${j.stops.length===1?'Stopp':'Stopps'}<span class="ccx-jchg"> · ${hm(j.chargeMin)} laden</span>`:''}${good&&!zero?gapHtml():''}</div>
      ${res.partial||(good&&!zero)?'':noticeHtml()}${scHintHtml(res,S)}<div id="ccxBetter">${betterHtml()}</div>${res.partial?'':departHtml(res)}
      ${good?`<div class="ccx-jkpi"><span><b>${arr}</b>Ankunft</span><span><b>${hm(j.totalMin)}</b>Reisezeit</span><span><b class="ccx-jcost">${n2(j.cost)} <small>€</small></b>Laden · geschätzt</span></div>
      ${socChart(j)}${wxHtml()}
      ${zero?'<div class="ccx-jnotice">Kein Ladestopp erforderlich. Ladekosten unterwegs: 0 €.</div>':`<ol class="ccx-itin">${j.stops.map((s,i)=>i?journeyStop(s,i,jt[i]):journeyStop(s,i,jt[i]).replace(/<\/li>\s*$/,()=>`<div class="ccx-actions ccx-nextact">${navLinks(j.stops[0].c).replace('In Google Maps','Stopp 1 · Google Maps').replace('In Apple Karten','Stopp 1 · Karten')}</div>${res.partial?'':noticeHtml()}</li>`)).join('')}</ol><div class="ccx-jquality" data-q="${j.quality}">${esc(j.qualityText)}</div>`}`
      :`<div class="ccx-jnotice" role="status">${j.state==='infeasible'&&res.arriveMax!=null?`Mit ${j.target} % Akku am Ziel geht kein Plan auf, mit höchstens ${res.arriveMax} % schon. <button type="button" class="ccx-btn" data-arrive="${res.arriveMax}">Mit ${res.arriveMax} % planen</button>`:(res.cfLoad&&!res.cfTried)?'Der Ladeplan folgt, sobald die Angaben zu WC, Essen und Einkauf geladen sind.':esc(msg[j.state])}${j.atKm==null||res.arriveMax!=null||(res.cfLoad&&!res.cfTried)?'':` Ab km ${Math.round(j.atKm)} prüfen.`}</div><div class="ccx-jtimes"><span><b>${hm(j.driveMin)}</b> Fahrt ohne Ladestopps</span></div>`}</div></section>`;
  h+=`<div class="trip ccx-trip" id="ccxTrip">${tripBox()}</div>`;
  // Kein Ersatzplan behauptet: Alternativen sind Einzelstations-Vergleiche mit der eingestellten Energiemenge.
  if (alternatives.length) h+=`<details class="ccx-more ccx-jalternatives"><summary>${zero?'Laden am Ziel / Stationsvergleich':'Alternative Stationen · Einzelvergleich'} (${alternatives.length})</summary><p class="ccx-sub">Kein neu berechneter Ladeplan. Vergleich für ${esc(S.car.energyKWh)} kWh; Reichweite und Reststrecke separat prüfen.</p><div class="ccx-rail">${alternatives.map(r=>`<button type="button" class="ccx-alt seam" data-id="${esc(r.c.st.id)}" data-q="${qcls(r.c.offer)}"><span class="role">${esc(r.label)}</span><span class="t">${n2((r.cost||r.c.cost)?.total)} €</span><span class="n">${esc(readableName(r.c.st))}</span><span class="m">${priceTxt(r.c.offer)} €/kWh · ${distTxt(r.c)}${custTxt(r.c)}</span>${qChip(r.c.offer)}</button>`).join('')}</div></details>`;
  h+=legacyBlock('Streckenbilanz und Ladeplan im Detail','#verdict',false)+legacyBlock('Antworten auf die Leitfragen','#summary',false,'sum');
  ui.dock.innerHTML=''; el.innerHTML=h; syncDock(); fillInfra(j.stops, jt); if (open.size) for (const d of el.querySelectorAll('.ccx-jstop')) d.open = open.has(d.dataset.stop);
}
// ---------- Fadenkarte: Lichtfaden Standort → ausgewählte Station entlang der tatsächlichen Straßengeometrie ----------
// Quelle: Ortssuche = Routenabfrage (OSRM, derselbe Dienst wie die Straßenentfernungen der App; Geometrie wird unverändert gezeichnet, nur bei Auswahl, zwischengespeichert);
// Strecke = der bereits berechnete Streckenverlauf des Kerns (res.coords) bis zur Station. Ohne Geometrie wird nichts erfunden: keine Linie, nur ein Hinweis.
let threadLayer = null, threadSeq = 0; const threadCache = new Map();
const hav = (a, b, c, d) => { const p = Math.PI / 180, x = Math.sin((c - a) * p / 2) ** 2 + Math.cos(a * p) * Math.cos(c * p) * Math.sin((d - b) * p / 2) ** 2; return 2 * 6371000 * Math.asin(Math.sqrt(x)); };
async function threadGeometry(c) {
  if (res.mode === 'route' && res.coords?.length) {
    let bi = 0, bd = 1e12; res.coords.forEach(([lo, la], i) => { const d = hav(la, lo, c.st.lat, c.st.lon); if (d < bd) { bd = d; bi = i; } });
    return bd < 5000 ? { pts: res.coords.slice(0, bi + 1).map(([lo, la]) => [la, lo]), src: 'Streckenverlauf' } : null;
  }
  const o = res.where || res.origin; if (!o) return null;
  const key = `${o.lat.toFixed(5)},${o.lon.toFixed(5)}>${c.st.lat.toFixed(5)},${c.st.lon.toFixed(5)}`; if (threadCache.has(key)) return threadCache.get(key);
  const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 9000);
  try {
    const r = await fetch(`https://router.project-osrm.org/route/v1/driving/${o.lon},${o.lat};${c.st.lon},${c.st.lat}?overview=full&geometries=geojson&steps=false`, { signal: ctl.signal });
    const j = r.ok ? await r.json() : null, g = j?.routes?.[0]?.geometry?.coordinates;
    const out = g?.length > 1 ? { pts: g.map(([lo, la]) => [la, lo]), src: 'OSRM' } : null; if (out) threadCache.set(key, out); return out;
  } catch { return null; } finally { clearTimeout(to); }
}
async function drawThread(c) {
  const my = ++threadSeq; threadLayer ??= L.layerGroup().addTo(map); threadLayer.clearLayers();
  if (res?.mode === 'route') {
    // Komplette Originalgeometrie, nie eine gerade Verbindung oder erfundene Alternativroute.
    const pts=(res.coords||[]).map(([lo,la])=>[la,lo]);
    for (const r of (res.optSet?.routes||[]).filter(x=>x!==res&&x.coords?.length>1)) L.polyline(r.coords.map(([lo,la])=>[la,lo]),{color:'#8E949E',weight:4,opacity:.75,dashArray:null,interactive:false,className:'ccx-journey-alt'}).addTo(threadLayer); // echte Straßengeometrie des Routingdienstes
    if (pts.length>1) {
      L.polyline(pts,{color:'#0B1B3F',weight:9,opacity:.35,lineCap:'round',interactive:false}).addTo(threadLayer);
      const line=L.polyline(pts,{color:'#4C7DFF',weight:5,opacity:1,lineCap:'round',interactive:false,className:'ccx-journey-route'}).addTo(threadLayer);
      line.getElement?.()?.setAttribute('data-src','Streckenverlauf');
    }
    const j=journeyView(res,S.car);
    j.stops.forEach((s,i)=>{
      const st=s.c.st, q=qcls(s.c.offer);
      if (!Number.isFinite(st.lat)||!Number.isFinite(st.lon)) return;
      const label=`Ladestopp ${i+1}: ${readableName(st)} · ${PCLASS[q]}`;
      const pin=L.marker([st.lat,st.lon],{zIndexOffset:2000,keyboard:true,title:label,alt:label,icon:L.divIcon({className:'ccx-route-stop-marker',html:`<span class="ccx-route-stop" data-q="${q}"${c?.st.id===st.id?' data-current':''}><b>${i+1}</b><span>${s.c.offer.assumed?'?':priceTxt(s.c.offer)}</span></span>`,iconSize:[0,0]})}).addTo(threadLayer);
      pin.on('click',()=>openDetail(st.id,{pan:false}));
    });
    if (pts.length>1) for (const [ll,cls] of [[pts[0],'a'],[pts.at(-1),'z']]) L.marker(ll,{interactive:false,keyboard:false,zIndexOffset:1500,icon:L.divIcon({className:'',html:`<i class="ccx-rend ${cls}" aria-hidden="true"></i>`,iconSize:[0,0]})}).addTo(threadLayer);
    ui.threadNote=pts.length>1?'':'Streckenverlauf derzeit nicht verfügbar'; updateNote(); return;
  }
  if (!c || !res) { ui.threadNote = ''; updateNote(); return; }
  const g = await threadGeometry(c); if (my !== threadSeq) return;
  if (!g) { ui.threadNote = 'Straßenverlauf derzeit nicht verfügbar – keine Verbindungslinie'; updateNote(); return; }
  ui.threadNote = ''; updateNote(); const qk = qcls(c.offer), col = qk === 'ok' || qk === 'own' ? '#4C7DFF' : qk === 'hint' || qk === 'cap' ? '#E2B15A' : '#8793A5';
  L.polyline(g.pts, { color: col, weight: 16, opacity: .2, lineCap: 'round', interactive: false, className: 'ccx-thread-glow' }).addTo(threadLayer);
  const core = L.polyline(g.pts, { color: col, weight: 3.6, opacity: .98, lineCap: 'round', lineJoin: 'round', interactive: false, className: 'ccx-thread', dashArray: qk === 'hint' ? '7 6' : qk === 'cap' ? '1 6' : qk === 'unk' ? '1 6' : null }).addTo(threadLayer);
  const ce = core.getElement?.(); if (ce) { ce.setAttribute('data-src', g.src); if (!core.options.dashArray) { ce.setAttribute('pathLength', '1'); ce.classList.add('ccx-draw'); } }
  const e = g.pts[g.pts.length - 1]; L.marker(e, { interactive: false, keyboard: false, icon: L.divIcon({ className: '', html: `<div class="ccx-halo-end" data-q="${qk}" aria-hidden="true"></div>`, iconSize: [20, 20], iconAnchor: [10, 10] }) }).addTo(threadLayer);
  const o = g.pts[0]; L.marker(o, { interactive: false, keyboard: false, icon: L.divIcon({ className: '', html: '<div class="ccx-origin" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 3.5 19 20l-7-3.6L5 20z" fill="currentColor"/></svg></div>', iconSize: [34, 34], iconAnchor: [17, 17] }) }).addTo(threadLayer);
}
// Auswahl synchronisiert Karte, Detail und Faden – ohne Neuberechnung
// Gewählte Station bleibt über dem Sheet sichtbar (Halo, Marke und Fadenende nie verdeckt): Karte bei Bedarf minimal verschieben
let selC = null;
function revealSelected(c = selC) {
  if (!c || !map || wide() || (res?.mode==='route' && pane!=='detail')) return; const pt = map.latLngToContainerPoint([c.st.lat, c.st.lon]), sh = ui.sheet.getBoundingClientRect(), size = map.getSize(); let top = ui.top.getBoundingClientRect().bottom + 24, bottom = sh.top - 40, dy = 0, dx = 0;
  if (bottom < top) top = bottom = (top - 24 + sh.top) / 2; // niedriger Bildschirm: in die Mitte des Spalts, nicht unter den Kopf
  if (pt.y > bottom) dy = pt.y - bottom; else if (pt.y < top) dy = pt.y - top; if (pt.x < 56) dx = pt.x - 56; else if (pt.x > size.x - 56) dx = pt.x - (size.x - 56);
  if (dx || dy) ui.shifted = true;
  if (dx || dy) map.panBy([dx, dy], { animate: !RM.matches, duration: .25 });
}
function markSelected(c) {
  selC = c || null;
  if (ui.root) { if (c) ui.root.dataset.hq = qcls(c.offer); else delete ui.root.dataset.hq; }
  document.querySelectorAll('.leaflet-marker-pane .pm.ccx-sel').forEach(e => e.classList.remove('ccx-sel'));
  map.eachLayer(l => { if (l instanceof L.Marker && c && Math.abs(l.getLatLng().lat - c.st.lat) < 1e-7 && Math.abs(l.getLatLng().lng - c.st.lon) < 1e-7) l.getElement?.()?.querySelector?.('.pm')?.classList.add('ccx-sel'); });
}
