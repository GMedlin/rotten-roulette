# rotten-roulette - tasks

## Now

Goal: Flashy update (Garett, 2026-12-13: "Yes to all"): Battle Sim arena, effects and betting; slot-machine reveals across the score games; Cap Clash, our salary-cap daily fantasy game with play chips. Plan `docs/briefs/flashy-v1.md`, design `docs/briefs/flashy-design.md` (Codex gpt-6.3-astra), reviewed by fable-advisor. Shared layer (`site/fx.js`, `site/fx.css`, `site/chips.js`) is on main and frozen.
Streams A, B and C are merged and live (2026-12-13), plus fixes: name-only Battle Sim search with a list sized above the phone keyboard (works on Garett's phone), KO nameplates, Cap Clash How to play.
Neon Nerve (Garett, 2026-12-13): neon synthwave one-tap runner, same-seed crew challenge. Design `docs/briefs/runner-design.md` (Codex gpt-6.3-astra), build brief `docs/briefs/runner-build.md` (fable-advisor fixes; wins where they differ). Stub page and nav link on main.
Arcade home screen live 2026-12-13 (main 9ec147a): `site/index.html` is the lobby with a tile per game, Movies moved to `movies.html` (query-string links redirect), every game page has the same 52px top bar (Arcade, icon, name, sound) from `fx.css`. Garett confirmed the name-only Battle Sim search works on his phone.
Next action: background session `neonnerve` (claude id 7281ad6c, worktree `.claude/worktrees/neonnerve`) is mid-build (engine and tests written, renderer not yet) and was told to finish, adopt the new top bar, flip its tile badge from Soon to New, merge and deploy. When it reports: read its diff (`git log -p main` for its commits), re-run `node --test tests/*.test.mjs`, play https://gmedlin.github.io/rotten-roulette/neonnerve.html headless at 390x844 and 390x430 (two players, crash, results, share link), replay the home screen and all seven game pages at 390px, then send Garett the link and ask him to judge the tap/hold feel on his phone.

Previous goal: Battle Sim roster version 2: every game character with an English Wikipedia article (about 2,000), each a hand-quality card (Garett, 2026-12-10, after "why is Waluigi not available?"). Plan: `docs/briefs/battle-roster-v2.md`.
Next action: Garett plays Battle Sim version 2 with the crew and reports cards that read wrong.
Waiting: crew game night (Garett)
Also waiting: crew game night for NBA Salaries and NBA Fantasy (Garett). Earlier history (movie versions 1-4, NBA landing): `_archive/now-history.md`.
Hub name (Garett, 2026-12-07): **Code Monkey Arcade**, a joke on the crew using him as their AI game-making monkey. Home-screen label "Code Monkey" on every page, monkey-with-headset icon; the movie game keeps the name Rotten Roulette, page titles read "<game> - Code Monkey Arcade". Repo and URL unchanged. New variants follow the same title and label pattern.
The crew has played the movie game and given feedback (Garett, 2026-12-03); versions 2-4 and the NBA variants are that feedback.
After game night: Garett plays NBA Salaries and NBA Fantasy with the crew from the game switcher at https://gmedlin.github.io/rotten-roulette/ and brings back their feedback.
NBA row parked 2026-12-09 (Garett's call). To resume after game night, add this line back: `Registry: rotten-roulette/version-1`

## NBA Salary variant (worktree session nba-salary)

Brief: `docs/briefs/nba-salary.md`
Status: live 2026-12-03 at https://gmedlin.github.io/rotten-roulette/salary.html (NBA Salaries version 1).
Data: Basketball-Reference team-season pages, 1990-91 to 2025-26 (1,128 pages, cached in `build/cache/nba/`); 956-1,203 players per decade, at least 169 at each position, 0.27 MB. The 1980s are out (3 of ~500 rostered players had a salary in 1980-81 and 1981-82). Spot checks match: Jordan $33.14M 1997-98, Ewing $20.5M 1997-98, Garnett $28M 2003-04, Kobe $30.45M 2013-14, Curry $59.6M and LeBron $52.6M 2025-26. Basketball-Reference blocks past 20 requests a minute; the build runs at one page every 4.5s and stops on the first 429.
Checked: 21 tests (8 salary); a 2-player, 2-round match played at 390px on real data (setup from a share link, search and position filter, swap toast, reveal, bust, all-bust round, final scoreboard, reload mid-match), no console errors.
Dice target: 5 x a salary between the decade's 70th and 95th percentile (the brief's 30th-80th gave $2-15M in the 1990s, five bench contracts).

## NBA Fantasy variant (worktree session nba-fantasy)

Brief: `docs/briefs/nba-fantasy.md`
Status: live 2026-12-03 at https://gmedlin.github.io/rotten-roulette/fantasy.html, deploy green and a full 2-player 2-round match played on the live page at 390px. Data: Basketball-Reference tables via the sumitrodatta/bball-reference-datasets CSVs (scraping B-Ref directly hit its hour-long rate-limit lock), 1950-51 to 2025-26, 8,777 player lines in 220 team-decades, 170 spinnable. Cap $100/$120/$150 (default $120), price = PRA + PRA^2/100, $14 held back per open slot so every spin has a legal pick (no-dead-end test: 25k+ drafts, all fill orders). 9 fantasy tests; a 2-player 2-round match played headless at 390px with no console errors.
Open: the same person can land twice in a lineup as two different team-decade lines at two positions (allowed to keep the no-dead-end guarantee; rare). Wilt's 1960s lines ($93-$126) never fit any cap.

## Battle Sim variant (worktree session battle-sim)

Brief: `docs/briefs/battle-sim.md` (two fable-advisor passes before any code: the first draft's math made 62% of matchups 90/10 or worse; retuned, now 13%).
Status: live 2026-12-09 at https://gmedlin.github.io/rotten-roulette/battle.html (main 942a909, deploy green; the same quick fight and 3-player 2-round match replayed on the live page at 390px with no console errors). Next: Garett plays it with the crew. 119 hand-authored fighters (8 joke picks), five stats, 22 matchup tags. Crew Battle: bracket shown first, snake draft on one phone, relay crew battles (winner stays on, +20% HP), champion 1 point or 2 if flawless, draft order rotates each round. Quick Fight: any two fighters, odds shown after. Links carry `v=1` plus seed, so a quick fight or a whole round replays exactly; older-version links say so.
Checked: 49 tests (16 battle: tuning bands at 4,000 seeds, roster balance, golden fights, bracket 2-8, link tampering); a quick fight and a 3-player 2-round match played headless at 390px (draft, bye, skip and sim-the-rest, reload mid-match, results-link replay, stale link), no console errors, no horizontal scroll.
Version 2 (2026-12-10, Garett: "why is Waluigi not available?"): 1,957 fighters, every game-born character with an English Wikipedia article (plan `docs/briefs/battle-roster-v2.md`). 1,838 new cards written by 21 parallel subagents and checked per batch; 227 candidates skipped with reasons (film/TV/comics/anime origin, species, groups, list pages, duplicates). Crew draft deals from the 300 best-known; a Deep cuts toggle deals from everyone. 62 tests; quick fight (Waluigi vs Wario) and a 3-player deal both ways checked at 390px with no overflow and no console errors.
Stated exception to "touch only your own files": one nav line in index/salary/fantasy.html and one CLAUDE.md bullet, since the variant rule requires the switcher link. The score variant's session adds its own link to battle.html if it lands second.

## Flashy stream A (worktree session flashy-battle)

Status: built 2026-12-13 per `docs/briefs/flashy-v1.md` stream A; merged to main once tests pass (live check below). Arena stage with tag-tinted abstract emblems (elemental colour, else a hue hashed from the id; silhouette from the body tag, else the first tag), 18px segmented HP bars with damage ghost, lower-third announcer caption, log in a closed disclosure. Event choreography at the doc timings (hit, miss, crit, signature banner, KO shatter and slam, TIME, UPSET stinger under 35%), all 22 tag effects, Skip to KO, Sim the rest, tap-stage skip, 1x/2x. Pack-opening draft with rarity by fame rank in the deal's source (top 30 Legend foil, next 70 Headliner, then Star, Featured, Regular). Play-chip bets per crew battle, priced from a 200-seed squad estimate (clamped 0.05-0.95, payout stake x 0.95 / p rounded down), settled at lock inside `settleOnce("battle:<seed>:<i>")`; none on replays or quick fights. Optional speech announcer, off by default. New `site/battle-fx.js`, tests `tests/battle-fx.test.mjs`.
Checked: 80 tests green; frozen-file diff against main empty (SIM_VERSION stays 2). Headless at 390px, no console errors, scrollWidth 390: quick fight (watch, 2x, skip); 3-player crew round with bets (balances matched an independent recompute from the result link: 900 / 1,133 / 950); reload after lock (balances and settled list unchanged); results-link replay (no bet UI, same champion, chips untouched); reduced motion via `set media reduced-motion` (no animations, no particle canvas, pack skipped to the list).
Shared-layer notes for the orchestrator (not edited here): `fx.css` `.fx-floater` centres with `transform: translate(-50%, -50%)`, but the `fx-floater` keyframes replace `transform`, so floaters sit half their size right and down while animating; `chips.js` `day()` uses the UTC date, so the daily top-up rolls over at 6pm CT, not local midnight.

## Video game variant (worktree session video-games)

Brief: `docs/briefs/video-games.md`
Status: version 1 live 2026-12-09 at https://gmedlin.github.io/rotten-roulette/videogames.html (main 16af40e, deploy green). Version 2 (older games, Garett asked 2026-12-09) live: main c519b03 deployed green, live page shows "Video Games version 2" and serves the 1.03 MB data file. Plan reviewed by fable-advisor before code; all 8 changes adopted.
Version 2 data: pre-2015 games score from English Wikipedia's reviews box (Metacritic, else GameRankings), the rest from Wikidata (OpenCritic Top Critic Average, else Metacritic); highest platform score wins. 12,843 games, 1.03 MB; before 2010 4,212 (was 284). 26 spinnable platforms incl. PS1, N64, SNES, Game Boy, Genesis, Dreamcast; 239 developers, 109 publishers, 133 franchises. Era chips Any/1990/2000/2010/2020. Retro spot checks match published scores (Ocarina 99, Halo 97, RE4 96, GoldenEye 96, MGS 94, FF7 92, Super Mario World 92, Chrono Trigger 92).
Checked: 61 tests (12 video games); version 1: a 2-player 2-round match at 390px (search, reveal, reload mid-match, all-bust, champion pick, share and tampered links); version 2: a 1990+ Zelda round at 390px with classic Zeldas scored, era row on one line, no console errors, no horizontal scroll.
Open: games before 1990 stay thin (60), since the aggregators began in the late 1990s; Saturn and NES fall under the 100-game platform floor.

## Flashy stream C (worktree session flashy-dfs)

Status: Cap Clash live 2026-12-13 at https://gmedlin.github.io/rotten-roulette/capclash.html (main 6670ba6 plus fix c5267f6; deployed green in run for b781441) (salary-cap builder, pass-one-phone hand-off, chip pot settled at lock, 16-checkpoint broadcast with Skip and 2x, final horn, box scores, slate and replay links).
Checked: `node --test tests/*.test.mjs` green (11 Cap Clash tests: fillable slates, mispricing bounds, lineup rules, night determinism, golden nights, payouts, settle-once, link tamper); agent-browser at 390px: 3-player slate and builds, reload after lock (no double pay), tip-off at 1x, 2x and Skip, tap-to-skip, 4-player 60/30/10 settlement under reduced motion, box scores pause, replay link (no pay), stale and tampered links; no console errors, scrollWidth 390 (and 320 at 320px).
Open: FP per game is hidden in the builder (plan's rule) though the design doc showed it with a Value sort; say the word to show it.

## Flashy stream B (worktree session flashy-reveals)

Status: built and merged (plan `docs/briefs/flashy-v1.md` stream B). New `site/reveal.js` gives Movies, NBA Salaries, NBA Fantasy and Video Games one reveal: per-card count-up with neutral colour until lock, target meter (line at 80%, coral bust crack, cyan overflow, "Score to beat" for Fantasy), BUST stamp, dead-on stinger (+2 only when the match awards it), Skip all, tap-to-skip, 1x/2x, collapsed finished hands, 300ms reorder into standings, champion fan (Movies/VG: every title played this match; Salaries/Fantasy: "Final round lineup") with corner confetti.
Checked: suite green (97 after rebasing on A and C; 6 new in `tests/reveal.test.mjs`; the Fantasy reload tests now press Skip). agent-browser at 390px on all four pages: a 2-player round to the reveal (count-up, dead on, bust, all-bust, skip, 2x) and a 2-round match to the champion; reduced motion; battle.html and capclash.html still render. No console errors, scrollWidth 390 throughout.
Open: shared-layer note for the orchestrator: `fx.countUp` ticks on every value change rather than the doc's six ticks (reveal passes `tick: false` and schedules its own).

## Later (feedback-driven)

- Salary game: add NFL, MLB, NHL once the NBA version has been played (Garett chose NBA first, 2026-12-03).
- Match tiebreaker: a tied match offers the union of the tied players' films (20 buttons for 2 players x 5 films x 2 rounds).

- ~~Video game variant~~ DONE 2026-12-09: see the Video game variant section.
- ~~Video game battle simulator~~ DONE 2026-12-09: see the Battle Sim variant section.
- [NEEDS PLAN] Live rooms: every phone joins the same game and sees everyone's hands at reveal (Garett asked for this or pass-the-phone; pass-the-phone shipped first). Needs shared state, so a small backend or hosted store, which changes the "no server" safety story.
- "Seen it" list so the pick is something the group hasn't watched.
- Streaming-service filter (needs a JustWatch-style source).
- Refresh the Wikidata snapshot on a schedule.
