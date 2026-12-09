# Brief: Video Game Battle Sim (variant 4)

Built in the `battle-sim` worktree, in parallel with a session building the video game score variant. Garett's ask (TASKS.md, 2026-12-09): pick fighters from video game characters; the sim says who wins and loses from their powers, strengths and weaknesses. Names and text only: no character art, logos or game branding.

## Name and page

- Page title "Battle Sim - Code Monkey Arcade", home-screen label "Code Monkey", nav label "Battle Sim".
- Masthead "Battle Sim", tagline "Draft a squad. The sim settles the argument."
- Footer: "Fan-made. Character names belong to their owners; not affiliated with any game publisher." plus "Battle Sim version 1".

## Files (this session's alone)

`site/battle.html`, `site/battle.js` (UI), `site/battle-game.js` (pure logic, no DOM), `site/battle.css` (after `style.css`), `site/battle-roster.json`, `tests/battle.test.mjs`, this brief, and the `## Battle Sim variant` section of TASKS.md.

No build script: the roster is hand-authored, not fetched. Its validator is the test file (schema, vocabulary, ranges, uniqueness, balance checks).

Shared lines touched at merge time only (a stated exception to Garett's "touch only your own variant files", named in the report), after rebasing on main, because a page the switcher does not link breaks the CLAUDE.md variant rule: one `<a href="battle.html">Battle Sim</a>` line in the `.games` nav of `index.html`, `salary.html` and `fantasy.html` (and the score variant's page if it has landed), and one bullet in CLAUDE.md's Game variants list. Nothing else outside the files above. `site/game.js` is imported (`rngFrom`, `newMatch`, `matchOver`, `matchTable`, `MAX_ROUNDS`), never changed.

## Roster and stat cards

Hand-curated JSON, about 100 characters (floor 50, cap 150), spanning arcade era to now: platformer mascots, fighting-game regulars, shooters, action heroes, RPG leads, villains, a few deliberately weak joke picks (Q*bert, Frogger, a Creeper) so upsets mean something.

One record:

```json
{"id": "kratos", "name": "Kratos", "from": "God of War",
 "stats": [10, 6, 9, 8, 8],
 "tags": ["brawler", "blade", "godlike"],
 "beats": ["godlike", "beast", "giant"], "weak": ["stealth"],
 "strength": "Kills gods for a living.", "weakness": "Charges in; can be outplayed by patience.",
 "move": "Blades of Chaos"}
```

- `id`: stable slug; share links carry ids, so an id is never renamed once shipped (a removed id makes old links fail validation cleanly).
- `from`: the game series as plain text, so the crew can place an obscure pick. Text only.
- `stats`: five integers 1-10, in this order (an array in the JSON, named in code). Power (damage), Speed (initiative and dodging), Toughness (HP and damage reduction), Skill (accuracy and crits), Special (how often and how hard the signature move lands).
- `tags`: 1-4 from a fixed vocabulary of about 20: fire, ice, water, electric, magic, holy, dark, undead, tech, robot, gun, blade, brawler, flying, giant, tiny, beast, stealth, psychic, godlike, speedster, ranged.
- `beats` / `weak`: tags from the same vocabulary. They are the matchup tags: what this fighter counters and what counters it.
- `strength` / `weakness`: one short authored line each, shown on the card and quoted in the fight log when a matchup tag fires.
- `move`: the signature move's name, text only.

Card shows name, from, the five stats as small bars, tags, strength and weakness lines. Stats are visible: the game is the draft and the argument, not hidden values. A card's overall rating (sum of stats plus nothing else) is not shown, to keep people reading the matchup.

## Battle model

Pure function `fight(a, b, seed, hpA, hpB)` returns `{ winner, loser, log, hp: [a, b], exchanges }`; same inputs, same fight, on every phone. `hpA`/`hpB` are optional starting HP (crew-battle carry-over); omitted means full.

Deterministic matchup math (revised after the advisor measured the first draft at 62% of pairs 90/10 or worse):
- `edge(a, b)` = count of `a.beats` in `b.tags` minus count of `a.weak` in `b.tags`, clamped -2..+2. Damage multiplier from a literal table `{-2: 0.76, -1: 0.87, 0: 1, 1: 1.15, 2: 1.32}` (built: the 1.1 table put +1 edge at 59%, too weak for the strengths-and-weaknesses ask; this one gives 61% one-way and about 70% for a two-way counter) (no `Math.pow`, so engines agree bit for bit).
- HP = 50 + 4 x toughness. Damage taken x (1 - 0.025 x toughness).
- Hit chance = clamp(0.6 + 0.04 x (attacker skill - defender speed), 0.25, 0.95).
- Signature move chance per attack = 0.10 + 0.02 x special; never misses; 1.5 + special/10 times normal (the flatter 0.08/1.4 version put +3 special at 59%, under the band).
- Crit chance = 0.02 x skill, 1.5x.
- Base damage = 10 + 1.2 x power, spread 0.5-1.5 per hit. Damage is rounded to a whole number per hit, so HP is always an integer.

Seeded roll (mulberry32 `rngFrom` from game.js; no function in the battle module defaults a seed to `Math.random`, only the UI mints seeds): each exchange, initiative is speed plus a 0-3 roll, ties to the higher speed then to fighter A; each attack rolls hit, crit or signature and the spread. Ends at 0 HP; capped at 20 exchanges, then the lower HP share loses (compared by cross-multiplying integers; exact tie goes to the defender of the last attack).

Odds: `odds(a, b, hpA, hpB)` runs `fight` over seeds 1..400 at the same starting HP and returns A's win share, shown after a bout so upsets read as upsets.

Tuning, enforced by tests over the real roster: mirror match 40-60%; +3 on any single stat over an all-5s mirror lands between 60% and 78% for every stat (no stat dominates); +1 edge on an even matchup 55-75%, +2 edge 62-85%; bouts average 3-7 exchanges; among non-joke fighters (a `joke: true` flag marks the handful of deliberate weak picks) none wins more than 92% or under 8% against the other non-joke fighters; a joke card's stats total at least 11 and it beats the literal all-5s card at least 1% of the time. Reference matchups (mirror, edge, +3 stats) run at 4,000 seeds; `odds` in the app stays at 400. Three golden fights (winner, final HP, exchanges) are pinned in the tests and fail with "bump v" when stats or formulas move. Authoring order: write about 20 cards, tune the constants against them, then write the rest.

## Crew play: draft and bracket (Crew Battle)

Chosen over a bracket of random fighters (no player choice) and betting (players never pick fighters, which is the ask).

1. Setup: players (shared `rr.players` key, 2-8), squad size 1-5 (default 3 for 2-4 players, 2 for 5-8), Rounds 1-10. Start mints a seed and deals a pool: players x squad size + 4 spares, minimum 10, Fisher-Yates from the seed.
2. Bracket first: the single-elimination bracket is drawn and shown before the draft so players know whom they are countering. Byes go to the last seats in snake order (the first pick is the advantage; the bye offsets it). Draft order is the player list order, rotated by one seat each round of a match so the first pick moves around.
3. Draft: snake order on the one phone, everyone watching, no hand-off screen. Pool as cards, tap to expand, Draft to take. Header shows who is up, their next opponent and what they hold.
4. Fight: crew battles run in bracket order; every squad starts each crew battle at full HP. Fighters go in draft order; the winner stays on with the HP it has left plus 20% of max HP back. Each bout shows two HP bars ticking exchange by exchange (about 350 ms) with key log lines (matchup callouts quoting strength/weakness text, signature moves, the KO). Tap Skip to jump to the KO, and "Sim the rest" to finish the current crew battle instantly. After each bout: "The sim had X at N%" from `odds` at the bout's starting HP.
5. Verdict: the bracket champion wins the round. Round win 1 point; flawless (champion never lost a fighter, squad size 2 or more) 2 points. Scoreboard under `rr.battle.match` across reloads; match helpers from game.js. Bracket order never comes from `matchTable`.

## Quick fight (sandbox)

Pick any two fighters from the full roster (search by name), Fight, see the bout, the sim's odds, and Rematch (new seed). A link carries the two ids and the seed, so the recipient watches the same fight.

## Share links

Every link carries `v=1` (the sim version). A link from another version shows "This fight is from an older version of the sim" instead of a different winner; bump `v` whenever stats or formulas change.

- Quick fight: `?v=1&a=kratos&b=pacman&r=<seed>`.
- Crew results (sent after a round): `?v=1&r=<seed>&n=<name>&f=<ids comma>&n=...&f=...` with repeated aligned `n`/`f` params (URLSearchParams handles any character in a name). Player order in the link is draft order; the bracket and every bout are functions of seed and that order; fighters fight in listed order. Validation: 2-8 players, names unique and non-empty, every squad the same size 1-5, all ids known, no id twice.
- No pool-only crew link: the draft happens on one phone.
- Seeds must match `/^\d{1,10}$/` and be at most 4294967295 before conversion (a missing or blank `r` is rejected, not read as 0).

## Tests (tests/battle.test.mjs)

Roster schema and vocabulary; 50-150 entries; unique ids; `fight` determinism (same seed same log, different seed can differ, integer HP); edge table; every tuning target above; snake draft order; bracket with byes to late seats for 2-8 players; crew battle HP carry-over and recovery; flawless scoring; share-link round trips and tamper rejection including missing, blank, `1e3` and padded seeds and a wrong `v`.

## Done means

1. `node --test tests/*.test.mjs` green.
2. Serve `site/`, play at 390px (including the wrapped five-pill nav) in a background tab: a quick fight and a 3-player, 2-round crew match (draft, bracket with a bye, verdict, scoreboard, reload mid-match), full-scale screenshots, no console errors.
3. Rebase on origin/main, add the nav and CLAUDE.md lines, re-test, push to main, Pages deploy green, smoke-check `battle.html` live.
4. TASKS.md section updated; report to Garett.
