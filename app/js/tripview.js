// 3.0: Reiseansicht (HTML) – eine Quelle für Standardansicht, Tesla-Modus und Cockpit. Nur Darstellung der Ergebnisse aus planner.js, keine eigene Rechnung.
import { planMetrics, timeRate, priceState, STOP_OVERHEAD_MIN } from './core.js';
import { infraHtml } from './poi.js';
import { stopAdvice } from './advice.js';
import { DSTAT, tripOptions, tripCosts, isFav, superchargerHint } from './planner.js';
const PROFILES = [['price', 'Sparsam'], ['balanced', 'Ausgewogen'], ['comfort', 'Reisekomfort']];
import { routeLabel } from './routes.js';
import { stationName, mapLinks } from './summary.js';
import { teslaCheckText } from './data.js';
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const n = (v, d = 2) => v == null || !Number.isFinite(v) ? '–' : v.toFixed(d).replace('.', ',');
const hm = m => { if (m == null || !Number.isFinite(m)) return '–'; const t = Math.round(m); return t < 60 ? `${t} min` : `${Math.floor(t / 60)} h ${String(t % 60).padStart(2, '0')}`; };
const sg = (v, u, d = 0) => `${v > 0 ? '+' : v < 0 ? '−' : '±'}${n(Math.abs(v), d)} ${u}`;
const range = c => c.lo == null ? 'unbekannt' : c.hi - c.lo < 0.5 ? `${n(c.hi)} €` : `${Math.round(c.lo)}–${Math.round(c.hi)} €`;
const total = c => `${c.complete ? '≈ ' : 'mind. '}${c.hi - c.lo < 1 ? n(c.mid) : `${Math.round(c.lo)}–${Math.round(c.hi)}`} €`;
const clock = d => new Date(d).toLocaleString('de-DE', { weekday: 'short', hour: '2-digit', minute: '2-digit' });
export const labelOf = (r, routes) => routeLabel(r, routes.filter(x => x !== r)) || (r.isAlt ? 'Alternative' : 'Hauptroute');

export const cityOf = st => String(st?.addr || '').split(',').pop().replace(/^\s*(?:[A-Z]{1,2}-)?\d{4,5}\s*/, '').replace(/\s+-.*$/, '').replace(/\d/g, '').trim();
const nameOf = st => { const nm = stationName(st), c = cityOf(st); return c && c.length > 2 && !nm.toLowerCase().includes(c.toLowerCase()) ? `${nm}, ${c}` : nm; };
export function notesOf(res, S) {
  const out = [], car = S.car, x = res.stress;
  if (x) {
    const u = `${n(x.consPer100, 1)} kWh/100 km${x.given ? '' : ' (+12 %)'}`, where = x.minAt < res.plan.stops.length ? `am Ladestopp ${x.minAt + 1}` : 'am Ziel', v = Math.round(x.minPct);
    out.push(x.state === 'fail' ? { k: 'bad', t: `Bei ungünstigem Verbrauch (${u}) reicht dieser Plan nicht bis ${where.replace('am ', 'zum ')} – vorsichtiger planen.` }
      : x.state === 'risk' ? { k: 'bad', t: `Bei ungünstigem Verbrauch (${u}) kämst du ${where} nur mit ≈ ${v} % an – Verbrauch beobachten oder vorsichtiger planen.` }
        : x.state === 'tight' ? { k: 'ok', t: `Auch bei ungünstigem Verbrauch (${u}) erreichbar: niedrigster Akkustand ≈ ${v} % ${where}.` }
          : { k: 'ok', t: `Auch bei ungünstigem Verbrauch (${u}) tragfähig: niedrigster Akkustand ≈ ${v} % ${where}.` });
  }
  if (x && (x.state === 'fail' || x.state === 'risk')) out[0].act = ['safe', 'on', `Vorsichtig planen (mit ${n(x.consPer100, 1)} kWh/100 km)`];
  if (S.trip?.consBase) out.push({ k: 'info', t: `Vorsichtige Planung: Verbrauch ${n(car.consumption, 1)} statt ${n(S.trip.consBase, 1)} kWh/100 km.`, act: ['safe', 'off', `Zurück auf ${n(S.trip.consBase, 1)}`] });
  for (const p of res.prefInfo || []) {
    const q = `Wunschstation „${p.label}“`;
    out.push(p.state === 'used' ? { k: 'ok', t: `${q} ist Ladestopp ${p.index}.` } : p.state === 'worse' ? { k: 'info', t: `${q} nicht gewählt: ${sg(p.dCost, '€', 2)} Ladekosten und ${sg(p.dMin, 'min')} gegenüber dem Plan.` }
      : p.state === 'unreachable' ? { k: 'warn', t: `${q} ist mit deinen Reserven nicht sinnvoll erreichbar bzw. ergibt keinen lückenlosen Plan${p.arrivePct != null ? ` (Ankunft dort ohne Zwischenladen ≈ ${Math.round(p.arrivePct)} %)` : ''} – nicht erzwungen.` }
        : p.state === 'noprice' ? { k: 'warn', t: `${q} liegt an der Strecke, hat aber keinen verwendbaren Preis – Preis selbst erfassen, dann wird sie berücksichtigt.` }
          : p.state === 'skipped' ? { k: 'info', t: `${q} hast du für diese Reise ausgelassen.` } : { k: 'info', t: `${q} liegt nicht an dieser Route (bis ${Math.max(10, S.corridorKm)} km neben der Strecke gesucht).` });
  }
  if (res.pauseInfo) out.push({ k: res.pauseInfo.covered >= res.pauseInfo.want ? 'ok' : 'info', t: `Pausen: ${res.pauseInfo.covered} Ladestopp(s) fallen in eine gewünschte Pause (alle ≈ ${n(res.pauseInfo.everyMin / 60, 1)} h, ${res.pauseInfo.min} min); ${Math.round(res.pauseInfo.creditMin)} min Ladezeit zählen nicht als Zeitverlust.${res.pauseInfo.covered < res.pauseInfo.want ? ` ${res.pauseInfo.want - res.pauseInfo.covered} Pause(n) zusätzlich einplanen.` : ''}` });
  if (res.assumed) out.push({ k: 'warn', t: 'Mit bekannten Preisen gibt es keinen lückenlosen Plan – deshalb sind auch Stationen ohne bekannten Preis zugelassen. Deren Kosten sind nicht in der Summe.' });
  if (res.dest?.onlyWithCharge) out.push({ k: 'bad', t: 'Rückfahrt nur mit Laden am Ziel möglich – Lademöglichkeit vorher verbindlich klären.' });
  if (res.tolls?.inputError) out.push({ k: 'warn', t: `Maut-Eingabe nicht verwendbar (${res.tolls.inputError}) – es gilt die Schätzung.` });
  return out;
}
const noteHtml = l => l.length ? `<ul class="tp-notes">${l.map(x => `<li data-k="${x.k}">${esc(x.t)}${x.act ? ` <button type="button" class="tp-chip" data-tp-${x.act[0]}="${x.act[1]}">${esc(x.act[2])}</button>` : ''}</li>`).join('')}</ul>` : '';

export function costHtml(res, merged = false) { // merged: Reisekosten stehen in der Zeile selbst, ohne eigenen Kennzahlenblock
  const c = res.costs; if (!c?.feasible) return '';
  return `<details class="tp-more" data-tp="costs"><summary>${merged ? `<span>Reisekosten${res.back ? ' hin + zurück' : ''} <b>${total(c)}</b>${c.complete ? '' : `<small>${c.unknown.length} Position${c.unknown.length > 1 ? 'en' : ''} unbekannt</small>`}</span>` : `Kosten im Einzelnen${c.complete ? '' : ` · <b>${c.unknown.length} Position${c.unknown.length > 1 ? 'en' : ''} unbekannt</b>`}`}</summary><table class="tp-tab"><tbody>${c.items.map(i => `<tr><td>${esc(i.label)}<small>${esc(i.why || '')}${i.src ? ` · <a href="${esc(i.src)}" target="_blank" rel="noopener">Quelle</a>` : ''}</small></td><td class="r">${range(i)}<small class="tp-st" data-s="${i.status}">${esc(DSTAT[i.status] || i.status)}</small></td></tr>`).join('')}
    <tr class="sum"><td>${c.complete ? 'Summe' : 'Summe der bekannten Kosten'}${c.complete ? '' : `<small>nicht enthalten: ${esc(c.unknown.join(', '))}</small>`}</td><td class="r">${range(c)}</td></tr></tbody></table><p class="tp-s">Startladung zu Hause nicht enthalten.${res.tolls?.checked ? ` Mautwerte: Recherche vom ${new Date(res.tolls.checked).toLocaleDateString('de-DE')}, vor der Fahrt prüfen.` : ''}</p></details>`;
}
export function destHtml(res, S) {
  const d = res.dest; if (!res.back || !d) return '';
  const row = (x, name) => x ? `<tr${x === d.chosen ? ' class="on"' : ''}><td>${name}${x === d.chosen ? ' <b>· geplant</b>' : ''}<small>Rückfahrt mit ≈ ${Math.round(x.startSoc)} %${x.kind === 'no' && x.out !== undefined ? `, Ankunft am Ziel mit ≈ ${Math.round(x.out.arrivePct)} %` : ''}${x.limited ? ' (durch Ladeleistung × Standzeit begrenzt)' : ''}</small></td><td class="r">${x.feasible ? `${n(x.enRoute)} €<small>${x.stops} Stopps · ${hm(x.minutes)} laden</small>` : 'kein lückenloser Plan'}</td><td class="r">${x.paidKWh > 0.05 ? `${n(x.paidKWh, 1)} kWh<small>${x.cost == null ? 'Preis unbekannt' : n(x.cost) + ' €'}</small>` : '–'}</td></tr>` : '';
  const need = d.yes && d.yes.minKW != null && d.yes.kWh > 1 ? `Für ${Math.round(d.want)} % genügen im Mittel ${n(d.yes.minKW, 1)} kW über die Standzeit von ≈ ${Math.round(d.stayH)} h${d.kw ? '' : ' (Ladeleistung am Ziel unbekannt)'}. ` : '';
  const be = d.breakEven != null ? (d.breakEven > 0.02 ? `Laden am Ziel lohnt sich bis ≈ ${n(d.breakEven)} €/kWh${d.saveMin > 5 ? ` und spart ≈ ${Math.round(d.saveMin)} min Ladezeit/Stopps` : ''}.` : `Laden am Ziel spart kein Geld${d.saveMin > 5 ? `, aber ≈ ${Math.round(d.saveMin)} min` : ''}.`) : '';
  const t = { soc: 'Akkustand für die Rückfahrt fest vorgegeben.', yes: 'Laden am Ziel laut deiner Angabe möglich.', no: 'Ohne Laden am Ziel geplant.', unk: 'Ob du am Ziel laden kannst, ist nicht bekannt – geplant ist sicherheitshalber ohne Laden am Ziel.' }[d.mode];
  return `<details class="tp-more" data-tp="dest"><summary>Ziel &amp; Rückfahrt${res.back.when ? ' · ' + esc(clock(res.back.when)) : ''}</summary><p class="tp-s">${esc(t)}</p><table class="tp-tab"><thead><tr><th></th><th class="r">unterwegs</th><th class="r">am Ziel</th></tr></thead><tbody>${row(d.no, 'Ohne Laden am Ziel')}${row(d.yes, d.mode === 'soc' ? 'Vorgegebener Akkustand' : 'Mit Laden am Ziel')}</tbody></table>${need || be ? `<p class="tp-s">${esc(need + be)}</p>` : ''}${res.backPlan && !res.backPlan.infeasible ? `<ol class="tp-stops">${(ts => res.backPlan.stops.map((s, i) => stopRow(s, i, res, { back: true, at: ts[i], radius: S.comfortM })).join(''))(stopTimes(res, res.backPlan, res.back.when)) || '<li>Rückfahrt ohne Ladestopp möglich.</li>'}</ol>` : '<p class="tp-s">Für die Rückfahrt gibt es mit diesen Angaben keinen lückenlosen Ladeplan.</p>'}</details>`;
}
// Voraussichtliche Ankunft je Stopp: Fahrzeit anteilig + Umwege + vorherige Ladestopps (Ladezeit + An-/Abfahrt); ohne Verkehrslage
export function stopTimes(res, plan, when) {
  if (!plan?.stops || !when || !(res.routeKm > 0)) return []; let add = 0; const t0 = +new Date(when), pm = (res.routeMin || 0) / res.routeKm;
  return plan.stops.map(s => { const det = (s.c.detourKm || 0) / 1.2, at = new Date(t0 + (s.c.kmAlong * pm + add + det / 2) * 6e4); add += det + s.cost.minutes + STOP_OVERHEAD_MIN; return at; });
}
const hhmm = d => d ? new Date(d).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) : '–';
const priceOf = o => o.assumed ? 'Preis unbekannt' : `${o.energyHi != null ? '≤ ' : ''}${n(o.energyHi ?? o.energy)} €/kWh`;
// Akkuverlauf eines Stopps als Balken: vorhanden | geladen | frei (reine Farbflächen, keine Effekte)
export const socBar = (a, d) => `<span class="tp-bar" role="img" aria-label="Akku ${Math.round(a)} auf ${Math.round(d)} Prozent"><i style="width:${Math.max(0, Math.min(100, a)).toFixed(1)}%"></i><i class="ch" style="width:${Math.max(0, Math.min(100, d) - Math.max(0, a)).toFixed(1)}%"></i></span>`;
function stopRow(s, i, res, { back = false, fav = false, at = null, adv = null, wish = false, radius = 500 } = {}) {
  const o = s.c.offer, st = s.c.st, nav = !back && i === 0 ? mapLinks({ lat: st.nav?.lat ?? st.lat, lon: st.nav?.lon ?? st.lon }) : null, ps = priceState(o), stamp = o.assumed ? '' : ` · <span class="tp-old" data-ps="${ps.k}">${esc(ps.text)}${ps.k !== 'ok' && ps.at ? ` ${ps.at}` : ''}</span>${(x => x ? ` · ${esc(x)}` : '')(o.aged && teslaCheckText(st) || ps.note)}`;
  const why = wish ? 'Deine Wunschstation' : adv?.short || '', hi = s.departPct > 90.5 ? ' · über 90 %, weil das insgesamt einen Ladestopp bzw. Umweg spart' : '';
  return `<li><span class="tp-i">${i + 1}</span><div class="tp-body"><button type="button" class="tp-name" data-tp-station="${esc(st.id)}">${esc(nameOf(st))}</button>
    <small>${at ? `<b>${hhmm(at)}</b> · ` : ''}km ${Math.round(s.c.kmAlong)}${s.c.detourKm > 0.5 ? ` · ${n(s.c.detourKm, 1)} km Umweg` : ''}${st.maxKw ? ` · ${Math.round(st.maxKw)} kW` : ''}</small>
    <div class="tp-soc"><b>${Math.round(s.arrivePct)} %</b>${socBar(s.arrivePct, s.departPct)}<b>${Math.round(s.departPct)} %</b></div>
    <div class="tp-facts"><span><b>${hm(s.cost.minutes)}</b> laden</span><span><b>${n(s.E, 0)} kWh</b></span><span><b>${o.assumed ? 'Preis unbekannt' : `${n(s.cost.total)} €`}</b></span></div>
    <small>${o.assumed ? '' : priceOf(o)}${stamp}</small>${infraHtml(st, radius, at || s.c.eta || res.when || new Date())}${back ? '' : `${why ? `<small class="tp-why">${esc(why + hi)}</small>` : ''}${adv?.benefit ? `<small class="tp-alt">${esc(adv.benefit.text)}</small>` : ''}
    <div class="tp-acts">${nav?.google ? `<a class="tp-skip" href="${esc(nav.google)}" target="_blank" rel="noopener">Karte</a>` : ''}<button type="button" class="tp-skip tp-fav" data-tp-fav="${esc(st.id)}" aria-pressed="${fav}">${fav ? '★ gemerkt' : '☆ merken'}</button><button type="button" class="tp-skip" data-price="${esc(st.id)}"${at ? ` data-at="${+at}"` : ''}>${o.assumed ? 'Preis eintragen' : 'Preis prüfen'}</button><button type="button" class="tp-skip" data-tp-skip="${esc(st.id)}" aria-label="Ladestopp ${i + 1} auslassen und neu planen">Auslassen</button></div>`}</div></li>`;
}
// 3.4: Gibt es unter allen berechneten Routen/Varianten eine deutlich bessere als die gerade gezeigte? (Zeit und Kosten zusammen; Maßstab wie „Ausgewogen“)
export const BETTER_EUR = 3;
export function betterOption(res, S) {
  const routes = res?.optSet?.routes || []; if (routes.length < 2 || !res.outPlan || res.outPlan.infeasible) return null;
  const o = tripOptions(routes, S), cur = o.all.find(x => x.route === res && x.plans[0] === res.outPlan), x = o.balanced;
  if (!cur || !x || x === cur || x.route === res || cur.eff - x.eff < BETTER_EUR || (x.cost.assumed && !cur.cost.assumed)) return null;
  return { x, use: `${routes.indexOf(x.route)}|${x.mode}`, label: labelOf(x.route, routes), min: x.min - cur.min, eur: x.cost.rank - cur.cost.rank, stops: x.stops - cur.stops, km: x.km - cur.km, comparable: x.cost.unknown.filter(u => !/Parken|Ziel/.test(u)).join('|') === cur.cost.unknown.filter(u => !/Parken|Ziel/.test(u)).join('|') };
}
export function optionsHtml(res, S, compact = false) {
  const set = res.optSet, routes = set?.routes || [res], o = tripOptions(routes, S), busy = set?.status === 'loading' || set?.busy;
  const state = busy ? `<p class="tp-s" role="status">${esc(set.busy ? 'Vergleichsrouten werden neu berechnet …' : set.note || 'Andere Straßenrouten werden geprüft …')}</p>` : set?.note ? `<p class="tp-s">${esc(set.note)}</p>` : '';
  if (!o.balanced) return state;
  const cur = o.all.find(x => x.route === res && x.plans[0] === res.outPlan) || null, ref = cur || o.balanced, pick = [['Empfohlen', o.balanced], ['Schnellste', o.fastest], ['Günstigste', o.cheapest]], idx = r => routes.indexOf(r);
  const cards = []; for (const [t, x] of pick) { const same = cards.find(c => c.x.route === x.route && (c.x.mode === x.mode || (Math.abs(c.x.min - x.min) < 1 && Math.abs(c.x.cost.mid - x.cost.mid) < 0.1))); if (same) same.t.push(t); else cards.push({ t: [t], x }); }
  const gain = x => ref && (x.min < ref.min - 4 || x.cost.rank < ref.cost.rank - 2); // sonst kein eigenes Angebot
  const isCur = x => cur && x.route === res && (x.mode === cur.mode || (Math.abs(x.min - cur.min) < 1 && Math.abs(x.cost.mid - cur.cost.mid) < 0.1));
  const card = ({ t, x }) => `<div class="tp-card${isCur(x) ? ' on' : ''}"><span class="tp-t">${t.join(' · ')}</span><b>${esc(labelOf(x.route, routes))}${res.back ? ' · hin + zurück' : ''}</b><span class="tp-v">${hm(x.min)} · ${total(x.cost)}</span><small>${Math.round(x.km)} km · ${x.stops} Ladestopp${x.stops === 1 ? '' : 's'} (${hm(x.chargeMin)}, ${n(x.charge)} €)${isCur(x) ? '' : ` · ${sg(x.min - ref.min, 'min')}, ${sg(x.cost.rank - ref.cost.rank, '€')}`}${x.cost.assumed ? '<br>Ladepreis an mindestens einem Stopp unbekannt (Vergleich mit Rechenannahme)' : ''}</small>${isCur(x) ? '<span class="tp-on">gewählt</span>' : `<button type="button" data-tp-use="${idx(x.route)}|${x.mode}">Übernehmen</button>`}</div>`;
  const rows = o.all.map(x => `<tr${isCur(x) ? ' class="on"' : ''}><td>${esc(labelOf(x.route, routes))}<small>${esc(x.label)}</small></td><td class="r">${hm(x.min)}<small>${x.stops} Stopps</small></td><td class="r">${n(x.charge)} €<small>Laden</small></td><td class="r">${total(x.cost)}<small>${x.cost.complete ? 'gesamt' : 'ohne Unbekanntes'}</small></td></tr>`).join('');
  const best = cur && o.balanced !== cur && !isCur(o.balanced) && cur.eff - o.balanced.eff > 5 ? `<p class="tp-s"><b>Empfehlung:</b> ${esc(labelOf(o.balanced.route, routes))} (${esc(o.balanced.label)}) ist im Gesamtergebnis aus Zeit und Kosten${res.pauseInfo ? ' (gewünschte Pausen angerechnet)' : ''} besser als die gewählte Variante.</p>` : '';
  const show = cards.filter(c => isCur(c.x) || gain(c.x) || c.x === o.balanced), only = compact && show.length === 1 && isCur(show[0].x), extra = only ? show[0].t.filter(t => t !== 'Empfohlen').map(t => t.toLowerCase()) : []; // nur die gewählte Route: ein Satz statt einer Karte mit denselben Zahlen
  return `${best}${only ? `<p class="tp-s tp-only">${routes.length > 1 ? `Route ${esc(labelOf(res, routes))}` : 'Dieser Plan'} ist ${extra.length ? `zugleich die ${extra.join(' und ')} Variante` : 'im Gesamtergebnis empfohlen'}.${show[0].x.cost.assumed ? ' Ladepreis an mindestens einem Stopp unbekannt (Vergleich mit Rechenannahme).' : ''}</p>` : `<div class="tp-cards">${show.map(card).join('')}</div>`}${o.comparable ? '' : '<p class="tp-s">Achtung: Die Routen haben unterschiedliche unbekannte Kosten – der Kostenvergleich ist unvollständig.</p>'}${state}<details class="tp-more" data-tp="all"><summary>Alle berechneten Varianten (${routes.length} Route${routes.length > 1 ? 'n' : ''})</summary><table class="tp-tab"><tbody>${rows}</tbody></table><p class="tp-s">${res.back ? 'Werte für Hin- und Rückfahrt. ' : ''}„Ausgewogen“ bewertet Zeit mit ${n(timeRate(S.car) * 60, 0)} €/h (änderbar unter „Reise &amp; Vorlieben“). Fahrzeiten ohne aktuelle Verkehrslage.</p></details>`;
}
export const scHintHtml = (res, S) => { const x = superchargerHint(res, S); return x ? `<div class="tp-sc" role="status" data-sc="${x.code}"><span>${esc(x.text)}</span>${x.act ? `<button type="button" class="tp-chip" data-tp-sc="${x.code}">${esc(x.act)}</button>` : ''}</div>` : ''; };
export function tripHtml(res, S, { stops = true, head = true, skipped = [] } = {}) {
  if (res?.mode !== 'route') return '';
  if (!res.trip) return head ? '<h2 class="tp-h">Reiseplan</h2><p class="tp-s">Für den Reiseplan fehlt der Akkustand beim Start – bitte oben eintragen.</p>' : '';
  const P = res.outPlan, bad = !P || P.infeasible, m = bad ? null : planMetrics([P], res.routeMin || 0), c = res.costs, routes = res.optSet?.routes || [res], arr = m && res.when ? new Date(+new Date(res.when) + m.tripMin * 6e4) : null;
  let h = '';
  if (head) h += `<h2 class="tp-h">${esc(res.pts?.[0]?.short?.split(' · ')[0] || 'Start')} → ${esc(res.pts?.at(-1)?.short?.split(' · ')[0] || 'Ziel')}<small>${esc(labelOf(res, routes))} · ${Math.round(res.routeKm)} km</small></h2>`;
  if (bad && res.cfLoad && !res.cfTried) h += '<p class="tp-s" role="status">Ladeplan folgt, sobald die Angaben zu WC, Essen und Einkauf geladen sind.</p>';
  else if (bad) h += `<p class="tp-bad" role="status">Kein lückenloser Ladeplan mit diesen Angaben. Möglichkeiten: Mindest-Akku oder Zielreserve senken, mehr Startladung, Korridor vergrößern, Filter lockern${skipped.length ? ' oder ausgelassene Stationen wieder zulassen' : ''}.</p>`;
  else if (head) h += `<div class="tp-kpi"><span><b>${P.stops.length ? `${P.stops.length} × laden` : 'kein Ladestopp'}</b>${P.stops.length ? `${hm(m.chargeMin)} Ladezeit` : 'nötig'}</span><span><b>${arr ? esc(clock(arr)) : '–'}</b>Ankunft · ${hm(m.tripMin)} Reisezeit</span><span><b>${Math.round(S.car.socPct)} → ${Math.round(P.arrivePct)} %</b>Akku Start → Ziel</span><span><b>${total(c)}</b>Reisekosten${res.back ? ' hin + zurück' : ''}${P.stops.length && (res.back || !c || Math.abs(c.mid - P.total) > 0.5) ? ` · Laden${res.back ? ' hin' : ''} ${P.stops.some(s => s.c.offer.assumed) ? 'unbekannt' : n(P.total) + ' €'}` : ''}</span></div>`;
  if (head) h += scHintHtml(res, S);
  if (!res.partial && res.profile) h += `<div class="tp-prof${head ? '' : ' tp-dup'}" role="group" aria-label="Ladeprofil">${PROFILES.map(([m, l]) => `<button type="button" class="tp-chip" data-tp-profile="${m}" aria-pressed="${res.profile === m}">${l}</button>`).join('')}</div>${S.car.optChosen ? '' : res.profile === 'comfort' ? `<p class="tp-s${head ? '' : ' tp-dup'}">Reisekomfort ist auf langen Strecken voreingestellt.</p>` : ''}`;
  if (stops && !bad) h += P.stops.length ? `<ol class="tp-stops">${((ts, A) => P.stops.map((s, i) => stopRow(s, i, res, { radius: S.comfortM, fav: isFav(S, s.c.st), at: ts[i], adv: A?.stops?.[i], wish: (res.prefInfo || []).some(p => p.state === 'used' && p.index === i + 1) })).join(''))(stopTimes(res, P, res.when), res.partial ? null : stopAdvice(res, S))}</ol>` : '<p class="tp-s">Kein Ladestopp nötig.</p>';
  if (res.partial) h += '<p class="tp-s" role="status">Hauptplan steht – Vergleich und Einzelheiten folgen …</p>';
  if (skipped.length) h += `<p class="tp-s">Ausgelassen: ${skipped.map(([id, name]) => `<button type="button" class="tp-chip" data-tp-unskip="${esc(id)}">${esc(name)} ✕</button>`).join(' ')}</p>`;
  if (res.partial) return h;
  h += noteHtml(bad ? [] : notesOf(res, S)) + optionsHtml(res, S, !head) + costHtml(res, !head) + destHtml(res, S);
  return h;
}
export { tripCosts };
