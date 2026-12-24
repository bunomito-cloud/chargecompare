#!/usr/bin/env python3
"""2.8: Vertragstarife automatisch gegen die offizielle Tarifseite des Anbieters prüfen (eine Seite je Tarif, etwa alle sechs Stunden).

Für jeden Tarif mit `verify` im Katalog wird die Seite einmal abgerufen und geprüft, ob alle erwarteten Preisangaben
(z. B. „0,52“) im Seitentext stehen. Ergebnis: app/data/contracts/status.json {plans: {"anbieter/tarif": {ok, at, missing}}}.
- ok=true  -> App zeigt den Tarif als BESTÄTIGT (amtliche Seite, ≤ 10 Tage)
- ok=false -> App nimmt den Tarif aus dem Vergleich (Preis vermutlich geändert)
- nicht abrufbar -> letzte Prüfung derselben Angaben bleibt mit ihrem damaligen Datum (--prev, höchstens 10 Tage), sonst kein Eintrag
  (App bleibt bei HINWEIS mit Prüfdatum des Katalogs)
Keine Massenabrufe, keine App-Schnittstellen, keine Anmeldung.
"""
import argparse, gzip, hashlib, html, json, re, shutil, subprocess, sys, urllib.request
from datetime import datetime, timezone

UA = 'ChargeCompare-Tarifpruefung (+https://github.com/bunomito-cloud/chargecompare)'


def page_text(url):
    req = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept-Language': 'de-DE,de'})
    with urllib.request.urlopen(req, timeout=30) as r:
        data = r.read(8_000_000)
    if data[:2] == b'\x1f\x8b':  # 2.12: Server liefert gzip ohne passende Content-Encoding (z. B. EnBW-PDF)
        data = gzip.decompress(data)
    if data[:5] == b'%PDF-':
        # 2.9.2: offizielle Preislisten als PDF (z. B. Enel) – Text mit pdftotext; ohne Werkzeug kein Urteil
        if not shutil.which('pdftotext'): raise RuntimeError('pdftotext fehlt')
        return subprocess.run(['pdftotext', '-layout', '-', '-'], input=data, capture_output=True, timeout=60, check=True).stdout.decode('utf-8', 'replace')
    if b';' in data[:400] and b'<' not in data[:200]:  # CSV (z. B. HEP ELEN, Windows-1250)
        try: return data.decode('utf-8')
        except UnicodeDecodeError: return data.decode('cp1250', 'replace')
    raw = data.decode('utf-8', 'replace')
    raw = re.sub(r'(?is)<(script|style)[^>]*>.*?</\1>', ' ', raw)
    return html.unescape(re.sub(r'<[^>]+>', ' ', raw))


def rendered_text(url):
    """2.18: Seiten, die Preise erst per JavaScript anzeigen (z. B. EZE-App-Seite): Text nach Rendern im Headless-Browser.
    Ohne Browser kein Urteil (Fehler -> Tarif gilt als nicht automatisch bestätigt)."""
    exe = next((x for x in ('google-chrome', 'chromium', 'chromium-browser') if shutil.which(x)), None)
    if not exe: raise RuntimeError('kein Headless-Browser für JavaScript-Seite')
    out = subprocess.run([exe, '--headless=new', '--no-sandbox', '--disable-gpu', f'--user-agent={UA}', '--virtual-time-budget=20000', '--dump-dom', url],
                         capture_output=True, timeout=120, check=True).stdout.decode('utf-8', 'replace')
    out = re.sub(r'(?is)<(script|style)[^>]*>.*?</\1>', ' ', out)
    return html.unescape(re.sub(r'<[^>]+>', ' ', out))


def check(text, expect):
    norm = re.sub(r'\s+', ' ', text)
    return [e for e in expect if not re.search(r'(?<![\d,.])' + re.escape(e) + r'(?!\d)', norm)]


def value_re(v):
    # "0,52 € / kWh" ~ "0,52 €/kWh" ~ "0,52 € pro kWh": Leerzeichen und Schreibweise der Einheit tolerant
    num = re.escape(re.match(r'[\d,.]+', v).group(0))
    rest = re.sub(r'^[\d,.]+\s*', '', v)
    unit = r'\s*' + r'\s*'.join(re.escape(x) for x in re.split(r'\s+', rest.replace('/', ' / ')) if x) if rest else ''
    return r'(?<![\d,.])' + num + r'(?!\d)' + unit


def check_pairs(text, checks, window=220):
    """Tarifbezeichnung und Preis müssen gemeinsam stehen: Preis höchstens `window` Zeichen nach der Bezeichnung."""
    norm = re.sub(r'\s+', ' ', text)
    miss = []
    for c in checks:
        ok = False
        for m in re.finditer(re.escape(c['label']), norm, re.I):
            if re.search(value_re(c['value']), norm[m.end():m.end() + window], re.I):
                ok = True; break
        if not ok: miss.append(f"{c['label']} → {c['value']}")
    return miss


# ---------- 2.10: strukturierte Prüfung (Zeile + Preisfolge, Spalte, CSV) ----------
# Eine Bestätigung verlangt die Zuordnung, nicht nur das Vorkommen einer Zahl: nach der Zeilenbezeichnung müssen die
# nächsten Preisangaben genau der erwarteten Folge entsprechen (z. B. AC/DC/HPC bzw. Tag/Nacht), innerhalb eines Fensters.
CUR = r'(?:€|EUR|CHF|DKK|GBP|£|Kč|CZK)'
TOK = re.compile(r'(?:' + CUR + r'\s?(\d+[.,]\d{1,3})(?!\d))|(?:(?<![\d.,])(\d+(?:[.,]\d{1,3})?)\s?(' + CUR + r'|ct\b|Cent\b))')


def norm_text(t):
    t = t.replace('\u2011', '-').replace('\u2010', '-').replace('\u00ad', '').replace('\u00a0', ' ')
    return re.sub(r'\s+', ' ', t)


def tokens(t):
    out = []
    for m in TOK.finditer(t):
        if m.group(1): v, unit = m.group(1), 'cur'
        else: v, unit = m.group(2), m.group(3)
        x = float(v.replace(',', '.'))
        if unit and unit.lower() in ('ct', 'cent'): x /= 100
        out.append((round(x, 4), m.start(), m.end()))
    return out


def exp_val(s):
    x = float(re.search(r'\d+(?:[.,]\d+)?', s).group(0).replace(',', '.'))
    return round(x / 100 if re.search(r'ct|cent', s, re.I) else x, 4)


def label_re(lbl):
    e = re.escape(norm_text(lbl))
    return re.compile((r'\b' if re.match(r'\w', lbl) else '') + e + (r'\b' if re.search(r'\w$', lbl) else ''), re.I)


def row_ok(t, toks, r, window=400):
    if 'label_after' in r:  # Preis steht direkt VOR der Bezeichnung („€ 0,77 in België“)
        for m in label_re(r['label_after']).finditer(t):
            prev = [x for x in toks if x[2] <= m.start() and m.start() - x[2] <= 40][-len(r['prev']):]
            if [x[0] for x in prev] == [exp_val(v) for v in r['prev']]: return True
        return False
    for m in label_re(r['row']).finditer(t):
        if 'seq' in r:
            nxt = [x[0] for x in toks if x[1] >= m.end() and x[1] - m.end() <= r.get('window', window)][:len(r['seq'])]
            if nxt == [exp_val(v) for v in r['seq']]: return True
        else:
            seg = t[m.end():m.end() + r.get('window', window) * 2]
            if all(norm_text(x).lower() in seg.lower() for x in r['text']): return True
    return False


def row_desc(r):
    return f"{r['prev']} vor „{r['label_after']}“" if 'label_after' in r else f"„{r['row']}“ → {' / '.join(r.get('seq') or r.get('text'))}"


def check_rows(text, rows, window=400):
    t = norm_text(text); toks = tokens(t)
    return [row_desc(r) for r in rows if not row_ok(t, toks, r, window)]


def check_csv(raw, specs):
    lines = [l.split(';') for l in raw.replace('\r', '').split('\n') if l.strip()]
    miss = []
    for sp in specs:
        rx = re.compile(sp['name'], re.I)
        hit = [l for l in lines if l and rx.search(l[0]) and (not sp.get('unit') or (len(l) > 1 and l[1].strip().lower() == sp['unit'].lower()))]
        if not (len(hit) == 1 and len(hit[0]) > sp['col'] and hit[0][sp['col']].strip() == sp['value']):
            miss.append(f"CSV „{sp['name']}“ = {sp['value']} ({'nicht eindeutig' if len(hit) != 1 else 'abweichend: ' + hit[0][sp['col']].strip()})")
    return miss


def verify_items(v, cache):
    """2.11: Ergebnis je Prüfangabe mit ihrer Regelzuordnung -> [(ok, beschreibung, regeln)], preis_gefunden.
    Eine Angabe bestätigt nur die Regeln, die ihr ausdrücklich zugeordnet sind (sachlicher Geltungsbereich)."""
    url = v['url']
    if url not in cache: cache[url] = rendered_text(url) if v.get('render') else page_text(url)
    text = cache[url]; t = norm_text(text); toks = tokens(t)
    out = []
    for sp in v.get('csv', []): out.append((not check_csv(text, [sp]), f"CSV „{sp['name']}“ = {sp['value']}", sp.get('rules', [])))
    for r in v.get('rows', []): out.append((row_ok(t, toks, r), row_desc(r), r.get('rules', [])))
    for c in v.get('checks', []): out.append((not check_pairs(text, [c]), f"{c['label']} → {c['value']}", c.get('rules', [])))
    if v.get('validity'):
        ok = norm_text(v['validity']).lower() in t.lower()
        allr = sorted({i for x in out for i in x[2]})
        out.append((ok, f"Gültigkeitshinweis „{v['validity']}“", allr))
    return out, bool(toks) or bool(v.get('csv'))


def spec_sig(vs):
    return hashlib.sha256(json.dumps(vs, sort_keys=True, ensure_ascii=False).encode()).hexdigest()[:12]


def carry(prev, vs, now):
    """Seite nicht abrufbar: frühere Prüfung unverändert (mit altem Datum) weiterführen, wenn sie dieselben Angaben betraf und höchstens 10 Tage alt ist."""
    if not prev or prev.get('sig') != spec_sig(vs): return None
    age = now - datetime.fromisoformat(prev['at'].replace('Z', '+00:00'))
    return {**prev, 'carried': True} if age.total_seconds() <= 10 * 86400 else None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--catalog', default='app/data/contracts/catalog.json')
    ap.add_argument('--out', default='app/data/contracts/status.json')
    ap.add_argument('--prev', help='bisheriger Stand (Datei oder https-Adresse)')
    a = ap.parse_args()
    before = {}
    if a.prev:
        try:
            before = (json.load(urllib.request.urlopen(a.prev, timeout=30)) if a.prev.startswith('https://') else json.load(open(a.prev, encoding='utf-8'))).get('plans', {})
        except Exception as ex:
            print(f'bisheriger Stand nicht lesbar ({type(ex).__name__})')
    cat = json.load(open(a.catalog, encoding='utf-8'))
    now = datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
    plans, cache = {}, {}
    for p in cat['providers']:
        for pl in p['plans']:
            vs = pl.get('verify')
            if not vs: continue
            vs = vs if isinstance(vs, list) else [vs]
            key = f"{p['id']}/{pl['id']}"
            try:
                items, anyprice = [], False
                for v in vs:
                    it, f = verify_items(v, cache); items += [(ok, f"{d} ({v['url'].split('/')[2]})", r) for ok, d, r in it]; anyprice |= f
                miss = [d for ok, d, _ in items if not ok]
                if miss and not anyprice:
                    print(f'{key}: keine Preise im Seiten-HTML (vermutlich nachgeladen) – nicht prüfbar'); continue
                failed = sorted({i for ok, _, r in items if not ok for i in r})
                confirmed = sorted({i for ok, _, r in items if ok for i in r} - set(failed))
                plans[key] = {'ok': not miss, 'at': now, 'missing': miss, 'url': vs[0]['url'], 'rules': confirmed, 'failedRules': failed, 'sig': spec_sig(vs)}
                print(f"{key}: {'alle Prüfangaben bestätigt' if not miss else 'ABWEICHUNG: ' + '; '.join(miss)} · bestätigte Regeln {confirmed} · abweichende Regeln {failed}")
            except Exception as ex:  # nicht abrufbar -> kein Urteil
                old = carry(before.get(key), vs, datetime.now(timezone.utc))
                if old: plans[key] = old
                print(f"{key}: nicht abrufbar ({type(ex).__name__}){' – Prüfung vom ' + old['at'] + ' bleibt' if old else ''}")
    json.dump({'checked': now, 'plans': plans}, open(a.out, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    return 0


if __name__ == '__main__':
    sys.exit(main())
