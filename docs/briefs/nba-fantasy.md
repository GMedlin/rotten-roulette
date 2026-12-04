# Brief: NBA Fantasy Draft (variant 2)

You are building a third game on the Rotten Roulette site, in your own git worktree, in parallel with another session building the NBA Salary variant (`docs/briefs/nba-salary.md`). Read `CLAUDE.md`, `site/game.js`, `site/app.js` and `site/index.html` first: this game reuses the movie game's pass-the-phone flow, rounds and scoreboard.

## What Garett asked for (2026-12-03)

"Sort of like fantasy football. You are given a certain budget to spend, and then all the stats of the players are in the app so that it can simulate their actual performance and see who would get the best score. We'd need parameters to count as the score, like combined rebounds, scores, and assists. Similar to how the 82-0."

The 82-0 reference (a mobile and web game by Vaulty Studios, at 82-0.com): each pick spins a random team and decade, you draft one player from that roster into a five-man lineup, and a simulated season returns a record, chasing 82-0. Use it as a genre reference only: do not copy its name, art, wording or UI.

His answers to follow-up questions:

- Same site, reached from the game switcher nav.
- **Draft pool: spin a team + decade per slot**, 82-0 style. One shared, seeded spin sequence per round, so everyone in the crew faces the same offers in the same order.
- **Prices are derived from stats** (like DraftKings), against a fixed budget.
- **Score is fixed: points + rebounds + assists (PRA).**
- **Simulate games from real per-game averages with randomness.**
- **Winner: simulate an 82-game season; the highest season PRA total for the five-man lineup wins.**

## The game

- **Lineup:** five players, one per position (PG, SG, SF, PF, C), the same rule as the salary game.
- **Draft:** five spins per round. Each spin lands on a franchise and decade (for example "1990s Chicago Bulls", using the team name of that era). The player buys one player from that roster and puts him in an open slot at his own position. The card shows name, position and price; per-game stats stay hidden until the reveal.
- **Budget:** fixed, tight enough that five stars cannot all fit. Pick a scale and a default yourself (for example a $100 budget) and document it.
- **No dead ends:** a player must never face a spin with no legal pick. Generate the seeded sequence so that every spin offers, for at least one open position, a player whose price leaves enough budget to fill the remaining slots at their cheapest. Prove it in a test across many seeds and every pick order. If you also add a respin, it must draw the next spin from the same seeded queue so the crew stays on equal terms.
- **Player lines:** per player, per franchise, per decade: games-weighted per-game points, rebounds and assists from his seasons with that team in that decade, plus games played. Require a minimum (for example 40 games with the team in that decade) so cameo lines do not appear. Primary position as in the salary brief: most-listed that decade, first listed for a combo.
- **Price:** a documented, monotonic function of per-game PRA (tested).
- **Simulation:** seeded per round. For each player, 82 games; each game he plays with a probability from his real availability (games played over team games, clamped to a sensible range), and his points, rebounds and assists are drawn around his per-game averages with realistic spread, never below zero. The same seed and lineup always give the same result.
- **Players and matches:** pass-the-phone players (share the `rr.players` localStorage key), Rounds 1-10 with the movie game's scoreboard, saved across reloads under its own key. Round win is 1 point; there is no dead-on bonus here.
- **Reveal:** tick through each lineup's simulated season line by line (each player's games and PPG, RPG, APG, then the lineup's PRA total), then the winner and the scoreboard.
- **Share link:** carries the seed, budget and rules, so the crew gets the same spins on their own phones.
- **Footer:** data source and snapshot date, "Not affiliated with the NBA or any team.", and a version label. No NBA or team logos or marks.

## Files (yours alone)

`site/fantasy.html`, `site/fantasy.js` (UI), `site/fantasy-game.js` (pure logic, no DOM), `site/fantasy.css` (link `style.css` first, then yours), `site/nba-stats.json`, `build/fetch_nba_stats.py`, `tests/fantasy.test.mjs`.

Shared files, touch only these lines:

- `site/index.html`: replace the single `<!-- FANTASY-LINK ... -->` line with `<a href="fantasy.html">NBA Fantasy</a>`. Give `fantasy.html` the same `.games` nav (Movies, NBA Salaries if `site/salary.html` exists on `main` when you merge, and NBA Fantasy).
- `CLAUDE.md`: replace only the `<!-- FANTASY-BULLET ... -->` comment with a one-line bullet naming your files and the build command.
- `TASKS.md`: edit only the `## NBA Fantasy variant` section.

Do not change `site/game.js`, `site/app.js`, `site/style.css`, `site/movies.json` or any `salary*` file. You may import from `site/game.js` (for example `rngFrom`, the match helpers) without changing it; if you need a different version of a helper, copy it into your own module.

## Data

Research the source before writing the scraper. Basketball-Reference's season per-game tables (`/leagues/NBA_<year>_per_game.html`) list position, team, games, points, rebounds and assists, with per-team rows for traded players besides the combined row; use the per-team rows. Rebounds are recorded from 1950-51, so offer every decade the data supports. Keep the build script stdlib-only Python like `build/fetch_movies.py`, cache raw responses in `build/cache/` (already gitignored), and rate-limit politely (no more than 20 requests a minute). If a site blocks plain `urllib`, `bash ~/.claude/scripts/bd.sh scrape "<url>" -o <file>` is available; it bills Garett's Bright Data account, which is fine for a one-time build.

After a build, print counts per decade and per position and the number of team-decades that can fill all five positions, and spot-check a few known lines (for example Michael Jordan with the 1990s Bulls). Keep the JSON compact, under about 1.5 MB.

## Done means

1. `node --test tests/*.test.mjs` passes, including your logic tests: one player per position, budget never exceeded, no dead-end spins across many seeds, price monotonic, simulation deterministic for a seed and centred on real averages, share link round-trip and tamper rejection.
2. Serve `site/` locally (`python3 -m http.server <port> --bind 127.0.0.1`), play a 2-player, 2-round match at 390px wide in a background browser tab, and look at setup, drafting, reveal and the final scoreboard at full scale. No console errors.
3. `git fetch origin && git rebase origin/main` (the salary session may have landed first; resolve the nav, CLAUDE.md and TASKS.md by keeping both sides), re-run the tests, then `git push origin HEAD:main`.
4. Wait for the "Deploy site" workflow to go green, then smoke-check https://gmedlin.github.io/rotten-roulette/fantasy.html.
5. Update your `TASKS.md` section (status, live link, what was checked) and report to Garett: the live link, the 390px screenshots, and any data gaps.

Commits carry no attribution trailer and use plain hyphens, never em dashes. Ask Garett (AskUserQuestion) only when a decision is genuinely his and blocks you; otherwise pick the sensible default and note it in the report.
