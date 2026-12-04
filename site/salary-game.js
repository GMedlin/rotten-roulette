// NBA Salary Roulette: pure game logic, no DOM. Imported by salary.js and tests/salary.test.mjs.
//
// A round: a decade of the NBA, a target total in millions of dollars, and Price Is Right
// rules. Each player builds a starting five, one player per position; a player's value is
// his highest single-season salary in that decade (computed at build time).

import { rngFrom, newMatch, matchOver, matchTable, MAX_ROUNDS } from "./game.js";

export { rngFrom, newMatch, matchOver, matchTable, MAX_ROUNDS };
export const POSITIONS = ["PG", "SG", "SF", "PF", "C"];
export const POSITION_NAMES = { PG: "Point guard", SG: "Shooting guard", SF: "Small forward", PF: "Power forward", C: "Center" };
export const DEAD_ON = 0.5; // $M either side of the target
export const MAX_TARGET = 1000; // $M

const newSeed = () => Math.floor(Math.random() * 2 ** 32);

// data: the parsed nba-salaries.json. Returns decade -> { seasons, players: [{ id, name, ... }] }.
// Ids are positions in the build's list, so they are stable for one snapshot.
export function buildPools(data) {
  const pools = {};
  for (const [decade, d] of Object.entries(data.decades)) {
    const players = d.players.map(([name, pos, teams, salary, season], id) => ({ id, name, pos, teams, salary, season }));
    pools[decade] = { decade, seasons: d.seasons, players, byId: new Map(players.map((p) => [p.id, p])) };
  }
  return pools;
}

export const decadeLabel = (decade) => `${decade}s NBA`;

export function randomDecade(decades, seed = newSeed()) {
  const rng = rngFrom(seed);
  return decades[Math.floor(rng() * decades.length)];
}

const SUFFIXES = new Set(["jr", "jr.", "sr.", "ii", "iii", "iv"]);
const lastName = (name) => name.split(" ").filter((w, i) => i === 0 || !SUFFIXES.has(w.toLowerCase())).pop();

// Picking order: by last name. Never by salary, which would give the answer away.
export function catalog(pool, { query = "", pos = "all" } = {}) {
  const words = fold(query).split(/\s+/).filter(Boolean);
  return pool.players
    .filter((p) => (pos === "all" || p.pos === pos)
      && words.every((w) => fold(p.name).split(/[\s.\-']+/).some((part) => part.startsWith(w))))
    .sort((a, b) => lastName(a.name).localeCompare(lastName(b.name)) || a.name.localeCompare(b.name));
}

export const fold = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// ---------- the lineup: one player per position ----------

export const emptyLineup = () => Object.fromEntries(POSITIONS.map((p) => [p, null]));

// Tapping a player: in the lineup -> out; his position empty -> in; his position taken ->
// he replaces whoever is there. Never a sixth player. Returns the new lineup and who left.
export function tapPlayer(lineup, player) {
  const next = { ...lineup };
  if (next[player.pos] === player.id) {
    next[player.pos] = null;
    return { lineup: next, removed: player.id, swappedOut: null };
  }
  const swappedOut = next[player.pos];
  next[player.pos] = player.id;
  return { lineup: next, removed: null, swappedOut };
}

export const lineupIds = (lineup) => POSITIONS.map((p) => lineup[p]).filter((id) => id != null);
export const lineupReady = (lineup) => POSITIONS.every((p) => lineup[p] != null);

export function lineupTotal(pool, ids) {
  return ids.reduce((s, id) => s + pool.byId.get(id).salary, 0);
}

// ---------- scoring ----------

export function scoreLineup(pool, ids, target, priceIsRight) {
  const total = lineupTotal(pool, ids);
  const diff = total / 1e6 - target; // $M
  const off = Math.abs(diff);
  const bust = priceIsRight && diff > 0;
  return { total, diff, off, bust, deadOn: off <= DEAD_ON && !bust };
}

// players: [{ name, hand: [ids] }]. Rows best-first; `winners` share the top spot.
export function standings(pool, round, players) {
  const rows = players.map((p) => ({ ...p, ...scoreLineup(pool, p.hand, round.target, round.priceIsRight) }));
  const allBust = rows.every((r) => r.bust);
  // Price Is Right: survivors beat busts. If everyone busted, the smallest overage wins.
  const key = (r) => (r.bust && !allBust ? 1e9 : 0) + r.off;
  rows.sort((a, b) => key(a) - key(b));
  const best = key(rows[0]);
  return { rows, winners: rows.filter((r) => key(r) === best).map((r) => r.name), allBust };
}

// Round winner gets 1 point; dead on (within $0.5M, no bust) earns a bonus point.
export function roundPoints(result) {
  const pts = {};
  for (const r of result.rows) {
    if (result.winners.includes(r.name)) pts[r.name] = 1 + (r.deadOn ? 1 : 0);
  }
  return pts;
}

export function recordRound(match, result) {
  const scores = { ...match.scores };
  for (const r of result.rows) scores[r.name] = scores[r.name] ?? 0;
  const pts = roundPoints(result);
  for (const [name, p] of Object.entries(pts)) scores[name] += p;
  return { ...match, played: match.played + 1, scores, last: pts };
}

export function validMatch(m) {
  return !!m && Number.isInteger(m.rounds) && m.rounds >= 2 && m.rounds <= MAX_ROUNDS
    && Number.isInteger(m.played) && m.played >= 0 && m.played < m.rounds
    && !!m.scores && typeof m.scores === "object";
}

// ---------- target ----------

// Five times a per-player salary drawn between the decade's 70th and 95th percentile,
// rounded to the nearest $1M. Lower bands land near five minimum contracts, because every
// pool is half ten-day and bench deals; this band takes a star plus role players.
export function suggestTarget(pool, seed = newSeed()) {
  const rng = rngFrom(seed);
  const s = pool.players.map((p) => p.salary).sort((a, b) => a - b);
  const q = 0.7 + rng() * 0.25;
  const perPlayer = s[Math.min(s.length - 1, Math.floor(q * s.length))];
  return Math.max(1, Math.round((5 * perPlayer) / 1e6));
}

// Cheapest and dearest possible starting five, in dollars.
export function lineupRange(pool) {
  let lo = 0;
  let hi = 0;
  for (const pos of POSITIONS) {
    const s = pool.players.filter((p) => p.pos === pos).map((p) => p.salary);
    lo += Math.min(...s);
    hi += Math.max(...s);
  }
  return { lo, hi };
}

// ---------- text ----------

export function money(dollars) {
  if (dollars >= 1e6) return `$${(dollars / 1e6).toFixed(1)}M`;
  return `$${Math.round(dollars / 1e3)}K`;
}

export const millions = (m) => `$${Number.isInteger(m) ? m : m.toFixed(1)}M`;

export function ruleText(round) {
  const how = round.priceIsRight ? "without going over" : "closest wins, over or under";
  return `Build a starting five, one per position. Their salaries add up to ${millions(round.target)}, ${how}.`;
}

export function offText(row) {
  if (row.bust) return null;
  if (row.deadOn) return "Dead on.";
  return `$${row.off.toFixed(1)}M ${row.diff < 0 ? "under" : "over"}`;
}

// ---------- share links ----------

export function encodeRound(r) {
  return new URLSearchParams({ d: r.decade, t: String(r.target), p: r.priceIsRight ? "1" : "0" }).toString();
}

export function decodeRound(query, pools) {
  const p = new URLSearchParams(query);
  const decade = p.get("d");
  const target = Number(p.get("t"));
  if (!decade || !Object.hasOwn(pools, decade)) return null;
  if (!Number.isInteger(target) || target < 1 || target > MAX_TARGET) return null;
  return { decade, target, priceIsRight: p.get("p") !== "0" };
}
