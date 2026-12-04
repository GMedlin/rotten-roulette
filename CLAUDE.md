# rotten-roulette

Movie-night picker for Garett's Arkansas-trip crew, played Price Is Right style: spin an actor, director or genre, set a target total and a films-per-player count (or any number), then each player picks from the full filmography with scores hidden. The sum of a hand's Tomatometer scores is the bid; with Price Is Right rules on, over the target busts (if everyone busts, the smallest overage wins). The winner picks tonight's movie from their hand. Set Rounds above 1 for a match: round wins score 1 point (2 for dead on), the scoreboard persists in localStorage across reloads, and the champion picks from every film they played. The goal is choosing a movie to watch together, not a high score.

Multiplayer is pass-one-phone (names kept in localStorage). A share link carries the round setup so each player can play it on their own phone. Live rooms that every phone joins need shared state, so they need a server; not built.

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
