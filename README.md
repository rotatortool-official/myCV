# My CV online

Live at https://rotatortool.com/myCV/ (GitHub Pages, no build step).

- `index.html`: all the text
- `assets/style.css`: the look, phone layout and the two-page A4 print version. Orange is for buttons only.
- `assets/map.js`: draws the hero map in the browser from `assets/terrain.bin`, with live snow from Open-Meteo (free, no key). No answer or no snow: the plain map stays.
- `assets/build-terrain.py`: makes `terrain.bin` from open elevation tiles: `python assets/build-terrain.py assets/terrain.bin <cache folder>`
- `assets/revolver.js`: the turning menu in the Rotator part. First stop is the YouTube tour (`film.js`: the player loads only after a click), then five screens (`r-*.webp`, with `-phone` versions), taken 25 December 2026.
- `assets/film.js`: the two YouTube videos (Rotator tour, Emberskald showcase). `showcase.webp` is the frame at 2:09 of the showcase.
