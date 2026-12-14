// ChargeCompare – privater Zugang (Cloudflare Worker + D1, kostenloser Tarif).
// Schützt die App-Oberfläche serverseitig: ohne gültige Sitzung wird keine App-Datei ausgeliefert.
// Einladungen und Gerätecodes sind einmalig, zeitlich begrenzt und nur als Hash gespeichert; Sitzungen 30 Tage,
// serverseitig jederzeit widerrufbar. Offene Ladedaten (Open Data) kommen weiterhin von GitHub Pages (DATA_BASE).
// Persönliche Einstellungen, Ladekarten, Ladeprotokoll und OCM-Schlüssel bleiben lokal auf dem Gerät.

const DAY = 864e5;
const SESSION_DAYS = 30;
const INVITE_DAYS = 7;
const DEVICE_MIN = 15;
const COOKIE = '__Host-cc_sess';
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // ohne verwechselbare Zeichen

// ---------- Hilfen ----------
const enc = new TextEncoder();
const b64url = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const randomToken = (bytes = 32) => b64url(crypto.getRandomValues(new Uint8Array(bytes)));
function randomCode(len = 8) {
  const out = [], max = 256 - (256 % CODE_ALPHABET.length);
  while (out.length < len) for (const b of crypto.getRandomValues(new Uint8Array(len * 2))) if (b < max && out.length < len) out.push(CODE_ALPHABET[b % CODE_ALPHABET.length]);
  return out.join('');
}
async function sha(str) { return b64url(await crypto.subtle.digest('SHA-256', enc.encode(str))); }
const hashOf = (env, v) => sha(`${v}|${env.TOKEN_PEPPER}`);
async function safeEqual(a, b) { // zeitkonstanter Vergleich über Hashes
  const [x, y] = await Promise.all([crypto.subtle.digest('SHA-256', enc.encode(a)), crypto.subtle.digest('SHA-256', enc.encode(b))]);
  return crypto.subtle.timingSafeEqual(x, y);
}
const now = () => Date.now();
const js = v => JSON.stringify(v).replace(/</g, '\\u003c').replace(/\u2028|\u2029/g, ''); // sicher in <script> einbetten
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const SEC = { 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff', 'Cross-Origin-Opener-Policy': 'same-origin' };
const json = (data, status = 200, extra = {}) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...SEC, ...extra } });
const ipOf = req => req.headers.get('CF-Connecting-IP') || 'local';
function cookieOf(req) { const m = (req.headers.get('Cookie') || '').match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`)); return m ? m[1] : null; }
const setCookie = (sid, maxAgeSec) => `${COOKIE}=${sid}; Path=/; Max-Age=${maxAgeSec}; HttpOnly; Secure; SameSite=Lax`;
const clearCookie = () => `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;

// Anfragebegrenzung je Schlüssel (z. B. IP): höchstens max Versuche je Zeitfenster
async function limited(env, key, max, windowMs) {
  const t = now(), k = await sha(key);
  const row = await env.DB.prepare('SELECT n, reset_at FROM attempts WHERE key = ?').bind(k).first();
  if (!row || row.reset_at < t) { await env.DB.prepare('INSERT OR REPLACE INTO attempts (key, n, reset_at) VALUES (?, 1, ?)').bind(k, t + windowMs).run(); return false; }
  if (row.n >= max) return true;
  await env.DB.prepare('UPDATE attempts SET n = n + 1 WHERE key = ?').bind(k).run();
  return false;
}

// ---------- Sitzungen ----------
async function sessionOf(env, req) {
  const sid = cookieOf(req); if (!sid || sid.length < 40) return null;
  const h = await hashOf(env, sid), t = now();
  const s = await env.DB.prepare(`SELECT s.hash, s.expires_at, s.touched_at, u.id, u.name, u.role, u.status, u.expires_at AS uexp
    FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.hash = ?`).bind(h).first();
  if (!s) return null;
  if (s.expires_at < t || s.status !== 'active' || (s.uexp && s.uexp < t)) return null;
  if (t - s.touched_at > DAY) { // höchstens einmal täglich schreiben (Schreiblimit)
    await env.DB.batch([env.DB.prepare('UPDATE sessions SET touched_at = ? WHERE hash = ?').bind(t, h), env.DB.prepare('UPDATE users SET last_seen = ? WHERE id = ?').bind(t, s.id)]);
  }
  return { hash: h, user: { id: s.id, name: s.name, role: s.role }, expires: s.expires_at };
}
async function newSession(env, userId) {
  const sid = randomToken(32), t = now(), u = await env.DB.prepare('SELECT expires_at FROM users WHERE id = ?').bind(userId).first();
  const exp = Math.min(t + SESSION_DAYS * DAY, u?.expires_at || Infinity);
  await env.DB.batch([env.DB.prepare('INSERT INTO sessions (hash, user_id, created_at, expires_at, touched_at) VALUES (?, ?, ?, ?, ?)').bind(await hashOf(env, sid), userId, t, exp, t),
    env.DB.prepare('UPDATE users SET last_seen = ? WHERE id = ?').bind(t, userId)]);
  return { cookie: setCookie(sid, Math.max(60, Math.floor((exp - t) / 1000))), expires: exp };
}
// Einladung oder Gerätecode einlösen (einmalig, nicht abgelaufen, Benutzer aktiv)
async function redeem(env, value, kinds) {
  const h = await hashOf(env, value.trim().toUpperCase().length === 8 ? value.trim().toUpperCase() : value.trim()), t = now();
  const tok = await env.DB.prepare(`SELECT t.hash, t.user_id, t.kind, t.expires_at, t.used_at, u.status, u.expires_at AS uexp FROM tokens t JOIN users u ON u.id = t.user_id WHERE t.hash = ?`).bind(h).first();
  if (!tok || !kinds.includes(tok.kind)) return { error: 'Code ungültig' };
  if (tok.used_at) return { error: 'Dieser Code wurde bereits verwendet' };
  if (tok.expires_at < t) return { error: 'Dieser Code ist abgelaufen' };
  if (tok.status !== 'active' || (tok.uexp && tok.uexp < t)) return { error: 'Zugang ist nicht aktiv' };
  const r = await env.DB.prepare('UPDATE tokens SET used_at = ? WHERE hash = ? AND used_at IS NULL').bind(t, h).run();
  if (!r.meta.changes) return { error: 'Dieser Code wurde bereits verwendet' }; // gleichzeitige Einlösung
  return { userId: tok.user_id };
}
async function issueToken(env, userId, kind) {
  const value = kind === 'device' ? randomCode(8) : randomToken(24), t = now();
  const exp = t + (kind === 'device' ? DEVICE_MIN * 6e4 : INVITE_DAYS * DAY);
  if (kind === 'invite') await env.DB.prepare("DELETE FROM tokens WHERE user_id = ? AND kind = 'invite' AND used_at IS NULL").bind(userId).run(); // nur die neueste Einladung gilt
  await env.DB.prepare('INSERT INTO tokens (hash, user_id, kind, expires_at, created_at) VALUES (?, ?, ?, ?, ?)').bind(await hashOf(env, value), userId, kind, exp, t).run();
  return { value, expires: exp };
}

// ---------- Seiten ----------
function page(title, body, script = '') {
  const nonce = randomToken(16);
  const html = `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#0b5d63"><title>${esc(title)} · ChargeCompare</title><link rel="icon" href="/icon-180.png">
<style>:root{color-scheme:light dark}body{font:16px/1.45 -apple-system,system-ui,sans-serif;margin:0;padding:max(16px,env(safe-area-inset-top)) 16px 32px;max-width:640px;margin-inline:auto}
h1{font-size:1.35em;margin:.4em 0 .2em}.card{border:1px solid #8884;border-radius:12px;padding:14px;margin:12px 0}input,button,select{font:inherit;padding:10px 12px;border-radius:10px;border:1px solid #8886;box-sizing:border-box}
input{width:100%}button{background:#0b5d63;color:#fff;border:0;cursor:pointer}button.sec{background:#8883;color:inherit}button.warn{background:#a33}.small{font-size:.86em;opacity:.8}.msg{padding:8px 10px;border-radius:8px;background:#0b5d6322;margin:8px 0}.err{background:#a333}
table{width:100%;border-collapse:collapse}td,th{padding:6px 4px;border-bottom:1px solid #8883;text-align:left;vertical-align:top}.row{display:flex;gap:8px;flex-wrap:wrap}.row>*{flex:1}code{word-break:break-all}</style></head>
<body>${body}${script ? `<script nonce="${nonce}">${script}</script>` : ''}</body></html>`;
  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', ...SEC,
    'Content-Security-Policy': `default-src 'self'; script-src 'nonce-${nonce}'; style-src 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'` } });
}
const POST = `async function post(u,b){const r=await fetch(u,{method:'POST',headers:{'Content-Type':'application/json','X-CC':'1'},body:JSON.stringify(b||{})});let j={};try{j=await r.json()}catch{}if(!r.ok)throw new Error(j.error||('Fehler '+r.status));return j}
function show(id,t,e){const m=document.getElementById(id);m.textContent=t;m.className='msg'+(e?' err':'');m.hidden=!t}`;

const loginPage = (next = '/') => page('Anmelden', `<h1>ChargeCompare</h1><p>Privater Zugang. Bitte den persönlichen Einladungslink öffnen oder einen <b>Gerätecode</b> eingeben.</p>
<div class="card"><label>Gerätecode (8 Zeichen)<br><input id="c" autocomplete="one-time-code" autocapitalize="characters" maxlength="40" placeholder="z. B. K7MP-2QXA"></label><br><br><button id="go">Anmelden</button><div id="m" class="msg" hidden></div></div>
<p class="small">Gerätecode erzeugen: in der App auf einem bereits angemeldeten Gerät unter Einstellungen → „Zugang“ → „Weiteres Gerät anmelden“ (z. B. für die Home-Bildschirm-App). Codes gelten 15 Minuten und nur einmal.</p>`,
`${POST}document.getElementById('go').onclick=async()=>{try{await post('/api/login',{code:document.getElementById('c').value.replace(/[\\s-]/g,'')});location.replace(${js(next)})}catch(e){show('m',e.message,1)}}`);

const invitePage = token => page('Einladung', `<h1>Einladung zu ChargeCompare</h1><p>Mit dieser persönlichen Einladung wird <b>dieses Gerät</b> für 30 Tage angemeldet. Die Einladung ist nur einmal verwendbar.</p>
<div class="card"><button id="go">Zugang auf diesem Gerät aktivieren</button><div id="m" class="msg" hidden></div></div>
<p class="small">Tipp iPhone: nach dem Aktivieren in Safari „Teilen“ → „Zum Home-Bildschirm“. Die Home-Bildschirm-App hat einen eigenen Speicher – dort einmal mit einem Gerätecode anmelden (wird nach der Aktivierung angezeigt).</p>`,
`${POST}document.getElementById('go').onclick=async()=>{try{await post('/api/redeem',{token:${js(token)}});location.replace('/?welcome=1')}catch(e){show('m',e.message,1)}}`);

const setupPage = () => page('Administrator', `<h1>Administratorzugang</h1><p>Einmaliger Einrichtungs- bzw. Wiederherstellungscode (in Cloudflare als Secret <code>ADMIN_SETUP_CODE</code> hinterlegt). Jeder Code funktioniert nur einmal.</p>
<div class="card"><input id="c" type="password" autocomplete="off" placeholder="Einrichtungscode"><br><br><button id="go">Als Administrator anmelden</button><div id="m" class="msg" hidden></div></div>`,
`${POST}document.getElementById('go').onclick=async()=>{try{await post('/api/admin/setup',{code:document.getElementById('c').value});location.replace('/admin')}catch(e){show('m',e.message,1)}}`);

const adminPage = me => page('Benutzerverwaltung', `<h1>Benutzerverwaltung</h1><p class="small">Angemeldet als ${esc(me.name)} (Administrator) · <a href="/">zur App</a></p>
<div class="card"><b>Benutzer hinzufügen</b><div class="row" style="margin-top:8px"><input id="n" placeholder="Bezeichnung, z. B. Thomas" maxlength="60"><input id="e" type="email" placeholder="E-Mail (optional)" maxlength="120"></div>
<div class="row" style="margin-top:8px"><select id="d"><option value="">unbefristet</option><option value="7">7 Tage</option><option value="30">30 Tage</option><option value="90">90 Tage</option><option value="365">1 Jahr</option></select><button id="add">Hinzufügen und Einladung erzeugen</button></div><div id="m" class="msg" hidden></div></div>
<div class="card"><b>Benutzer</b><table><thead><tr><th>Name</th><th>Status</th><th>Aktionen</th></tr></thead><tbody id="list"></tbody></table></div>
<p class="small">Einladungslinks gelten ${INVITE_DAYS} Tage und nur einmal. „Sperren“ beendet sofort alle Sitzungen des Benutzers (gilt auch für bereits angemeldete Geräte); „Entziehen“ ist dauerhaft.</p>`,
`${POST}
const fmt=t=>t?new Date(t).toLocaleDateString('de-DE'):'–';
async function load(){const r=await fetch('/api/admin/users',{headers:{'X-CC':'1'}});const j=await r.json();const tb=document.getElementById('list');tb.innerHTML='';
for(const u of j.users){const tr=document.createElement('tr');const st={active:'aktiv',blocked:'gesperrt',revoked:'entzogen'}[u.status]+(u.expires_at?' bis '+fmt(u.expires_at):'');
tr.innerHTML='<td></td><td></td><td></td>';tr.children[0].textContent=u.name+(u.email?' · '+u.email:'')+(u.role==='admin'?' (Admin)':'');tr.children[1].textContent=st+' · Geräte: '+u.sessions+' · zuletzt '+fmt(u.last_seen)+(u.pending?' · Einladung offen':'');
const acts=u.role==='admin'?[]:u.status==='active'?[['Einladung','invite'],['Sperren','block'],['Abmelden','logout'],['Entziehen','revoke']]:u.status==='blocked'?[['Freischalten','unblock'],['Entziehen','revoke']]:[['Wieder aufnehmen','unblock']];
for(const[l,a]of acts){const b=document.createElement('button');b.textContent=l;b.className=a==='revoke'||a==='block'?'warn':'sec';b.style.margin='2px';b.onclick=async()=>{if((a==='revoke'||a==='block')&&!confirm(l+': '+u.name+'?'))return;try{const x=await post('/api/admin/users/'+u.id+'/'+a);if(x.link)showLink(u.name,x.link);await load()}catch(e){show('m',e.message,1)}};tr.children[2].append(b)}
tb.append(tr)}}
function showLink(n,l){const m=document.getElementById('m');m.hidden=false;m.className='msg';m.innerHTML='';const p=document.createElement('div');p.textContent='Einladung für '+n+' (einmalig, '+${INVITE_DAYS}+' Tage gültig):';const c=document.createElement('code');c.textContent=l;
const b=document.createElement('button');b.textContent=navigator.share?'Teilen':'Kopieren';b.onclick=()=>navigator.share?navigator.share({title:'ChargeCompare-Einladung',text:'Deine persönliche Einladung (nur für dich, einmalig):',url:l}):navigator.clipboard.writeText(l);m.append(p,c,document.createElement('br'),b)}
document.getElementById('add').onclick=async()=>{try{const x=await post('/api/admin/users',{name:document.getElementById('n').value,email:document.getElementById('e').value,days:document.getElementById('d').value});showLink(x.name,x.link);document.getElementById('n').value='';document.getElementById('e').value='';await load()}catch(e){show('m',e.message,1)}};
load();`);

// ---------- Anfragen ----------
async function api(req, env, url) {
  const p = url.pathname, method = req.method, ip = ipOf(req);
  if (method === 'POST') { // CSRF-Schutz: nur gleiche Herkunft mit eigenem Kopf
    const origin = req.headers.get('Origin');
    if (req.headers.get('X-CC') !== '1' || (origin && origin !== url.origin)) return json({ error: 'Anfrage abgelehnt' }, 403);
  }
  const body = method === 'POST' ? await req.json().catch(() => ({})) : {};
  if (p === '/api/redeem' && method === 'POST') {
    if (await limited(env, `login:${ip}`, 10, 15 * 6e4)) return json({ error: 'Zu viele Versuche – bitte 15 Minuten warten' }, 429);
    const r = await redeem(env, String(body.token || ''), ['invite']); if (r.error) return json({ error: r.error }, 400);
    const s = await newSession(env, r.userId); return json({ ok: true }, 200, { 'Set-Cookie': s.cookie });
  }
  if (p === '/api/login' && method === 'POST') {
    if (await limited(env, `login:${ip}`, 10, 15 * 6e4)) return json({ error: 'Zu viele Versuche – bitte 15 Minuten warten' }, 429);
    const code = String(body.code || '');
    const r = await redeem(env, code, ['device', 'invite']); if (r.error) return json({ error: r.error }, 400);
    const s = await newSession(env, r.userId); return json({ ok: true }, 200, { 'Set-Cookie': s.cookie });
  }
  if (p === '/api/admin/setup' && method === 'POST') {
    if (await limited(env, `setup:${ip}`, 5, 60 * 6e4)) return json({ error: 'Zu viele Versuche – bitte eine Stunde warten' }, 429);
    const code = String(body.code || ''), want = String(env.ADMIN_SETUP_CODE || '');
    if (want.length < 20 || !(await safeEqual(code, want))) return json({ error: 'Code ungültig' }, 400);
    const ch = await sha(`setup|${want}`);
    if (await env.DB.prepare('SELECT 1 FROM setup_used WHERE hash = ?').bind(ch).first()) return json({ error: 'Dieser Einrichtungscode wurde bereits verwendet – zur Wiederherstellung in Cloudflare einen neuen Wert für ADMIN_SETUP_CODE setzen' }, 400);
    let admin = await env.DB.prepare("SELECT id FROM users WHERE role = 'admin'").first();
    if (!admin) { admin = { id: randomToken(12) }; await env.DB.prepare("INSERT INTO users (id, name, role, status, created_at) VALUES (?, 'Administrator', 'admin', 'active', ?)").bind(admin.id, now()).run(); }
    await env.DB.batch([env.DB.prepare('INSERT INTO setup_used (hash, used_at) VALUES (?, ?)').bind(ch, now()), env.DB.prepare("UPDATE users SET status = 'active', expires_at = NULL WHERE id = ?").bind(admin.id),
      env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(admin.id)]); // Wiederherstellung beendet alle bisherigen Admin-Sitzungen
    const s = await newSession(env, admin.id); return json({ ok: true }, 200, { 'Set-Cookie': s.cookie });
  }
  const sess = await sessionOf(env, req);
  if (!sess) return json({ error: 'Nicht angemeldet' }, 401, { 'Set-Cookie': clearCookie() });
  if (p === '/api/me') return json({ id: sess.user.id, name: sess.user.name, role: sess.user.role, expires: sess.expires });
  if (p === '/api/logout' && method === 'POST') { await env.DB.prepare('DELETE FROM sessions WHERE hash = ?').bind(sess.hash).run(); return json({ ok: true }, 200, { 'Set-Cookie': clearCookie() }); }
  if (p === '/api/device-code' && method === 'POST') {
    if (await limited(env, `dev:${sess.user.id}`, 10, 60 * 6e4)) return json({ error: 'Zu viele Codes – bitte später erneut' }, 429);
    const t = await issueToken(env, sess.user.id, 'device'); return json({ code: t.value.replace(/^(.{4})/, '$1-'), expires: t.expires });
  }
  if (!p.startsWith('/api/admin/')) return json({ error: 'Unbekannt' }, 404);
  if (sess.user.role !== 'admin') return json({ error: 'Keine Berechtigung' }, 403);
  if (p === '/api/admin/users' && method === 'GET') {
    const t0 = now(); // Aufräumen: abgelaufene Sitzungen, Codes und Zählerstände
    await env.DB.batch([env.DB.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(t0), env.DB.prepare('DELETE FROM tokens WHERE expires_at < ?').bind(t0 - 30 * DAY), env.DB.prepare('DELETE FROM attempts WHERE reset_at < ?').bind(t0)]);
    const { results } = await env.DB.prepare(`SELECT u.id, u.name, u.email, u.role, u.status, u.expires_at, u.created_at, u.last_seen,
      (SELECT COUNT(*) FROM sessions s WHERE s.user_id = u.id AND s.expires_at > ?1) AS sessions,
      (SELECT COUNT(*) FROM tokens t WHERE t.user_id = u.id AND t.kind = 'invite' AND t.used_at IS NULL AND t.expires_at > ?1) AS pending
      FROM users u ORDER BY u.role DESC, u.status, u.name`).bind(now()).all();
    return json({ users: results });
  }
  if (p === '/api/admin/users' && method === 'POST') {
    const name = String(body.name || '').trim().slice(0, 60), email = String(body.email || '').trim().slice(0, 120) || null, days = +body.days || 0;
    if (!name) return json({ error: 'Bitte eine Bezeichnung eingeben' }, 400);
    const id = randomToken(12), t = now();
    await env.DB.prepare("INSERT INTO users (id, name, email, role, status, expires_at, created_at) VALUES (?, ?, ?, 'user', 'active', ?, ?)").bind(id, name, email, days > 0 ? t + days * DAY : null, t).run();
    const inv = await issueToken(env, id, 'invite');
    return json({ id, name, link: `${url.origin}/i/${inv.value}`, expires: inv.expires });
  }
  const m = p.match(/^\/api\/admin\/users\/([A-Za-z0-9_-]{8,40})\/(invite|block|unblock|revoke|logout)$/);
  if (m && method === 'POST') {
    const [, id, action] = m;
    const u = await env.DB.prepare('SELECT id, name, role FROM users WHERE id = ?').bind(id).first();
    if (!u) return json({ error: 'Benutzer nicht gefunden' }, 404);
    if (u.role === 'admin') return json({ error: 'Der Administratorzugang kann hier nicht geändert werden' }, 400);
    const kill = env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(id), dropTok = env.DB.prepare('DELETE FROM tokens WHERE user_id = ? AND used_at IS NULL').bind(id);
    if (action === 'invite') { const inv = await issueToken(env, id, 'invite'); return json({ link: `${url.origin}/i/${inv.value}`, expires: inv.expires }); }
    if (action === 'block') await env.DB.batch([env.DB.prepare("UPDATE users SET status = 'blocked' WHERE id = ?").bind(id), kill, dropTok]);
    if (action === 'unblock') await env.DB.prepare("UPDATE users SET status = 'active' WHERE id = ?").bind(id).run();
    if (action === 'revoke') await env.DB.batch([env.DB.prepare("UPDATE users SET status = 'revoked' WHERE id = ?").bind(id), kill, dropTok]);
    if (action === 'logout') await kill.run();
    return json({ ok: true });
  }
  return json({ error: 'Unbekannt' }, 404);
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url), p = url.pathname;
    if (!env.TOKEN_PEPPER || env.TOKEN_PEPPER.length < 32) return new Response('Zugang noch nicht eingerichtet (TOKEN_PEPPER fehlt).', { status: 503, headers: SEC });
    try {
      if (p.startsWith('/api/')) return await api(req, env, url);
      if (p === '/login') { const n = url.searchParams.get('next') || '/'; return loginPage(/^\/(?![\/\\])[^\s]*$/.test(n) ? n : '/'); }
      if (p.startsWith('/i/')) { const t = p.slice(3); return /^[A-Za-z0-9_-]{20,64}$/.test(t) ? invitePage(t) : loginPage('/'); }
      if (p === '/admin/setup') return setupPage();
      // offene Ladedaten (Open Data) liegen öffentlich auf GitHub Pages – keine geschützte Ressource
      if (p.startsWith('/data/')) return Response.redirect(`${env.DATA_BASE.replace(/\/+$/, '')}${p}${url.search}`, 302);
      if (p === '/manifest.webmanifest' || /^\/icon-\d+\.png$/.test(p) || p === '/favicon.ico') return env.ASSETS.fetch(req); // für „Zum Home-Bildschirm“ vor der Anmeldung
      const sess = await sessionOf(env, req);
      if (!sess) {
        const nav = req.mode === 'navigate' || (req.headers.get('Accept') || '').includes('text/html');
        if (nav) return new Response(null, { status: 302, headers: { Location: `/login?next=${encodeURIComponent(p + url.search)}`, 'Set-Cookie': clearCookie(), 'Cache-Control': 'no-store' } });
        return new Response('Nicht angemeldet', { status: 401, headers: { 'Cache-Control': 'no-store', ...SEC } });
      }
      if (p === '/admin') return sess.user.role === 'admin' ? adminPage(sess.user) : new Response('Keine Berechtigung', { status: 403, headers: SEC });
      const res = await env.ASSETS.fetch(req);
      const ct = res.headers.get('Content-Type') || '';
      if (!ct.includes('text/html')) { const r = new Response(res.body, res); r.headers.set('Cache-Control', 'private, no-cache'); return r; }
      // App-Seite: Datenursprung und Benutzer-Speicherbereich einsetzen; nie zwischenspeichern (Proxies)
      const out = new HTMLRewriter().on('meta[name="cc-data"]', { element: e => e.setAttribute('content', env.DATA_BASE) })
        .on('head', { element: e => e.append(`<meta name="cc-user" content="${esc(sess.user.id)}"><meta name="cc-role" content="${esc(sess.user.role)}">`, { html: true }) }).transform(res);
      const r = new Response(out.body, out); r.headers.set('Cache-Control', 'no-store'); for (const [k, v] of Object.entries(SEC)) r.headers.set(k, v);
      return r;
    } catch (e) {
      return new Response('Vorübergehender Fehler – bitte später erneut versuchen.', { status: 503, headers: { 'Cache-Control': 'no-store', ...SEC } });
    }
  },
};
