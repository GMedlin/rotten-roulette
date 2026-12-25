# rotten-roulette

Movie-night picker for a group of friends, played Price Is Right style: spin an actor, director or genre, set a target total and a films-per-player count (or any number), then each player picks from the full filmography with scores hidden. The sum of a hand's Tomatometer scores is the bid; with Price Is Right rules on, over the target busts (if everyone busts, the smallest overage wins). The winner picks tonight's movie from their hand. Set Rounds above 1 for a match: round wins score 1 point (2 for dead on), the scoreboard persists in localStorage across reloads, and the champion picks from every film they played. The goal is choosing a movie to watch together, not a high score.

Multiplayer is pass-one-phone (names kept in localStorage). A share link carries the round setup so each player can play it on their own phone. Live rooms that every phone joins need shared state, so they need a server; not built.

## Game variants

Each game is its own page under `site/` with its own JS, CSS, data file, build script and test file, with a tile on the arcade home screen (`site/index.html`; old movie links with a query string redirect to `movies.html`). Every game page uses the same top bar (`.masthead`: Arcade back link, icon, one-line name, sound) styled in `fx.css`; taglines live on the tiles. A variant may import from `site/game.js` but never changes it or another variant's files. Sports pages carry no league or team logos and state they are not affiliated with the league.

- NBA Salaries: `salary.html`, `salary.js`, `salary-game.js`, `salary.css`, `nba-salaries.json`; build with `python3 build/fetch_nba_salaries.py` (Basketball-Reference team pages, cached in `build/cache/nba/`, one page every 4.5s, about 85 minutes cold; stops on the first 429); tests in `tests/salary.test.mjs`.
- Movies: `movies.html`, `app.js`, `game.js`, `movies.json`.
- NBA Fantasy: `fantasy.html`, `fantasy.js` (UI), `fantasy-game.js` (pure logic), `fantasy.css`, `nba-stats.json`; data from Basketball-Reference via `python3 build/fetch_nba_stats.py` (polite 15 a minute, cached in `build/cache/bref/`); tests in `tests/fantasy.test.mjs`.
- Battle Sim: `battle.html`, `battle.js` (UI), `battle-game.js` (pure logic, every random call takes an explicit seed), `battle.css`, `battle-fx.js` (arena effects, emblems, rarity, bet pricing and settlement; pure parts tested in `tests/battle-fx.test.mjs`), `battle-roster.json` (about 1,960 cards; ids never renamed); bump `SIM_VERSION` when a card or formula changes (golden fights in `tests/battle.test.mjs` fail until you do); brief `docs/briefs/battle-sim.md`. Roster version 2 (`docs/briefs/battle-roster-v2.md`): `python3 build/fetch_battle_characters.py` lists every game-born character with an English Wikipedia article in `build/battle-candidates.json`; cards are authored per slice in `build/battle-batches/` (checked by `node build/check_battle_cards.mjs`) and merged by `python3 build/merge_battle_batches.py --write`. Characters that started in film, TV, comics, novels or anime are skipped, with the reason recorded in the `.skip.json` files.
- Video Games: `videogames.html`, `videogames.js` (UI), `videogames-game.js` (pure logic), `videogames.css`, `videogames.json`; critic scores via `python3 build/fetch_video_games.py`: pre-2015 games from English Wikipedia's reviews box (Metacritic, else GameRankings; Wikidata's score on a game that old is a re-release's), the rest from Wikidata (OpenCritic Top Critic Average, else Metacritic), highest platform score wins; cached in `build/cache/vg-*`, a cold run takes about 10 minutes because Wikipedia rate-limits; fails if a sitelinks band comes back short; tests in `tests/videogames.test.mjs`; brief `docs/briefs/video-games.md`.
- Cap Clash (salary-cap daily fantasy with play chips): `capclash.html`, `capclash.js` (UI), `capclash-game.js` (pure logic, every draw seeded), `capclash.css`; reads `nba-stats.json`. Slate is 8 qualifying team-decades x top 10 by fantasy points (pts + 1.25 reb + 1.5 ast); salaries mispriced 0.80-1.20 around $200 per point, so FP per game stays hidden until tip-off. The night and the chip settlement are computed when the last lineup locks (`settleOnce`, saved in `rr.capclash.night` so a reload neither re-rolls nor re-pays); the 16-checkpoint broadcast only reveals them. Share links carry seed, era, lineups, `data.built` and `NIGHT_VERSION` (a replay never pays); bump `NIGHT_VERSION` when pricing, slate or simulation changes (golden nights in `tests/capclash.test.mjs` fail until you do).
- Neon Nerve: `neonnerve.html`, `neonnerve.js` (canvas renderer and UI), `neonnerve-game.js` (pure: seeded course, integer fixed-timestep physics, scoring, links), `neonnerve.css`; no data file; tests in `tests/neonnerve.test.mjs`; Daily Run and crew board: `neonnerve-daily.js` (rules shared with the server), `worker/` (Cloudflare Worker and D1 database), tests in `tests/leaderboard.test.mjs`, brief `docs/briefs/leaderboard.md`. The Worker re-scores runs with `neonnerve-game.js`, so redeploy it whenever that file changes. The crew code is a Worker secret and never goes in this public repo; design `docs/briefs/runner-design.md`, build brief `docs/briefs/runner-build.md` (wins where they differ).

Shared across every page (plan `docs/briefs/flashy-v1.md`, look `docs/briefs/flashy-design.md`): `site/fx.js` (skippable `wait`, speed, synthesised sound, count-up, shake, stinger, confetti on one canvas capped at 60 particles), `site/fx.css` (tokens, game switcher, `fx-*` keyframes, reduced motion), `site/chips.js` (play-chip wallets per player name in `rr.chips`, no cash value; `settleOnce` so reloads and replays never pay twice), `site/taps.js` (double-tap guard; every game page loads it, and it drops the second tap when the first one hid, redrew or relabelled what was tapped). Results are computed before playback; playback only reveals them.

## Site

Static site, no accounts. The one server is the optional Neon Nerve crew board; every game works without it. Hosted on GitHub Pages from `site/` by `.github/workflows/pages.yml` on every push to `main`.

- Data: `python3 build/fetch_movies.py` rebuilds `site/movies.json` from Wikidata (Rotten Tomatoes Tomatometer, method Q108403393). Stdlib only; raw results cache in `build/cache/` (gitignored, delete it to refresh).
- Logic: `site/game.js` is pure (no DOM); `site/app.js` is the UI.
- Test: `node --test tests/*.test.mjs` (also runs in the deploy workflow).
- Local: `cd site && python3 -m http.server 8765 --bind 127.0.0.1`.

Rules:

- `main` is the live site and is protected: work on a branch, open a pull request, and merge once the `test` check passes. Check changes under `site/` with the `verify` skill first.
- No dependencies, no build step for the site.
- Share links carry the exact film ids, so a challenge survives vetoes and dataset rebuilds as long as the ids exist.
- Do not use Rotten Tomatoes logos or branding; the footer states it is not affiliated.
- Wikidata's public endpoint truncates long results without an error. Keep queries split (popularity bands, 300-film batches) and check counts after a rebuild.
