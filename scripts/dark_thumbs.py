#!/usr/bin/env python3
"""Flag mirrored thumbnails that are essentially a black (or flat) frame so the UI shows the monogram poster instead."""
import json, os
from PIL import Image, ImageStat
ids = {i['id'] for i in json.load(open('data/catalog.json'))['items']}
dark = []
for fn in os.listdir('data/thumbs'):
    if not fn.endswith('.jpg'): continue
    import urllib.parse
    id_ = urllib.parse.unquote(fn[:-4])
    if id_ not in ids: continue
    try: im = Image.open('data/thumbs/' + fn).convert('L'); st = ImageStat.Stat(im)
    except Exception: continue
    if st.mean[0] < 22 or st.stddev[0] < 9: dark.append(id_)
json.dump(sorted(dark), open('data/thumbs/dark.json', 'w'))
print(len(dark), 'dark/flat thumbs of', len(ids))
