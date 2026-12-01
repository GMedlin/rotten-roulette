# rotten-roulette

Movie-night picker for Garett's Arkansas-trip crew: spin an actor, director or genre, get 3-4 films with hidden Tomatometer scores and a rule (closest to a target, freshest, most rotten), everyone makes a call, reveal picks tonight's movie. The goal is choosing a movie to watch together, not a high score.

Static site, no server, no accounts, nothing stored. Hosted on GitHub Pages from `site/` by `.github/workflows/pages.yml` on every push to `main`.

- Data: `python3 build/fetch_movies.py` rebuilds `site/movies.json` from Wikidata (Rotten Tomatoes Tomatometer, method Q108403393). Stdlib only; raw results cache in `build/cache/` (gitignored, delete it to refresh).
- Logic: `site/game.js` is pure (no DOM); `site/app.js` is the UI.
- Test: `node --test tests/*.test.mjs` (also runs in the deploy workflow).
- Local: `cd site && python3 -m http.server 8765 --bind 127.0.0.1`.

Rules:

- No dependencies, no build step for the site.
- Share links carry the exact film ids, so a challenge survives vetoes and dataset rebuilds as long as the ids exist.
- Do not use Rotten Tomatoes logos or branding; the footer states it is not affiliated.
- Wikidata's public endpoint truncates long results without an error. Keep queries split (popularity bands, 300-film batches) and check counts after a rebuild.
