import { dataUrl, lsKey, PROTECTED, fetchIn } from './config.js';
import { moreFees, listedOffer, listedOnly, chargeable, comfortWorth, siteBurden, OPT_MODES, placeProfile, isPark, planMetrics, savingPerHour, exactRoute, elevEnergy, elevAt, tempFactor as tempF, roundTrip, CAP_NOTE, lossFor, isSC, tooFar, haversine, routeProfile, nearestOnRoute, costOf, recommend, effPerKWh, effSanity, tripModel, socAtKm, ownCar, planStops, STATUS, RANKABLE, parseToll, stationStatus, availAt, LIVE_MAX_MIN, STATUS_MAX_MIN, OUT_EUR, USABLE, withFullAlt, occRelevant, FULL_EUR, annotateRecs, priceClass, priceState, PSTATE, priceMark, stationClass, PCLASS, timeAt, stationTz } from './core.js';
import { elevationProfile } from './elevation.js';
import { breathe, warmUp, freshenPrices, priceStamp, feedNote, teslaCheck, teslaCheckText, kwiSpan, geocode, inEurope, route, roadSteps, roadDistances, detours, detoursDir, warmTiles, loadStations, matchingGroups, offersFor } from './data.js';
import { CATS, ICO, WALK_FACTOR, ONSITE_M, checkAge, comfortOf, comfortScore, toiletAny, foodAny, shopAny, toiletText, ensureFor, recsFor, poiMeta, tilesNeeded, poiStats } from './poi.js';
import { stTitle, navPoint, siteLine, pointsInfo, crossCheck } from './sites.js';
import { loadCatalog, contractSaving, contractOnly, planTypeText, operatorIds } from './contracts.js';
import { loadJournal, snapshot, addSnapshot, setActual, addObservation, removeEntry, clearJournal, evaluate, aggregate } from './journal.js';
import { accessClass, accessShown, openOnly, kindLabel, windowInfo, isTimed, changeDuring, payMatrix, requirements, spread, RECOMMENDABLE, billingRule, feeRisks, feeStatus, terminalInfo } from './tariff.js';
import { locate, follow, asPlace, errText, GPS_LABEL, lastDenied, needsPage, spent, settled } from './geo.js';
import { decisionSummary, summaryHtml, stationFacts, factsHtml, nextCheckCode, shareData, validNavPoint, canonicalResult, staleResult } from './summary.js';
import { stopAdvice } from './advice.js';
import { WANT_EUR, gateOf, wants, wantOf, favOf, hasFavs, UNSURE_EUR, UNSURE_STOP_EUR, NOTE_KM, FAV_CORRIDOR_KM } from './wish.js';
import { fetchWeather, wxTemp, wxDetail, WX_SOURCE } from './weather.js';
import { liveOf, hasLive, needPoints, needCells, pointQuery, cellQuery, loadLive, LIVE_SOURCE } from './live.js';
import { effMode, seasonTemp, planRoute, planMain, planRest, isFav, prefSpec, prefBonus, tollsFor, tripCosts } from './planner.js';
import { roadSegments } from './tolls.js';
import { corridorCandidates, relevantRoutes, corridorOf } from './routes.js';
import { tripHtml } from './tripview.js';
import { fromHash } from './vehicle.js';
import * as build from './build.js';
import { loadRegions, countryAt } from './region.js';
import { attachAutocomplete, localExact, localTyped, doubtful, pickedPlace, setFieldValue, guardNow } from './places.js';
import { adoptSettings, testDiff, testGone, takeTest, askTest, answerTest, loadSettings, saveSettings, loadResearch, importResearch, addUserPrice, removeResearch, researchPrompt, exportAll, importAll, loadLast, saveLast, localISO, storageInfo } from './store.js';

export const VERSION = '3.9.7';
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Links aus Fremddaten nur als http(s) – nie javascript: o. Ä.
const safeUrl = u => /^https?:\/\//i.test(String(u || '')) ? esc(u) : '#';
const nfC = {}; const eur = (v, d = 2) => v == null ? '–' : (nfC[d] ||= new Intl.NumberFormat('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d })).format(v);
const BADGE = { [STATUS.OK]: 'b-ok', [STATUS.HINT]: 'b-hint', [STATUS.OLD]: 'b-old', [STATUS.UNK]: 'b-unk' };
const badge = s => `<span class="badge ${BADGE[s] || 'b-unk'}">${esc(s)}</span>`;
// 2.12: genau EINE Aussage zur Preisqualität je Preis (Tarifbestätigung + Aktualität + Zahlungsnachweis zusammengefasst);
// Zahlungsweg/Nutzbarkeit wird getrennt davon ausgewiesen (useBadge), nie „BESTÄTIGT“ neben „unverbindlich“.
const QB = { ok: ['BESTÄTIGT', STATUS.OK], hint: ['UNVERBINDLICH', STATUS.HINT], cap: ['OBERGRENZE', STATUS.HINT], old: ['VERALTET', STATUS.OLD], unk: ['UNBEKANNT', STATUS.UNK] };
const qBadge = o => { const k = o ? priceClass(o) : 'unk'; if (o?.userEntry && k !== 'old' && k !== 'unk') return `<span class="badge b-own" title="Eigene Ablesung – nicht offiziell bestätigt">eigene Ablesung</span>`; return `<span class="badge ${BADGE[QB[k][1]] || 'b-unk'}" title="${esc(PCLASS[k])}">${QB[k][0]}</span>`; };
const PM = { [STATUS.OK]: '', [STATUS.HINT]: 'hint', [STATUS.OLD]: 'old', [STATUS.UNK]: 'unk' };

const adopted = adoptSettings(localStorage, lsKey, VERSION); // Testversion und Umstieg auf 3.4: einmalige Übernahme vorhandener Werte dieses Geräts
let S = loadSettings();
let shipped = [];
let catalog = null; // 2.8: Tarifkatalog Ladekarten/Verträge
let fxT = 0, fxAuto = {}; // 2.9: EZB-Referenzkurse (automatisch, täglich); eigene Kurse in den Einstellungen haben Vorrang
let mode = 'place';
let last = null; // letztes Ergebnis
const app = window.CC = { result: null, state: () => last, settings: () => S, tilesReady: false, runs: 0, version: VERSION, map: () => map, markerInfo: () => [...markers].map(([id, m]) => ({ id, price: m.options.price, avail: m.options.avail, sc: !!m.options.sc, html: m.options.icon?.options?.html || '' })), poiStats: () => ({ ...poiStats }), comfort: id => { const c = last?.base?.find(x => x.st.id === id) || last?.cands.find(x => x.st.id === id); return c ? cfOf(c, last) : undefined; }, cfLoads: 0,
  cardOf: id => { const c = last?.cands.find(x => x.st.id === id); return c && c.offer && c.cost ? card({ c, label: 'Prüfansicht', why: '' }, 0, last) : ''; },
  isSC: st => isSC(st), term: id => { const c = last?.cands.find(x => x.st.id === id); return c ? termOf(c) : null; }, gps: () => gpsPos, opIds: st => catalog ? operatorIds(st, catalog.operators) : [], tariffOps: (kind = 'all') => catalog ? [...new Set(catalog.providers.flatMap(p => p.plans.filter(pl => kind === 'all' || (kind === 'adhoc' ? pl.type === 'adhoc' : pl.type !== 'adhoc')).flatMap(pl => (pl.rules || []).flatMap(r => r.opIds || []))))] : [], replan: () => { if (last) { finish(last); } return last; } }; // Prüfhilfe: Karte einer beliebigen Station

// ---------- Karte ----------
const map = L.map('map', { zoomControl: true, attributionControl: true }).setView([49.45, 11.08], 7);
const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map);
tiles.on('loading', () => { app.tilesReady = false; }); tiles.on('load', () => { app.tilesReady = true; });
const layer = L.layerGroup().addTo(map);
const cfLayer = L.layerGroup().addTo(map); // Infrastruktur der geöffneten Station, einzeln (2.4)
// Cluster gegen Überlagerung; Cluster-Symbol zeigt Anzahl und günstigsten aktuellen Preis
const cluster = L.markerClusterGroup({ removeOutsideVisibleBounds: false, /* 2.7.3: Marker beim Verschieben (z. B. autoPan eines Detailfensters) nicht entfernen – sonst schließt sich das Fenster */ maxClusterRadius: 38, disableClusteringAtZoom: 15, showCoverageOnHover: false, spiderfyOnMaxZoom: true,
  iconCreateFunction: cl => { const ms = cl.getAllChildMarkers().filter(m => m.options.price != null).sort((a, b) => a.options.price - b.options.price); const min = ms.length ? ms[0].options.price : null;
    const nsc = cl.getAllChildMarkers().filter(m => m.options.sc).length; // 2.13.2: Supercharger im Cluster erkennbar halten
    return L.divIcon({ className: 'pmi', html: `<div class="pmc ${min == null ? 'unk' : tierOf(min)}"${nsc ? ` title="enthält ${nsc} Tesla Supercharger"` : ''}><b>${cl.getChildCount()}</b>${nsc ? '<i class="tt" aria-label="Tesla Supercharger">T</i>' : ''}${min != null ? '<br>ab ' + esc(ms[0].options.pmark || eur(min)) : ''}</div>`, iconSize: null }); } }).addTo(map);
let tiers = [0, 0];
// Nur echte Gesten auf der Karte (Ziehen, Pinch/Scroll-Zoom, Zoomtasten, Doppeltipp) lösen das Nachladen aus –
// eigene Bewegungen der App (Einpassen nach Suche, Auswahl aus der Liste) nie.
let userAct = 0;
['pointerdown', 'touchstart', 'wheel', 'keydown'].forEach(ev => $('#map').addEventListener(ev, () => { userAct = Date.now(); }, { passive: true, capture: true }));
map.on('popupopen', () => quiet(800, true));
// 2.13.1: Zoom-/GPS-Schaltflächen überdecken sonst geöffnete Stationsfenster (iPhone)
map.on('popupopen', () => $('#map').classList.add('popopen')); map.on('popupclose', () => $('#map').classList.remove('popopen')); // Mitführen der Karte beim Öffnen eines Popups ist keine neue Suche
map.on('movestart', () => clearTimeout(vpTimer));
// 2.7.3: Verschieben durch das Öffnen eines Detailfensters (autoPan) ist keine Nutzergeste – sonst lädt der Ausschnitt neu und schließt das Fenster
map.on('autopanstart', () => { userAct = 0; clearTimeout(vpTimer); });
map.on('moveend', () => {
  if (app.picking) return; // Standort wird gerade auf der Karte gewählt
  if (Date.now() < quietUntil) { if (quietOnce) { quietUntil = 0; quietOnce = false; } return; }
  if (Date.now() - userAct > 4000 || S.autoMap === false || !last || last.mode !== 'place') return;
  clearTimeout(vpTimer); vpTimer = setTimeout(loadViewport, 450); // erst nach Ende der Bewegung
});
const tierOf = v => v <= tiers[0] ? 'cheap' : v <= tiers[1] ? 'mid' : 'dear';
const markers = new Map();
let selId = null;
// ---------- Dynamische Kartensuche (2.3): nach Verschieben/Zoomen den sichtbaren Ausschnitt nachladen ----------
const VP_MAX_KM = 160; // größere Ausschnitte (Diagonale) werden nicht nachgeladen – hineinzoomen
let quietUntil = 0, quietOnce = false, vpTimer = null, vpBusy = false, vpQueued = false, vpSeq = 0;
const quiet = (ms = 1200, once = false) => { const u = Date.now() + ms; if (Date.now() < quietUntil && !quietOnce) { quietUntil = Math.max(quietUntil, u); return; } quietUntil = u; quietOnce = once; }; // once: nur die nächste Bewegung (Einpassen nach Suche) ignorieren // eigene Kartenbewegungen (Einpassen, Auswahl, Popup) lösen kein Nachladen aus
const roadCache = new Map();

// ---------- Formular ----------
function fillForm() {
  const c = S.car;
  $('#energy').value = c.energyKWh; $('#radius').value = c.radiusKm; $('#corridor').value = S.corridorKm;
  $('#current').value = c.current; $('#minKw').value = c.minKw; $('#soc').value = c.socPct ?? '';
  $('#reserve').value = c.reservePct; $('#comfort').value = c.comfortPct ?? 15; $('#cons').value = c.consumption; $('#temp').value = c.tempAuto ? '' : c.tempC ?? ''; $('#toll').value = S.toll || ''; $('#target').value = c.targetPct ?? ''; $('#optMode').value = c.optMode && (c.optChosen || c.optMode !== 'balanced') ? c.optMode : 'auto'; $('#minStop').value = c.minStopPct ?? 15;
  const rt = S.rt || {}; $('#rtOn').checked = !!rt.on; $('#rtWhen').value = rt.when || ''; $('#rtSoc').value = rt.soc ?? ''; $('#destKm').value = rt.destKm || '';
  $('#socR').value = c.socPct ?? ''; $('#socRange').value = c.socPct ?? 80; socPaint(); $('#rtDest').value = rt.dest || 'unk'; $('#rtKw').value = rt.kw ?? ''; $('#rtPrice').value = c.destPrice ?? ''; $('#rtPark').value = rt.park ?? ''; $('#rtIdle').value = rt.idlePct ?? '';
  const pr = S.pref || {}, tr = S.trip || {}; $('#prefSt').value = pr.st || ''; $('#prefNets').value = pr.nets || ''; $('#prefAvoid').value = pr.avoid || ''; $('#prefShops').value = pr.shops || ''; $('#prefFood').value = pr.food || ''; $('#timeEur').value = c.timeEurH ?? ''; $('#pauseH').value = c.pauseEveryMin ? c.pauseEveryMin / 60 : ''; $('#pauseMin').value = c.pauseMin ?? '';
  $('#tCap').value = c.capacityKWh; $('#consHi').value = c.consHi ?? ''; $('#altOn').checked = tr.alt !== false; $('#savedOn').checked = tr.saved !== false; $('#altVia').value = tr.via || ''; $('#tOther').value = tr.other || ''; for (const k of ['AT', 'CH', 'SI']) $('#vig' + k).checked = !!tr.vig?.[k];
  $('#cfRadius').value = String(S.comfortM); $('#cfT').checked = !!S.comfortReq.t; $('#cfF').checked = !!S.comfortReq.f; $('#cfS').checked = !!S.comfortReq.s; $('#cfStrict').checked = !!S.comfortStrict;
  $('#fTarif').value = S.tariffMode || 'all'; $('#fSc').checked = !!S.filt.sc; $('#fGrey').checked = !!S.filt.grey; $('#fCust').checked = !!S.profile.customerSites; $('#fTerm').checked = !!S.filt.term; $('#gpsStart').checked = !!S.gps.onStart; $('#gpsFollow').checked = !!S.gps.follow;
  const d = new Date(); d.setSeconds(0, 0);
  $('#when').value = autoWhen = localISO(d).slice(0, 16); $('#wxPct').value = c.wxPct ?? '';
  summarize(); depPaint();
}
// 3.7 Reiseantritt: „Jetzt“ gilt bis zu einer eigenen Eingabe und wird bei jeder Berechnung auf die aktuelle Uhrzeit gesetzt; eine geplante Abfahrt wird nie überschrieben
let autoWhen = '', planned = false;
const nowISO = () => { const d = new Date(); d.setSeconds(0, 0); return localISO(d).slice(0, 16); };
function depPaint() {
  const box = $('#dep'); if (!box) return; const v = $('#when').value; if (!planned && v !== autoWhen) planned = !!v;
  box.dataset.dep = planned ? 'plan' : 'now'; box.querySelector('[data-dep=now]').setAttribute('aria-pressed', String(!planned)); box.querySelector('[data-dep=plan]').hidden = planned; $('#depW').hidden = !planned;
  const past = planned && v && new Date(v) - Date.now() < -10 * 6e4; $('#depNote').hidden = !past; $('#depNote').textContent = past ? 'Diese Abfahrt liegt in der Vergangenheit.' : '';
}
const depNow = () => { planned = false; $('#when').value = autoWhen = nowISO(); depPaint(); };
// Zeitpunkt für die Berechnung: ohne eigene Planung immer der jetzige
const depWhen = () => { depPaint(); if (!planned) depNow(); return $('#when').value ? new Date($('#when').value) : new Date(); };
app.departure = { get planned() { return planned; } };
$('#dep').addEventListener('click', e => {
  const b = e.target.closest('[data-dep]'); if (!b) return; const was = planned;
  if (b.dataset.dep === 'now') { depNow(); if (was) $('#when').dispatchEvent(new Event('change', { bubbles: true })); return; }
  const d = new Date(Math.ceil((Date.now() + 36e5) / 9e5) * 9e5), w = $('#when'); planned = true; w.value = localISO(d).slice(0, 16); depPaint(); summarize(); saveDraft(); w.focus(); try { w.showPicker?.(); } catch { }
});
$('#when').addEventListener('input', depPaint); $('#when').addEventListener('change', () => { if (!$('#when').value) depNow(); depPaint(); summarize(); });
// Ohne eigene Temperaturangabe: Vorhersage der zuletzt berechneten Strecke zur selben Abfahrt, sonst Monatsmittel
let wxT = null;
const autoTemp = () => wxT && wxT.when === $('#when').value ? wxT.t : seasonTemp($('#when').value);
// Eine Beschreibung des Filters für Übersicht, Urteil und Liste (immer aus demselben Zustand)
export function filterText(car) {
  return car.current === 'ac' ? `AC (Fahrzeug max. ${car.acMaxKw || 11} kW)` : car.current === 'dc' ? `DC ≥ ${car.minKw || 0} kW` : +car.minKw ? `AC + DC (DC ≥ ${car.minKw} kW)` : 'AC + DC';
}
function summarize() {
  const cur = $('#current').value, mk = $('#minKw').value;
  $('#minKw').disabled = cur === 'ac';
  const req = [['#cfT', 'WC'], ['#cfF', 'Essen'], ['#cfS', 'Einkauf']].filter(([id]) => $(id).checked).map(([, y]) => y).join(', ');
  const xf = [$('#fSc').checked && 'nur Supercharger', $('#fGrey').checked && 'ohne graue', $('#fTerm').checked && 'nur Kartenterminal', $('#fTarif').value === 'mine' && 'nur meine Ladekarten', $('#fTarif').value === 'adhoc' && 'nur Ad-hoc'].filter(Boolean).join(' · ');
  assumeLine();
  $('#optSummary').textContent = `${mode === 'route' ? `Korridor ${$('#corridor').value} km · DC ≥ ${Math.max(40, +mk || 0)} kW` : `${$('#radius').value} km · ${filterText({ current: cur, minKw: mk, acMaxKw: S.car.acMaxKw })}`}${req ? ` · ${$('#cfStrict').checked ? 'nur' : 'bevorzugt'} mit ${req}` : ''}${xf ? ' · ' + xf : ''}`;
}
// Annahmen der Reiseplanung in einer Zeile – sichtbar und mit einem Tipp änderbar
function assumeLine() {
  const f = v => String(v).replace('.', ','), cons = +String($('#cons').value).replace(',', '.') || S.car.consumption, tRaw = $('#temp').value.trim(), t = tRaw === '' ? autoTemp() : +tRaw, wxP = $('#wxPct').value.trim(), eff = wxP === '' ? cons * tempF(t) : cons * (1 + +wxP.replace(',', '.') / 100), std = !ownCar({ ...S.car, capacityKWh: +String($('#tCap').value).replace(',', '.') || S.car.capacityKWh, consumption: cons }), nm = S.car.name && !/^Standardprofil/.test(S.car.name) ? S.car.name : 'Dein Fahrzeug';
  const el = $('#assume'); const html = `<span><b>${std ? 'Fahrzeug: Standardwerte' : esc(nm)}</b> · ${f($('#tCap').value || S.car.capacityKWh)} kWh · ${f(eff.toFixed(1))} kWh/100 km ${wxP === '' ? `bei ${t} °C${tRaw === '' ? wxT?.when === $('#when').value ? ' (Vorhersage)' : ' (Annahme)' : ''}` : `mit ${f(wxP)} % Wetterzuschlag`}</span><u>ändern</u>`; if (el && el._h !== html) { el._h = html; el.innerHTML = html; } // nur bei Änderung – sonst ginge ein Tipp verloren, der das Eingabefeld verlässt
  arriveField();
  const cs = $('#carSummary'); if (cs) cs.textContent = `${f($('#tCap').value || S.car.capacityKWh)} kWh · ${f(cons)} kWh/100 km`;
}
// 3.7.8: Mindestakku am Ziel direkt im Streckenformular, in % und kWh. Gespeichert wird wie bisher (Zielreserve; gleich der allgemeinen Reserve = leer), kein zweiter Wert.
function arriveField() {
  const s = $('#arrive'); if (!s || document.activeElement === s) return; const num = id => { const v = $(id).value.trim(); return v === '' ? null : +v.replace(',', '.'); };
  const cap = num('#tCap') || S.car.capacityKWh, cur = num('#target') ?? num('#reserve') ?? 20, sig = `${cap}|${cur}`; if (s._sig === sig) return; s._sig = sig;
  s.innerHTML = [...new Set([...Array.from({ length: 18 }, (_, i) => 5 + i * 5), cur])].sort((a, b) => a - b).map(v => `<option value="${v}"${v === cur ? ' selected' : ''}>${String(v).replace('.', ',')} % ≈ ${Math.round(cap * v / 100)} kWh</option>`).join('');
}
$('#arrive')?.addEventListener('change', e => { const v = +e.target.value, t = $('#target'); t.value = v === +($('#reserve').value.replace(',', '.') || 20) ? '' : v; e.target.blur(); t.dispatchEvent(new Event('change', { bubbles: true })); });
$('#assume')?.addEventListener('click', () => { if (!document.dispatchEvent(new CustomEvent('cc:options', { cancelable: true, detail: 'carOpts' }))) return; const d = $('#carOpts'); d.open = true; d.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
function readForm() {
  const n = (id, d = null) => { const v = $(id).value.trim(); return v === '' ? d : Number(v.replace(',', '.')); };
  const socWas = S.car.socPct;
  Object.assign(S.car, { energyKWh: n('#energy', 40), radiusKm: n('#radius', 15), current: $('#current').value, minKw: n('#minKw', 0), socPct: n('#soc'), reservePct: n('#reserve', 20), comfortPct: n('#comfort', 15), consumption: n('#cons', 16), tempC: n('#temp') ?? (mode === 'route' ? autoTemp() : null), tempAuto: n('#temp') == null, wxPct: n('#wxPct'), targetPct: n('#target'), minStopPct: n('#minStop', 15), optMode: ['', 'auto'].includes($('#optMode').value) ? 'balanced' : $('#optMode').value, optChosen: !['', 'auto'].includes($('#optMode').value) });
  S.rt = { ...S.rt, on: $('#rtOn').checked, when: $('#rtWhen').value || '', soc: n('#rtSoc', 80), destKm: n('#destKm', 0), dest: $('#rtDest').value || 'unk', kw: n('#rtKw'), park: n('#rtPark'), idlePct: n('#rtIdle') };
  Object.assign(S.car, { destPrice: n('#rtPrice'), timeEurH: n('#timeEur'), pauseEveryMin: (n('#pauseH') || 0) * 60, pauseMin: n('#pauseMin', 20), consHi: n('#consHi') }); if (n('#tCap') > 0) S.car.capacityKWh = n('#tCap');
  S.pref = { ...S.pref, st: $('#prefSt').value.trim(), nets: $('#prefNets').value.trim(), avoid: $('#prefAvoid').value.trim(), shops: $('#prefShops').value.trim(), food: $('#prefFood').value.trim() };
  S.trip = { ...S.trip, alt: $('#altOn').checked, saved: $('#savedOn').checked, via: $('#altVia').value.trim(), other: n('#tOther', 0), vig: { AT: $('#vigAT').checked, CH: $('#vigCH').checked, SI: $('#vigSI').checked } };
  S.corridorKm = n('#corridor', 5); S.toll = $('#toll').value.trim();
  S.comfortM = Number($('#cfRadius').value) || 500; S.comfortReq = { t: $('#cfT').checked, f: $('#cfF').checked, s: $('#cfS').checked }; S.comfortStrict = $('#cfStrict').checked;
  S.filt = { sc: $('#fSc').checked, term: $('#fTerm').checked, grey: $('#fGrey').checked }; S.profile.customerSites = $('#fCust').checked; S.tariffMode = $('#fTarif').value; S.gps = { onStart: $('#gpsStart').checked, follow: $('#gpsFollow').checked };
  if (S.car.socPct == null) S.car.socAt = null; else if (S.car.socPct !== socWas || !S.car.socAt) S.car.socAt = Date.now();
  saveSettings(S);
}
document.querySelectorAll('.seg button').forEach(b => b.onclick = () => setMode(b.dataset.mode));
function setMode(m) {
  mode = m;
  document.querySelectorAll('.seg button').forEach(b => b.classList.toggle('on', b.dataset.mode === m));
  document.body.dataset.smode = m; $('#go').textContent = m === 'route' ? 'Reise planen' : 'Empfehlung berechnen';
  $('.mode-place').hidden = m !== 'place'; $('.mode-route').hidden = m !== 'route'; $('#tripOpts').hidden = m !== 'route'; summarize();
  for (const id of ['#from', '#to', '#socR']) $(id).required = m === 'route'; // fehlende Angaben sofort am Feld melden, nicht erst nach der Berechnung
}
const MISSING = { from: 'Bitte Start eingeben.', to: 'Bitte Ziel eingeben.', socR: 'Akkustand fehlt: Bitte eingeben – oder erneut tippen, um nur die Preise entlang der Strecke zu vergleichen (ohne Ladeplan).' };
$('#search').addEventListener('invalid', e => { // nur das erste ungültige Feld melden; steckt es in einem eingeklappten Bereich, diesen öffnen (sonst bliebe der Knopf ohne sichtbare Wirkung)
  const el = e.target; if (document.querySelector('#search input:invalid,#search select:invalid') !== el) return;
  const m = el.validity.valueMissing && MISSING[el.id];
  if (m) { e.preventDefault(); $('#miss').textContent = m; $('#miss').hidden = false; el.focus(); if (el.id === 'socR') el.required = false; } // eigene Zeile direkt unter dem Feld statt Browserhinweis in fremder Sprache
  say(m || `Bitte Eingabe prüfen: ${(el.closest('label')?.childNodes[0]?.textContent || el.getAttribute('aria-label') || '').trim()} – ${el.validationMessage}`, true);
  for (let d = el.closest('details'); d; d = d.parentElement?.closest('details')) d.open = true;
  document.dispatchEvent(new CustomEvent('cc:missing', { detail: el.closest('details') ? 'options' : el.id }));
}, true);
for (const ev of ['input', 'submit', 'ccpick']) document.addEventListener(ev, () => { $('#miss').hidden = true; }, true);
function addVia(v = '') {
  const d = document.createElement('div'); d.className = 'via';
  d.innerHTML = `<label>Zwischenziel<input class="viaIn" value="${esc(v)}"></label><button type="button" aria-label="Zwischenziel entfernen">✕</button>`;
  attachAutocomplete(d.querySelector('.viaIn'));
  d.querySelector('button').onclick = () => d.remove();
  $('#vias').append(d);
}
$('#addVia').onclick = () => addVia();
document.querySelectorAll('.opts input,.opts select').forEach(i => { i.addEventListener('change', summarize); i.addEventListener('input', summarize); });
// Komfort-Filter/Umkreis: keine neue Stationssuche – nur Infrastruktur nachladen (falls nötig) und neu bewerten
// 3.6: WC, Essen & Trinken, Einkaufen sind Wünsche: sie gewichten Empfehlung und Reiseplan; ausgeblendet wird nur mit „andere Stationen ausblenden“
['#cfRadius', '#cfT', '#cfF', '#cfS', '#cfStrict'].forEach(id => $(id).addEventListener('change', () => { readForm(); summarize(); rewish(); }));
// Favoriten gelten in Ortssuche und Reiseplan
['#prefSt', '#prefNets', '#prefAvoid', '#prefShops', '#prefFood'].forEach(id => $(id).addEventListener('change', () => { readForm(); summarize(); rewish(); }));
['#fSc', '#fTerm', '#fGrey'].forEach(id => $(id).addEventListener('change', () => { readForm(); summarize(); if (last) finish(last); }));
// Tarifmodus ändert die Bewertung je Station -> Ergebnis neu berechnen (gleiche Suche)
// 3.9.0: Ein Filterwechsel während einer laufenden Suche beginnt sie mit der neuen Auswahl neu. Vorher blieb das Ergebnis der alten Auswahl stehen: Feld „DC“, Liste nur AC – Schnelllader verschwanden
// Es zählt, was läuft oder angezeigt wird, nicht der gerade gewählte Reiter: Sonst löste ein Ortsfilter eine Reiseberechnung aus oder scheiterte an leeren Reisefeldern.
let runMode = null, force = null; const shownMode = () => $('#go').disabled ? runMode : last?.mode;
function restart(m) {
  const f = $('#search'), go = $('#go'); if (m === mode && f.matches(':invalid')) return f.requestSubmit(); // Feld melden, die laufende Suche bleibt
  go.disabled = false; if (m === mode) return f.requestSubmit(); force = m; f.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
}
function research(e) {
  readForm(); summarize(); const m = shownMode(), id = e?.target?.id; if (!m || (m === 'route' ? /^(current|radius)$/ : /^corridor$/).test(id)) return; // betrifft das Ergebnis nicht
  if (!$('#go').disabled && last.viewport) loadViewport(true); else restart(m);
}
// Angaben, mit denen die Stationen abgefragt und ausgewählt wurden. Weichen sie ab, genügt kein Nachrechnen der vorhandenen Stationen (rerun)
const queryKey = m => JSON.stringify([S.profile.customerSites, S.tariffMode, S.car.minKw, ...(m === 'route' ? [S.corridorKm, S.rt?.on, S.rt?.when] : [S.car.current, S.car.radiusKm])]);
['#fCust', '#fTarif'].forEach(id => $(id).addEventListener('change', research));
$('#energy').addEventListener('change', () => { if ($('#go').disabled) research(); });
['#gpsStart', '#gpsFollow'].forEach(id => $(id).addEventListener('change', () => { readForm(); setFollow(S.gps.follow, true); }));
// Filterwechsel: Einstellungen sofort übernehmen und vorhandenes Ergebnis neu berechnen, damit Karte/Liste/Übersicht übereinstimmen
// 3.0: Reiseangaben ändern den Plan sofort und ohne Netzabruf (Stationen, Umwege und Routen liegen vor); nur neue Rückfahrt/Route braucht eine neue Abfrage
const socSync = from => { const v = $(from).value; for (const id of ['#soc', '#socR', '#socRange']) if (id !== from && !(id === '#socRange' && v === '')) $(id).value = v; socPaint(); };
const socPaint = () => { const r = $('#socRange'); r.style.setProperty('--soc', `${r.value}%`); r.toggleAttribute('data-unset', $('#socR').value === ''); };
['#soc', '#socR', '#socRange'].forEach(id => $(id).addEventListener('input', () => { socSync(id); summarize(); }));
$('#socRange').addEventListener('change', () => { if (mode === 'route' || last?.mode === 'route') replan(); });
const CAR_PRESETS = { m3lfp21: { name: 'Tesla Model 3 SR+ LFP (2021)', capacityKWh: 52.5, dcMaxKw: 160, acMaxKw: 11, maxChargePct: 90, consumption: 17.5 } }; // 17,5 kWh/100 km = Annahme Autobahn ≈ 120 km/h bei 15 °C (ev-database: 15,9 mild / 21,1 kalt bei 110 km/h); Temperatur kommt getrennt hinzu // 52,5 kWh nutzbar: ev-database.org (Schätzung); Spitze ≈ 159–165 kW: InsideEVs-Messungen 2021
$('#carPreset').addEventListener('change', () => { const c = CAR_PRESETS[$('#carPreset').value]; if (!c) return; Object.assign(S.car, c); $('#tCap').value = c.capacityKWh; $('#cons').value = c.consumption; $('#carPreset').value = ''; replan(); });
const REPLAN = ['#wxPct', '#soc', '#socR', '#cons', '#temp', '#target', '#minStop', '#reserve', '#optMode', '#rtDest', '#rtSoc', '#rtKw', '#rtPrice', '#rtPark', '#rtIdle', '#destKm', '#timeEur', '#pauseH', '#pauseMin', '#tCap', '#consHi', '#toll', '#tOther', '#vigAT', '#vigCH', '#vigSI', '#savedOn'];
REPLAN.forEach(id => $(id).addEventListener('change', () => { if (mode === 'route' || last?.mode === 'route') replan(); }));
// 3.5: Ladeprofil und Zeitwert gelten auch für die Ortssuche – Empfehlung sofort neu ordnen, ohne neue Abfrage
function reorder() { if (mode === 'route') return; readForm(); summarize(); if ($('#go').disabled) { dirty = true; return; } if (last?.mode === 'place') { last._rerun = true; finish(last); } } // während einer Suche: danach mit der neuen Wahl
['#optMode', '#timeEur'].forEach(id => $(id).addEventListener('change', reorder));
$('#cons').addEventListener('input', () => { if (S.trip) S.trip.consBase = null; }); // eigener Wert ersetzt den gemerkten Ausgangsverbrauch
['#rtOn', '#rtWhen', '#altOn', '#altVia'].forEach(id => $(id).addEventListener('change', () => { if (shownMode() === 'route') research(); else { readForm(); summarize(); } }));
let typedAt = 0, runAt = 0; document.addEventListener('input', e => { if (e.isTrusted) typedAt = Date.now(); }, true); // letzte echte Eingabe, Start der letzten Suche
let dirty = false;
// 3.7.8: Fahrzeugangaben gelten auch für ein angezeigtes Ergebnis der Ortssuche – vorher blieben Kosten und Dauer bis zur nächsten Suche auf dem alten Stand, obwohl die neuen Werte schon angezeigt wurden
function repriceHere() { if (mode === 'route' || last?.mode !== 'place') return; readForm(); summarize(); if ($('#go').disabled) { dirty = true; return; } last._rerun = true; rerun(); }
['#cons', '#temp', '#tCap', '#soc', '#minStop', '#carPreset'].forEach(id => $(id).addEventListener('change', repriceHere));
function replan() {
  readForm(); summarize(); if ($('#go').disabled) { dirty = true; return; } if (last?.mode !== 'route') return; // während einer Berechnung: danach mit den neuen Angaben neu planen
  for (const r of last.optSet?.all || last.optSet?.routes || [last]) {
    r.elev = null; r.trip = tripModel(S.car, r.routeKm);
    for (const l of [r.base || r.cands, r.back?.cands || []]) for (const x of l) if (x.cost && x.offer) x.cost = costOf(x.offer, { energyKWh: S.car.energyKWh, detourKm: x.detourKm, kw: x.offer.grp?.kw || x.st.maxKw, current: x.cur, car: S.car, precond: x.cur === 'dc' && S.car.tempC != null && S.car.tempC < 10 });
    if (r.trip) for (const x of r.base || r.cands) { x.socArrive = socAtKm(S.car, x.kmAlong + (x.detourKm || 0) / 2); x.reachable = x.socArrive >= 5; }
  }
  finish(last); laterAlts();
}
// Alternativrouten erst nach der Anzeige des Hauptplans neu rechnen (je Route ein eigener Rechenschritt – Bedienung bleibt flüssig, nie alte Vergleichswerte)
let altSeq = 0;
function laterAlts() {
  const set = last.optSet, seq = ++altSeq; if (!set) return; set.all ||= set.routes; if (set.all.length < set.routes.length) set.all = set.routes;
  const main = last, rest = set.all.filter(r => r !== main); if (!rest.length) return;
  set.busy = true; set.routes = set.all.filter(r => r === main); renderTrip(main);
  const step = () => { if (seq !== altSeq || last !== main) return; const r = rest.shift(); if (!r) { set.routes = set.all; set.busy = false; renderTrip(main); renderSummary(main, { keepCode: true }); app.result = canonicalResult(main, S, { runId: app.runs, advice: stopAdvice(main, S) }); return; } prepare(r); setTimeout(step, 30); };
  setTimeout(step, 60);
}
app.replan = replan;
['#current', '#minKw', '#radius', '#corridor', '#comfort'].forEach(id => $(id).addEventListener('change', research));

const say = (t, err = false) => { const s = $('#status'); s.textContent = t; s.classList.toggle('err', err); };
// 2.20: Tesla-Modus (eigene Adresse /tesla/ oder ?ui=tesla): große Bedienelemente, dunkel, Querformat, Karte optional; gleiche Rechenlogik
const QS = new URLSearchParams(location.search);
if (QS.get('ui') === 'tesla') document.documentElement.dataset.ui = 'tesla';
const TESLA = document.documentElement.dataset.ui === 'tesla';
// Reduzierte Darstellung (keine Unschärfe, Schatten, Bewegungen) auf schwachen Browsern: Tesla-Ansicht, wenige Rechenkerne oder gemessene Blockaden
const lowFx = () => { document.documentElement.dataset.fx = 'low'; };
if (TESLA || (navigator.hardwareConcurrency || 8) <= 2) lowFx();
let checkCode = null, sumSel = null;
const testMode = () => QS.get('pruef') === '1' || !!$('#tCheck')?.checked;
// Zusammenfassung: während einer Berechnung und nach Fehlern nie alte Ergebnisse als aktuell zeigen
function summaryState(kind, text = '') {
  const el = $('#summary'); if (!el) return;
  el.hidden = false; el.setAttribute('aria-busy', kind === 'busy' ? 'true' : 'false');
  delete el.dataset.check; delete el.dataset.run;
  app.result = staleResult(kind === 'busy' ? 'Berechnung läuft' : `Fehler: ${text}`, { runId: app.runs }); // keine unmarkierten Altergebnisse
  const tp = $('#trip'); if (tp) { tp.hidden = true; tp.innerHTML = ''; }
  if (kind === 'busy') { el.innerHTML = `<h2 id="sumTitle">Ladeentscheidung</h2><p id="sumHead">Berechnung läuft – vorherige Ergebnisse sind nicht mehr gültig.</p>`; sumSel = null; }
  else if (kind === 'error') { el.innerHTML = `<h2 id="sumTitle">Ladeentscheidung</h2><p id="sumHead">Keine aktuellen Ergebnisse: ${esc(text)}</p>`; checkCode = null; sumSel = null; }
}
// 3.0: Reiseansicht – Bedienung: Stopp auslassen/wieder zulassen, andere Option übernehmen, Station öffnen
function renderTrip(res) {
  const el = $('#trip'); if (!el) return; if (res.mode !== 'route') { el.hidden = true; el.innerHTML = ''; return; }
  const open = new Set([...el.querySelectorAll('details[data-tp]')].filter(d => d.open).map(d => d.dataset.tp)), had = !!el.querySelector('details[data-tp]');
  el.innerHTML = tripHtml(res, S, { skipped: [...skip] }); el.hidden = false; el.setAttribute('aria-busy', 'false');
  if (had) el.querySelectorAll('details[data-tp]').forEach(d => { d.open = open.has(d.dataset.tp); });
  app.tripRev = (app.tripRev || 0) + 1; document.dispatchEvent(new CustomEvent('cc:trip'));
}
function tripAction(t) {
  if (!last || last.mode !== 'route' || $('#go').disabled) return false;
  const q = a => t.closest(`[data-tp-${a}]`)?.getAttribute(`data-tp-${a}`), re = () => { finish(last); laterAlts(); };
  const s = q('skip'); if (s) { const c = last.cands.find(x => x.st.id === s); skip.set(s, c ? stTitle(c.st) : 'Station'); re(); return true; }
  const w = q('unskip'); if (w) { skip.delete(w); re(); return true; }
  const f = q('fav'); if (f) { const c = last.outPlan?.stops.find(x => x.c.st.id === f)?.c || last.cands.find(x => x.st.id === f), l = S.pref?.fav || []; if (c) { S.pref = { ...S.pref, fav: isFav(S, c.st) ? l.filter(x => haversine(x, c.st) > 0.3) : [...l, { name: stTitle(c.st), lat: c.st.lat, lon: c.st.lon }].slice(-30) }; saveSettings(S); re(); } return true; }
  const sf = q('safe'); if (sf) { // vorsichtig planen: mit dem ungünstigen Verbrauch rechnen (Ausgangswert bleibt gemerkt)
    const hi = last.stress?.consPer100 ? Math.round(last.stress.consPer100 / tempF(S.car.tempC) * 10) / 10 : null;
    if (sf === 'on' && hi) { const b = S.trip.consBase || S.car.consumption; $('#cons').value = hi; $('#consHi').value = Math.round(hi * 10.5) / 10; readForm(); S.trip.consBase = b; } else if (sf === 'off' && S.trip.consBase) { $('#consHi').value = $('#cons').value; $('#cons').value = S.trip.consBase; S.trip.consBase = null; }
    saveSettings(S); replan(); return true; }
  const pm = q('profile'); if (pm) { S.car.optMode = pm; S.car.optChosen = true; $('#optMode').value = pm; saveSettings(S); last._rerun = true; re(); return true; }
  const sc = q('sc'); if (sc) { // 3.4.8: Grund, warum kein Supercharger im Plan steht, mit einem Tippen beheben (nutzt dieselben Einstellungen wie das Formular)
    const set = (id, v) => { const e = $(id); if (e.type === 'checkbox') e.checked = v; else e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); };
    if (sc === 'gespeichert') set('#savedOn', true); else if (sc === 'terminal') set('#fTerm', false); else if (sc === 'karten') set('#fTarif', 'all'); else if (sc === 'bestaetigt') set('#optMode', 'auto'); else if (sc === 'leistung') set('#minKw', '150');
    else { if (sc === 'konto') { S.profile.tesla = true; saveSettings(S); } restart('route'); } return true; }
  const u = q('use'); if (u) { const [i, m] = u.split('|'), r = last.optSet?.routes[+i]; if (!r) return true; S.car.optMode = m; S.car.optChosen = true; $('#optMode').value = m; saveSettings(S); r._rerun = true; r._mapKey = null; finish(r); laterAlts(); return true; }
  return false;
}
app.tripAction = tripAction;
$('#trip')?.addEventListener('click', e => { if (tripAction(e.target)) return; const id = e.target.closest('[data-tp-station]')?.getAttribute('data-tp-station'); if (id && !$('#go').disabled) select(id); });
function renderSummary(res, { keepCode = false } = {}) {
  const el = $('#summary'); if (!el) return;
  const sum = decisionSummary(res, S, stopAdvice(res, S));
  if (!testMode()) checkCode = null; else if (!keepCode) checkCode = nextCheckCode(checkCode); // Nachladen der Straßenalternativen ist kein neues Ergebnis
  const sel = sumSel && (res.cands || []).find(c => c.st.id === sumSel);
  el.innerHTML = summaryHtml(sum, { checkCode, selected: sel ? stationFacts(sel, res, S) : null });
  ccRouteHeading(el,res);
  el.hidden = false; el.setAttribute('aria-busy', 'false'); el.dataset.run = String(app.runs); if (checkCode) el.dataset.check = checkCode; else delete el.dataset.check;
}
function showFacts(id) {
  const c = last && (last.cands || []).find(x => x.st.id === id); if (!c) return;
  sumSel = id; const d = $('#sumDetail'); if (d) { d.innerHTML = factsHtml(stationFacts(c, last, S)); d.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }
}

// Ort ohne Netzabfrage: bereits bestimmter Standort, gewählter Vorschlag oder Koordinaten
function localPlace(q) {
  if (q === GPS_LABEL || q.startsWith(GPS_LABEL + ' (')) return gpsPos ? asPlace(gpsPos) : null;
  const ac = pickedPlace(q, [$('#place'), $('#from'), $('#to'), ...document.querySelectorAll('.viaIn')]); if (ac) return ac; // 2.22: gewählter Vorschlag (GeoNames) – keine erneute Geocodierung
  const m = q.match(/^\s*(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)\s*$/); // Koordinaten (z. B. Kartenmitte): kein Geocoding
  return m && Math.abs(+m[1]) <= 90 && Math.abs(+m[2]) <= 180 ? { lat: +m[1], lon: +m[2], short: `Kartenpunkt ${(+m[1]).toFixed(3)}, ${(+m[2]).toFixed(3)}`, name: 'Kartenpunkt' } : null;
}
async function place(q) {
  if (q === GPS_LABEL || q.startsWith(GPS_LABEL + ' (')) { // kein Geocoding: Position bleibt auf dem Gerät
    if (!gpsPos) { say('Standort wird bestimmt …'); gpsPos = await locate().catch(e => { throw new Error(errText(e)); }); showGps(gpsPos); }
    return asPlace(gpsPos);
  }
  const known = localPlace(q); if (known) return known;
  // Ortsdienst gestört oder nach 4 s ohne Antwort: genau passender Ort aus dem lokalen Verzeichnis statt Fehlermeldung
  const near = () => localExact(q).then(x => x || localTyped(q, true)).catch(() => null), net = geocode(q); net.catch(() => { });
  let r = await Promise.race([net, new Promise(f => setTimeout(f, 4000, null))]).catch(() => null);
  if (!r) { const l = await near(); r = l ? [l] : await net.catch(e => { throw new Error(`„${q}“ konnte gerade nicht gesucht werden (${e.message}). Bitte einen Ort aus der Vorschlagsliste wählen oder erneut versuchen.`); }); }
  if (doubtful(r[0], q, inEurope)) { const l = await localTyped(q, !r.length).catch(() => null); if (l) return l; }
  if (!r.length) throw new Error(`„${q}“ nicht gefunden`);
  if (!inEurope(r[0].cc) && !S.ocmKey) throw new Error(`„${q}“ gibt es nur außerhalb Europas (${r[0].label.split(',').pop().trim()}); dort liegen keine Ladedaten vor. Bitte einen Ort aus der Vorschlagsliste wählen`);
  return r[0];
}

// Wiederholen nach vorübergehendem Routingfehler (Netz/Zeit/Auslastung): gleiche Eingaben, keine alten Ergebnisse
function retryOffer() {
  const el = $('#summary'); if (!el || el.querySelector('#retryRoute')) return;
  const b = document.createElement('button'); b.type = 'button'; b.id = 'retryRoute'; b.className = 'link'; b.textContent = 'Erneut versuchen';
  b.onclick = () => { b.disabled = true; if (!$('#go').disabled) restart(runMode); }; el.append(b);
}
// ---------- Zeitmessung (nur auf dem Gerät, wird unter „Quellen & Datenstand“ angezeigt) ----------
const perf = app.perf = { steps: [], t0: 0, busy: 0 };
const mark = (name, kind, t) => { perf.steps.push({ name, kind, ms: Math.round(performance.now() - t) }); };
const timed = async (name, kind, p) => { const t = performance.now(); try { return await p; } finally { mark(name, kind, t); } };
if (typeof PerformanceObserver !== 'undefined') try { new PerformanceObserver(l => { for (const e of l.getEntries()) if (perf.t0 && e.startTime >= perf.t0) perf.block = Math.max(perf.block || 0, Math.round(e.duration)); }).observe({ entryTypes: ['longtask'] }); } catch { }
// ---------- Suche ----------
// 3.3: Preisdaten bedarfsgerecht erneuern – parallel zu Ortssuche und Route, die Berechnung wartet höchstens kurz darauf; schlägt es fehl, gilt der geladene Stand mit seinem Datum weiter
async function loadFx() { if (fxT && Date.now() - fxT < 36e5) return; try { const f = await fetchIn(dataUrl('data/fx.json'), { cache: 'no-cache' }, 8000); fxAuto = { ...f.rates, _src: f.source || 'EZB-Referenzkurs', _date: f.date }; fxT = Date.now(); } catch { } }
let jit = null;
function freshen() { return jit ||= Promise.all([freshenPrices(), loadCatalog().then(c => { if (c) catalog = c; }), loadFx()]).catch(() => { }).finally(() => { jit = null; }); }
const freshSoon = (ms = 1500) => Promise.race([jit || Promise.resolve(), new Promise(r => setTimeout(r, ms))]);
// 3.9.1: Bleibt ein Ergebnis für „jetzt“ über einen bekannten Tarifwechsel hinweg stehen (Tageszeit oder Datum), wird darauf hingewiesen – einmal je Ergebnis
const priceTurn = () => { const r = last; if (!r?.recs || r.turned || planned || document.hidden || $('#go').disabled || !r.when) return; const d = Date.now() - +new Date(r.when); if (!(d > 6e4)) return;
  if (!r.recs.some(({ c }) => { const o = c.offer, t = +new Date(c.eta || r.when); return o?.priceAt && isTimed(o) && Math.abs((o.priceAt(new Date(t + d)) ?? -1) - (o.priceAt(new Date(t)) ?? -1)) > .0005; })) return;
  r.turned = true; const m = 'Tarifwechsel seit der Berechnung – für den aktuellen Preis neu berechnen.'; say(m); document.dispatchEvent(new CustomEvent('cc:prices', { detail: m })); };
setInterval(priceTurn, 6e4); document.addEventListener('visibilitychange', () => setTimeout(priceTurn, 1500));
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { hiddenAt = Date.now(); return; } if (!hiddenAt || Date.now() - hiddenAt < 9e5 || $('#go').disabled) return; // Rückkehr nach mindestens 15 min
  const was = last?.stamp; freshen().then(() => { if (was && last?.stamp === was && priceStamp() !== was && Date.now() - last.at > 36e5) { const m = 'Neue Preisdaten verfügbar – für den aktuellen Stand neu berechnen.'; say(m); document.dispatchEvent(new CustomEvent('cc:prices', { detail: m })); } });
});
// 3.4: Stehen Start und Ziel fest (gewählter Vorschlag, Koordinaten oder bereits bestimmter Standort), wird genau diese eine Route schon geladen, während
// noch der Akkustand eingestellt wird. „Reise planen“ verwendet das Ergebnis weiter – gleiche Abfrage, nur früher; Freitext löst nie eine Vorababfrage aus.
let warm = null, warmT = 0; const WARM_MS = 6e5, warmKey = pts => pts.map(p => `${p.lat.toFixed(5)},${p.lon.toFixed(5)}`).join(';');
const routeInputs = () => [$('#from').value, ...[...document.querySelectorAll('.viaIn')].map(i => i.value), $('#to').value].map(s => s.trim());
function prewarm() {
  if (mode !== 'route' || $('#go').disabled || document.hidden) return; const qs = routeInputs(); if (!qs[0] || !qs.at(-1)) return;
  const pts = qs.filter(Boolean).map(localPlace); if (pts.some(p => !p)) return;
  const k = warmKey(pts); if (warm && warm.k === k && Date.now() - warm.t < WARM_MS) return;
  const w = warm = { k, t: Date.now(), p: route(pts, { probe: false }) };
  w.p.then(r => { if (warm === w) { r._elev = elevationProfile(r._prof = routeProfile(r.coords)).catch(() => null); return warmTiles(r._prof, loadKm()); } }).catch(() => { if (warm === w) warm = null; });
}
for (const ev of ['change', 'ccpick']) $('#search').addEventListener(ev, e => { if (e.target.matches?.('#from,#to,.viaIn')) { clearTimeout(warmT); warmT = setTimeout(prewarm, 700); } });
app.warm = () => warm;
async function routeFor(pts) { const k = warmKey(pts); if (warm?.k === k && Date.now() - warm.t < WARM_MS) { try { return await warm.p; } catch { } } const w = warm = { k, t: Date.now(), p: route(pts) }; try { return await w.p; } catch (e) { if (warm === w) warm = null; throw e; } } // auch für den Neustart nach einem Filterwechsel
let runSeq = 0; const CANCEL = Symbol('abgebrochen');
// Letzte Berechnung gescheitert oder abgebrochen: `last` ist dann noch das ältere Ergebnis. Nichts darf es von selbst wieder nach vorn holen, sonst verschwindet die Fehlermeldung
const stale = () => !last || app.result?.status === 'stale';
$('#search').addEventListener('submit', async e => {
  e.preventDefault(); const m = force || mode; force = null; runMode = m; const when = depWhen(); runWhen = $('#when').value; wxT = null; readForm(); freshen(); perf.steps = []; perf.t0 = performance.now(); perf.block = 0; perf.first = null; perf.all = null;
  const btn = $('#go'), my = ++runSeq; optSeq++; dirty = false; app.softRun = null; runAt = Date.now(); btn.disabled = true; summaryState('busy'); $('#cancelRun').hidden = false;
  const stage = t => { if (my !== runSeq) throw CANCEL; say(t); };
  try {
    if (await outdated(2500)) return; // veraltetes Programm liefert keine Empfehlung mehr: neu laden, gleiche Suche wird fortgesetzt
    if (m === 'place') {
      const q = $('#place').value.trim(); if (!q) throw new Error('Bitte Ort oder PLZ eingeben');
      say('Ort wird gesucht …'); const p = await place(q);
      await runPlace(p, when, { stage }); if (my !== runSeq) return;
      saveLast({ mode: m, place: q });
    } else {
      const qs = [$('#from').value, ...[...document.querySelectorAll('.viaIn')].map(i => i.value), $('#to').value].map(s => s.trim()).filter(Boolean);
      if (qs.length < 2) throw new Error('Bitte Start und Ziel eingeben');
      say('Orte werden gesucht …'); const pts = [];
      for (const q of qs) pts.push(await place(q)); // Takt für Nominatim (1/s) liegt in geocode() – gewählte Vorschläge, Koordinaten und Standort warten nicht
      stage('Route wird berechnet …'); await runRoute(pts, when, stage);
      saveLast({ mode: m, from: qs[0], to: qs[qs.length - 1], vias: qs.slice(1, -1) });
    }
  } catch (err) { if (err === CANCEL || my !== runSeq) return; console.error(err); say(err.message || String(err), true); summaryState('error', err.message || String(err)); if (err.retryable) retryOffer(); }
  finally { if (my === runSeq) { btn.disabled = false; $('#cancelRun').hidden = true; if (stale()) dirty = false; else { if (dirty) { dirty = false; setTimeout(last.mode === 'route' ? replan : repriceHere, 0); } if ($('#when').value !== runWhen) setTimeout(depAgain, 0); if (foreign) setTimeout(showForeign, 0); } } }
});
// Abfahrt während der Berechnung oder bei sichtbarem Ergebnis der Ortssuche geändert: neu rechnen, damit nie ein Ergebnis zur alten Zeit stehen bleibt. Fertige Strecken rechnet „Reise planen“ neu.
let runWhen = '', whenT = 0;
function depAgain() { if (last && !$('#go').disabled && $('#when').value && $('#when').value !== runWhen) restart(last.mode); }
$('#when').addEventListener('change', () => { clearTimeout(whenT); if (last?.mode === 'place' && mode === 'place') whenT = setTimeout(depAgain, 900); });
// Laufende Berechnung abbrechen: spätere Antworten werden verworfen, Eingaben bleiben erhalten
$('#cancelRun').addEventListener('click', () => { runSeq++; optSeq++; $('#go').disabled = false; $('#cancelRun').hidden = true; summaryState('error', 'Berechnung abgebrochen.'); say('Berechnung abgebrochen – Eingaben sind erhalten.'); document.dispatchEvent(new CustomEvent('cc:cancel')); });

// route: unterwegs immer Schnelllader – der AC/DC-Schalter gilt für die Ortssuche
function ctx(when, route = mode === 'route') {
  return { date: when, now: new Date(), filters: route ? { current: 'dc', minKw: Math.max(40, S.car.minKw || 0), ccsOnly: true } : { current: S.car.current, minKw: S.car.current === 'ac' ? 0 : S.car.minKw, ccsOnly: true }, research: [...shipped.filter(s => !loadResearch().some(r => r.id === s.id)), ...loadResearch()], profile: S.profile, fxRates: { ...fxAuto, ...S.fx, ...(Object.keys(S.fx || {}).length ? { _src: 'EZB bzw. eigener Kurs' } : {}) },
    contracts: catalog ? { catalog, mine: S.contracts } : null, tariffMode: S.tariffMode, tally: tally() };
}

// Zähler je Auswertung (gehören zum Kontext aus ctx): durch Filter ausgeblendete Stationen, für die verständliche Unterscheidung „ausgefiltert“ vs. „Preis unbekannt“.
// 3.9.0: vorher gemeinsam für alle Suchen – eine überholte Reiseberechnung zählte in die neue hinein
const tally = () => ({ n: 0, ac: 0, slow: 0, plug: 0, priv: 0, unk: 0, cust: 0, cur: 0, hid: new Map(), list: [] });
const counts = ({ tally: t }) => ({ filteredPrivate: t.priv, filteredUnk: t.unk, filteredCust: t.cust, filteredOut: t.n, filteredAc: t.ac, filteredSlow: t.slow, noPlug: t.plug, noCur: t.cur, hidden: new Map(t.hid), hiddenList: [...t.list] });
const curless = (l, near, c) => { for (const st of l) if (near(st) && st.operational !== false) candidate(st, c, 0, { curless: true }); }; // Stationen ohne Angabe zur Stromart: nur zählen, was nach derselben Zugangsregel erscheinen dürfte
function candidate(st, c, detourKm, extra = {}) {
  // 2.26 Datenqualitäts-Firewall: nur nachweislich öffentlich nutzbare Ladepunkte erreichen Ergebnisse, Karte, Liste und Empfehlungen.
  // Privat/betriebsintern/Flotte/Mitarbeiter, ungeklärter oder widersprüchlicher Zugang (auch bei AFIR-Meldung) und Kundenparkplätze ohne Freigabe entfallen hier – für alle Länder, Quellen und Suchmodi gleich.
  const acc = accessClass(st), T = c.tally;
  if (!accessShown(acc, S.profile.customerSites)) { T.hid.set(st.id, acc.text); if (acc.cls !== 'private') T.list.push({ name: st.siteName || st.name || st.op, op: st.op, addr: st.addr || '', text: acc.text, lat: st.lat, lon: st.lon }); if (acc.cls === 'restricted' && acc.kind === 'customers') T.cust++; else if (acc.cls === 'unknown' || acc.cls === 'conflict') T.unk++; else T.priv++; return null; }
  if (extra.curless) { T.cur++; return null; }
  // 3.7.8 Ortssuche: Es gilt der Preis zur Ankunft (Abfahrt + Anfahrt), nicht der zur Abfahrt – kurz vor einem Preiswechsel sind das zwei verschiedene Beträge
  const eta = extra.eta || (extra.kmAlong == null ? whenFor(extra, { when: c.date }) : null), startPct = extra.kmAlong == null && S.car.socPct != null ? S.car.socPct - (detourKm || 0) / 2 * S.car.consumption * tempF(S.car.tempC) / S.car.capacityKWh : null, // 3.7.8 Ortssuche: Ankunft mit dem heutigen Akkustand abzüglich Anfahrt
    curOf = gs => gs.some(x => x.cur === 'dc') && c.filters.current !== 'ac' ? 'dc' : 'ac', cold = cur => cur === 'dc' && S.car.tempC != null && S.car.tempC < 10,
    o = offersFor(st, { ...c, ...(eta ? { date: eta } : {}), total: (x, kw, gs) => { const cur = x.grp?.cur || curOf(gs); return costOf(x, { energyKWh: S.car.energyKWh, detourKm, kw: x.grp?.kw || kw, current: cur, car: S.car, precond: cold(cur), startPct }).total; } });
  if (!o.groups.length) { T.n++; if (st.groups.some(g => g.cur === 'ac')) T.ac++; else if (matchingGroups(st, { ...c.filters, ccsOnly: false }).length) T.plug++; else T.slow++; return null; }
  // 2.10: Leistung und Stromart des Ladepunkts, für den der bewertete Preis gilt (nicht aus anderen Ladepunkten zusammensetzen)
  const g = o.best?.grp;
  const cur = g?.cur || curOf(o.groups);
  const precond = cold(cur);
  let cost = o.best ? costOf(o.best, { energyKWh: S.car.energyKWh, detourKm, kw: g?.kw || o.maxKw, current: cur, car: S.car, precond, startPct }) : null;
  // 2.10: Tarifwechsel während des Ladens bei unveröffentlichter Abrechnungsregel -> konservativ mit dem höheren Preis rechnen (Obergrenze)
  if (o.best && cost && (!o.best.energyHi || o.best.rate)) { // 3.9.7: auch bei widersprüchlicher Meldung oder ungeklärter MwSt. (dann mit deren Aufschlag)
    const ch = changeDuring(o.best, eta || c.date, cost.minutes);
    if (ch && !ch.noEffect && (ch.hi = +(ch.hi * (o.best.rate?.vq === 'unklar' ? o.best.rate.vhi || 1.21 : 1)).toFixed(4)) > (o.best.energyHi ?? o.best.energy) + 1e-9) {
      const b = { ...o.best, energyHi: ch.hi, upToWhy: `Tarifwechsel während des Ladens (${ch.text})` };
      b.why = (b.why || '') + ` · Gerechnet mit dem höheren Preis ${eur(ch.hi)} €/kWh als Obergrenze, da die Abrechnung bei Tarifwechsel nicht veröffentlicht ist.`;
      o.all[o.all.indexOf(o.best)] = b; o.best = b;
      cost = costOf(b, { energyKWh: S.car.energyKWh, detourKm, kw: g?.kw || o.maxKw, current: cur, car: S.car, precond, startPct });
    }
  }
  // 2.27: Gesamtpreis inkl. Zeit-/Startgebühr plausibilisieren (Rohdaten-Befund 3,40*: Minutengebühr ab Minute 30 auf die ganze Ladedauer gerechnet) – nie bestätigt, nie empfohlen
  if (o.best && cost) {
    const bad = effSanity(effPerKWh(cost));
    if (bad) { const b = { ...o.best, sanity: bad, status: STATUS.UNK, why: `Preis nicht bestätigt: ${bad}. ${o.best.why || ''}`.trim() }; o.all[o.all.indexOf(o.best)] = b; o.best = b; }
  }
  // 3.0: gespeicherter Tesla-Fahrertarif (> 10, höchstens 60 Tage alt) – bleibt überall „veraltet“ und außerhalb der Rangfolge; nur die Reiseplanung darf ihn gekennzeichnet verwenden
  // 3.5: jüngster bekannter Fahrertarif (gespeichert oder selbst abgelesen) bis 1 Jahr; das Alter verteuert ihn nur in der Auswahl, es schließt den Supercharger nicht aus
  const sv = !o.best && st.isTesla ? o.all.filter(x => x.kind === 'tesla' && x.status === STATUS.OLD && x.energy != null && x.payOk && x.fetched && c.now - new Date(x.fetched) <= 365 * 864e5).sort((a, b) => new Date(b.fetched) - new Date(a.fetched))[0] : !o.best && extra.kmAlong == null ? o.all.find(x => x.last && x.energy != null) : null; // 3.9.3: auch der letzte bekannte Preis eines Betreibers, dessen Quelle ausgefallen ist – nur Anzeige in der Ortssuche: Empfehlung und Ladeplan rechnen nicht damit
  const saved = sv ? { ...sv, status: STATUS.HINT, aged: true, agedDays: Math.round((c.now - new Date(sv.fetched)) / 864e5), check: sv.kwiRows ? teslaCheck(st, c.now) : null, why: `Gespeicherter Preis (Stand ${new Date(sv.fetched).toLocaleDateString('de-DE')}), nicht aktuell bestätigt – vor dem Laden ${sv.last ? `in der ${sv.last}-App oder an der Säule` : 'in der Tesla-App'} prüfen` } : null;
  const savedCost = saved ? costOf(saved, { energyKWh: S.car.energyKWh, detourKm, kw: o.maxKw, current: cur, car: S.car, precond, startPct }) : null;
  const far = !extra.kmAlong && tooFar(S.car, detourKm); // nur Ortssuche: Mehrweg ab Startpunkt
  // 2.17: Zugang – private nie, Kundenparkplätze nur mit Einstellung als reguläre Empfehlung
  const restricted = false; // 2.26: nicht öffentliche/ungeklärte Stationen sind oben bereits entfallen (Feld bleibt für Kompatibilität)
  // 3.6: Zugangszeit der Ladestation zur Ankunft (Strecke: Ladedauer prüft der Plan je Stopp mit der tatsächlich geladenen Menge)
  // 3.8.0: Kundenparkplatz eines Markts – die Ladenzeiten gehören auch ohne ausdrückliche Übergabe dazu (Empfehlung, Reiseplan, Rückweg)
  const env = () => { if (!st.reg?.cust) return null; const v = cfAt(st, ENV_T); return v?.nodata ? null : v; };
  const gateAt = (t, m = 0, cf = null) => gateOf(st, t, m, { notes: S.siteNotes, cf: cf || env(), guest: !!S.profile.customerSites }), mins = (cost || savedCost)?.minutes ?? 30, arrive = eta || c.date;
  return { gateAt, gate: gateAt(arrive, extra.kmAlong != null ? 0 : mins), tooFar: far, access: acc, restricted, st: { ...st, maxKw: o.maxKw, ownKw: o.ownKw }, offers: o.all, offer: o.best, saved, savedCost, groups: o.groups, points: o.points, cost, detourKm, cur, precond, when: c.date, payOk: o.best?.payOk, useOk: o.best ? RECOMMENDABLE(o.best.use) : undefined, avail: availAt(st, cur, arrive), unsure: o.unsure, eta, ...extra };
}

// 3.9.0: stage bricht eine überholte oder abgebrochene Suche ab (vorher überschrieb sie ein neueres Ergebnis); quiet: fehlende Quelle nachholen, ohne die Bedienung zu sperren
async function runPlace(p, when, { stage = say, quiet = null } = {}) {
  if (!catalog) catalog = await loadCatalog(); // 2.15: Tarifkatalog nach früherem Ladefehler erneut versuchen
  if (!quiet) { vpSeq++; clearTimeout(vpTimer); userAct = 0; }
  stage(`Ladestationen um ${p.short} werden geladen …`);
  const key = queryKey('place'), { stations, sources, gaps, late, noCur } = await loadStations({ center: p, radiusKm: S.car.radiusKm, ocmKey: S.ocmKey, current: S.car.current });
  await freshSoon(); if (quiet?.stop()) return false; stage(`Stationen um ${p.short} werden bewertet …`);
  const c = ctx(when, false);
  let cands = stations.map(st => ({ st, d: haversine(p, st) })).filter(x => x.d <= S.car.radiusKm && x.st.operational !== false)
    .map(x => candidate(x.st, c, 2 * x.d * 1.3, { dist: x.d })).filter(Boolean);
  // echte Straßen-Mehrwege für die aussichtsreichsten Kandidaten
  curless(noCur, x => haversine(p, x) <= S.car.radiusKm, c); const cnt = counts(c);
  stage(`${cands.length} passende Stationen · Straßenentfernungen werden berechnet …`);
  const top = [...cands].sort((a, b) => (a.cost?.total ?? 1e9) - (b.cost?.total ?? 1e9) || a.dist - b.dist).slice(0, 90);
  const [rd] = await Promise.all([roadDistances(p, top.map(x => x.st)), preloadWish(top)]); if (quiet?.stop()) return false; stage('Ergebnis wird zusammengestellt …');
  top.forEach((x, i) => { if (rd[i] != null) { x.roadKm = rd[i]; Object.assign(x, candidate(x.st, c, 2 * rd[i], { dist: x.dist, roadKm: rd[i] })); x.detourExact = true; } });
  const trip = tripModel(S.car, 0);
  if (quiet) app.softRun = app.runs + 1; // Ansicht und Karte bleiben stehen
  finish({ mode: 'place', key, where: p, origin: p, when, cands, sources, trip, routeKm: null, ...cnt, gaps, late, ...(quiet ? { _rerun: true, still: true, gapTry: quiet.n } : {}) }); return true;
}

async function loadViewport(refilter = false, soft = false) {
  if (!last || last.mode !== 'place' || $('#go').disabled) return; // keine Konkurrenz zu einer laufenden Suche
  if (vpBusy) { vpQueued ||= refilter ? 'filter' : true; return; } // nie parallel: nach Abschluss nur den neuesten Ausschnitt laden
  const b = map.getBounds(), sizeOf = x => haversine({ lat: x.s, lon: x.w }, { lat: x.n, lon: x.e }); let box = { s: b.getSouth(), w: b.getWest(), n: b.getNorth(), e: b.getEast() };
  if (refilter && last.viewport && sizeOf(box) > VP_MAX_KM) box = { s: last.viewport.s, w: last.viewport.w, n: last.viewport.n, e: last.viewport.e }; // 3.9.0: weit herausgezoomt gilt ein Filterwechsel für den zuletzt geladenen Ausschnitt, vorher geschah nichts
  const diag = sizeOf(box), inBox = p => p.lat >= box.s && p.lat <= box.n && p.lon >= box.w && p.lon <= box.e;
  if (diag > VP_MAX_KM) { say(`Kartenausschnitt zu groß zum Nachladen (≈ ${Math.round(diag)} km Diagonale) – bitte hineinzoomen. Angezeigt bleiben die zuletzt geladenen Stationen.`); return; }
  const origin = last.origin || last.where, seq = ++vpSeq, runs = app.runs, key = queryKey('place'); vpBusy = true;
  // 2.13.1: Kartenausschnitt weit vom Startpunkt -> Wechsel des Berechnungsstartpunkts anbieten
  const mid = { lat: (box.s + box.n) / 2, lon: (box.w + box.e) / 2 }, farKm = haversine(origin, mid);
  const farFrom = farKm > Math.max(50, 3 * S.car.radiusKm) ? { km: Math.round(farKm), mid } : null;
  say('Kartenausschnitt wird geladen …');
  try {
    const { stations, sources, gaps, late, noCur } = await loadStations({ bounds: box, ocmKey: S.ocmKey, current: S.car.current });
    if (seq !== vpSeq || !last || last.mode !== 'place') return; const c = ctx(last.when, false), ok = `${origin.lat},${origin.lon}|`;
    let cands = stations.filter(st => st.operational !== false && inBox(st)).map(st => {
      const d = haversine(origin, st), rk = roadCache.get(ok + st.id);
      return candidate(st, c, rk != null ? 2 * rk : 2 * d * 1.3, { dist: d, roadKm: rk, detourExact: rk != null });
    }).filter(Boolean); curless(noCur, inBox, c); const cnt = counts(c);
    // echte Straßenentfernung ab Startpunkt für die 40 günstigsten noch ohne – eine OSRM-Anfrage, Ergebnis gemerkt
    const need = cands.filter(x => x.roadKm == null && x.cost).sort((a, b) => a.cost.total - b.cost.total).slice(0, 40);
    if (need.length) {
      const rd = await roadDistances(origin, need.map(x => x.st));
      need.forEach((x, i) => { if (rd[i] != null) { roadCache.set(ok + x.st.id, rd[i]); Object.assign(x, candidate(x.st, c, 2 * rd[i], { dist: x.dist, roadKm: rd[i], detourExact: true })); } });
    }
    if (seq !== vpSeq || !last || last.mode !== 'place' || $('#go').disabled) return; // überholt
    const newer = app.runs !== runs; // Angaben während des Ladens geändert: mit den neuen Werten nachrechnen
    if (soft) app.softRun = app.runs + 1; // selbst nachgeholt: Karte bleibt stehen
    finish({ mode: 'place', key, where: origin, origin, when: last.when, cands, sources, trip: last.trip, routeKm: null, viewport: { ...box, km: Math.round(diag) }, farFrom, _rerun: true, ...cnt, gaps, late }); if (newer) rerun();
  } catch (e) { say('Kartenausschnitt konnte nicht geladen werden: ' + (e.message || e), true); }
  finally { vpBusy = false; if (vpQueued) { const f = vpQueued === 'filter'; vpQueued = false; loadViewport(f); } }
}
app.loadViewport = loadViewport;

// ---------- 3.9.0: Lücken nachholen, Ausgeblendetes nennen ----------
// Fiel eine Datenquelle aus, fehlten Stationen bisher ohne sichtbaren Hinweis, bis jemand von selbst neu suchte. Jetzt wird sie bis zu viermal selbst erneut abgefragt. In der Ortssuche erscheinen
// die Stationen dann ohne Zutun, Ansicht und Karte bleiben stehen; ein Reiseplan ändert sich nie von selbst, er bietet die Neuberechnung an.
const HEAL = [4000, 15000, 45000, 120000], noticed = () => document.dispatchEvent(new CustomEvent('cc:notice'));
async function heal(res) {
  if (!res.gaps?.length || res.healing || res.isAlt) return; res.healing = true; const my = runSeq, nap = ms => new Promise(r => setTimeout(r, ms));
  const gone = () => (last !== res || my !== runSeq) && !(res.healing = false); // auch nach einer gescheiterten oder abgebrochenen neueren Suche: Deren Meldung bleibt stehen
  const free = () => !gone() && !$('#go').disabled && !vpBusy, typing = () => document.hidden || !!document.activeElement?.matches?.('input:not([type=checkbox]),textarea,select');
  for (let n = res.gapTry || 0; n < HEAL.length; n++) {
    await Promise.race([nap(HEAL[n]), ...(res.late?.length ? [Promise.any(res.late).then(() => nap(300)).catch(() => nap(HEAL[n]))] : [])]); res.late = null;
    while (!gone() && (typing() || !free())) await nap(1000); // nicht in eine Eingabe oder laufende Suche hinein
    if (gone()) return;
    const v = res.viewport, r = await loadStations({ ...(res.mode === 'route' ? { profile: res.prof, corridorKm: res.reach } : v ? { bounds: v } : { center: res.where, radiusKm: S.car.radiusKm }), ocmKey: S.ocmKey, current: res.mode === 'route' ? 'dc' : S.car.current }).catch(() => null);
    if (gone()) return; res.gapTry = n + 1; if (!r || r.gaps.length >= res.gaps.length || !free() || typing()) continue;
    app.healed = (app.healed || 0) + 1;
    if (res.mode === 'route') { res.healed = true; return noticed(); }
    if (v) return loadViewport(true, true); const runs = app.runs;
    const done = await runPlace(res.where, res.when, { stage: () => { }, quiet: { n: n + 1, stop: () => !free() || typing() || app.runs !== runs } }).catch(() => null); // Eingabe während des Nachholens: verwerfen, danach erneut
    if (done || gone()) return; if (done === false) n--;
  }
  res.gapEnd = true; noticed();
}
const GAPNAME = { 'OpenStreetMap-Standortabgleich': 'OpenStreetMap', 'Kilowatt Index (Tesla-Preise)': 'Tesla-Standorte und -Preise', 'Mobilithek AFIR (via Ladekrone)': 'Ladedaten Deutschland', 'NDW Open Data (NL)': 'Ladedaten Niederlande', 'ich-tanke-strom.ch (BFE, Schweiz)': 'Ladedaten Schweiz', 'IRVE (transport.data.gouv.fr, Frankreich)': 'Ladedaten Frankreich', 'Open Data Hub Südtirol (CC0)': 'Ladedaten Südtirol' };
// Hinweise zum angezeigten Ergebnis: [{ act, text, label, big }]; act „again“ | „filter“ | „any“ führt app.notice(act) aus
app.cfWait = res => !!(res?.cfLoad && !res.cfTried); // 3.9.1: Solange die Angaben laden, ist „kein Ladeplan“ oder „keine Station“ noch keine Aussage
app.notices = (res = last) => {
  if (!res) return []; const out = [], n = (res.xHidden || 0) + (res.wishHidden || 0), names = [res.wishHidden && `nur mit ${[S.comfortReq.t && 'WC', S.comfortReq.f && 'Essen', S.comfortReq.s && 'Einkauf'].filter(Boolean).join(' + ')}`, S.filt.sc && 'nur Supercharger', S.filt.term && 'nur Kartenterminal', S.filt.grey && 'nur mit Preis', S.tariffMode === 'mine' && 'nur meine Ladekarten'].filter(Boolean);
  if (res.healed) out.push({ act: 'again', big: true, text: 'Zuvor fehlende Stationsdaten sind jetzt geladen.', label: 'Reise neu berechnen' });
  else if (res.gaps?.length) out.push({ act: 'again', big: true, text: `Stationen können fehlen: ${res.gaps.map(g => GAPNAME[g] || g).join(', ')} nicht erreichbar.${res.gapEnd ? '' : ' Wird selbst erneut abgefragt.'}`, label: 'Jetzt erneut laden' });
  if (app.cfWait(res)) out.push({ act: 'filter', big: true, text: `Filter ${names[0]}: Angaben zu ${res.cfLoad} Stationen werden noch geladen, das Ergebnis ergänzt sich danach selbst.`, label: 'Ohne Filter anzeigen' });
  else if (n) out.push({ act: 'filter', big: !res.cands.length, text: `${n} Station${n === 1 ? '' : 'en'} ausgeblendet durch Filter: ${names.join(', ')}.${res.cfHidden ? ` Zu ${res.cfHidden} davon fehlen Angaben zur Umgebung.` : ''}`, label: 'Alle anzeigen' });
  if (res.mode !== 'route') {
    // 3.9.1: Die Auswahl AC/DC und die Mindestleistung blendeten Stationen ohne ein Wort aus – mit AC verschwanden so alle Schnelllader, auch bei jeder weiteren Suche
    const s = k => k === 1 ? '' : 'en', ac = S.car.current === 'ac', slow = res.filteredSlow || 0, only = S.car.current === 'dc' ? res.filteredAc || 0 : 0;
    if (ac && slow) out.push({ act: 'any', big: !res.cands.length, text: `${slow} Schnellladestation${s(slow)} ausgeblendet: Auswahl „AC“.`, label: 'Auch DC anzeigen' });
    else if (only || res.noCur) out.push({ act: 'any', big: !res.cands.length, text: `${only ? `${only} Station${s(only)} nur mit AC ausgeblendet${res.noCur ? ', ' : '.'}` : ''}${res.noCur ? `${res.noCur} weitere ohne Angabe zu AC oder DC.` : ''}`, label: 'Mit AC anzeigen' });
    if (!ac && slow) out.push({ act: 'kw', big: !res.cands.length, text: `${slow} Station${s(slow)} unter ${eur(S.car.minKw, 0)} kW ausgeblendet.`, label: 'Auch langsamere zeigen' });
    if (res.noPlug) out.push({ act: 'plug', big: false, html: `${res.noPlug} Schnellladestation${s(res.noPlug)} ohne CCS-Stecker ${res.noPlug === 1 ? 'passt' : 'passen'} nicht zum Fahrzeug.` });
    if (res.hiddenList?.length) out.push({ act: 'hid', big: false, html: hiddenHtml(res) });
  }
  return out;
};
app.restart = () => { if (last && !$('#go').disabled) restart(last.mode); };
app.notice = act => {
  if (!last || $('#go').disabled) return; const set = (id, v) => { const e = $(id), k = e.type === 'checkbox' ? 'checked' : 'value'; if (e[k] === v) return; e[k] = v; e.dispatchEvent(new Event('change', { bubbles: true })); };
  if (act === 'again') { if (last.viewport) loadViewport(true); else restart(last.mode); }
  else if (act === 'filter') { set('#cfStrict', false); set('#fSc', false); set('#fTerm', false); set('#fGrey', false); set('#fTarif', 'all'); } else if (act === 'any') set('#current', 'any'); else if (act === 'kw') set('#minKw', '0');
};

async function runRoute(pts, when, stage = say) {
  skip.clear();
  if (!catalog) catalog = await loadCatalog(); // 2.15: Tarifkatalog nach früherem Ladefehler erneut versuchen
  vpSeq++; clearTimeout(vpTimer); userAct = 0;
  say('Route wird berechnet …');
  const r = await timed('Straßenroute', 'Netz', routeFor(pts)).then(r => { document.dispatchEvent(new CustomEvent('cc:route', { detail: { coords: r.coords, km: r.km, min: r.min, pts } })); return r; }), res = await buildRoute(r, pts, when, stage, true), seq = ++optSeq; stage('Ladeplan wird berechnet …');
  res.optSet = { routes: [res], status: S.trip?.alt === false ? 'off' : 'loading', note: '' };
  await finishStaged(res, () => seq === optSeq); if (seq !== optSeq) return;
  // verspätete Wetter-, Höhen- und Straßendaten: gesammelt einarbeiten und nur neu planen, keine Netzabrufe – Ansicht, Karte und eine laufende Eingabe bleiben, wie sie sind
  const puts = [], join = () => { if (seq !== optSeq || last?.optSet !== res.optSet || !puts.length) return; if ($('#go').disabled || mode !== 'route' || Date.now() - typedAt < 2500 || (typedAt > runAt && document.activeElement?.matches?.('input:not([type=checkbox]),textarea,select'))) { setTimeout(join, 400); return; } for (const put of puts.splice(0)) put(res); app.softRun = app.runs + 1; replan(); };
  for (const p of res.later) p.then(put => { if (put) { puts.push(put); setTimeout(join, 150); } });
  loadOptions(res, r, pts, when, seq); // Straßenalternativen im Hintergrund – das Hauptergebnis ist sofort nutzbar
}
// 3.0: Straßenalternativen mit eigenen Stationen, eigenem Ladeplan und eigener Kostenrechnung (nacheinander, um die freien Dienste zu schonen)
let optSeq = 0; const skip = new Map(); // skip: vom Nutzer für diese Reise ausgelassene Ladestationen (id → Name)
async function loadOptions(main, r, pts, when, seq) {
  const set = main.optSet, live = () => seq === optSeq && last && last.optSet === set, wait = ms => new Promise(f => setTimeout(f, ms)), show = () => { if (live()) renderTrip(last); };
  if (set.status === 'off') return;
  try {
    const found = [], failed = [], via = pts.length === 2 ? (S.trip?.via || '').trim() : '';
    if (r.alt) found.push({ ...r.alt, service: r.service, pts, pick: 1 });
    const ask = async (mid, extra) => { await wait(1100); if (!live()) return; try { const p = [pts[0], mid, pts[pts.length - 1]], a = await route(p, { probe: false, budgetMs: 60000, prefer: r.service }); found.push({ coords: a.coords, km: a.km, min: a.min, service: a.service, pts: p, ...extra }); } catch (e) { failed.push(`${extra.wantedVia || extra.corridor}: ${e.kind === 'noroute' ? 'keine Straßenverbindung' : 'Routingdienst nicht erreichbar'}`); } };
    if (via) { try { const v = await place(via); await ask({ lat: v.lat, lon: v.lon }, { wanted: true, wantedVia: v.short.split(' · ')[0] }); } catch (e) { failed.push(`über ${via}: ${e.message}`); } }
    for (const k of corridorCandidates(pts, r.coords)) await ask(k.via, { corridor: k.name });
    if (!live()) return;
    for (const a of relevantRoutes(r, found, via ? 3 : 2)) {
      set.note = `Straßenalternative ${corridorOf(a.coords)?.name || ''} wird berechnet …`.replace('  ', ' '); show(); await wait(400);
      try {
        const alt = await buildRoute(a, a.pts, when, () => { }); if (!live()) return;
        Object.assign(alt, { isAlt: true, wantedVia: a.wantedVia || null, optSet: set, altPts: pts, pts }); prepare(alt); if (set.busy) set.all.push(alt); else set.routes.push(alt); show();
      } catch (e) { failed.push(`${a.corridor || a.wantedVia || 'Alternative'}: ${e.message || 'nicht berechenbar'}`); }
    }
    set.status = 'done'; set.note = failed.length ? `Nicht berechnet – ${failed.join('; ')}` : '';
  } catch (e) { set.status = 'error'; set.note = 'Straßenalternativen konnten nicht geladen werden – die Hauptroute ist davon nicht betroffen.'; console.warn(e); }
  if (live()) { renderTrip(last); renderSummary(last, { keepCode: true }); renderMap(last, { noFit: true }); app.result = canonicalResult(last, S, { runId: app.runs, advice: stopAdvice(last, S) }); app.optRuns = (app.optRuns || 0) + 1; }
}
// 3.7: Wetter läuft neben dem Stationsabruf. 3.9.2: Der angezeigte Plan wartet höchstens 1,5 s auf das Wetter und 4 s auf Höhenprofil und Straßennummern (ab Start des Stationsabrufs); danach gilt der vorsichtige Ersatz und die Daten werden nachgereicht.
// Straßenalternativen entstehen im Hintergrund und warten die volle Zeitgrenze ab, damit der Vergleich auf denselben Daten beruht.
const WX_WAIT = 1500, ROAD_WAIT = 4000, LATE = Symbol('verspätet');
const useWx = (res, w) => { wxT = w?.pts && S.car.tempAuto !== false ? { when: $('#when').value, t: wxTemp(w) } : null; if (wxT) S.car.tempC = wxT.t; assumeLine(); };
const ELEV_SRC = 'Höhenprofil (AWS Terrain Tiles)', srcWx = wx => (wx?.pts ? { name: `Wetter: ${WX_SOURCE}`, ok: true, info: `${wx.pts.length} gerundete Punkte entlang der Route zur Durchfahrtszeit, Abruf ${new Date(wx.at).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}` } : { name: `Wetter: ${WX_SOURCE}`, ok: false, info: `${wx?.why || 'antwortet verzögert'} – vorsichtig gerechnet (Monatsmittel und Sicherheitszuschlag)` });
async function buildRoute(r, pts, when, say, main = false) {
  const prof = r._prof || routeProfile(r.coords), regionsP = loadRegions().catch(() => null);
  const stepsP = roadSteps(r.pts || pts, r.service, { pick: r.pick || 0 }).catch(() => null); // parallel, unkritisch
  say(`Route ${Math.round(r.km)} km · Ladestationen entlang der gesamten Strecke werden geladen …`);
  const c = ctx(when, true), key = queryKey('route');
  // Zeitabhängige Tarife zur voraussichtlichen Ankunftszeit am Lader (Fahrzeit anteilig; vorherige Ladepausen über reprice im Ladeplan)
  const cAt = km => ({ ...c, date: new Date(when.getTime() + r.min * 60000 * Math.max(0, km) / r.km) });
  const corridor = S.corridorKm, reach = loadKm(), spec = prefSpec(S);
  const elevP = r._elev || elevationProfile(prof); // 2.14: parallel zum Stationsabruf; bei Fehler ohne Höhenkorrektur
  const rangeKm = Math.max(80, ((S.car.socPct ?? 80) - 15) * (S.car.capacityKWh || 57.5) / (S.car.consumption * tempF(S.car.tempC))), wxGo = performance.now(), wxOf = (p, t) => fetchWeather(p, { min: r.min, rangeKm }, t), wxP = wxOf(prof, when);
  const rt2 = S.rt?.on ? S.rt.when ? new Date(S.rt.when) : new Date(when.getTime() + 3 * 864e5) : null, wxB = rt2 ? wxOf({ km: prof.km, pts: prof.pts.slice().reverse().map(p => ({ ...p, km: prof.km - p.km })) }, rt2) : null;
  const { stations, sources, gaps, late } = await timed('Stationsdaten', 'Netz+Rechnen', loadStations({ profile: prof, corridorKm: reach, ocmKey: S.ocmKey, current: 'dc' }));
  await freshSoon();
  const later = [], held = async (p, ms, put) => { const v = main ? await Promise.race([p, new Promise(f => setTimeout(f, Math.max(0, ms - (performance.now() - wxGo)), LATE))]) : await p; if (v !== LATE) return v; later.push(p.then(v => v && put(v), () => null)); return null; };
  const swap = (res, x) => { res.sources = res.sources.map(s => s.name === x.name ? x : s); };
  const wx = await timed('Wetter', 'Netz', held(wxP, WX_WAIT, w => w.pts && (res => { res.wx = w; swap(res, srcWx(w)); useWx(res, w); }))), wxb = wxB && await held(wxB, WX_WAIT, w => w.pts && (res => { if (res.back) res.back.wx = w; })); if (main) useWx(null, wx);
  say(`${stations.length} Stationen werden bewertet …`); const tc = performance.now(); let cands = []; // bricht eine überholte Berechnung ab
  for (const st of stations) {
    if (st.operational === false) continue;
    const n = nearestOnRoute(prof, st, reach);
    if (n.d > reach || (n.d > corridor && !favOf(spec, st).length)) continue; // außerhalb des Korridors nur Favoriten
    await breathe();
    const cd = candidate(st, cAt(n.km), 2 * n.d * 1.3, { eta: cAt(n.km).date, kmAlong: n.km, offRoute: n.d, rp: { lat: n.lat, lon: n.lon } });
    if (cd) cands.push(cd);
  }
  const cnt = counts(c); mark('Preise bewerten', 'Rechnen', tc);
  // je 30-km-Abschnitt die 4 günstigsten + alle ohne Preis bleiben gelistet; echte Umwege für die Auswahl
  say(`${cands.length} Stationen im Korridor · Umwege werden berechnet …`);
  const seg = new Map();
  // 2.15: Vorauswahl wie der Ladeplaner (je 20-km-Abschnitt die 5 günstigsten Preise) – Planstopps erhalten so eine geprüfte Umwegmessung
  const pPrice = x => (o => o.energyHi ?? o.energy)(x.offer || x.saved);
  for (const x of cands.filter(x => x.cost && x.offer || x.saved)) { const k = Math.floor(x.kmAlong / 20); (seg.get(k) || seg.set(k, []).get(k)).push(x); }
  const wish = prefBonus(spec, { car: S.car }), withWish = l => { l.sort((a, b) => pPrice(a) - pPrice(b)); const top = new Set([...l.filter(x => x.offer).slice(0, 5), ...l.filter(x => x.offer && x.st.maxKw >= 150).slice(0, 3), ...l.filter(x => !x.offer && x.st.maxKw >= 150).slice(0, 5), ...l.filter(x => isPark(x)).sort((a, b) => (a.offRoute || 0) - (b.offRoute || 0)).slice(0, 3)]); return l.filter(x => top.has(x) || (wish && wish(x) > 0)); }; // gespeicherte Tesla-Preise zusätzlich, ohne aktuelle Preise zu verdrängen; 3.4.8: bis zu 5 statt 2 je Abschnitt – sonst blieb der Umweg weiterer Supercharger ungemessen und sie bekamen einen Unsicherheitsaufschlag
  // 3.0: Wunschstationen immer mit gemessenem Umweg
  const sel = [...seg.values()].flatMap(withWish);
  // 2.15: Umweg in Fahrtrichtung (A 3 km vor → Station → B 3 km nach); Gegenrichtung/fehlender Zugang wird so sichtbar teuer
  const onRoad = exactRoute(r.coords), W = 3, dItems = sel.map(x => { const ka = Math.max(0, x.kmAlong - W), kb = Math.min(prof.km, x.kmAlong + W); return { a: onRoad(ka), b: onRoad(kb), st: x.st, baseKm: kb - ka }; });
  const cfP = preloadComfort(cands, r.km, sel);
  const dt = await timed('Umwege', 'Netz', detoursDir(dItems));
  if (cfP) await timed('Infrastruktur', 'Netz', cfP);
  sel.forEach((x, i) => { if (dt[i] != null) { const sym = 2 * (x.offRoute || 0) * 1.3; Object.assign(x, candidate(x.st, cAt(x.kmAlong), dt[i], { eta: x.eta, kmAlong: x.kmAlong, offRoute: x.offRoute, rp: x.rp })); x.detourExact = true; x.detourDir = true;
    // nah an der Route, aber in Fahrtrichtung erheblicher Umweg → vermutlich Gegenrichtung/kein direkter Zugang
    x.wrongSide = (x.offRoute || 0) < 0.4 && dt[i] > 8; } });
  const trip = tripModel(S.car, r.km);
  if (trip) {
    for (const x of cands) {
      const soc = socAtKm(S.car, x.kmAlong + (x.detourKm || 0) / 2);
      x.socArrive = soc;
      x.reachable = soc >= 5;
      const afterKWh = Math.min(S.car.capacityKWh, S.car.capacityKWh * soc / 100 + S.car.energyKWh);
      x.arriveDestPct = (afterKWh - (r.km - x.kmAlong + (x.detourKm || 0) / 2) * trip.cons) / S.car.capacityKWh * 100;
      x.enough = x.arriveDestPct >= S.car.reservePct;
    }
  }
  const reprice = (x, delayMin) => { const d = cAt(x.kmAlong); d.date = new Date(d.date.getTime() + delayMin * 60000);
    const n = candidate(x.st, d, x.detourKm, { eta: d.date, kmAlong: x.kmAlong, offRoute: x.offRoute, rp: x.rp, detourExact: x.detourExact, detourDir: x.detourDir, wrongSide: x.wrongSide, socArrive: x.socArrive, reachable: x.reachable, delayMin });
    return n; };
  // 2.14: Rückfahrt auf derselben Strecke – gleiche Stationen, gespiegelte Kilometer, Preise zur Rückfahrtzeit (keine neuen Netzabrufe)
  let back = null;
  if (S.rt?.on) {
    const w2 = S.rt.when ? new Date(S.rt.when) : new Date(when.getTime() + 3 * 864e5), c2 = ctx(w2, true);
    const bAt = km => ({ ...c2, date: new Date(w2.getTime() + r.min * 60000 * Math.max(0, km) / r.km) });
    const bc = cands.map(x => { const k = r.km - x.kmAlong, dk = x.detourDir ? 2 * (x.offRoute || 0) * 1.3 : x.detourKm, cd = candidate(x.st, bAt(k), dk, { eta: bAt(k).date, kmAlong: k, offRoute: x.offRoute, rp: x.rp, detourExact: x.detourDir ? false : x.detourExact }); return cd; }).filter(Boolean);
    // 2.15: Rückrichtung – richtungsgebundene Umwege neu messen (Gegenfahrbahn)
    { const segB = new Map(); for (const x of bc.filter(x => x.cost && x.offer || x.saved)) { const k = Math.floor(x.kmAlong / 20); (segB.get(k) || segB.set(k, []).get(k)).push(x); } const selB = [...segB.values()].flatMap(withWish);
      const dB = await detoursDir(selB.map(x => { const ka = Math.max(0, x.kmAlong - W), kb = Math.min(prof.km, x.kmAlong + W); return { a: onRoad(prof.km - ka, true), b: onRoad(prof.km - kb, true), st: x.st, baseKm: kb - ka }; }), dt.length && dt.every(d => d == null) ? 3000 : 9000); // Hinweg ganz ohne Antwort: nicht noch einmal voll warten
      selB.forEach((x, i) => { if (dB[i] != null) { Object.assign(x, candidate(x.st, bAt(x.kmAlong), dB[i], { eta: x.eta, kmAlong: x.kmAlong, offRoute: x.offRoute, rp: x.rp })); x.detourExact = true; x.detourDir = true; x.wrongSide = (x.offRoute || 0) < 0.4 && dB[i] > 8; } }); }
    back = { when: w2, wx: wxb || { pts: null, why: 'Wetterdaten nicht rechtzeitig verfügbar' }, cands: bc, reprice: (x, delayMin) => { const d = bAt(x.kmAlong); d.date = new Date(d.date.getTime() + delayMin * 60000); return candidate(x.st, d, x.detourKm, { eta: d.date, kmAlong: x.kmAlong, offRoute: x.offRoute, rp: x.rp, detourExact: x.detourExact, detourDir: x.detourDir, wrongSide: x.wrongSide, delayMin }); } };
  }
  const elevSrc = { name: ELEV_SRC, ok: false, info: 'nicht abrufbar – Planung ohne Höhenkorrektur' }, nl = later.length, elevSamples = await timed('Höhenprofil', 'Netz', held(elevP, ROAD_WAIT, e => res => { res.elevSamples = e; res.sources = res.sources.filter(s => s.name !== ELEV_SRC); }));
  if (main) sources.push(srcWx(wx));
  if (!elevSamples) sources.push(elevSrc);
  if (later.length > nl) { const end = elevSrc.info; elevSrc.info = 'antwortet verzögert – Planung vorerst ohne Höhenkorrektur, wird automatisch ergänzt'; elevP.then(e => { if (!e) { elevSrc.info = end; if (last?.sources?.includes(elevSrc)) renderSources(last); } }); }
  say('Ladeplan wird vorbereitet …'); const G = await regionsP, segOf = sr => (sr && G && Math.abs(sr.km - r.km) < Math.max(3, r.km * 0.02) ? roadSegments(sr.steps, prof, (la, lo) => countryAt(G, la, lo, 0)) : null); // nur, wenn es nachweislich dieselbe Route ist
  const segments = segOf(await held(stepsP, ROAD_WAIT, sr => { const x = segOf(sr); return x && (res => { res.segments = x; }); })); await breathe();
  return { gaps, late, reach, key, ...cnt, mode: 'route', pts, when, cands, sources, trip, routeKm: r.km, routeMin: r.min, coords: r.coords, altRoute: r.alt || null, prof, reprice, back, wx: wx || { pts: null, why: 'Wetterdaten nicht rechtzeitig verfügbar' }, later, elevSamples, segments, service: r.service };
}

document.querySelectorAll('[data-ic]').forEach(e => { e.innerHTML = CATS[e.dataset.ic]?.sym || ICO[e.dataset.ic] || ''; }); // 3.5: Vektorsymbole statt Emojis
// ---------- Darstellung ----------
// ---------- Infrastruktur & Ladekomfort (2.4) ----------
const cfMemo = new Map();
let cfMeta = null, cfErr = null;
const reqActive = () => S.comfortStrict && (S.comfortReq.t || S.comfortReq.f || S.comfortReq.s);
const needPoi = () => wants(S).length > 0 || !!(S.pref?.shops || S.pref?.food); // Wünsche, die Daten zur Umgebung brauchen
// Zeitpunkt für Öffnungszeiten: Ankunft an der Station (Strecke: ETA; Ort: Startzeit + Fahrzeit bei ≈ 50 km/h)
function whenFor(c, res) {
  if (c.eta) return c.eta;
  const t = res?.when || new Date(), km = c.roadKm ?? (c.dist != null ? c.dist * 1.3 : 0);
  return new Date(t.getTime() + km / 50 * 3600e3);
}
const ENV_T = new Date(2026, 0, 13, 12); // Zugangsprüfung: Welche Märkte am Platz welche Ladenzeiten haben, hängt nicht vom Zeitpunkt ab – je Station nur einmal auswerten, der Reiseplan fragt sehr oft
const cfOf = (c, res) => cfAt(c.st, whenFor(c, res));
function cfAt(st, w) {
  const R = S.comfortM, k = `${st.id}|${R}|${Math.floor(w / 6e4)}`;
  if (cfMemo.has(k)) return cfMemo.get(k);
  const recs = recsFor(st, R);
  const v = !recs ? null : recs.nodata ? { items: [], has: {}, wcIn: [], covered: null, nodata: true } : comfortOf(st, recs, R, w); // null = noch nicht geladen (unbekannt, nicht „keine“)
  if (v) cfMemo.set(k, v);
  return v;
}
function cfPass(c, res) {
  const cf = cfAt(c.st, ENV_T); if (!cf || cf.nodata) return null; // unbekannt ≠ „nicht vorhanden“; ob es ein Angebot gibt, hängt nicht von der Uhrzeit ab
  return (!S.comfortReq.t || toiletAny(cf)) && (!S.comfortReq.f || foodAny(cf)) && (!S.comfortReq.s || shopAny(cf));
}
// Welche Stationen Infrastruktur brauchen: Empfehlungen, die günstigsten 40 der Liste; bei aktivem Filter alle (max. 250 Kacheln)
const CF_TILE_CAP = 250;
let cfBusy = null;
async function enrichComfort(res) {
  if (cfBusy) { await cfBusy.catch(() => { }); if (res !== last) return; }
  const base = res.base || res.cands;
  const want = new Map();
  for (const r of res.recs || []) want.set(r.c.st.id, r.c.st);
  const priced = base.filter(c => c.offer && c.payOk !== false && USABLE(c)).sort((a, b) => a.cost.total - b.cost.total);
  for (const c of (needPoi() ? (res.mode === 'route' && !reqActive() ? priced : base) : priced.slice(0, 40))) want.set(c.st.id, c.st);
  const sts = [...want.values()];
  const n = tilesNeeded(sts, S.comfortM);
  if (!n) { if (!cfMeta) { try { cfMeta = await poiMeta(); } catch (e) { cfErr = e; } } return; }
  if (n > CF_TILE_CAP) { res.cfCapped = true; sts.splice(0, sts.length, ...sts.slice(0, Math.max(40, Math.floor(sts.length * CF_TILE_CAP / n)))); }
  const show = needPoi();
  cfBusy = ensureFor(sts, S.comfortM, (d, t) => { if (show && res === last) say(`Infrastruktur wird geladen … ${d}/${t} Kacheln`); });
  try { const r = await cfBusy; cfMeta = r.meta; cfErr = r.failed ? new Error(`${r.failed} Kacheln nicht ladbar`) : null; app.cfLoads++; if (r.added) cfMemo.clear(); }
  catch (e) { cfErr = e; }
  finally { cfBusy = null; }
  res.cfTried = true; if (res === last) finish(res, { fromComfort: true });
}
function comfortRec(res) {
  // 3.7.6: dieselben Voraussetzungen wie jede Empfehlung (Erreichbarkeit, Zahlungsweg, Leistung, Zugang, Zufahrt) – ein Komfortangebot hebt keine davon auf
  if (!res.recs?.length) return null;
  const pool = res.cands.filter(c => c.offer && RANKABLE(c.offer.status) && c.payOk !== false && c.useOk !== false && !c.unsure && !c.tooFar && !c.restricted && c.reachable !== false && !listedOnly(c.access) && !(res.wishInfo?.(c).gate?.k === 'unsure') && USABLE(c) && c.cost && (c.socArrive == null || c.socArrive >= 10));
  let scope = pool; const load = c => siteBurden(c, S.car, res.profile);
  const s1 = res.plan?.stops?.[0];
  if (s1) scope = pool.filter(c => Math.abs(c.kmAlong - s1.c.kmAlong) <= 60);
  if (!scope.length) return null;
  const cheapest = scope.reduce((a, b) => (b.cost.total < a.cost.total ? b : a));
  const good = scope.map(c => ({ c, cf: cfOf(c, res) })).filter(x => x.cf && comfortScore(x.cf) >= 4).sort((a, b) => load(a.c) - load(b.c))[0];
  if (!good) return null;
  // Der Mehraufwand gegenüber der Hauptempfehlung (Kosten, Ladezeit, Umwegfahrt) darf den Wert des Komforts nicht übersteigen: ein Wunschgewicht, bei mehreren aktivierten Wünschen deren Summe
  const ref = res.recs[0].c.cost ? res.recs[0].c : scope.reduce((a, b) => load(b) < load(a) ? b : a);
  if (!comfortWorth(good.c, ref, S.car, res.profile, WANT_EUR, wants(S).length)) return null;
  const extra = good.c.cost.total - cheapest.cost.total;
  return { c: good.c, cf: good.cf, extra, cheapest };
}
function cfShort(cf) {
  const p = [];
  const on = cf.onsite.filter(i => i.kat !== 'g' && i.kat !== 'd' && i.name).slice(0, 2);
  if (on.length) p.push(`am Standort: ${on.map(i => `${i.name}${i.state?.known ? (i.state.open ? ' (geöffnet)' : ' (geschlossen)') : ' (Öffnungszeiten unbekannt)'}`).join(', ')}`);
  const wc = [cf.has.t?.[0], cf.wcIn[0]].filter(Boolean).sort((a, b) => a.d - b.d)[0]; if (wc) p.push(`Toilette ${wc.d} m${wc.kat === 't' ? '' : ' (im Betrieb)'}`);
  const fo = [...(cf.has.c || []), ...(cf.has.r || []), ...(cf.has.s || [])].sort((a, b) => a.d - b.d);
  const open = fo.find(i => i.state?.known && i.state.open);
  if (open && !on.includes(open)) p.push(`nächste geöffnete Einkehr/Einkauf: ${open.name || open.art} ${open.d} m`);
  else if (!open && fo.length) p.push(fo.some(i => !i.state?.known) ? 'Öffnung der Einrichtungen teils unbekannt' : 'laut Öffnungszeiten nichts geöffnet');
  if (cf.covered) p.push('Ladeplatz überdacht');
  return p.join(' · ');
}

// 3.6 Gemeinsame Bewertung je Station: Favorit, Komfortwünsche und Zugang zur Ankunft – für Ortssuche und Reiseplan dieselbe Rechnung
const loadKm = () => hasFavs(prefSpec(S)) ? Math.max(S.corridorKm, FAV_CORRIDOR_KM) : S.corridorKm;
function wishUp(res) {
  const spec = prefSpec(S), W = wants(S), active = W.length > 0 || hasFavs(spec) || spec.avoid.length > 0, memo = new Map(); let unsure = false;
  res.cfOf = c => { const cf = cfOf(c, res); return cf?.nodata ? null : cf; };
  // 3.8.0: Umgebungsdaten treffen erst nach der Suche ein. Ist der Markt zur Ankunft belegt geschlossen, muss das vor Empfehlung und Reiseplan an der Station stehen, nicht nur in der Anzeige.
  for (const c of [...res.cands, ...(res.back?.cands || [])]) if (c.st.reg?.cust && c.gateAt && !c.gate?.shut) c.gate = c.gateAt(whenFor(c, res), c.kmAlong != null ? 0 : (c.cost || c.savedCost)?.minutes ?? 30);
  const pref = prefBonus(spec, { car: S.car, cf: res.cfOf });
  res.arriveAt = c => whenFor(c, res);
  const info = res.wishInfo = c => {
    const at = whenFor(c, res), k = `${c.st.id}|${Math.floor(at / 6e5)}`; let v = memo.get(k); if (v) return v;
    const full = c.avail?.kind === 'full' && occRelevant(c) ? FULL_EUR : c.avail?.outHint ? OUT_EUR : 0, cf = res.cfOf(c), soft = !c.gate || ['unk', 'unsure'].includes(c.gate.k), gate = soft && c.gateAt ? c.gateAt(at, (c.cost || c.savedCost)?.minutes ?? 30, cf) : c.gate || { k: 'unk', text: '' };
    const want = W.length ? wantOf(cf, S) : { eur: 0, parts: [] }, fav = hasFavs(spec) ? favOf(spec, c.st, cf) : [];
    memo.set(k, v = { gate, want, fav, lack: want.eur + full + (gate.k === 'unsure' ? (res.mode === 'route' ? UNSURE_STOP_EUR : UNSURE_EUR) : 0) }); return v;
  };
  for (const c of res.cands) if ((res.mode === 'route' ? c.gate : info(c).gate)?.k === 'unsure' || c.avail?.outHint || (c.avail?.kind === 'full' && occRelevant(c))) { unsure = true; break; }
  res.wish = active || unsure ? c => info(c).lack : null;
  res.wishRec = active || unsure ? { eur: c => info(c).lack - (pref?.(c) || 0), fav: c => info(c).fav.length > 0, risk: c => info(c).gate.k === 'unsure' ? info(c).gate.text : '', why: c => { const i = info(c); return [...i.fav.map(f => `★ ${f.text}`), ...i.want.parts.map(p => p.text).filter(Boolean)]; } } : null;
}
// Wünsche, Bewertungen oder Zugangsnotizen geändert: neu bewerten ohne neue Stationssuche
function rewish() {
  cfMemo.clear(); if (!last) return; if ($('#go').disabled) { dirty = true; return; }
  for (const r of new Set([last, ...(last.optSet?.all || last.optSet?.routes || [])])) for (const l of [r.base || r.cands, r.back?.cands || []]) for (const c of l) if (c.gateAt) c.gate = c.gateAt(whenFor(c, r), c.kmAlong != null ? 0 : (c.cost || c.savedCost)?.minutes ?? 30);
  for (const r of new Set([last, ...(last.optSet?.all || last.optSet?.routes || [])])) r._prices = null;
  app.softRun = app.runs + 1; finish(last); if (last.mode === 'route') laterAlts(); // softRun: Oberfläche bleibt, wo der Anwender ist
}
const termList = s => String(s || '').split(/[;,\n]/).map(x => x.trim()).filter(Boolean);
app.wish = {
  // Anbieter, Handelskette oder Gastronomie als Favorit ein-/ausschalten (feld: nets | shops | food)
  term(feld, name) { const el = $({ nets: '#prefNets', shops: '#prefShops', food: '#prefFood' }[feld]), l = termList(el.value), i = l.findIndex(x => x.toLowerCase() === name.toLowerCase()); if (i >= 0) l.splice(i, 1); else l.push(name); el.value = l.join('; '); el.dispatchEvent(new Event('change', { bubbles: true })); },
  stale: () => last?.mode === 'route' && loadKm() > (last.reach || S.corridorKm), // Favoriten abseits des bisherigen Korridors sind erst nach neuer Suche dabei
  has: (feld, name) => termList(S.pref?.[feld]).some(x => x.toLowerCase() === name.toLowerCase()),
  station(st) { const l = S.pref?.fav || []; S.pref = { ...S.pref, fav: isFav(S, st) ? l.filter(x => haversine(x, st) > 0.3) : [...l, { name: stTitle(st), lat: st.lat, lon: st.lon }].slice(-60) }; saveSettings(S); rewish(); },
  drop(lat, lon) { S.pref = { ...S.pref, fav: (S.pref?.fav || []).filter(x => Math.abs(x.lat - lat) > 1e-6 || Math.abs(x.lon - lon) > 1e-6) }; saveSettings(S); rewish(); },
  rate(key, v) { const r = { ...S.ratings }; if (r[key] === v) delete r[key]; else r[key] = v; S.ratings = r; saveSettings(S); rewish(); },
  note(st, oh) { const l = (S.siteNotes || []).filter(n => haversine(n, st) > NOTE_KM); S.siteNotes = oh ? [...l, { lat: st.lat, lon: st.lon, name: stTitle(st), oh, at: new Date().toISOString().slice(0, 10) }].slice(-200) : l; saveSettings(S); rewish(); },
  noteOf: st => (S.siteNotes || []).find(n => haversine(n, st) <= NOTE_KM) || null,
};

// Filter anwenden und (bei Strecken) vollständig planen – ohne Darstellung; gilt gleich für Haupt- und Alternativrouten
function prepare(res, { stage = null } = {}) {
  if (stage === 'rest') { planRest(res, S); res.costs = tripCosts(res, S); return; }
  res.base ||= res.cands; applyLive(res);
  // 3.5.1 Sammelpunkt vor Karte, Liste, Vergleich, Empfehlung und Reiseplan: ohne belegten Zugang kommt hier keine Station vorbei, gleich auf welchem Weg sie ins Ergebnis kam
  res.base = openOnly(res.base, S.profile.customerSites); res.cands = openOnly(res.cands, S.profile.customerSites); if (res.back) res.back.cands = openOnly(res.back.cands, S.profile.customerSites);
  if (!res.stamp) { res.stamp = priceStamp(); res.at = Date.now(); }
  if (catalog && !res.sources.some(x => /^(Tarifkatalog|Betreiber- und Vertragstarife)$/.test(x.name))) { const v = Object.values(catalog.status || {}), ab = v.filter(x => x.ok === false).length; res.sources.push({ name: 'Betreiber- und Vertragstarife', ok: true, info: catalog.statusAt ? `${v.length} Tarife mit den offiziellen Tarifseiten abgeglichen am ${new Date(catalog.statusAt).toLocaleString('de-DE')}${ab ? `, davon ${ab} abweichend und deshalb nicht verwendet` : ''}${feedNote('tariffs', catalog.statusAt)}; übrige Tarife mit Prüfdatum je Preis` : 'Abgleich mit den Tarifseiten derzeit nicht verfügbar – Prüfdatum je Preis beachten' }); }
  if (!catalog && !res.sources.some(x => x.name === 'Tarifkatalog')) res.sources.push({ name: 'Tarifkatalog', ok: false, info: 'nicht geladen – Betreiber- und Vertragspreise (z. B. Neogy, Wien Energie, eigene Ladekarten) fehlen in dieser Suche; bitte erneut suchen' });
  res.cfHidden = 0; res.cfLoad = 0; // cfLoad: Angaben zur Umgebung noch nicht geladen (ungeprüft, nicht „ohne WC“)
  res.amen = c => { const cf = cfAt(c.st, ENV_T); return cf && !cf.nodata ? { t: toiletAny(cf), f: foodAny(cf), s: shopAny(cf), shop: S.comfortReq.s } : null; };
  wishUp(res);
  if (reqActive() && !res.isAlt) {
    res.cands = res.base.filter(c => { const p = cfPass(c, res); if (p === null) { res.cfHidden++; if (!cfAt(c.st, ENV_T)) res.cfLoad++; } return p === true; });
  } else res.cands = res.base;
  res.wishHidden = res.base.length - res.cands.length;
  // 2.7: Schnellfilter „nur Tesla Supercharger“ / „nur bestätigtes Kartenterminal“ (ohne neue Abfrage)
  res.xHidden = 0;
  const mineOnly = S.tariffMode === 'mine';
  if (S.filt.sc || S.filt.term || S.filt.grey || mineOnly) { const n0 = res.cands.length; res.cands = res.cands.filter(c => (!S.filt.grey || c.offer || (c.saved && S.trip?.saved !== false)) && (!S.filt.sc || isSC(c.st)) && (!S.filt.term || termOf(c).confirmed) && (!mineOnly || c.offers.some(o => o.mine && o.kind === 'contract'))); res.xHidden = n0 - res.cands.length; }
  if (res.mode === 'route') { res.skip = skip; if (stage === 'main') planMain(res, S); else planRoute(res, S); res.tolls = res.prof ? tollsFor(res, S, { ...fxAuto, ...S.fx }, parseToll) : null; res.costs = tripCosts(res, S); }
  else res.plan = null;
}
// 3.1: Erstes Streckenergebnis in Schritten – Hauptplan sofort sichtbar, danach Vergleich der Ziele, Texte, zuletzt Karte und Listen. Dazwischen bleibt die Oberfläche bedienbar.
// 3.4.7: Für „Reisekomfort“ Toiletten/Gastronomie der Schnellladeparks laden – parallel zur Umwegmessung, höchstens 2 s; was fehlt, bleibt unbekannt (neutral)
// 3.6: dasselbe für Komfortwünsche und Favoriten aus Handel/Gastronomie – dann für alle vorausgewählten Stationen (höchstens 3 s)
function preloadWish(list, ms = 3000) {
  if (!needPoi() || !list.length) return null;
  return Promise.race([ensureFor(list.map(c => c.st), S.comfortM).then(r => { cfMeta = r.meta; if (r.added) cfMemo.clear(); }), new Promise(ok => setTimeout(ok, ms))]).catch(() => { });
}
function preloadComfort(cands, km, sel = cands) {
  if (needPoi()) return preloadWish([...new Set([...sel, ...cands.filter(c => c.cur === 'dc' && isPark(c)).slice(0, 120)])]);
  if (effMode(S.car, km) !== 'comfort') return null;
  const sts = cands.filter(c => c.cur === 'dc' && isPark(c)).slice(0, 120).map(c => c.st); if (!sts.length) return null;
  return Promise.race([ensureFor(sts, S.comfortM).then(r => { cfMeta = r.meta; if (r.added) cfMemo.clear(); }), new Promise(ok => setTimeout(ok, 2000))]).catch(() => { });
}
// 3.7.9: Belegung und Störungen (Deutschland) laufen nach der Anzeige: zuerst die empfohlenen Stationen, dann das Gebiet. Neu gerechnet wird nur, wenn sich ein Zustand ändert –
// ohne erneuten Stationsabruf, Ansicht und Karte bleiben stehen. Fahrten ab dem nächsten Tag fragen nichts ab (keine Prognose möglich).
const liveSoon = res => { const t = res.when ? new Date(res.when).getTime() : Date.now(); return t - Date.now() < 12 * 36e5 && Date.now() - t < 36e5; };
const avSig = c => { const a = c.avail; return a ? `${a.kind}|${!!a.outHint}|${a.free}|${a.busy}|${a.down}|${a.unknown}` : ''; };
function applyLive(res) {
  let ch = false; const now = Date.now(), set = (c, av) => { ch ||= avSig({ avail: av }) !== avSig(c); c.avail = av; res._prices = null; /* gemerkte Kopien je Ankunftszeit neu bilden, sonst fehlt dort der Zustand */ };
  // Bleibt die Seite länger offen, altert die Meldung mit: Belegung und Störung gelten dann nicht mehr als aktuell
  const aged = a => a?.at && (a.live || a.kind === 'down') && now - new Date(a.at) > (a.src === 'OCM' ? STATUS_MAX_MIN : LIVE_MAX_MIN) * 6e4, soon = liveSoon(res);
  for (const c of new Set([...(res.base || []), ...(res.cands || [])])) {
    const s = soon ? liveOf(c.st) : null, at = c.eta || c.when;
    if (!s || (c.st.status?.src === 'bw' && JSON.stringify(c.st.status) === JSON.stringify(s))) { if (aged(c.avail)) set(c, availAt(c.st, c.cur, at)); continue; }
    const av = availAt({ ...c.st, status: s }, c.cur, at); if (av.kind === 'unk' && !av.outHint && c.avail && (c.avail.kind !== 'unk' || c.avail.outHint) && c.st.status?.src !== 'bw' && !aged(c.avail)) continue; // vorhandene Aussage nie durch „unbekannt“ ersetzen
    c.st.status = s; set(c, av);
  }
  return ch;
}
let liveSeq = 0, liveAuto = false, liveRound = 0; // höchstens 12 selbst ausgelöste Nachrechnungen (z. B. gestörter Reisestopp → anderer Stopp → dessen Zustand)
// Anzeige mit neuem Zustand: Ansicht und Karte bleiben, Empfehlungen und Leitfragen folgen
const liveShow = res => { res._mapKey = null; liveAuto = true; finish(res, { fromComfort: true }); if (last === res) renderSummary(res, { keepCode: true }); };
async function queueLive(res) {
  liveRound = liveAuto ? liveRound + 1 : 0; liveAuto = false; if (!liveSoon(res) || liveRound > 12) return; const my = ++liveSeq, ok = () => my === liveSeq && last === res && !$('#go').disabled, wait = ms => new Promise(f => setTimeout(f, ms));
  let applied = false; const show = async () => { for (let i = 0; i < 40 && my === liveSeq && last === res && $('#go').disabled; i++) await wait(250); if (!ok() || !applied) return false; liveShow(res); return true; };
  const all = (res.base || res.cands).filter(c => hasLive(c.st)); if (!all.length) return; const recs = needPoints([...new Set([...res.recs.map(r => r.c.st), ...(res.plan?.stops || []).map(s => s.c.st)])]).slice(0, 12), D = c => c.dist ?? 1e9;
  const cells = () => res.mode === 'route' ? [] : needCells([...all].sort((a, b) => D(a) - D(b)).map(c => c.st)); if (!recs.length && !cells().length) return;
  if (res.live?.state !== 'ok') res.live = { state: 'load' }; document.dispatchEvent(new CustomEvent('cc:live'));
  const done = r => { applied = applyLive(res); res.live = { state: r.ok ? 'ok' : 'err' }; const x = res.sources.find(s => s.name.startsWith('Belegung Deutschland')) || (res.sources.push({ name: 'Belegung Deutschland: ' + LIVE_SOURCE, url: 'https://mobidata-bw.de/dataset/e-ladesaulen' }), res.sources.at(-1)); const n = all.filter(c => c.st.status?.src === 'bw').length; x.ok = !!r.ok; x.info = r.ok ? `Zustandsmeldungen der Betreiber für ${n} von ${all.length} Stationen, Abruf ${new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}` : 'derzeit nicht erreichbar – Belegung unbekannt, bedeutet nicht „defekt“'; };
  await wait(50); let r = await loadLive(recs.map(pointQuery)); if (my !== liveSeq || last !== res) return; if (recs.length) { done(r); if (await show()) return; } // show() ruft finish() und damit den nächsten Schritt auf
  for (let n = 0; n < 12; n++) { // nächste Felder zuerst; spätestens alle 3 s erscheint, was schon da ist – ein langsames Feld hält die übrigen nicht auf
    const rest = cells().slice(0, 6); if (!rest.length) break; r = await Promise.race([loadLive(rest.map(cellQuery)), wait(3000)]); if (my !== liveSeq || last !== res) return;
    if (r || applyLive(res)) { done(r || { ok: 1 }); if (!r) applied = true; if (await show()) return; } if (r && !r.ok) break;
  }
  if (ok()) { renderSources(res); document.dispatchEvent(new CustomEvent('cc:live')); }
}
// Geöffnete Station ohne Zustand (z. B. in der Streckenliste): einmal gezielt nachfragen
document.addEventListener('cc:detail', async e => {
  const res = last, c = res && liveSoon(res) && (res.base || res.cands).find(x => x.st.id === e.detail); if (!c || !needPoints([c.st]).length) return;
  await loadLive([pointQuery(c.st)]); if (last !== res || $('#go').disabled || !applyLive(res)) return; liveShow(res);
});
async function finishStaged(res, alive = () => true) {
  const on = () => alive() || (res.partial = false); // überholt oder abgebrochen: kein halbfertiger Zustand
  let t = performance.now(); prepare(res, { stage: 'main' }); await breathe(0); if (!on()) return; showRoute(res); last = res; res.partial = true; renderTrip(res);
  mark('Hauptplan', 'Rechnen', t); perf.first = Math.round(performance.now() - perf.t0); $('#trip').scrollIntoView({ behavior: 'smooth', block: 'start' }); document.dispatchEvent(new CustomEvent('cc:early'));
  await breathe(0); if (!on()) return; t = performance.now();
  prepare(res, { stage: 'rest' }); await breathe(0); if (!on()) return; res.partial = false; res._rerun = true; finish(res, { planned: true, staged: true }); mark('Vergleich und Texte', 'Rechnen', t);
}
const showRoute = res => { if (document.body.dataset.view !== res.mode) { document.body.dataset.view = res.mode; document.querySelectorAll('details.sec').forEach(d => { d.open = res.mode !== 'route'; }); } }; // Strecke: Reiseplan zuerst, Einzelheiten aufklappbar
let lateSeq = 0;
function finish(res, { fromComfort = false, planned = false, staged = false } = {}) {
  if (!planned) prepare(res);
  showRoute(res);
  if (res.plan) {
    const n = res.plan.stops.length;
    const recs = res.plan.stops.slice(0, 3).map((p, i) => ({ key: 'plan' + i, label: n > 1 ? `Ladestopp ${i + 1} von ${n}` : 'Strategischer Ladestopp', c: p.c, E: p.E, cost: p.cost, arr: p.arrivePct, dep: p.departPct,
      why: `km ${Math.round(p.c.kmAlong)}: Ankunft ≈ ${Math.round(p.arrivePct)} %, ${Math.round(p.E)} kWh laden bis ≈ ${Math.round(p.departPct)} % – ${i === n - 1 ? 'reicht bis zum Ziel mit ' + (S.car.targetPct ?? S.car.reservePct) + ' %' : 'reicht bis zum nächsten Stopp'}. Auswahl nach Ladeprofil „${OPT_MODES[res.profile || 'balanced'].label}“.` }));
    const s1 = res.plan.stops[0];
    if (s1) {
      const used = new Set(recs.map(r => r.c.st.id));
      // 2.12: Alternativen nur mit realistischem Umweg (≤ 20 km hin und zurück bzw. nicht mehr als Stopp 1 + 10 km) und denselben Anforderungen wie Empfehlungen
      const maxDet = Math.max(20, (s1.c.detourKm || 0) + 10);
      const win = res.cands.filter(c => !skip.has(c.st.id) && c.offer && RANKABLE(c.offer.status) && c.payOk !== false && c.useOk !== false && !c.unsure && USABLE(c) && (c.detourKm || 0) <= maxDet && Math.abs(c.kmAlong - s1.c.kmAlong) <= 60 && !used.has(c.st.id) && (c.socArrive == null || c.socArrive >= 10)); // nur erreichbar mit ≥ 10 % Ankunft
      const per = c => c.cost.total;
      const cheap = [...win].sort((a, b) => per(a) - per(b))[0];
      if (cheap && recs.length < 5) { used.add(cheap.st.id); recs.push({ key: 'alt', label: 'Alternative zu Stopp 1 (±60 km)', c: cheap, why: `Günstigster Lader im Umfeld von Stopp 1 (km ${Math.round(cheap.kmAlong)}); Vergleichsbasis ${S.car.energyKWh} kWh.` }); }
      const backup = win.filter(c => !used.has(c.st.id) && c.st.op !== s1.c.st.op).sort((a, b) => !!a.avail?.outHint - !!b.avail?.outHint || haversine(a.st, s1.c.st) - haversine(b.st, s1.c.st))[0];
      if (backup && recs.length < 5) recs.push({ key: 'backup', label: 'Ersatzlader für Stopp 1', c: backup, why: `Anderer Betreiber, ${haversine(backup.st, s1.c.st).toFixed(1).replace('.', ',')} km von Stopp 1 – falls dort belegt/defekt.` });
    }
    res.recs = withFullAlt(annotateRecs(recs), res.cands.filter(c => c.offer && RANKABLE(c.offer.status) && c.payOk !== false && (c.socArrive == null || c.socArrive >= 10)));
  } else {
    res.recs = recommend(res.cands, { mode: res.mode, routeKm: res.routeKm, car: S.car, profile: res.profile = placeProfile(S.car), amen: res.amen, wish: res.wishRec });
    // 3.8.1: Gibt es vor Ort gar keinen aktuellen Preis, wird mit dem gekennzeichneten gespeicherten Preis empfohlen statt gar nicht (Einstellung wie bei der Planung)
    if (!res.recs.length && res.mode !== 'route' && S.trip?.saved !== false) {
      const old = res.cands.filter(c => !c.offer && c.saved && !c.saved.last && c.savedCost).map(c => ({ ...c, offer: c.saved, cost: c.savedCost, payOk: true, useOk: true }));
      res.recs = recommend(old, { mode: res.mode, car: S.car, profile: res.profile, amen: res.amen, wish: res.wishRec });
      for (const r of res.recs) { r.why = `Kein aktueller Preis verfügbar. Gerechnet wird mit dem gespeicherten Preis vom ${new Date(r.c.offer.fetched).toLocaleDateString('de-DE')} – vor dem Laden in der App prüfen. ${r.why || ''}`.trim(); }
    }
  }
  // Komfort-Empfehlung: günstigster Lader mit Toilette + (geöffneter) Verpflegung/Einkauf, Mehrkosten ggü. günstigster Option
  const cr = comfortRec(res);
  if (cr) {
    const ex = cr.extra < 0.005 ? 'keine Mehrkosten – zugleich die günstigste Option' : `Mehrkosten ≈ ${eur(cr.extra)} € gegenüber der günstigsten Option (${esc(stTitle(cr.cheapest.st))}, ${eur(cr.cheapest.cost.total)} €) für ${S.car.energyKWh} kWh`;
    const txt = `Im Umkreis von ${S.comfortM} m: ${cfShort(cr.cf)}. ${ex}.`;
    const hit = res.recs.find(r => r.c.st.id === cr.c.st.id);
    if (hit) hit.why += ` Zugleich Komfortstopp: ${txt}`;
    else res.recs.push({ key: 'comfort', label: 'Komfortstopp (Toilette & Verpflegung)', c: cr.c, why: txt });
    res.comfort = cr;
  } else res.comfort = null;
  // Nachladen der Infrastruktur ist keine neue Suche: Zähler bleibt, Karte springt nicht, Marker nur neu bei geänderter Auswahl
  const recKey = r => r.recs.map(x => x.c.st.id).join('|') + '#' + r.cands.length;
  const mapSame = fromComfort && res._mapKey === recKey(res);
  last = res; if (!fromComfort) app.runs++;
  app.result = canonicalResult(res, S, { runId: app.runs, advice: stopAdvice(res, S) });
  if (!fromComfort) renderSummary(res); else if (sumSel) showFacts(sumSel);
  renderTrip(res);
  renderRecs(res);
  const late = [() => renderVerdict(res), () => { if (!mapSame) { const t = performance.now(); renderMap(res, { noFit: fromComfort || res.still }); if (staged) mark('Karte', 'Anzeige', t); } }, () => renderAll(res), () => renderSources(res)], ls = ++lateSeq;
  if (res.mode === 'route') { const run = () => { if (ls !== lateSeq || last !== res) return; const f = late.shift(); if (f) { f(); setTimeout(run, 0); } else { app.lateRuns = (app.lateRuns || 0) + 1; if (perf.steps.length) { perf.all ??= Math.round(performance.now() - perf.t0); renderPerf(); if (perf.block > 600) lowFx(); } } }; setTimeout(run, 0); } else late.forEach(f => f());
  res._mapKey = recKey(res);
  if (!res._rerun && !res.viewport) (res.mode === 'route' ? $('#trip') : $('#status')).scrollIntoView({ behavior: 'smooth', block: 'start' });
  res._rerun = true; queueLive(res); heal(res);
  if (!fromComfort) enrichComfort(res);
  // Nachgeladene Infrastruktur überschreibt nie eine Fehlermeldung einer späteren (fehlgeschlagenen) Suche
  if (fromComfort && ($('#status').classList.contains('err') || $('#go').disabled)) return;
  if (reqActive() && res.cfHidden && cfBusy) return say(`Komfortfilter aktiv · Infrastruktur wird geladen …`);
  const priced = priceStats(res.cands);
  if (res.viewport) return say(`${res.cands.length} Stationen im Kartenausschnitt · ${priced} · ${res.recs.length} Empfehlungen · berechnet ${new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} · Entfernungen ab ${res.origin.short}`);
  say(`${res.cands.length} Stationen${reqActive() ? ` (Komfortfilter: ${res.base.length - res.cands.length} ausgeblendet${res.cfHidden ? `, davon ${res.cfHidden} ohne geladene Infrastrukturdaten` : ''})` : ''} · ${priced} · ${res.recs.length} Empfehlungen · berechnet ${new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}`);
}

// 2.13.1: Startpunkt der Berechnung auf die Kartenmitte verlegen (Angebot bei weit entferntem Kartenausschnitt)
document.addEventListener('click', e => {
  if (e.target?.id !== 'vpRebase' || !last?.farFrom || $('#go').disabled) return;
  const { mid } = last.farFrom; setFieldValue($('#place'), `${mid.lat.toFixed(5)}, ${mid.lon.toFixed(5)}`);
  if (mode !== 'place') $('.seg button[data-mode=place]')?.click();
  $('#search').requestSubmit();
});
// 2.14: Energiebilanz und Reisekosten (Hin, optional Rück) – alle Annahmen sichtbar und in Einstellungen änderbar
function planTable(p, title, when) {
  const e = p.energy, cap = S.car.capacityKWh, pc = { ok: 'bestätigt', hint: 'unverbindlich', cap: 'Obergrenze', own: 'eigene Ablesung', old: 'gespeicherter Preis', unk: 'Annahme – Preis unbekannt' };
  const rows = p.stops.map((s, i) => `<tr><td>${i + 1}</td><td>km ${Math.round(s.c.kmAlong)}${s.c.detourKm ? ` (+${eur(s.c.detourKm, 1)} km${s.c.detourDir ? '' : ', Richtung ungeprüft'})` : ''}${s.c.wrongSide ? ' ⚠ Gegenrichtung?' : ''}<br><span class="small">${esc(stTitle(s.c.st))} · ${esc(s.c.st.cc || '')}</span></td><td>${Math.round(s.arrivePct)} → ${Math.round(s.departPct)} %</td><td>${eur(s.E, 1)} / ${eur(s.cost.bought, 1)}</td><td>${Math.round(s.cost.minutes)} min</td><td>${eur(s.cost.total)} €<br><span class="small">${eur(s.c.offer.energyHi ?? s.c.offer.energy)} €/kWh · ${pc[priceClass(s.c.offer)] || ''}</span></td></tr>`).join('');
  return `<details class="ebal"><summary><b>${esc(title)}</b>${when ? ' · ' + esc(new Date(when).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })) : ''} · ${p.stops.length} Stopp(s) · ${eur(p.total || 0)} €${p.mode ? ' · ' + esc(p.mode) : ''}${p.infeasible ? ` · <b>kein lückenloser Plan${p.mode === 'Nur bestätigte Preise' ? ' mit ausschließlich bestätigten Preisen – andere Optimierung wählen' : ''}</b>` : ''}${p.alt ? ' · ' + esc(p.alt) : ''}</summary>
    <table class="jag"><tr><th>#</th><th>Lader</th><th>Akku an → ab</th><th>kWh Akku / bezahlt</th><th>Ladezeit</th><th>Kosten</th></tr>${rows}</table>
    <p class="small">Energie: Fahrt ${eur(e.tractionKWh, 1)} kWh (${eur(e.routeKm, 0)} km + ${eur(e.detourKm, 1)} km Umwege × ${eur(e.consPer100, 1)} kWh/100 km) = Start ${eur(e.startKWh, 1)} kWh − Ankunft ${e.endKWh != null ? eur(e.endKWh, 1) + ' kWh (' + Math.round(e.endKWh / cap * 100) + ' %)' : '–'} + geladen ${eur(e.chargedKWh, 1)} kWh. Bezahlt ${eur(e.paidKWh, 1)} kWh inkl. ${eur(e.lossKWh, 1)} kWh Ladeverlust und ${eur(e.precondKWh, 1)} kWh Vorkonditionierung.</p></details>`;
}
function energyHtml(res) {
  const c = S.car, cons = res.plan.energy.consPer100;
  let h = `<div class="energy">` + planTable(res.plan, 'Hinfahrt', res.when);
  if (res.cmp) { const hm = m => { const t = Math.round(m); return `${Math.floor(t / 60)} h ${String(t % 60).padStart(2, '0')}`; };
    h += `<details class="ebal"><summary><b>Optimierungsziele im Vergleich</b>${res.back ? ' (hin und zurück)' : ''} – gleiche Stationen, Preise und Annahmen</summary><table class="jag"><tr><th>Ziel</th><th>Kosten</th><th>Fahrzeit / Ladezeit</th><th>Stopps</th><th>+km</th><th>€ je Std. länger</th><th>bestätigt</th><th>Zufahrt ungeprüft</th></tr>${res.cmp.map(x => x.feasible ? `<tr${x.mode === (S.car.optMode || 'balanced') ? ' style="font-weight:600"' : ''}><td>${esc(x.label)}</td><td>${eur(x.cost)} €</td><td>${hm(x.driveMin)} / ${hm(x.chargeMin)}</td><td>${x.stops}</td><td>${eur(x.detourKm, 1)}</td><td>${x.perHour == null ? '–' : x.perHour < 0 ? 'langsamer und teurer' : eur(x.perHour) + ' €'}</td><td>${Math.round(x.confirmedShare * 100)} %</td><td>${x.unchecked}${x.wrongSide ? ` (⚠ ${x.wrongSide} Gegenrichtung?)` : ''}</td></tr>` : `<tr><td>${esc(x.label)}</td><td colspan="7">kein lückenloser Plan</td></tr>`).join('')}</table>${res.balNote ? `<p class="small"><b>Hinweis:</b> ${esc(res.balNote)}</p>` : ''}${res.cmp.filter(x => x.feasible && x.accessGap?.length).map(x => `<p class="small pay warn"><b>⚠ ${esc(x.label)}:</b> lückenlos nur mit Station(en) mit widersprüchlichem Zugang (${esc([...new Set(x.accessGap)].join(', '))}) – ohne sie kein erreichbarer Ersatz. Zugang vor der Fahrt prüfen oder Reserve/Startakku erhöhen.</p>`).join('')}${res.tradeoff ? `<p class="small"><b>Zeit-Kosten-Kompromiss:</b> ${esc(res.tradeoff)}</p>` : ''}<p class="small">„€ je Std. länger“: Ersparnis gegenüber dem schnellsten Plan je zusätzlicher Stunde (Fahrt inkl. Umwege + Laden + ${10} min je Stopp). „bestätigt“: Anteil der bezahlten kWh mit bestätigtem Preis; übrige Preise unverbindlich, Obergrenze. Energiebilanz je Plan wie oben (Fahrenergie = Start − Ankunft + geladen).</p></details>`; }
  if (res.planPot) h += `<p class="small">Potenziell günstiger: ${res.planPot.stops.length} Stopp(s) ≈ ${eur(res.planPot.total)} € (${eur(res.plan.total - res.planPot.total)} € weniger) über ${res.planPot.stops.map(s => esc(stTitle(s.c.st)) + ' km ' + Math.round(s.c.kmAlong)).join(', ')} – stützt sich auf unverbindliche Preise; der Plan oben bevorzugt bestätigte Preise.</p>`;
  if (res.backPlan) h += planTable(res.backPlan, 'Rückfahrt', res.back?.when);
  const rt = res.rtSum;
  if (rt) h += `<p><b>Hin und zurück:</b> unterwegs ${eur(rt.enRoute)} € für ${eur(rt.paidEnRouteKWh, 1)} kWh · Nachladen am Aufenthaltsort ${eur(rt.dest.kWh, 1)} kWh in den Akku (${eur(rt.dest.paidKWh, 1)} kWh bezahlt${rt.dest.destKm ? ', inkl. ' + rt.dest.destKm + ' km vor Ort' : ''}) ${rt.dest.cost != null ? '= ' + eur(rt.dest.cost) + ' €' : '– Preis unbekannt (Einstellungen)'} · Akku zu Hause wieder auf Ausgangsstand: ${eur(rt.home.kWh, 1)} kWh ${rt.home.cost != null ? '= ' + eur(rt.home.cost) + ' €' : '– Hauspreis unbekannt'} · <b>vergleichbare Gesamtkosten ${rt.total != null ? '≈ ' + eur(rt.total) + ' €' : 'nicht vollständig (fehlende Preise), bekannt ≈ ' + eur(rt.totalKnown) + ' €'}</b></p>`;
  h += `<p class="small">Annahmen (änderbar): nutzbare Kapazität ${eur(c.capacityKWh, 1)} kWh (${esc(CAP_NOTE)}) · Verbrauch ${eur(c.consumption, 1)} kWh/100 km${c.tempC != null ? ` × Temperaturfaktor ${eur(tempF(c.tempC), 2)} (${c.tempC} °C${c.tempAuto ? res.wxInfo?.state === 'ok' ? ', Vorhersage im Mittel' : ', Annahme Jahreszeit' : ''}) = ${eur(cons, 1)}` : ' (ohne Temperaturangabe)'}${res.wxInfo ? ` · Verbrauch mit Wetter: ${esc(wxDetail(res.wxInfo))}` : ''} · Ladeverlust DC ${eur(lossFor(c, 'dc'), 1)} % / AC ${eur(lossFor(c, 'ac'), 1)} % · Vorkonditionierung ${eur(c.precondKWh, 1)} kWh je DC-Stopp unter 10 °C · Ladekurve generisch (SoC-abhängig) · Mindest-Akku an Stopps ${c.minStopPct ?? 10} %, Ziel ${c.targetPct ?? c.reservePct} %, max. ${c.maxChargePct ?? 90} % (bis 100 %, wenn das einen Stopp spart) · ${res.elev ? `Höhenprofil (AWS Terrain Tiles, über 5 km geglättet): hin +${Math.round(res.elev.up)} m / −${Math.round(res.elev.down)} m = ${eur(res.elev.net, 1)} kWh${res.elevBack ? `, zurück ${eur(res.elevBack.net, 1)} kWh` : ''} bei ${c.massKg ?? 1900} kg und ${c.regenPct ?? 60} % Rekuperation (Annahmen)` : 'Höhenprofil nicht verfügbar – ohne Höhenkorrektur'} · Autobahnseite/Fahrtrichtung an Rastanlagen nicht belegt (Umweg je Station über Straßenroute).</p></div>`;
  return h;
}
const noticeHtml = res => app.notices(res).filter(x => !x.html).map(x => `<p class="small" data-nt="${x.act}">${esc(x.text)} <button type="button" class="link" data-notice="${x.act}">${esc(x.label)}</button></p>`).join('');
$('#verdict').addEventListener('click', e => { const b = e.target.closest('[data-notice]'); if (b) app.notice(b.dataset.notice); });
document.addEventListener('cc:notice', () => { if (last) renderVerdict(last); });
function renderVerdict(res) {
  const v = $('#verdict'); v.hidden = false; v.className = '';
  const bad = res.sources.filter(s => !s.ok);
  if (!res.cands.length && bad.length) { v.className = 'warn'; v.innerHTML = `<b>Keine Stationen gefunden</b>${bad.map(s => esc(s.name) + ': ' + esc(s.info)).join(' · ')}${noticeHtml(res)}${coverageSummary(res)}`; return; }
  const t = res.trip;
  const pct = x => `${Math.round(x)} %`;
  if (res.mode === 'route') {
    const head = `${Math.round(res.routeKm)} km · ca. ${Math.floor(res.routeMin / 60)} h ${Math.round(res.routeMin % 60)} min Fahrzeit`;
    if (!t) v.innerHTML = `<b>${esc(head)}</b>Ohne Akkustand keine Reichweitenaussage – Empfehlungen als Szenario für ${S.car.energyKWh} kWh. Akkustand unter „Filter &amp; Fahrzeug“ eintragen.`;
    else if (t.noStop) v.innerHTML = `<b>Kein Ladestopp nötig</b>${esc(head)}. Szenario: Ankunft mit ≈ ${pct(t.arrivePct)} (Reserve ${S.car.reservePct} %, ${eur(t.cons * 100, 1)} kWh/100 km${S.car.tempC != null ? ', ' + S.car.tempC + ' °C' : ''}). Keine Garantie – Verbrauch hängt von Tempo, Wetter und Zuladung ab. Die Optionen unten sind nur für Laden am Ziel.`;
    else {
      v.className = 'warn'; const p = res.plan;
      v.innerHTML = `<b>${p && !p.infeasible ? p.stops.length + ' Ladestopp' + (p.stops.length > 1 ? 's' : '') + ' empfohlen' : 'Ladestopp nötig'}</b>${esc(head)}. Szenario: ohne Laden ${t.arrivePct < 0 ? 'reicht der Akku nicht bis zum Ziel' : 'Ankunft mit ≈ ' + pct(t.arrivePct)}; mindestens ${eur(t.chargeNeeded, 0)} kWh nachladen für Ankunft mit ${S.car.targetPct ?? S.car.reservePct} %.` +
        (p && !p.infeasible ? ` Ladeplan: ${p.stops.map(s => 'km ' + Math.round(s.c.kmAlong) + ' (' + Math.round(s.E) + ' kWh)').join(', ')} · Ladekosten gesamt ≈ ${eur(p.total)} € · Ankunft ≈ ${pct(p.arrivePct)}. Keine Reichweitengarantie.` : p ? ` <br>Kein lückenloser Plan mit belastbaren Preisen ab km ${Math.round(p.atKm ?? 0)} – dort Preise recherchieren oder Lader ohne Preis prüfen.` : '');
    }
  } else {
    const n = res.cands.length;
    if (res.viewport) v.innerHTML = `<b>Kartenausschnitt · Startpunkt ${esc(res.origin.short)}</b>${n} Stationen im sichtbaren Ausschnitt (${filterText(S.car)}). Entfernung, Mehrweg und Kosten gelten ab ${esc(res.origin.short)} – nicht ab der Kartenmitte. Vergleich für ${S.car.energyKWh} kWh nutzbare Energie.` + (res.farFrom ? `<div class="farbox">⚠ Der Kartenausschnitt liegt ≈ ${res.farFrom.km} km von ${esc(res.origin.short)} entfernt. Ladeempfehlungen mit so weiter Anfahrt sind nicht sinnvoll und werden nicht berechnet.<br><button type="button" id="vpRebase" class="primary">Startpunkt auf Kartenmitte setzen</button></div>` : '');
    else v.innerHTML = `<b>${esc(res.where.short)}</b>${n} Stationen im Umkreis von ${S.car.radiusKm} km (${filterText(S.car)}). Vergleich für ${S.car.energyKWh} kWh nutzbare Energie inkl. Hin- und Rückweg${S.car.lossPct ? ', ' + S.car.lossPct + ' % Ladeverlust' : ''}.`;
    if (S.car.energyKWh > chargeable(S.car) + 0.5) v.innerHTML += ` <br><b>${eur(S.car.energyKWh, 0)} kWh ist deine Vergleichsmenge</b>, in dein Fahrzeug passen höchstens ${eur(chargeable(S.car), 1)} kWh.`;
    if (!res.recs.length) { v.className = 'warn'; v.innerHTML += ' <br>Keine Station mit aktuellem, belastbarem Preis gefunden – Preise unten recherchieren oder vor Ort erfassen.'; }
  }
  if (res.mode === 'route' && res.plan) v.innerHTML += energyHtml(res);
  v.innerHTML += noticeHtml(res) + coverageSummary(res) + statusSummary(res) + comfortSummary(res);
}
// Älterer OSM-Datenbestand (vor 2.6) ohne Adressen, Websites, Prüfdaten und Zahlungs-Tags – transparent kennzeichnen
const cfLegacy = () => !!cfMeta && !(cfMeta.schema >= 3);
const CF_LEGACY = 'Adressen, Websites, Prüfdaten und OSM-Zahlungsangaben sind im aktuellen Infrastruktur-Datenbestand noch nicht enthalten – sie werden mit der nächsten wöchentlichen Datenaufbereitung ergänzt.';
// Eindeutig identifizierter Supercharger: Kilowatt-Index-Standort oder Tesla-Betreiber mit DC-Ladepunkten (Destination Charger sind AC)
// isSC: siehe core.js (2.13.2: zentral, mit Regressionstest tests/tesla213.test.mjs)
// Kartenterminal: über alle Angebote der Station (positiver Nachweis genügt bei einem Angebot)
function termOf(c) {
  const list = c.offers.length ? c.offers : [null];
  return list.map(o => terminalInfo(o, c.st)).sort((a, b) => b.confirmed - a.confirmed || (b.cls === 'browser') - (a.cls === 'browser'))[0];
}
// 2.7: Abdeckung verständlich unterscheiden – ausgefiltert, Preis unbekannt, nur ergänzend erfasst, Filter unbestätigt
function coverageSummary(res) {
  const b = res.base || res.cands, noPrice = b.filter(c => !c.offer).length, sup = b.filter(c => c.st.supplement).length, uns = b.filter(c => c.unsure).length;
  const parts = [];
  if (res.filteredOut) parts.push(`${res.filteredOut} weitere Station${res.filteredOut === 1 ? '' : 'en'} durch den Filter „${filterText(S.car)}“ ausgeblendet${res.filteredAc ? ` (davon ${res.filteredAc} nur AC)` : ''}`);
  if (res.filteredPrivate) parts.push(`${res.filteredPrivate} nicht öffentlich zugängliche Ladepunkt${res.filteredPrivate === 1 ? '' : 'e'} (privat, Betriebe und deren Besucher, Mitarbeiter, Flotte, nur Lkw, Genehmigung) ausgeschlossen`);
  if (res.sources?.some(x => /^Ladesäulenregister/.test(x.name) && !x.ok)) parts.push('Zugangsnachweis gerade nicht vollständig abrufbar: Gezeigt werden vorsorglich nur bekannte öffentliche Ladenetze – bitte später erneut suchen');
  if (res.filteredUnk) parts.push(`${res.filteredUnk} ohne belegten oder mit widersprüchlichem öffentlichen Zugang ausgeblendet (z. B. Firmen- und Wohnanlagenlader; ein gemeldeter Preis ist kein Zugangsnachweis)`);
  if (res.filteredCust) parts.push(`${res.filteredCust} Kundenparkplätze von Handel, Hotels oder Parkhäusern ausgeblendet (Freigabe unter Einstellungen → Kundenparkplätze)`);
  if (noPrice) parts.push(`${noPrice} ohne aktuellen Preis (grau, „Preis unbekannt“${S.filt.grey ? ' – derzeit ausgeblendet' : ' – bleiben sichtbar'})`);
  if (sup) parts.push(`${sup} nur ergänzend erfasst (OpenStreetMap bzw. Open Charge Map, nicht im AFIR-/NDW-Register gemeldet)`);
  if (uns) parts.push(`${uns} mit unbekannter Stromart/Leistung – Filter weder bestätigt noch widerlegt`);
  if (res.xHidden) parts.push(`${res.xHidden} durch Schnellfilter ${[S.filt.sc && '„nur Tesla Supercharger“', S.filt.term && '„nur bestätigtes Kartenterminal“', S.filt.grey && '„Stationen ohne Preis ausblenden“ (in der Abdeckung weiter gezählt)', S.tariffMode === 'mine' && '„nur Stationen mit meinen Ladekarten“'].filter(Boolean).join(' und ')} ausgeblendet${S.filt.term ? ' (unbekannte Zahlungsform zählt nicht als „kein Terminal“, wird aber nicht als bestätigt gezeigt)' : ''}`);
  // 2.14: kompakte prozentuale Preisabdeckung über ALLE gefundenen Stationen (auch ausgeblendete graue)
  const k = { ok: 0, own: 0, hint: 0, cap: 0, old: 0, unk: 0 };
  for (const c of b) { if (c.offer) k[priceClass(c.offer)] = (k[priceClass(c.offer)] || 0) + 1; else if (c.offers.some(o => o.status === STATUS.OLD && o.energy != null)) k.old++; else k.unk++; }
  const pc = x => Math.round(x / Math.max(1, b.length) * 100);
  const cov = b.length ? ` <br><span class="small"><b>Preisabdeckung ${b.length} Stationen:</b> ${pc(k.ok)} % bestätigt${k.own ? ` · ${pc(k.own)} % eigene Ablesung` : ''} · ${pc(k.hint)} % unverbindlich · ${pc(k.cap)} % Obergrenze · ${pc(k.old)} % veraltet · ${pc(k.unk)} % ohne Preis</span>` : '';
  return cov + (parts.length ? ` <br><span class="small">Abdeckung: ${parts.join(' · ')}.</span>` : '') + hiddenHtml(res);
}
// 3.5: Ausgeblendetes bleibt nachvollziehbar: Name, Adresse, Grund – bewusst ohne Preis, Rang, Karte und Navigation (Zugang ungeklärt = keine Empfehlung)
const HID_MAX = 30;
function hiddenHtml(res) {
  const o = res.origin || res.center, seen = new Set(), L = (res.hiddenList || []).map(x => ({ ...x, km: o ? haversine(o, x) : null })).sort((a, b) => (a.km ?? 0) - (b.km ?? 0)).filter(x => { const k = `${x.op}|${x.addr || `${x.lat?.toFixed(3)},${x.lon?.toFixed(3)}`}`; return !seen.has(k) && seen.add(k); });
  if (!L.length) return '';
  return `<details class="hidList"><summary>${L.length} weitere${L.length === 1 ? 'r' : ''} Standort${L.length === 1 ? '' : 'e'} mit ungeklärtem oder eingeschränktem Zugang</summary><p class="small">Nicht empfohlen, nicht eingeplant und ohne Preis gezeigt. Ob du dort laden darfst, ist nicht belegt.</p><ul>${L.slice(0, HID_MAX).map(x => `<li><b>${esc(x.name || 'Ladestation')}</b>${x.addr ? `, ${esc(x.addr)}` : ''}${x.km != null && res.mode === 'place' ? ` · ${eur(x.km, 1)} km` : ''}<br><span class="small">${esc(x.text)}</span></li>`).join('')}</ul>${L.length > HID_MAX ? `<p class="small">Gezeigt sind die ${HID_MAX} nächsten.</p>` : ''}</details>`;
}
function gapText(st) {
  if (!st.supplement) return '';
  if (st.src === 'osm') return `Nur in OpenStreetMap erfasst (${st.nObj || 1} OSM-Objekt${st.nObj > 1 ? 'e' : ''}) – in AFIR/NDW und Open Charge Map nicht gemeldet. Preis, Zahlung und Betriebsstatus unbekannt${st.groups[0]?.cur === 'unk' ? ', Stromart und Leistung nicht erfasst' : st.groups[0]?.kw ? '' : ', Leistung nicht erfasst'}.`;
  return `Nur in Open Charge Map (Community) erfasst – im ${st.gap || 'AFIR'}-Register nicht gemeldet; Angaben ungeprüft.`;
}
function comfortSummary(res) {
  const req = [S.comfortReq.t && 'Toilette', S.comfortReq.f && 'Gastronomie', S.comfortReq.s && 'Einkauf'].filter(Boolean);
  const stand = cfMeta ? `OSM-Stand ${new Date(Object.values(cfMeta.sources || {})[0]?.osm_timestamp || cfMeta.generated).toLocaleDateString('de-DE')}${cfMeta.offline ? ', Gerätespeicher (offline)' : ''}` : '';
  const err = cfErr ? ` · Infrastrukturdaten teilweise nicht ladbar (${esc(cfErr.message || cfErr)}) – dort unbekannt` : '';
  const filt = req.length ? ` · Filter „nur mit ${req.join(' + ')}“ (≤ ${S.comfortM} m): ${res.base.length - res.cands.length} von ${res.base.length} Stationen ausgeblendet${res.cfHidden ? `, ${res.cfHidden} davon mangels geladener Daten` : ''}${res.cfCapped ? ' (sehr großes Gebiet – Daten nur für die günstigsten Stationen geladen)' : ''}` : '';
  const cr = res.comfort ? ` · Komfortstopp: ${esc(stTitle(res.comfort.c.st))} (${res.comfort.extra < 0.005 ? 'ohne Mehrkosten' : '+' + eur(res.comfort.extra) + ' €'})` : '';
  return ` <br><span class="small">Infrastruktur im Umkreis ${S.comfortM} m${stand ? ' (' + stand + ')' : ''}${cr}${filt}${err}. Daten aus OpenStreetMap – fehlender Eintrag heißt nicht „nicht vorhanden“.${cfLegacy() ? ' ' + CF_LEGACY : ''}</span>`;
}
// Symbole für Liste/Karte; '' wenn noch nicht geladen
function cfIcons(c, res) {
  const cf = cfOf(c, res); if (!cf || cf.nodata) return '';
  const k = [toiletAny(cf) && 't', cf.has.c?.length && 'c', cf.has.r?.length && 'r', cf.has.s?.length && 's', cf.has.g?.length && 'g', (cf.has.d?.length || cf.covered) && 'd'].filter(Boolean);
  return k.length ? `<span class="cfi" title="${esc(k.map(x => CATS[x].name).join(', '))} im Umkreis ${S.comfortM} m">${k.map(x => CATS[x].sym).join('')}</span>` : `<span class="cfi small" title="keine OSM-Einträge im Umkreis">–</span>`;
}
// Einrichtungen der geöffneten Station einzeln auf der Karte (Name, Art, Entfernung, Öffnungszustand im Tooltip)
function showCfOnMap(c, res) {
  cfLayer.clearLayers();
  const cf = cfOf(c, res); if (!cf || cf.nodata) return;
  L.circle([c.st.lat, c.st.lon], { radius: S.comfortM, color: '#b07800', weight: 1, dashArray: '4 4', fillOpacity: 0, interactive: false }).addTo(cfLayer);
  for (const i of cf.items.slice(0, 60)) {
    const ll = [i.lat, i.lon]; // Flächen (Park, Parkhaus): Mittelpunkt
    const tip = `${CATS[i.kat].sym} ${esc(i.name || 'ohne Namen')} · ${esc(i.art)} · ${i.d} m${i.state ? ' · ' + esc(i.state.text) : ''}${i.kat === 't' || i.x.wc === 'yes' ? ' · ' + esc(toiletText(i)) : ''}`;
    L.marker(ll, { icon: L.divIcon({ className: '', html: `<div class="cfm" title="${esc(i.name || i.art)}">${CATS[i.kat].sym}</div>`, iconSize: null }), zIndexOffset: -500, keyboard: false })
      .bindTooltip(tip, { direction: 'top' }).addTo(cfLayer);
  }
}
function cfFact(c, res) {
  const cf = cfOf(c, res);
  if (!cf) return cfErr ? 'unbekannt (Daten nicht ladbar)' : 'wird geladen …';
  if (cf.nodata) return 'keine Daten für dieses Gebiet – unbekannt';
  return cfIcons(c, res) + ' ' + esc(cfShort(cf) || (cf.items.length ? cf.items.length + ' Einträge' : 'keine Einträge – kann unvollständig sein'));
}
const walkMemo = new Map(); // Fußwege (Route) je Station|Einrichtung
function walkText(c, i) {
  if (i.d === 0) return 'auf der Fläche des Ladeplatzes';
  const w = walkMemo.get(c.st.id + '|' + i.key);
  const route = w?.m != null ? `Fußweg ${Math.round(w.m / 10) * 10} m (Route, OSM)` : `Fußweg ca. ${Math.round(i.d * WALK_FACTOR / 10) * 10} m (geschätzt)`;
  return `${i.d} m Luftlinie · ${route}`;
}
// Fußwege auf Abruf (Aufklappen der Infrastruktur): eine Tabellenabfrage je Station beim FOSSGIS-Fußgängerrouting (OSM),
// nur für die angezeigten Einrichtungen (am Standort + nächstgelegene/geöffnete je Kategorie). Ausfall -> Schätzung bleibt, gekennzeichnet.
const FOOT = 'https://routing.openstreetmap.de/routed-foot';
const walkBusy = new Map();
function walkTargets(cf) {
  const t = [...cf.onsite];
  for (const b of Object.values(cf.best)) { if (b.near) t.push(b.near); if (b.open) t.push(b.open); }
  return [...new Set(t)].filter(i => i.d > 0).slice(0, 12);
}
async function walkRoutes(c) {
  const cf = cfOf(c, last); if (!cf || cf.nodata) return;
  const todo = walkTargets(cf).filter(i => !walkMemo.has(c.st.id + '|' + i.key)); if (!todo.length) return;
  if (walkBusy.has(c.st.id)) return walkBusy.get(c.st.id);
  const p0 = c.st.nav || c.st, ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 10000);
  const url = `${FOOT}/table/v1/driving/${[p0, ...todo].map(p => `${(+p.lon).toFixed(6)},${(+p.lat).toFixed(6)}`).join(';')}?sources=0&annotations=distance`;
  const job = fetch(url, { signal: ctl.signal }).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then(j => {
    const row = j.distances?.[0]; if (!row) throw new Error('keine Daten');
    todo.forEach((i, k) => walkMemo.set(c.st.id + '|' + i.key, { m: row[k + 1] }));
    app.walkLoads = (app.walkLoads || 0) + 1; walkErr.delete(c.st.id);
  }).catch(e => { walkErr.set(c.st.id, String(e.message || e)); }).finally(() => { clearTimeout(tm); walkBusy.delete(c.st.id); });
  walkBusy.set(c.st.id, job); return job;
}
const walkErr = new Map();
document.addEventListener('toggle', async e => {
  const d = e.target; if (!(d instanceof HTMLDetailsElement) || !d.open || !d.classList.contains('cfd')) return;
  const id = d.closest('[data-id]')?.dataset.id, c = last && (last.base || last.cands).find(x => x.st.id === id); if (!c) return;
  const stEl = d.querySelector('.walkst'); if (stEl) stEl.textContent = 'Fußwege werden berechnet …';
  await walkRoutes(c);
  if (!d.isConnected) return;
  const sum = d.querySelector('summary').outerHTML; d.innerHTML = sum + cfDetails(c, last);
  const st2 = d.querySelector('.walkst'); if (st2) st2.textContent = walkErr.has(c.st.id) ? `Fußwegrouting nicht erreichbar (${walkErr.get(c.st.id)}) – Fußwege geschätzt (Luftlinie × ${WALK_FACTOR}).` : 'Fußwege: Route über Fußwege laut OpenStreetMap (FOSSGIS-Routing), ohne Gewähr für Zugänge und Öffnungszeiten von Durchgängen.';
}, true);
function cfItem(i, c) {
  const st = i.kat === 'g' || i.kat === 'd' ? '' : i.state.known ? `<span class="${i.state.open ? 'o' : 'x'}">${esc(i.state.text)}</span>` : `<span class="u">${esc(i.state.text)}</span>`;
  const age = checkAge(i.x.cd);
  const ohSrc = i.kat === 'g' || i.kat === 'd' ? '' : i.oh ? `<span class="small"> · laut OSM-Öffnungszeiten${age ? (age.old ? `, Angabe von ${esc(age.date)} – evtl. veraltet` : `, geprüft ${esc(age.date)}`) : ''}, nicht live bestätigt</span>` : '';
  const extra = i.kat === 't' || i.x.wc === 'yes' ? ` · ${esc(toiletText(i))}` : '';
  const acc = i.x.a && i.kat !== 't' ? ` · ${esc({ customers: 'nur für Kunden', private: 'privat', permissive: 'geduldet' }[i.x.a] || i.x.a)}` : '';
  const addr = i.x.ad ? `<br><span class="small">${esc(i.x.ad)}${i.sameAddr ? ' (gleiche Adresse wie die Ladestation)' : ''}</span>` : '';
  const web = i.x.web ? ` · <a href="${safeUrl(i.x.web)}" target="_blank" rel="noopener">Website</a>` : '';
  return `<li>${CATS[i.kat].sym} <b>${esc(i.name || 'ohne Namen')}</b> <span class="small">${esc(i.art)}</span>${web}${addr}<br><span class="small">${walkText(c, i)}</span>${st ? ' · ' + st : ''}${ohSrc}${extra}${acc}</li>`;
}
function cfDetails(c, res, { max = 40, compact = false } = {}) {
  const cf = cfOf(c, res);
  if (!cf) return cfErr ? '<span class="small">Infrastruktur nicht verfügbar (Daten nicht ladbar) – unbekannt.</span>' : '<span class="small">Infrastruktur wird geladen …</span>';
  if (cf.nodata) return '<span class="small">Für dieses Gebiet liegen keine Infrastrukturdaten vor (aufbereitet: Deutschland, Österreich, Italien, Niederlande) – unbekannt.</span>';
  if (!cf.items.length) return `<span class="small">Keine Einträge in OpenStreetMap im Umkreis von ${S.comfortM} m – kann unvollständig sein.</span>`;
  const w = whenFor(c, res);
  const head = `<span class="small">Öffnungszustand laut veröffentlichten Öffnungszeiten (OpenStreetMap) zur Ankunft ≈ ${w.toLocaleString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: stationTz(c.st) })} Ortszeit – nicht live bestätigt${cf.covered ? ' · <b>Ladeplatz laut OSM überdacht</b>' : ''}</span>`;
  if (compact) {
    let items = cf.items; const per = {}; items = items.filter(i => i.onsite || (per[i.kat] = (per[i.kat] || 0) + 1) <= 1);
    return `${head}<ul class="cfl">${items.slice(0, max).map(i => cfItem(i, c)).join('')}</ul>`;
  }
  const on = cf.onsite, shown = new Set(on);
  const bestRows = [];
  for (const k of ['t', 'c', 'r', 's', 'g', 'd']) {
    const b = cf.best[k]; if (!b) continue;
    if (!shown.has(b.near)) { bestRows.push(cfItem(b.near, c).replace('<li>', `<li><span class="small">nächstgelegen:</span> `)); shown.add(b.near); }
    if (b.open && !shown.has(b.open)) { bestRows.push(cfItem(b.open, c).replace('<li>', `<li><span class="small">nächstgelegen geöffnet:</span> `)); shown.add(b.open); }
    else if (k !== 'g' && k !== 'd' && !b.nearIsOpen && !b.open) bestRows.push(`<li class="small">${CATS[k].sym} ${CATS[k].name}: keine laut Öffnungszeiten geöffnete Einrichtung im Umkreis${cf.has[k].some(i => !i.state?.known) ? ' (Öffnungszeiten teils unbekannt)' : ''}</li>`);
  }
  const rest = cf.items.filter(i => !shown.has(i));
  const wcIn = cf.wcIn.length && !cf.has.t?.length ? '<li class="small">Keine öffentliche Toilette eingetragen; Toilette im Betrieb (siehe Einträge mit Toilettenhinweis).</li>' : '';
  return `${head}
    <h4 class="cfh">Direkt am Ladestandort (≤ ${ONSITE_M} m oder gleiche Adresse)</h4>${on.length ? `<ul class="cfl">${on.map(i => cfItem(i, c)).join('')}</ul>` : '<p class="small">Keine Einrichtung in OSM direkt am Ladestandort erfasst.</p>'}
    <h4 class="cfh">In der Umgebung (≤ ${S.comfortM} m)</h4><ul class="cfl">${bestRows.join('')}${wcIn}</ul>
    ${rest.length ? `<details class="cfmore"><summary class="small">Weitere ${rest.length} Einträge</summary><ul class="cfl">${rest.slice(0, max).map(i => cfItem(i, c)).join('')}</ul>${rest.length > max ? `<span class="small">… und ${rest.length - max} weitere</span>` : ''}</details>` : ''}
    <span class="small walkst" data-walk="${esc(c.st.id)}"></span>${cfLegacy() ? `<p class="small cflegacy">${CF_LEGACY}</p>` : ''}`;
}
function statusSummary(res) {
  const n = k => res.cands.filter(c => avKind(c) === k).length, live = res.cands.filter(c => c.avail?.live).length, down = n('down');
  // 2.10: Quelle der Belegung je Station benennen (NDW für NL, BFE ich-tanke-strom für CH) statt pauschal „NDW“
  const SRCN = { ndw: 'NDW (Niederlande)', ch: 'BFE ich-tanke-strom (Schweiz)', odh: 'Open Data Hub (Südtirol/Trentino)', bw: 'MobiData BW (Deutschland)' };
  const liveSrc = [...new Set(res.cands.filter(c => c.avail?.live).map(c => SRCN[c.st.status?.src] || c.st.status?.src).filter(Boolean))];
  const out = res.sources.filter(s => !s.ok && /NDW|ich-tanke|BFE|Open Data Hub|MobiData/i.test(s.name)).map(s => s.name);
  return ` <br><span class="small">Betriebsstatus: ${live ? `${live} Station${live === 1 ? '' : 'en'} mit aktueller Belegung (Momentaufnahme ${liveSrc.join(' und ')}: ${n('free')} frei, ${n('part')} teilweise, ${n('full')} voll belegt)` : 'für keine Station aktuelle Belegungsdaten'}${down ? ` · ${down} laut Quelle außer Betrieb – nicht empfohlen` : ''} · ${n('unk')} Status unbekannt${out.length ? ` (Statusquelle ${out.join(', ')} nicht erreichbar – bedeutet nicht „defekt“)` : ''}. Frei zugängliche Live-Belegung liefern MobiData BW für viele Betreiber in Deutschland, die Register der Niederlande (NDW) und der Schweiz (BFE) sowie der Open Data Hub für Teile Südtirols/Trentinos; für AT, das übrige Italien und FR ist keine offene Belegung verfügbar.</span>`;
}

function navLinks(c, res) {
  const np = validNavPoint(navPoint(c.st)); if (!np) return '';
  const lat = np.lat.toFixed(6), lon = np.lon.toFixed(6);
  const apple = `https://maps.apple.com/?daddr=${lat},${lon}&dirflg=d`;
  let google = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}&travelmode=driving`;
  if (res.mode === 'route') { const a = res.pts[0], b = res.pts[res.pts.length - 1]; google = `https://www.google.com/maps/dir/?api=1&origin=${a.lat},${a.lon}&destination=${b.lat},${b.lon}&waypoints=${lat},${lon}&travelmode=driving`; }
  return `<a class="nav" href="${apple}" target="_blank" rel="noopener">Apple Karten</a><a class="nav" href="${google}" target="_blank" rel="noopener">Google Maps${res.mode === 'route' ? ' (Route über Lader)' : ''}</a>`;
}

// ---------- Tarif, Zeitfenster, Zahlung (2.6) ----------
const USE_CLS = { belegt: 'ok', gesetzlich: 'ok', unklar: 'warn', nein: 'bad' };
const USE_TAG = { belegt: 'Zahlung belegt', gesetzlich: 'Ad-hoc gesetzlich', unklar: 'Nutzbarkeit ungeklärt', nein: 'nicht im Profil' };
const useBadge = o => o.use ? `<span class="use ${USE_CLS[o.use]}">${USE_TAG[o.use]}</span>` : '';
function payShort(o, st) {
  if (o.use === 'nein') return 'Zahlungsweg passt nicht zu deinem Zahlungsprofil';
  const pm = payMatrix(o, st), yes = pm.rows.filter(r => r.s === 'ja').map(r => r.label);
  if (o.payBasis === 'afir') return `Ad-hoc ohne Registrierung, Kredit-/Debitkarte gesetzlich vorgeschrieben – Kartenterminal oder QR/Browser nicht gemeldet${yes.length ? ` · laut OSM: ${yes.slice(0, 3).join(', ')}` : ''}`;
  if (o.use === 'unklar') return `${o.useText || 'Zahlungsweg ungeklärt'}${o.payText && o.payText !== 'Zahlungsweg unbekannt – vor Ort prüfen' ? ' · ' + o.payText : ''}`;
  return o.payText || (yes.length ? yes.join(', ') : 'unbekannt');
}
const PMS = { ja: ['✓', 'ok'], nein: ['✕', 'bad'], '?': ['?', 'unk'] };
// geplanter Akkustand nach dem Laden (für Gebührenhinweise); null, wenn kein Akkustand angegeben
// 2.8: Vergleich persönlicher Tarif vs. bestes Angebot ohne Vertrag (gleiche Energiemenge)
function savingLine(c, k) {
  const sv = contractSaving(c.offers, k?.bought || S.car.energyKWh); if (!sv) return '';
  const pa = sv.other.energyHi ?? sv.other.energy;
  return `<div class="save"><span>Mit deinem Tarif</span>${esc(sv.contract.provider)} ${eur(sv.contract.energy)} €/kWh statt ${eur(pa)} €/kWh (${esc(kindLabel(sv.other))}) – bei ${eur(sv.kWh, 1)} kWh ${sv.diff >= 0 ? 'Ersparnis' : 'Mehrkosten'} ${eur(Math.abs(sv.diff))} €${sv.contract.monthly ? ` · Grundgebühr ${eur(sv.contract.monthly)} €/Monat nicht eingerechnet` : ''}</div>`;
}
function endPctOf(c, k, r = null) {
  if (r?.dep != null) return r.dep;
  if (!k || S.car.socPct == null || S.car.socPct === '' || !S.car.capacityKWh) return null;
  const startPct = c.socArrive ?? +S.car.socPct;
  return Math.min(100, startPct + (k.bought - (k.lossKWh || 0) - (k.preKWh || 0)) / S.car.capacityKWh * 100);
}
function tariffDetails(o, c, k, res, when, r = null) {
  const w = windowInfo(o, when), pm = payMatrix(o, c.st), rq = requirements(o, c.st), sp = spread(c.offers);
  const chg = k ? changeDuring(o, c.eta || when, k.minutes, k.bought) : null, risks = feeRisks(o, { endPct: endPctOf(c, k, r) }), fs = feeStatus(o);
  return `<div class="tdet">
    <p><b>${esc(kindLabel(o))}</b> · ${esc(w.vat)}<br><b>Zeitfenster:</b> ${esc(w.text)}${chg ? (chg.noEffect ? '<br>ℹ ' + esc(chg.text) : '<br><b>⚠ ' + esc(chg.text) + '</b>') : ''}</p>
    <p class="small"><b>Abrechnung bei Tarifwechsel:</b> ${esc(billingRule(o).text)} · <b>Nebenkosten:</b> ${esc(fs.text)}</p>
    ${risks.length ? `<ul class="risk">${risks.map(x => `<li class="${x.level}">${x.level === 'warn' ? '⚠ ' : ''}${esc(x.text)}${x.url ? ` <a href="${safeUrl(x.url)}" target="_blank" rel="noopener">Quelle</a>` : ''}</li>`).join('')}</ul>` : ''}
    ${sp ? `<p class="small">${esc(sp.text)} Durchschnittswerte werden nie als Ladepunktpreis verwendet.</p>` : ''}
    <p><b>Nutzbarkeit:</b> ${useBadge(o)} ${esc(o.useText || '')}</p>
    <table class="pm"><tbody>${pm.rows.filter(r => r.k !== 'tesla' || c.st.isTesla).map(r => `<tr class="${PMS[r.s][1]}"><td>${PMS[r.s][0]}</td><td>${esc(r.label)}</td><td class="small">${r.s === '?' ? 'nicht belegt' : esc(r.src)}</td></tr>`).join('')}</tbody></table>
    ${pm.notes.map(n => `<p class="small">${esc(n)}</p>`).join('')}
    ${cfLegacy() ? '<p class="small">OSM-Zahlungsangaben sind im aktuellen Infrastruktur-Datenbestand noch nicht enthalten – Ergänzung mit der nächsten wöchentlichen Datenaufbereitung.</p>' : ''}
    <p class="small">Zahlungswege werden nur je Ladepunkt/Tarif ausgewiesen, wenn eine Quelle sie belegt; allgemeine Betreiberangaben gelten nicht automatisch für jede Säule.</p>
    <ul class="rq">${rq.map(([a, b, t]) => `<li><b>${esc(a)}:</b> ${t === 'url' ? `<a href="${safeUrl(b)}" target="_blank" rel="noopener">${esc(b.replace(/^https?:\/\//, '').slice(0, 60))}</a>` : esc(b)}</li>`).join('')}</ul>
  </div>`;
}

function offerLine(o, at, st = null) {
  const val = o.energy == null ? (o.freeText ? `„${esc(o.freeText)}“` : 'kein Preis') : `${eur(o.energy)}${o.energyHi ? '–' + eur(o.energyHi) : ''} €/kWh${o.currency && o.currency !== 'EUR' ? ` (${eur(o.energyOrig)} ${esc(o.currency)})` : ''}`;
  const fees = [o.idleNote ? esc(o.idleNote) : '', o.minute ? `+ ${eur(o.minute.v)} €/min${o.minute.from ? ' ab ' + o.minute.from + ' min' : ''}${moreFees(o.minute)}` : '', o.session ? `+ ${eur(o.session)} € Start` : '', o.idle ? `Blockiergebühr ${eur(o.idle.v)} €/min ab ${o.idle.from} min` : ''].filter(Boolean).join(' · ');
  const kw = o.source === 'Kilowatt Index';
  const when = o.updated ? `${kw ? 'letzte Preisänderung' : 'Tarif gemeldet'} ${new Date(o.updated).toLocaleDateString('de-DE')}` : '';
  const fetched = o.fetched ? `${kw ? 'geprüft' : 'abgerufen'} ${new Date(o.fetched).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })}` : '';
  const next = o.next ? ` · ab ${timeAt(o.next.at, o.tz)}: ${o.next.energy == null ? 'kein Preis' : eur(o.next.energy) + ' €/kWh'}` : '';
  const tw = windowInfo(o, at || new Date());
  return `<li>${qBadge(o)} ${useBadge(o)} <b>${esc(o.label)}</b>${o.label !== kindLabel(o) ? ` <span class="small">(${esc(kindLabel(o))})</span>` : ''}: ${val}${fees ? ' ' + fees : ''}${next}<br>
    <span class="src">Preis für Ladebeginn ${at ? timeAt(at, o.tz) : '–'}${at && clockDiffers(at, o.tz) ? '' : ' Uhr'} · Zeitfenster: ${esc(tw.short)} · ${esc(tw.vat)}<br>Zahlung: ${esc(o.payText || 'unbekannt')}${o.payOk === false ? ' – <b>nicht im Zahlungsprofil</b>' : ''}<br>
    ${o.scope ? 'Geltung: ' + esc(o.scope) + ' · ' : ''}Quelle: ${o.sourceUrl ? `<a href="${safeUrl(o.sourceUrl)}" target="_blank" rel="noopener">${esc(o.source)}</a>` : esc(o.source || '–')}${when ? ' · ' + when : ''}${fetched ? ' · ' + fetched : ''}<br>${esc(o.why || '')}${kw && o.kind === 'tesla' && st ? (t => t ? ' · ' + esc(t) : '')(teslaCheckText(st, true)) : ''}${o.alt ? ' · Quelltext: „' + esc(o.alt) + '“' : ''}</span></li>`;
}

// ---------- Betriebsstatus & Belegung (getrennt vom Preis, eigener Datenstand) ----------
const AV = { free: ['✓', 'frei'], part: ['', 'teilweise belegt'], full: ['●', 'vollständig belegt'], down: ['✕', 'außer Betrieb'], unk: ['?', 'Status unbekannt'] };
const avKind = c => c.avail?.kind || 'unk';
const avBadge = c => `<span class="av ${avKind(c)}">${AV[avKind(c)][1]}</span>`;
function snapNote(c, res) {
  if (!c.avail?.live) return '';
  const far = res.mode === 'route' ? c.eta && (c.eta - Date.now()) / 6e4 > 20 : (c.roadKm ?? c.dist ?? 0) > 10;
  return far ? ` Kein Ausblick: bis zur Ankunft${res.mode === 'route' && c.eta ? ' (≈ ' + timeAt(c.eta, stationTz(c.st)) + ')' : ''} kann sich die Belegung deutlich ändern; keine Reservierung.` : ' Kann sich bis zur Ankunft ändern.';
}
const statusFacts = (c, res) => `<div class="stat"><span>Betriebsstatus</span>${esc(c.avail?.betrieb || 'unbekannt')}</div>
      <div class="stat"><span>Belegung</span>${avBadge(c)} ${esc(c.avail?.belegung || 'unbekannt')}${esc(snapNote(c, res))}</div>`;

function histFor(c) {
  // eigene historische Vergleichswerte (nur lokal), wenn der Betreibername passt – nie im Ranking
  const h = (S.hist || []).filter(x => x.match && (c.st.op || '').toLowerCase().includes(String(x.match).toLowerCase()));
  return h.map(x => `<li>${badge(STATUS.OLD)} <b>Historisch (eigener Vergleichswert):</b> ${esc(x.label)} ${eur(+x.energy)} €/kWh – kein aktuelles Angebot.</li>`).join('');
}

const snapData = new Map(); // Karten-Inhalte für „Prognose speichern“ (Momentaufnahme genau der angezeigten Werte)
// TECH 03: Begründung, eine Alternative und Unsicherheiten je Ladestopp (nur Text aus advice.js)
function adviceBlock(r, res) {
  const m = /^plan(\d+)$/.exec(r.key), a = m && stopAdvice(res, S), s = a?.status === 'stops' ? a.stops[+m[1]] : null; if (!s) return '';
  const sg = v => `${v > 0.004 ? '+' : v < -0.004 ? '−' : '±'}${eur(Math.abs(v))}`;
  return `<details class="small advice"><summary><b>Begründung${s.alternative ? ' und Alternative' : ''}</b> · danach ≈ ${Math.round(s.afterPct)} % bei ${esc(s.afterLabel)}</summary><ul>${s.reasons.map(x => `<li>${esc(x)}</li>`).join('')}</ul>${s.alternative ? `<p><b>Alternative:</b> ${esc(s.alternative.name)} – ${sg(s.alternative.deltaCostEUR)} € Ladekosten, ${s.alternative.deltaMinutes > 0.5 ? '+' : s.alternative.deltaMinutes < -0.5 ? '−' : '±'}${Math.round(Math.abs(s.alternative.deltaMinutes))} min (Ankunft ≈ ${Math.round(s.alternative.arrivePct)} % → Abfahrt ≈ ${Math.round(s.alternative.departPct)} %, Preis ${esc(PCLASS[s.alternative.priceQuality])}).</p>` : ''}<p class="warn"><b>Unsicher:</b> ${s.uncertainties.map(esc).join(' ')}</p></details>`;
}
function card(r, i, res) {
  const c = r.c, o = c.offer, k = r.cost || c.cost, E = r.E ? Math.round(r.E) : S.car.energyKWh;
  snapData.set(c.st.id, { c, o, k, r, when: c.eta || res.when || new Date() });
  const kw = c.st.maxKw ? `${Math.round(c.st.maxKw)} kW ${c.cur.toUpperCase()}` : c.cur.toUpperCase();
  const detour = c.detourKm != null ? `${eur(c.detourKm, 1)} km${c.detourDir ? ' (Straße, in Fahrtrichtung geprüft)' : c.detourExact ? ' (Straße)' : ' (geschätzt, Fahrtrichtung nicht geprüft)'}${c.wrongSide ? ' – ⚠ trotz Nähe zur Route erheblicher Umweg: vermutlich Gegenrichtung oder kein direkter Zugang' : ''}` : '–';
  const pos = res.mode === 'route' ? `km ${Math.round(c.kmAlong)} von ${Math.round(res.routeKm)}${c.eta ? ' · Ankunft ≈ ' + timeAt(c.eta, stationTz(c.st)) + (c.delayMin ? ' inkl. ≈ ' + Math.round(c.delayMin) + ' min vorheriger Ladepausen' : '') + ' (Preis zu dieser Zeit)' : ''}` : `${eur(c.roadKm ?? c.dist, 1)} km ${c.roadKm != null ? 'Straße' : 'Luftlinie'}`;
  const soc = r.arr != null ? `<div><span>Akku Ankunft → nach Laden</span>≈ ${Math.round(r.arr)} % → ${Math.round(r.dep)} %</div>` : c.socArrive != null ? `<div><span>Akku an Station / am Ziel (mit ${S.car.energyKWh} kWh)</span>≈ ${Math.round(c.socArrive)} % / ${Math.round(c.arriveDestPct)} %</div>` : '';
  return `<article class="rec" id="rec-${esc(c.st.id)}" data-id="${esc(c.st.id)}">
    <div class="lab"><span class="num">${i + 1}</span>${esc(r.label)}</div>
    <h3>${esc(stTitle(c.st))}</h3><div class="addr">${esc(c.st.addr)}</div>
    <div class="price"><span class="big">${priceMark(o)} €/kWh</span>${qBadge(o)}<span class="tot">≈ <b>${eur(k.total)} €</b> für ${r.E ? Math.round(r.E) + ' kWh Ladung (inkl. Umweg)' : E + ' kWh nutzbar'}</span></div>
    <p class="why">${esc(r.why)}</p>${adviceBlock(r, res)}
    <div class="facts">
      <div><span>Tarif · Zeitfenster</span>${o.mine ? `<b>Dein Tarif: ${esc(o.provider)}</b> (${esc(o.plan)})` : esc(kindLabel(o))} · ${esc(windowInfo(o, c.eta || res.when || new Date()).short)}</div>
      ${savingLine(c, k)}
      <div class="pay ${USE_CLS[o.use] || ''}"><span>Zahlung · Voraussetzungen</span>${useBadge(o)} ${esc(payShort(o, c.st))}</div>
      <div><span>Kartenterminal</span>${esc(termOf(c).text)}</div>
      <div><span>Leistung · Ladepunkte</span>${esc(kw)} · ${esc(pointsInfo(c.st, c.points).text)}</div>
      ${c.st.siteName ? `<div><span>Standort (OpenStreetMap)</span>${esc(siteLine(c.st))}</div>` : ''}
      <div class="pos ${esc(c.st.pos?.level || 'unconfirmed')}"><span>Navigationsziel</span>${esc(c.st.pos?.text || 'Position laut Quelle, nicht unabhängig bestätigt')}</div>
      <div><span>Lage</span>${esc(pos)}</div>
      <div><span>Mehrweg (hin+zurück)</span>${detour} = ${eur(k.detourKWh, 1)} kWh</div>
      <div><span>Ladezeit (Schätzung)</span>≈ ${Math.round(k.minutes)} min bei Ø ≈ ${Math.round(k.bought / k.minutes * 60)} kW (${c.cur === 'dc' ? `allgemeine Ladekurve, höchstens Station bzw. Fahrzeug ${S.car.dcMaxKw} kW` : `min(Station, Fahrzeug ${S.car.acMaxKw} kW)`})</div>
      <div><span>Kostenaufbau</span>Energie ${eur(k.energyCost)} €${k.timeFee ? ' + Zeit ' + eur(k.timeFee) + ' €' : ''}${k.session ? ' + Start ' + eur(k.session) + ' €' : ''}${k.preKWh ? ' (inkl. ' + eur(k.preKWh, 1) + ' kWh Vorkond.)' : ''}${k.lossKWh > 0.05 ? ' (inkl. ' + eur(k.lossKWh, 1) + ' kWh Verlust)' : ''}${feeStatus(o).known ? '' : ' · <b>Start-/Zeitgebühren nicht gemeldet (nicht 0)</b>'}</div>
      ${feeRisks(o, { endPct: endPctOf(c, k, r) }).filter(x => x.level === 'warn').map(x => `<div class="pay warn"><span>Gebührenhinweis</span>⚠ ${esc(x.text)}</div>`).join('')}
      <div><span>Öffnungszeiten</span>${esc(c.st.oh || 'nicht gemeldet')}</div>
      <div class="${c.restricted ? 'pay warn' : ''}"><span>Zugang</span>${esc(c.access?.text || 'unbekannt')}${c.restricted ? ' – keine reguläre Empfehlung' : ''} · ${esc(c.st.access || 'Quelle ohne Angabe')}</div>
      ${/qwello/i.test(c.st.op || '') ? `<div><span>Preisprüfung</span><a href="https://qwello.de/de/preise" target="_blank" rel="noopener">Qwello-Preissuche</a> (Tarif je Ladepunkt inkl. Infrastrukturgebühr, offizielle Betreiberseite)</div>` : ''}
      ${statusFacts(c, res)}
      ${soc}
      <div class="cf"><span>Infrastruktur ≤ ${S.comfortM} m (OpenStreetMap)</span>${cfFact(c, res)}</div>
    </div>
    <details class="tdd"><summary class="small">Tarif, Zahlungswege &amp; Voraussetzungen</summary>${tariffDetails(o, c, k, res, c.eta || res.when || new Date(), r)}</details>
    <details class="cfd"><summary class="small">Infrastruktur im Umkreis${cfOf(c, res) ? ` (${cfOf(c, res).items.length})` : ''}</summary>${cfDetails(c, res)}</details>
    <details class="xck"><summary class="small">Datenabgleich der Quellen</summary>${xcheckHtml(c)}</details>
    <details><summary class="small">Alle Preisangaben &amp; Quellen (${c.offers.length})</summary><ul class="offers">${c.offers.map(x => offerLine(x, c.eta || res.when, c.st)).join('')}${histFor(c)}</ul></details>
    <div class="acts">${navLinks(c, res)}<button type="button" class="shareDest" data-share="${esc(c.st.id)}">Ziel teilen (Tesla-App)</button><button type="button" data-price="${esc(c.st.id)}">Preis erfassen</button><button type="button" data-snap="${esc(c.st.id)}">Prognose speichern</button></div>
  </article>`;
}

const XCK = { ok: '✓', warn: '⚠', unk: '?' };
const POSL = { osm: 'nur in OpenStreetMap erfasst', confirmed: 'durch OpenStreetMap bestätigt', moved: 'korrigiert auf OSM-Ladeposition', address: 'Adresse bestätigt, genaue Ladeposition nicht', doubt: 'Koordinate möglicherweise ungenau', near: 'nicht gesichert', unconfirmed: 'nicht unabhängig bestätigt' };
function xcheckHtml(c) {
  return `<ul class="xck">${crossCheck(c.st, c.points).map(([k, v, l]) => `<li class="${l}"><b>${XCK[l]} ${esc(k)}:</b> ${esc(v)}</li>`).join('')}</ul>`;
}

function renderRecs(res) {
  const sure = res.recs.some(r => (r.pclass || priceClass(r.c.offer)) === 'ok');
  const note = res.recs.length && !sure ? `<p class="small warn" id="recNote"><b>Keine bestätigten Preise:</b> Alle Empfehlungen beruhen auf unverbindlichen Preishinweisen (≈) oder Obergrenzen (≤). Preis vor dem Laden in App bzw. am Terminal prüfen.${sourceGapText(res)}</p>` : '';
  $('#recs').innerHTML = note + res.recs.map((r, i) => card(r, i, res)).join('');
}
// 2.10: Preisstatistik – jede Station genau einmal nach ihrer Preisqualität
function priceStats(cands) {
  const n = { ok: 0, own: 0, hint: 0, cap: 0, old: 0, unk: 0 };
  for (const c of cands) n[stationClass(c)]++;
  return `${n.ok} bestätigte Preise${n.own ? ` · ${n.own} eigene Ablesung (✎, nicht offiziell)` : ''}${n.hint ? ` · ${n.hint} unverbindlich (≈)` : ''}${n.cap ? ` · ${n.cap} Obergrenze (≤)` : ''}${n.old ? ` · ${n.old} veraltet` : ''} · ${n.unk} ohne Preis`;
}
// Fehlende Preisquellen verständlich benennen (Land der Stationen ohne Preis)
const GAP_CC = { AT: 'Österreich: amtliche Preisdatenbank (E-Control) nur nach Registrierung; Preise nur aus Betreiberpreislisten', IT: 'Italien: keine offene nationale Preisschnittstelle; Preise nur aus Betreiberpreislisten', HR: 'Kroatien: keine offene nationale Preisschnittstelle; Preise nur aus Betreiberpreislisten', SI: 'Slowenien: keine offene nationale Preisschnittstelle', BE: 'Belgien: nationaler Datensatz zugriffsgeschützt', CZ: 'Tschechien: Register nicht offen abrufbar' };
function sourceGapText(res) {
  const ccs = [...new Set(res.cands.filter(c => stationClass(c) === 'unk').map(c => c.st.cc).filter(cc => GAP_CC[cc]))];
  return ccs.length ? ' ' + ccs.map(cc => GAP_CC[cc]).join(' · ') + '.' : '';
}

// 2.10: Preisqualität als kurze Marke (bestätigt / unverbindlich / Obergrenze / veraltet / unbekannt)
// 2.11: Ursache eines fehlenden Preises (je Station eine Hauptursache, ehrlich unterschieden)
function priceGapText(c) {
  const st = c.st, g = st.groups || [], foreign = o => st.isTesla && o.kind === 'tesla-adhoc', priced = c.offers.filter(o => o.energy != null && !foreign(o));
  const old = priced.find(o => o.status === STATUS.OLD); if (old) return / galt bis /.test(old.why || '') ? `${old.why}.` : 'Die vorhandene Preisangabe ist veraltet (Quelle nicht mehr aktuell bestätigt).';
  if (st.noPrice) return `${st.noPrice}. Der Abruf wird automatisch wiederholt; bis dahin gilt der Preis in der Betreiber-App oder an der Säule.`;
  if (priced.some(o => o.payOk === false)) return 'Preis vorhanden, aber kein Zahlungsweg aus deinem Zahlungsprofil belegt.';
  // 3.9.6: gemeldet, aber nicht wertbar ist etwas anderes als „kein Tarif gemeldet“
  const bad = priced.find(o => o.sanity); if (bad) return `Die gemeldete Preisangabe ist auffällig und nicht im Vergleich: ${bad.sanity}. Preis vor Ort prüfen.`;
  if (c.offers.some(o => foreign(o) && o.energy != null)) return 'Gemeldet ist nur der Preis für Fremdfahrzeuge; er gilt nicht für Tesla-Fahrer. Preis in der Tesla-App prüfen.';
  // nur Tarife der zum Filter passenden Anschlüsse: Ein Tarif allein für andere Ladepunkte ist kein „ohne Preis je kWh“
  if (st.rates?.length && !priced.length && matchingGroups(st, c.filters || S.filt).some(x => x.r?.length)) return 'Gemeldet ist ein Tarif ohne derzeit gültigen Preis je kWh (z. B. nur Pauschale oder abgelaufen) – nicht vergleichbar.';
  if (!st.op || /^(\(|unknown|unbekannt|business owner)/i.test(st.op)) return 'Betreiber nicht gemeldet – ohne Betreiber ist keine Preisliste zuordenbar.';
  if (!st.cc) return 'Land nicht eindeutig (grenznah bzw. ohne Länderangabe) – länderspezifische Preislisten werden nicht übertragen.';
  const cur = g.filter(x => !c.cur || x.cur === c.cur || x.cur === 'unk'), only = S.tariffMode === 'adhoc' ? null : contractOnly({ ...st, groups: cur.length ? cur : g }, catalog, S.contracts, c.eta || last?.when || new Date());
  if (only) return `Preis nur mit Vertrag: ${only.map(o => `${o.provider} – ${o.plans.map(p => `${p.name} ${p.upTo ? 'bis ' : ''}${eur(p.energy)} €/kWh${p.monthly ? ` (${eur(p.monthly)} €/Monat)` : ''}`).join(', ')}`).join('; ')}. Start-/Zeitgebühren und Bedingungen des Anbieters beachten. Vorhandenen Vertrag in den Einstellungen unter „Meine Ladekarten & Tarife“ auswählen; ohne Vertrag den Preis an der Säule ablesen und erfassen.`;
  if (g.length && g.every(x => x.cur === 'unk')) return 'Stromart nicht gemeldet – leistungs-/stromartabhängige Preise nicht sicher zuordenbar.';
  if (g.length && g.every(x => x.kw == null)) return 'Ladeleistung nicht gemeldet – die Preisliste unterscheidet Leistungsklassen, eine Obergrenze ist nicht belegt.';
  const info = c.offers.find(o => o.kind === 'info');
  if (info) return info.why || 'Dein Tarif gilt hier nicht belegt (Partner-/Roamingnetz).';
  if (st.src === 'osm' || st.src === 'ocm') return `Für diesen Betreiber (${st.op}${st.cc ? ', ' + st.cc : ''}) liegt keine zuordenbare offizielle Preisliste vor; Community-Daten (${st.src.toUpperCase()}) enthalten keinen Preis.`;
  return `Der Betreiber meldet im amtlichen Register keinen Tarif für diesen Ladepunkt.`;
}
app.priceGap = priceGapText;
const clockDiffers = (d, tz) => /Ortszeit/.test(timeAt(d, tz));
const pcBadge = k => k && k !== 'ok' ? ` <span class="pc ${k}">${PCLASS[k]}</span>` : '';
function stLine(c, res) {
  const o = c.offer;
  const best = listedOffer(c.offers, c.st); // 3.9.6
  const price = o ? `${priceMark(o)} €` : best ? `${eur(best.energy)} € ${best.status === STATUS.OLD ? '(veraltet)' : ''}` : 'Preis unbekannt';
  const qb = o ? qBadge(o) : badge(best ? best.status : STATUS.UNK);
  const pos = res.mode === 'route' ? `km ${Math.round(c.kmAlong)}` : `${eur(c.roadKm ?? c.dist, 1)} km`;
  return `<li class="st" id="st-${esc(c.st.id)}" data-id="${esc(c.st.id)}"><div class="l1"><span>${esc(stTitle(c.st))}</span><span>${price} ${qb}</span></div>
    <div class="l2">${avBadge(c)}${cfIcons(c, res)} ${esc(c.st.addr)}${c.st.supplement ? ` <span class="gapb">${c.st.src === 'osm' ? 'nur OSM' : 'nur OCM'}</span>` : ''} · ${c.unsure ? 'Leistung unbekannt' : c.st.maxKw ? Math.round(c.st.maxKw) + ' kW' : 'Leistung unbekannt'} · ${pos}${c.tooFar ? ' · <b>zu weit vom Startpunkt – keine Ladeempfehlung</b>' : c.cost ? ' · ≈ ' + eur(c.cost.total) + ' €' : ''}${c.st.isTesla && o?.kind === 'tesla-bound' ? ' · Fahrertarif unbekannt (Obergrenze)' : ''}</div></li>`;
}

let allSeq = 0;
function renderAll(res) {
  const showDown = $('#showDown')?.checked, nDown = res.cands.filter(c => avKind(c) === 'down').length;
  const list = res.cands.filter(c => showDown || avKind(c) !== 'down').sort((a, b) => (a.cost?.total ?? 1e9) - (b.cost?.total ?? 1e9) || (a.kmAlong ?? a.dist) - (b.kmAlong ?? b.dist));
  $('#allWrap').hidden = !list.length;
  $('#allSum').textContent = `Alle ${list.length} Stationen (nach Gesamtkosten)${nDown ? ` · ${nDown} außer Betrieb ${showDown ? 'eingeblendet' : 'ausgeblendet'}` : ''}`;
  $('#downCnt').textContent = nDown ? `(${nDown} im Ergebnis)` : '(keine im Ergebnis)';
  // Strecke: in kleinen Schritten, damit die Bedienung auf langsamen Fahrzeugbrowsern nicht stockt
  const rows = list.slice(0, 300), step = res.mode === 'route' ? 20 : 300, seq = ++allSeq, part = i => rows.slice(i, i + step).map(c => stLine(c, res)).join('');
  $('#all').innerHTML = part(0);
  const more = i => { if (i >= rows.length || seq !== allSeq) return; $('#all').insertAdjacentHTML('beforeend', part(i)); setTimeout(more, 0, i + step); }; setTimeout(more, 0, step);
}

let mapStale = false;
function renderMap(res, { noFit = false } = {}) {
  if (!$('#map').getClientRects().length) { mapStale = true; return; } // Tesla-Modus: Karte erst aufbauen, wenn sie eingeblendet wird
  mapStale = false; const bulk = [];
  cfLayer.clearLayers();
  cluster.options.disableClusteringAtZoom = app.soloZoom?.(res.cands.length) ?? 15; // 3.9.3: nur wo Marken entzerrt werden (Cockpit), dürfen Sammelmarken früher entfallen
  layer.clearLayers(); cluster.clearLayers(); markers.clear();
  const recIds = new Map(res.recs.map((r, i) => [r.c.st.id, i + 1]));
  const bounds = [];
  for (const r of (res.optSet?.routes || []).filter(x => x !== res)) L.polyline(r.coords.map(([lo, la]) => [la, lo]), { color: '#8a6d1d', weight: 4, opacity: .7, dashArray: '8 8', className: 'app-route' }).bindTooltip('Alternative Straßenroute').addTo(layer);
  if (res.coords) { const ll = res.coords.map(([lo, la]) => [la, lo]); L.polyline(ll, { color: '#0b5d63', weight: 5, opacity: .8, className: 'app-route' }).addTo(layer); bounds.push(...ll); }
  if (res.where) { const ci = L.circle([res.where.lat, res.where.lon], { radius: S.car.radiusKm * 1000, color: '#0b5d63', weight: 1, fillOpacity: .03 }).addTo(layer); bounds.push([res.where.lat, res.where.lon]); if (!res.recs.length) { const b = ci.getBounds(); bounds.push([b.getSouth(), b.getWest()], [b.getNorth(), b.getEast()]); } }
  // Preisstufen: Drittel der aktuellen (rangfähigen) Preise im Ergebnis – günstig / mittel / teuer
  const pv = res.cands.filter(c => c.offer).map(c => c.offer.energyHi ?? c.offer.energy).sort((a, b) => a - b);
  tiers = pv.length ? [pv[Math.floor((pv.length - 1) / 3)], pv[Math.floor((pv.length - 1) * 2 / 3)]] : [0, 0];
  $('#lgTiers').textContent = pv.length ? `(hier: günstig ≤ ${eur(tiers[0])} €, mittel ≤ ${eur(tiers[1])} €, teuer darüber)` : '';
  const showOld = $('#showOld')?.checked, showDown = $('#showDown')?.checked;
  for (const c of res.cands) {
    const ak = avKind(c);
    if (ak === 'down' && !showDown) continue; // gestörte nur auf Wunsch
    const o = c.offer; const n = recIds.get(c.st.id);
    // 2.19: bei Zeit-/Startgebühren effektiver Preis je bezahlter kWh (Ladedauer nach Fahrzeug- und Stationsleistung), sonst Energiepreis
    const eff = o && (o.minute || o.session) && c.cost?.bought > 0 ? effPerKWh(c.cost) : null;
    const price = o ? (eff ?? o.energyHi ?? o.energy) : null;
    // veralteter Preis (nur Anzeige, nie im Ranking)
    const old = !o && showOld ? c.offers.filter(x => x.status === STATUS.OLD && x.energy != null).sort((a, b) => a.energy - b.energy)[0] : null;
    const pk = o ? priceClass(o) : null; // 2.10: ok | hint | cap
    const sv = !o && c.saved ? c.saved : null; // 3.5: letzter bekannter Tesla-Preis mit ≈ an jedem Supercharger – derselbe Wert wie im Ladeplan, in der Liste und im Detail (nie in der Rangfolge)
    const cls = (n ? 'pmrec' : o ? tierOf(price) : old || sv ? 'old' : 'unk') + (pk === 'hint' ? ' hint' : pk === 'cap' ? ' cap' : pk === 'own' ? ' own' : '');
    const pmk = sv ? '≈' + eur(sv.energyHi ?? sv.energy) : o ? (eff != null ? priceMark({ ...o, energy: eff, energyHi: o.energyHi != null ? eff : null }) + '*' : priceMark(o)) : null; // * = inkl. Zeit-/Startgebühr je kWh
    const txt = n ? `${n} · ${pmk ?? '?'}` : pmk ?? (old ? 'alt ' + eur(old.energy) : '');
    const sb = `<i class="sb ${ak}" title="${AV[ak][1]}">${AV[ak][0]}</i>`;
    const tt = isSC(c.st) ? '<i class="tt" title="Tesla Supercharger" aria-label="Tesla Supercharger">T</i>' : '';
    // 2.7.3: einheitlicher Marker für alle Stationen; Preis unbekannt = graues Ladesymbol ⚡ (antippbar), Betriebsstatus bleibt eigenes Zeichen
    const who = c.st.op || c.st.name || '', body = txt ? esc(txt) : `<span class="bolt" aria-label="Preis unbekannt">${ICO.bolt}</span>${who ? `<b class="nm">${esc(who)}</b>` : ''}`; // 3.9.3: Betreiber statt eines namenlosen Zeichens (sichtbar, sobald die Karte Platz hat)
    const icon = L.divIcon({ className: 'pmi', html: `<div class="pm ${txt ? cls : 'unk nop'}${!txt && c.st.supplement ? ' sup' : ''}${ak === 'down' ? ' isdown' : ''}" title="${txt ? '' : `${who ? `${esc(who)}: ` : ''}Preis unbekannt – antippen für Details`}">${body}${tt}${sb}</div>`, iconSize: null });
    const m = L.marker([c.st.lat, c.st.lon], { icon, sc: !!tt, zIndexOffset: n ? 1000 : o ? 100 : 0, title: stTitle(c.st), price: o ? price : null, pmark: pmk, avail: ak });
    m.bindPopup(() => popupHtml(c, res, o, price, old), { maxWidth: Math.max(200, Math.min(300, $('#map').clientWidth - 110)), minWidth: Math.min(200, $('#map').clientWidth - 110), maxHeight: Math.max(200, Math.min(360, $('#map').clientHeight - 90)), autoPanPaddingTopLeft: L.point(56, 14), autoPanPaddingBottomRight: L.point(14, 14) });
    m.on('popupopen', () => { if (cfOf(c, res)) return showCfOnMap(c, res); ensureFor([c.st], S.comfortM).then(r => { cfMeta = r.meta; if (r.added) cfMemo.clear(); if (m.isPopupOpen()) { m.setPopupContent(popupHtml(c, res, o, price, old)); showCfOnMap(c, res); } }).catch(e => { cfErr = e; if (m.isPopupOpen()) m.setPopupContent(popupHtml(c, res, o, price, old)); }); });
    m.on('click', () => select(c.st.id, false));
    if (n) layer.addLayer(m); else bulk.push(m); // Empfehlungen nie im Cluster verstecken
    markers.set(c.st.id, m);
    if (!res.coords && n) bounds.push([c.st.lat, c.st.lon]);
  }
  cluster.addLayers(bulk);
  if (bounds.length && !res.viewport && !noFit) { userAct = 0; if (document.dispatchEvent(new CustomEvent('cc:mapfit', { cancelable: true, detail: { route: !!res.coords } }))) map.fitBounds(bounds, { padding: [24, 24], maxZoom: 13 }); } // 3.4: übernimmt das Cockpit den Ausschnitt, springt die Karte nicht zweimal
  if (selId && markers.get(selId)) markers.get(selId).getElement?.()?.querySelector?.('.pm')?.classList.add('sel');
  setTimeout(() => map.invalidateSize(), 50);
}

// 2.13.1: ohne bewerteten Preis keinen unbelegten Tarif als Zahlungsweg nennen
function payFallback(c) {
  const real = c.offers.find(x => x.kind !== 'info' && x.payText);
  if (real) return real.payText;
  const info = c.offers.filter(x => x.kind === 'info').map(x => x.provider);
  return info.length ? `kein belegter Zahlungsweg – ${info.join(', ')}: Nutzung an dieser Station nicht belegt` : 'unbekannt';
}
function popupHtml(c, res, o, price, old) {
  const a = c.avail || {};
  const pdate = o?.updated ? ` · Preisstand ${new Date(o.updated).toLocaleDateString('de-DE')}` : o?.fetched ? ` · Preis abgerufen ${new Date(o.fetched).toLocaleDateString('de-DE')}` : '';
  return `<div class="pop"><b>${esc(stTitle(c.st))}</b><br>${esc(c.st.addr)}
  <br><b>Preis:</b> ${o ? esc(priceMark(o)) + ' €/kWh · ' + esc(kindLabel(o)) + ' · ' + qBadge(o) + '<br><b>Zeitfenster:</b> ' + esc(windowInfo(o, c.eta || res.when || new Date()).short) : c.saved ? `≈ ${eur(c.saved.energyHi ?? c.saved.energy)} €/kWh · ${esc(PSTATE[priceState(c.saved).k])}, Stand ${priceState(c.saved).at} (nicht im Vergleich)` : old ? 'nur veralteter Preis ' + eur(old.energy) + ' €/kWh (nicht im Vergleich)' : 'kein aktueller Preis (UNBEKANNT)'}${!o && !c.saved ? `<br><span class="small"><b>Warum kein Preis?</b> ${esc(priceGapText(c))}</span>` : ''}
  ${c.st.siteName ? `<br><span class="small">Betreiber: ${esc(c.st.op)}</span>` : ''}
  ${c.st.supplement ? `<br><span class="small gap">⚠ ${esc(gapText(c.st))}</span>` : ''}
  <br><b>Leistung:</b> ${c.unsure ? 'Stromart/Leistung unbekannt – Filter nicht bestätigt' : (c.st.maxKw ? Math.round(c.st.maxKw) + ' kW ' + (c.st.ownKw ? '(selbst erfasst) ' : '') : 'Leistung unbekannt · ') + c.cur.toUpperCase()} · ${esc(pointsInfo(c.st, c.points).text)}${c.st.osmUrl ? ` · <a href="${safeUrl(c.st.osmUrl)}" target="_blank" rel="noopener">OSM</a>` : ''}
  <br><b>Position:</b> ${esc(POSL[c.st.pos?.level] || POSL.unconfirmed)}
  <br><b>Zugang:</b> ${esc(c.access?.text || 'unbekannt')}${c.restricted ? ' – keine reguläre Empfehlung' : ''}
  <br><b>Zahlung:</b> ${o ? useBadge(o) + esc(payShort(o, c.st)) : esc(payFallback(c))}
  <br><b>Betrieb:</b> ${esc(a.betrieb || 'unbekannt')}
  <br><b>Belegung:</b> ${esc(a.belegung || 'unbekannt')}${esc(snapNote(c, res))}
  <div class="cfpop"><b>Infrastruktur ≤ ${S.comfortM} m:</b> ${cfDetails(c, res, { max: 8, compact: true })}</div>
  <small>Preisquelle: ${esc(o?.source || '–')}${pdate} · Statusquelle: ${esc(a.src === 'NDW' ? 'NDW Open Data (OCPI)' : a.src === 'OCM' ? 'Open Charge Map (Community)' : a.src ? a.src + ' (OCPI)' : 'keine – Quelle liefert keinen Status')}${a.at ? ' · Statusstand ' + new Date(a.at).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' }) : ''}</small></div>`;
}

function select(id, fromList) {
  document.querySelectorAll('details.sec').forEach(d => { d.open = true; });
  selId = id; if (fromList) userAct = 0; // Auswahl aus der Liste bewegt die Karte – keine Nutzergeste
  document.querySelectorAll('.sel').forEach(e => e.classList.remove('sel'));
  const el = document.getElementById('rec-' + id) || document.getElementById('st-' + id);
  if (el) { el.classList.add('sel'); if (!fromList) { if (el.closest('#allWrap')) $('#allWrap').open = true; el.scrollIntoView({ behavior: 'smooth', block: 'center' }); } }
  const m = markers.get(id);
  if (m && cluster.hasLayer(m) && fromList) cluster.zoomToShowLayer(m, () => m.openPopup());
  if (m) { m.getElement?.()?.querySelector?.('.pm')?.classList.add('sel'); if (fromList) { map.setView(m.getLatLng(), Math.max(map.getZoom(), 13)); m.openPopup(); $('#map').scrollIntoView({ behavior: 'smooth', block: 'start' }); } }
}
document.addEventListener('click', e => {
  const pb = e.target.closest('[data-price]'); if (pb) { openPrice(pb.dataset.price, pb.dataset.at ? new Date(+pb.dataset.at) : null); return; }
  const sb = e.target.closest('[data-snap]'); if (sb) { const d = snapData.get(sb.dataset.snap); if (d) { addSnapshot(snapshot({ st: d.c.st, offer: d.o, cost: d.k, when: d.when, kindLabel: kindLabel(d.o), risks: feeRisks(d.o, { endPct: endPctOf(d.c, d.k, d.r) }), feesKnown: feeStatus(d.o).known })); renderJournal(); sb.textContent = 'Prognose gespeichert ✓'; sb.disabled = true; } return; }
  if (e.target.closest('a,button,summary,details .offers')) return;
  const it = e.target.closest('.rec,.st'); if (it) select(it.dataset.id, true);
});

// Rechen- und Netzzeiten dieses Geräts (nur Anzeige, wird nicht gespeichert oder übertragen)
function renderPerf() {
  const el = $('#perfInfo'); if (!el || !perf.steps.length) return; const s = v => (v / 1000).toFixed(1).replace('.', ',') + ' s', by = {};
  for (const x of perf.steps) { const k = `${x.name} (${x.kind})`; by[k] = (by[k] || 0) + x.ms; }
  el.textContent = app.perfText = `Zeiten auf diesem Gerät: ${perf.first ? `erster Plan nach ${s(perf.first)}` : ''}${perf.all ? `${perf.first ? ', ' : ''}vollständig nach ${s(perf.all)}` : ''}${perf.block ? ` · längste Blockade ${s(perf.block)}` : ''} · ${Object.entries(by).map(([k, v]) => `${k} ${s(v)}`).join(' · ')}. Teilschritte laufen teils gleichzeitig.`;
}
$('#sources')?.addEventListener('toggle', renderPerf);
function renderSources(res) {
  $('#srcList').innerHTML = res.sources.map(s => `<li>${s.ok ? '✓' : '✗'} <b>${esc(s.name)}</b>: ${esc(s.info)}${s.url ? ` · <a href="${safeUrl(s.url)}" target="_blank" rel="noopener">Info</a>` : ''}</li>`).join('') +
    `<li>Recherche-/Eigene Preise: ${ctx(new Date()).research.length} Einträge (siehe „Preise recherchieren“)</li>` +
    `<li>${cfErr && !cfMeta ? '✗' : '✓'} <b>Infrastruktur (OpenStreetMap via Geofabrik, ODbL)</b>: ${cfMeta ? Object.entries(cfMeta.sources || {}).map(([k, v]) => ({ germany: 'DE', austria: 'AT', italy: 'IT', netherlands: 'NL' }[k] || (k.startsWith('italy/') ? 'IT-' + k.slice(6) : k)) + ' Stand ' + (v.osm_timestamp ? new Date(v.osm_timestamp).toLocaleDateString('de-DE') : '?')).join(', ') + ' · aufbereitet ' + new Date(cfMeta.generated).toLocaleDateString('de-DE') + ` (vor ${Math.max(0, Math.round((Date.now() - new Date(cfMeta.generated)) / 864e5))} Tagen)` + ' · wöchentlich aktualisiert' + (cfMeta.offline ? ' · aus Gerätespeicher' : '') + (cfLegacy() ? ' · ' + CF_LEGACY : '') : cfErr ? 'nicht erreichbar – ' + esc(cfErr.message || cfErr) : 'noch nicht geladen'} · außerhalb von DE/AT/IT/NL keine Daten</li>`;
}

// ---------- Preis erfassen ----------
let priceSt = null, priceCur = 'dc';
// 3.5: vom Ladestopp aus in zwei Schritten. Tesla-Preise gelten nur im Preisfenster der geplanten Ankunft; das Fenster stammt aus dem gespeicherten Tarif und ist änderbar.
function openPrice(id, at = null) {
  const c = last?.plan?.stops?.find(x => x.c.st.id === id)?.c || last?.cands.find(x => x.st.id === id); if (!c) return;
  priceSt = c.st; priceCur = c.cur || 'dc';
  const o = c.saved || c.offer || null, when = at || c.eta || last.when || new Date(), known = o && !o.assumed && o.energyOrig != null ? o.energyOrig : o && !o.assumed && (o.currency || 'EUR') === 'EUR' ? o.energyHi ?? o.energy : null, cur = o?.currency || c.st.kwi?.cur || 'EUR';
  const span = c.st.isTesla && c.st.kwi?.T ? kwiSpan(c.st.kwi, when) : null, f = v => String(v.toFixed(2)).replace('.', ','), st = o && !o.assumed ? priceState(o) : null;
  $('#pTitle').textContent = `Preis eintragen: ${stTitle(c.st).replace(/ – Tesla, Inc\.$/, '')}`;
  $('#pSub').textContent = `${span ? `Preis für ${span.from}–${span.to} Uhr${span.days ? ' an den markierten Wochentagen' : ''} – Preisfenster der geplanten Ankunft.` : 'Aktueller Preis an dieser Station.'}${known != null ? ` Bisher: ${f(known)} ${cur === 'EUR' ? '€' : cur}/kWh, ${st.text}${st.at ? ` (${st.at})` : ''}.` : ' Bisher kein Preis bekannt.'}`;
  $('#pKind').value = c.st.isTesla ? 'tesla' : o?.kind && [...$('#pKind').options].some(x => x.value === o.kind) ? o.kind : 'adhoc'; $('#pPay').value = c.st.isTesla ? 'tesla' : 'card'; // Standard „Karte (Form unklar)“ – Terminal nur, wenn selbst gesehen
  $('#pKwRow').hidden = !!c.st.maxKw && !c.st.ownKw; $('#pKw').value = c.st.ownKw || ''; $('#pScope').checked = false; $('#pScope').disabled = !c.st.cc || !c.st.op; $('#pVal').value = ''; $('#pFrom').value = span?.from || ''; $('#pTo').value = span?.to || ''; $('#pNote').value = ''; $('#pCur').value = cur; document.querySelectorAll('.pDay').forEach(x => { x.checked = !!span?.days?.includes(+x.value); }); $('#pUntil').value = '';
  const same = $('#pSame'); same.hidden = known == null; same.dataset.v = known ?? ''; same.textContent = known == null ? '' : `${f(known)} ${cur === 'EUR' ? '€' : cur} stimmt noch`; $('#pMore').open = false;
  $('#dlgPrice').showModal();
}
$('#pSame').addEventListener('click', () => { $('#pVal').value = $('#pSame').dataset.v; });
$('#dlgPrice').addEventListener('close', () => {
  if ($('#dlgPrice').returnValue !== 'save' || !priceSt) return;
  const v = Number($('#pVal').value.replace(',', '.'));
  const from = $('#pFrom').value, to = $('#pTo').value;
  const kw = $('#pKwRow').hidden ? null : Number($('#pKw').value) || null;
  const r = addUserPrice(priceSt, { kw, energy: v, currency: $('#pCur').value.toUpperCase() || 'EUR', kind: $('#pKind').value, payment: [$('#pPay').value], note: $('#pNote').value, window: from && to ? { from, to } : null, scope: $('#pScope').checked ? 'operator' : 'station', days: [...document.querySelectorAll('.pDay:checked')].map(x => +x.value), validUntil: $('#pUntil').value || null, current: priceCur });
  if (!r.ok) { say(r.error, true); return; }
  renderResearch(); rerun(); say('Eigener Preis gespeichert – Ladeplan neu berechnet.');
});

function rerun() {
  if (!last) return; if (last.key && last.key !== queryKey(last.mode)) return research(); // anderer Filter (zweites Fenster, Sicherung): neu suchen – Nachrechnen ließe nur weg
  for (const r of last.optSet?.all || last.optSet?.routes || [last]) r._prices = null; // Preise/Tarife können sich geändert haben
  const c = ctx(last.when, last.mode === 'route');
  const all = last.base || last.cands; // auch durch den Komfortfilter ausgeblendete Stationen neu bewerten
  // candidate() = null: Station ist nach der Änderung nicht mehr zulässig (z. B. Kundenparkplätze abgeschaltet) und muss verschwinden
  const again = (x, extra) => { const n = candidate(x.st, c, x.detourKm, extra); return n && Object.assign(x, n); };
  if (last.mode === 'place') last.base = all.map(x => again(x, { dist: x.dist, roadKm: x.roadKm })).filter(Boolean);
  else last.base = all.map(x => again(x, { kmAlong: x.kmAlong, offRoute: x.offRoute, rp: x.rp })).filter(Boolean);
  if (last.mode === 'route' && last.trip) {
    for (const x of last.base) { const soc = socAtKm(S.car, x.kmAlong + (x.detourKm || 0) / 2); x.socArrive = soc; x.reachable = soc >= 5; const after = Math.min(S.car.capacityKWh, S.car.capacityKWh * soc / 100 + S.car.energyKWh); x.arriveDestPct = (after - (last.routeKm - x.kmAlong + (x.detourKm || 0) / 2) * last.trip.cons) / S.car.capacityKWh * 100; x.enough = x.arriveDestPct >= S.car.reservePct; }
  }
  finish(last);
}

// ---------- Recherche ----------
$('#mkPrompt').onclick = () => {
  if (!last) { $('#importMsg').textContent = 'Zuerst eine Suche ausführen.'; return; }
  const m = new Map();
  for (const c of last.cands) {
    if (c.offer && c.offer.status === STATUS.OK) continue;
    const k = `${c.st.op}|${c.st.cc}`; if (!c.st.op) continue;
    const g = m.get(k) || { op: c.st.op, cc: c.st.cc, cur: c.cur, kw: Math.round(c.st.maxKw || 0), addr: c.st.addr, n: 0 }; g.n++; m.set(k, g);
  }
  const ops = [...m.values()].sort((a, b) => b.n - a.n).slice(0, 12);
  const where = last.mode === 'place' ? last.where.short : `Strecke ${last.pts.map(p => p.short).join(' → ')}`;
  $('#prompt').value = ops.length ? researchPrompt({ place: where, operators: ops, date: localISO() }) : 'Alle Stationen haben bereits einen bestätigten Preis.';
  $('#prompt').hidden = false; $('#copyPrompt').hidden = false;
};
$('#copyPrompt').onclick = async () => { try { await navigator.clipboard.writeText($('#prompt').value); $('#importMsg').textContent = 'Prompt kopiert.'; } catch { $('#prompt').select(); $('#importMsg').textContent = 'Bitte manuell kopieren (markiert).'; } };
$('#importBtn').onclick = () => {
  const r = importResearch($('#answer').value, 'ai');
  $('#importMsg').textContent = `${r.added || 0} neu, ${r.replaced || 0} aktualisiert${r.errors.length ? ' · abgelehnt: ' + r.errors.join(' | ') : ''}`;
  if (r.added || r.replaced) { $('#answer').value = ''; renderResearch(); rerun(); }
};
function renderResearch() {
  const now = new Date();
  const all = [...shipped.map(e => ({ ...e, _sh: true })), ...loadResearch()];
  $('#researchList').innerHTML = all.map(e => {
    const st = e.historic ? STATUS.OLD : (now - new Date(e.checked)) / 864e5 > (e.maxAgeDays || 30) ? STATUS.OLD : e.confidence === 'bestaetigt' ? STATUS.OK : STATUS.HINT;
    return `<li><span>${badge(st)} <b>${esc(e.stationName || e.operator)}</b> ${esc(e.country || '')} ${esc((e.current || '').toUpperCase())} · ${e.upTo ? 'bis zu ' : ''}${eur(e.energy)} ${esc(e.currency)}/kWh · ${esc(e.kind || 'adhoc')}${e.window ? ' · ' + esc(e.window.from + '–' + e.window.to) : ''}<br><span class="small">${e.origin === 'user' ? 'eigene Erfassung' : e._sh ? 'mitgeliefert' : 'KI-Import'} · geprüft ${esc(new Date(e.checked).toLocaleString('de-DE'))}${e.source?.url ? ` · <a href="${safeUrl(e.source.url)}" target="_blank" rel="noopener">Quelle</a>` : ''}</span></span>${e._sh ? '' : `<button type="button" data-del="${esc(e.id)}">Löschen</button>`}</li>`;
  }).join('') || '<li>Noch keine Einträge.</li>';
}
$('#researchList').addEventListener('click', e => { const b = e.target.closest('[data-del]'); if (b) { removeResearch(b.dataset.del); renderResearch(); rerun(); } });

// ---------- Einstellungen ----------
const PAYS = [['tesla', 'Tesla-Konto'], ['visa', 'Visa'], ['mastercard', 'Mastercard'], ['girocard', 'Girocard'], ['maestro', 'Maestro'], ['applepay', 'Apple Pay'], ['googlepay', 'Google Pay'], ['paypal', 'PayPal'], ['apps', 'Betreiber-Apps'], ['rfid', 'Ladekarte']];
$('#btnSettings').onclick = async () => {
  if (!catalog) catalog = await loadCatalog(); // Einstellungen direkt nach dem Start: Tarifkatalog abwarten
  fillDlg(); $('#backupMsg').textContent = '';
  $('#dlgSettings').showModal();
};
function fillDlg() {
  $('#sCap').value = S.car.capacityKWh; $('#sDc').value = S.car.dcMaxKw; $('#sAc').value = S.car.acMaxKw; $('#sLossDc').value = S.car.lossPct ?? S.car.lossDcPct; $('#sLossAc').value = S.car.lossPct ?? S.car.lossAcPct; $('#sMaxChg').value = S.car.maxChargePct ?? 90; $('#sMass').value = S.car.massKg ?? 1900; $('#sRegen').value = S.car.regenPct ?? 60; $('#sHome').value = S.car.homePrice ?? ''; $('#sDest').value = S.car.destPrice ?? ''; $('#sPre').value = S.car.precondKWh;
  $('#sOcm').value = S.ocmKey; $('#sFx').value = Object.entries(S.fx).map(([k, v]) => `${k}=${v}`).join('; ');
  $('#sContracts').innerHTML = catalog ? catalog.providers.map(p => p.auto
    ? `<div class="contract"><b>${esc(p.name)}</b><span class="small">${S.profile.tesla ? '✓ ' : ''}${esc(p.note || '')}${S.profile.tesla ? '' : ' (Tesla-Konto im Zahlungsprofil ist derzeit nicht ausgewählt)'}</span></div>`
    : `<label class="contract">${esc(p.name)}<select data-contract="${esc(p.id)}"><option value="">kein Vertrag</option>${p.plans.filter(pl => pl.type !== 'adhoc').map(pl => `<option value="${esc(pl.id)}" ${S.contracts[p.id] === pl.id ? 'selected' : ''}>${esc(pl.name)}</option>`).join('')}</select>${p.hint ? `<span class="small seltxt hint">${esc(p.hint)}</span>` : ''}<span class="small seltxt" data-seltxt="${esc(p.id)}"></span></label>`).join('') + '<p class="small warn" id="sContractsOverlap" hidden></p>' : '<p class="small">Tarifkatalog nicht ladbar.</p>';
  const selTxt = sel => { const p = catalog?.providers.find(x => x.id === sel.dataset.contract), pl = p?.plans.find(x => x.id === sel.value), t = document.querySelector(`[data-seltxt="${sel.dataset.contract}"]`);
    if (t) t.textContent = pl ? `${pl.name} · ${planTypeText(pl)}${pl.eligibility ? ' · ' + pl.eligibility : ''}${pl.unknown || pl.unknownStation ? ' · ' + (pl.unknown || pl.unknownStation) : ''}` : ''; };
  const overlap = () => { const el = $('#sContractsOverlap'); if (!el) return; const val = id => document.querySelector(`[data-contract="${id}"]`)?.value;
    const t = (catalog?.providers || []).filter(p => p.overlap && val(p.id) && val(p.overlap.with)).map(p => p.overlap.text).join(' '); el.textContent = t; el.hidden = !t; };
  document.querySelectorAll('[data-contract]').forEach(sel => { selTxt(sel); sel.onchange = () => { selTxt(sel); overlap(); }; });
  overlap();
  $('#sOcm').type = 'password'; $('#sOcmShow').textContent = 'Anzeigen';
  $('#sPay').innerHTML = PAYS.map(([k, l]) => `<label><input type="checkbox" data-pay="${k}" ${S.profile[k] ? 'checked' : ''}>${l}</label>`).join('');
  storageInfo().then(i => { $('#sStore').innerHTML = !i.writable ? '<b>Speichern nicht möglich</b> – vermutlich privater Safari-Modus. Schlüssel und Einstellungen gelten nur bis zum Schließen des Tabs.'
    : i.standalone ? `Gespeichert in dieser Home-Bildschirm-App${i.persisted ? ' (dauerhafter Speicher gewährt)' : ''}. Safari-Tabs haben einen eigenen, getrennten Speicher.`
    : 'Gespeichert in Safari auf diesem Gerät. Achtung: Safari löscht Website-Daten nach 7 Tagen ohne Nutzung, im privaten Modus beim Schließen des Tabs. Die Home-Bildschirm-App ist davon nicht betroffen, hat aber einen eigenen Speicher – Schlüssel dort einmal eintragen.'; }).catch(() => { });
  renderHist();
}
$('#dlgSettings').addEventListener('close', () => {
  if ($('#dlgSettings').returnValue !== 'save') return;
  const n = id => Number($(id).value.replace(',', '.'));
  Object.assign(S.car, { capacityKWh: n('#sCap') || 57.5, dcMaxKw: n('#sDc') || 170, acMaxKw: n('#sAc') || 11, lossPct: null, lossDcPct: n('#sLossDc') ?? 6, lossAcPct: n('#sLossAc') ?? 10, maxChargePct: Math.min(100, Math.max(50, n('#sMaxChg') || 90)), massKg: n('#sMass') || 1900, regenPct: n('#sRegen') ?? 60, homePrice: $('#sHome').value.trim() === '' ? null : n('#sHome'), destPrice: $('#sDest').value.trim() === '' ? null : n('#sDest'), precondKWh: n('#sPre') || 0 });
  $('#tCap').value = S.car.capacityKWh; $('#rtPrice').value = S.car.destPrice ?? ''; // gleiche Werte in „Reise & Vorlieben“
  S.ocmKey = $('#sOcm').value.trim();
  S.fx = Object.fromEntries($('#sFx').value.split(/[;,\n]/).map(s => s.split('=').map(x => x.trim())).filter(([k, v]) => /^[A-Z]{3}$/i.test(k) && +v > 0).map(([k, v]) => [k.toUpperCase(), +v]));
  document.querySelectorAll('[data-pay]').forEach(i => { S.profile[i.dataset.pay] = i.checked; });
  document.querySelectorAll('[data-contract]').forEach(i => { if (i.value) S.contracts[i.dataset.contract] = i.value; else delete S.contracts[i.dataset.contract]; });
  if (!saveSettings(S, { setKey: true })) say('Einstellungen konnten nicht dauerhaft gespeichert werden (privater Safari-Modus oder Speicher voll). Sie gelten nur bis zum Schließen.', true);
  else if (S.ocmKey) storageInfo().catch(() => { });
  rerun();
});
$('#exportBtn').onclick = async () => { const t = exportAll({ withJournal: $('#exJournal').checked }); $('#backup').value = t; try { await navigator.clipboard.writeText(t); } catch { } };
// 3.9.0: Der Dialog zeigt danach die eingespielten Werte. Vorher blieben die alten stehen, und „Speichern“ überschrieb damit Fahrzeug, Verträge, Zahlungswege und Kurse der Sicherung.
$('#restoreBtn').onclick = () => {
  const m = $('#backupMsg'), w = $('#when').value; let t = 'Sicherung eingespielt.';
  try { importAll($('#backup').value); S = loadSettings(); fillForm(); if (planned) $('#when').value = w; fillDlg(); renderResearch(); renderJournal(); rerun(); m.className = 'small'; }
  catch (e) { t = e instanceof SyntaxError ? 'Keine ChargeCompare-Sicherung: Der Text ist unvollständig oder kein Export dieser App.' : e.message; m.className = 'small warn'; }
  m.textContent = t; say(t, m.className !== 'small');
};

// Änderungen aus einem anderen Fenster übernehmen; nach Rückkehr aus dem Seiten-Cache neu lesen
// 3.9.0: auch ins Formular. Sonst zeigte es weiter die alten Werte, und die nächste Suche in diesem Fenster speicherte sie über die neueren. Hier Eingetipptes, noch nicht Gespeichertes bleibt stehen.
let foreign = false, seen = null;
const stored = () => { try { return localStorage.getItem(lsKey('settings')); } catch { return null; } };
const showForeign = () => { if (foreign && !stale() && !document.hidden && !$('#go').disabled) { foreign = false; rerun(); } };
function takeStored() {
  const F = [...document.querySelectorAll('#search input[id],#search select[id]')].filter(e => e.id !== 'when' || planned), get = e => e.type === 'checkbox' ? e.checked : e.value, put = (e, v) => { if (e.type === 'checkbox') e.checked = v; else e.value = v; };
  const here = F.map(get); fillForm(); const old = F.map(get); S = loadSettings(); fillForm(); F.forEach((e, i) => { if (here[i] !== old[i]) put(e, here[i]); });
  socPaint(); summarize(); depPaint(); foreign = true; showForeign();
}
window.addEventListener('storage', e => { if (e.key === lsKey('settings') || e.key === null) takeStored(); });
window.addEventListener('pageshow', e => { if (e.persisted) takeStored(); });
document.addEventListener('visibilitychange', () => { const v = stored(); if (document.hidden) seen = v; else { if (seen !== null && v !== seen) takeStored(); showForeign(); } }); // eingefrorene Fenster (iPhone) erhalten keine Meldung

// ---------- Eingabe-Entwurf (nur Sitzung) ----------
// Ort/Start/Ziel bleiben bei Neuladen derselben Sitzung (z. B. nach Rückkehr aus den iPhone-Einstellungen oder Service-Worker-Update) erhalten; vor „letzte Suche“.
const DRAFT = lsKey('draft'), DRAFT_IDS = ['#place', '#from', '#to'];
function saveDraft() {
  try { sessionStorage.setItem(DRAFT, JSON.stringify({ t: Date.now(), mode, dep: planned ? $('#when').value : '', f: DRAFT_IDS.map(s => [s, $(s).value, $(s).dataset.ac || null]) })); } catch { }
}
function restoreDraft() {
  try {
    const d = JSON.parse(sessionStorage.getItem(DRAFT) || 'null'); if (!d || Date.now() - d.t > 6 * 3600e3) return false;
    if (d.dep && new Date(d.dep) > new Date()) { planned = true; $('#when').value = d.dep; depPaint(); } // 3.7 geplanter Reiseantritt bleibt, solange er in der Zukunft liegt
    for (const [s, v, ac] of d.f) { if (!v) continue; $(s).value = v; if (ac) $(s).dataset.ac = ac; }
    if (d.mode === 'route') setMode('route'); return d.f.some(x => x[1]);
  } catch { return false; }
}
for (const s of DRAFT_IDS) $(s).addEventListener('input', saveDraft);
document.addEventListener('ccpick', saveDraft); $('#when').addEventListener('change', saveDraft);

// ---------- 3.5.1 Versionswächter: nie mit einem veralteten Programm rechnen oder dessen Ergebnis stehen lassen ----------
const SNAP = lsKey('weiter'); let renewing = null;
function keepInputs(run) {
  saveDraft();
  try { sessionStorage.setItem(SNAP, JSON.stringify({ t: Date.now(), run, rm: shownMode(), dep: planned, mode, gps: gpsPos && { ...gpsPos }, vias: [...document.querySelectorAll('.viaIn')].map(i => i.value), skip: [...skip], f: [...document.querySelectorAll('#search input[id],#search select[id]')].filter(e => e.type !== 'file').map(e => [e.id, e.type === 'checkbox' ? e.checked : e.value]) })); } catch { }
}
// true = Seite wird neu geladen. Neustart erst, wenn das Ergebnis gesichert ist; ohne Antwort in ms wird normal gerechnet und die späte Antwort nachgeholt.
function outdated(ms = 0, maxAge = 30e3) {
  if (renewing) return renewing;
  const act = c => c.s !== 'old' ? false : renewing ||= (async () => {
    const run = !!last || $('#go').disabled; keepInputs(run); say('Neue Programmversion wird geladen …'); document.dispatchEvent(new CustomEvent('cc:prices', { detail: 'Neue Programmversion wird geladen …' }));
    const r = await build.renew(c.to); if (r === true) return new Promise(() => { }); // Seite lädt neu
    if (r === 'later') { say('Neue Programmversion wird noch bereitgestellt.'); setTimeout(() => { renewing = null; outdated(0, 0); }, 2e4); return false; }
    try { sessionStorage.removeItem(SNAP); } catch { } oldBanner(); setTimeout(() => { renewing = null; }, 6e5); return false;
  })();
  // Zeitgrenze gilt nur für die Abfrage; steht „veraltet“ fest, wird auf die Neuladung gewartet statt ein altes Ergebnis zu zeigen
  const p = build.check(maxAge); p.then(act); return ms ? Promise.race([p, new Promise(r => setTimeout(() => r({ s: 'unknown' }), ms))]).then(act) : p.then(act);
}
// Aktualisierung zweimal ohne Erfolg: bleibender Hinweis über der ganzen Breite, Rechnen bleibt möglich (unterwegs nie aussperren)
function oldBanner() {
  if ($('#ccOld')) return; const b = document.createElement('button'); b.id = 'ccOld'; b.type = 'button'; b.setAttribute('role', 'alert');
  b.textContent = `Veraltete Programmversion ${VERSION} – Empfehlungen nicht verlässlich. Tippen zum Neuladen; hilft das nicht, App ganz schließen und neu öffnen.`;
  b.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:9999;border:0;border-radius:0;padding:14px 16px calc(14px + env(safe-area-inset-bottom));background:#b3261e;color:#fff;font:600 15px system-ui;text-align:left';
  b.onclick = () => { keepInputs(!!last); location.reload(); }; document.body.append(b);
}
function resume(noRun = false) {
  let s = null; try { s = JSON.parse(sessionStorage.getItem(SNAP) || 'null'); sessionStorage.removeItem(SNAP); } catch { }
  if (!s || Date.now() - s.t > 3e5) return;
  setMode(s.mode); for (const [id, v] of s.f) { const e = document.getElementById(id); if (!e) continue; if (e.type === 'checkbox') e.checked = v; else if (e.value !== v) e.value = v; }
  if (s.dep) { planned = true; depPaint(); } else depNow();
  if (s.vias.length && !document.querySelector('.viaIn')) s.vias.forEach(addVia); if (s.gps) gpsPos = s.gps; for (const [k, v] of s.skip) skip.set(k, v);
  if (s.run && !noRun) restart(s.rm || mode); // gezeigtes oder laufendes Ergebnis, auch wenn der andere Reiter gewählt war
}
build.watchWorker();
document.addEventListener('visibilitychange', () => { if (!document.hidden) { outdated(0, 2000); build.updateWorker(); } });
window.addEventListener('pageshow', e => { if (e.persisted) outdated(0, 2000); });
// Dauerhaft sichtbare Seite (Tesla): alle zehn Minuten, aber nie während einer Eingabe
setInterval(() => { if (!document.hidden && !$('#go').disabled && !document.activeElement?.matches?.('input,textarea,select')) outdated(); }, 6e5);
app.build = build.BUILD; app.outdated = outdated; const askName = x => { const id = /^contracts\.(.+)$/.exec(x.p)?.[1]; return id ? `Tarif ${(catalog?.providers || []).find(p => p.id === id)?.name || ''}`.trim() : x.name; };
app.store = { diff: () => testDiff(), gone: () => testGone(), take: () => takeTest(), ask: () => [...new Set(askTest().map(askName))], answer: yes => answerTest(yes), named: askTest().length ? loadCatalog().then(c => { catalog ||= c; }).catch(() => { }) : null, say: (m, bad) => say(m, bad), info: storageInfo, state: () => build.check(5000) };

// ---------- Start ----------
(async () => {
  fillForm();
  // letzte Eingaben sofort (vor jedem Netzabruf) wiederherstellen – sonst würde ein früher Tipp auf „Ort / PLZ“ überschrieben
  const l = loadLast();
  if (l?.mode === 'route') { setMode('route'); $('#from').value = l.from || ''; $('#to').value = l.to || ''; (l.vias || []).forEach(addVia); }
  else if (l?.place) $('#place').value = l.place;
  if (adopted) say(`${adopted.names ? `Aus dem Testzugang übernommen: ${adopted.names.join(', ')}.` : adopted.car ? `Fahrzeugwerte übernommen: ${eur(S.car.capacityKWh, 1)} kWh · ${eur(S.car.consumption, 1)} kWh/100 km.` : 'Gespeicherte Einstellungen übernommen.'}`);
  restoreDraft(); // Sitzungsentwurf hat Vorrang vor der letzten Suche
  const veh = fromHash(location.hash); // Akkustand aus einem Link: nur lokal übernehmen, danach aus der Adresse entfernen
  if (veh) { $('#socR').value = veh.socPct; $('#socR').dispatchEvent(new Event('input', { bubbles: true })); if (l?.mode !== 'place') setMode('route'); history.replaceState(null, '', location.pathname + location.search); say(`Akkustand ${veh.socPct} % aus dem Link übernommen.`); }
  try { shipped = (await fetchIn(dataUrl('data/research/tariffs.json'), { cache: 'no-cache' }, 8000)).entries || []; } catch { shipped = []; }
  catalog = await loadCatalog();
  await loadFx();
  renderResearch(); resume(!!geoGot && !geoGot.map); geoReturn(); outdated();
  (window.requestIdleCallback || (f => setTimeout(f, 1200)))(() => warmUp());
  storageInfo().catch(() => { }); // dauerhaften Speicher anfragen (ohne Rückfrage an den Nutzer)
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || (PROTECTED && isSecureContext))) {
    // Updates zuverlässig laden: SW-Skript nie aus dem HTTP-Cache, bei jeder Rückkehr in die App auf neue Version prüfen.
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => {
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => { }); });
    }).catch(() => { });
    let had = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!had) { had = true; return; } // Erstinstallation: nichts zu tun
      // Nie mitten in eine Eingabe oder Berechnung hinein neu laden: nur wenn die App im Hintergrund ist, sonst Hinweis zum Tippen.
      const reloadWhenHidden = () => { if (document.visibilityState === 'hidden') location.reload(); };
      if (document.visibilityState === 'hidden') return location.reload();
      document.addEventListener('visibilitychange', reloadWhenHidden);
      const v = $('#ver'); v.textContent = `v${VERSION} · Update bereit – tippen`; v.style.cursor = 'pointer'; v.onclick = () => location.reload();
    });
  }
})();
$('#ver').textContent = 'v' + VERSION;
// 2.13 privater Zugang: Konto-Bereich (nur in der geschützten Version; Sitzung serverseitig, HttpOnly-Cookie)
if (PROTECTED) {
  $('#acct').hidden = false;
  if (document.querySelector('meta[name="cc-role"]')?.content === 'admin') $('#adminLink').hidden = false;
  const api = (u, m = 'GET') => fetch(u, { method: m, headers: { 'X-CC': '1', 'Content-Type': 'application/json' }, credentials: 'same-origin', cache: 'no-store' });
  api('api/me').then(r => r.ok ? r.json() : null).then(me => { if (me) $('#acctInfo').textContent = `Angemeldet als ${me.name} · Sitzung gültig bis ${new Date(me.expires).toLocaleDateString('de-DE')}`; }).catch(() => { });
  $('#devCodeBtn').onclick = async () => {
    try { const r = await api('api/device-code', 'POST'), j = await r.json(); if (!r.ok) throw new Error(j.error);
      $('#devCode').hidden = false; $('#devCode').textContent = `Gerätecode: ${j.code} – gültig bis ${new Date(j.expires).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr, nur einmal verwendbar. Eingabe unter ${location.origin}/login`;
    } catch (e) { say(e.message || 'Code konnte nicht erzeugt werden', true); }
  };
  $('#logoutBtn').onclick = async () => {
    if (!confirm('Auf diesem Gerät abmelden? Persönliche Einstellungen bleiben auf dem Gerät gespeichert.')) return;
    try { await api('api/logout', 'POST'); } catch { }
    try { for (const k of await caches.keys()) await caches.delete(k); } catch { }
    location.replace('login');
  };
  if (new URLSearchParams(location.search).has('welcome')) { history.replaceState(null, '', location.pathname); say('Willkommen! Zugang auf diesem Gerät aktiv (30 Tage). Für die Home-Bildschirm-App: Einstellungen → Zugang → Gerätecode.'); }
}
// „↑ Zur Karte“: erscheint, sobald die Karte nach oben aus dem Bild gescrollt ist; springt ohne Neuberechnung zurück (Ausschnitt/Zoom/Auswahl bleiben).
{
  const btn = $('#toMap'), mapEl = $('#map');
  const upd = () => { const r = mapEl.getBoundingClientRect(); btn.hidden = !(r.bottom < 0 && !document.querySelector('dialog[open]')); };
  addEventListener('scroll', upd, { passive: true }); addEventListener('resize', upd);
  btn.onclick = () => { mapEl.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); btn.hidden = true; };
}
// 2.27: „Zur Suche“ / „Zur Karte“ in allen Ansichten (Ergebnisse, Tesla-Modus, Dialoge): ohne Neuberechnung, Dialog wird geschlossen, ausgeblendete Karte wird eingeblendet
document.addEventListener('click', e => {
  const b = e.target.closest('[data-jump]'); if (!b) return;
  b.closest('dialog')?.close();
  const behavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
  if (b.dataset.jump === 'map') {
    if (!$('#map').getClientRects().length) { document.documentElement.classList.add('showmap'); syncQuick(); if (mapStale && last) renderMap(last); }
    setTimeout(() => { map.invalidateSize(); $('#map').scrollIntoView({ behavior, block: 'start' }); }, 30);
  } else { scrollTo({ top: 0, behavior }); document.querySelector('#search button[role=tab].on')?.focus({ preventScroll: true }); }
});
$('#showOld').addEventListener('change', () => { if (last) renderMap(last); });
$('#showDown').addEventListener('change', () => { if (last) { renderMap(last); renderAll(last); } });
$('#autoMap').checked = S.autoMap !== false;
$('#autoMap').addEventListener('change', e => { S.autoMap = e.target.checked; saveSettings(S); if (S.autoMap && last?.mode === 'place') loadViewport(); });

// ---------- Ladeprotokoll (2.7, freiwillig, nur lokal) ----------
const pctS = v => v == null ? '–' : (v >= 0 ? '+' : '') + v.toLocaleString('de-DE', { maximumFractionDigits: 1 }) + ' %';
const eurSg = v => (v >= 0 ? '+' : '−') + eur(Math.abs(v)) + ' €';
function renderJournal() {
  const list = loadJournal(), ag = aggregate(list);
  $('#jAgg').innerHTML = ag.total ? `<b>Auswertung</b> (${ag.total.n} Ladevorgang${ag.total.n === 1 ? '' : 'e'} mit Ist-Werten${ag.total.limited ? `, davon ${ag.total.limited} eingeschränkt vergleichbar` : ''}): Abweichung gesamt ${eurSg(ag.total.diff)}, im Mittel ${pctS(ag.total.meanPct)}, effektiv ${eur(ag.total.effective, 3)} €/kWh${ag.total.note ? ' – ' + esc(ag.total.note) : ''}.
    <table class="jag"><thead><tr><th>Betreiber · Tarifart</th><th>n</th><th>Abw.</th><th>Ø %</th><th>€/kWh eff.</th></tr></thead><tbody>${ag.groups.map(g => `<tr><td>${esc(g.op)} · ${esc(g.kind)}</td><td>${g.n}</td><td>${eurSg(g.diff)}</td><td>${pctS(g.meanPct)}</td><td>${eur(g.effective, 3)}</td></tr>`).join('')}</tbody></table>
    <span>Verglichen wird jeder Ladevorgang nur mit seiner eigenen Prognose (auf die abgerechnete Energiemenge normalisiert); unterschiedliche Tarife oder Mengen werden nicht direkt verglichen. Ladeverluste werden nicht aus der SoC-Anzeige abgeleitet.</span>` : 'Noch keine Ladevorgänge mit Ist-Werten.';
  $('#jList').innerHTML = list.map(e => {
    const when = new Date(e.created).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' });
    if (e.type === 'note') return `<li><b>Beobachtung</b> ${esc(when)} · ${esc(e.station.name || '')}: ${esc(e.note)} <button type="button" data-jdel="${esc(e.id)}">Löschen</button></li>`;
    const f = e.forecast, v = evaluate(e);
    return `<li><b>${esc(e.station.name)}</b>${e.station.op && e.station.op !== e.station.name ? ' · ' + esc(e.station.op) : ''} · ${esc(when)}<br>
      <span class="small">Prognose: ${esc(f.kindLabel || f.kind)} · ${esc((f.payText || "").slice(0, 80))} · ${f.upTo ? '≤ ' : f.pclass === 'hint' ? '≈ ' : f.pclass === 'own' ? '✎ ' : ''}${eur(f.energy)} €/kWh (${esc(f.status)}${f.pclass && f.pclass !== 'ok' ? ' · ' + PCLASS[f.pclass] : ''}, Quelle ${esc(f.source)}${f.priceDate ? ', Stand ' + new Date(f.priceDate).toLocaleDateString('de-DE') : ''}) · ${eur(f.kWh, 1)} kWh · ≈ ${f.minutes} min · ${f.session ? 'Start ' + eur(f.session) + ' € · ' : ''}${f.timeFee ? 'Zeit ' + eur(f.timeFee) + ' € · ' : ''}<b>≈ ${eur(f.total)} €</b>${f.feesKnown ? '' : ' · Nebenkosten nicht gemeldet'}</span>
      ${v ? `<br><span class="small">Ist: ${eur(e.actual.kWh, 2)} kWh · <b>${eur(e.actual.amount)} €</b>${e.actual.minutes ? ' · ' + e.actual.minutes + ' min' : ''}${e.actual.socStart != null ? ` · SoC ${e.actual.socStart}→${e.actual.socEnd ?? '?'} %` : ''}${e.actual.note ? ' · „' + esc(e.actual.note) + '“' : ''}<br>
        Prognose ursprünglich ${eur(v.original)} € · normalisiert auf ${eur(e.actual.kWh, 2)} kWh: ${eur(v.normalized)} € · Abweichung ${eurSg(v.diff)} (${pctS(v.pct)}) · effektiv ${eur(v.effective, 3)} €/kWh statt ${eur(v.forecastPerKWh, 3)} €/kWh${v.limited ? ' · <b>eingeschränkt vergleichbar</b>: ' + esc(v.why.join('; ')) : ''}</span>`
      : `<form class="jact row" data-jact="${esc(e.id)}"><input name="kWh" inputmode="decimal" placeholder="abgerechnet kWh" required><input name="amount" inputmode="decimal" placeholder="Betrag €" required><input name="minutes" inputmode="numeric" placeholder="Dauer min (opt.)"><input name="socStart" inputmode="numeric" placeholder="SoC Start % (opt.)"><input name="socEnd" inputmode="numeric" placeholder="SoC Ende % (opt.)"><input name="note" placeholder="Bemerkung (opt.)" maxlength="300"><button type="submit">Ist-Werte speichern</button></form>`}
      <button type="button" data-jdel="${esc(e.id)}">Löschen</button></li>`;
  }).join('');
}
$('#jList').addEventListener('submit', ev => {
  const f = ev.target.closest('[data-jact]'); if (!f) return; ev.preventDefault();
  const v = Object.fromEntries([...new FormData(f)].map(([k, x]) => [k, k === 'note' ? x : String(x).replace(',', '.').trim()]));
  try { setActual(f.dataset.jact, v); renderJournal(); } catch (e) { say(e.message, true); }
});
$('#jList').addEventListener('click', ev => { const b = ev.target.closest('[data-jdel]'); if (b) { removeEntry(b.dataset.jdel); renderJournal(); } });
$('#jObs').addEventListener('submit', ev => { ev.preventDefault(); try { addObservation({ place: $('#jObsPlace').value, note: $('#jObsNote').value }); $('#jObsNote').value = ''; renderJournal(); } catch (e) { say(e.message, true); } });
$('#jClear').onclick = () => { if (confirm('Gesamtes Ladeprotokoll auf diesem Gerät löschen?')) { clearJournal(); renderJournal(); } };
renderJournal();

// ---------- Standort (2.7) ----------
let gpsPos = null, stopFollow = null;
const gpsLayer = L.layerGroup().addTo(map);
map.createPane('gpsPane').style.zIndex = 650; // Standortpunkt über den Stationsmarkern (antippbar)
function showGps(p) {
  gpsLayer.clearLayers();
  L.circle([p.lat, p.lon], { radius: Math.max(p.acc, 5), color: '#1a73e8', weight: 1, fillColor: '#1a73e8', fillOpacity: 0.12, interactive: false }).addTo(gpsLayer);
  L.circleMarker([p.lat, p.lon], { radius: 7, color: '#fff', weight: 2, fillColor: '#1a73e8', fillOpacity: 1, pane: 'gpsPane' }).bindTooltip(`Aktueller Standort (±${p.acc} m) – antippen zum Zentrieren`)
    .on('click', () => centerOnGps()).addTo(gpsLayer);
}
// 2.7.1: Karte einmalig auf den Standort zentrieren – Zoom und Filter bleiben, Stationen im neuen Ausschnitt werden
// über das normale Kartenausschnitt-Nachladen ergänzt; keine dauerhafte Zentrierung beim Verschieben.
async function centerOnGps() {
  userAct = Date.now(); // Antippen = Nutzergeste -> Ausschnitt wird nachgeladen
  if (!gpsPos) {
    if (needsPage()) return app.geoPage();
    try { say('Standort wird bestimmt …'); gpsPos = await locate({ maxAge: 15000 }); showGps(gpsPos); }
    catch (e) { say(errText(e), true); return; }
  }
  if (!last) return gpsSearch(); // noch kein Ergebnis: Suche am Standort
  map.setView([gpsPos.lat, gpsPos.lon], map.getZoom());
  say(`Karte auf aktuellen Standort zentriert (±${gpsPos.acc} m).`);
}
const GpsCtl = L.Control.extend({ options: { position: 'topleft' }, onAdd() {
  const b = L.DomUtil.create('button', 'gpsctl'); b.type = 'button'; b.title = 'Auf aktuellen Standort zentrieren'; b.setAttribute('aria-label', b.title); b.textContent = '◎';
  L.DomEvent.disableClickPropagation(b); L.DomEvent.on(b, 'click', () => centerOnGps()); return b; } });
new GpsCtl().addTo(map);
let geoForce = false; const forced = () => { const f = geoForce; geoForce = false; return f; }; // nur auf ausdrücklichen Wunsch trotz bekannter iOS-Sperre
app.geoForce = () => { if (spent()) return app.geoPage(); geoForce = true; $(mode === 'route' ? '#gpsFrom' : '#gpsBtn').click(); };
// 3.4.4: Standort ohne Browser-Freigabe – auf der Karte gewählter Punkt für Umkreissuche bzw. Start der Strecke; der letzte Punkt bleibt nur auf diesem Gerät
app.lastPick = () => { try { return JSON.parse(localStorage.getItem(lsKey('geo.pick'))); } catch { return null; } };
app.pickHere = c => {
  const v = `${c.lat.toFixed(4)}, ${c.lng.toFixed(4)}`; try { localStorage.setItem(lsKey('geo.pick'), JSON.stringify([+c.lat.toFixed(4), +c.lng.toFixed(4)])); } catch { }
  if (mode === 'route') { setFieldValue($('#from'), v); delete $('#from').dataset.ac; saveDraft(); say('Start: gewählter Kartenpunkt – Ziel eingeben und berechnen.'); return; }
  setFieldValue($('#place'), v); delete $('#place').dataset.ac; saveDraft(); $('#search').requestSubmit();
};
// 3.7.3: Diese Seite wurde schon abgelehnt → neues Hauptdokument (standort.html) mit einem Antippen; Eingaben kommen mit und stehen danach wieder da
app.geoPage = () => {
  keepInputs(!!last); saveDraft(); const u = new URL(location.href); u.searchParams.delete('standort');
  try { sessionStorage.setItem(lsKey('geo.ask'), JSON.stringify({ mode, back: u.pathname + u.search, v: VERSION, pick: !!document.documentElement.dataset.cockpit })); } catch { }
  location.assign(document.querySelector('meta[name="cc-standort"]')?.content || 'standort.html');
};
const geoFail = e => say(errText(e), true);
async function gpsSearch(auto) {
  if (auto !== true && needsPage()) return app.geoPage();
  try {
    say('Standort wird bestimmt …');
    gpsPos = await locate({ maxAge: 15000, force: forced(), auto: auto === true }); showGps(gpsPos);
    setMode('place'); setFieldValue($('#place'), GPS_LABEL); saveDraft(); $('#search').requestSubmit();
  } catch (e) { geoFail(e); }
}
$('#gpsBtn').onclick = gpsSearch;
$('#gpsFrom').onclick = async () => {
  if (needsPage()) return app.geoPage();
  try { say('Standort wird bestimmt …'); gpsPos = await locate({ maxAge: 15000, force: forced() }); showGps(gpsPos); setFieldValue($('#from'), GPS_LABEL); saveDraft(); say(`Start: aktueller Standort (±${gpsPos.acc} m) – Ziel eingeben und berechnen.`); }
  catch (e) { geoFail(e); }
};
// Mitführen: nur Punkt aktualisieren – Karte springt nicht, keine neue Suche, keine Speicherung
function setFollow(on, tap = false) {
  if (stopFollow) { stopFollow(); stopFollow = null; }
  if (on) stopFollow = follow(p => { gpsPos = p; showGps(p); }, e => { say(errText(e), true); $('#gpsFollow').checked = false; S.gps.follow = false; saveSettings(S); }, tap);
}
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (stopFollow) { stopFollow(); stopFollow = null; } } else if (S.gps.follow && !lastDenied()) setFollow(true); });
// Nach einer Ablehnung nie von selbst fragen (Start, Mitführen, Rückkehr): iOS wertet jede Anfrage als neuen Versuch
if (S.gps.follow && !lastDenied()) setFollow(true);
let willResume = false, geoGot = null; try { willResume = !!sessionStorage.getItem(SNAP); geoGot = JSON.parse(sessionStorage.getItem(lsKey('geo.pos')) || 'null'); sessionStorage.removeItem(lsKey('geo.pos')); } catch { }
if (geoGot && !(Date.now() - geoGot.t < 12e4)) geoGot = null;
// Rückkehr von standort.html: läuft nach dem Wiederherstellen der Eingaben (resume)
function geoReturn() {
  const g = geoGot; geoGot = null; if (!g) return; setMode(g.mode === 'route' ? 'route' : 'place');
  if (g.map) { app.wantPick = true; document.dispatchEvent(new CustomEvent('cc:pick')); return; }
  gpsPos = { lat: Math.round(g.lat * 1e4) / 1e4, lon: Math.round(g.lon * 1e4) / 1e4, acc: Math.round(g.acc || 0), at: g.at || Date.now() }; showGps(gpsPos);
  if (mode === 'route') { setFieldValue($('#from'), GPS_LABEL); saveDraft(); say(`Start: aktueller Standort (±${gpsPos.acc} m) – Ziel eingeben und berechnen.`); } else { setFieldValue($('#place'), GPS_LABEL); saveDraft(); $('#search').requestSubmit(); }
}
if (/^(place|route)$/.test(QS.get('standort') || '')) { setMode(QS.get('standort')); app.geoPage(); } // aus der Home-Bildschirm-App nach Safari gewechselt
else if (S.gps.onStart && !lastDenied() && !willResume && !geoGot) settled().then(() => { if (!last && !gpsPos && !$('#go').disabled && !lastDenied()) gpsSearch(true); });

// ---------- 2.9: OCM-Schlüssel nur auf bewusste Aktion anzeigen/kopieren; eigene historische Vergleichswerte (lokal) ----------
$('#sOcmShow').onclick = () => { const i = $('#sOcm'); i.type = i.type === 'password' ? 'text' : 'password'; $('#sOcmShow').textContent = i.type === 'password' ? 'Anzeigen' : 'Verbergen'; };
$('#sOcmCopy').onclick = async () => { try { await navigator.clipboard.writeText($('#sOcm').value); $('#sOcmCopy').textContent = 'Kopiert ✓'; setTimeout(() => { $('#sOcmCopy').textContent = 'Kopieren'; }, 1500); } catch { say('Kopieren nicht möglich', true); } };
function renderHist() {
  $('#sHist').innerHTML = (S.hist || []).map((h, i) => `<li>${badge(STATUS.OLD)} ${esc(h.label)}: ${eur(+h.energy)} €/kWh${h.match ? ` (Betreiber enthält „${esc(h.match)}“)` : ''} <button type="button" data-hdel="${i}">Löschen</button></li>`).join('') || '<li>Keine eigenen Vergleichswerte gespeichert.</li>';
}
$('#sHist').addEventListener('click', e => { const b = e.target.closest('[data-hdel]'); if (b) { S.hist.splice(+b.dataset.hdel, 1); saveSettings(S); renderHist(); } });
$('#sHistAdd').onclick = () => {
  const label = $('#sHistLabel').value.trim(), energy = Number($('#sHistVal').value.replace(',', '.')), match = $('#sHistOp').value.trim();
  if (!label || !(energy > 0 && energy < 5)) { say('Bezeichnung und Preis (€/kWh) angeben', true); return; }
  (S.hist ||= []).push({ label: label.slice(0, 80), energy, match: match.slice(0, 40) }); saveSettings(S); renderHist();
  $('#sHistLabel').value = ''; $('#sHistVal').value = ''; $('#sHistOp').value = '';
};

// 2.20: Schnellwahl (Tesla-Modus) – nur sichtbare Standard-Schaltflächen, alles auch per Touch; löst dieselbe Suche aus
function quickSubmit() { if ($('#go').disabled) return; $('#search').requestSubmit(); }
function setPlaceMode() { const b = document.querySelector('.seg button[data-mode=place]'); if (b && !b.classList.contains('on')) b.click(); }
function syncQuick() {
  const cur = $('#current')?.value; $('#tAc')?.setAttribute('aria-pressed', String(cur === 'ac')); $('#tDc')?.setAttribute('aria-pressed', String(cur === 'dc')); $('#tAll')?.setAttribute('aria-pressed', String(cur === 'any'));
  $('#tMap')?.setAttribute('aria-pressed', String(document.documentElement.classList.contains('showmap')));
  if ($('#tMap')) $('#tMap').textContent = document.documentElement.classList.contains('showmap') ? 'Karte ausblenden' : 'Karte anzeigen';
}
$('#tGps')?.addEventListener('click', () => { setPlaceMode(); setFieldValue($('#place'), GPS_LABEL); saveDraft(); quickSubmit(); });
const setCurrent = v => { $('#current').value = v; $('#current').dispatchEvent(new Event('change')); syncQuick(); if (!last) quickSubmit(); };
$('#tAc')?.addEventListener('click', () => setCurrent('ac'));
$('#tDc')?.addEventListener('click', () => setCurrent('dc'));
$('#tAll')?.addEventListener('click', () => setCurrent('any'));
for (const n of [30, 50]) $(`#tE${n}`)?.addEventListener('click', () => { $('#energy').value = n; readForm(); quickSubmit(); });
$('#tMap')?.addEventListener('click', () => { document.documentElement.classList.toggle('showmap'); syncQuick(); setTimeout(() => { map.invalidateSize(); if (mapStale && last) renderMap(last); }, 50); });
$('#tCheck')?.addEventListener('change', () => { if (last && $('#summary')?.dataset.run) renderSummary(last); });
$('#summary')?.addEventListener('click', e => { const b = e.target.closest('.sumPick'); if (b) showFacts(b.dataset.id); });
$('#current')?.addEventListener('change', syncQuick);
if (QS.get('pruef') === '1' && $('#tCheck')) $('#tCheck').checked = true;
if (TESLA) { document.title = 'ChargeCompare – Tesla'; syncQuick(); }

// 2.22: Orts-/PLZ-Vorschläge (ab 3 Zeichen, max. 5, lokal aus GeoNames) für Ortssuche, Start, Ziel und Zwischenziele
for (const sel of ['#place', '#from', '#to']) attachAutocomplete($(sel));

// 2.23: Ziel teilen – natives Teilen-Menü (iPhone: Tesla-App „An Fahrzeug senden“), sonst Text in die Zwischenablage + Kartenlinks
export async function shareDest(f, { nav = globalThis.navigator, notify = say } = {}) {
  const d = shareData(f);
  if (!d) { notify('Navigation nicht verfügbar: Koordinaten fehlen oder sind ungültig.'); return 'invalid'; }
  if (nav?.share && (!nav.canShare || nav.canShare(d))) {
    try { await nav.share(d); return 'shared'; } catch (e) { if (e?.name === 'AbortError') return 'aborted'; }
  }
  try { if (!nav?.clipboard?.writeText) throw new Error('clipboard unavailable'); await nav.clipboard.writeText(`${d.text}\n${d.url}`); notify('Teilen wird von diesem Browser nicht unterstützt – Adresse und Koordinaten wurden kopiert. Alternativ „Google Maps“ oder „Apple Karten“ öffnen.'); return 'copied'; }
  catch { notify(`Teilen nicht möglich – Ziel: ${d.text.replace(/\n/g, ' · ')}`); return 'shown'; }
}
document.addEventListener('click', e => {
  const b = e.target.closest('.shareDest'); if (!b || !last) return;
  const c = (last.cands || []).find(x => x.st.id === b.dataset.share); if (!c) return;
  e.preventDefault(); shareDest(stationFacts(c, last, S));
});

// ccMapControls v1
function ccRouteHeading(el,res) {
  if(res.mode!=='route') return;
  const pointName=p=>p?.short||p?.name||'';
  const a=pointName(res.pts?.[0]), b=pointName(res.pts?.at(-1));
  const title=el.querySelector('#sumTitle'), head=el.querySelector('#sumHead');
  if(!head||!title) return;
  title.textContent=a&&b ? a+' → '+b : 'Strecke';
  const p=res.plan, n=p?.stops?.length;
  let info='Kein vollständiger Ladeplan verfügbar.';
  if(!res.trip) info='Für den Ladeplan den Akkustand angeben.';
  else if(res.trip.noStop) info='Kein Ladestopp nötig.';
  else if(p && !p.infeasible && n && Number.isFinite(p.total)){
    info=n+(n===1?' Ladestopp':' Ladestopps')+' · Ladekosten Hinfahrt ca. '+
      p.total.toLocaleString('de-DE',{minimumFractionDigits:2,maximumFractionDigits:2})+' €';
    if(p.stops.some(s=>s.c?.offer?.status!=='BESTÄTIGT')) info+=' · Preisangaben vor dem Laden prüfen';
  }
  const compact=head.textContent.replace(/^Ergebnis für .*?:\s*/, '');
  head.textContent=info;
  const sub=document.createElement('p');
  sub.className='small';
  sub.textContent='Einzelvergleich je Station, unabhängig vom Ladeplan · '+compact;
  (el.querySelector('#sumCheck')||head).after(sub);
}
function ccMapControls() {
  const q=id=>document.getElementById(id);
  const form=q('search'), target=q('map'), go=q('go'), status=q('status'), toMap=q('toMap');
  if(!form || !target || !go || !status || q('ccSearchJump')) return;
  const button=(label,action)=>{
    const b=document.createElement('button'); b.type='button'; b.textContent=label;
    b.addEventListener('click',action);return b;
  };
  const top=button('↑ Zur Suche',()=>{
    const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({top:0,behavior:reduced?'instant':'smooth'});
    const tab=form.querySelector('button[role=tab].on');
    if(tab)tab.focus({preventScroll:true});
  });
  top.id='ccSearchJump'; top.setAttribute('aria-controls','search'); top.hidden=true;
  document.body.append(top);
  const panel=document.createElement('div'), label=document.createElement('span');
  panel.id='ccMapHint'; label.setAttribute('role','status');
  const start=button('Stationen anzeigen',()=>{ if(!go.disabled) form.requestSubmit(); });
  const locate=button('Standort verwenden',()=>{if(!go.disabled) q('gpsBtn')?.click();});
  const settings=button('Zu den Einstellungen',()=>q('btnSettings')?.click());
  panel.append(label,start,locate,settings);
  target.before(panel);
  const visible=()=>target.getClientRects().length>0;
  let queued=false;
  function refreshJump(){
    queued=false;
    const searchHidden=form.getBoundingClientRect().bottom<=
      (document.querySelector('header')?.getBoundingClientRect().bottom||0)+2;
    top.hidden=!searchHidden||!!document.querySelector('dialog[open]');
    top.classList.toggle('ccAbove',!!toMap&&!toMap.hidden&&toMap.getClientRects().length>0);
  }
  function queue(){if(!queued){queued=true;requestAnimationFrame(refreshJump);}}
  function refresh(){
    queue();
    panel.hidden=!visible();
    if(panel.hidden)return;
    const route=mode==='route', busy=go.disabled;
    const failed=status.classList.contains('err');
    const changed=last && last.mode!==mode;
    const none=last && !changed && !markers.size;
    const gap=none && last.gaps?.length, hid=none && app.notices().find(n=>n.act==='filter');
    const outside=last && !changed && markers.size && ![...markers.values()].some(m=>map.getBounds().contains(m.getLatLng()));
    const blocked=none && last.cands?.length && !q('showDown')?.checked;
    start.textContent=route?'Strecke berechnen':'Stationen anzeigen';
    start.hidden=busy;
    locate.hidden=route||busy||!q('gpsBtn');
    settings.hidden=true;
    if(busy)label.textContent='Suche läuft …';
    else if(failed)label.textContent=(last?'Vorheriges Ergebnis. ':'')+status.textContent;
    else if(!last||changed)label.textContent=(changed?'Karte zeigt die vorherige Suche. ':'')+(route?'Start und Ziel eingeben und Strecke berechnen.':'Ort oder PLZ eingeben oder den Standort verwenden.');
    else if(blocked)label.textContent='Stationen ausgeblendet. Filter für gestörte Stationen prüfen.';
    else if(gap)label.textContent='Keine Treffer. Mindestens eine Quelle antwortet gerade nicht, sie wird erneut abgefragt.';
    else if(hid)label.textContent=hid.text;
    else if(none)label.textContent='Keine passenden Stationen. Ladeleistung, AC/DC und Suchbereich prüfen.';
    else if(outside)label.textContent='Keine geladenen Stationen im Ausschnitt. Herauszoomen oder erneut berechnen.';
    else panel.hidden=true;
  }
  new MutationObserver(refresh).observe(status,{childList:true,subtree:true,attributes:true,attributeFilter:['class']});
  new MutationObserver(refresh).observe(go,{attributes:true,attributeFilter:['disabled']});
  if(toMap)new MutationObserver(queue).observe(toMap,{attributes:true,attributeFilter:['hidden']});
  new MutationObserver(queue).observe(document.body,{attributes:true,subtree:true,attributeFilter:['open']});
  document.addEventListener('click',ev=>{
    if(ev.target.closest?.('[data-mode],#tMap,#showDown,#showOld'))requestAnimationFrame(refresh);
  });
  addEventListener('scroll',queue,{passive:true});addEventListener('resize',refresh);
  map.on('moveend',refresh);
  if(typeof ResizeObserver!=='undefined')new ResizeObserver(refresh).observe(target);
  refresh();
}
ccMapControls();
