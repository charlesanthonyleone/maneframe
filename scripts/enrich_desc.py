#!/usr/bin/env python3
"""Fetches Internet Archive descriptions/subjects for catalogue video items (read-only), for title pages and 'Why this is on' cards."""
import json, re, sys, concurrent.futures as cf
sys.path.insert(0, 'scripts')
import ia_ingest as I
cat = json.load(open('data/catalog.json'))['items']
try: out = json.load(open('data/enrich.json'))
except Exception: out = {}
def ident(i):
    m = re.search(r'archive\.org/details/([^/?#]+)', i.get('sourceUrl') or ''); return m.group(1) if m else None
todo = [(i['id'], ident(i)) for i in cat if i['id'] not in out and ident(i)]
def one(t):
    id_, ident_ = t; md = I.jget('https://archive.org/metadata/' + ident_)
    if not md or 'metadata' not in md: return id_, None
    m = md['metadata']; subj = m.get('subject'); subj = subj if isinstance(subj, list) else ([subj] if subj else [])
    return id_, dict(desc=I.strip(m.get('description'))[:420], subjects=[I.strip(s) for s in subj][:8], director=I.strip(m.get('creator'))[:100])
n = 0
with cf.ThreadPoolExecutor(10) as ex:
    for id_, v in ex.map(one, todo):
        n += 1
        if v: out[id_] = v
        if n % 200 == 0: json.dump(out, open('data/enrich.json', 'w')); print(n, len(todo), flush=True)
json.dump(out, open('data/enrich.json', 'w')); print('done', len(out))
