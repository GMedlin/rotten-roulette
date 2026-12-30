# rotten-roulette - tasks

## Now

Registry: rotten-roulette/version-1
Goal: Neon Nerve crew leaderboard (Garett, 2026-12-24): a Daily Run on one shared course, scores checked by replaying the taps, on a Cloudflare Worker with a database. Earlier plans `docs/briefs/flashy-v1.md`, `docs/briefs/runner-build.md`; history `_archive/now-history.md`.
Next action: tune Neon Nerve version 5 from Garett's next phone run: is the jetpack easy enough, and is iOS leaving taps alone?
Waiting: Garett's and the crew's take on version 5
Until: 2027-01-03
Feedback (Garett, 2026-12-30, on his phone): the jetpack is too hard; fast taps make iOS zoom or show toolbar options; his score does show on the board. Version 5 answers both (`docs/briefs/nerve-zones.md`); Daily Run from 2026-12-31, other modes at once.
Live 2026-12-30: version 4 (PR #21, `40b5cca`, Worker `e9840402`), brief `docs/briefs/nerve-zones.md`. Daily Run and all-time list start over from 2026-12-30. Jetpack tuning lives in `JETS` and `JET_ZONES` in `site/neonnerve-game.js`; changing them needs a new course version.
Feedback (Garett, 2026-12-30): version 3 still feels samey. Measured: on all six days the median gap is 0.96-1.00 s and every obstacle is tap, hold or don't press on one speed curve, so new obstacles never change what the thumb does. Garett chose zones over a daily twist or forks in the road.
Daily Run scores: two players (Garett, Adam) on 2026-12-25 to 12-27, none on 12-28 or 12-29; the server rules accept runs on all of those days.
Old-course scores from 2026-12-25 are kept in the database under day `0-old-2026-12-25`, off both lists.
Feedback (Garett, 2026-12-25): reshuffling the same obstacles still felt the same; the crew should join by typing the code in the shortcut they already have, not a new link.
Live 2026-12-25: Neon Nerve screens reworked after Fable and Codex reviews (Daily Run and Pass the phone tabs, one named runner, clearer board) and version 2 courses.
Live 2026-12-25: Daily Run and crew board (PR #7, #8; server setup and upkeep commands in `docs/briefs/leaderboard.md`); share buttons send the score (PR #6). Not checked on a real iPhone. The Worker has no rate limit.
Feedback (Garett, 2026-12-24): Neon Nerve's tap and hold feel great, no tuning; the crew is enjoying it and was sending score screenshots. NBA Salaries and NBA Fantasy have been fine.
Live 2026-12-13: Neon Nerve (`6e062c9`, verified: 127 tests, two-player run with crash, results and share link at 390x844, link run at 390x430, home and seven pages live with no console errors); streams A, B, C; arcade home screen (Movies at `movies.html`, one 52px top bar); name-only Battle Sim search (works on Garett's phone).
Live 2026-12-24: the reveal bar reaches the target marker on an exact hit in Movies, Video Games, NBA Salaries and NBA Fantasy (PR #3, `9e13f24`; exact-200 Movies round replayed on the live page). `tests/pages.test.mjs` checks every page's viewport tag and title (PR #2, `2b787ea`).
Open: crew feedback on Battle Sim version 2.
Hub name: **Code Monkey Arcade**; page titles "<game> - Code Monkey Arcade", home-screen label "Code Monkey".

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

## Neon Nerve (worktree session neonnerve)

Status: built and merged 2026-12-13 (brief `docs/briefs/runner-build.md`, design `docs/briefs/runner-design.md`). Tap/hold band retuned per the brief: held gravity 6, 30-tick boost window; bridge takes 0-18 boosted ticks (150ms), tower and gap need 27+ (225ms), tower top (131u) sits above the bridge's safe ceiling so no hold clears both; minimum centre gap 120 ticks past 1,000m; speed ramps to 720u/s at 2,800m. Main's top bar adopted (sun icon), home tile badge New.
Checked: suite green (29 Neon Nerve tests, incl. 1,000 seeds x 500 encounters x 7 schedules: 0 deaths, 0 buffered jumps, every recommended spark collected; negative controls fail); one-off exhaustive window check, every encounter tick 240-9,000: 11,170,275 combinations, 0 failures. agent-browser at 390x844 and 390x430: 2 players through countdown, run, crash ticket, flag pass (NEW LEAD), round results, 3-round match to tied co-champions; reloads on results, mid-run (interrupted run recorded once) and after the final crash (no second point); share link on a clean profile replays the same crash tick (1,762); reduced motion (no shake, slow parallax); Space and Arrow Up jump, never click a focused Ready or Pause, never scroll; pause holds the tick and shows on the ticket; no console errors, scrollWidth 390.
Open: needs Garett's thumb on a real phone: tap durations against the 150ms bridge ceiling and 225ms tower floor, the hold feel, and frame pacing at 90/120Hz.

## Later (feedback-driven)

- Salary game: add NFL, MLB, NHL once the NBA version has been played (Garett chose NBA first, 2026-12-03).
- Match tiebreaker: a tied match offers the union of the tied players' films (20 buttons for 2 players x 5 films x 2 rounds).

- ~~Video game variant~~ DONE 2026-12-09: see the Video game variant section.
- ~~Video game battle simulator~~ DONE 2026-12-09: see the Battle Sim variant section.
- [NEEDS PLAN] Live rooms: every phone joins the same game and sees everyone's hands at reveal (Garett asked for this or pass-the-phone; pass-the-phone shipped first). Needs shared state, so a small backend or hosted store, which changes the "no server" safety story.
- "Seen it" list so the pick is something the group hasn't watched.
- Streaming-service filter (needs a JustWatch-style source).
- Refresh the Wikidata snapshot on a schedule.
