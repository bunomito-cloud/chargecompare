// 2.8: Persönliche Ladekarten & Vertragstarife.
// Katalog (data/contracts/catalog.json) mit veröffentlichten Tarifen; Auswahl je Anbieter nur lokal in den Einstellungen.
// Zuordnung zu einer Station ausschließlich über den gemeldeten Betreiber (eigenes Netz). Partner-/Roamingpreise sind nicht
// je Station veröffentlicht: sie erscheinen nur als Hinweis („Preis an dieser Station nicht belegt“) und nie im Ranking.
import { STATUS } from './core.js';

let catP = null, statusP = null;
export function loadCatalog() {
  catP ||= fetch('data/contracts/catalog.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).catch(() => null);
  statusP ||= fetch('data/contracts/status.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).catch(() => null);
  return Promise.all([catP, statusP]).then(([c, s]) => c && { ...c, status: s?.plans || {}, statusAt: s?.checked || null });
}

// aktive Tarife des Nutzers: [{provider, plan}]
export function activePlans(catalog, mine) {
  if (!catalog || !mine) return [];
  const out = [];
  for (const p of catalog.providers) { const id = mine[p.id]; if (!id) continue; const plan = p.plans.find(x => x.id === id); if (plan) out.push({ provider: p, plan }); }
  return out;
}

const ruleFits = (r, groups) => groups.some(g => (r.cur === 'any' || !r.cur || g.cur === r.cur) && (r.minKw == null || (g.kw || 0) >= r.minKw) && (r.maxKw == null || (g.kw || 0) <= r.maxKw));

// Status eines Katalogtarifs: amtliche Tarifseite automatisch bestätigt (≤ 10 Tage) -> BESTÄTIGT; Seite weicht ab -> VERALTET;
// sonst HINWEIS (Sekundärquellen mit Prüfdatum), älter als 120 Tage -> VERALTET
export function planStatus(provider, plan, catalog, now = new Date()) {
  const key = `${provider.id}/${plan.id}`, v = catalog.status?.[key];
  const age = d => (now - new Date(d)) / 864e5;
  if (v?.ok === false) return { status: STATUS.OLD, why: `Offizielle Tarifseite nennt den hinterlegten Preis nicht mehr (Prüfung ${new Date(v.at).toLocaleDateString('de-DE')}) – Tarif vermutlich geändert, nicht im Vergleich` };
  if (v?.ok && age(v.at) <= 10) return { status: STATUS.OK, why: `Preis auf der offiziellen Tarifseite automatisch bestätigt am ${new Date(v.at).toLocaleDateString('de-DE')}` };
  const chk = plan.source?.checked;
  if (chk && age(chk) > 120) return { status: STATUS.OLD, why: `Tarifangabe vom ${new Date(chk).toLocaleDateString('de-DE')} – älter als 120 Tage` };
  return { status: STATUS.HINT, why: `Veröffentlichter Tarif, geprüft ${chk ? new Date(chk).toLocaleDateString('de-DE') : '–'} (${plan.source?.how || 'Quelle'})` };
}

// Angebote der persönlichen Tarife für eine Station (groups = vom Filter erfasste Gruppen)
export function contractOffers(st, groups, catalog, mine, now = new Date()) {
  const out = [];
  for (const { provider, plan } of activePlans(catalog, mine)) {
    const base = { provider: provider.name, providerId: provider.id, plan: plan.name, monthly: plan.monthly || 0, mine: true, currency: 'EUR', session: 0, minute: null,
      source: plan.source?.title || provider.name, sourceUrl: plan.source?.url || provider.web || null, updated: plan.source?.checked || null, fetched: plan.source?.checked || null,
      methods: ['contract'], payText: `${provider.name}: deine Ladekarte/App (${plan.name})`, vatIncl: true };
    const own = (plan.rules || []).filter(r => r.scope === 'own' && r.op && new RegExp(r.op, 'i').test(st.op || '') && r.energy != null && ruleFits(r, groups));
    if (own.length) {
      const r = own.sort((a, b) => a.energy - b.energy)[0], q = planStatus(provider, plan, catalog, now);
      out.push({ ...base, kind: 'contract', own: true, requires: `${provider.name}-Ladekarte bzw. -App mit Tarif „${plan.name}“ (laut deinem Profil vorhanden)`, label: r.label, energy: r.energy,
        status: q.status, why: q.why + (plan.monthly ? ` · Grundgebühr ${plan.monthly.toFixed(2).replace('.', ',')} €/Monat (nicht je Ladevorgang eingerechnet)` : ''),
        idle: r.idle ? { v: r.idle.v, from: r.idle.from, cap: r.idle.cap } : null, priceAt: () => r.energy });
      continue;
    }
    // nicht zuordenbar: Partner/Roaming – nur Hinweis, nie Ranking
    const part = (plan.rules || []).find(r => r.scope === 'partner');
    if (part || plan.unknownStation || plan.unknown) {
      const range = part?.energyLo != null ? ` (${part.energyLo.toFixed(2).replace('.', ',')}–${part.energyHi.toFixed(2).replace('.', ',')} €/kWh je Ladepunkt)` : part?.energy != null ? ` (Partnerpreis ${part.energy.toFixed(2).replace('.', ',')} €/kWh, falls Partnerstation)` : '';
      out.push({ ...base, kind: 'info', own: false, label: `${provider.name} (${plan.name})`, energy: null, status: STATUS.UNK,
        why: `${plan.unknown || plan.unknownStation || 'Ob diese Station zum Partnernetz gehört, ist nicht veröffentlicht'}${range} – an dieser Station nicht belegt, nicht im Vergleich`,
        freeText: null, payText: base.payText });
    }
  }
  return out;
}

// Ersparnis des persönlichen Tarifs gegenüber dem besten Angebot ohne Vertrag (gleiche Energiemenge, nur Energiepreis)
export function contractSaving(offers, kWh) {
  const c = offers.filter(o => o.mine && o.kind === 'contract' && o.energy != null).sort((a, b) => a.energy - b.energy)[0];
  const a = offers.filter(o => !o.mine && o.energy != null && (o.kind === 'adhoc' || o.kind === 'tesla')).sort((x, y) => (x.energyHi ?? x.energy) - (y.energyHi ?? y.energy))[0];
  if (!c || !a) return null;
  const pa = a.energyHi ?? a.energy;
  return { contract: c, other: a, diff: (pa - c.energy) * kWh, kWh };
}
