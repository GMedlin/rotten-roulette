# Brief: author Battle Sim fighter cards for one slice

You write stat cards for video game characters for a fan-made battle game (`site/battle.html` in this repo). The plan is `docs/briefs/battle-roster-v2.md`; you only do the card writing.

## Your inputs and outputs

- Your prompt names one or more slice numbers `NN`. For each, the input is `build/battle-slices/NN.json`: an array of candidates `{qid, name, from, desc, fame}`.
- For each slice, write `build/battle-batches/NN.json`: a JSON array with exactly one card per candidate, in the same order.
- Acceptance, per slice: `node build/check_battle_cards.mjs build/battle-batches/NN.json` prints `ok: N cards` and exits 0. Fix and re-run until it does. Do not finish a slice with a failing check.
- Touch no other file. No git commands. No network.

## Card format

```json
{"id": "kratos", "qid": "Q1053548", "fame": 61, "name": "Kratos", "from": "God of War",
 "stats": [10, 6, 9, 8, 8], "tags": ["brawler", "blade", "godlike"],
 "beats": ["godlike", "beast", "giant"], "weak": ["stealth"],
 "strength": "Kills gods for a living.", "weakness": "Rage makes him predictable.", "move": "Blades of Chaos"}
```

- `qid`, `fame`: copy from the candidate exactly.
- `name`: the name fans use (the candidate name, minus disambiguators like "(character)"; "Miles \"Tails\" Prower" can stay as is). 80 characters max.
- `from`: the game series as fans name it, short: "Street Fighter", "Final Fantasy VII", "Pokemon". The candidate's `from` comes from Wikidata and is sometimes a spin-off or crossover (Shadow the Hedgehog listed under "Mario & Sonic at the Olympic Games"): correct it to the home series. If it is blank, supply it from `desc` and what you know.
- `id`: lowercase slug of the name, `[a-z0-9_]` only (`miles_tails_prower`, `chun_li`). If two characters share a name, add the series: `raiden_mgs`. The checker rejects ids already used.
- `stats`: `[power, speed, toughness, skill, special]`, integers 1-10. Power = damage, Speed = initiative and dodging, Toughness = HP and damage reduction, Skill = accuracy and crits, Special = how often and how hard the signature move lands.
  - Non-joke totals 24-42; most cards land 28-38 (median 33). A 10 is rare: save it for the character's defining trait at its most extreme.
  - Lore power does not mean maxed stats. A god and a soldier both fit in 24-42; spread the difference across the five stats and the matchup tags. The checker fails a card that wins under 10% or over 90% of a sample field.
  - Non-combatants (shopkeepers, sidekicks, mascots without fighting) get low totals and personality: think Madeline `[3, 8, 4, 7, 4]`.
- `tags`: 1-4 describing the character. `beats`: 0-4 tags this character counters. `weak`: 1-2 tags that counter it. All three use only this vocabulary: fire, ice, water, electric, magic, holy, dark, undead, tech, robot, gun, blade, brawler, flying, giant, tiny, beast, stealth, psychic, godlike, speedster, ranged. No other words.
- `strength`, `weakness`: one dry, specific line each that a fan would recognise; a joke beats a description. 80 characters max. They are quoted in the fight log when a matchup fires.
- `move`: the signature move's real name where one exists, else a fitting short name. 80 characters max.
- `joke: true`: only for deliberately hopeless picks (a fish that splashes, a frog crossing a road); totals 11-19. About 1 card in 15, never a character known for fighting.

## Examples from the current roster

```json
{"id": "solid_snake", "name": "Solid Snake", "from": "Metal Gear", "stats": [6, 6, 6, 9, 6], "tags": ["stealth", "gun", "tech"], "beats": ["robot", "brawler", "gun"], "weak": ["psychic"], "strength": "You won't see him until the box moves.", "weakness": "Psychic foes read his mind and his controller.", "move": "Cardboard Ambush"}
{"id": "glados", "name": "GLaDOS", "from": "Portal", "stats": [6, 1, 8, 7, 8], "tags": ["robot", "tech", "psychic"], "beats": ["brawler", "gun"], "weak": ["speedster", "stealth"], "strength": "Neurotoxin and an infinite supply of test chambers.", "weakness": "Bolted to the ceiling.", "move": "Neurotoxin"}
{"id": "sephiroth", "name": "Sephiroth", "from": "Final Fantasy VII", "stats": [9, 8, 7, 9, 9], "tags": ["blade", "dark", "godlike", "flying"], "beats": ["blade", "brawler"], "weak": ["holy"], "strength": "Seven-foot sword, one-winged angel, zero mercy.", "weakness": "Obsessed with one rival.", "move": "Supernova"}
{"id": "pac_man", "name": "Pac-Man", "from": "Pac-Man", "stats": [4, 6, 4, 5, 7], "tags": ["tiny"], "beats": ["undead"], "weak": ["giant", "brawler"], "strength": "Eats ghosts after a power pellet.", "weakness": "Without the pellet, one touch.", "move": "Power Pellet"}
{"id": "madeline", "name": "Madeline", "from": "Celeste", "stats": [3, 8, 4, 7, 4], "tags": ["speedster"], "beats": ["giant"], "weak": ["brawler", "gun"], "strength": "Will climb a mountain one dash at a time.", "weakness": "Not a fighter. At all.", "move": "Air Dash"}
{"id": "magikarp", "name": "Magikarp", "from": "Pokemon", "stats": [1, 3, 4, 1, 2], "tags": ["water", "tiny"], "beats": ["fire"], "weak": ["electric"], "strength": "Splash. Somehow.", "weakness": "Splash does nothing.", "move": "Splash", "joke": true}
```

## If a candidate is not a character

The list is built from Wikipedia and Wikidata and a few entries slip through: a real person, a comic or film character who only cameos in games, a meme, a game rather than a character. Do not write a card for those. Instead list them in `build/battle-batches/NN.skip.json` as `[{"qid": "...", "name": "...", "why": "..."}]` and leave them out of the batch file. Keep the rest in candidate order.

## Report back

Per slice: the checker's final line, the number of cards, and any skipped qids with the reason. Nothing else.
