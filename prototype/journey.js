// UX 12: reine Projektion des vorhandenen Ladeplans. Keine neue Kosten-, Zugangs- oder Routenlogik.
import { planMetrics, priceClass, elevAt, tempFactor } from '../app/js/core.js';

const number = v => typeof v === 'number' && Number.isFinite(v) ? v : null;
const soc = v => number(v) !== null && v >= 0 && v <= 100 ? v : null;
export function journeyView(res, car) {
  if (res?.mode !== 'route') return null;
  const p = res.plan, t = res.trip;
  const base = {
    start: car?.socPct == null || car.socPct === '' ? null : soc(Number(car.socPct)),
    target: soc(car?.targetPct ?? car?.reservePct),
    km: number(res.routeKm), driveMin: number(res.routeMin),
    from: res.pts?.[0]?.short || res.pts?.[0]?.name || '',
    to: res.pts?.at(-1)?.short || res.pts?.at(-1)?.name || '',
    state: 'missing', stops: [], cost: null, chargeMin: null, totalMin: null,
    arrive: null, quality: null, qualityText: '', qualityClasses: [],
  };
  if (!t || base.start === null) return base;
  if (p?.infeasible) return { ...base, state: 'infeasible', atKm: number(p.atKm) };
  // Der bestehende Kern erzeugt bei trip.noStop regulär kein res.plan.
  if (!p && t.noStop === true) {
    const arrive = soc(t.arrivePct);
    return arrive === null ? base : { ...base, state: 'zero', cost: 0, chargeMin: 0, totalMin: base.driveMin, arrive };
  }
  if (!p || p.infeasible !== false || !Array.isArray(p.stops)) return { ...base, state: 'unavailable' };
  const arrive = soc(p.arrivePct);
  if (arrive === null || number(p.total) === null || number(p.minutes) === null) return { ...base, state: 'unavailable' };
  // Unvollständige oder ungeklärte Zugangsdaten nicht als nutzbaren Ladeplan vermarkten.
  if (p.accessGap?.length || p.stops.some(s => s.c?.access?.cls === 'conflict' || !s.c?.st?.id ||
    !s.cost || !s.c.offer || number(s.cost.total) === null || number(s.cost.bought) === null ||
    number(s.cost.minutes) === null || number(s.E) === null || soc(s.arrivePct) === null || soc(s.departPct) === null)) {
    return { ...base, state: 'unavailable' };
  }
  if (!p.stops.length) return { ...base, state: 'zero', cost: p.total, chargeMin: p.minutes, totalMin: base.driveMin, arrive };
  const classes = [...new Set(p.stops.map(s => priceClass(s.c.offer)))];
  const quality = classes.includes('unk') ? 'unk' : classes.includes('old') ? 'old' :
    classes.includes('hint') ? 'hint' : classes.includes('cap') ? 'cap' :
    classes.includes('own') ? 'own' : 'ok';
  const qualityText = quality === 'ok' ? 'Alle Ladepreise bestätigt' :
    quality === 'own' ? 'Enthält eigene Ablesungen' :
    quality === 'hint' || quality === 'cap' ? 'Enthält unverbindliche Preise / Obergrenzen' :
    quality === 'old' ? 'Enthält gespeicherte ältere Preise – vor dem Laden prüfen' : 'Preis an mindestens einem Stopp unbekannt';
  // Bestehende Zeitbilanz umfasst Fahrt inkl. Umwegen, Ladezeit und Stopp-Aufwand.
  const metrics = base.driveMin === null ? null : planMetrics([p], base.driveMin);
  return { ...base, state: 'planned', stops: p.stops, arrive, cost: p.total, chargeMin: p.minutes,
    driveMin: metrics ? number(metrics.driveMin) : null, totalMin: metrics ? number(metrics.tripMin) : null,
    quality, qualityText, qualityClasses: classes };
}

// 3.4: Akkustand über der Strecke. Stützpunkte sind ausschließlich die Werte des Ladeplans (Start, Ankunft/Abfahrt je Stopp, Ziel); dazwischen verläuft die Kurve
// nach demselben Verbrauchs- und Höhenmodell. Differenzen durch Umwege werden gleichmäßig verteilt, sodass jeder Stützpunkt exakt getroffen wird.
export function socSeries(j, res, car, n = 72) {
  if (!j || !['planned', 'zero'].includes(j.state) || !(j.km > 0) || j.start == null || j.arrive == null) return [];
  const cap = car.capacityKWh || 57.5, cons = car.consumption * tempFactor(car.tempC) / 100, el = res.elev || null, out = [];
  const legs = []; let k = 0, s = j.start;
  for (const x of j.stops) { legs.push([k, s, Math.min(j.km, x.c.kmAlong), x.arrivePct]); k = Math.min(j.km, x.c.kmAlong); s = x.departPct; } legs.push([k, s, j.km, j.arrive]);
  legs.forEach(([k0, s0, k1, s1], i) => {
    const raw = x => (cons * (x - k0) + (el ? elevAt(el, x) - elevAt(el, k0) : 0)) / cap * 100, rest = s0 - s1 - raw(k1), m = Math.max(1, Math.round((k1 - k0) / j.km * n));
    for (let q = 0; q <= m; q++) { const f = q / m, x = k0 + (k1 - k0) * f; out.push({ km: x, soc: Math.max(0, Math.min(100, q === m ? s1 : s0 - raw(x) - rest * f)), leg: i }); }
  });
  return out;
}
