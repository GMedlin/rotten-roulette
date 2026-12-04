# Brief: NBA Salary Roulette (variant 1)

You are building a second game on the Rotten Roulette site, in your own git worktree, in parallel with another session building the NBA Fantasy variant (`docs/briefs/nba-fantasy.md`). Read `CLAUDE.md`, `site/game.js`, `site/app.js` and `site/index.html` first: this game copies the movie game's feel and flow.

## What Garett asked for (2026-12-03)

"One where it's based on salaries of sports like NBA. You add up the salaries after picking players just like how Rotten Roulette works now. You'd want a full starting lineup covering all positions, so for NBA it would need 5 players. You could only have 1 player who plays that position, not multiple."

His answers to follow-up questions:

- Lives on the same site, reached from the game switcher nav (not a separate site).
- NBA only for now. Other leagues come later.
- The spin picks a **decade era** (for example "1990s NBA"), not a single season and not all-time.
- A player's value is **his highest single-season salary in that decade** (nominal dollars, no inflation adjustment).
- Salaries are **hidden until the reveal**, like Tomatometer scores in the movie game.

## The game

- **Spin:** an NBA decade. Offer every decade your salary source covers almost completely (at least the 1990s through the 2020s; add the 1980s only if coverage is near-complete). Say in the footer which seasons the 2020s covers.
- **Pool:** every player with a recorded salary in a season of that decade. A card shows name, position and the teams he played for that decade, never the salary. Search by name and filter chips by position.
- **Position:** one primary position per player per decade, from PG, SG, SF, PF, C: the position he was listed at most often that decade, and the first listed for a combo like "SG-SF". Document the rule in the build script.
- **Lineup:** exactly five players, one per position. A player only fills his own position. Picking a second player at a filled position swaps him in (with a toast), never adds a sixth.
- **Target:** a total in millions of dollars. The dice button suggests a reachable target from that decade's salary distribution (for example five times a per-player value drawn between the 30th and 80th percentile, rounded). Price Is Right toggle works like the movie game: over the target busts, and if everyone busts the smallest overage wins. "Dead on" means within $0.5M of the target, for the match bonus point.
- **Players and matches:** pass-the-phone players (share the `rr.players` localStorage key so the crew's names carry over), Rounds 1-10 with the same scoreboard and scoring as the movie game (round win 1 point, dead on 2), saved across reloads under its own key. There is no "pick tonight's movie" step: the verdict shows the winner and the scoreboard.
- **Reveal:** same ticking reveal as the movie game, salaries shown as `$12.3M`, totals against the target.
- **Share link:** carries decade, target and rules, like the movie game's.
- **Footer:** data source and snapshot date, "Not affiliated with the NBA or any team.", and a version label. No NBA or team logos or marks.

## Files (yours alone)

`site/salary.html`, `site/salary.js` (UI), `site/salary-game.js` (pure logic, no DOM), `site/salary.css` (link `style.css` first, then yours), `site/nba-salaries.json`, `build/fetch_nba_salaries.py`, `tests/salary.test.mjs`.

Shared files, touch only these lines:

- `site/index.html`: replace the single `<!-- SALARY-LINK ... -->` line with `<a href="salary.html">NBA Salaries</a>`. Give `salary.html` the same `.games` nav (Movies, NBA Salaries, and NBA Fantasy if `site/fantasy.html` exists on `main` when you merge).
- `CLAUDE.md`: replace only the `<!-- SALARY-BULLET ... -->` comment with a one-line bullet naming your files and the build command.
- `TASKS.md`: edit only the `## NBA Salary variant` section.

Do not change `site/game.js`, `site/app.js`, `site/style.css`, `site/movies.json` or any `fantasy*` file. You may import from `site/game.js` (for example `rngFrom`, the match helpers) without changing it; if you need a different version of a helper, copy it into your own module.

## Data

Research the source before writing the scraper: the candidates are Basketball-Reference (per-player salary tables and contracts), HoopsHype historical salaries (from 1990-91) and Spotrac. You need salary per player per season plus a listed position. Keep the build script stdlib-only Python like `build/fetch_movies.py`, cache raw responses in `build/cache/` (already gitignored), and rate-limit politely (Basketball-Reference asks for no more than 20 requests a minute). If a site blocks plain `urllib`, `bash ~/.claude/scripts/bd.sh scrape "<url>" -o <file>` is available; it bills Garett's Bright Data account, which is fine for a one-time build.

After a build, print counts per decade and per position, and spot-check at least five known salaries against the source (Michael Jordan's 1997-98 salary of $33.14M is one). Keep the JSON compact, under about 1.5 MB.

## Done means

1. `node --test tests/*.test.mjs` passes, including your logic tests: one player per position, highest-salary-per-decade rule, bust and dead-on scoring, target suggestion is reachable, share link round-trip and tamper rejection.
2. Serve `site/` locally (`python3 -m http.server <port> --bind 127.0.0.1`), play a 2-player, 2-round match at 390px wide in a background browser tab, and look at setup, picking, reveal and the final scoreboard at full scale. No console errors.
3. `git fetch origin && git rebase origin/main` (the fantasy session may have landed first; resolve the nav, CLAUDE.md and TASKS.md by keeping both sides), re-run the tests, then `git push origin HEAD:main`.
4. Wait for the "Deploy site" workflow to go green, then smoke-check https://gmedlin.github.io/rotten-roulette/salary.html.
5. Update your `TASKS.md` section (status, live link, what was checked) and report to Garett: the live link, the 390px screenshots, and any data gaps.

Commits carry no attribution trailer and use plain hyphens, never em dashes. Ask Garett (AskUserQuestion) only when a decision is genuinely his and blocks you; otherwise pick the sensible default and note it in the report.
