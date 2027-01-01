// Pflichtszenario 1 (3.9.0): Ortssuche ohne Open-Charge-Map-Schlüssel, zwei Betreiber am selben Standort, Filterwechsel, wiederholte Suchen, fehlende Preise und Leistungen.
// node tests/gate390-suche-e2e.mjs <gebautes app-Verzeichnis> · erfundene Stationen, Netz abgefangen, Emulation von iPhone und Tesla-Bildschirm
import { chromium, serve, world, open, search, view, chip, nav, set, idle, report } from './gate390-lib.mjs';
const ROOT = process.argv[2], O = { la: 47.0707, lo: 15.4395 }, at = (m, e = 0) => [+(O.la + m / 111320).toFixed(6), +(O.lo + e / 75800).toFixed(6)], R = report(), Q = `${O.la}, ${O.lo}`;
const TAGE = d => new Date(Date.now() - d * 864e5).toISOString();
const osm = [
  [...at(48), 'Hypercharger Musterort', 'Musterwerke AG', 2, '', '', { a: 'yes' }],                       // Schnelllader ohne Leistung und Preis, 48 m neben dem Supercharger
  [...at(700, 200), '', 'Nordlader GmbH', 4, '', '', { a: 'yes', dc: 1, kw: 150 }],
  [...at(-900), '', 'Musterwerke AG', 2, '', '', { a: 'yes', s: 1, akw: 22 }],
  [...at(1500, -300), '', 'Alpstrom', 2, '', '', { a: 'yes', s: 1 }],                                      // AC ohne Leistung
  [...at(2500), '', 'Talwerke', null, '', '', { a: 'yes' }],                                                // weder Stromart noch Leistung erfasst
  [...at(2600), '', 'Hotel Beispiel', 2, '', '', { a: 'customers' }],                                       // ohne Stromart und nur für Gäste: zählt nicht mit
  [...at(3000), '', 'Werk Beispiel', 2, '', '', { a: 'private', dc: 1, kw: 150 }],                          // Firmenlader: nie sichtbar
];
const tesla = [{ u: 'https://example.org/sc/1', name: 'Musterort', street: 'Teststraße 1', city: '8010 Musterort', la: O.la, lo: O.lo, checked: TAGE(20) }]; // nur gespeicherter Preis
const DC = ['Musterwerke AG|dc', 'Nordlader GmbH|dc', 'Tesla|dc'], AC = ['Alpstrom|ac', 'Musterwerke AG|ac', 'Talwerke|ac'], ALL = [...AC, ...DC].sort(), eq = (a, b) => JSON.stringify(a) === JSON.stringify([...b].sort());
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME, args: ['--no-sandbox'] } : {});
await Promise.all([...['iPhone', 'Tesla'].map(async dev => {
  const srv = await serve(ROOT), w = world({ osm, tesla }), p = await open(b, srv, w, { dev }), T = t => `${dev}: ${t}`;
  await search(p, Q); let v = await view(p);
  R.ok(T('ohne Schlüssel, frisches Profil: beide Betreiber am selben Standort und alle Schnelllader'), eq(v.ops, DC), v.ops);
  R.ok(T('Firmenlader bleibt ausgeblendet'), !v.ops.some(x => /Werk Beispiel/.test(x)));
  R.ok(T('fehlender Schlüssel ist kein Fehler: keine rote Quelle, kein Hinweis im Ergebnis'), !v.sources.some(s => !s.ok && /Charge Map/.test(s.n)) && !/OCM-Schlüssel|Open-Charge-Map-Schlüssel/.test(v.pane + v.status), v.sources.filter(s => !s.ok));
  R.ok(T('Station ohne Preis und Leistung steht in der Liste'), (await nav(p, 'list'), v = await view(p), /Musterwerke/.test(v.pane) && /Preis unbekannt/.test(v.pane)), v.pane.slice(0, 400));
  R.ok(T('Zahl der Stationen ohne Angabe zu AC/DC wird genannt'), /1 weitere ohne Angabe zu AC oder DC/.test(v.pane), v.pane.slice(0, 400)); await nav(p, 'decide');
  const erste = v.ids; let same = true; for (let i = 0; i < 4; i++) { await search(p, Q); same &&= eq((await view(p)).ids, erste); } R.ok(T('vier erneute Suchen: dieselben Stationen'), same);
  for (const [c, soll] of [['ac', AC], ['any', ALL], ['dc', DC], ['any', ALL], ['ac', AC], ['dc', DC]]) { const r = await p.evaluate(() => CC.runs); await chip(p, c); await p.waitForFunction(r => CC.runs > r, r, { timeout: 30000 }); await idle(p); v = await view(p); if (!R.ok(T(`Umschalten auf ${c}`), v.field === c && eq(v.ops, soll), [v.field, v.ops])) break; }
  await chip(p, 'ac'); await p.waitForTimeout(300); await idle(p); await nav(p, 'list'); { const t = (await view(p)).pane.split('\n'), i = t.findIndex(x => /Talwerke/.test(x)); R.ok(T('Station ohne Stromart erscheint bei AC als unbekannt, nicht als AC-Säule'), i >= 0 && /unbekannt/.test(t[i + 1]) && !/· AC$/.test(t[i + 1]), t.slice(i, i + 3)); } await nav(p, 'decide'); await chip(p, 'dc'); await p.waitForTimeout(300); await idle(p);
  // Umschalten, während noch gesucht wird: Die letzte Auswahl gilt
  w.fail.osrm = 'hang'; let gut = true, war = '';
  for (const folge of [['ac', 'dc'], ['any', 'ac'], ['dc', 'any', 'dc'], ['ac', 'any'], ['any', 'dc']]) { for (const c of folge) { await chip(p, c); await p.waitForTimeout(70); } await p.waitForTimeout(300); await idle(p, 40000).catch(() => { }); v = await view(p); const soll = { ac: AC, dc: DC, any: ALL }[folge.at(-1)]; if (v.field !== folge.at(-1) || !eq(v.ops, soll)) { gut = false; war = JSON.stringify([folge, v.field, v.ops]); break; } }
  R.ok(T('schnelles Umschalten während der Suche: Ergebnis passt immer zur Anzeige'), gut, war); delete w.fail.osrm;
  if (v.field !== 'dc') { await chip(p, 'dc'); await p.waitForTimeout(300); await idle(p); } await search(p, Q);
  // Eigene Filter: Supercharger mit gespeichertem Preis bleibt, Ausgeblendetes wird mit Grund genannt und kommt mit einem Tippen zurück
  await set(p, 'fGrey', true); await p.waitForTimeout(400); v = await view(p);
  R.ok(T('„ohne Preis ausblenden“ behält den Supercharger mit gespeichertem Preis'), eq(v.ops, ['Tesla|dc']), v.ops);
  R.ok(T('ausgeblendete Stationen stehen mit Filtername am Ergebnis'), /2 Stationen ausgeblendet durch Filter: nur mit Preis/.test(v.pane), v.pane.slice(0, 300));
  await search(p, Q); await search(p, Q); R.ok(T('… auch nach erneuter Suche'), eq((await view(p)).ops, ['Tesla|dc']));
  await p.locator('.ccx-pane.on [data-notice=filter]').first().click({ timeout: 4000 }).catch(() => { }); await idle(p); await p.waitForTimeout(300); v = await view(p); R.ok(T('„Alle anzeigen“ bringt alle zurück'), eq(v.ops, DC), v.ops);
  await set(p, 'fTerm', true); await p.waitForTimeout(400); v = await view(p); R.ok(T('Filter ohne Treffer nennt den Grund statt einer leeren Fläche'), v.n === 0 && /3 Stationen ausgeblendet durch Filter: nur Kartenterminal/.test(v.pane), v.pane.slice(0, 300)); await set(p, 'fTerm', false); await idle(p);
  await set(p, 'fTarif', 'mine'); await p.waitForTimeout(300); await idle(p); v = await view(p); R.ok(T('„nur meine Ladekarten“ nennt den Grund'), v.n === 0 && /nur meine Ladekarten/.test(v.pane), v.pane.slice(0, 300)); await set(p, 'fTarif', 'all'); await p.waitForTimeout(300); await idle(p);
  R.ok(T('nach allen Filterwechseln wieder das Ausgangsergebnis'), eq((await view(p)).ids, erste));
  // Karte weit herausgezoomt: Umschalten wirkt trotzdem
  await p.evaluate(() => { const m = CC.map(), c = CC.state().where; m.setView([c.lat, c.lon], 12, { animate: false }); }); await p.evaluate(() => CC.loadViewport()); await p.waitForFunction(() => CC.state().viewport, null, { timeout: 15000 }).catch(() => { }); await p.evaluate(() => CC.map().setZoom(7, { animate: false }));
  await chip(p, 'ac'); await p.waitForTimeout(1500); await idle(p); v = await view(p); R.ok(T('Kartenausschnitt weit herausgezoomt: Wechsel auf AC wirkt'), v.field === 'ac' && v.ops.length > 0 && v.ops.every(x => x.endsWith('|ac')), v.ops);
  await chip(p, 'dc'); await p.waitForTimeout(1500); await idle(p); v = await view(p); R.ok(T('… und zurück auf DC'), eq(v.ops, DC), v.ops);
  // Neuer Ort während der Suche: Das ältere Ergebnis überschreibt das neuere nicht; Abbrechen bleibt abgebrochen
  w.fail.osrm = 'hang'; await p.evaluate(q => { const e = document.querySelector('#place'); e.value = q; document.querySelector('#search').requestSubmit(); }, Q); await p.waitForTimeout(500); const r0 = await p.evaluate(() => { document.querySelector('#cancelRun').click(); return CC.runs; }); await p.waitForTimeout(14000);
  R.ok(T('abgebrochene Suche liefert nachträglich kein Ergebnis'), (await p.evaluate(() => CC.runs)) === r0, String(await p.evaluate(() => CC.runs) - r0)); delete w.fail.osrm;
  R.ok(T('kein Programmfehler, nichts läuft über'), !p.err.length && (await view(p)).quer <= 0, p.err.join('|')); await p.context().close(); srv.close();
}),
// Zufällige Bedienfolgen: Endergebnis = frische Suche mit denselben Einstellungen
(async () => { const srv = await serve(ROOT); let s = 390; const rnd = n => (s = (s * 1103515245 + 12345) % 2147483648) % n, w = world({ osm, tesla }), p = await open(b, srv, w), f = await open(b, srv, w); await search(p, Q); let bad = '';
  const act = [['current', ['ac', 'dc', 'any']], ['minKw', ['0', '50', '100', '150']], ['radius', ['1', '5', '15']], ['fGrey', [true, false]], ['fSc', [true, false]], ['fTarif', ['all', 'mine', 'adhoc']], ['energy', ['20', '40']]], st = {};
  for (let i = 0; i < 24 && !bad; i++) { const n = 1 + rnd(4); for (let k = 0; k < n; k++) { const [id, l] = act[rnd(act.length)], x = l[rnd(l.length)]; st[id] = x; await set(p, id, x); await p.waitForTimeout(rnd(3) * 60); if (rnd(4) === 0) await p.evaluate(() => { if (!document.querySelector('#go').disabled) document.querySelector('#search').requestSubmit(); }); }
    await p.waitForTimeout(350); await idle(p); for (const [id, x] of Object.entries(st)) await f.evaluate(([id, x]) => { const e = document.getElementById(id); if (e.type === 'checkbox') e.checked = x; else e.value = x; }, [id, x]); await search(f, Q); const a = await view(p), c = await view(f); if (!eq(a.ids, c.ids)) bad = JSON.stringify([st, a.ops, c.ops]); }
  R.ok('24 zufällige Bedienfolgen: Ergebnis stets gleich einer frischen Suche mit denselben Einstellungen', !bad, bad); srv.close(); })()].map(x => x.catch(e => R.ok('Ablauf ohne Abbruch', false, e.message))));
await b.close(); process.exit(R.end());
