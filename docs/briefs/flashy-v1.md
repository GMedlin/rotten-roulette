# Flashy update - plan

Garett, 2026-12-13: "Yes to all" to making the games much more visually entertaining (Battle Sim arena, tag effects, broadcast pacing, upset stinger, pack-opening draft, announcer, slot-machine reveals, sound, champion screen) plus "our own version of DraftKings" with play chips and Battle Sim betting. Visual design language: `docs/briefs/flashy-design.md` (Codex `gpt-6.3-astra`, the authority on look, motion and sound). Plan reviewed by fable-advisor; all of its findings are folded in below. Built in three parallel worktree sessions.

## Ground rules (every stream)

- Static site, no dependencies, no build step. No images or likenesses of real characters, players, leagues, teams or brands: fighter visuals are generated from tags with CSS/SVG/canvas. No DraftKings name, logo, colours or wording. Play chips have no cash value and the pages say so.
- Phone first: 390px, no horizontal scroll. Performance rule (checkable, unlike "60fps"): animate transform and opacity only, one shared canvas (`fx.js` `emit`), at most 60 live particles, never animate blur or box-shadow radius.
- Reduced motion: every effect has a fallback (design doc section 2, "Reduced motion"). Playback never awaits `animationend`; every wait goes through `fx.js` `wait(ms)`.
- Skip and speed: every playback sequence has a visible Skip button (and tap on empty stage) calling `fx.skip()` then `fx.endSkip()` after rendering the end state once; 1x/2x via `fx.setSpeed`. `fx.skip()` also cancels speech and sound.
- Results first, playback second: outcomes (and chip settlements) are computed and committed before any animation; playback only reveals them. A reload mid-playback must not re-roll or re-pay.
- Determinism: nothing visual touches a game's seeded RNG (visual jitter uses `Math.random`). `site/battle-game.js` and `site/battle-roster.json` are not changed, so `SIM_VERSION` stays 2.
- Frozen shared layer: `site/fx.js`, `site/fx.css`, `site/chips.js` are not edited by streams. A stream needing a new helper writes it in its own file (e.g. `site/battle-fx.js`). Found a real bug in the shared layer: stop and report it in TASKS.md; the orchestrator fixes it on main.
- Names: fx keyframes and classes are `fx-*`; wallet UI classes `wallet-*`; storage keys `rr.*` (`rr.chips`, `rr.muted`, `rr.speed`, `rr.players`). `style.css` already has `.chip`, `.chips` and `@keyframes pop`: do not reuse those names for new things.
- Tests: `node --test tests/*.test.mjs` green. Pure logic gets tests.
- Headless check (the named tool): serve with `cd site && python3 -m http.server <port> --bind 127.0.0.1` (pick a free port per stream: A 8771, B 8772, C 8773), then `agent-browser set viewport 390 844`, `agent-browser open http://127.0.0.1:<port>/<page>.html`, drive it with `click`/`type`/`eval`, and after each flow `agent-browser errors` (must be empty), `agent-browser eval "document.documentElement.scrollWidth"` (must be 390), `agent-browser screenshot <file>`; look at the screenshots before calling a flow done. `agent-browser skills get core` documents the commands.
- Commits: plain messages, no attribution lines, regular hyphens only.

## Shared layer (on main, done by the orchestrator)

- `site/fx.js`: `wait`, `skip`, `endSkip`, `isSkipping`, `getSpeed`, `setSpeed`, `reducedMotion`, `sound.play(name)` (flip, tick, lock, bust, win, crit, ko, sig, coin, whoosh, hit), `sound.muted`, `mountMuteToggle`, `shake(el, strength)`, `flash(el, color, alpha)`, `floater(container, text, {tone, x, y})`, `banner(text, {tone, ms})`, `countUp(el, to, {from, ms, format, tick, onTick})`, `emit(particles)`, `confetti({x, y, count, colors})`, `MAX_PARTICLES`.
- `site/fx.css`: the design doc's tokens (`:root`), common chrome (marquee game switcher, `.big`, focus ring), `fx-*` keyframes and wrappers (`.fx-stage`, `.fx-shake`, `.fx-flash`, `.fx-number`, `.fx-foil`, `.fx-flip-shell`/`.fx-flip-inner`, `.fx-stinger`, `.fx-count`, `.fx-pop`, `.fx-mute`), reduced-motion block. Linked on every page after `style.css`.
- `site/chips.js`: `createWallets({ storage, now })` returns per-player wallets keyed by folded name: `balance(name)`, `ledger(name)`, `stake(name, n, memo)` (false rather than negative), `payout(name, n, memo)`, `settleOnce(id, fn)` (a night, bet or pot pays once, across reloads), `affordableFee(names, fee)` (capped by the poorest entrant, zero allowed), `reset(name)`. A new name mints 1,000 chips; a wallet under 500 is topped up to 500 once per calendar day. Play money: minting by typing a new name is accepted. Tests in `tests/chips.test.mjs`.
- Every page: mute button `#mute` in the masthead, the Cap Clash nav link, and a stub `site/capclash.html`.

## Stream A - Battle Sim arena (worktree `flashy-battle`, branch `flashy-battle`)

Files: `site/battle.html`, `site/battle.js`, `site/battle.css`, new `site/battle-fx.js` (and its tests if it holds pure logic). Read design doc sections 2, 3 and 4.

1. Arena (doc section 3): stage, emblems, segmented HP bar with damage ghost. Emblem colour: first elemental tag; 62% of fighters have no elemental tag and 65% no body tag, so fall back to a hue from a hash of the fighter id and a glyph from the first tag of any kind.
2. Event choreography with the doc's timings (hit 300ms, miss 260ms, crit 480ms, sig 980ms freeze plus move-name stinger, KO 900ms slow-mo and shatter, UPSET stinger when the winner's pre-fight odds were under 35%). Time budget: mean about 700ms per event; a typical crew round is about 71 events, the worst sampled 119, so 2x speed and Skip matter. Skip at bout and at round level.
3. All 22 tag effects from the doc's tag table, through `fx.emit` or CSS, within the 60-particle cap.
4. Pack-opening draft (doc section 4). Rarity by fame rank within the dealt pool's source, not by raw fame (fame >= 80 matches 2 of 1,957 fighters): top 30 by fame foil, next 70 rare rim, then the doc's lower tiers.
5. Announcer: `speechSynthesis` callouts, off by default, toggle in setup; Skip cancels speech.
6. Betting (doc "Play-chip intermission"): per battle, not per bout (a round runs up to 15 bouts at 2-6 players, 51 at 8x5). Before each battle, each player may stake on a side or tap "No bets". Price from `odds(...)`/`crewBattle` already exported by `battle-game.js`, clamp p to 0.05-0.95, payout = stake x 0.95 / p (rounded down). Stake is debited and the payout credited the moment bets lock, from the precomputed result, inside `settleOnce(<round seed>:<battle index>)`; the animation only reveals it. No betting when `state.replay` is true (a share link's seed is in the URL, so the winner is knowable). Quick Fight: no betting.
7. Merge check, in addition to tests and the headless run: `git diff --exit-code main -- site/battle-game.js site/battle-roster.json site/fx.js site/fx.css site/chips.js` prints nothing.

Headless flows: quick fight (watch, skip, 2x), a 3-player crew round with bets (balances move by the right amounts, reload mid-round does not pay twice), reduced motion (`agent-browser eval` cannot set it; use `agent-browser set media prefers-reduced-motion reduce` if offered, else check the CSS rules exist), a results-link replay (no bet UI).

## Stream B - reveals and celebrations across the score games (worktree `flashy-reveals`, branch `flashy-reveals`)

Files: `site/app.js`, `site/style.css`, `site/index.html`, `site/salary.js`, `site/salary.css`, `site/salary.html`, `site/fantasy.js`, `site/fantasy.css`, `site/fantasy.html`, `site/videogames.js`, `site/videogames.css`, `site/videogames.html`. Stated exception to the variant rule: Garett asked for a cross-game visual pass. Pure logic files (`game.js`, `salary-game.js`, `fantasy-game.js`, `videogames-game.js`) are not touched. Read design doc sections 1, 2 and 5.

1. Reveal (doc section 5): slot-machine count-up per card with `fx.countUp`, target meter filling toward the target line, bust (coral crack, `bust`), dead on (gold stinger, `win`, confetti). Each game keeps its own scoring contract (Tomatometer, critic score, salary, fantasy price); one shared presentation.
2. The four reveal loops have no skip today (`app.js` around lines 326-332 and the siblings in the other three): add Skip and 1x/2x to each.
3. Champion screen: confetti, the winner's hand fanned like a poker reveal, scoreboard bump.
4. `style.css` is loaded by `battle.html` and `capclash.html` too: keep changes there compatible (new rules scoped to the score pages' own markup), and check battle.html and capclash.html still render at 390px before merging.

Headless flows per game: a 2-player round to the reveal (count-up, bust or dead on, skip, 2x), a 2-round match to the champion screen, no console errors, scrollWidth 390.

## Stream C - Cap Clash, salary-cap daily fantasy (worktree `flashy-dfs`, branch `flashy-dfs`)

Files: `site/capclash.html` (replace the stub, keep its nav and mute markup), `site/capclash.js` (UI), `site/capclash-game.js` (pure logic, every random call takes an explicit seed), `site/capclash.css`, `tests/capclash.test.mjs`, and a CLAUDE.md bullet under "Game variants". Read design doc section 7 (name, identity, builder, tip-off broadcast, leaderboard movement, final horn) and sections 2 and 6. Do not edit `fantasy-game.js`: copy `gamma` and `normal` from it.

Data: `site/nba-stats.json`, `teams[].l` rows are `[playerIdx, posIdx, games, pts, reb, ast, avail]` per team-decade (`avail` = share of team games played). There is no steals, blocks or minutes, so fantasy points per game = pts + 1.25 reb + 1.5 ast.

Game design (fable-advisor, measured on this data):

- The skill: salary is shown, the stat line is hidden until tip-off (as `fantasy.js` already hides it). Each player's salary is mispriced by a seeded factor of 0.80-1.20 around $200 per fantasy point per game, rounded to $100, floor $3,000. Knowing who is underrated is the skill. Without the mispricing every cap-spending lineup has the same expected score (measured: 300 lineups, spread 0.9%), and the seed picks the winner.
- The night: each player's fantasy total is drawn around their average with gamma variance (shapes 8/6/4 by tier, as `fantasy-game.js`), times a seeded night factor: 12% hot x1.35, 12% cold x0.65, otherwise x1. Draw the final line first, then split it into quarters from the same per-player stream for the broadcast. No absences (ignore `avail` for the night).
- Slate: 8 teams x each team's top 10 by fantasy points = 80 players. Only teams whose top 10 cover all five positions qualify. $50,000 cap; slots PG, SG, SF, PF, C, G (PG/SG), F (SF/PF), UTIL. One line per person per lineup (a person can appear for two teams in a decade).
- Eras: 1980s-2020s plus All-time by default; 1960s and 1970s behind a Deep cuts toggle; no 1950s.
- Chips: entry fee chosen at setup, actual fee = `affordableFee(names, fee)`; winner takes the pot (top-3 split 60/30/10 with 4+ players). Settled once via `settleOnce("capclash:" + seed + ":" + lineupsHash)` the moment lineups lock and the night is computed; tip-off only reveals it. A share-link replay never pays.
- Pass-one-phone privacy and the tip-off broadcast as in the design doc (quarter checkpoints, leaderboard re-sort animation, final horn), with Skip and 1x/2x.
- Share link carries seed, era, lineups, `data.built` and a `NIGHT_VERSION`; a mismatch shows the stale-link message. Golden tests pin a few nights so a formula change fails until `NIGHT_VERSION` is bumped.

Tests: slate always fillable under the cap, mispricing bounds, night determinism, golden nights, link round-trip and tamper rejection, fee and pot arithmetic.

Headless flows: a 3-player slate, lineup build with the cap and slot rules, tip-off with skip and 2x, chip balances after settlement, reload after lock (no double pay), share-link replay (no pay).

## Order and merge

1. Orchestrator (done): design doc, Fable review, shared layer plus base page wiring on main, pushed.
2. Streams A, B and C in parallel worktree sessions from that commit. Each merges to main when its checks pass: `git pull --rebase` on main first, re-run tests, merge, push; the Pages deploy runs the tests too. Then confirm the live page.
3. After the last merge, the orchestrator (or the last stream to merge) replays all six pages at 390px on the live site with no console errors and no horizontal scroll, and updates TASKS.md.
