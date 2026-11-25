#!/usr/bin/env python3
"""Build data/worlds.json: the collections behind ManeFrame's achievements (worlds > franchises/series > titles; people; canon).
Everything is derived from data/catalog.json with explicit matchers, so every title in a collection is a real, playable catalogue item.
A 'slot' is a list of equivalent ids (e.g. two uploads of the same film): a slot counts as done when any of its ids is finished.
Licensed worlds are written as LOCKED stubs with no titles and no media."""
import json, re, collections
cat = json.load(open('data/catalog.json'))['items']
V = [i for i in cat if i.get('kind') == 'video' or i.get('kind') == 'audio']
byid = {i['id']: i for i in cat}
def m(pat, flds=('title',), items=V):
    r = re.compile(pat, re.I); return [i for i in items if any(r.search(i.get(f) or '') for f in flds)]
WK = [(r'g[ée]n[ée]rale|^the general$', 'general'), (r'caligari|kabinett', 'caligari'), (r'nosferatu', 'nosferatu'), (r'^the golem', 'golem'), (r'life of an american fireman', 'fireman'), (r'great train robbery', 'gtr'), (r'christmas carol.*(1910|edison|sprague)|^a christmas carol$|bill sprague', 'carol1910'), (r'prelude to war', 'prelude'), (r'battle of britain', 'britain'), (r'battle of china', 'china'), (r'battle of russia', 'russia'), (r'phantom of the opera', 'phantom'), (r'race against time', 'racetime'), (r'^(dr\.? )?jekyll|dr\.? jekyll and mr', 'jekyll'), (r'mystic swing', 'mystic'), (r'chelovek|man with a movie', 'vertov'), (r'voyage dans la lune|trip to the moon', 'moon')]
def norm(t):
    for p, k in WK:
        if re.search(p, t, re.I): return k
    return norm0(t)
def norm0(t): return re.sub(r'[^a-z0-9]+', '', re.sub(r'\(.*?\)|\b(19|18)\d\d\b|full movie|restored|hd|remastered|version', '', t.lower()))
def slots_of(items, same=None):
    """group near-duplicate uploads of one work into one slot"""
    g = collections.OrderedDict()
    for i in sorted(items, key=lambda x: (x.get('year') or 9999, x['title'])):
        k = (same or norm)(i['title']); g.setdefault(k, []).append(i['id'])
    return list(g.values())
def ep_key(t):
    t = re.sub(r'-?\s*(19|20)\d\d\b|\bep\.?\s*\d+x?\d*|\bs\s?0?\d+\s?e\s?0?\d+|\bepisode \d+|\bmisc episode.*', '', t, flags=re.I)
    return norm(t)

F = []   # franchises
def fr(id, name, blurb, world, items, kind='franchise', parts=None, slots=None, partLabel='Year', canonical=False):
    if not items and not slots: return
    s = slots or slots_of(items)
    if len(s) < 3: return
    f = dict(id=id, name=name, blurb=blurb, world=world, kind=kind, slots=s)
    if parts:
        pp = collections.OrderedDict()
        for sl in s:
            it = byid[sl[0]]; k = parts(it)
            if k: pp.setdefault(k, []).append(sl)
        f['partLabel'] = partLabel
        f['parts'] = [dict(id=re.sub(r'\W+', '-', str(k).lower()), name=(f'{partLabel} {k}' if partLabel in ('Season',) else str(k)), slots=v) for k, v in pp.items() if len(v) >= 3]
    F.append(f)
byyear = lambda it: it.get('year')

# ---- The Silent Screen
chap = [i for i in m(r"chaplin") if (i.get('year') or 0) and i['year'] < 1930 and re.search(r"charlie chaplin", i['title'], re.I)]
fr('chaplin-shorts', "Charlie Chaplin: The Early Shorts", "Every Chaplin short on ManeFrame, from the 1914 Keystones onward.", 'silent', chap, parts=byyear)
fr('melies', "Georges Méliès", "The magician who invented the special effect: every Méliès film in the catalogue.", 'silent', m(r"Méliès|Meliès|Melies", ('creator',)))
fr('chomon', "Segundo de Chomón", "Trick films and hand-coloured fantasies from Méliès's great Spanish rival.", 'silent', m(r"Chom[óo]n", ('creator',)))
fr('early-american', "Dawn of American Cinema", "Edison, Porter and the first narrative films made in America.", 'silent', m(r"Porter|Edison", ('creator',)) + m(r"great train robbery|life of an american fireman|haunted bedroom|mystic swing|lighthouse by the sea"))
exp = m(r"caligari|nosferatu(?!: the vampire)|golem|metropolis|waxworks|student of prague|dr\.? jekyll|phantom of the opera")
fr('expressionism', "Silent Fear and Fantasy", "The great silent horror and fantasy features: Caligari, Nosferatu, the Golem and their heirs.", 'silent', [i for i in exp if (i.get('dur') or 0) >= 1800 and (i.get('year') or 1920) < 1931])
# ---- Golden Age TV
def tvs(id, name, blurb, pat, world='tv', flds=('title',), parts=None, partLabel='Year', exclude=None, kind='series'):
    it = [i for i in m(pat, flds) if (i.get('dur') or 0) >= 600 and (not exclude or not re.search(exclude, i['title'], re.I))]
    fr(id, name, blurb, world, it, kind=kind, parts=parts, partLabel=partLabel, slots=slots_of(it, ep_key))
tvs('sherlock-1954', "Sherlock Holmes (1954)", "Ronald Howard as Holmes in the Sheldon Reynolds series: every episode on ManeFrame.", r"^Sherlock Holmes[: ]")
tvs('flash-gordon-tv', "Flash Gordon (1954 series)", "The space adventurer's TV run: every episode in the catalogue.", r"flash gordon", exclude=r"serial", parts=lambda it: 1, partLabel='Season')
tvs('lights-out', "Lights Out", "Early-TV horror anthology: every episode we hold.", r"lights out", parts=byyear)
tvs('tales-of-tomorrow', "Tales of Tomorrow", "Live 1950s science-fiction anthology.", r"tales of tomorrow")
tvs('one-step-beyond', "One Step Beyond", "The supernatural anthology of the late 1950s.", r"one step beyond")
tvs('captain-video', "Captain Video and His Video Rangers", "The first space-opera TV hero.", r"captain video")
tvs('sir-lancelot', "The Adventures of Sir Lancelot", "Knights of the Round Table on 1950s television.", r"adventures of sir lancelot")
# ---- War & Record
fr('why-we-fight', "Why We Fight", "Frank Capra's wartime film series, in order.", 'record', [i for i in m(r"^Why We Fight|Attack in the Pacific|Battle Of (Britain|China|Russia)|Divide And Conquer|Prelude To War|Nazis? Strike") if (i.get('dur') or 0) > 1800])
tvs('big-picture', "The Big Picture", "The US Army's TV series: every episode on ManeFrame.", r"^(The )?Big Picture", world='record')
# ---- The Space Age
def sp(id, name, blurb, pat, flds=('title',)):
    fr(id, name, blurb, 'space', [i for i in m(pat, flds) if (i.get('dur') or 0) >= 300 and not re.search(r'hurricane|florence|olympics|remembering', i['title'], re.I)])
sp('apollo', "Apollo", "The missions to the Moon, from NASA's own film archive.", r"apollo")
sp('mercury-gemini', "Mercury and Gemini", "The first American crewed spaceflights.", r"mercury|gemini")
sp('shuttle', "The Space Shuttle", "Thirty years of orbiters: launches, landings and the last flight.", r"shuttle|\bSTS-?\d|challenger|columbia accident")
sp('iss', "The International Space Station", "Life and science aboard the orbiting lab.", r"space station|\bISS\b")
sp('earth-from-space', "Earth From Space", "NASA's views of our own planet.", r"earth from space|earth views|earth observ|landsat")
# ---- Yule
fr('christmas-carols', "Yule Classics", "Dickens and the oldest Christmas films on screen.", 'yule', [i for i in m(r"christmas carol|santa claus|night before christmas|christmas pudding|christmas tree|jack frost|rudolph|believe in santa")])

# worlds
W = [
 dict(id='silent', name="The Silent Screen", blurb="From Méliès's moon to Chaplin's tramp: cinema before sound.", color='#e9c46a', icon='🎞'),
 dict(id='tv', name="Golden Age Television", blurb="Live anthologies, space heroes and detectives from television's first decade.", color='#6ea8ff', icon='📺'),
 dict(id='record', name="War and Record", blurb="The wars and the newsreels that recorded them.", color='#e76f51', icon='🎖'),
 dict(id='space', name="The Space Age", blurb="NASA's own films: Mercury to the Moon and back to Earth.", color='#9d7bff', icon='🚀'),
 dict(id='yule', name="Yule", blurb="The oldest Christmas films, kept every winter.", color='#2fae66', icon='🎄'),
]
for w in W: w['franchises'] = [f['id'] for f in F if f['world'] == w['id']]
W = [w for w in W if len(w['franchises']) >= 1]
# people (everything of theirs on ManeFrame)
INST = re.compile(r"NASA|Navy|Army|Air Force|Department|Dept|Organization|Administration|University|Films?\b|Productions?|Company|Network|Archives|Corporation|Studios?|Foundation|Service|JSC|Inc\b|Bureau|Library|Agency|Council|Committee|Marine|Fleet|Command|Command|Unknown|Handy|Productions|Laboratory|Center|Centre|Extension|College|Institute|Press|Television|Radio", re.I)
people = {}
def person(id, name, role, items, note=''):
    s = slots_of(items)
    if len(s) >= 3: people[id] = dict(id=id, name=name, role=role, slots=s, note=note)
person('chaplin', "Charlie Chaplin", "Actor · Director", chap)
person('melies', "Georges Méliès", "Director", m(r"Méliès|Meliès|Melies", ('creator',)))
person('chomon', "Segundo de Chomón", "Director", m(r"Chom[óo]n", ('creator',)))
person('porter', "Edwin S. Porter", "Director", m(r"Porter", ('creator',)))
person('capra', "Frank Capra", "Director", m(r"Capra", ('creator',)))
person('reynolds', "Sheldon Reynolds", "Producer · Director", m(r"Sheldon Reynolds", ('creator',)))
person('debussy', "Claude Debussy", "Composer", m(r"Claude Debussy", ('creator',)))
person('griffith', "D. W. Griffith", "Director", m(r"Griffith", ('creator', 'title', 'desc')))
for nm, pat, role in [("Boris Karloff", r"karloff", "Actor"), ("Bela Lugosi", r"lugosi", "Actor"), ("Buster Keaton", r"buster keaton|keaton", "Actor · Director"), ("Harold Lloyd", r"harold lloyd", "Actor"), ("Douglas Fairbanks", r"douglas fairbanks", "Actor"), ("Mary Pickford", r"mary pickford", "Actress"), ("Lon Chaney", r"lon chaney", "Actor"), ("Lillian Gish", r"lillian gish|\bgish\b", "Actress"), ("Lionel Barrymore", r"lionel barrymore", "Actor"), ("Mabel Normand", r"mabel normand", "Actress"), ("Fatty Arbuckle", r"arbuckle", "Actor"), ("Ronald Howard", r"ronald howard", "Actor"), ("Mack Sennett", r"sennett", "Producer · Director"), ("Fritz Lang", r"fritz lang", "Director"), ("F. W. Murnau", r"murnau", "Director")]:
    its = [i for i in m(pat, ('title', 'creator', 'desc')) if (i.get('dur') or 0) >= 120]
    if nm not in ("Buster Keaton",): its = [i for i in its if not re.search(r"nuclear|operation|buster/jangle", i['title'], re.I)]
    person(re.sub(r'\W+', '-', nm.lower()), nm, role, its, note='credits taken from catalogue metadata')
# canon (must-watch): any one of the ids completes it
CANON = [
 ("A Trip to the Moon", r"voyage dans la lune|trip to the moon", "1902 · the first science-fiction film"),
 ("The Great Train Robbery", r"great train robbery", "1903 · the western is born"),
 ("Intolerance", r"^intolerance", "1916 · Griffith's epic"),
 ("The Cabinet of Dr. Caligari", r"caligari|kabinett", "1920 · expressionism begins"),
 ("The Golem", r"^the golem", "1920 · the monster-movie blueprint"),
 ("Nosferatu", r"nosferatu(?!: the vampire aboard)", "1922 · the vampire film"),
 ("The Phantom of the Opera", r"phantom of the opera", "1925 · Lon Chaney's mask"),
 ("The General", r"^the general$|m[ée]cano de la g", "1926 · Buster Keaton's masterpiece"),
 ("Metropolis", r"^metropolis", "1927 · the city of the future"),
 ("The Three Musketeers", r"three musketeers", "1921 · Douglas Fairbanks swashbuckles"),
 ("Man with a Movie Camera", r"man with a movie camera|chelovek s kinoapparatom", "1929 · Dziga Vertov's city symphony"),
 ("Why We Fight: Prelude to War", r"prelude to war", "1942 · the Oscar-winning wartime film"),
 ("Apollo 11: The Eagle Has Landed", r"apollo 11.*eagle|eagle has landed", "1969 · the Moon landing"),
 ("Dr. Jekyll and Mr. Hyde (1920)", r"jekyll", "1920 · John Barrymore transforms"),
 ("A Christmas Carol (1910)", r"christmas carol", "1910 · Edison's first Carol"),
 ("Night of the Living Dead", r"night of the living dead", "1968 · the modern zombie"),
 ("Charlie Chaplin: The Kid Auto Races", r"kid auto race", "1914 · the Tramp's first appearance"),
]
canon = []
for name, pat, why in CANON:
    r = re.compile(pat, re.I); ids = [i['id'] for i in V if r.search(i['title']) and (i.get('dur') or 0) >= 240 and i['tier'] != 'declared' or (r.search(i['title']) and (i.get('dur') or 0) >= 240 and i.get('year') and i['year'] < 1970)]
    ids = list(dict.fromkeys(ids))
    if name == "The Golem": ids = [x for x in ids if byid[x]['title'].lower().startswith('the golem')]
    if ids: canon.append(dict(id=re.sub(r'\W+', '-', name.lower()).strip('-'), name=name, why=why, ids=ids[:6]))
LOCKED = [
 dict(id='harry-potter', name="Harry Potter", blurb="The whole wizarding saga, film by film.", ladder=["Finish one whole film", "Finish the must-watch films", "Finish every film", "Completionist for the world"]),
 dict(id='star-wars', name="Star Wars", blurb="Every trilogy, every spin-off and every series.", ladder=["Finish one whole film", "Finish a whole trilogy", "Finish a whole series season", "Completionist for the galaxy"]),
 dict(id='star-trek', name="Star Trek", blurb="Five decades of series and films across the final frontier.", ladder=["Finish one whole episode", "Finish a whole season", "Finish a whole series", "Completionist for the Federation"]),
 dict(id='naruto', name="Naruto", blurb="From the Hidden Leaf Village to the final war.", ladder=["Finish an arc", "Finish a whole season", "Finish the whole series", "Completionist for the Shinobi world"]),
 dict(id='ed-edd-n-eddy', name="Ed, Edd n Eddy", blurb="Every scam in the cul-de-sac.", ladder=["Finish one whole episode", "Finish a whole season", "Finish the whole series", "Completionist for the cul-de-sac"]),
]
for lk in LOCKED: lk['status'] = 'locked'
json.dump(dict(worlds=W, franchises=F, people=list(people.values()), canon=canon, locked=LOCKED), open('data/worlds.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print('worlds', [(w['id'], len(w['franchises'])) for w in W])
for f in F: print(f['id'], len(f['slots']), 'slots', [(p['name'], len(p['slots'])) for p in f.get('parts', [])])
print('people', [(p['name'], len(p['slots'])) for p in people.values()])
print('canon', [(c['name'], len(c['ids'])) for c in canon], 'of', len(CANON))
