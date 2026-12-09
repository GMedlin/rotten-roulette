# Brief: Video Game Roulette (variant)

Rotten Roulette rules with video games instead of films (Garett, 2026-12-09, TASKS.md "Video game variant" row). Spin a developer, publisher, franchise, platform or genre; each player picks games from that catalog with critic scores hidden; the bid is the sum of the scores; Price Is Right rules, matches and pass-the-phone work exactly as in the movie game. Built in worktree `video-games` while a parallel session builds the battle simulator in the same repo.

## Step 1 result: score source (verified 2026-12-09 against query.wikidata.org)

Wikidata review score (P444) on items typed video game (P31 Q7889), by review source (P447):

| Source | Games | Scale | Note |
|---|---|---|---|
| OpenCritic (Q21039459), method "OpenCritic Top Critic Average" (Q114712322) | 7,836 | `NN/100` | the same items also carry "Critics Recommend" as a % (Q119576498); ignore that one |
| Metacritic (Q150248) | ~500 | `NN/100` | mostly no method qualifier; 22 tagged Metascore (Q106515043) |
| CriticDB, Kritikanstvo, Gen4, GameSpot | 2-4k each | mixed | not used: unknown to the crew, or not 0-100 |

Union of OpenCritic TCA and Metacritic `/100`: about 8,100 games.

- By decade (OpenCritic / Metacritic): 1980s 8 / 0, 1990s 40 / 26, 2000s 77 / 146, 2010s 3,766 / 226, 2020s 3,768 / 82. OpenCritic began in 2015, so pre-2010 is thin, about 300 games in total. That is a property of every critic-aggregate source, not of Wikidata.
- By platform (union, any popularity): Windows 7,159, Switch 3,610, PS4 3,595, Xbox One 2,332, Xbox Series 1,947, PS5 1,910, iOS 870, PS3 360, Vita 281, Switch 2 318, Xbox 360 276, Wii U 268, 3DS 186, PS2 71, Xbox 58, Wii 52, PSP 47, GameCube 25, DS 22.
- Popularity (Wikipedia sitelinks): 0-4 links 5,537 games, 5-9 1,074, 10-19 869, 20+ 623. Of the 2,566 games with 5+ links, 95%+ have developer, publisher, genre, platform and date; series 58%.
- Spinnable pools, no popularity floor: 128 developers and 50 franchises with 8+ games (Capcom 60, Square Enix 50, Call of Duty 27, Final Fantasy 23, Zelda 17). With a 5-link floor these drop to 75 and 38, so the build keeps every scored game and ranks by sitelinks instead.
- OpenCritic API fallback: not needed. Wikidata already holds OpenCritic's score for ~7.8k games, and the API would not fix the thin pre-2010 decades (it has no pre-2015 review data to speak of). It also needs a RapidAPI key.

Decision: Wikidata, stdlib build in the `build/fetch_movies.py` pattern. Score = OpenCritic Top Critic Average, falling back to the Metacritic `/100` value when a game has no OpenCritic score. The page calls it "critic score" and never names either site.

## The game

- **Spin kinds:** Developer, Publisher, Franchise (P179 series), Platform (P400), Genre (P136). "Surprise me" weights developer 2, publisher 1, franchise 2, platform 1, genre 1.
- **Catalogs:** developer, publisher and franchise show every scored game they have. Platform and genre catalogs are capped at the 150 best-known games (sitelinks), like the movie game's genre cap. A spin needs at least 8 games in the catalog after the era filter.
- **Marquee pools for the spin:** developers and franchises with 8+ games, publishers with 10+, weighted by the square root of total sitelinks so Capcom comes up more than a niche studio. Search (autocomplete) covers every developer, publisher and franchise with 3+ games plus all platforms and genres.
- **Platforms:** a curated QID map in the build script to display names: PC (Windows only; macOS/Linux are ports of the same games), PS2, PS3, PS4, PS5, PS Vita, PSP, Xbox, Xbox 360, Xbox One, Xbox Series X|S, Switch, Switch 2, Wii, Wii U, 3DS, DS, GameCube, Mobile (iOS + Android merged). A platform is dropped if it has under 15 games.
- **Genres:** a curated label map like `GENRES` in `fetch_movies.py` (action, RPG, shooter, platformer, racing, sports, fighting, strategy, puzzle, horror, adventure, simulation, roguelike, metroidvania, stealth, and similar), set from the build's genre counts. A genre needs 30+ games. Wikidata's sub-genres fold into one display genre ("first-person shooter" and "third-person shooter" become Shooter).
- **Era chip ("Nothing older than"):** Any (default), 2010, 2015, 2020. Pre-2010 is too thin for its own chips; old games stay in "Any".
- **Card (hidden score):** title, year, first developer, and up to 3 display platforms.
- **Target dice:** picks x a per-game value drawn between the current catalog's 25th and 75th score percentile, rounded to 5. Critic scores bunch at 60-90, so a fixed 30-80 range like the movie game's would be too easy to bust. For "any", picks is 2-5 like the movie game. The dice re-rolls when the spin changes.
- **Players, rounds, scoring, share link:** identical rules to the movie game, imported from `site/game.js` (`standings`, `newMatch`, `recordRound`, `matchOver`, `matchTable`, `validMatch`, `handReady`, `validPickCount`, `rngFrom`, `fold`, `MAX_PICKS`, `MAX_ROUNDS`). Players share the `rr.players` key; the match saves under its own key `vg.match`. The share link carries kind, value, era, target, picks and rules; decode rejects unknown kinds, an unknown era, out-of-range targets and empty catalogs.
- **Verdict:** winner (or match champion) picks "the game the crew plays next" from their hand; the chosen title gets one "Look it up" link to an English Wikipedia search. No store or review-site links.
- **Reveal:** same ticking reveal; the score shows as a plain number with a three-tier style of our own (85+, 70-84, under 70), using arcade purple, cyan and grey and NOT a green/yellow/red band that echoes Metacritic.
- **Footer:** "Critic scores via Wikidata (aggregated from professional reviews), snapshot <date>. Not affiliated with any review aggregator, publisher or platform holder." plus "Video Games version 1". No Metacritic or OpenCritic name or mark anywhere on the page, and no console, publisher or game logos.
- **Head:** title "Video Game Roulette - Code Monkey Arcade", `apple-mobile-web-app-title` "Code Monkey", same manifest and icons as the other pages.

## Files

Mine alone: `site/videogames.html`, `site/videogames.js` (UI, adapted from `site/app.js`), `site/videogames-game.js` (pure logic, no DOM), `site/videogames.css` (loaded after `style.css`), `site/videogames.json`, `build/fetch_video_games.py`, `tests/videogames.test.mjs`. (Not `games.*`: that reads as the `.games` nav's files, and the page URL goes into share links.)

Shared files, one line each, because the CLAUDE.md variant rules require every game in the `.games` nav:

- `site/index.html`, `site/salary.html`, `site/fantasy.html`: add `<a href="videogames.html">Video Games</a>` as the last link of the `.games` nav. `videogames.html` carries the full nav. If `battle.html` is on main at merge time, add its link too, then grep that every page carries the same link set.
- `CLAUDE.md`: one "Video Games:" bullet under Game variants naming my files and the build command.
- `TASKS.md`: only my own `## Video game variant` section, plus marking the backlog row done.

The battle-simulator session will add a nav line in the same places. At merge, `git fetch && git rebase origin/main` and keep both lines. `site/game.js`, `site/app.js`, `site/style.css` and every other variant's JS, CSS and data stay untouched.

## Build (`build/fetch_video_games.py`)

Stdlib only, cache raw CSV in `build/cache/` (gitignored), retry with backoff, same User-Agent as the movie build.

1. Scores: one query per source (OpenCritic TCA statements; Metacritic `/100` statements), each split by sitelinks band so no result is truncated. Pick one score per game: preferred rank, then latest point in time (P585); when a game has several Metacritic statements of equal rank (one per platform), take their mean. Parse `NN/100` and `NN.N/100`, round to an integer, keep 0-100.
2. Info in 300-game VALUES batches: English (else `mul`) label, earliest publication year (P577).
3. Relations in 300-game batches, one query per property (P178, P123, P179, P400, P136), labels en/mul, as the movie build does (the single aggregate genre query times out on the public endpoint).
4. Drop games with no title or no year. Then print the totals: games, per decade, per platform, per genre, the counts of spinnable developers, publishers and franchises, and the JSON size.
5. Output, compact: `{ built, games: [{ id, t, y, s, l, d:[], p:[], f:[], pl:[], g:[] }] }` with names as indexes into a string table. Target under 1.5 MB.

Spot-check five known scores against their Wikidata items after the build (for example Elden Ring, Tears of the Kingdom, Baldur's Gate 3, Cyberpunk 2077, Hades) and confirm they read back the same in the JSON.

## Tests (`tests/games.test.mjs`)

Index and catalog per kind; era filter; the platform and genre cap; spin always yields 8+ games; the dice target is reachable (some hand of `picks` games from the catalog lands within 5 of it, by brute force on small catalogs); scoring reuses the movie bust and dead-on rules; share link round-trip plus tamper rejection (bad kind, bad era, target 0, unknown value).

## Done means

1. `node --test tests/*.test.mjs` passes.
2. Serve `site/` locally, play a 2-player, 2-round match headless at 390px on real data (spin, search, share link load, picks, handoff, reveal, bust, scoreboard, champion pick). No console errors, screenshots checked at full scale.
3. Rebase on `origin/main`, re-run tests, `git push origin HEAD:main`, wait for "Deploy site" to go green, smoke-check `https://gmedlin.github.io/rotten-roulette/videogames.html` (200, title, data loads).
4. Update my TASKS.md section and report.

## Advisor review (fable-advisor, 2026-12-09): proceed with changes, all adopted

These override the sections above where they differ.

1. **Recognisable spins.** Only games with 5+ sitelinks count toward marquee qualification (developers and franchises 8+, publishers 10+). Every scored game stays in the JSON and in search. Developer, publisher and franchise catalogs show the 60 best-known games (sitelinks), platform and genre 150.
2. **Dice target is reachable by construction.** Target = the sum of a seeded random hand of `picks` games drawn from the catalog's 40 best-known, rounded up to 5. Under Price Is Right some hand is always at or under it. Test: the target is at least the sum of the `picks` lowest scores in the catalog.
3. **No silent NaN.** The loader expands the compact JSON to `{ id, title, year, score, links, devs, pubs, series, platforms, genres }` before `standings` sees it; a test runs `standings` on the loaded real-data shape and asserts finite sums and a winner.
4. **Same name, two kinds.** Capcom, Nintendo and Square Enix are developer and publisher with different catalogs. Search keys hits on kind plus name and shows both rows ("Capcom - Developer", "Capcom - Publisher").
5. **Build checks.** A COUNT query per sitelinks band; the build fails if the fetched rows fall short (the endpoint truncates silently). The 0-4 band splits by exact link count. Spot checks add two Metacritic-only pre-2015 games and one game with several Metacritic statements.
6. **Platform floor 100 games**, so the thin legacy consoles (PS2 71 and below) stay out of the spin.
7. **Merge with the battle simulator.** Shared-file edits (nav lines, CLAUDE.md bullet) go in the last commit after rebasing on `origin/main`. Leave the TASKS.md `## Now` block alone. `pages.yml` cancels in-progress runs, so watch the latest run on main, not this SHA.
8. Files renamed to `videogames.*` (above).

Deferred: a publisher alias map (Sony CE/IE, Microsoft Studios/Xbox Game Studios) until the build counts show the split; P8345 media franchise to lift series coverage.

## Version 2: older games (Garett, 2026-12-09)

OpenCritic began in 2015, so version 1 had 284 games before 2010. A 60-article sample showed half of the well-known older games carry a Metacritic or GameRankings score in English Wikipedia's `{{Video game reviews}}` box, so the build now reads that box (MediaWiki API, 50 pages a request, 2s apart, Retry-After honored) for every game released before 2015.

- Wikipedia wins for pre-2015 games: Wikidata's OpenCritic score on a game that old belongs to a re-release (Final Fantasy VII 81, GoldenEye 83 against 92 and 96 for the originals).
- Metacritic first, else GameRankings. Every box on the page and every platform column (`MC`, `MC_PS`, `GR_PC`) counts; the highest value wins, which is the headline score (Resident Evil 4: 96 on GameCube, 76 on a PC port). Wikidata multi-statement Metacritic now also takes the highest.
- Result: 12,843 games, 1.03 MB; before 2010 4,212 (1980s 60, 1990s 1,021, 2000s 3,131). 26 platforms clear 100 games (PS1, N64, SNES, Game Boy, Genesis, Dreamcast among them; Saturn and NES do not). Spins: 239 developers, 109 publishers, 133 franchises.
- Era chips: Any, 1990, 2000, 2010, 2020. `2015` stays valid for version 1 share links. A spin picks only from names with 8+ games in the chosen era.
- Spot-checked against published scores: Ocarina of Time 99, Super Metroid 97, Halo 97, Resident Evil 4 96, GoldenEye 96, GTA San Andreas 95, Metal Gear Solid 94, Super Mario 64 94, Final Fantasy VII 92, Super Mario World 92, Chrono Trigger 92.
