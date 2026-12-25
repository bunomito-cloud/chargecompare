// Startschutz: Kommt das Programm nicht oder nur gemischt an (kurz nach einer Auslieferung, abgebrochenes Laden), von selbst erneut versuchen statt tot stehen zu bleiben.
// Klassisches Skript ohne Importe (eigene Datei: die Sicherheitsrichtlinie der Seite verbietet Skripte im HTML)
(function () {
  var K = 'ccBoot', D = [2, 5, 10, 15, 20, 30], n = 0, busy = 0, H = document.documentElement;
  try { var s = JSON.parse(sessionStorage.getItem(K) || 'null'); if (s && Date.now() - s.t < 6e5) n = s.n; } catch (e) { n = 9; }
  function ok() { var b = window.__ccb || []; return !!window.CC && (!H.dataset.cockpit || !!document.querySelector('#ccxCtx')) && b.every(function (x) { return x === b[0]; }); }
  function note(t, tap) { var d = document.getElementById('ccBoot') || document.createElement('button'); d.id = 'ccBoot'; d.type = 'button'; d.textContent = t; d.style.cssText = 'position:fixed;left:0;right:0;top:0;z-index:9999;border:0;padding:calc(16px + env(safe-area-inset-top)) 16px 16px;background:#0b5d63;color:#fff;font:600 16px system-ui;text-align:left'; d.onclick = tap || null; document.body.appendChild(d); }
  function again() {
    if (busy) return; if (ok()) { try { sessionStorage.removeItem(K); } catch (e) { } return; } busy = 1;
    if (n >= D.length) return note('App konnte nicht vollständig geladen werden. Tippen, um es erneut zu versuchen.', function () { try { sessionStorage.removeItem(K); } catch (e) { } location.reload(); });
    note('Programm wird aktualisiert – einen Moment …'); try { sessionStorage.setItem(K, JSON.stringify({ n: n + 1, t: Date.now() })); } catch (e) { return; }
    setTimeout(function () {
      var u = performance.getEntriesByType('resource').map(function (e) { return e.name; }).filter(function (x) { return x.indexOf(location.origin) === 0 && /\.(js|css)(\?|$)/.test(x); }), go = function () { location.reload(); };
      Promise.all(u.map(function (x) { return fetch(x, { cache: 'reload' }).catch(function () { }); })).then(go); setTimeout(go, 12000);
    }, D[n] * 1000);
  }
  window.addEventListener('load', function () { setTimeout(again, 4000); });
})();
