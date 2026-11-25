#!/usr/bin/env python3
"""After tidy_catalog.py: take channels with too little verified video off the air, and chip thin ones as Limited.
 hidden  = group 'gallery' (stills), or a non-seasonal channel under 3 h of verified video.
 limited = under 10 h of verified video (titles repeat; more join as they clear)."""
import json, collections
cat = json.load(open('data/catalog.json'))['items']; ch = json.load(open('data/channels.json'))
h = collections.defaultdict(float)
for i in cat:
    if i['kind'] == 'video':
        for c in [i['ch']] + (i.get('also') or []): h[c] += (i.get('dur') or 0) / 3600
for c in ch:
    hrs = h[c['id']]; seasonal = bool(c.get('seasonal'))
    c['hidden'] = bool(c.get('group') == 'gallery' or (not seasonal and hrs < 3) or c.get('hidden') and hrs < 3)
    if hrs < 10 or c.get('limited'): c['limited'] = True
    c['videoHours'] = round(hrs, 1)
json.dump(ch, open('data/channels.json', 'w'), ensure_ascii=False, indent=1)
print('hidden:', [c['id'] for c in ch if c['hidden']]); print('limited:', [c['id'] for c in ch if c.get('limited') and not c['hidden']])
