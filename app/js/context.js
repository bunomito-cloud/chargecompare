// TECH 02: versioniertes Context-Builder-Schema für den späteren Intelligence Core (AskOlymp) – VORBEREITUNG, keine Anbindung.
// Grundsätze (OLYMP CORE/INTELLIGENCE): Whitelist statt Blacklist, Datenminimierung je Anfrage, Faktenreferenzen auf den kanonischen Kern,
// Aktualität prüfen, persönliche und öffentliche Daten trennen (persönliche nur auf ausdrücklichen Wunsch und nur Whitelist-Felder),
// keine Secrets, keine externe KI: GTA-Companion ist Pilot; eine Übernahme setzt dessen dokumentierte Validierung voraus (INTELLIGENCE_CORE.gtaPilotValidated).
import { canonicalResult, validateResult } from './summary.js';

export const CONTEXT_SCHEMA = 1;
export const INTELLIGENCE_CORE = Object.freeze({ gtaPilotValidated: false, externalAI: false });
// Whitelist öffentlicher Felder je Eintrag (Adresse, Quelle-URL, Betreibernamen im Klartext u. Ä. nur auf Wunsch)
export const ITEM_FIELDS = Object.freeze(['ref', 'order', 'role', 'stationId', 'name', 'coordinates', 'energyKWh', 'priceEURPerKWh', 'totalEUR', 'currency', 'durationMinutes', 'durationIsEstimate', 'priceQuality', 'confirmed', 'sourceFetched', 'validUntil', 'recommendable']);
export const OPTIONAL_ITEM_FIELDS = Object.freeze(['address', 'source']);
// Whitelist persönlicher Felder (nur Fahrzeug-/Profilgrößen, die für die Entscheidung nötig sind; nie Schlüssel, Verträge im Klartext, Historie, Protokoll, Standortverlauf)
export const PERSONAL_FIELDS = Object.freeze({ vehicle: ['capacityKWh', 'consumption', 'socPct', 'reservePct', 'current', 'minKw', 'energyKWh'], payment: ['methodsActive', 'contractCount'] });
const FORBIDDEN = /(key|secret|token|passw|bearer|mail|journal|hist|contracts?$|coordinatesHistory)/i;
const rnd = (v, d) => (Number.isFinite(v) ? Math.round(v * 10 ** d) / 10 ** d : null);

export function personalContext(S) {
  const car = S?.car || {}, prof = S?.profile || {};
  const vehicle = {}; for (const k of PERSONAL_FIELDS.vehicle) vehicle[k] = Number.isFinite(+car[k]) && car[k] !== '' && car[k] !== null ? +car[k] : (typeof car[k] === 'string' ? car[k] : null);
  return { vehicle, payment: { methodsActive: Object.entries(prof).filter(([, v]) => v === true).map(([k]) => k).sort(), contractCount: Object.keys(S?.contracts || {}).length } };
}

export function buildContext(source, S, { purpose = 'local', includePersonal = false, includeAddress = false, includeSource = false, maxItems = 5, coordDecimals = 4, now = new Date(), maxAgeSec = 900 } = {}) {
  if (purpose !== 'local' && !(INTELLIGENCE_CORE.gtaPilotValidated && INTELLIGENCE_CORE.externalAI)) throw new Error('Context-Builder: nur purpose "local" – externe KI/Übertragung erst nach dokumentierter GTA-Pilotvalidierung und gesonderter Freigabe');
  const r = source?.schemaVersion ? source : canonicalResult(source, S, { now });
  const age = r ? Math.max(0, (now - new Date(r.generatedAt)) / 1000) : null;
  const fresh = !!r && !r.stale && age <= maxAgeSec;
  const fields = [...ITEM_FIELDS, ...(includeAddress ? ['address'] : []), ...(includeSource ? ['source'] : [])];
  const items = !fresh ? [] : r.items.slice(0, maxItems).map(it => { const o = {}; for (const k of fields) o[k] = k === 'name' && !includeAddress && it.address && it.name ? it.name.split(it.address).join('').replace(/[,;·\s-]+$/, '').trim() || null : k === 'coordinates' && it.coordinates ? { lat: rnd(it.coordinates.lat, coordDecimals), lon: rnd(it.coordinates.lon, coordDecimals) } : it[k] ?? null; return o; });
  const refs = new Set(items.map(x => x.ref));
  const ctx = {
    contextSchemaVersion: CONTEXT_SCHEMA, kind: 'chargecompare.decision-context', purpose,
    resultRef: { resultId: r?.resultId ?? null, resultSchemaVersion: r?.schemaVersion ?? null, runId: r?.runId ?? null, generatedAt: r?.generatedAt ?? null },
    freshness: { state: !r ? 'missing' : r.stale ? 'stale' : fresh ? 'current' : 'expired', ageSeconds: age == null ? null : Math.round(age), maxAgeSeconds: maxAgeSec, reason: r?.reason ?? null },
    mode: fresh ? r.mode : null, energyKWh: fresh ? r.energyKWh : null, primaryRef: fresh && refs.has(r.primaryRef) ? r.primaryRef : null,
    items, facts: fresh ? r.facts.filter(f => refs.has(f.ref.split('#')[0])) : [],
    personal: includePersonal ? personalContext(S) : null,
    privacy: { personalIncluded: !!includePersonal, addressIncluded: !!includeAddress, sourceIncluded: !!includeSource, coordinateDecimals: coordDecimals, externalAI: false, note: 'Datenminimierung: nur Whitelist-Felder; Zahlenwerte stammen unverändert aus dem Rechenkern (Fakten-Anker), nicht aus Modellausgaben.' },
    limits: { maxItems, truncated: fresh && r.items.length > maxItems },
  };
  return deepFreeze(ctx);
}
const deepFreeze = o => { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); for (const v of Object.values(o)) deepFreeze(v); } return o; };

// Prüfung: Schema, nur Whitelist-Schlüssel, keine verbotenen Schlüssel, Referenzen auflösbar, Aktualität, keine persönlichen Daten ohne Opt-in
export function validateContext(ctx) {
  const e = [];
  if (!ctx || ctx.contextSchemaVersion !== CONTEXT_SCHEMA || ctx.kind !== 'chargecompare.decision-context') return ['Schema'];
  const allowed = new Set([...ITEM_FIELDS, ...OPTIONAL_ITEM_FIELDS]), refs = new Set();
  for (const it of ctx.items) { refs.add(it.ref); for (const k of Object.keys(it)) { if (!allowed.has(k)) e.push(`${it.ref}: Feld ${k} nicht erlaubt`); if (FORBIDDEN.test(k)) e.push(`${it.ref}: verbotenes Feld ${k}`); } if (it.address != null && !ctx.privacy.addressIncluded) e.push(`${it.ref}: Adresse ohne Freigabe`); if (it.source != null && !ctx.privacy.sourceIncluded) e.push(`${it.ref}: Quelle ohne Freigabe`); if (it.durationIsEstimate !== true) e.push(`${it.ref}: Ladezeit nicht als Schätzung`); }
  for (const f of ctx.facts) if (!refs.has(f.ref.split('#')[0])) e.push(`${f.ref}: Anker ohne Eintrag`);
  if (ctx.primaryRef && !refs.has(ctx.primaryRef)) e.push('primaryRef');
  if (ctx.freshness.state !== 'current' && (ctx.items.length || ctx.facts.length || ctx.primaryRef)) e.push('veraltet/fehlend, aber Daten enthalten');
  if (ctx.personal && !ctx.privacy.personalIncluded) e.push('persönliche Daten ohne Opt-in');
  if (ctx.personal) { for (const [g, ks] of Object.entries(PERSONAL_FIELDS)) for (const k of Object.keys(ctx.personal[g] || {})) if (!ks.includes(k)) e.push(`personal.${g}.${k} nicht erlaubt`); for (const g of Object.keys(ctx.personal)) if (!PERSONAL_FIELDS[g]) e.push(`personal.${g} nicht erlaubt`); }
  if (ctx.privacy.externalAI !== false) e.push('externalAI');
  const walk = (o, path) => { if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) { if (FORBIDDEN.test(k) && !['contractCount'].includes(k)) e.push(`${path}${k}: verbotener Schlüssel`); if (typeof v === 'number' && !Number.isFinite(v)) e.push(`${path}${k}: nicht endlich`); walk(v, `${path}${k}.`); } };
  walk(ctx, ''); return e;
}
export { validateResult };
