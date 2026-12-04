// NBA Fantasy Draft: pure logic, no DOM. Imported by fantasy.js and tests/fantasy.test.mjs.
//
// A round: one seeded queue of spins (a franchise in a decade). Each player drafts five
// players, one per position, from the spins in queue order, under a fixed budget. Every
// lineup then plays a simulated 82-game season; the highest season points + rebounds +
// assists (PRA) total wins.

import { rngFrom, newMatch, matchOver, matchTable, validMatch, MAX_ROUNDS } from "./game.js";

export { newMatch, matchOver, matchTable, validMatch, MAX_ROUNDS };

export const POSITIONS = ["PG", "SG", "SF", "PF", "C"];
export const BUDGETS = [100, 120, 150];
export const DEFAULT_BUDGET = 120;
export const MAX_RESPINS = 2;
export const SEASON_GAMES = 82;
// Only team-decades with a player priced at or under RESERVE at every position are
// spun, and a pick must leave RESERVE for each other open slot, so every spin has a
// legal pick (see the no-dead-end test). $14 keeps 170 of the 220 team-decades.
// The same person can be drafted twice only as two different team-decade lines at two
// different positions; blocking that could strand the reserve pick, so it is allowed.
export const RESERVE = 14;
export const AVAIL_MIN = 0.5;
export const AVAIL_MAX = 0.98;

// Price in dollars from per-game PRA: PRA + PRA^2/100, rounded, at least $1.
// Non-decreasing in PRA, and stars cost more per point than role players, so five
// stars never fit the budget: 10 PRA is $11, 20 is $24, 30 is $39, 40 is $56.
export function price(pra) {
  return Math.max(1, Math.round(pra + (pra * pra) / 100));
}

export const decadeLabel = (d) => `${d}s`;

// data: site/nba-stats.json. Lines become objects; spins are the team-decades that
// pass the no-dead-end rule.
export function buildPool(data) {
  const teams = data.teams.map((t, ti) => {
    const label = `${decadeLabel(t.d)} ${t.n}`;
    const lines = t.l.map(([pid, pos, games, ppg, rpg, apg, avail]) => {
      const pra = Math.round((ppg + rpg + apg) * 10) / 10;
      return {
        key: `${ti}:${pid}`, team: ti, pid, name: data.players[pid], pos: POSITIONS[pos],
        games, ppg, rpg, apg, avail, pra, price: price(pra), label,
      };
    });
    return { id: ti, name: t.n, decade: t.d, label, lines };
  });
  const spinnable = teams.filter((t) => POSITIONS.every(
    (p) => t.lines.some((l) => l.pos === p && l.price <= RESERVE),
  )).map((t) => t.id);
  const byKey = new Map(teams.flatMap((t) => t.lines.map((l) => [l.key, l])));
  return { teams, spinnable, byKey };
}

// Mix two integers into a 32-bit seed (round seeds, per-line simulation seeds).
export function mix(a, b) {
  let h = 2166136261 ^ (a >>> 0);
  const s = String(b);
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 13), 0x5bd1e995);
  return (h ^ (h >>> 15)) >>> 0;
}

export const roundSeed = (seed, roundNo) => mix(seed, `round-${roundNo}`);

// The round's spins: a seeded shuffle of the spinnable team-decades, no repeats.
// Five picks plus any respins all draw from this one queue, in order.
export function spinQueue(pool, seed, length = POSITIONS.length + MAX_RESPINS) {
  const rng = rngFrom(seed);
  const ids = [...pool.spinnable];
  const n = Math.min(length, ids.length);
  for (let i = 0; i < n; i++) {
    const j = i + Math.floor(rng() * (ids.length - i));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  return ids.slice(0, n);
}

// ---------- drafting ----------

export function newDraft(budget, respins = 0) {
  return { budget, slots: Object.fromEntries(POSITIONS.map((p) => [p, null])), cursor: 0, respinsLeft: respins };
}

export const lineup = (draft) => POSITIONS.map((p) => draft.slots[p]).filter(Boolean);
export const spent = (draft) => lineup(draft).reduce((s, l) => s + l.price, 0);
export const remaining = (draft) => draft.budget - spent(draft);
export const openSlots = (draft) => POSITIONS.filter((p) => !draft.slots[p]);
export const draftDone = (draft) => openSlots(draft).length === 0;

// Most a pick can cost now: the rest of the budget, minus RESERVE held back for every
// other open slot.
export const maxPrice = (draft) => remaining(draft) - RESERVE * (openSlots(draft).length - 1);

// Why a line can't be drafted right now, or null when it can.
export function blocked(draft, line) {
  if (draftDone(draft)) return "Lineup full";
  if (draft.slots[line.pos]) return `${line.pos} filled`;
  if (line.price > maxPrice(draft)) return "Over budget";
  return null;
}

export const legalPicks = (draft, team) => team.lines.filter((l) => !blocked(draft, l));

export function draftPick(draft, line) {
  const why = blocked(draft, line);
  if (why) throw new Error(why);
  return { ...draft, slots: { ...draft.slots, [line.pos]: line }, cursor: draft.cursor + 1 };
}

export function respin(draft) {
  if (draft.respinsLeft <= 0) throw new Error("No respins left");
  return { ...draft, respinsLeft: draft.respinsLeft - 1, cursor: draft.cursor + 1 };
}

// ---------- simulation ----------

function normal(rng) {
  let u = 0;
  while (u === 0) u = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rng());
}

// Gamma(shape k, mean m), Marsaglia-Tsang: never negative, mean exactly m.
function gamma(rng, k, m) {
  if (m <= 0) return 0;
  const d = k - 1 / 3;
  const c = 1 / Math.sqrt(9 * d);
  for (;;) {
    const x = normal(rng);
    const v = (1 + c * x) ** 3;
    if (v <= 0) continue;
    if (Math.log(rng()) < 0.5 * x * x + d - d * v + d * Math.log(v)) return (d * v * m) / k;
  }
}

// Game-to-game spread: higher shape is steadier. Points vary least (about 35%),
// assists most (about 50%).
const SHAPE = { pts: 8, reb: 6, ast: 4 };

export const availability = (line) => Math.min(AVAIL_MAX, Math.max(AVAIL_MIN, line.avail));

// One player's simulated season. Seeded by the round seed and the line, so the same
// player gets the same season in every lineup that drafted him that round.
export function simulateLine(line, seed) {
  const rng = rngFrom(mix(seed, line.key));
  const p = availability(line);
  let games = 0, pts = 0, reb = 0, ast = 0;
  for (let g = 0; g < SEASON_GAMES; g++) {
    if (rng() >= p) continue;
    games += 1;
    pts += Math.round(gamma(rng, SHAPE.pts, line.ppg));
    reb += Math.round(gamma(rng, SHAPE.reb, line.rpg));
    ast += Math.round(gamma(rng, SHAPE.ast, line.apg));
  }
  return { games, pts, reb, ast, pra: pts + reb + ast };
}

export function simulateLineup(lines, seed) {
  const players = lines.map((line) => ({ line, ...simulateLine(line, seed) }));
  return { players, total: players.reduce((s, p) => s + p.pra, 0) };
}

const per = (n, g) => (g ? n / g : 0);
export const perGame = (sim) => ({ ppg: per(sim.pts, sim.games), rpg: per(sim.reb, sim.games), apg: per(sim.ast, sim.games) });

// entries: [{ name, lines }]. Rows best-first; `winners` share the top total.
export function standings(entries, seed) {
  const rows = entries.map((e) => ({ name: e.name, lines: e.lines, ...simulateLineup(e.lines, seed) }))
    .sort((a, b) => b.total - a.total);
  return { rows, winners: rows.filter((r) => r.total === rows[0].total).map((r) => r.name) };
}

// ---------- matches ----------
// Round win is 1 point (no dead-on bonus here). Same match shape as the movie game,
// so validMatch, matchOver and matchTable apply; `hands` is unused and stays empty.

export function recordRound(match, result) {
  const scores = { ...match.scores };
  for (const r of result.rows) scores[r.name] = scores[r.name] ?? 0;
  const last = {};
  for (const name of result.winners) { scores[name] += 1; last[name] = 1; }
  return { ...match, played: match.played + 1, scores, last };
}

// ---------- share links ----------
// s = seed, b = budget, x = respins, n = rounds. Same link, same spins on every phone.

export function encodeSetup(s) {
  return new URLSearchParams({ s: String(s.seed), b: String(s.budget), x: String(s.respins), n: String(s.rounds) }).toString();
}

export function decodeSetup(query) {
  const p = new URLSearchParams(query);
  const digits = (k) => (/^\d{1,10}$/.test(p.get(k) || "") ? Number(p.get(k)) : NaN);
  const seed = digits("s");
  const budget = digits("b");
  const respins = digits("x");
  const rounds = digits("n");
  if (!(seed >= 0 && seed < 2 ** 32)) return null;
  if (!BUDGETS.includes(budget)) return null;
  if (!(respins >= 0 && respins <= MAX_RESPINS)) return null;
  if (!(rounds >= 1 && rounds <= MAX_ROUNDS)) return null;
  return { seed, budget, respins, rounds };
}

export const newSeed = () => Math.floor(Math.random() * 2 ** 32);
