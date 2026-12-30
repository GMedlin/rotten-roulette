# Now-block history (moved verbatim from TASKS.md, 2026-12-10)

Live 2026-12-01 at https://gmedlin.github.io/rotten-roulette/ (public repo GMedlin/rotten-roulette, Garett approved public): 11,253 films (documentaries excluded), 10 tests passing in CI before each deploy. Shared link, call, reveal and spins on all three modes checked headless at 390px against the live site.
Version 2 (2026-12-01, Garett's feedback): sum-based Price Is Right rounds replace the 3-film spin. Full filmography to pick from, exact target total plus a dice roll, films per guy 1-10 or "any", Price Is Right toggle, pass-the-phone players, winner picks the movie from their hand. 11 tests; three-player and shared-link rounds played headless at 390px.
Version 3 (2026-12-01, Garett: "Hayao Miyazaki didn't work"): the fetch only took Wikidata items typed plain "film", so every animated and anime film was missing; now 11,764 films incl. Miyazaki and Pixar. Name box is a custom autocomplete (partial, accent-blind, any word; iOS ignores datalist). Footer shows the version so a home-screen copy can be checked.
Version 4 (2026-12-03, Garett): gender-neutral wording ("films per player") and Rounds 1-10 for a match with a scoreboard (round win 1 point, dead on 2), saved across reloads; the champion picks from every film they played. 13 tests; a 2-player 2-round match played in the browser.
NBA variants (2026-12-03): two background sessions, each in its own worktree, briefs in `docs/briefs/`. Each updates only its own section below.
Both NBA variants landed (checked 2026-12-08): main 89f56f0 deployed green, salary.html and fantasy.html return 200 with Code Monkey Arcade titles, every page's switcher links all three games, 33 tests pass locally. The nba-fantasy and nba-salary worktrees are removed (branches kept).

## Now block as of 2026-12-13 (archived verbatim)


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

## Moved 2026-12-30

Daily Run scores: two players (Garett, Adam) on 2026-12-25 to 12-27, none on 12-28 or 12-29; the server rules accept runs on all of those days.
Old-course scores from 2026-12-25 are kept in the database under day `0-old-2026-12-25`, off both lists.
Feedback (Garett, 2026-12-25): reshuffling the same obstacles still felt the same; the crew should join by typing the code in the shortcut they already have, not a new link.
Live 2026-12-25: Neon Nerve screens reworked after Fable and Codex reviews (Daily Run and Pass the phone tabs, one named runner, clearer board) and version 2 courses.
