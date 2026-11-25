#!/usr/bin/env python3
"""ManeFrame IA ingest. Searches Internet Archive per channel query, reads item metadata, applies rights + brand-safety triage,
verifies the media URL answers (HTTP range request), and writes data/new-candidates.json. Nothing here is trusted blindly:
rights basis is recorded per item and anything unclear is flagged review=true (kept off air by default)."""
import json, re, sys, time, urllib.parse, urllib.request, concurrent.futures as cf, html
UA = {'User-Agent': 'ManeFrame/0.1 (public-domain catalog ingest; contact charles@leone)'}
def get(url, t=25):
    for i in range(3):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=t).read()
        except Exception as e:
            time.sleep(1.2*(i+1))
    return None
def jget(url):
    b = get(url)
    try: return json.loads(b) if b else None
    except Exception: return None
def strip(s):
    if isinstance(s, list): s = '; '.join(map(str, s))
    return re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', html.unescape(str(s or '')))).strip()
def secs(v):
    s = str(v or '')
    if ':' in s:
        t = 0
        for p in s.split(':'): t = t*60 + float(p)
        return t
    try: return float(s)
    except: return 0
FED = re.compile(r"national archives|\bNARA\b|\bNASA\b|national aeronautics|u\.?\s?s\.? (army|navy|air force|marine|coast guard|department|government|information agency|office of)|united states (army|navy|air force|department|government|information agency|atomic|senate|congress)|department of (defense|energy|agriculture|commerce|justice|state|the)|atomic energy commission|federal civil defense|library of congress|fbi|central intelligence", re.I)
FOREIGN = re.compile(r"british|crown copyright|\buk\b|united kingdom|australia|imperial war museum|\bBBC\b|pathe|national film board|movietone|gaumont|rank organi", re.I)
# brand-safety / rights hard denies (title+description)
DENY = re.compile(r"\b(trailer|compilation|tribute|reaction|vlog|unboxing|nude|nudist|naturist|stag|strip(per|tease)|orgy|erotic|sex|gore|torture|snuff|decapitat|mutilat|massacre|slasher|cannibal|\bdisney\b|mickey mouse|looney tunes|warner bros|bugs bunny|daffy|porky pig|popeye|betty boop|tom and jerry|woody woodpecker|pornograph|xxx|18\+|adults only|hate|nazi propaganda|kkk|holocaust denial|flat earth)\b", re.I)
HATE = re.compile(r"reptilian|illuminati world|protocols of|new world order|jewish conspiracy|chemtrail|plandemic|vaccine|covid|election fraud|stolen election|qanon|sandy hook|9/?11 inside", re.I)
def rights_basis(m, year):
    lic = strip(m.get('licenseurl')).lower()
    prov = ' | '.join(strip(m.get(k)) for k in ['creator','publisher','contributor','sponsor','source','description','subject','collection'])
    if FED.search(prov) and not FOREIGN.search(prov):
        return 'US federal government work (17 U.S.C. §105)', 'https://www.law.cornell.edu/uscode/text/17/105', 'auto-federal'
    if year and year <= 1930 and ('publicdomain' in lic or 'zero' in lic or 'pd' in lic or True):
        return f'Published {year}: US public domain (published before 1931)', 'https://en.wikipedia.org/wiki/Public_domain_in_the_United_States', 'auto-pre1931'
    if 'publicdomain' in lic or '/zero/' in lic:
        return 'Uploader-declared public domain / CC0 (IA licenseurl); see source', strip(m.get('licenseurl')), 'declared'
    return None, None, None
def year_of(m):
    for k in ('date','year'):
        mm = re.search(r'\b(1[89]\d\d|20[0-2]\d)\b', strip(m.get(k)))
        if mm:
            y = int(mm.group(1))
            if y < 2005: return y
    mm = re.search(r'\b\(?(1[89]\d\d)\)?\b', strip(m.get('title')))
    return int(mm.group(1)) if mm else None
def build(ident, chan, theme, extra=None, min_s=240, max_s=9000, hard=None):
    md = jget(f'https://archive.org/metadata/{urllib.parse.quote(ident)}')
    if not md or 'metadata' not in md: return None, 'nometa'
    m = md['metadata']; title = strip(m.get('title'))
    if not title: return None, 'notitle'
    blob = title + ' ' + strip(m.get('description'))[:1500] + ' ' + strip(m.get('subject'))
    if DENY.search(title) or DENY.search(strip(m.get('description'))[:800]): return None, 'deny'
    if HATE.search(blob): return None, 'hate'
    if m.get('access-restricted-item') in ('true', True): return None, 'restricted'
    y = year_of(m)
    basis, burl, mode = rights_basis(m, y)
    if hard and 'ok' in hard and hard['ok'].get(ident):  # curator-confirmed PD override (title-level knowledge), recorded as such
        basis, burl, mode = hard['ok'][ident]
    if not basis: return None, 'norights'
    if FOREIGN.search(strip(m.get('creator'))+' '+strip(m.get('publisher'))): return None, 'foreign'
    rights = strip(m.get('rights'))
    if re.search(r'copyright|©|all rights reserved', rights, re.I) and not re.search(r'public domain', rights, re.I): return None, 'rightsfield'
    files = [f for f in md.get('files', []) if re.search(r'\.mp4$', f.get('name',''), re.I) and secs(f.get('length')) > 0 and f.get('source') in ('derivative','original')]
    if not files: return None, 'nomp4'
    files.sort(key=lambda f: (0 if re.search(r'512kb|\.ia\.', f['name']) else 1, int(f.get('size') or 1e12)))
    f = files[0]; d = round(secs(f.get('length')))
    if d < min_s or d > max_s: return None, 'dur'
    url = f"https://archive.org/download/{ident}/{urllib.parse.quote(f['name'])}"
    cr = strip(m.get('creator')) or 'Unknown'
    it = dict(id=f'ia-{ident}', channel=chan, theme=theme, kind='video', title=title[:140], creator=cr[:120], date=str(y or strip(m.get('date'))[:4] or ''), year=y,
              mediaUrl=url, thumbUrl=f'https://archive.org/services/img/{ident}', durationSec=d,
              license=basis, licenseUrl=burl, rightsMode=mode, sourceName='Internet Archive', sourceUrl=f'https://archive.org/details/{ident}',
              description=strip(m.get('description'))[:420], subjects=[s for s in (m.get('subject') if isinstance(m.get('subject'), list) else [m.get('subject')] if m.get('subject') else [])][:8],
              review=(mode == 'declared'))
    if extra: it.update(extra)
    return it, 'ok'
def verify(it):
    try:
        r = urllib.request.Request(it['mediaUrl'], headers={**UA, 'Range': 'bytes=0-1023'})
        with urllib.request.urlopen(r, timeout=25) as resp:
            ct = resp.headers.get('Content-Type',''); ok = resp.status in (200,206) and ('video' in ct or 'octet' in ct)
            return ok
    except Exception as e:
        return False
def search(q, rows=40):
    d = jget('https://archive.org/advancedsearch.php?' + urllib.parse.urlencode({'q': f'({q}) AND mediatype:movies', 'fl[]': 'identifier', 'sort[]': 'downloads desc', 'rows': rows, 'output': 'json'}))
    return [x['identifier'] for x in (d or {}).get('response', {}).get('docs', [])]
if __name__ == '__main__':
    spec = json.load(open(sys.argv[1])); out = []; log = []
    seen = set()
    for job in spec['jobs']:
        ids = job.get('ids') or search(job['q'], job.get('rows', 40))
        got = 0
        def one(i):
            return i, build(i, job['channel'], job['theme'], job.get('extra'), job.get('min', 240), job.get('max', 9000), spec.get('hard'))
        with cf.ThreadPoolExecutor(6) as ex:
            for i, (it, why) in ex.map(one, [i for i in ids if i not in seen]):
                seen.add(i)
                if not it: log.append(f"{job['channel']} skip {why} {i}"); continue
                if got >= job.get('n', 12): break
                if 'rx' in job and not re.search(job['rx'], it['title'] + ' ' + it['description'], re.I): log.append(f"{job['channel']} skip rx {i} {it['title']}"); continue
                if 'nrx' in job and re.search(job['nrx'], it['title'] + ' ' + it['description'], re.I): log.append(f"{job['channel']} skip nrx {i} {it['title']}"); continue
                if not verify(it): log.append(f"{job['channel']} skip unreachable {i}"); continue
                out.append(it); got += 1; log.append(f"{job['channel']} OK {i} | {it['title']} | {it['year']} | {it['durationSec']}s | {it['rightsMode']}")
        print(job['channel'], job['theme'], got, flush=True)
    json.dump(out, open(sys.argv[2], 'w'), indent=1); open(sys.argv[2] + '.log', 'w').write('\n'.join(log))
