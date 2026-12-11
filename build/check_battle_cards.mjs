// Validate one authored batch of Battle Sim cards before it is merged into the roster.
//   node build/check_battle_cards.mjs build/battle-batches/001.json
// Exit 0 and "ok" when every card passes; otherwise one line per problem and exit 1.
// The rules mirror tests/battle.test.mjs so a passing batch keeps the suite green after merge.

import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildRoster, odds, shuffle, maxHp, TAGS, STATS } from "../site/battle-game.js";

const root = new URL("../", import.meta.url);
const file = process.argv[2];
if (!file) { console.error("usage: node build/check_battle_cards.mjs <batch.json>"); process.exit(2); }

const read = (p) => JSON.parse(readFileSync(p, "utf8"));
const roster = buildRoster(read(new URL("site/battle-roster.json", root)));
const candidates = new Map(read(new URL("build/battle-candidates.json", root)).candidates.map((c) => [c.qid, c]));
const raw = read(file);
const cards = Array.isArray(raw) ? raw : raw.cards;
const problems = [];
const bad = (id, msg) => problems.push(`${id}: ${msg}`);

// Ids and qids already used by the roster or by other batch files.
const usedIds = new Set(roster.list.map((f) => f.id));
const usedQids = new Set(roster.list.map((f) => f.qid).filter(Boolean));
const dir = new URL("build/battle-batches/", root);
for (const name of (() => { try { return readdirSync(dir); } catch { return []; } })()) {
  if (!name.endsWith(".json") || name.endsWith(".skip.json") || fileURLToPath(new URL(name, dir)) === resolve(file)) continue;
  let other;
  try { other = read(new URL(name, dir)); } catch { continue; } // another agent mid-write; the merge re-checks
  if (!Array.isArray(other) && !Array.isArray(other?.cards)) continue;
  for (const c of Array.isArray(other) ? other : other.cards) { usedIds.add(c.id); if (c.qid) usedQids.add(c.qid); }
}

const seen = new Set();
const real = roster.list.filter((f) => !f.joke);
const field = shuffle(real, 2024).slice(0, 40);
const allFives = { name: "x", tags: [], beats: [], weak: [], stats: Object.fromEntries(STATS.map((k) => [k, 5])) };

if (!Array.isArray(cards) || !cards.length) problems.push("file: expected a non-empty array of cards (or { cards: [...] })");
for (const f of cards ?? []) {
  const id = f.id ?? "(no id)";
  if (!/^[a-z0-9_]+$/.test(f.id ?? "")) bad(id, "id must match [a-z0-9_]+");
  if (usedIds.has(f.id) || seen.has(f.id)) bad(id, "id already used");
  seen.add(f.id);
  const cand = candidates.get(f.qid);
  if (!cand) bad(id, `qid ${f.qid} is not in build/battle-candidates.json`);
  else if (cand.existing_id) bad(id, `qid ${f.qid} is already on the roster as ${cand.existing_id}`);
  if (usedQids.has(f.qid)) bad(id, `qid ${f.qid} already has a card`);
  usedQids.add(f.qid);
  if (!Number.isInteger(f.fame) || f.fame < 0) bad(id, "fame must be a non-negative integer (copy it from the candidate)");
  for (const k of ["name", "from", "strength", "weakness", "move"]) {
    if (typeof f[k] !== "string" || !f[k].trim()) bad(id, `${k} missing`);
    else if (f[k].length > 80) bad(id, `${k} is ${f[k].length} characters (max 80)`);
  }
  if (!Array.isArray(f.stats) || f.stats.length !== 5 || !f.stats.every((s) => Number.isInteger(s) && s >= 1 && s <= 10)) {
    bad(id, "stats must be five integers 1-10");
    continue;
  }
  const lists = { tags: [1, 4], beats: [0, 4], weak: [1, 2] };
  let tagsOk = true;
  for (const [k, [lo, hi]] of Object.entries(lists)) {
    const v = f[k];
    if (!Array.isArray(v) || v.length < lo || v.length > hi) { bad(id, `${k} needs ${lo}-${hi} entries`); tagsOk = false; continue; }
    for (const t of v) if (!TAGS.includes(t)) { bad(id, `${k} has unknown tag "${t}"`); tagsOk = false; }
    if (new Set(v).size !== v.length) bad(id, `${k} repeats a tag`);
  }
  if (!tagsOk) continue;
  const total = f.stats.reduce((a, b) => a + b, 0);
  const card = buildRoster({ fighters: [f] }).list[0];
  if (f.joke) {
    if (total < 11 || total > 19) bad(id, `joke card total ${total} (want 11-19)`);
    else if (odds(card, allFives, maxHp(card), maxHp(allFives), 4000) < 0.01) bad(id, "joke card never beats an all-5s card");
  } else {
    if (total < 24 || total > 42) bad(id, `stat total ${total} (want 24-42)`);
    const w = field.reduce((s, o) => s + odds(card, o, undefined, undefined, 60), 0) / field.length;
    if (w <= 0.1 || w >= 0.9) bad(id, `wins ${Math.round(w * 100)}% of the field (want 10-90%; the suite fails at 8/92)`);
  }
}

if (problems.length) {
  console.log(problems.join("\n"));
  process.exit(1);
}
console.log(`ok: ${cards.length} cards`);
