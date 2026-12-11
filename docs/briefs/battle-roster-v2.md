# Battle Sim roster version 2: every notable game character

Garett, 2026-12-10: "Why is Waluigi not available?" The roster was 119 hand-picked fighters. Decision: rebuild from an all-inclusive source, full set (about 2,000 fighters), every fighter a hand-quality card. Notability rule (Garett): an English Wikipedia article.

## Source (measured 2026-12-10)

Wikidata items that are instances of video game character (Q1569167, any subclass) with an English Wikipedia article: 2,149 items, 2,124 distinct names. Mostly real fighters (Solaire of Astora, Widowmaker, Joanna Dark, Revali, Akira Yuki); noise to drop: non-game-origin characters (Mickey Mouse, Darth Vader, Alicia Masters), web comics (Rose Lalonde), memes (Ugandan Knuckles), unlabeled items (Q116251786), duplicates (Mario appears three times). Expected after cleanup: 1,900-2,000. A language-count notability floor was tried and rejected: it drops real names (Revali, Daruk, Orisa have 1-2 languages).

## As built (2026-12-10)

- Sources are a union: Wikidata's video game character class with an English article (2,149) plus English Wikipedia's "Video game characters introduced in <year>" categories (1,031 articles, 1,016 matched to items). Wikidata alone missed Pikachu, Knuckles and Master Chief. Result: 2,175 candidates, 110 already on the roster (14 by a hand map in the script), 2,065 to author. Nine current fighters have no article of their own (Q*bert, Frogger, Shovel Knight, Inkling, The Knight, The Dragonborn, Alduin, Diablo, Duck Hunt Dog) and keep their cards without a qid.
- Deep cuts is a setup toggle only: the results link already carries every squad, so a replay never needs the deal and no `d` parameter was added. The toggle stays hidden while the roster is at or under the 300 best-known.
- Authoring: 83 slices of 25 in `build/battle-slices/`, grouped by series; 21 parallel `executor` subagents of 4 slices each, brief `docs/briefs/battle-card-authoring.md`. Each writes `build/battle-batches/NNN.json` (and `NNN.skip.json` for entries that are not real game characters). `python3 build/merge_battle_batches.py --write` merges once every slice has a batch.
- Origin filter after authoring: the fame ranking put film and comics characters at the top of the default deal (Yoda, Palpatine, the Batman rogues), so every new card from a film, TV, comics, novel, anime or software franchise was moved to a skip file, except characters that first appeared in a game (the Knights of the Old Republic cast, Kyle Katarn, Cal Kestis, Arkham Knight, Amanda Ripley, Luna Snow). The nine existing cards outside that rule (Geralt) stay, since ids are never removed. Final: 1,957 fighters, 227 skips.

## Batches

### Batch 1: candidate list (`build/fetch_battle_characters.py`)

Stdlib only, raw SPARQL results cached in `build/cache/battle-*` (gitignored), same User-Agent pattern as `fetch_movies.py`. Writes `build/battle-candidates.json` (committed: it is the authoring input and the record of who is in).

- Query: `?c wdt:P31/wdt:P279* wd:Q1569167`, English sitelink required; pull label, English description, sitelink count, enwiki title, series (P179), franchise (P8345), present in work (P1441, first game label), first appearance (P4584). Split the query if the endpoint times out (it truncates or times out without an error on big joins); check the row count against 2,149 and fail if it is more than 3% short.
- Cleanup, in order: drop unlabeled (label matches `^Q\d+$`); drop when first appearance exists and is not a video game (P31/P279* Q7889); drop ids in `build/battle-exclude.txt` (hand list, one QID plus a reason per line: memes, web comics, comic characters Wikidata mis-tags); merge duplicate QIDs; same-name different characters get the series in the id (`raiden_mk`, as with today's two Raidens).
- Map the 119 existing fighters to QIDs by name plus series; unmapped ones are listed for a hand fix. Existing cards and ids are kept untouched; they gain a `qid` field.
- Output per candidate: `qid`, `name`, `from` (series, else franchise, else first game), `desc`, `fame` (sitelink count), `existing_id` or null.
- Acceptance: the script runs; prints counts per cleanup step; Waluigi, Solaire, Revali present; Mickey Mouse, Darth Vader absent; every existing fighter mapped.

### Batch 2: engine and tests for a 2,000-fighter roster (SIM_VERSION 2)

- `site/battle-game.js`: `SIM_VERSION = 2`. `buildRoster` keeps `fame`. `dealPool` deals from the best-known fighters by default (top 300 by `fame`) and from the whole roster when the round setup says "Deep cuts". Without this a random deal of 10 from 2,000 is mostly names nobody at the table knows.
- `site/battle.js` / `battle.html`: Deep cuts toggle on the Crew Battle setup; Quick Fight search unchanged (already by name and series); show the series under each name in draft lists.
- `tests/battle.test.mjs`: roster bounds 50-2,500; balance test sampled (each non-joke fighter against a fixed seeded sample of 40 non-joke opponents at 60 seeds, same 8%-92% band); golden fights re-pinned with `SIM_VERSION` 2; a new test for the deal default/deep-cuts split.
- `build/check_battle_cards.mjs <batch.json>`: validates one batch file against the schema, the 22-tag vocabulary, 80-char text limits, id uniqueness against the roster, and the balance band against the current roster sample. This is the acceptance command for every authoring batch.
- Acceptance: `node --test tests/*.test.mjs` green on the existing 119 plus the changes.

### Batches 3-N: card authoring

Candidates grouped by `from` into batches of about 20 (a big series splits; small series pool). Each batch goes to an `executor` subagent with: the candidate rows (name, from, desc), the card schema, five sample cards from the current roster, and the rules below. It writes `build/battle-batches/NNN.json`; acceptance is `node build/check_battle_cards.mjs build/battle-batches/NNN.json`. Run in waves of about 8 parallel agents; after each wave merge passing batches into `site/battle-roster.json`, run the full tests, commit.

Card rules (from the current 119):
- Stats `[power, speed, toughness, skill, special]`, each 1-10. Non-joke totals 24-42 (median 33); a 10 is rare (10 in the current roster). Lore-strong does not mean stat-maxed: the balance band (8%-92% of the field) still applies.
- 1-4 tags from the vocabulary; `beats` up to 4, `weak` 1-2, all from the vocabulary.
- `strength`, `weakness`, `move`, `name`, `from` each 80 characters or fewer; strength and weakness are dry, specific one-liners a fan would recognise (see Mario: "One hit and he shrinks.").
- `joke: true` for deliberate weak picks (totals 11-19), about 1 in 15.
- id: lowercase slug of the name, `[a-z0-9_]`, never reused.

### Final batch: ship

Bump the footer to "Battle Sim version 2", update CLAUDE.md's Battle Sim bullet (roster now built from `build/battle-candidates.json`, cards authored in batches), play a quick fight (Waluigi vs Wario) and a 3-player crew round with and without Deep cuts at 390px, push, confirm the deploy, replay on the live page.

## Verification per batch

`node --test tests/*.test.mjs` green; batch 1 also prints the cleanup counts; authoring waves also run `check_battle_cards.mjs` per file; final batch is the live-page check.
