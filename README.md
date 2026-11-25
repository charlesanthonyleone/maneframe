# ManeFrame

A living TV network and streaming catalogue of verifiably public-domain media. Static front end (no build step) plus a zero-dependency Node backend and a deterministic daily curator.

- `index.html`, `js/`, `css/`: the app (ES modules, hash routes).
- `data/`: catalogue, channels, premieres, coming-soon. `data/lineup/` is generated daily by `curator/build-lineup.mjs`.
- `brand.json`: name and chat config. Rename the site in one place.
- `ads.json`: ad configuration (house ads live now; IMA/VAST/AdSense wired but disabled until keys exist).
- `themes/`: saved theme packages (default, christmas).
- `docs/XATCAST-AUDIT.md`: audit of the prototype.
- `docs/ACHIEVEMENTS.md`: achievements, collections, worlds, and the data pipeline order.
- `docs/FIRETV.md`: the Fire TV app and its tunnel.
