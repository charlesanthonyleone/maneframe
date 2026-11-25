#!/usr/bin/env python3
"""Builds data/catalog.json + data/channels.json for ManeFrame from (a) XatCast's public catalogue (read-only copy) and
(b) new Internet Archive candidates (scripts/ia_ingest.py). Applies rights tiers, brand-safety quarantine, series/era fields."""
import json, re, hashlib, collections, sys, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
XAT = '/workspace/maneframe/xatcast-src/data/prod-catalog.json'
NEW = os.path.join(ROOT, 'data/new-candidates.json'); NEW2 = os.path.join(ROOT, 'data/new-candidates-2.json')
QUAR = re.compile(r"popeye|betty boop|felix the cat|daffy|looney|superman|spirit of '43|gateways to the mind|thread of life|social-sex|\bsex\b|disney|mickey|bugs bunny|porky|tom and jerry|woody woodpecker|\bcommando\b.*\[|warner", re.I)
# (id, name, group, color, adTier, tagline, host name, host style, kinds)
CH = [
 # core
 ('art','Art','core','#F9C931','A','Masterworks, art cinema and golden-age animation','Odile','curator'),
 ('music','Music','core','#3D8BFF','A','Public-domain recordings by the hour, plus soundies and screen musicals','Marlowe','dj'),
 ('comedy','Comedy','core','#FF8A00','A','Slapstick, screwball and silent clowns around the clock','Buster','showman'),
 ('scifi','Sci-Fi','core','#9B5CFF','A','Creature features, rocket serials and atomic-age marvels','Orrin','showman'),
 ('classics','Classics','core','#FF5FA2','A','Noir, westerns, melodrama and classic television','Vivian','curator'),
 ('nature','Nature','core','#2EE6C9','A','Science, wildlife and the natural world on film','Elias','historian'),
 ('space','Space','core','#4FC3F7','A','Spaceflight and the cosmos from NASA, in the public domain','Callisto','historian'),
 ('americana','Americana','core','#C8A26B','A','Mid-century America from the Prelinger Archives and the Library of Congress','Hal','historian'),
 ('atlas','Atlas','core','#C9A66B','A','Historic maps from the Library of Congress, 1500-1926','Cartier','curator'),
 ('flight','Flight','core','#90CAF9','A','Aircraft and aviators from the Smithsonian Air and Space Museum','Amelia','historian'),
 ('wild','Wild','core','#8BC34A','A','Wildlife photography from Wikimedia Commons','Fern','historian'),
 ('poster','Poster','core','#E57373','A','WPA posters, 1936-1943, from the Library of Congress','Gus','curator'),
 ('botanica','Botanica','core','#66BB6A','A','Botanical plates from Koehler\'s Medizinal-Pflanzen (1887)','Flora','curator'),
 ('farm','Farm','core','#9CCC65','A','Farms, crops, soil and rural life on film','Wendell','historian'),
 ('harbor','Harbor','core','#2F7FBF','A','Ships, sailors, harbors and lighthouses from the public record','Captain Reed','historian'),
 ('rails','Rails','core','#B5651D','A','Steam, diesel and the railroads that built a continent','Conductor Dell','historian'),
 # history-heavy
 ('war','War','history','#FF3636','B','Documentaries, newsreels and wartime cinema from the public record','Major Hale','historian'),
 ('news','News','history','#E8E8F0','B','Newsreels and documentaries from the public record','Lowell','historian'),
 ('health','Health','history','#6FCF97','B','Vintage health, hygiene and medicine films','Dr. Pell','historian'),
 ('firehouse','Firehouse','history','#FF4D2E','B','Firefighters, fire prevention and the fire service on film','Chief Marren','historian'),
 ('sports','Sports','history','#00B168','B','Sports movies, newsreels and photographs from the golden age','Rocco','showman'),
 # midnight
 ('archives','Public Domain Archives','midnight','#B0BEC5','A','National Archives and similar federal footage, straight from the record','The Archivist','historian'),
 ('nightmare','Nightmare','midnight','#D81B60','B','Atmosphere, dread and the uncanny. No gore, ever','The Night Porter','mystic'),
 ('cult','Cult','midnight','#E08A2E','B','Cult favourites and glorious oddities that pass the no-gore filter','Reel Reverend','showman'),
 ('spirituality','Spirituality','midnight','#F4C27A','B','Contemplative, devotional and world-tradition films','Sister Aurel','mystic'),
 ('theology','Theology','midnight','#E7D9A6','B','Scripture on screen, histories of doctrine and the world\'s sacred texts','Brother Ansel','historian'),
 ('forbidden','Forbidden Knowledge','midnight','#7E57C2','B','Animal magnetism, mesmerism, astral projection, spiritualism: presented as history','The Keeper','mystic'),
 ('conspiracy','Conspiracy','midnight','#A4B21B','B','Declassified fact, disputed record and folklore, each clearly labelled','Agent Vale','historian'),
 # seasonal
 ('yule','Yule','seasonal','#E53935','A','Holiday classics from the public domain, wrapped for the season','Old Nick','showman'),
]
NIGHTS = {
 'conspiracy': [dict(dow=3, name='Declassified Night', blurb='Primary-source federal records only: films and documents the government itself released.', filter=dict(fact='declassified'), from_h=20, to_h=24)],
 'classics': [dict(dow=5, name='Silent Era Night', blurb='Restored silents from the pioneering decades, before sound changed everything.', filter=dict(maxYear=1929), borrow=['comedy','art','nightmare'], from_h=20, to_h=24)],
 'nightmare': [dict(dow=6, name='Midnight Marathon', blurb='Back-to-back uncanny cinema from 10 PM until dawn. Atmosphere only; no gore.', filter={}, from_h=22, to_h=30)],
 'forbidden': [dict(dow=4, name='The Mesmerists', blurb='From animal magnetism to the stage hypnotist: a night inside the history of the hidden mind.', filter=dict(theme='Mesmerism & Animal Magnetism'), from_h=20, to_h=24)],
 'space': [dict(dow=2, name='Space Race Night', blurb='NASA and newsreel footage from the age of Sputnik, Mercury, Gemini and Apollo.', filter={}, from_h=20, to_h=24)],
}
OFFICIAL = [
 ('pathe','Pathé','#C9A46A','Official British Pathé newsreel archive, embedded from the rights-holder.'),
 ('nfb','NFB','#7FDBFF','Documentary and animation from the National Film Board of Canada\'s official channel.'),
 ('baseball','Baseball','#C6FF00','Full classic MLB games from MLB Vault; official MLB live when streaming.'),
 ('gridiron','Gridiron','#FF8A3D','Complete pro football games from the leagues\' own channels.'),
 ('raceday','Raceday','#FF2D55','Live official race streams when on air (INDYCAR, NASCAR, WEC, IMSA).'),
 ('pitch','Pitch','#2ECC71','Full soccer matches from MLS and Concacaf official channels.'),
 ('rink','Rink','#5AC8FA','Full NHL game replays from the NHL\'s own channel.'),
 ('esports','Esports','#FF3DF0','Official League of Legends Esports live matches and full VODs.'),
]
BORROW = {'spirituality': ['theology', 'nightmare'], 'theology': ['spirituality'], 'forbidden': ['nightmare'], 'archives': ['war', 'space', 'news'], 'cult': ['nightmare', 'scifi'], 'yule': ['classics', 'americana'], 'conspiracy': ['archives', 'war'], 'atlas': ['harbor', 'americana', 'rails'], 'flight': ['space', 'war', 'americana'], 'wild': ['nature', 'farm'], 'poster': ['war', 'americana', 'health'], 'botanica': ['nature', 'farm', 'health'], 'art': ['classics', 'comedy', 'music'], 'sports': ['americana', 'news']}
def yr(i):
    d = str(i.get('date') or ''); t = i.get('title') or ''
    m = re.search(r'\b(1[89]\d\d|20[0-2]\d)\b', d); y = int(m.group(1)) if m else None
    if y and y >= 2005:
        m2 = re.search(r'\b(1[89]\d\d)\b', t); return int(m2.group(1)) if m2 else None
    if y: return y
    m2 = re.search(r'\b(1[89]\d\d)\b', t); return int(m2.group(1)) if m2 else None
def slugify(t, id_):
    s = re.sub(r'[^a-z0-9]+', '-', t.lower()).strip('-')[:48]
    return f"{s}-{hashlib.md5(id_.encode()).hexdigest()[:5]}"
def tier(i, y, lic):
    l = (lic or '').lower()
    if 'federal' in l: return 'verified', 'US federal government work (17 U.S.C. §105)'
    if 'cc0' in l or 'zero' in l: return 'verified', 'CC0 / dedicated to the public domain'
    if 'public domain (us)' in l or 'nous' in (i.get('licenseUrl') or '').lower(): return 'verified', 'Library of Congress: no known US copyright'
    if y and y <= 1930: return 'verified', f'Published {y}: US public domain (published before 1931)'
    if 'cc by' in l: return 'attributed', lic + ' (attribution required)'
    return 'declared', 'Public domain per Internet Archive uploader declaration (copyright not renewed / no notice); verify at source'
def clean(s, n): return re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', str(s or ''))).strip()[:n]
cat = []; quarantine = []; seen = set()
xat = json.load(open(XAT))['items']
fed_re = re.compile(r'federal', re.I)
for i in xat:
    ch = i['station'].replace('xat', '', 1)
    if ch not in {c[0] for c in CH}: continue
    blob = i['title'] + ' ' + str(i.get('creator', ''))
    if QUAR.search(blob):
        quarantine.append(dict(id=i['id'], title=i['title'], reason='Brand/rights quarantine: active trademark or renewed-copyright risk, or not brand-safe')); continue
    y = yr(i); t, basis = tier(i, y, i.get('license'))
    k = i['kind']; dur = int(i.get('durationSec') or (30 if k == 'image' else 0))
    if k != 'image' and dur < 20: continue
    cat.append(dict(id=i['id'], slug=slugify(i['title'], i['id']), ch=ch, theme=i.get('theme') or '', kind=k, title=clean(i['title'], 140), creator=clean(i.get('creator'), 100), year=y,
                    dur=dur, series=i.get('series'), media=i['mediaUrl'], thumb=i.get('thumbUrl') or i['mediaUrl'], license=i.get('license'), licenseUrl=i.get('licenseUrl'),
                    tier=t, basis=basis, sourceName=i.get('sourceName'), sourceUrl=i.get('sourceUrl'), attribution=clean(i.get('attribution'), 160), party=True,
                    **({'orig': i['originalUrl']} if i.get('originalUrl') else {})))
# new IA candidates: hand-curated allowlists. Auto-ingest is noisy for the sensitive channels, so every title here was picked by a human
# (rights rule: pre-1931 anywhere, US federal, or US-made 1931+ with an uploader PD declaration; foreign post-1930 works are excluded: URAA restoration risk).
ALLOW = {
 'nightmare': r"phantom of the opera|cabinet|kabinett|nosferatu|jekyll|the golem|the lost world|cat and the canary|haunted castle|haunted house|haunted bedroom|legend of a ghost|slumber mountain|monster walks|house on haunted hill|carnival of souls|white zombie|king of the zombies|bluebeard|phantom ship|trip to the moon|voy.ge dans la lune",
 'cult': r"reefer madness|phantom from space|teenagers from outer space|the terror|little shop of horrors|manos|plan 9|killers from space|wasp woman|daughter of horror|transparent man|screaming skull|beast of yucca|cat women",
 'spirituality': r"light of faith|crab temple|joan of arc|saint joan",
 'theology': r"ten commandments|ben.hur|passion of joan|manger to the cross|samson and delilah|blood of jesus|door to heaven|go down, death|quo vadis|salom|judith of bethulia",
 'forbidden': r"trilby|the bells|conan doyle|grim game|spiritualist|white zombie|clutching hand|sinister hands|invisible ghost|mystic swing|magic roses|sculptors dream|truth about|mesmer",
 'archives': r".",
 'conspiracy': r".",
 'yule': r"santa claus|christmas carol|christmas angel|christmas pudding|burns and allen|scrooge|night before christmas",
}
EXCL = re.compile(r"spanish|widescreen|video quality|upgrade|720p|blu-ray|mission mind control|true glory|china: the roots|henry mckay|unidentified flying|invasion ufo|snowbeast|blood beast|giant of metropolis|warning from space|earth vs|brother from another|house-on-haunted-hill|bigfoot|santa fe|santa cruz|winter war|eskimos|santa claus \(1959\)|christmas comes|attack of the|night of the living|horror hotel|atom age|ghost train|lost world.*(acm)|haunted spooks|ghost of the canyon|witching hour|synced symphon|vose|unbridled|stepping stones|bible black|pray as|maulana|malcom|india's war|kosher|carnivorous|stop driving|doras|managed money|pardon my|red haired|bells-1926-a-crime|ptp_|\bvhs\b|st\. mary|a christmas carol 1935|\(cc\)", re.I)
NIGHT_THEME_FACT = {'Declassified': 'declassified'}
def normkey(t, y):
    k = re.sub(r"\(.*?\)|[^a-z0-9 ]", " ", t.lower()); k = re.sub(r"\b(the|a|an|aka|silent|film|movie|full|1[89]\d\d)\b", " ", k); return re.sub(r"\s+", " ", k).strip()[:70]
if os.path.exists(NEW):
    have = {c['id'] for c in cat}; seen_key = set()
    for i in json.load(open(NEW)) + (json.load(open(NEW2)) if os.path.exists(NEW2) else []):
        ch = i['channel']; title = i['title']
        if i['id'] in have: continue
        if QUAR.search(title) or EXCL.search(title + ' ' + i['id']): quarantine.append(dict(id=i['id'], title=title, reason='curation: duplicate/variant, foreign post-1930 (URAA), unclear provenance, or not brand-safe')); continue
        if not re.search(ALLOW.get(ch, '$^'), title, re.I): continue
        if ch == 'archives' and i['rightsMode'] != 'auto-federal': continue
        if ch == 'conspiracy' and i['theme'] != 'Declassified': continue
        key = (ch, normkey(title, i.get('year')))
        if key in seen_key: continue
        seen_key.add(key)
        y = i.get('year')
        if i['rightsMode'] == 'auto-pre1931' and y and y <= 1930: t, basis = 'verified', f'Published {y}: US public domain (published before 1931)'
        elif i['rightsMode'] == 'auto-federal' and ch in ('archives', 'conspiracy'): t, basis = 'verified', 'US federal government work (17 U.S.C. §105)'
        else: t, basis = 'declared', 'Public domain per Internet Archive uploader declaration (US-made; copyright not renewed / no notice); verify at source'
        it = dict(id=i['id'], slug=slugify(title, i['id']), ch=ch, theme=i['theme'], kind='video', title=title, creator=i['creator'], year=i.get('year'), dur=i['durationSec'], series=None,
                  media=i['mediaUrl'], thumb=i['thumbUrl'], license=i['license'], licenseUrl=i['licenseUrl'], tier=t, basis=basis, sourceName='Internet Archive', sourceUrl=i['sourceUrl'],
                  attribution=f"{i['creator']} / Internet Archive", party=True, desc=clean(i['description'], 260))
        if ch == 'conspiracy': it['fact'] = 'declassified' if t == 'verified' else 'disputed'
        if ch == 'cult' and re.search('plan 9', title, re.I): it['theme'] = 'Cult Oddities'
        if ch == 'forbidden':
            it['theme'] = 'Mesmerism & Animal Magnetism' if re.search('trilby|bells|spiritualist|mesmer|clutching|sinister', title, re.I) else 'Séance, Spirit & Astral Realms'
        ex = next((c for c in cat if c['media'] == it['media']), None)
        if ex: ex['also'] = sorted(set(ex.get('also', []) + [ex['ch']])); ex.update(ch=ch, theme=it['theme'], tier=it['tier'], basis=it['basis'], **({'fact': it['fact']} if 'fact' in it else {}))
        else: cat.append(it)
# carried holiday titles also air on Yule
XMAS = re.compile(r"christmas|santa's surprise|night before christmas", re.I)
for it in cat:
    if it['kind'] != 'image' and XMAS.search(it['title']) and it['ch'] != 'yule': it['also'] = ['yule']
# fill descriptions for carried items from theme
for it in cat:
    if not it.get('desc'): it['desc'] = ''
    it['era'] = (it['year'] // 10 * 10) if it.get('year') else None
# dedupe by media url
u = set(); out = []
for it in cat:
    if it['media'] in u: continue
    u.add(it['media']); out.append(it)
cat = out
chans = []
for n, (id_, name, grp, col, adt, tag, host, hs) in enumerate(CH):
    c = dict(id=id_, name=name, group=grp, color=col, adTier=adt, tagline=tag, host=dict(name=host, style=hs), order=n, nights=NIGHTS.get(id_, []))
    if id_ in BORROW: c['borrow'] = BORROW[id_]
    if grp == 'seasonal': c['seasonal'] = dict(theme='christmas', from_='12-01', until='01-06')
    if id_ in ('conspiracy',): c['labels'] = ['declassified', 'disputed', 'theory']
    chans.append(c)
json.dump(chans, open(os.path.join(ROOT, 'data/channels.json'), 'w'), indent=1)
_gen = __import__('datetime').datetime.now(__import__('datetime').timezone.utc).isoformat()
import re as _re
try:
    _en = json.load(open(os.path.join(ROOT, 'data/enrich.json')))
except Exception:
    _en = {}
for _i in cat:
    _e = _en.get(_i['id'])
    if _e:
        if not _i.get('desc') and _e.get('desc'):
            _d = _re.sub(r'<[^>]+>', ' ', _e['desc']); _d = _re.sub(r'\s+', ' ', _d).strip()
            _i['desc'] = _d[:420]
        if _e.get('subjects'): _i['subjects'] = [x[:40] for x in _e['subjects']][:5]
_META = re.compile(r'\s(?:ORIGINAL TITLE|YEAR\s+\d{4}|DIRECTOR\b|SCREENWRITER\b|CINEMATOGRAPHER\b|Country:|Language:|Release Date:|Production Co|Sound Mix|Runtime:|Color:)')
def tidy_desc(d):
    d = (d or '').strip(); m = _META.search(d)
    if m: d = d[:m.start()].strip()
    return d if len(d) >= 25 else ''
for _i in cat: _i['desc'] = tidy_desc(_i.get('desc'))
vids = [i for i in cat if i['kind'] != 'image']
GK = ('id', 'ch', 'theme', 'kind', 'title', 'creator', 'year', 'dur', 'media', 'thumb', 'license', 'licenseUrl', 'tier', 'basis', 'sourceName', 'sourceUrl', 'also')
imgs = [{k: i[k] for k in GK if k in i and i[k] is not None} for i in cat if i['kind'] == 'image']
json.dump(dict(generated=_gen, items=vids), open(os.path.join(ROOT, 'data/catalog.json'), 'w'), separators=(',', ':'))
json.dump(dict(generated=_gen, items=imgs), open(os.path.join(ROOT, 'data/gallery.json'), 'w'), separators=(',', ':'))
json.dump(quarantine, open(os.path.join(ROOT, 'data/quarantine.json'), 'w'), indent=1)
json.dump([dict(id=a, name=b, color=c, about=d) for a, b, c, d in OFFICIAL], open(os.path.join(ROOT, 'data/official.json'), 'w'), indent=1)
c = collections.Counter((i['ch'], i['kind']) for i in cat)
print(len(cat), 'items;', len(quarantine), 'quarantined')
for ch in CH:
    v = [i for i in cat if i['ch'] == ch[0]]
    print(f"{ch[0]:13s} total={len(v):4d} video={sum(1 for i in v if i['kind']=='video'):4d} audio={sum(1 for i in v if i['kind']=='audio'):3d} img={sum(1 for i in v if i['kind']=='image'):3d} hours={sum(i['dur'] for i in v if i['kind']!='image')/3600:6.1f}")
print(os.path.getsize(os.path.join(ROOT, 'data/catalog.json')) // 1024, 'KB catalog;', os.path.getsize(os.path.join(ROOT, 'data/gallery.json')) // 1024, 'KB gallery')
