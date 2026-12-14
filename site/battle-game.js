// Battle Sim: pure game logic, no DOM. Imported by battle.js and tests/battle.test.mjs.
//
// Every random choice here takes an explicit seed: a share link replays the same fights on
// every phone only if nothing reaches for Math.random. The UI mints seeds; this module never does.

import { rngFrom, newMatch, matchOver, matchTable, MAX_ROUNDS } from "./game.js";

export { rngFrom, newMatch, matchOver, matchTable, MAX_ROUNDS };

// Bump whenever a stat card or a formula changes: old links then say so instead of
// silently replaying a different winner. Golden fights in the tests enforce this.
export const SIM_VERSION = 2;

export const STATS = ["power", "speed", "toughness", "skill", "special"];
export const STAT_NAMES = { power: "Power", speed: "Speed", toughness: "Toughness", skill: "Skill", special: "Special" };
export const TAGS = [
  "fire", "ice", "water", "electric", "magic", "holy", "dark", "undead", "tech", "robot", "gun",
  "blade", "brawler", "flying", "giant", "tiny", "beast", "stealth", "psychic", "godlike", "speedster", "ranged",
];
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 8;
export const MAX_SQUAD = 5;
export const ODDS_SEEDS = 400;
// A default deal draws from the best-known fighters: a random 10 from 2,000 is mostly names
// nobody at the table knows. Deep cuts deals from everyone.
export const FAMOUS = 300;
const MAX_EXCHANGES = 20;
const RECOVERY = 0.2; // share of max HP a fighter gets back after winning a bout
// Literal table, not Math.pow: engines must agree bit for bit.
const EDGE_MULT = { "-2": 0.76, "-1": 0.87, 0: 1, 1: 1.15, 2: 1.32 };

export function buildRoster(data) {
  // The JSON keeps stats as a five-number array to stay readable; cards use named stats.
  const list = data.fighters.map((f) => ({
    ...f, joke: !!f.joke, fame: f.fame ?? 0, stats: Object.fromEntries(STATS.map((k, i) => [k, f.stats[i]])),
  }));
  return { list, byId: new Map(list.map((f) => [f.id, f])) };
}

export const maxHp = (f) => 50 + 4 * f.stats.toughness;

// What a's matchup tags say about b: counters minus weak spots, clamped to -2..2.
export function edge(a, b) {
  const has = (t) => b.tags.includes(t);
  const e = a.beats.filter(has).length - a.weak.filter(has).length;
  return Math.max(-2, Math.min(2, e));
}

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

function attack(rng, att, def, mult) {
  const s = att.stats;
  if (rng() < 0.1 + 0.02 * s.special) {
    const dmg = (10 + 1.2 * s.power) * (1.5 + s.special / 10) * (0.5 + rng()) * mult * (1 - 0.025 * def.stats.toughness);
    return { kind: "sig", dmg: Math.max(1, Math.round(dmg)) };
  }
  if (rng() >= clamp(0.6 + 0.04 * (s.skill - def.stats.speed), 0.25, 0.95)) return { kind: "miss", dmg: 0 };
  const crit = rng() < 0.02 * s.skill;
  const dmg = (10 + 1.2 * s.power) * (crit ? 1.5 : 1) * (0.5 + rng()) * mult * (1 - 0.025 * def.stats.toughness);
  return { kind: crit ? "crit" : "hit", dmg: Math.max(1, Math.round(dmg)) };
}

// One bout. hpA/hpB are starting HP (crew battles carry damage over); omitted means full.
// Returns the winner as a side (0 = a, 1 = b), every attack as an event, and HP left.
export function fight(a, b, seed, hpA = maxHp(a), hpB = maxHp(b)) {
  const rng = rngFrom(seed);
  const f = [a, b];
  const hp = [hpA, hpB];
  const mult = [EDGE_MULT[edge(a, b)], EDGE_MULT[edge(b, a)]];
  const events = [];
  let exchanges = 0;
  let lastDefender = 1;
  while (hp[0] > 0 && hp[1] > 0 && exchanges < MAX_EXCHANGES) {
    exchanges++;
    const ia = a.stats.speed + Math.floor(rng() * 4);
    const ib = b.stats.speed + Math.floor(rng() * 4);
    const first = ia > ib || (ia === ib && a.stats.speed >= b.stats.speed) ? 0 : 1;
    for (const by of [first, 1 - first]) {
      const r = attack(rng, f[by], f[1 - by], mult[by]);
      hp[1 - by] = Math.max(0, hp[1 - by] - r.dmg);
      lastDefender = 1 - by;
      events.push({ by, kind: r.kind, dmg: r.dmg, hp: [hp[0], hp[1]], exchange: exchanges });
      if (hp[1 - by] === 0) break;
    }
  }
  let winner;
  if (hp[0] === 0) winner = 1;
  else if (hp[1] === 0) winner = 0;
  else {
    // Time out: the lower share of max HP loses. Cross-multiply to stay in integers.
    const sa = hp[0] * maxHp(b);
    const sb = hp[1] * maxHp(a);
    winner = sa === sb ? lastDefender : sa > sb ? 0 : 1;
  }
  return { winner, hp, events, exchanges, ko: hp[1 - winner] === 0 };
}

// A's win share over a fixed seed set, at the given starting HP.
export function odds(a, b, hpA = maxHp(a), hpB = maxHp(b), seeds = ODDS_SEEDS) {
  let wins = 0;
  for (let s = 1; s <= seeds; s++) if (fight(a, b, s, hpA, hpB).winner === 0) wins++;
  return wins / seeds;
}

// ---------- seeds ----------

// Derive an independent seed for sub-fight k of a round. Integer-only hash.
export function subSeed(seed, ...parts) {
  let h = seed >>> 0;
  for (const p of parts) {
    h = Math.imul(h ^ (p + 0x9e3779b9), 0x85ebca6b) >>> 0;
    h = (h ^ (h >>> 13)) >>> 0;
    h = Math.imul(h, 0xc2b2ae35) >>> 0;
    h = (h ^ (h >>> 16)) >>> 0;
  }
  return h;
}

export function shuffle(items, seed) {
  const rng = rngFrom(seed);
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export const poolSize = (players, squad) => Math.max(players * squad + 4, 10);
export const defaultSquad = (players) => (players <= 4 ? 3 : 2);

// The fighters on offer for a draft: a seeded deal from the best-known fighters, or everyone.
export function famous(roster) {
  return roster.list.slice().sort((a, b) => b.fame - a.fame || (a.id < b.id ? -1 : 1)).slice(0, FAMOUS);
}
export function dealPool(roster, players, squad, seed, deep = false) {
  const from = (deep ? roster.list : famous(roster)).map((f) => f.id);
  return shuffle(from, subSeed(seed, 1)).slice(0, Math.min(poolSize(players, squad), from.length));
}

// ---------- draft ----------

// Seat that makes pick number i (0-based) in a snake draft of n seats.
export function snakeSeat(i, n) {
  const round = Math.floor(i / n);
  const k = i % n;
  return round % 2 === 0 ? k : n - 1 - k;
}

// Rotate the crew list so the first pick moves one seat each round of a match.
export function draftOrder(names, roundIndex) {
  const r = roundIndex % names.length;
  return names.slice(r).concat(names.slice(0, r));
}

// ---------- bracket ----------

// First-round layout for n seats in draft order. Byes go to the last seats (the first pick is
// the draft's advantage; the bye offsets it). Returns { pairs: [[s, t]], byes: [s] }.
export function firstRound(n) {
  let size = 1;
  while (size < n) size *= 2;
  const byeCount = size - n;
  const playing = [];
  for (let s = 0; s < n - byeCount; s++) playing.push(s);
  const byes = [];
  for (let s = n - byeCount; s < n; s++) byes.push(s);
  const pairs = [];
  for (let i = 0; i < playing.length / 2; i++) pairs.push([playing[i], playing[playing.length - 1 - i]]);
  return { pairs, byes };
}

// Squads fight in listed order; the bout winner stays on with its HP plus 20% of max back.
// Both squads start at full HP. Returns { winner: 0|1, bouts, lost: [a, b] }.
export function crewBattle(roster, squadA, squadB, seed) {
  const sq = [squadA.map((id) => roster.byId.get(id)), squadB.map((id) => roster.byId.get(id))];
  const at = [0, 0];
  const hp = [maxHp(sq[0][0]), maxHp(sq[1][0])];
  const bouts = [];
  while (at[0] < sq[0].length && at[1] < sq[1].length) {
    const fa = sq[0][at[0]];
    const fb = sq[1][at[1]];
    const start = [hp[0], hp[1]];
    const r = fight(fa, fb, subSeed(seed, bouts.length), start[0], start[1]);
    bouts.push({ a: fa.id, b: fb.id, start, ...r });
    const w = r.winner;
    const l = 1 - w;
    const wf = w === 0 ? fa : fb;
    at[l]++;
    hp[w] = Math.min(maxHp(wf), r.hp[w] + Math.round(RECOVERY * maxHp(wf)));
    if (at[l] < sq[l].length) hp[l] = maxHp(sq[l][at[l]]);
  }
  const winner = at[0] < sq[0].length ? 0 : 1;
  return { winner, bouts, lost: [at[0], at[1]] };
}

// A whole round. players: [{ name, squad: [ids] }] in draft order. Returns the battles in the
// order they are fought, the champion and whether the champion never lost a fighter.
export function playRound(roster, players, seed) {
  const { pairs, byes } = firstRound(players.length);
  const battles = [];
  const lost = players.map(() => 0);
  const run = (s, t, stage) => {
    const b = crewBattle(roster, players[s].squad, players[t].squad, subSeed(seed, 100 + battles.length));
    lost[s] += b.lost[0];
    lost[t] += b.lost[1];
    battles.push({ seats: [s, t], stage, ...b });
    return b.winner === 0 ? s : t;
  };
  let entrants = pairs.length ? byes.concat(pairs.map(([s, t]) => run(s, t, 0))) : byes;
  let stage = 1;
  while (entrants.length > 1) {
    const next = [];
    for (let i = 0; i < entrants.length / 2; i++) next.push(run(entrants[i], entrants[entrants.length - 1 - i], stage));
    entrants = next;
    stage++;
  }
  const champion = entrants[0];
  const flawless = players[champion].squad.length >= 2 && lost[champion] === 0;
  return { battles, champion, flawless, stages: stage };
}

export function stageName(stage, stages) {
  const fromEnd = stages - 1 - stage;
  if (fromEnd === 0) return "Final";
  if (fromEnd === 1) return "Semifinal";
  if (fromEnd === 2) return "Quarterfinal";
  return `Round ${stage + 1}`;
}

// ---------- scoring ----------

// Champion gets 1 point, 2 if flawless. Matches the other games' round-win/dead-on shape.
export function roundPoints(players, result) {
  return { [players[result.champion].name]: result.flawless ? 2 : 1 };
}

export function recordRound(match, players, result) {
  const scores = { ...match.scores };
  for (const p of players) scores[p.name] = scores[p.name] ?? 0;
  const pts = roundPoints(players, result);
  for (const [name, p] of Object.entries(pts)) scores[name] += p;
  return { ...match, played: match.played + 1, scores, last: pts };
}

export function validMatch(m) {
  return !!m && Number.isInteger(m.rounds) && m.rounds >= 2 && m.rounds <= MAX_ROUNDS
    && Number.isInteger(m.played) && m.played >= 0 && m.played < m.rounds
    && !!m.scores && typeof m.scores === "object";
}

// ---------- search ----------

export const fold = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// Every typed word must start a word of the name or the series. Ranked so the character you
// typed beats the rest of their series: exact name, then name prefix, then a match on the name
// alone, then series-only matches; best-known first within each tier.
export function search(list, query) {
  const q = fold(query).trim().replace(/\s+/g, " ");
  const words = q.split(" ").filter(Boolean);
  if (!words.length) return [];
  const split = (s) => fold(s).split(/[\s.\-'*:]+/);
  const tier = (f) => {
    const name = fold(f.name);
    if (name === q) return 4;
    if (name.startsWith(q)) return 3;
    const parts = split(f.name);
    if (words.every((w) => parts.some((p) => p.startsWith(w)))) return 2;
    const all = split(`${f.name} ${f.from}`);
    return words.every((w) => all.some((p) => p.startsWith(w))) ? 1 : 0;
  };
  return list
    .map((f) => ({ f, t: tier(f) }))
    .filter((x) => x.t > 0)
    .sort((a, b) => b.t - a.t || b.f.fame - a.f.fame || (a.f.name < b.f.name ? -1 : a.f.name > b.f.name ? 1 : 0))
    .map((x) => x.f);
}

// ---------- text ----------

export function callouts(a, b) {
  const out = [];
  const ea = edge(a, b);
  const eb = edge(b, a);
  if (ea > 0) out.push(`${a.name} has the matchup: ${a.strength}`);
  if (ea < 0) out.push(`${a.name} is in trouble: ${a.weakness}`);
  if (eb > 0) out.push(`${b.name} has the matchup: ${b.strength}`);
  if (eb < 0) out.push(`${b.name} is in trouble: ${b.weakness}`);
  return out;
}

export function eventLine(ev, a, b) {
  const att = ev.by === 0 ? a : b;
  const def = ev.by === 0 ? b : a;
  if (ev.kind === "miss") return `${def.name} dodges ${att.name}.`;
  if (ev.kind === "sig") return `${att.name}: ${att.move}! ${ev.dmg} damage.`;
  if (ev.kind === "crit") return `Critical! ${att.name} hits ${def.name} for ${ev.dmg}.`;
  return `${att.name} hits ${def.name} for ${ev.dmg}.`;
}

export const pct = (x) => `${Math.round(x * 100)}%`;

// ---------- share links ----------

const SEED_RE = /^\d{1,10}$/;
export function parseSeed(v) {
  if (typeof v !== "string" || !SEED_RE.test(v)) return null;
  const n = Number(v);
  return n <= 0xffffffff ? n : null;
}

export function encodeQuick({ a, b, seed }) {
  return new URLSearchParams({ v: String(SIM_VERSION), a, b, r: String(seed) }).toString();
}

// Returns { a, b, seed }, { stale: true } for another sim version, or null.
export function decodeQuick(query, roster) {
  const p = new URLSearchParams(query);
  if (!p.has("a")) return null;
  if (p.get("v") !== String(SIM_VERSION)) return { stale: true };
  const a = p.get("a");
  const b = p.get("b");
  const seed = parseSeed(p.get("r"));
  if (!roster.byId.has(a) || !roster.byId.has(b) || a === b || seed == null) return null;
  return { a, b, seed };
}

// players in draft order: [{ name, squad: [ids] }].
export function encodeResults({ seed, players }) {
  const p = new URLSearchParams({ v: String(SIM_VERSION), r: String(seed) });
  for (const pl of players) {
    p.append("n", pl.name);
    p.append("f", pl.squad.join(","));
  }
  return p.toString();
}

export function decodeResults(query, roster) {
  const p = new URLSearchParams(query);
  if (!p.has("n")) return null;
  if (p.get("v") !== String(SIM_VERSION)) return { stale: true };
  const seed = parseSeed(p.get("r"));
  const names = p.getAll("n").map((n) => n.trim());
  const squads = p.getAll("f").map((f) => f.split(","));
  if (seed == null || names.length !== squads.length) return null;
  if (names.length < MIN_PLAYERS || names.length > MAX_PLAYERS) return null;
  if (names.some((n) => !n || n.length > 24) || new Set(names).size !== names.length) return null;
  const size = squads[0].length;
  if (size < 1 || size > MAX_SQUAD || squads.some((s) => s.length !== size)) return null;
  const all = squads.flat();
  if (all.some((id) => !roster.byId.has(id)) || new Set(all).size !== all.length) return null;
  return { seed, players: names.map((name, i) => ({ name, squad: squads[i] })) };
}
