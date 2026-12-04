# rotten-roulette - tasks

## Now

Goal: land the two NBA variants (Salary, Fantasy) that came out of the crew's feedback, then play them with the crew.
The crew has played the movie game and given feedback (Garett, 2026-12-03); versions 2-4 and the NBA variants are that feedback.
Live 2026-12-01 at https://gmedlin.github.io/rotten-roulette/ (public repo GMedlin/rotten-roulette, Garett approved public): 11,253 films (documentaries excluded), 10 tests passing in CI before each deploy. Shared link, call, reveal and spins on all three modes checked headless at 390px against the live site.
Version 2 (2026-12-01, Garett's feedback): sum-based Price Is Right rounds replace the 3-film spin. Full filmography to pick from, exact target total plus a dice roll, films per guy 1-10 or "any", Price Is Right toggle, pass-the-phone players, winner picks the movie from their hand. 11 tests; three-player and shared-link rounds played headless at 390px.
Version 3 (2026-12-01, Garett: "Hayao Miyazaki didn't work"): the fetch only took Wikidata items typed plain "film", so every animated and anime film was missing; now 11,764 films incl. Miyazaki and Pixar. Name box is a custom autocomplete (partial, accent-blind, any word; iOS ignores datalist). Footer shows the version so a home-screen copy can be checked.
Version 4 (2026-12-03, Garett): gender-neutral wording ("films per player") and Rounds 1-10 for a match with a scoreboard (round win 1 point, dead on 2), saved across reloads; the champion picks from every film they played. 13 tests; a 2-player 2-round match played in the browser.
NBA variants (2026-12-03): two background sessions, each in its own worktree, briefs in `docs/briefs/`. Each updates only its own section below.
Next action: the nba-fantasy and nba-salary sessions each push to main and confirm the deploy (status in their sections below); then Garett plays both NBA games with the crew from the game switcher.
Registry: rotten-roulette/version-1

## NBA Salary variant (worktree session nba-salary)

Brief: `docs/briefs/nba-salary.md`
Status: launched 2026-12-03

## NBA Fantasy variant (worktree session nba-fantasy)

Brief: `docs/briefs/nba-fantasy.md`
Status: live 2026-12-03 at https://gmedlin.github.io/rotten-roulette/fantasy.html, deploy green and a full 2-player 2-round match played on the live page at 390px. Data: Basketball-Reference tables via the sumitrodatta/bball-reference-datasets CSVs (scraping B-Ref directly hit its hour-long rate-limit lock), 1950-51 to 2025-26, 8,777 player lines in 220 team-decades, 170 spinnable. Cap $100/$120/$150 (default $120), price = PRA + PRA^2/100, $14 held back per open slot so every spin has a legal pick (no-dead-end test: 25k+ drafts, all fill orders). 9 fantasy tests; a 2-player 2-round match played headless at 390px with no console errors.
Open: the same person can land twice in a lineup as two different team-decade lines at two positions (allowed to keep the no-dead-end guarantee; rare). Wilt's 1960s lines ($93-$126) never fit any cap.

## Later (feedback-driven)

- Salary game: add NFL, MLB, NHL once the NBA version has been played (Garett chose NBA first, 2026-12-03).
- Match tiebreaker: a tied match offers the union of the tied players' films (20 buttons for 2 players x 5 films x 2 rounds).

- [NEEDS PLAN] Live rooms: every phone joins the same game and sees everyone's hands at reveal (Garett asked for this or pass-the-phone; pass-the-phone shipped first). Needs shared state, so a small backend or hosted store, which changes the "no server" safety story.
- "Seen it" list so the pick is something the group hasn't watched.
- Streaming-service filter (needs a JustWatch-style source).
- Refresh the Wikidata snapshot on a schedule.
