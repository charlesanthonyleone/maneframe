"""Post-build catalogue hygiene (idempotent): display titles, subjects, duplicates, rights holds, 'added' dates.
Run after scripts/build_catalog.py:  python3 scripts/tidy_catalog.py"""
import json, re, os, collections
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
cf = f'{R}/data/catalog.json'; C = json.load(open(cf)); items = C['items']
Q = json.load(open(f'{R}/data/quarantine.json'))
qids = {q['id'] for q in Q}
SMALL = {'a','an','the','of','and','or','in','on','at','to','for','from','by','with','vs','de','la','le','el','du','des','der','die','das','und','von','y','et'}
SUFFIX = re.compile(r'\s*[\(\[]\s*(?:uncompressed[^)\]]*|complete\s*&\s*clearer|complete|restored[^)\]]*|hd[^)\]]*|\d{3,4}p[^)\]]*|full\s+(?:movie|film)[^)\]]*|imdb[^)\]]*|public domain[^)\]]*|silent[^)\]]*|version[^)\]]*|remastered[^)\]]*|\d+\s*min[^)\]]*)[\)\]]\s*$', re.I)
def disp(t, year=None):
    t = re.sub(r'\s+', ' ', (t or '').replace('_', ' ')).strip()
    if year: t = re.sub(r'\s*\(%s\)\s*$' % year, '', t)
    for _ in range(2): t = SUFFIX.sub('', t).strip()
    t = re.sub(r'-{2,}.*$', '', t); t = re.sub(r'\s+(full (movie|film)|in 4k|4k|1080p|720p)\b.*$', '', t, flags=re.I).strip()
    m = re.match(r'^(.*?),\s*(The|A|An|Les|La|Le|Das|Der|Die|El)$', t, re.I)
    if m: t = f'{m.group(2)} {m.group(1)}'
    letters = [c for c in t if c.isalpha()]
    if letters and sum(c.isupper() for c in letters) / len(letters) > .7 and len(letters) > 4:
        w = t.lower().split(' '); t = ' '.join(x if (i and x in SMALL) else (x[:1].upper() + x[1:]) for i, x in enumerate(w))
        t = re.sub(r"\b(Ii|Iii|Iv|Vi|Vii|Viii|Ix|Xi|Xii)\b", lambda m: m.group(1).upper(), t)
    t = t.replace(' - ', ': ', 1) if re.match(r'^[^:]+ - [^:]+$', t) and len(t) > 30 else t
    return t[:1].upper() + t[1:]
def norm(t): return re.sub(r'[^a-z0-9]', '', re.sub(r'^(the|a|an)\s', '', disp(t).lower()))
STUDIO = re.compile(r'metro|mgm|goldwyn|warner|paramount|universal|columbia|rko\b|20th century|twentieth|fox\b|disney|united artists|republic pictures|monogram|selznick|arthur freed|lippert|allied artists|hal roach|rank organi|famous studios|kneitel|sparber|fleischer|terrytoons|lantz|screen gems|tom and jerry|looney tunes|merrie melodies', re.I)
JUNK = re.compile(r'^(gen x|baby boomer|millennial|boomer|silent film|public domain|pdmovies|movies?|film|video|archive|misc.*)$|^.{0,2}$', re.I)
def subj(lst):
    out = []
    for s in lst or []:
        for p in re.split(r'[;,]', s):
            p = p.strip()
            if JUNK.match(p) or len(p) > 28 or p.lower() in map(str.lower, out): continue
            out.append(p)
    return out[:5]
def hold(i):
    y = i.get('year') or 0
    if i['tier'] != 'declared':
        return 'Published in 1931: enters the US public domain on Jan 1, 2027. Held until then.' if y == 1931 else None
    feat = i.get('dur', 0) >= 2400
    blob = ' '.join([i.get('creator') or '', i.get('title') or '', i.get('desc') or ''])
    if y >= 1964: return 'Declared public domain but published 1964 or later: held until a rights review.'
    if y == 1931: return 'Published in 1931: enters the US public domain on Jan 1, 2027. Held until then.'
    if y >= 1931 and feat: return 'Feature on an uploader declaration only (1931 or later): held until a rights review.'
    if y >= 1931 and STUDIO.search(blob): return 'Studio-era title on an uploader declaration only: held until a rights review.'
    if y >= 1946 and feat: return 'Post-war feature on an uploader declaration only: held until a rights review.'
    return None
JUNKS = re.compile(r'https?://|www\.|archive\.org|DV25|machines and players|compatibility before|file was made by|download\b|IMDb|imdb|click here|please (visit|see)|uploaded by|transferred from|dvd|vhs|torrent|subscribe|uncompressed|HD version|restored version|high-quality|laxatives|sleep meds|clean up the mess', re.I)
def clean_desc(d):
    d = re.sub(r'\s+', ' ', d or '').strip()
    out = [x for x in re.split(r'(?<=[.!?])\s+', d) if x and not JUNKS.search(x)]
    d = ' '.join(out).strip()
    if len(d) > 380:
        cut = d[:380]; k = max(cut.rfind('. '), cut.rfind('! '), cut.rfind('? '))
        d = cut[:k + 1] if k > 120 else cut[:cut.rfind(' ')].rstrip(',;:') + '…'
    return d if len(d) >= 25 else ''
keep, seen = [], {}
rank = {'verified': 3, 'attributed': 2, 'declared': 1}
for i in items: i['rawTitle'] = i.get('rawTitle') or i['title']; i['title'] = disp(i['rawTitle'], i.get('year'))
for i in sorted(items, key=lambda x: (-rank.get(x['tier'], 0), -(len(x.get('desc') or '')))):
    if i['id'] in qids: continue
    r = hold(i)
    if r: Q.append(dict(id=i['id'], title=i['title'], reason=r)); qids.add(i['id']); continue
    k = (norm(i['title']), i.get('year'))
    if i.get('kind') == 'video' and i.get('dur', 0) >= 1200 and k in seen: Q.append(dict(id=i['id'], title=i['title'], reason=f"Duplicate of {seen[k]}")); qids.add(i['id']); continue
    i['desc'] = clean_desc(i.get('desc')); seen[k] = i['id']; i['subjects'] = subj(i.get('subjects'))
    if i.get('series'): i['series'] = re.sub(r"\s+", ' ', i['series'].replace("''", '"').replace('""', '"')).strip(' "')
    keep.append(i)
order = {i['id']: n for n, i in enumerate(items)}; keep.sort(key=lambda x: order[x['id']])
# added dates: items from the newest ingest batches = recently streamable
batch = set()
for f in ('new-candidates.json', 'new-candidates-2.json'):
    p = f'{R}/data/{f}'
    if os.path.exists(p): batch |= {x['id'] for x in json.load(open(p))}
for i in keep: i['added'] = '2026-11-24' if i['id'] in batch else i.get('added', '2026-10-01')
YULE_ALSO = {'iav-AChristmasCarol1910', 'iav-TheNightBeforeChristmas_235'}
for i in keep:
    if i['id'] in YULE_ALSO and 'yule' not in (i.get('also') or []): i['also'] = (i.get('also') or []) + ['yule']
C['items'] = keep; json.dump(C, open(cf, 'w'), separators=(',', ':')); json.dump(Q, open(f'{R}/data/quarantine.json', 'w'), indent=1)
print(len(items), '->', len(keep), 'quarantine', len(Q), collections.Counter(i['tier'] for i in keep))
