# rotten-roulette - tasks

## Now

Goal: land the two NBA variants (Salary, Fantasy) that came out of the crew's feedback, then play them with the crew.
Hub name (Garett, 2026-12-07): **Code Monkey Arcade**, a joke on the crew using him as their AI game-making monkey. Home-screen label "Code Monkey" on every page, monkey-with-headset icon; the movie game keeps the name Rotten Roulette, page titles read "<game> - Code Monkey Arcade". Repo and URL unchanged. New variants follow the same title and label pattern.
The crew has played the movie game and given feedback (Garett, 2026-12-03); versions 2-4 and the NBA variants are that feedback.
Live 2026-12-01 at https://gmedlin.github.io/rotten-roulette/ (public repo GMedlin/rotten-roulette, Garett approved public): 11,253 films (documentaries excluded), 10 tests passing in CI before each deploy. Shared link, call, reveal and spins on all three modes checked headless at 390px against the live site.
Version 2 (2026-12-01, Garett's feedback): sum-based Price Is Right rounds replace the 3-film spin. Full filmography to pick from, exact target total plus a dice roll, films per guy 1-10 or "any", Price Is Right toggle, pass-the-phone players, winner picks the movie from their hand. 11 tests; three-player and shared-link rounds played headless at 390px.
Version 3 (2026-12-01, Garett: "Hayao Miyazaki didn't work"): the fetch only took Wikidata items typed plain "film", so every animated and anime film was missing; now 11,764 films incl. Miyazaki and Pixar. Name box is a custom autocomplete (partial, accent-blind, any word; iOS ignores datalist). Footer shows the version so a home-screen copy can be checked.
Version 4 (2026-12-03, Garett): gender-neutral wording ("films per player") and Rounds 1-10 for a match with a scoreboard (round win 1 point, dead on 2), saved across reloads; the champion picks from every film they played. 13 tests; a 2-player 2-round match played in the browser.
NBA variants (2026-12-03): two background sessions, each in its own worktree, briefs in `docs/briefs/`. Each updates only its own section below.
Both NBA variants landed (checked 2026-12-08): main 89f56f0 deployed green, salary.html and fantasy.html return 200 with Code Monkey Arcade titles, every page's switcher links all three games, 33 tests pass locally. The nba-fantasy and nba-salary worktrees are removed (branches kept).
Next action: Garett plays NBA Salaries and NBA Fantasy with the crew from the game switcher at https://gmedlin.github.io/rotten-roulette/ and brings back their feedback.
Waiting: crew game night (Garett)
Parked 2026-12-09 (Garett's call). To resume after game night, add this line back: `Registry: rotten-roulette/version-1`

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
Stated exception to "touch only your own files": one nav line in index/salary/fantasy.html and one CLAUDE.md bullet, since the variant rule requires the switcher link. The score variant's session adds its own link to battle.html if it lands second.

## Video game variant (worktree session video-games)

Brief: `docs/briefs/video-games.md`
Status: version 1 live 2026-12-09 at https://gmedlin.github.io/rotten-roulette/videogames.html (main 16af40e, deploy green). Version 2 (older games, Garett asked 2026-12-09) live: main c519b03 deployed green, live page shows "Video Games version 2" and serves the 1.03 MB data file. Plan reviewed by fable-advisor before code; all 8 changes adopted.
Version 2 data: pre-2015 games score from English Wikipedia's reviews box (Metacritic, else GameRankings), the rest from Wikidata (OpenCritic Top Critic Average, else Metacritic); highest platform score wins. 12,843 games, 1.03 MB; before 2010 4,212 (was 284). 26 spinnable platforms incl. PS1, N64, SNES, Game Boy, Genesis, Dreamcast; 239 developers, 109 publishers, 133 franchises. Era chips Any/1990/2000/2010/2020. Retro spot checks match published scores (Ocarina 99, Halo 97, RE4 96, GoldenEye 96, MGS 94, FF7 92, Super Mario World 92, Chrono Trigger 92).
Checked: 61 tests (12 video games); version 1: a 2-player 2-round match at 390px (search, reveal, reload mid-match, all-bust, champion pick, share and tampered links); version 2: a 1990+ Zelda round at 390px with classic Zeldas scored, era row on one line, no console errors, no horizontal scroll.
Open: games before 1990 stay thin (60), since the aggregators began in the late 1990s; Saturn and NES fall under the 100-game platform floor.

## Later (feedback-driven)

- Salary game: add NFL, MLB, NHL once the NBA version has been played (Garett chose NBA first, 2026-12-03).
- Match tiebreaker: a tied match offers the union of the tied players' films (20 buttons for 2 players x 5 films x 2 rounds).

- ~~Video game variant~~ DONE 2026-12-09: see the Video game variant section.
- ~~Video game battle simulator~~ DONE 2026-12-09: see the Battle Sim variant section.
- [NEEDS PLAN] Live rooms: every phone joins the same game and sees everyone's hands at reveal (Garett asked for this or pass-the-phone; pass-the-phone shipped first). Needs shared state, so a small backend or hosted store, which changes the "no server" safety story.
- "Seen it" list so the pick is something the group hasn't watched.
- Streaming-service filter (needs a JustWatch-style source).
- Refresh the Wikidata snapshot on a schedule.
