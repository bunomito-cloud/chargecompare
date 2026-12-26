// 3.7.3: Eigene Seite für die Standortabfrage. Safari merkt sich eine Ablehnung für die geladene Seite; hier fragt ein neues Hauptdokument.
// Bewusst ohne Karte, Rahmen, automatische Abfragen und Vorab-Prüfung der Berechtigung: antippen → sofort getCurrentPosition, wie in Version 2.7 (879e3607).
// Der Standort geht nur über den Sitzungsspeicher dieses Tabs zurück und wird dort beim Lesen gelöscht.
import { lsKey } from './config.js';
import { deniedOnPage, granted } from './geo.js';
const $ = id => document.getElementById(id), key = lsKey('geo.ask'), t0 = performance.now();
let st = {}; try { st = JSON.parse(sessionStorage.getItem(key)) || {}; } catch { }
const back = (() => { try { const u = new URL(st.back || './', location.href); return u.origin === location.origin ? u.href : './'; } catch { return './'; } })();
const save = () => { try { sessionStorage.setItem(key, JSON.stringify(st)); } catch { } };
const leave = o => { try { sessionStorage.removeItem(key); if (o) sessionStorage.setItem(lsKey('geo.pos'), JSON.stringify({ ...o, mode: st.mode, t: Date.now() })); } catch { } location.replace(back); };
const log = st.log ||= [], second = log.length % 2 === 1; // zweiter Versuch: Aufruf ganz ohne Zusatzangaben
const paint = () => {
  if (!log.length) return;
  $('txt').textContent = second ? 'Diese Abfrage wurde abgelehnt. Ein zweiter Versuch fragt auf andere Weise, ohne genaue Ortung.' : 'Beide Abfragen wurden abgelehnt, auch die einfachste direkt nach dem Antippen. Bitte „Diagnose kopieren“ und senden.' + (st.pick ? '\nMit „Auf Karte wählen“ geht es ohne Freigabe weiter.' : '');
  $('ask').textContent = second ? 'Zweiter Versuch' : 'Noch einmal abfragen'; $('copy').hidden = $('diag').hidden = false;
  $('diag').textContent = `Diagnose Standortseite: ${log.slice(-2).join(' | ')} · v${st.v || '?'}`;
};
const fail = async (e, ms, pre) => {
  let perm = '?'; try { perm = (await navigator.permissions.query({ name: 'geolocation' })).state; } catch { }
  log.push(`${second ? 'einfach' : 'wie 2.7'} G${e.code} ${ms} ms ${perm} ${pre}${e.message ? ` „${e.message}“` : ''}`); if (log.length > 6) log.splice(0, 2);
  if (e.code === 1) deniedOnPage(ms); save();
  if (e.code === 1) location.reload(); else { $('txt').textContent = 'Der Standort kam nicht rechtzeitig. Bitte noch einmal versuchen.'; $('ask').disabled = false; $('copy').hidden = $('diag').hidden = false; $('diag').textContent = `Diagnose Standortseite: ${log.at(-1)} · v${st.v || '?'}`; }
};
$('ask').onclick = () => { // kein await vor der Abfrage: Sie gehört noch zum Antippen
  const t = performance.now(), ok = p => { granted(); leave({ lat: p.coords.latitude, lon: p.coords.longitude, acc: p.coords.accuracy, at: p.timestamp }); }, no = e => fail(e, Math.round(performance.now() - t), pre);
  if (second) navigator.geolocation.getCurrentPosition(ok, no); else navigator.geolocation.getCurrentPosition(ok, no, { enableHighAccuracy: true, timeout: 15000, maximumAge: 15000 });
  const pre = `${document.visibilityState === 'visible' ? 'sichtbar' : 'verdeckt'}${document.hasFocus() ? '' : ' ohne Fokus'} ${Math.round((t - t0) / 100) / 10} s`; $('ask').disabled = true; $('ask').textContent = 'Standort wird bestimmt …';
};
$('map').onclick = () => leave({ map: true }); $('back').onclick = () => leave();
$('copy').onclick = async () => { const x = `${$('diag').textContent} [${navigator.standalone ? 'Symbol' : 'Browser'}] ${navigator.userAgent}`; try { await navigator.clipboard.writeText(x); $('copy').textContent = 'Kopiert ✓'; } catch { $('diag').textContent = x; } };
if (!st.pick) $('map').hidden = true; // klassische Ansicht hat keine Kartenwahl
paint();
