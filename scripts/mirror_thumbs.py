"""Mirror catalogue thumbnails to data/thumbs/<id>.jpg so pages never depend on a live archive.org request. Polite: 3 workers, retries, resumable.
Run: python3 scripts/mirror_thumbs.py  (writes data/thumbs/index.json = ids that exist)"""
import json, os, sys, time, urllib.request, concurrent.futures as cf
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
cat = json.load(open(f'{R}/data/catalog.json'))['items']
out = f'{R}/data/thumbs'; os.makedirs(out, exist_ok=True)
def get(i):
    f = f"{out}/{i['id']}.jpg"
    if os.path.exists(f) and os.path.getsize(f) > 800: return i['id']
    for n in range(3):
        try:
            req = urllib.request.Request(i['thumb'], headers={'User-Agent': 'ManeFrameThumbMirror/1.0 (contact: hello@maneframe.tv)'})
            b = urllib.request.urlopen(req, timeout=20).read()
            if len(b) > 800: open(f, 'wb').write(b); return i['id']
        except Exception: time.sleep(2 + n * 3)
    return None
with cf.ThreadPoolExecutor(3) as ex: done = [x for x in ex.map(get, cat) if x]
json.dump(sorted(done), open(f'{out}/index.json', 'w'))
print('mirrored', len(done), 'of', len(cat))
