# Achievements, collections and worlds

ManeFrame rewards watching, not spending. There are no coins. Everything here is derived from the viewer's own watch history (`mf.vault.v1`, on their device) and is self-reported: it works for anonymous viewers, survives Vault export/import, and is never sent to the server.

## What counts
- A title is **finished** at about 90% watched (or "Mark watched"). Episodes keep per-title progress.
- Tiers: **Feature** (one whole film), **Must-watch** (a canon badge per must-see film, plus sets), **Season**, **Series/Collection**, **Completionist** (every collection in a world), **Filmography** (every on-platform title for a person).
- A "slot" is a list of equivalent ids (duplicate uploads of one work). A slot is done when any of its ids is done.
- Unlock toasts (`js/achv.js`) sit in a reserved slot in the header; the trophy case is `#/trophies` and a preview is on the Vault.

## Data
`scripts/build_worlds.py` reads `data/catalog.json` and writes `data/worlds.json`: worlds, franchises/series, people, canon and the **locked** licensed worlds (Harry Potter, Star Wars, Star Trek, Naruto, Ed, Edd n Eddy). Locked worlds are placeholders: no media, a trademark disclaimer, and a "vote to bring it here" link. They open only if and when the rights holders agree.

People pages count only titles on ManeFrame whose credits are in the catalogue metadata.

## Pipeline order
```
build_catalog.py -> tidy_catalog.py -> channel_flags.py -> dark_thumbs.py -> build_worlds.py
-> node curator/build-lineup.mjs <date> <days> -> gen-static.mjs, gen-tvcss.py, brandlint.mjs
```
`MF_HOLD_DECLARED=1` (default in the pipeline) quarantines every title whose public-domain basis is only *declared* (not verified). Those never reach the hero, the air or playback until verified. `tidy_catalog.py` also strips Archive comment/credit dumps from synopses, falls back to a sibling description, and `dark_thumbs.py` flags black thumbnails so the monogram shows instead.
