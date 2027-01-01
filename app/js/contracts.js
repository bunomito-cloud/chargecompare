// 2.8/2.9: Tarifkatalog – persönliche Ladekarten/Verträge und öffentlich veröffentlichte Ad-hoc-Angebote.
// Katalog (data/contracts/catalog.json); persönliche Auswahl nur lokal in den Einstellungen.
// Zuordnung zu einer Station ausschließlich über den im amtlichen Register/Community-Datensatz gemeldeten Betreiber
// (eigenes Netz bzw. belegtes Verbundnetz), optional Land und Leistungsstufe. Partner-/Roamingpreise ohne belegte
// Stationszugehörigkeit erscheinen nur als Hinweis („an dieser Station nicht belegt“) und nie im Ranking.
import { dataUrl, fetchIn } from './config.js';
// 3.5: Testversionen bringen ihren eigenen Tarifkatalog mit (<meta name="cc-catalog">), damit neue Tarife geprüft werden können, ohne den Datenbestand der Produktivversion zu ändern
const OWN_CAT = typeof document !== 'undefined' && document.querySelector?.('meta[name="cc-catalog"]')?.content || '';
import { STATUS, localParts, stationTz, dayValid } from './core.js';
const grpOf = gs => gs.length ? { kw: Math.max(0, ...gs.map(g => g.kw || 0)) || null, cur: gs.some(g => g.cur === 'dc') ? 'dc' : gs.every(g => g.cur === 'ac') ? 'ac' : null } : null;

let catP = null, statusP = null, catT = 0, catV = null;
const CAT_MS = 18e5; // 3.3: höchstens 30 min alt (unverändert = kein neuer Download); schlägt die Erneuerung fehl, bleibt der geladene Stand mit seinem Prüfdatum
export function loadCatalog() {
  // 2.15: Fehlschlag nicht für die ganze Sitzung merken – beim nächsten Aufruf erneut laden
  const fresh = Date.now() - catT < CAT_MS, get = (u, old) => fetchIn(OWN_CAT && /catalog\.json$/.test(u) ? new URL(OWN_CAT, import.meta.url).href : dataUrl(u), { cache: 'no-cache' }, 10000).catch(() => null).then(x => { if (!x) catT = 0; return x || old; });
  if (!fresh || !catP || !statusP) { catT = Date.now(); const c0 = catP, s0 = statusP; catP = get('data/contracts/catalog.json', c0); statusP = get('data/contracts/status.json', s0); }
  return Promise.all([catP, statusP]).then(([c, s]) => { if (!c) return null; if (catV?.c !== c || catV.s !== s) catV = { c, s, v: { ...c, status: s?.plans || {}, statusAt: s?.checked || null } }; return catV.v; }); // unveränderter Stand = dasselbe Objekt
}

// Tarifmodelle verständlich unterscheiden
export const PLAN_TYPE = {
  free: 'kostenlose Registrierung/Ladekarte, ohne Grundgebühr',
  sub: 'Abonnement mit Grundgebühr',
  customer: 'Sondertarif für Energiekund*innen (Nachweis/Code beim Anbieter)',
  adhoc: 'ohne Registrierung (Ad-hoc)',
};
export const planTypeText = plan => PLAN_TYPE[plan.type || (plan.monthly ? 'sub' : 'free')] + (plan.monthly ? ` – ${plan.monthly.toFixed(2).replace('.', ',')} €/Monat` : '');

// aktive Tarife des Nutzers: [{provider, plan}]
export function activePlans(catalog, mine) {
  if (!catalog || !mine) return [];
  const out = [];
  for (const p of catalog.providers) { const id = mine[p.id]; if (!id) continue; const plan = p.plans.find(x => x.id === id); if (plan) out.push({ provider: p, plan }); }
  return out;
}

// 2.10: unbekannte Leistung -> keine Zuordnung zu Leistungsklassen (kein Preis aus einer geratenen Klasse)
const ruleFits = (r, groups) => groups.some(g => (r.cur === 'any' || !r.cur || g.cur === r.cur) && ((r.minKw == null && r.maxKw == null) || g.kw != null) && (r.minKw == null || g.kw >= r.minKw) && (r.maxKw == null || g.kw <= r.maxKw));
const reCache = new Map();
const rx = s => { if (!reCache.has(s)) { try { reCache.set(s, new RegExp(s, 'i')); } catch { reCache.set(s, /^\b$/); } } return reCache.get(s); };
// Betreiber passt: rule.op (ein Muster), rule.ops (Liste) oder rule.net (Netzliste des Anbieters, z. B. Verbundpartner)
// 2.11: zentrale Betreiberzuordnung (catalog.operators): Land + (OCM-Betreiber-ID oder Namensmuster) – Ausschlüsse beachtet
let REG = null;
export function operatorIds(st, reg = REG) {
  if (!reg) return [];
  const key = `${st.op}|${st.cc}|${st.ocmOp ?? ''}|${st.brand || ''}`;
  if (st._opKey === key) return st._opIds;
  const out = [];
  for (const [id, o] of Object.entries(reg)) {
    if (id.startsWith('_')) continue;
    if (!(o.cc || []).includes('*') && !(st.cc && (o.cc || []).includes(st.cc))) continue;
    const name = `${st.op || ''}`;
    if ((o.not || []).some(n => new RegExp(n, 'i').test(`${name} ${st.name || ''}`))) continue;
    const byId = st.ocmOp != null && (o.ocm || []).includes(st.ocmOp);
    const byName = (o.match || []).some(m => { try { return new RegExp(m, o.case ? '' : 'i').test(name); } catch { return false; } });
    // 2.19: Marke/Netz (z. B. IRVE nom_enseigne „Belib'“ bei Betreiber TotalEnergies) – nur wenn der Eintrag eine Markenregel hat
    const byBrand = !!st.brand && (o.brand || []).some(m => new RegExp(m, 'i').test(st.brand));
    if (byId || byName || byBrand) out.push(id);
  }
  st._opKey = key; st._opIds = out;
  return out;
}
// Betreiber passt: rule.opIds (zentrale Liste), rule.op (ein Muster), rule.ops (Liste) oder rule.net (Netzliste des Anbieters)
function opFits(r, st, provider) {
  const op = st.op || '';
  if (r.opIds && r.opIds.some(id => operatorIds(st).includes(id))) return true;
  if (r.op && rx(r.op).test(op)) return true;
  if (r.ops && r.ops.some(o => rx(o).test(op))) return true;
  if (r.net && (provider.networks?.[r.net] || []).some(o => rx(o).test(op))) return true;
  return false;
}
const ccFits = (r, st) => (!r.cc || (st.cc && (Array.isArray(r.cc) ? r.cc.includes(st.cc) : r.cc === st.cc))) && regionFits(r, st);
// 2.10: Region (z. B. Südtirol): region = eindeutig innen, notRegion = eindeutig außen, regionUnsure = Lage grenznah/unbekannt
function regionFits(r, st) {
  const v = code => st.regions?.[code];
  if (r.region && v(r.region) !== true) return false;
  if (r.notRegion && v(r.notRegion) !== false) return false;
  if (r.regionUnsure && v(r.regionUnsure) != null) return false;
  return true;
}
// 3.9.1: „von/bis Tag“ gilt in der Ortszeit der Station und schließt beide Tage ein. Vorher galt „von“ ab Mitternacht UTC, „bis“ nach Gerätezeit –
// in Mitteleuropa fehlte dadurch bei jedem Tarifwechsel von 0 bis 1 Uhr (Sommer: 2 Uhr) jeder Preis.
const validAt = (r, date, st) => dayValid(r, date, stationTz(st));

// Gültigkeit der Tarifangabe nach Datenqualität (2.9): automatisch auf der offiziellen Seite bestätigt ≤ 10 Tage -> BESTÄTIGT;
// Seite weicht ab -> VERALTET (nicht im Vergleich); offizielle Seite bei der Pflege gelesen ≤ 90 Tage -> HINWEIS;
// Sekundärquellen (Presse/Vergleich) ≤ 45 Tage -> HINWEIS; danach VERALTET.
const MAX_AGE = { official: 90, secondary: 45, reference: 45 };
const QTXT = { official: 'Offizielle Tarifangabe', secondary: 'Veröffentlichter Tarif laut Sekundärquelle', reference: 'Prüfreferenz (Preis in der offiziellen Quelle nicht maschinell prüfbar)' };
export function planStatus(provider, plan, catalog, now = new Date(), ruleIdx = null) {
  const key = `${provider.id}/${plan.id}`;
  let v = plan.verify ? catalog.status?.[key] : null; // 3.5: ohne hinterlegte Prüfvorschrift gilt kein älteres Prüfergebnis (Seitenaufbau geändert ≠ Preis geändert)
  const age = d => (now - new Date(d)) / 864e5;
  // 2.11: Bestätigung je Regel (sachlicher Geltungsbereich): failedRules -> VERALTET, rules -> BESTÄTIGT, sonst Katalogstand
  if (v && Array.isArray(v.failedRules) && ruleIdx != null) {
    if (v.failedRules.includes(ruleIdx)) return { status: STATUS.OLD, why: `Offizielle Quelle bestätigt diese Preisangabe nicht mehr (Prüfung ${new Date(v.at).toLocaleDateString('de-DE')}) – Tarif vermutlich geändert, nicht im Vergleich` };
    if (!v.rules?.includes(ruleIdx)) v = null;
    else if (age(v.at) <= 10) return { status: STATUS.OK, why: `Preis, Geltungsbereich (Zeile/Leistungsklasse/Betreiber) und Tarif auf der offiziellen Quelle automatisch bestätigt am ${new Date(v.at).toLocaleDateString('de-DE')}` };
  }
  if (v?.ok && Array.isArray(v.rules) && ruleIdx != null && !v.rules.includes(ruleIdx)) v = null; // Bestätigung betrifft andere Preise dieses Tarifs
  if (v?.ok === false) return { status: STATUS.OLD, why: `Offizielle Tarifseite bestätigt die hinterlegte Angabe nicht mehr (Prüfung ${new Date(v.at).toLocaleDateString('de-DE')}${v.missing?.length ? ': ' + v.missing.join(', ') : ''}) – Tarif vermutlich geändert, nicht im Vergleich` };
  if (v?.ok && age(v.at) <= 10) return { status: STATUS.OK, why: `Tarifname, Geltungsbereich und Preis auf der offiziellen Tarifseite automatisch bestätigt am ${new Date(v.at).toLocaleDateString('de-DE')}` };
  const src = plan.source || {}, chk = src.checked, q = src.quality || 'secondary', max = MAX_AGE[q] || 45;
  if (chk && age(chk) > max) return { status: STATUS.OLD, why: `Tarifangabe vom ${new Date(chk).toLocaleDateString('de-DE')} (${q === 'official' ? 'offizielle Seite' : q === 'reference' ? 'Prüfreferenz' : 'Sekundärquelle'}) – älter als ${max} Tage und nicht automatisch bestätigt` };
  return { status: STATUS.HINT, why: `${QTXT[q] || QTXT.secondary}, geprüft ${chk ? new Date(chk).toLocaleDateString('de-DE') : '–'} (${src.how || 'Quelle'})` };
}

function fxConv(v, cur, rates) { if (v == null) return null; if (!cur || cur === 'EUR') return v; const r = rates?.[cur]; return r ? v / r : null; }

// 2.10: Tageszeitpreise einer Regel (Ortszeit der Station): times = [{from:'20:00', to:'07:00', energy}]
const inWin = (hm, f, t) => f <= t ? (hm >= f && hm < t) : (hm >= f || hm < t);
export function ruleEnergyAt(r, t, tz) {
  if (!r.times) return r.energy;
  const hm = localParts(t, tz).hm, w = r.times.find(x => inWin(hm, x.from, x.to));
  return w && w.energy != null ? w.energy : r.energy;
}
// 2.18: Zeitpreis nach Ladebeginn (z. B. EZE: Start 04–20 Uhr 1,20 €/h, 20–04 Uhr 0,60 €/h); times[].minute ersetzt r.minute
export function ruleMinuteAt(r, t, tz) {
  if (!r.times) return r.minute || null;
  const hm = localParts(t, tz).hm, w = r.times.find(x => inWin(hm, x.from, x.to) && x.minute);
  return w ? { ...(r.minute || {}), ...w.minute } : r.minute || null;
}
// Autobahnlage aus Name/Adresse: true | false | null (nicht ableitbar)
export function motorwayOf(st, provider = null) {
  const t = `${st.siteName || ''} ${st.name || ''} ${st.addr || ''}`;
  if (provider?.motorwaySites?.some(n => new RegExp(n, 'i').test(t))) return true; // Rastplatzliste des Betreibers
  // Autobahnnummer nur als eigenständiges „A1“/„A 1“ (Großbuchstabe, vorn Leerzeichen/Komma/Klammer) – nicht „…ća 1“
  if (/autocest|odmori[sš]t|autostrad|autobahn|motorway|raststätte/i.test(t) || /(^|[\s,(\/])A ?\d{1,2}(?![\d.,])/.test(t)) return true;
  if (/\b(ulica|ul\.|trg|avenija|obala|put|cesta|via|strasse|straße)\b/i.test(t)) return false;
  return null;
}
const mwFits = (r, st, provider) => r.motorway == null ? true : r.motorway === 'unsure' ? motorwayOf(st, provider) == null : motorwayOf(st, provider) === r.motorway;

// 3.9.1: Regel, die zum Zeitpunkt t gilt – dieselbe, sonst (Tarifwechsel zu einem Datum) die Nachfolgeregel desselben Tarifs für diese Station
function ruleOn(r, t, provider, plan, groups, st, mine) {
  if (!(r.from || r.to) || validAt(r, t, st)) return r;
  const f = (plan.rules || []).filter(x => (!mine || x.scope === 'own') && fits(x, st, provider, groups, t));
  return f.sort((a, b) => ruleEnergyAt(a, t, stationTz(st)) - ruleEnergyAt(b, t, stationTz(st)))[0] || unknownPowerCap(plan, st, provider, groups, t, mine);
}
function offerFromRule(r, provider, plan, catalog, now, rates, mine, groups = [], date = now, st = null) {
  const cur = r.currency || plan.currency || 'EUR', tz = stationTz(st), e = fxConv(ruleEnergyAt(r, date, tz), cur, rates);
  if (e == null) return null;
  let q = planStatus(provider, plan, catalog, now, (plan.rules || []).indexOf(r));
  // 2.19: Abrechnungsbedingungen ungeklärt (z. B. Zeitgebühr: Takt, Lade- oder Standzeit) -> keine bestätigten Gesamtkosten
  if (r.feeBasisUnclear) q = { status: q.status === STATUS.OK ? STATUS.HINT : q.status, why: `${q.why} · ${r.feeBasisUnclear}` };
  const fxNote = cur !== 'EUR' ? ` · Originalpreis ${String(ruleEnergyAt(r, date, tz)).replace('.', ',')} ${cur}/kWh, umgerechnet mit ${rates?._src || 'EZB-Referenzkurs'}${rates?._date ? ' vom ' + new Date(rates._date).toLocaleDateString('de-DE') : ''} (Kartenabrechnung kann abweichen)` : '';
  const adhocPay = !mine && plan.methods;
  return {
    provider: provider.name, providerId: provider.id, plan: plan.name, planType: planTypeText(plan), monthly: plan.monthly || 0, mine, currency: cur, energyOrig: cur !== 'EUR' ? ruleEnergyAt(r, date, tz) : undefined,
    session: r.session ? fxConv(r.session, cur, rates) : 0, minute: (m => m ? { v: fxConv(m.v, cur, rates), from: m.from || 0, ...(m.cap != null ? { cap: fxConv(m.cap, cur, rates) } : {}) } : null)(ruleMinuteAt(r, date, tz)), source: plan.source?.title || provider.name, sourceUrl: plan.source?.url || provider.web || null, updated: plan.source?.checked || null, fetched: plan.source?.checked || null,
    vatIncl: true, kind: mine ? 'contract' : 'adhoc', own: true, label: r.label, energy: e, energyHi: r.upTo ? e : null, upTo: !!r.upTo,
    // 2.12: rechnerisch abgeleitete Werte (z. B. veröffentlichter Preis minus angekündigte Senkung) nie als direkt bestätigt
    status: q.status === STATUS.OK && (r.upTo || r.derived) ? STATUS.HINT : q.status, derived: r.derived || null,
    why: q.why + (r.derived ? ` · ${r.derived}` : '') + (r.upTo ? ` · Obergrenze: ${r.upToWhy || 'laut Anbieter standortabhängig, tatsächlicher Preis ≤ Angabe'}` : '') + (plan.monthly ? ` · Grundgebühr ${plan.monthly.toFixed(2).replace('.', ',')} €/Monat (nicht je Ladevorgang eingerechnet)` : '') + (plan.oneTime ? ` · einmalige Kartengebühr ${plan.oneTime.toFixed(2).replace('.', ',')} € bei Abschluss` : '') + (r.note ? ' · ' + r.note : '') + (r.minute?.note ? ' · ' + r.minute.note : '') + (r.motorway != null ? ` · Lage ${r.motorway === true ? 'an der Autobahn' : r.motorway === false ? 'außerhalb der Autobahn' : 'nicht ableitbar'} (aus Name/Adresse)` : '') + fxNote,
    idle: r.idle ? { v: fxConv(r.idle.v, cur, rates), from: r.idle.from, cap: r.idle.cap != null ? fxConv(r.idle.cap, cur, rates) : null, note: r.idle.note || null } : null,
    methods: mine ? ['contract'] : (plan.methods || null), payText: mine ? `${provider.name}: deine Ladekarte/App (${plan.name})` : (plan.payText || 'Ad-hoc laut Anbieter (Zahlungsform je Ladepunkt nicht belegt)'),
    requires: mine ? `${provider.name} – ${plan.name} (${planTypeText(plan)}; laut deinem Profil vorhanden)` : null, preauth: plan.preauth ?? null, payUrl: plan.payUrl || null,
    payBasis: null, official: plan.source?.quality === 'official', tz, tod: !!r.times, step: ruleOn(r, new Date(+date + 864e5), provider, plan, groups, st, mine) !== r, window: null,
    priceAt: t => { const x = ruleOn(r, t, provider, plan, groups, st, mine); return x ? fxConv(ruleEnergyAt(x, t, tz), x.currency || plan.currency || 'EUR', rates) : null; }, grp: grpOf(groups.filter(g => ruleFits(r, [g]))) || (r.upToWhy?.startsWith('Ladeleistung unbekannt') ? grpOf(groups.filter(g => g.kw == null)) : null), payStatus: adhocPay ? STATUS.OK : undefined,
  };
}
const fits = (r, st, provider, groups, date) => r.energy != null && opFits(r, st, provider) && ccFits(r.cc ? r : { ...r, cc: provider.cc }, st) && mwFits(r, st, provider) && validAt(r, date, st) && ruleFits(r, groups);
const eff = o => o.energyHi ?? o.energy;
// 2.10: unbekannte Leistung – nur wenn die Regeln des Tarifs für diese Station ALLE Leistungsklassen lückenlos abdecken,
// ist der höchste Preis eine belegte Obergrenze. Fehlt eine Klasse (z. B. ELEN außerhalb der Autobahn über 50 kW), kein Preis.
function unknownPowerCap(plan, st, provider, groups, date, scopeOwn) {
  const ug = groups.filter(g => g.kw == null); if (!ug.length) return null;
  const curs = [...new Set(ug.map(g => g.cur))];
  const base = (plan.rules || []).filter(r => r.energy != null && (!scopeOwn || r.scope === 'own') && (scopeOwn || r.scope !== 'partner') && opFits(r, st, provider) && ccFits(r, st) && mwFits(r, st, provider) && validAt(r, date, st));
  let best = null, lo = Infinity;
  for (const cur of curs) {
    const rs = base.filter(r => cur === 'unk' ? true : (r.cur === 'any' || !r.cur || r.cur === cur));
    const cs = cur === 'unk' ? ['ac', 'dc'] : [cur];
    for (const c of cs) {
      const iv = rs.filter(r => r.cur === 'any' || !r.cur || r.cur === c).map(r => [r.minKw ?? 0, r.maxKw ?? Infinity, r]).sort((a, b) => a[0] - b[0]);
      let reach = 0, ok = iv.length && iv[0][0] === 0;
      for (const [lo, hi] of iv) { if (lo > reach + 1) { ok = false; break; } reach = Math.max(reach, hi); } // Klassengrenzen wie „bis 50“ / „ab 51“ gelten als lückenlos
      if (!ok || reach < (c === 'ac' ? 43 : Infinity)) return null; // Lücke -> keine Obergrenze (AC in Europa höchstens 43 kW)
      for (const [, , r] of iv) { if (!best || r.energy > best.energy) best = r; lo = Math.min(lo, r.energy); }
    }
  }
  if (!best) return null;
  // gleicher Preis in allen Leistungsklassen -> Preis eindeutig, keine Obergrenze
  return lo === best.energy ? { ...best, note: [best.note, 'Ladeleistung nicht gemeldet – Preis in allen Leistungsklassen gleich'].filter(Boolean).join(' · ') } : { ...best, upTo: true, upToWhy: 'Ladeleistung unbekannt – höchster Preis aller Leistungsklassen dieses Tarifs als Obergrenze' };
}

// Angebote für eine Station: persönliche Tarife (mine) + öffentlich veröffentlichte Ad-hoc-Angebote (für alle)
export function contractOffers(st, groups, catalog, mine, now = new Date(), rates = {}, date = now) {
  const out = [];
  if (!catalog) return out;
  REG = catalog.operators || null;
  // öffentliche Angebote (ohne Registrierung): gelten für alle Nutzer, nur bei belegtem Betreiber/Land/Leistung
  for (const provider of catalog.providers) for (const plan of provider.plans) {
    if (plan.type !== 'adhoc') continue;
    const fit = (plan.rules || []).filter(r => fits(r, st, provider, groups, date));
    if (!fit.length) { const cap = unknownPowerCap(plan, st, provider, groups, date, false); if (cap) fit.push(cap); }
    if (!fit.length) continue;
    const o = fit.map(r => offerFromRule(r, provider, plan, catalog, now, rates, false, groups, date, st)).filter(Boolean).sort((a, b) => eff(a) - eff(b))[0];
    // Zahlungswege: vom Anbieter veröffentlicht (plan.methods) oder gesetzliche Ad-hoc-Pflicht (AFIR, EU)
    if (o) { o.payBasis = plan.methods || plan.afir === false || plan.payUnverified ? null : (st.cc && st.cc !== 'CH' ? 'afir' : null); if (plan.payUnverified) { o.methods = null; o.payStatus = STATUS.UNK; } out.push(o); }
  }
  for (const { provider, plan } of activePlans(catalog, mine)) {
    if (plan.type === 'adhoc') continue;
    const own = (plan.rules || []).filter(r => r.scope === 'own' && fits(r, st, provider, groups, date));
    if (!own.length) { const cap = unknownPowerCap(plan, st, provider, groups, date, true); if (cap) own.push(cap); }
    if (own.length) {
      const best = own.map(r => offerFromRule(r, provider, plan, catalog, now, rates, true, groups, date, st)).filter(Boolean).sort((a, b) => eff(a) - eff(b))[0];
      if (best) { out.push(best); continue; }
    }
    // nicht zuordenbar: Partner/Roaming – nur Hinweis, nie Ranking
    const part = (plan.rules || []).find(r => r.scope === 'partner' && validAt(r, date, st));
    if (part || plan.unknownStation || plan.unknown) {
      const f = v => v.toFixed(2).replace('.', ',');
      const range = part?.energyLo != null ? ` (${f(part.energyLo)}–${f(part.energyHi)} €/kWh je Ladepunkt)` : part?.energy != null ? ` (Partner-/Roamingpreis ${f(part.energy)}${part.energyDc != null ? ' AC / ' + f(part.energyDc) + ' DC' : ''} €/kWh, falls die Station zum Partnernetz gehört)` : '';
      out.push({ provider: provider.name, providerId: provider.id, plan: plan.name, planType: planTypeText(plan), monthly: plan.monthly || 0, mine: true, kind: 'info', own: false, label: `${provider.name} (${plan.name})`, energy: null, status: STATUS.UNK,
        // 2.12: Roaming-Stufen: nationales/internationales Eigennetz und belegtes Partnernetz werden als Regeln bepreist;
        // stationsbezogen nicht belegtes Roaming ist nur „grundsätzlich mögliche Nutzung“ (Hinweis, nie im Vergleich)
        roaming: part ? 'grundsätzlich möglich' : null,
        why: `${part ? 'Roaming grundsätzlich möglich: ' : ''}${plan.unknown || plan.unknownStation || 'Ob diese Station zum Partner-/Roamingnetz gehört, ist nicht belegt'}${range} – an dieser Station nicht belegt, nicht im Vergleich`,
        source: plan.source?.title || provider.name, sourceUrl: plan.source?.url || null, methods: null, payUnverified: true,
        // 2.13.1: Zugehörigkeit nicht belegt -> nie als gesicherter Zahlungsweg formulieren (anbieterübergreifend)
        payText: `${provider.name}-Ladekarte/App: Nutzung an dieser Station nicht belegt${part ? ' (Roaming grundsätzlich möglich, nicht bestätigt)' : ''}` });
    }
  }
  return out;
}

// 3.9.4: Kein Preis, weil Tarife für diese Station nur mit (nicht ausgewähltem) Vertrag gelten -> als Grund nennen, nie im Vergleich.
// Auch Anbieter, die fremde Säulen als Partner mitabdecken, führen „eigene“ Regeln – deshalb alle, die günstigsten zwei (der Betreiber selbst ist in der Regel darunter)
export function contractOnly(st, catalog, mine, date = new Date()) {
  REG = catalog?.operators || null;
  const found = (catalog?.providers || []).filter(p => !mine?.[p.id]).map(provider => {
    const plans = provider.plans.filter(p => p.type !== 'adhoc').map(plan => {
      const r = (plan.rules || []).filter(r => r.scope === 'own' && (r.currency || plan.currency || 'EUR') === 'EUR' && fits(r, st, provider, st.groups || [], date) && planStatus(provider, plan, catalog, date, plan.rules.indexOf(r)).status !== STATUS.OLD);
      return r.length ? { name: plan.name.replace(/\s*\(.*$/, ''), monthly: plan.monthly || 0, energy: Math.max(...r.map(x => x.energy)), upTo: r.some(x => x.upTo || x.energy !== r[0].energy) } : null;
    }).filter(Boolean);
    return plans.length ? { provider: provider.name.replace(/\s*\(.*$/, ''), plans, low: Math.min(...plans.map(p => p.energy)) } : null;
  }).filter(Boolean).sort((a, b) => a.low - b.low).slice(0, 2);
  return found.length ? found : null;
}

// Ersparnis des persönlichen Tarifs gegenüber dem besten Angebot ohne Vertrag (gleiche Energiemenge, nur Energiepreis)
export function contractSaving(offers, kWh) {
  const c = offers.filter(o => o.mine && o.kind === 'contract' && o.energy != null).sort((a, b) => a.energy - b.energy)[0];
  const a = offers.filter(o => !o.mine && (o.energy != null || o.energyHi != null) && (o.kind === 'adhoc' || o.kind === 'tesla')).sort((x, y) => (x.energyHi ?? x.energy) - (y.energyHi ?? y.energy))[0];
  if (!c || !a) return null;
  const pa = a.energyHi ?? a.energy;
  return { contract: c, other: a, diff: (pa - c.energy) * kWh, kWh };
}
