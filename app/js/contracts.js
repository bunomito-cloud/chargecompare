// 2.8/2.9: Tarifkatalog – persönliche Ladekarten/Verträge und öffentlich veröffentlichte Ad-hoc-Angebote.
// Katalog (data/contracts/catalog.json); persönliche Auswahl nur lokal in den Einstellungen.
// Zuordnung zu einer Station ausschließlich über den im amtlichen Register/Community-Datensatz gemeldeten Betreiber
// (eigenes Netz bzw. belegtes Verbundnetz), optional Land und Leistungsstufe. Partner-/Roamingpreise ohne belegte
// Stationszugehörigkeit erscheinen nur als Hinweis („an dieser Station nicht belegt“) und nie im Ranking.
import { STATUS } from './core.js';

let catP = null, statusP = null;
export function loadCatalog() {
  catP ||= fetch('data/contracts/catalog.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).catch(() => null);
  statusP ||= fetch('data/contracts/status.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).catch(() => null);
  return Promise.all([catP, statusP]).then(([c, s]) => c && { ...c, status: s?.plans || {}, statusAt: s?.checked || null });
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

const ruleFits = (r, groups) => groups.some(g => (r.cur === 'any' || !r.cur || g.cur === r.cur) && (r.minKw == null || (g.kw || 0) >= r.minKw) && (r.maxKw == null || (g.kw || 0) <= r.maxKw));
const reCache = new Map();
const rx = s => { if (!reCache.has(s)) { try { reCache.set(s, new RegExp(s, 'i')); } catch { reCache.set(s, /^\b$/); } } return reCache.get(s); };
// Betreiber passt: rule.op (ein Muster), rule.ops (Liste) oder rule.net (Netzliste des Anbieters, z. B. Verbundpartner)
function opFits(r, st, provider) {
  const op = st.op || '';
  if (r.op && rx(r.op).test(op)) return true;
  if (r.ops && r.ops.some(o => rx(o).test(op))) return true;
  if (r.net && (provider.networks?.[r.net] || []).some(o => rx(o).test(op))) return true;
  return false;
}
const ccFits = (r, st) => !r.cc || (st.cc && (Array.isArray(r.cc) ? r.cc.includes(st.cc) : r.cc === st.cc));
const validAt = (r, now) => (!r.from || now >= new Date(r.from)) && (!r.to || now <= new Date(r.to + 'T23:59:59'));

// Gültigkeit der Tarifangabe nach Datenqualität (2.9): automatisch auf der offiziellen Seite bestätigt ≤ 10 Tage -> BESTÄTIGT;
// Seite weicht ab -> VERALTET (nicht im Vergleich); offizielle Seite bei der Pflege gelesen ≤ 90 Tage -> HINWEIS;
// Sekundärquellen (Presse/Vergleich) ≤ 45 Tage -> HINWEIS; danach VERALTET.
const MAX_AGE = { official: 90, secondary: 45 };
export function planStatus(provider, plan, catalog, now = new Date(), ruleIdx = null) {
  const key = `${provider.id}/${plan.id}`;
  let v = catalog.status?.[key];
  if (v?.ok && Array.isArray(v.rules) && ruleIdx != null && !v.rules.includes(ruleIdx)) v = null; // Bestätigung betrifft andere Preise dieses Tarifs
  const age = d => (now - new Date(d)) / 864e5;
  if (v?.ok === false) return { status: STATUS.OLD, why: `Offizielle Tarifseite bestätigt die hinterlegte Angabe nicht mehr (Prüfung ${new Date(v.at).toLocaleDateString('de-DE')}${v.missing?.length ? ': ' + v.missing.join(', ') : ''}) – Tarif vermutlich geändert, nicht im Vergleich` };
  if (v?.ok && age(v.at) <= 10) return { status: STATUS.OK, why: `Tarifname, Geltungsbereich und Preis auf der offiziellen Tarifseite automatisch bestätigt am ${new Date(v.at).toLocaleDateString('de-DE')}` };
  const src = plan.source || {}, chk = src.checked, q = src.quality || 'secondary', max = MAX_AGE[q] || 45;
  if (chk && age(chk) > max) return { status: STATUS.OLD, why: `Tarifangabe vom ${new Date(chk).toLocaleDateString('de-DE')} (${q === 'official' ? 'offizielle Seite' : 'Sekundärquelle'}) – älter als ${max} Tage und nicht automatisch bestätigt` };
  return { status: STATUS.HINT, why: `${q === 'official' ? 'Offizielle Tarifangabe' : 'Veröffentlichter Tarif laut Sekundärquelle'}, geprüft ${chk ? new Date(chk).toLocaleDateString('de-DE') : '–'} (${src.how || 'Quelle'})` };
}

function fxConv(v, cur, rates) { if (v == null) return null; if (!cur || cur === 'EUR') return v; const r = rates?.[cur]; return r ? v / r : null; }

function offerFromRule(r, provider, plan, catalog, now, rates, mine) {
  const cur = r.currency || plan.currency || 'EUR', e = fxConv(r.energy, cur, rates);
  if (e == null) return null;
  const q = planStatus(provider, plan, catalog, now, (plan.rules || []).indexOf(r));
  const fxNote = cur !== 'EUR' ? ` · Originalpreis ${String(r.energy).replace('.', ',')} ${cur}/kWh, umgerechnet mit ${rates?._src || 'EZB-Referenzkurs'}${rates?._date ? ' vom ' + new Date(rates._date).toLocaleDateString('de-DE') : ''} (Kartenabrechnung kann abweichen)` : '';
  return {
    provider: provider.name, providerId: provider.id, plan: plan.name, planType: planTypeText(plan), monthly: plan.monthly || 0, mine, currency: cur, energyOrig: cur !== 'EUR' ? r.energy : undefined,
    session: 0, minute: r.minute ? { v: fxConv(r.minute.v, cur, rates), from: r.minute.from || 0 } : null, source: plan.source?.title || provider.name, sourceUrl: plan.source?.url || provider.web || null, updated: plan.source?.checked || null, fetched: plan.source?.checked || null,
    vatIncl: true, kind: mine ? 'contract' : 'adhoc', own: true, label: r.label, energy: e, energyHi: r.upTo ? e : null, upTo: !!r.upTo,
    status: q.status === STATUS.OK && r.upTo ? STATUS.HINT : q.status,
    why: q.why + (r.upTo ? ' · Obergrenze laut Anbieter (standortabhängig, tatsächlicher Preis ≤ Angabe)' : '') + (plan.monthly ? ` · Grundgebühr ${plan.monthly.toFixed(2).replace('.', ',')} €/Monat (nicht je Ladevorgang eingerechnet)` : '') + (r.note ? ' · ' + r.note : '') + (r.minute?.note ? ' · ' + r.minute.note : '') + fxNote,
    idle: r.idle ? { v: fxConv(r.idle.v, cur, rates), from: r.idle.from, cap: r.idle.cap != null ? fxConv(r.idle.cap, cur, rates) : null, note: r.idle.note || null } : null,
    methods: mine ? ['contract'] : null, payText: mine ? `${provider.name}: deine Ladekarte/App (${plan.name})` : (plan.payText || 'Ad-hoc laut Anbieter (Zahlungsform je Ladepunkt nicht belegt)'),
    requires: mine ? `${provider.name} – ${plan.name} (${planTypeText(plan)}; laut deinem Profil vorhanden)` : null,
    payBasis: null, priceAt: () => e,
  };
}

// Angebote für eine Station: persönliche Tarife (mine) + öffentlich veröffentlichte Ad-hoc-Angebote (für alle)
export function contractOffers(st, groups, catalog, mine, now = new Date(), rates = {}) {
  const out = [];
  if (!catalog) return out;
  // öffentliche Angebote (ohne Registrierung): gelten für alle Nutzer, nur bei belegtem Betreiber/Land/Leistung
  for (const provider of catalog.providers) for (const plan of provider.plans) {
    if (plan.type !== 'adhoc') continue;
    const fit = (plan.rules || []).filter(r => r.energy != null && opFits(r, st, provider) && ccFits(r, st) && validAt(r, now) && ruleFits(r, groups));
    if (!fit.length) continue;
    const o = offerFromRule(fit.sort((a, b) => a.energy - b.energy)[0], provider, plan, catalog, now, rates, false);
    if (o) { o.payBasis = plan.afir === false ? null : (st.cc && st.cc !== 'CH' ? 'afir' : null); out.push(o); }
  }
  for (const { provider, plan } of activePlans(catalog, mine)) {
    if (plan.type === 'adhoc') continue;
    const own = (plan.rules || []).filter(r => r.scope === 'own' && r.energy != null && opFits(r, st, provider) && ccFits(r, st) && validAt(r, now) && ruleFits(r, groups));
    if (own.length) {
      const best = own.map(r => offerFromRule(r, provider, plan, catalog, now, rates, true)).filter(Boolean).sort((a, b) => (a.energyHi ?? a.energy) - (b.energyHi ?? b.energy))[0];
      if (best) { out.push(best); continue; }
    }
    // nicht zuordenbar: Partner/Roaming – nur Hinweis, nie Ranking
    const part = (plan.rules || []).find(r => r.scope === 'partner');
    if (part || plan.unknownStation || plan.unknown) {
      const f = v => v.toFixed(2).replace('.', ',');
      const range = part?.energyLo != null ? ` (${f(part.energyLo)}–${f(part.energyHi)} €/kWh je Ladepunkt)` : part?.energy != null ? ` (Partner-/Roamingpreis ${f(part.energy)}${part.energyDc != null ? ' AC / ' + f(part.energyDc) + ' DC' : ''} €/kWh, falls die Station zum Partnernetz gehört)` : '';
      out.push({ provider: provider.name, providerId: provider.id, plan: plan.name, planType: planTypeText(plan), monthly: plan.monthly || 0, mine: true, kind: 'info', own: false, label: `${provider.name} (${plan.name})`, energy: null, status: STATUS.UNK,
        why: `${plan.unknown || plan.unknownStation || 'Ob diese Station zum Partner-/Roamingnetz gehört, ist nicht belegt'}${range} – an dieser Station nicht belegt, nicht im Vergleich`,
        source: plan.source?.title || provider.name, sourceUrl: plan.source?.url || null, payText: `${provider.name}: deine Ladekarte/App (${plan.name})` });
    }
  }
  return out;
}

// Ersparnis des persönlichen Tarifs gegenüber dem besten Angebot ohne Vertrag (gleiche Energiemenge, nur Energiepreis)
export function contractSaving(offers, kWh) {
  const c = offers.filter(o => o.mine && o.kind === 'contract' && o.energy != null).sort((a, b) => a.energy - b.energy)[0];
  const a = offers.filter(o => !o.mine && (o.energy != null || o.energyHi != null) && (o.kind === 'adhoc' || o.kind === 'tesla')).sort((x, y) => (x.energyHi ?? x.energy) - (y.energyHi ?? y.energy))[0];
  if (!c || !a) return null;
  const pa = a.energyHi ?? a.energy;
  return { contract: c, other: a, diff: (pa - c.energy) * kWh, kWh };
}
