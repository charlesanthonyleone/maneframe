import os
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
    if os.environ.get('MF_HOLD_DECLARED', '1') == '1' and i.get('tier') == 'declared': return 'Uploader-declared only: off air and out of playback until independently verified.'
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
JUNKS = re.compile(r'https?://|www\.|archive\.org|DV25|machines and players|compatibility before|file was made by|download\b|IMDb|imdb|click here|please (visit|see)|uploaded by|transferred from|dvd|vhs|torrent|subscribe|uncompressed|HD version|restored version|high-quality|laxatives|sleep meds|clean up the mess|complain|license for|licence for|attribution-noncommercial|creative commons|^stars?:|^director:|\\blol\\b|!!|love this|great movie|watch this|my favou?rite|\\bmy\\b|\\bwe\\b recommend', re.I)
FIRST = re.compile(r"(?<!Part )(?<!War )(?<!Phase )(?<!Volume )\bI\b(?![.)])|\bI'(m|ve|d|ll)\b")
def clean_desc(d):
    d = re.sub(r'\s+', ' ', d or '').strip()
    d = re.sub(r'^(Director|Directed by)\s*:?.*?(Stars?|Starring|Cast)\s*:?[^.]*?(?=[A-Z][a-z])', '', d)
    if re.search(r'(Directed|Produced|Written|Cinematography) by.{0,80}(Directed|Produced|Written|Music|Cinematography) by', d): return ''
    m = re.search(r'\b(plot|synopsis|summary)\s*:\s*', d, re.I)
    if m and m.end() < len(d) - 60: d = d[m.end():]
    out = [x for x in re.split(r'(?<=[.!?])\s+', d) if x and not JUNKS.search(x) and not FIRST.search(x)]
    d = ' '.join(out).strip()
    if len(d) > 380:
        cut = d[:380]; k = max(cut.rfind('. '), cut.rfind('! '), cut.rfind('? '))
        d = cut[:k + 1] if k > 120 else cut[:cut.rfind(' ')].rstrip(',;:') + '…'
    return d if len(d) >= 25 else ''
FIXCREATOR = {'Robert Weine': 'Robert Wiene'}
def polish(t, it):
    cr = it.get('creator') or ''
    if cr in FIXCREATOR: it['creator'] = FIXCREATOR[cr]
    t = re.sub(r'\.(wmv|mp4|avi|mov)$', '', t, flags=re.I)
    t = re.sub(r'^(HQ|JSC|CMP|NASA|LRC|GSFC)[- ]?\d+\s+', '', t).strip()
    t = re.sub(r'\s+:\s+', ': ', t)
    t = re.sub(r'^Bill Sprague Collection\s*:\s*', '', t)
    m = re.match(r'^Charlie Chaplins?\W*s?\s*"(.+?)"\s*(?:\((.*?)\))?\s*(?:aka\s+(.+))?$', t, re.I)
    if m:
        t = m.group(1).strip() + (f' (aka {m.group(3).strip()})' if m.group(3) else (f' ({m.group(2).strip()})' if m.group(2) else ''))
        if cr in ('', 'Unknown'): it['creator'] = 'Charlie Chaplin'
    m = re.match(r'^"(.+?)"\s*,?\s*by\s+(.+?)\s*(?:\((.*?)\))?\s*$', t)
    if m:
        t = m.group(1).strip()
        if cr in ('', 'Unknown'): it['creator'] = m.group(2).strip()
    t = re.sub(r'^"(.+?)"(\s*\(\d{4}\))?(.*)$', lambda m: m.group(1) + m.group(3), t) if t.startswith('"') else t
    t = re.sub(r'\s*\(\s*(1[89]\d\d|20\d\d)\s*\)', lambda m: '' if str(it.get('year')) == m.group(1) else m.group(0), t)
    t = re.sub(r'\s+(1[89]\d\d|20\d\d)\s+Restoration$', '', t, flags=re.I)
    t = re.sub(r'\s*[:\-]\s*(1[89]\d\d)?\s*-?\s*(Georges Méliès|Georges Melies)\s*$', '', t)
    t = re.sub(r'\.{3,}$', '', t).strip(' :-')
    t = re.sub(r'\s+AKA\s+', ' (aka ', t) + (')' if re.search(r'\s+AKA\s+', t) else '')
    t = re.sub(r"\bDans La\b", 'dans la', t) if re.search(r'Voyage', t) else t
    return t[:1].upper() + t[1:]

SIBKEY = [(r'caligari|kabinett', 'caligari'), (r'nosferatu', 'nosferatu'), (r'^the golem', 'golem'), (r'g[ée]n[ée]rale|^the general$', 'general'), (r'voyage dans la lune|trip to the moon', 'moon'), (r'jekyll', 'jekyll'), (r'phantom of the opera', 'phantom')]
def sibkey(t):
    for p, k in SIBKEY:
        if re.search(p, t, re.I): return k
    return None
keep, seen = [], {}
rank = {'verified': 3, 'attributed': 2, 'declared': 1}
for i in items: i['rawTitle'] = i.get('rawTitle') or i['title']; i['title'] = polish(disp(i['rawTitle'], i.get('year')), i)
for i in sorted(items, key=lambda x: (-rank.get(x['tier'], 0), -(len(x.get('desc') or '')))):
    if i['id'] in qids: continue
    r = hold(i)
    if r: Q.append(dict(id=i['id'], title=i['title'], reason=r)); qids.add(i['id']); continue
    k = (norm(i['title']), i.get('year'))
    if i.get('kind') == 'video' and i.get('dur', 0) >= 1200 and k in seen: Q.append(dict(id=i['id'], title=i['title'], reason=f"Duplicate of {seen[k]}")); qids.add(i['id']); continue
    i['desc'] = clean_desc(i.get('desc')); cr0 = (i.get('creator') or '').split(',')[0]
    if cr0 and len(cr0) > 5 and i['desc'].startswith(cr0): i['desc'] = i['desc'][len(cr0):].lstrip(' :.-')
    seen[k] = i['id']; i['subjects'] = subj(i.get('subjects'))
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
bykey = {}
for i in keep:
    k = sibkey(i['title'])
    if k and i.get('desc') and len(i['desc']) >= 80: bykey.setdefault(k, i['desc'])
for i in keep:
    k = sibkey(i['title'])
    if k and len(i.get('desc') or '') < 80 and k in bykey: i['desc'] = bykey[k]
C['items'] = keep; json.dump(C, open(cf, 'w'), separators=(',', ':')); json.dump(Q, open(f'{R}/data/quarantine.json', 'w'), indent=1)
print(len(items), '->', len(keep), 'quarantine', len(Q), collections.Counter(i['tier'] for i in keep))
