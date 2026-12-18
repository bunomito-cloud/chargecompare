// ChargeCompare 3.0 – Cockpit (Designprototyp). Reine Darstellungs- und Bedienebene über dem unveränderten 2.27-Kern.
// Grundsatz: keine eigene Preis-, Kosten-, Zugangs- oder Rangfolgelogik. Alle Werte stammen aus window.CC.state()
// (candidate/offersFor/costOf/recommend von 2.27) und den 2.27-Modulen summary.js/core.js (gleiche Modulinstanzen).
import { stationName, stationFacts, comparable, mapLinks, shareData, factsHtml } from '../app/js/summary.js';
import { priceClass, PCLASS, isSC, effPerKWh } from '../app/js/core.js';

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
const ICON = {
  logo: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 20 9 7.5l3.2 5.6L15 8.5 21.5 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><path d="M13.6 2.5 10.8 8h3l-2.6 5.2" fill="none" stroke="var(--accent)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  decide: '<svg viewBox="0 0 24 24"><path d="M13 2 4.5 13.5H11L10 22l8.5-11.5H12z"/></svg>',
  list: '<svg viewBox="0 0 24 24"><path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/></svg>',
  map: '<svg viewBox="0 0 24 24"><path d="m9 4-6 2.5v13.5l6-2.5 6 2.5 6-2.5V4l-6 2.5z M9 4v13.5 M15 6.5V20"/></svg>',
  more: '<svg viewBox="0 0 24 24"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></svg>',
};

let CC, S, map, res = null, seenRuns = -1, sel = null, sort = 'cost', pane = 'decide', detent = 'peek';
const ui = {};

queueMicrotask(boot); // nach vollständiger Modulauswertung starten
async function boot() {
  while (!window.CC || !window.CC.map) await new Promise(r => setTimeout(r, 30));
  CC = window.CC; S = CC.settings(); map = CC.map();
  applyTheme(); build(); wire(); layout();
  const r = CC.state(); if (r) { res = r; seenRuns = CC.runs; render(); } else renderHello();
}

// ---------- Aufbau: 2.27-Bausteine in die neue Bühne übernehmen (nicht kopieren – gleiche Elemente, gleiche Ereignisse) ----------
function build() {
  const root = document.createElement('div'); root.className = 'ccx'; root.id = 'ccx';
  root.innerHTML = `
  <div class="ccx-stage"></div>
  <div class="ccx-mapctx" aria-hidden="true"></div>
  <header class="ccx-top">
    <div class="ccx-brandrow"><div class="ccx-brand">${ICON.logo}<span>ChargeCompare</span></div><div class="ccx-ctx" id="ccxCtx"></div></div>
    <div class="ccx-capsule" id="ccxCapsule">
    <div class="ccx-chips" role="toolbar" aria-label="Suche einstellen">
      <div class="ccx-seg" role="group" aria-label="Suchart"><button type="button" data-mode="place" aria-pressed="true">Ort</button><button type="button" data-mode="route" aria-pressed="false">Strecke</button></div>
      <div class="ccx-seg" role="group" aria-label="Stromart"><button type="button" data-cur="ac">AC</button><button type="button" data-cur="dc">DC</button><button type="button" data-cur="any">Alle</button></div>
      <label class="ccx-chip"><span class="sr">Energie</span><select id="ccxEnergy" aria-label="Zu ladende Energie in kWh" style="all:unset;font-weight:var(--fw-bold);cursor:pointer"></select></label>
      <button type="button" class="ccx-chip" data-open="filter"><span class="dot" hidden></span>Filter</button>
    </div></div>
  </header>
  <section class="ccx-sheet" id="ccxSheet" aria-label="Ladeentscheidung">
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
  </section>
  <nav class="ccx-nav" aria-label="Hauptnavigation">
    <button type="button" data-nav="decide" aria-current="page">${ICON.decide}<span>Empfehlung</span></button>
    <button type="button" data-nav="list">${ICON.list}<span>Stationen</span></button>
    <button type="button" data-nav="map">${ICON.map}<span>Karte</span></button>
    <button type="button" data-nav="more">${ICON.more}<span>Mehr</span></button>
  </nav>`;
  document.body.prepend(root);
  ui.root = root; ui.sheet = $('#ccxSheet'); ui.body = $('#ccxBody'); ui.top = $('.ccx-top', root);
  ui.p = Object.fromEntries([...root.querySelectorAll('.ccx-pane')].map(p => [p.dataset.pane, p]));
  // Karte und Suchformular (2.27) umziehen
  $('.ccx-stage', root).append($('#map'));
  const form = $('#search'); $('#ccxCapsule').prepend(form);
  // Filterbereich: Datum/Energie, alle 2.27-Filter, Karten-Schalter, Legende
  const f = ui.p.filter;
  f.innerHTML = `<div class="ccx-h" style="margin-top:6px"><span>Suche &amp; Fahrzeug</span><button type="button" data-go>Neu berechnen</button></div><div id="ccxF1"></div><div class="ccx-group"><h3>Karte</h3><div id="ccxF2"></div></div>`;
  const opts = $('#search details.opts'); $('#ccxF1', f).append($('#search .row'), opts); opts.open = true;
  $('#ccxF2', f).append($('label.automap'), $('#legend'));
  // Mehr
  const m = ui.p.more;
  m.innerHTML = `<div class="ccx-group"><h3>Darstellung</h3><div class="ccx-seg" role="group" aria-label="Farbschema" id="ccxTheme"><button type="button" data-theme="auto">Automatisch</button><button type="button" data-theme="light">Hell</button><button type="button" data-theme="dark">Dunkel</button></div></div>
    <div class="ccx-group"><h3>Profil &amp; Daten</h3>
      <button type="button" class="ccx-link" data-act="settings">Fahrzeug, Zahlungsprofil, Ladekarten<span>Einstellungen</span></button>
      <button type="button" class="ccx-link" data-act="settings">Eigene Preise, Ladeprotokoll, Sicherung<span>Einstellungen</span></button>
      <div id="ccxTcheck"></div></div>
    <div class="ccx-group"><h3>Datenquellen dieser Suche</h3><div id="ccxSources" class="ccx-legacy"><p class="ccx-sub">Noch keine Suche.</p></div></div>
    <div class="ccx-group"><h3>Version</h3><p class="ccx-sub" id="ccxVer"></p><a class="ccx-link" href="./" target="_blank" rel="noopener">Referenzansicht 2.27 öffnen<span>neues Fenster</span></a></div>`;
  const tc = $('#tCheck')?.closest('label'); if (tc) $('#ccxTcheck', m).append(tc);
  $('#ccxVer', m).textContent = `Designprototyp 3.0 · Rechenkern ${CC.version} (unverändert)`;
  // Energie-Auswahl (Werte wie 2.27-Eingabefeld, 5–80 kWh)
  const sel = $('#ccxEnergy'), cur = +($('#energy').value || S.car.energyKWh || 40);
  const vals = [...new Set([10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 70, 80, cur])].sort((a, b) => a - b);
  sel.innerHTML = vals.map(v => `<option value="${v}"${v === cur ? ' selected' : ''}>${v} kWh</option>`).join('');
  syncChips();
  requestAnimationFrame(() => map.invalidateSize());
}

// ---------- Ereignisse ----------
function wire() {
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
  // Chips
  ui.top.addEventListener('click', e => {
    const m = e.target.closest('.ccx-seg [data-mode]'); if (m) { $('#ccxCapsule').classList.remove('collapsed'); $(`#search .seg button[data-mode=${m.dataset.mode}]`).click(); syncChips(); return; }
    const c = e.target.closest('[data-cur]'); if (c) { const s = $('#current'); if (s.value !== c.dataset.cur) { s.value = c.dataset.cur; s.dispatchEvent(new Event('change')); } syncChips(); return; }
    const o = e.target.closest('[data-open]'); if (o) show(o.dataset.open, 'full');
  });
  $('#current').addEventListener('change', syncChips);
  $('#ccxEnergy').addEventListener('change', e => { $('#energy').value = e.target.value; $('#energy').dispatchEvent(new Event('change', { bubbles: true })); if (CC.state() && !$('#go').disabled) form.requestSubmit(); });
  $('#energy').addEventListener('change', () => { const v = $('#energy').value; const s = $('#ccxEnergy'); if (![...s.options].some(o => o.value === v)) s.add(new Option(`${v} kWh`, v)); s.value = v; });
  // Navigation
  $('.ccx-nav').addEventListener('click', e => { const b = e.target.closest('[data-nav]'); if (!b) return; const k = b.dataset.nav;
    if (k === 'map') { show(pane === 'detail' || pane === 'list' ? pane : 'decide', 'min'); setNav('map'); } else show(k, k === 'decide' ? 'half' : 'full'); });
  // Sheet-Inhalte
  ui.body.addEventListener('click', e => {
    const t = e.target;
    const open = t.closest('[data-id]'); if (open && !t.closest('a,button:not([data-id]),details>summary')) { openDetail(open.dataset.id); return; }
    const pick = t.closest('.sumPick'); if (pick) { openDetail(pick.dataset.id); return; } // 2.27-Zusammenfassung: Station antippen
    if (t.closest('[data-back]')) { show(ui.backTo || 'decide', detent === 'min' ? 'half' : detent); return; }
    if (t.closest('[data-go]')) { if (!$('#go').disabled) $('#search').requestSubmit(); show('decide', 'peek'); return; }
    const so = t.closest('[data-sort]'); if (so) { sort = so.dataset.sort; renderList(); return; }
    if (t.closest('[data-act=settings]')) { $('#btnSettings').click(); return; }
    const th = t.closest('[data-theme]'); if (th) { try { localStorage.setItem('ccx.theme', th.dataset.theme); } catch { } applyTheme(); return; }
    const sh = t.closest('[data-share]'); if (sh) { const c = findC(sh.dataset.share); if (c) share(stationFacts(c, res, S)); return; }
    if (t.closest('[data-hello=gps]')) { $('#gpsBtn').click(); return; }
    if (t.closest('[data-hello=focus]')) { $('#place').focus(); }
  });
  // Kartenmarke antippen → Detail im Entscheidungsbereich (statt Popup)
  map.on('popupopen', e => { const ll = e.popup.getLatLng(); const c = (res?.cands || []).find(x => Math.abs(x.st.lat - ll.lat) < 1e-7 && Math.abs(x.st.lon - ll.lng) < 1e-7); if (!c) return; map.closePopup(); openDetail(c.st.id, { pan: false }); });
  // Rastpunkte per Ziehen
  dragSheet();
  addEventListener('resize', layout);
  new ResizeObserver(layout).observe(ui.top);
  RM.addEventListener?.('change', () => { });
}

function syncChips() {
  const mode = $('#search .seg button.on')?.dataset.mode || 'place', cur = $('#current').value;
  ui.top.querySelectorAll('.ccx-seg [data-mode]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
  ui.top.querySelectorAll('[data-cur]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.cur === cur)));
  $('#go').dataset.place = mode; $('#go').textContent = mode === 'route' ? 'Route planen' : 'Empfehlung berechnen';
  // Filter-Hinweis: aktive Sonderfilter (Werte unverändert aus dem 2.27-Formular)
  const any = ['#fSc', '#fGrey', '#fCust', '#fTerm', '#cfT', '#cfF', '#cfS'].some(id => $(id)?.checked) || $('#fTarif')?.value !== 'all';
  const dot = ui.top.querySelector('[data-open=filter] .dot'); if (dot) dot.hidden = !any;
}

// ---------- Ansichten & Rastpunkte ----------
function show(name, d = detent) {
  pane = name === 'map' ? pane : name;
  for (const [k, el] of Object.entries(ui.p)) el.classList.toggle('on', k === pane);
  setNav(name === 'detail' ? (ui.backTo === 'list' ? 'list' : 'decide') : name === 'filter' ? 'more' : name);
  if (name === 'list') renderList();
  if (name === 'more') renderMore();
  setDetent(d); ui.body.scrollTop = 0;
}
function setNav(k) { document.querySelectorAll('.ccx-nav [data-nav]').forEach(b => b.dataset.nav === k ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')); }
const wide = () => document.documentElement.dataset.ui === 'tesla' || matchMedia('(min-width: 1000px) and (min-aspect-ratio: 5/4)').matches;
function layout() {
  ui.root.dataset.form = wide() ? 'wide' : 'phone';
  ui.root.style.setProperty('--top-h', `${Math.round(ui.top.getBoundingClientRect().height + (wide() ? 18 : 14))}px`);
  setDetent(detent); setTimeout(() => map.invalidateSize(), 60);
}
function offsets() { const H = ui.sheet.getBoundingClientRect().height; return { full: 0, half: Math.round(H * .25), peek: Math.max(0, Math.round(H - Math.min(300, H * .6))), min: Math.max(0, H - 96) }; }
function setDetent(d) { detent = d; if (wide()) { ui.sheet.style.removeProperty('--off'); return; } ui.sheet.style.setProperty('--off', `${offsets()[d] ?? 0}px`); }
function dragSheet() {
  const g = $('.ccx-grip'); let y0 = 0, o0 = 0, t0 = 0, cur = 0;
  g.addEventListener('pointerdown', e => { if (wide()) return; g.setPointerCapture(e.pointerId); y0 = e.clientY; o0 = offsets()[detent]; t0 = performance.now(); cur = o0; ui.sheet.classList.add('drag'); });
  g.addEventListener('pointermove', e => { if (!ui.sheet.classList.contains('drag')) return; cur = Math.max(0, o0 + e.clientY - y0); ui.sheet.style.setProperty('--off', `${cur}px`); });
  const end = e => { if (!ui.sheet.classList.contains('drag')) return; ui.sheet.classList.remove('drag'); const v = (cur - o0) / Math.max(1, performance.now() - t0), O = offsets();
    let best = Object.entries(O).sort((a, b) => Math.abs(a[1] - (cur + v * 180)) - Math.abs(b[1] - (cur + v * 180)))[0][0];
    if (Math.abs(cur - o0) < 4) best = detent === 'full' ? 'half' : detent === 'half' ? 'full' : 'half'; // Antippen: umschalten
    setDetent(best); };
  g.addEventListener('pointerup', end); g.addEventListener('pointercancel', end);
  g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setDetent(detent === 'full' ? 'peek' : 'full'); } });
}

// ---------- Darstellung der 2.27-Ergebnisse ----------
const recsOf = () => (res?.recs || []);
const findC = id => (res?.cands || []).find(c => c.st.id === id) || (res?.base || []).find(c => c.st.id === id);
const recOf = id => recsOf().find(r => r.c.st.id === id);
const qcls = o => o ? priceClass(o) : 'unk';
const priceTxt = o => o ? `${QMARK[priceClass(o)] || ''}${n2(o.energyHi ?? o.energy)}` : '–';
const distOf = c => res?.mode === 'route' ? c.kmAlong : (c.roadKm ?? c.dist);
const distTxt = c => res?.mode === 'route' ? `km ${Math.round(c.kmAlong ?? 0)}` : `${km(c.roadKm ?? c.dist)} km`;
const curTxt = c => `${c.st.maxKw ? Math.round(c.st.maxKw) + ' kW ' : ''}${String(c.cur || '').toUpperCase()}`;
function qChip(o) { const k = qcls(o); return `<span class="ccx-q ${k}" title="Preisqualität">${k === 'ok' ? '●' : k === 'old' ? '◷' : k === 'unk' ? '?' : (QMARK[k] || '').trim()} ${esc(PCLASS[k])}</span>`; }
function tagsFor(c) {
  const t = [qChip(c.offer)];
  t.push(c.useOk === true ? `<span class="ccx-tag">Zahlung passt</span>` : `<span class="ccx-tag warn">Zahlung ungeklärt</span>`);
  t.push(`<span class="ccx-tag${c.avail?.kind === 'down' || c.avail?.kind === 'full' ? ' warn' : ''}">${esc(AVTXT[c.avail?.kind || 'unk'])}</span>`);
  if (isSC(c.st)) t.push('<span class="ccx-tag">Tesla Supercharger</span>');
  if (c.access?.cls === 'restricted') t.push(`<span class="ccx-tag warn">${esc(c.access.text)}</span>`);
  if (c.offer?.feesUnknown) t.push('<span class="ccx-tag warn">weitere Gebühren möglich</span>');
  if (c.unsure) t.push('<span class="ccx-tag warn">Stromart/Leistung unbestätigt</span>');
  return t.join('');
}
function figure(c, k, E) {
  const o = c.offer, eff = o && (o.minute || o.session) && k?.bought > 0 ? effPerKWh(k) : null;
  return `<div class="ccx-figure"><div class="ccx-total">${k ? n2(k.total) : '–'}<small>€</small></div>
    <div><div class="ccx-unit">${priceTxt(o)} <small>€/kWh</small></div><div class="ccx-sub">${k ? `für ${E} kWh nutzbar${eff != null ? ` · effektiv ${n2(eff)} €/kWh*` : ''}` : 'Preis unbekannt'}</div></div></div>`;
}
function metrics(c, k) {
  const f = stationFacts(c, res, S);
  return `<div class="ccx-metrics">
    <div class="ccx-metric"><b>${res.mode === 'route' ? Math.round(c.kmAlong ?? 0) : km(f.distanceKm)}</b><span>${res.mode === 'route' ? 'Strecken-km' : 'km ' + esc(f.distanceKind)}</span></div>
    <div class="ccx-metric"><b>${km(c.detourKm)}</b><span>km Mehrweg</span></div>
    <div class="ccx-metric"><b>${k ? hm(k.minutes) : '–'}</b><span>Laden</span></div>
    <div class="ccx-metric"><b>${c.st.maxKw ? Math.round(c.st.maxKw) : '–'}</b><span>kW ${esc(String(c.cur || '').toUpperCase())}</span></div></div>`;
}
function navLinks(c) {
  const f = stationFacts(c, res, S), l = mapLinks(f), apple = /iPhone|iPad|Macintosh/.test(navigator.userAgent) && !/Tesla/.test(navigator.userAgent);
  return `<a class="ccx-btn primary" href="${esc(apple ? l.apple : l.google)}" target="_blank" rel="noopener">Navigieren</a><button type="button" class="ccx-btn" data-share="${esc(c.st.id)}">Teilen</button>`;
}
async function share(f) { const d = shareData(f); try { if (navigator.share) await navigator.share(d); else { await navigator.clipboard.writeText(d.text + '\n' + d.url); toast('Ziel kopiert'); } } catch { } }
function toast(t) { const m = document.createElement('div'); m.className = 'ccx-msg'; m.textContent = t; m.style.cssText = 'position:fixed;left:50%;bottom:90px;transform:translateX(-50%);z-index:20'; document.body.append(m); setTimeout(() => m.remove(), 1800); }

function renderHello() {
  ui.p.decide.innerHTML = `<div class="ccx-hello"><h2>Wo möchtest du laden?</h2><p>Ort, Postleitzahl oder Strecke eingeben – ChargeCompare vergleicht Gesamtkosten inklusive Umweg, Ladeverlusten und Gebühren und zeigt, wie verlässlich jeder Preis ist.</p>
    <div class="ccx-actions"><button type="button" class="ccx-btn primary" data-hello="gps">Mein Standort</button><button type="button" class="ccx-btn" data-hello="focus">Ort eingeben</button></div></div>`;
  setDetent('peek');
}
function renderBusy() {
  ui.p.decide.innerHTML = `<div class="ccx-eyebrow">${esc($('#status').textContent || 'Berechnung läuft …')}</div><div class="ccx-skel" style="width:55%;height:40px"></div><div class="ccx-skel" style="width:80%"></div><div class="ccx-skel" style="width:65%"></div>`;
  if (pane === 'detail' || pane === 'list') show('decide', detent === 'min' ? 'peek' : detent); // keine alten Ergebnisse als aktuell zeigen (wie 2.27)
}
function renderError(t) { ui.p.decide.innerHTML = `<div class="ccx-msg err">${esc(t)}</div>`; setDetent('peek'); }

function render(fresh = false) {
  if (!res) return renderHello();
  const ctx = `${res.where?.short || (res.pts || []).map(p => p.short).join(' → ') || ''} ${($('#optSummary')?.textContent || '').trim()}`.trim();
  $('#ccxCtx').textContent = ctx; $('.ccx-mapctx').textContent = ctx; $('#ccxWhere').textContent = wide() ? '' : ctx;
  // Strecke: nach der Berechnung Eingabe zu einer Zeile verdichten (antippen = bearbeiten), damit Karte und Ladeplan Raum haben
  const cap = $('#ccxCapsule'); let sum = $('#ccxRouteSum');
  if (res.mode === 'route' && fresh) { if (!sum) { sum = document.createElement('button'); sum.type = 'button'; sum.id = 'ccxRouteSum'; sum.className = 'ccx-routesum'; cap.prepend(sum); sum.addEventListener('click', () => { cap.classList.remove('collapsed'); layout(); $('#from').focus(); }); }
    sum.innerHTML = `<b>${esc((res.pts || []).map(p => p.short?.split(' · ')[0]).join(' → '))}</b><span>bearbeiten</span>`; cap.classList.add('collapsed'); layout(); }
  if (res.mode !== 'route') cap.classList.remove('collapsed');
  renderDecide(); if (pane === 'list') renderList(); if (pane === 'more') renderMore();
  if (pane === 'detail' && sel && findC(sel)) openDetail(sel, { pan: false, keep: true });
  else if (fresh && !res.viewport) { show('decide', wide() ? detent : 'peek'); fit(); }
}

function renderDecide() {
  const R = recsOf(), E = S.car.energyKWh, el = ui.p.decide;
  const nC = (res.cands || []).length, nP = comparable(res).length;
  const plan = R.filter(r => /^plan/.test(r.key)), rest = R.filter(r => !/^plan/.test(r.key));
  if (!R.length) { el.innerHTML = `<div class="ccx-eyebrow">${nC} Stationen · ${nP} mit nutzbarem Preis</div><div class="ccx-msg">Keine Empfehlung möglich.</div>${legacyBlock('Was wurde gefunden?', '#verdict', true)}`; return; }
  let h = '';
  if (plan.length) {
    h += `<div class="ccx-eyebrow"><span class="role">Ladeplan</span>${plan.length} ${plan.length === 1 ? 'Stopp' : 'Stopps'} · ${nC} Stationen entlang der Strecke</div>
      <ol class="ccx-plan">${plan.map((r, i) => { const c = r.c, k = r.cost || c.cost; return `<li data-id="${esc(c.st.id)}" data-n="${i + 1}"><div class="km">km ${Math.round(c.kmAlong ?? 0)} · ${esc(r.label)}</div>
        <div class="ccx-name" style="margin:2px 0">${esc(stationName(c.st))}</div>
        <div class="ccx-sub">${priceTxt(c.offer)} €/kWh · ${k ? n2(k.total) + ' €' : '–'} · ${r.E ? Math.round(r.E) + ' kWh' : ''} · ${k ? hm(k.minutes) : ''}</div>
        ${r.arr != null ? `<div class="soc">${Math.round(r.arr)} %<span class="bar"><i style="left:${Math.max(0, r.arr)}%;right:${100 - Math.min(100, r.dep)}%"></i></span>${Math.round(r.dep)} %</div>` : ''}
        <div class="ccx-tags">${qChip(c.offer)}</div></li>`; }).join('')}</ol>
      ${legacyBlock('Streckenbilanz und Ladeplan im Detail', '#verdict', false)}`;
  } else {
    const r = rest[0], c = r.c, k = r.cost || c.cost;
    h += `<article class="ccx-hero" data-id="${esc(c.st.id)}">
      <div class="ccx-eyebrow"><span class="role${WARN_ROLES.has(r.key) ? ' warn' : ''}">${esc(r.label)}${nearestOption()?.st.id === c.st.id ? ' · zugleich nächstgelegen' : ''}</span><span>${nP} von ${nC} Stationen vergleichbar</span></div>
      ${figure(c, k, r.E ? Math.round(r.E) : E)}
      <div class="ccx-name">${esc(stationName(c.st))}</div><div class="ccx-sub">${esc(c.st.addr || '')}</div>
      ${metrics(c, k)}<div class="ccx-tags">${tagsFor(c)}</div>
      <div class="ccx-actions">${navLinks(c)}</div></article>
      <details class="ccx-more"><summary>Warum diese Station?</summary><p class="ccx-why">${esc(r.why || '')}</p></details>`;
  }
  const alts = plan.length ? rest : rest.slice(1), base = plan.length ? null : (rest[0].cost || rest[0].c.cost);
  // nächstgelegene Option: Referenz für die Mehrkosten = günstigste (bestätigte) Option der Empfehlungen; nicht doppelt anzeigen, wenn schon als Empfehlung/Alternative sichtbar
  const near = nearestOption(), shownIds = new Set(R.map(r => r.c.st.id)), cheapRec = R.find(r => r.key === 'cheap') || R[0];
  const nearCard = near && !shownIds.has(near.st.id) && cheapRec ? nearestCard(near, cheapRec.cost || cheapRec.c.cost, priceClass(cheapRec.c.offer) === 'ok') : '';
  const nearIsShown = near && shownIds.has(near.st.id);
  const rail = alts.map(r => altCard(r, base, nearIsShown && r.c.st.id === near.st.id)).join('') + nearCard;
  if (rail) h += `<div class="ccx-h"><span>Alternativen</span><span>${alts.length + (nearCard ? 1 : 0)}</span></div><div class="ccx-rail">${rail}</div>`;
  h += legacyBlock('Antworten auf die Leitfragen', '#summary', false, 'sum');
  if (!plan.length) h += legacyBlock('Datenlage und Abdeckung', '#verdict', false);
  el.innerHTML = h;
}
// „Nächstgelegene nutzbare Option“: gleiche Auswahlkriterien wie die Empfehlungen (comparable + Zahlungsprofil passt, Filter bestätigt); kleinste Entfernung
// (Ortssuche: Straße bzw. Luftlinie ab Startpunkt; Strecke: kleinster Mehrweg), bei Gleichstand niedrigere Gesamtkosten. Keine Komfortgewichtung, keine eigene Preisrechnung.
function nearestOption() {
  const key = c => res.mode === 'route' ? (c.detourKm ?? 1e9) : (c.roadKm ?? c.dist ?? 1e9);
  const pool = comparable(res).filter(c => c.useOk !== false && !c.unsure);
  return pool.sort((a, b) => key(a) - key(b) || a.cost.total - b.cost.total)[0] || null;
}
function nearestCard(c, ref, refConfirmed) {
  const k = c.cost, d = ref && k ? k.total - ref.total : null;
  return `<button type="button" class="ccx-alt" data-id="${esc(c.st.id)}"><span class="role">Nächstgelegene nutzbare Option</span>
    <span class="t">${k ? n2(k.total) + ' €' : '–'}</span>${d != null ? `<span class="d ${d > 0.005 ? 'up' : 'down'}">${d > 0.005 ? '+' : d < -0.005 ? '−' : '±'}${n2(Math.abs(d))} € ${d > 0.005 ? 'mehr' : d < -0.005 ? 'weniger' : ''} als ${refConfirmed ? 'die günstigste bestätigte Option' : 'die günstigste Option'}</span>` : ''}
    <span class="n">${esc(stationName(c.st))}</span><span class="m">${priceTxt(c.offer)} €/kWh · ${res.mode === 'route' ? `Mehrweg ${km(c.detourKm)} km` : distTxt(c)} · ${k ? hm(k.minutes) : '–'}</span><span>${qChip(c.offer)}</span></button>`;
}
function altCard(r, base, alsoNearest = false) {
  const c = r.c, k = r.cost || c.cost, d = base && k ? k.total - base.total : null;
  return `<button type="button" class="ccx-alt" data-id="${esc(c.st.id)}"><span class="role${WARN_ROLES.has(r.key) ? ' warn' : ''}">${esc(r.label)}${alsoNearest ? ' · zugleich nächstgelegen' : ''}</span>
    <span class="t">${k ? n2(k.total) + ' €' : '–'}</span>${d != null ? `<span class="d ${d > 0.005 ? 'up' : 'down'}">${d > 0.005 ? '+' : d < -0.005 ? '−' : '±'}${n2(Math.abs(d))} € zur Empfehlung</span>` : ''}
    <span class="n">${esc(stationName(c.st))}</span><span class="m">${priceTxt(c.offer)} €/kWh · ${distTxt(c)} · ${k ? hm(k.minutes) : '–'}</span><span>${qChip(c.offer)}</span></button>`;
}
// 2.27-Inhalt auf Abruf: identischer Text/HTML der Referenz (Zusammenfassung, Bilanz, Abdeckung), nur neu eingekleidet
function legacyBlock(title, sel, open, cls = '') {
  const src = $(sel); if (!src || !src.innerHTML.trim()) return '';
  const html = src.innerHTML.replace(/\sid="[^"]*"/g, '');
  return `<details class="ccx-more"${open ? ' open' : ''}><summary>${esc(title)}</summary><div class="ccx-legacy ${cls}">${html}</div></details>`;
}

function renderList() {
  if (!res) { ui.p.list.innerHTML = '<p class="ccx-sub">Noch keine Suche.</p>'; return; }
  const recN = new Map(recsOf().map((r, i) => [r.c.st.id, i + 1]));
  const L = [...(res.cands || [])].sort(sort === 'dist' ? (a, b) => (distOf(a) ?? 1e9) - (distOf(b) ?? 1e9) : (a, b) => (a.cost?.total ?? 1e9) - (b.cost?.total ?? 1e9) || (distOf(a) ?? 1e9) - (distOf(b) ?? 1e9));
  ui.p.list.innerHTML = `<div class="ccx-h" style="margin-top:6px"><span>${L.length} Stationen</span></div>
    <div class="ccx-seg ccx-sort" role="group" aria-label="Sortierung"><button type="button" data-sort="cost" aria-pressed="${sort === 'cost'}">Gesamtkosten</button><button type="button" data-sort="dist" aria-pressed="${sort === 'dist'}">${res.mode === 'route' ? 'Streckenkilometer' : 'Entfernung'}</button></div>
    ${L.slice(0, 300).map(c => { const k = c.cost, q = qcls(c.offer), n = recN.get(c.st.id); return `<div class="ccx-row" data-id="${esc(c.st.id)}" role="button" tabindex="0">
      <span class="ccx-pill ${q}">${c.offer ? priceTxt(c.offer) : '–'}</span>
      <span class="c"><span class="n">${n ? `<i class="rn">${n}</i>` : ''}${esc(stationName(c.st))}</span><span class="m">${distTxt(c)} · ${esc(curTxt(c))} · ${esc(AVTXT[c.avail?.kind || 'unk'])}</span></span>
      <span class="r">${k ? n2(k.total) + ' €' : '–'}<small>${esc(PCLASS[q])}</small></span></div>`; }).join('')}
    ${L.length > 300 ? `<p class="ccx-sub">Weitere ${L.length - 300} Stationen in der Referenzansicht.</p>` : ''}`;
}

function openDetail(id, { pan = true, keep = false } = {}) {
  const c = findC(id); if (!c) return;
  if (!keep) ui.backTo = pane === 'detail' ? ui.backTo : pane;
  sel = id; const r = recOf(id), k = r?.cost || c.cost, E = r?.E ? Math.round(r.E) : S.car.energyKWh, f = stationFacts(c, res, S);
  const p = k ? (c.offer.energyHi ?? c.offer.energy) : 0;
  const seg = k ? [['c-e', 'Strom für nutzbare Energie', E * p], ['c-d', `Mehrweg (${n2(k.detourKWh, 1)} kWh)`, k.detourKWh * p], ['c-l', `Ladeverluste (${n2(k.lossKWh, 1)} kWh)`, k.lossKWh * p], ['c-p', `Vorkonditionierung (${n2(k.preKWh, 1)} kWh)`, k.preKWh * p], ['c-t', 'Zeitgebühr', k.timeFee], ['c-s', 'Startgebühr', k.session]].filter(x => x[2] > 0.0049) : [];
  const legacy = document.getElementById('rec-' + id) || document.getElementById('st-' + id);
  ui.p.detail.innerHTML = `<button type="button" class="ccx-back" data-back>‹ ${ui.backTo === 'list' ? 'Stationen' : 'Empfehlung'}</button>
    <div class="ccx-eyebrow">${r ? `<span class="role${WARN_ROLES.has(r.key) ? ' warn' : ''}">${esc(r.label)}</span>` : ''}<span>${esc(c.st.op || '')}</span></div>
    ${figure(c, k, E)}
    <div class="ccx-name">${esc(stationName(c.st))}</div><div class="ccx-sub">${esc(c.st.addr || '')}</div>
    ${metrics(c, k)}<div class="ccx-tags">${tagsFor(c)}</div>
    <div class="ccx-actions">${navLinks(c)}</div>
    ${k ? `<div class="ccx-h"><span>Woraus sich ${n2(k.total)} € zusammensetzen</span></div>
      <div class="ccx-anat" role="img" aria-label="Kostenanteile">${seg.map(([cl, , v]) => `<i class="${cl}" style="width:${(v / k.total * 100).toFixed(2)}%"></i>`).join('')}</div>
      <div class="ccx-leg">${seg.map(([cl, l, v]) => `<div><i class="${cl}"></i><span>${esc(l)}</span><b>${n2(v)} €</b></div>`).join('')}
        <div><i></i><span>Bezahlte Energie gesamt</span><b>${n2(k.bought, 1)} kWh</b></div></div>` : ''}
    ${r?.why ? `<details class="ccx-more" open><summary>Warum diese Station?</summary><p class="ccx-why">${esc(r.why)}</p></details>` : ''}
    <details class="ccx-more"><summary>Alle Angaben</summary><div class="ccx-legacy">${factsHtml(f).replace(/\sid="[^"]*"/g, '')}${legacy ? legacy.outerHTML.replace(/\sid="[^"]*"/g, '') : ''}</div></details>`;
  for (const [kk, el] of Object.entries(ui.p)) el.classList.toggle('on', kk === 'detail');
  pane = 'detail'; setNav(ui.backTo === 'list' ? 'list' : 'decide');
  if (!keep) { setDetent(wide() ? detent : 'half'); ui.body.scrollTop = 0; }
  if (pan) focusMap(c);
}

function renderMore() {
  const s = $('#ccxSources'); if (!s) return;
  s.innerHTML = res?.sources?.length ? `<div class="facts">${res.sources.map(x => `<div><span>${x.ok ? 'OK' : 'FEHLER'}</span><b style="font-weight:var(--fw-medium)">${esc(x.name)}<br><small class="ccx-sub">${esc(x.info || '')}</small></b></div>`).join('')}</div>` : '<p class="ccx-sub">Noch keine Suche.</p>';
  const t = currentTheme(); document.querySelectorAll('#ccxTheme [data-theme]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.theme === t)));
}

// ---------- Karte: Inhalte frei von Kopf und Entscheidungsfläche halten ----------
function pads() {
  if (wide()) return { tl: [28, 28], br: [28, 28] };
  const top = ui.top.getBoundingClientRect().bottom + 12, sheetTop = ui.sheet.getBoundingClientRect().top;
  return { tl: [24, top], br: [24, Math.max(24, innerHeight - (sheetTop + (offsets()[detent] - (parseFloat(getComputedStyle(ui.sheet).getPropertyValue('--off')) || 0))) + 12)] };
}
function fit() {
  const pts = [];
  if (res.coords) for (const [lo, la] of res.coords) pts.push([la, lo]);
  else { if (res.where) pts.push([res.where.lat, res.where.lon]); for (const r of recsOf()) pts.push([r.c.st.lat, r.c.st.lon]); }
  if (!pts.length) return;
  setTimeout(() => { const p = pads(); map.fitBounds(pts, { paddingTopLeft: p.tl, paddingBottomRight: p.br, maxZoom: 14, animate: !RM.matches }); }, 80);
}
function focusMap(c) {
  setTimeout(() => { const p = pads(), H = map.getSize().y, yVis = (p.tl[1] + (H - p.br[1])) / 2;
    map.setView([c.st.lat, c.st.lon], Math.max(map.getZoom(), 14), { animate: false }); map.panBy([0, H / 2 - yVis], { animate: !RM.matches }); }, 60);
}

// ---------- Farbschema (automatisch | hell | dunkel; Tesla standardmäßig dunkel) ----------
function currentTheme() { try { return localStorage.getItem('ccx.theme') || (document.documentElement.dataset.ui === 'tesla' ? 'dark' : 'auto'); } catch { return 'auto'; } }
function applyTheme() { const t = currentTheme(), h = document.documentElement; if (t === 'auto') delete h.dataset.theme; else h.dataset.theme = t; if (ui.p) renderMore(); }
