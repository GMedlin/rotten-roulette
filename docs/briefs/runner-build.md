# Neon Nerve - build brief

Garett, 2026-12-13: "create a visually stunning auto-runner with codex"; chose neon synthwave, same-seed crew challenge, one-tap jump (tap, hold for higher). Design: `docs/briefs/runner-design.md` (Codex `gpt-6.3-astra`), the authority on look, feel, physics and course generation. This brief adds fable-advisor's review, which re-computed the doc's numbers (jump table, golden ticks, 5,018,625-combination window check, 400 seeds x 501 obstacles x 7 input schedules: 0 deaths). **Where this brief and the design doc differ, this brief wins.** Garett approved the build; build it end to end without asking.

## Files and exceptions

- Own files: `site/neonnerve.html`, `site/neonnerve.js`, `site/neonnerve-game.js` (pure, deterministic, no DOM), `site/neonnerve.css`, `tests/neonnerve.test.mjs`. Replace the stub `site/neonnerve.html` but keep its nav and mute markup.
- Stated exceptions: the game draws on its own canvas (the arcade's "one shared canvas" rule is for effects; confetti still uses `fx.emit`). The nav link on the other six pages and the CLAUDE.md bullet are already on main (orchestrator). `site/fx.js`, `site/fx.css`, `site/chips.js` are frozen. No chips in Neon Nerve (design doc scoring contract).
- The design doc's own file reference reads `neon-nerve.md`; the file is `docs/briefs/runner-design.md`.

## Changes to the design doc

1. **Retune the tap/hold band (biggest risk).** At the ideal press the Low Bridge kills any hold of 15 ticks (125ms) or more at every speed; in Fable's player model it causes 79-97% of deaths, and a median tap of 130ms instead of 70ms drops the median run from 1,342m to 211m (the first bridge). The tower and gap never actually need a hold. Retune constants and obstacle heights so that the bridge's guaranteed hold window reaches at least 18 ticks (150ms), the tower's minimum hold sits above the bridge's maximum, and the tower genuinely needs a hold. Re-run the exhaustive window check after retuning. Add a test that no single hold duration clears both the bridge and the tower at the same press offset.
2. **Pause offset bug.** `inputTick(eventMs, t0)` ignores `pausedMs` while `advanceTo` subtracts it, so after a pause every tap lands late. Use `inputTick(eventMs, startMs + pausedMs)`; add a pause/resume test.
3. **Gap boundary.** "Boundary x is supported" (inclusive); state it in the code and pin it with a golden test (press `T - 47`, 20-tick hold lands exactly on the far edge and survives).
4. **Golden seeds.** Add a second golden seed with nonzero low bits so `introExtra` is pinned. State whether the crash tick counts completed steps (use 0-based completed steps) and where `metres` is sampled in `nextPattern`.
5. **Pause fairness.** One manual pause per run. Auto-pause only on page hidden, orientation change or a stall. On pause, synthesise a release at the pause tick. Show the pause count on the crash ticket.
6. **Ties.** Exact ties are common (same obstacle face, same tick). Ties share the point, as the scoring contract says; no tiebreak.
7. **Run length.** Keep ramping speed 15u/s per 100m past 1,200m up to about 720u/s (clearability holds; Fable checked). Unbounded expert runs otherwise last 5+ minutes. Ignore input for 600ms after a crash so a mashing thumb cannot press the next button unseen. Default Rounds to 3.
8. **Performance.** Render every rAF (drop the 60fps timestamp cap; it renders 45fps on a 90Hz phone). No `shadowBlur`, no per-frame gradients. Draw the distance on the canvas or show whole metres (no DOM write per frame). Build skyline caches at device resolution, not one pixel per world unit.
9. **Cut from version 1** (rebuild only on an observed need): snapshot rollback, the 4-tick crash hold and event dedupe (clamp a late input edge to the current tick instead; delete the late-edge rollback test); the bass beat; the landscape layout (letterbox the portrait stage); adaptive quality degrade.

## Checks (the build session has no real phone)

- Debug hook: `window.__nn.runEdges(edges)` steps the sim synchronously from the current seed with the given input edges (`[{ tick, down: true|false }]`) and returns `{ crashTick, metres }`; also used by tests through the pure module.
- Clearability test: production `step()` over 1,000 seeds x 500 encounters with seven input schedules (recommended press, the four window extremes, random in-window, alternating extremes): 0 deaths, 0 buffered jumps. Negative controls must fail: exclusive gap boundary, a hold past the bridge window under the bridge, a minimum tap at a tower.
- `node --test tests/*.test.mjs` green.
- Headless with `agent-browser` (serve `cd site && python3 -m http.server 8774 --bind 127.0.0.1`; `agent-browser skills get core` documents commands), at 390x844 and again at 390x430 (keyboard height):
  - two players through countdown, run (drive with `__nn.runEdges` or real key events), crash ticket, gold flag at the leader's distance, round results, match scoreboard
  - reload mid-run and after the final crash: no second point, no lost result
  - share link on a clean profile replays the same course (same crash tick for the same edges)
  - reduced motion (`agent-browser set media prefers-reduced-motion reduce` if offered): no shake, slower parallax
  - at 390x430 the name input stays visible with the keyboard up; Space and Arrow Up call `preventDefault`, never activate a focused button (Ready, Pause, Pass) and never scroll the page
  - `agent-browser errors` empty, `document.documentElement.scrollWidth` 390, screenshots taken and looked at (a run mid-air, a crash, the results)
- `git diff --exit-code main -- site/fx.js site/fx.css site/chips.js` prints nothing.

## Ship

Commit with plain messages (no attribution lines, regular hyphens). `git pull --rebase` onto origin/main, re-run tests, merge into main, push, `gh run watch` the Pages deploy (if it fails with "No artifacts named github-pages", re-run it once), then load https://gmedlin.github.io/rotten-roulette/neonnerve.html once. Add a short `## Neon Nerve` section to TASKS.md (status, checks); do not edit the Now block. Final report: what shipped, commit, checks with results, anything skipped, and what needs Garett's thumb on a real phone (tap durations, feel of the hold band).
