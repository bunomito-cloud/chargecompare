// Tesla-Schutz: Fingerabdruck berechneter Stile zentraler Tesla-Elemente (Schutzgrenze UX 11: Tesla-Ansicht unverändert).
export const SEL = ['.ccx-top', '.ccx-capsule', '.ccx-sheet', '.ccx-body', '.ccx-hero', '.ccx-cluster .cost', '.ccx-cluster .time', '.ccx-cluster .qual', '.ccx-total', '.ccx-name', '.ccx-q', '.ccx-q .qm i.on', '.ccx-metric b', '.ccx-actions .ccx-btn.primary', '.ccx-actions .ccx-btn:not(.primary)', '.ccx-tag', '#ccxDock', '#ccxDock .ccx-alt', '#ccxDock .ccx-alt .t', '.ccx-nav', '.ccx-nav button', '.ccx-nav button[aria-current=page]', '.leaflet-marker-pane .pm.pmrec', '.leaflet-marker-pane .pm:not(.pmrec)', '.leaflet-marker-pane .ccx-cl', '.ccx-mapnote', '.ccx-mapctx', '.ccx-seg button[aria-pressed=true]', '.ccx-chip'];
export const fingerprint = p => p.evaluate(sel => {
  const P = ['fontSize', 'fontWeight', 'letterSpacing', 'color', 'backgroundColor', 'backgroundImage', 'borderTopLeftRadius', 'borderTopWidth', 'borderTopStyle', 'borderTopColor', 'boxShadow', 'paddingTop', 'paddingLeft', 'opacity', 'backdropFilter', 'transitionDuration', 'animationName', 'display', 'position'];
  const out = {};
  for (const s of sel) { const e = document.querySelector(s); if (!e) { out[s] = null; continue; } const c = getComputedStyle(e), r = e.getBoundingClientRect(); const o = { w: Math.round(r.width), h: Math.round(r.height) }; for (const k of P) o[k] = c[k]; out[s] = o; }
  return out;
}, SEL);
export const diffFp = (a, b) => { const d = []; for (const s of Object.keys(a)) { if (JSON.stringify(a[s]) !== JSON.stringify(b[s])) { const ks = a[s] && b[s] ? Object.keys(a[s]).filter(k => a[s][k] !== b[s][k]) : ['vorhanden']; d.push(`${s}: ${ks.join(',')}`); } } return d; };
