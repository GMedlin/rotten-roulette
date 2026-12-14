// Cap Clash: salary-cap daily fantasy, pure logic, no DOM. Imported by capclash.js and
// tests/capclash.test.mjs. Every random draw takes an explicit seed.
//
// A slate is 8 team-decades x each team's top 10 by fantasy points per game. Salaries are
// mispriced by a seeded 0.80-1.20 factor around $200 per fantasy point, so spotting the
// underrated is the skill. Each person builds an 8-slot lineup under a $50,000 cap; then
// one simulated night scores every lineup, revealed in 16 checkpoints.

import { rngFrom } from "./game.js";

// Bump when anything that changes a night's numbers changes (pricing, slate, simulation):
// old share links then show the stale-link message, and the golden tests say so.
export const NIGHT_VERSION = 1;

export const POSITIONS = ["PG", "SG", "SF", "PF", "C"];
export const SLOTS = ["PG", "SG", "SF", "PF", "C", "G", "F", "UTIL"];
export const ELIGIBLE = {
  PG: ["PG"], SG: ["SG"], SF: ["SF"], PF: ["PF"], C: ["C"],
  G: ["PG", "SG"], F: ["SF", "PF"], UTIL: POSITIONS,
};
export const SLOT_HINT = {
  PG: "Point guards", SG: "Shooting guards", SF: "Small forwards", PF: "Power forwards", C: "Centers",
  G: "PG or SG", F: "SF or PF", UTIL: "Any position",
};
export const CAP = 50000;
export const TEAMS_PER_SLATE = 8;
export const PER_TEAM = 10;
export const DOLLARS_PER_FP = 200;
export const MIN_SALARY = 3000;
export const MISPRICE_MIN = 0.8;
export const MISPRICE_MAX = 1.2;
export const HOT = { share: 0.12, factor: 1.35 };
export const COLD = { share: 0.12, factor: 0.65 };
export const QUARTERS = 4;
export const PER_QUARTER = 4;
export const CHECKPOINTS = QUARTERS * PER_QUARTER;
export const CLOCK = ["09:00", "06:00", "03:00", "00:00"];
export const ERAS = ["1980", "1990", "2000", "2010", "2020", "all"];
export const DEEP_ERAS = ["1960", "1970"];
export const DEFAULT_ERA = "all";
export const FEES = [0, 25, 50, 100];
export const DEFAULT_FEE = 25;
export const MAX_ENTRANTS = 12;
export const SPLIT = [60, 30, 10]; // top-three split with 4+ entrants; fewer, winner takes the pot

export const eraLabel = (e) => (e === "all" ? "All-time" : `${e}s`);
export const validEra = (e) => ERAS.includes(e) || DEEP_ERAS.includes(e);

// Fantasy points from a per-game or counting line. Kept in quarter points (integers) inside.
export const fpOf = (pts, reb, ast) => pts + 1.25 * reb + 1.5 * ast;
const fp4 = (pts, reb, ast) => 4 * pts + 5 * reb + 6 * ast;

// Mix an integer seed with a string into a 32-bit seed.
export function mix(a, b) {
  let h = 2166136261 ^ (a >>> 0);
  const s = String(b);
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 13), 0x5bd1e995);
  return (h ^ (h >>> 15)) >>> 0;
}

export const newSeed = () => Math.floor(Math.random() * 2 ** 32);

function inEra(decade, era) {
  if (era === "all") return decade >= 1980;
  return decade === Number(era);
}

// ---------- the slate ----------

// data: site/nba-stats.json. Returns { seed, era, teams, players } where players are in a
// stable order (team, then fantasy points) and `idx` is their position in that list.
export function buildSlate(data, seed, era = DEFAULT_ERA) {
  if (!validEra(era)) throw new Error(`Unknown era ${era}`);
  const candidates = [];
  data.teams.forEach((t, ti) => {
    if (!inEra(t.d, era)) return;
    const lines = t.l.map(([pid, pos, games, pts, reb, ast]) => ({
      key: `${ti}:${pid}`, team: ti, pid, name: data.players[pid], pos: POSITIONS[pos],
      games, pts, reb, ast, fppg: Math.round(fpOf(pts, reb, ast) * 10) / 10,
      label: `${t.d}s ${t.n}`, teamName: t.n, decade: t.d,
    })).sort((a, b) => b.fppg - a.fppg || a.pid - b.pid).slice(0, PER_TEAM);
    if (POSITIONS.every((p) => lines.some((l) => l.pos === p))) candidates.push({ id: ti, name: t.n, decade: t.d, lines });
  });
  if (candidates.length < TEAMS_PER_SLATE) throw new Error(`Only ${candidates.length} teams qualify for ${era}`);
  const rng = rngFrom(mix(seed, `slate:${era}`));
  for (let i = 0; i < TEAMS_PER_SLATE; i++) {
    const j = i + Math.floor(rng() * (candidates.length - i));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }
  const teams = candidates.slice(0, TEAMS_PER_SLATE).sort((a, b) => a.decade - b.decade || a.name.localeCompare(b.name));
  const players = teams.flatMap((t) => t.lines).map((l, idx) => ({ ...l, idx, salary: salary(l, seed) }));
  return {
    seed, era, players,
    teams: teams.map((t) => ({ id: t.id, label: `${t.decade}s ${t.name}` })),
    byKey: new Map(players.map((p) => [p.key, p])),
  };
}

// The seeded mispricing factor for one line, 0.80-1.20.
export const misprice = (line, seed) => MISPRICE_MIN + (MISPRICE_MAX - MISPRICE_MIN) * rngFrom(mix(seed, `price:${line.key}`))();

export function salary(line, seed) {
  const raw = line.fppg * DOLLARS_PER_FP * misprice(line, seed);
  return Math.max(MIN_SALARY, Math.round(raw / 100) * 100);
}

// ---------- lineups ----------
// A lineup is { PG: idx|null, ..., UTIL: idx|null } of slate player indexes.

export const emptyLineup = () => Object.fromEntries(SLOTS.map((s) => [s, null]));
export const picked = (slate, lineup) => SLOTS.map((s) => lineup[s]).filter((i) => i != null).map((i) => slate.players[i]);
export const spent = (slate, lineup) => picked(slate, lineup).reduce((s, p) => s + p.salary, 0);
export const capLeft = (slate, lineup) => CAP - spent(slate, lineup);
export const openSlots = (lineup) => SLOTS.filter((s) => lineup[s] == null);
export const lineupDone = (lineup) => openSlots(lineup).length === 0;
export const fits = (slot, player) => ELIGIBLE[slot].includes(player.pos);

// Cheapest way to fill `slots` from players not yet used (by person). Infinity if impossible.
// Exact: depth-first over the most restrictive slots first, with a cost bound. Only the
// cheapest few lines per position can ever matter, which keeps the search tiny.
export function minFill(slate, slots, usedPids) {
  if (!slots.length) return 0;
  const k = slots.length;
  const cheap = {};
  for (const pos of POSITIONS) {
    cheap[pos] = slate.players.filter((p) => p.pos === pos && !usedPids.has(p.pid))
      .sort((a, b) => a.salary - b.salary).slice(0, k + 2);
  }
  const order = [...slots].sort((a, b) => ELIGIBLE[a].length - ELIGIBLE[b].length);
  const options = order.map((s) => ELIGIBLE[s].flatMap((pos) => cheap[pos]).sort((a, b) => a.salary - b.salary));
  // lb[i]: the cheapest the slots from i on could cost, ignoring clashes (a lower bound).
  const lb = Array(order.length + 1).fill(0);
  for (let i = order.length - 1; i >= 0; i--) lb[i] = lb[i + 1] + (options[i][0]?.salary ?? Infinity);
  let best = Infinity;
  const used = new Set();
  (function dfs(i, cost) {
    if (cost + lb[i] >= best) return;
    if (i === order.length) { best = cost; return; }
    for (const p of options[i]) {
      if (cost + p.salary + lb[i + 1] >= best) break;
      if (used.has(p.pid)) continue;
      used.add(p.pid);
      dfs(i + 1, cost + p.salary);
      used.delete(p.pid);
    }
  })(0, 0);
  return best;
}

// Least the open slots other than `except` will cost, given who is already in.
export function reserveFor(slate, lineup, except = null, extraPid = null) {
  const used = new Set(picked(slate, lineup).map((p) => p.pid));
  if (extraPid != null) used.add(extraPid);
  return minFill(slate, openSlots(lineup).filter((s) => s !== except), used);
}

// Why `player` can't go into `slot` right now, or null when it can.
export function blocked(slate, lineup, slot, player) {
  if (lineup[slot] != null) return `${slot} filled`;
  if (!fits(slot, player)) return `${slot} takes ${SLOT_HINT[slot]}`;
  if (picked(slate, lineup).some((p) => p.pid === player.pid)) return "Already in your lineup";
  const rest = openSlots(lineup).length - 1;
  const reserve = reserveFor(slate, lineup, slot, player.pid);
  if (!Number.isFinite(reserve)) return "Leaves an open slot no one can fill";
  const room = capLeft(slate, lineup) - reserve;
  if (player.salary > room) {
    return rest ? `Over by ${dollars(player.salary - room)}: keep ${dollars(reserve)} for ${rest} open slot${rest > 1 ? "s" : ""}`
      : `Over the cap by ${dollars(player.salary - room)}`;
  }
  return null;
}

export function place(slate, lineup, slot, idx) {
  const why = blocked(slate, lineup, slot, slate.players[idx]);
  if (why) throw new Error(why);
  return { ...lineup, [slot]: idx };
}

export const remove = (lineup, slot) => ({ ...lineup, [slot]: null });

// A complete, legal lineup: every slot filled with an eligible line, one line per person, under the cap.
export function validLineup(slate, lineup) {
  if (!lineup || typeof lineup !== "object") return false;
  const pids = new Set();
  let cost = 0;
  for (const s of SLOTS) {
    const i = lineup[s];
    if (!Number.isInteger(i) || i < 0 || i >= slate.players.length) return false;
    const p = slate.players[i];
    if (!fits(s, p) || pids.has(p.pid)) return false;
    pids.add(p.pid);
    cost += p.salary;
  }
  return cost <= CAP;
}

export const dollars = (n) => `$${Math.round(n).toLocaleString("en-US")}`;

// ---------- the night ----------

function normal(rng) {
  let u = 0;
  while (u === 0) u = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rng());
}

// Gamma(shape k, mean m), Marsaglia-Tsang (copied from fantasy-game.js).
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

const SHAPE = { pts: 8, reb: 6, ast: 4 }; // points steadiest, assists swingiest

// One player's night. The final line is drawn first, then split into 16 checkpoints
// from the same per-player stream. Same seed, same night in every lineup that has him.
export function playerNight(player, seed) {
  const rng = rngFrom(mix(seed, `night:${player.key}`));
  const r = rng();
  const mood = r < HOT.share ? "hot" : r < HOT.share + COLD.share ? "cold" : null;
  const f = mood === "hot" ? HOT.factor : mood === "cold" ? COLD.factor : 1;
  const pts = Math.round(gamma(rng, SHAPE.pts, player.pts) * f);
  const reb = Math.round(gamma(rng, SHAPE.reb, player.reb) * f);
  const ast = Math.round(gamma(rng, SHAPE.ast, player.ast) * f);
  const cps = Array.from({ length: CHECKPOINTS }, () => [0, 0, 0]);
  [pts, reb, ast].forEach((n, stat) => {
    for (let i = 0; i < n; i++) cps[Math.floor(rng() * CHECKPOINTS)][stat] += 1;
  });
  return { pts, reb, ast, fp: fpOf(pts, reb, ast), mood, cps };
}

// Competition ranking (1, 1, 3). Ties keep `prevOrder` (ids), so the board never shuffles a tie.
export function rankRows(totals, prevOrder) {
  const pos = new Map(prevOrder.map((id, i) => [id, i]));
  const ids = [...prevOrder].sort((a, b) => totals[b] - totals[a] || pos.get(a) - pos.get(b));
  const rank = {};
  ids.forEach((id, i) => { rank[id] = i > 0 && totals[id] === totals[ids[i - 1]] ? rank[ids[i - 1]] : i + 1; });
  return { order: ids, rank };
}

// entries: [{ name, lineup }] in lock order; ids are their indexes.
// Returns the whole night: per-entry box scores, 16 snapshots and the final standings.
export function playNight(slate, entries) {
  const nights = new Map();
  const night = (p) => {
    if (!nights.has(p.key)) nights.set(p.key, playerNight(p, slate.seed));
    return nights.get(p.key);
  };
  const boxes = entries.map((e) => picked(slate, e.lineup).map((p) => ({ player: p, ...night(p) })));
  const cum4 = entries.map(() => 0);
  let order = entries.map((_, i) => i);
  let leader = null;
  const snapshots = [];
  const rostered = [...new Map(boxes.flat().map((b) => [b.player.key, b])).values()];
  for (let c = 0; c < CHECKPOINTS; c++) {
    boxes.forEach((box, i) => { for (const b of box) cum4[i] += fp4(...b.cps[c]); });
    const totals = cum4.map((v) => v / 4);
    const prevRank = snapshots.length ? snapshots[snapshots.length - 1].rank : null;
    const ranked = rankRows(totals, order);
    order = ranked.order;
    const top = order.filter((id) => ranked.rank[id] === 1);
    const newLeader = top.length === 1 && totals[top[0]] > 0 ? top[0] : null;
    const leadChange = newLeader != null && newLeader !== leader;
    if (newLeader != null) leader = newLeader;
    let play = null;
    for (const b of rostered) {
      const [pt, rb, as] = b.cps[c];
      const gain = fp4(pt, rb, as);
      if (gain > 0 && (!play || gain > play.gain4)) play = { key: b.player.key, name: b.player.name, pts: pt, reb: rb, ast: as, gain4: gain };
    }
    if (play) {
      play.gain = play.gain4 / 4;
      play.owners = entries.map((e, i) => i).filter((i) => boxes[i].some((b) => b.player.key === play.key));
      delete play.gain4;
    }
    snapshots.push({
      c, quarter: Math.floor(c / PER_QUARTER) + 1, clock: CLOCK[c % PER_QUARTER],
      totals, order: [...order], rank: ranked.rank, prevRank,
      leadChange: leadChange && entries.length > 1 ? leader : null, play,
    });
  }
  const last = snapshots[snapshots.length - 1];
  const final = last.order.map((id) => ({ id, name: entries[id].name, total: last.totals[id], rank: last.rank[id] }));
  return { boxes, snapshots, final };
}

// ---------- chips ----------

export const pot = (fee, n) => Math.max(0, Math.floor(fee)) * n;
export const payoutRule = (n) => (n >= 4 ? "Top three split the pot 60/30/10." : "Winner takes the pot.");

// final: [{ id, rank }] best-first; ids are lock-order indexes. Returns payout per id.
// Tied entrants pool the prizes of the places they occupy and split them evenly; the odd
// chips go to the earliest to lock in. Every chip in the pot is paid out.
export function payouts(fee, final) {
  const n = final.length;
  const total = pot(fee, n);
  const shares = n >= 4 ? SPLIT : [100];
  const places = shares.map((s) => Math.floor((total * s) / 100));
  places[places.length - 1] += total - places.reduce((a, b) => a + b, 0);
  const out = Object.fromEntries(final.map((r) => [r.id, 0]));
  let i = 0;
  while (i < n) {
    const group = final.filter((r) => r.rank === final[i].rank).map((r) => r.id).sort((a, b) => a - b);
    const prize = places.slice(i, i + group.length).reduce((a, b) => a + b, 0);
    const each = Math.floor(prize / group.length);
    let odd = prize - each * group.length;
    for (const id of group) out[id] = each + (odd-- > 0 ? 1 : 0);
    i += group.length;
  }
  return out;
}

// A short stable fingerprint of who locked what, for the settlement id.
export function lineupsHash(entries) {
  const s = entries.map((e) => `${e.name}:${SLOTS.map((k) => e.lineup[k]).join(".")}`).join("|");
  return mix(0x9e3779b9, s).toString(36);
}
export const settleId = (seed, entries) => `capclash:${seed}:${lineupsHash(entries)}`;

// ---------- share links ----------
// s seed, e era, b data build date, v night version; each l is "Name~i.i.i.i.i.i.i.i" in
// slot order. Without l it is a slate to play; with l it is a replay that never pays.

export function encodeLink({ seed, era, built, entries = [] }) {
  const p = new URLSearchParams({ s: String(seed), e: era, b: built, v: String(NIGHT_VERSION) });
  for (const e of entries) p.append("l", `${e.name}~${SLOTS.map((k) => e.lineup[k]).join(".")}`);
  return p.toString();
}

// Returns { seed, era, built, version, lines: [{ name, idx: [8 numbers] }] } or null when malformed.
// Check `version` and `built` against the page, then `checkLink` against the slate.
export function decodeLink(query) {
  const p = new URLSearchParams(query);
  const s = p.get("s") || "";
  if (!/^\d{1,10}$/.test(s) || Number(s) >= 2 ** 32) return null;
  const era = p.get("e") || "";
  if (!validEra(era)) return null;
  const built = p.get("b") || "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(built)) return null;
  const v = p.get("v") || "";
  if (!/^\d{1,4}$/.test(v)) return null;
  const lines = [];
  for (const raw of p.getAll("l")) {
    const cut = raw.lastIndexOf("~");
    if (cut < 1) return null;
    const name = raw.slice(0, cut).trim();
    const idx = raw.slice(cut + 1).split(".");
    if (!name || name.length > 20 || idx.length !== SLOTS.length || !idx.every((x) => /^\d{1,3}$/.test(x))) return null;
    lines.push({ name, idx: idx.map(Number) });
  }
  if (lines.length > MAX_ENTRANTS) return null;
  const folded = lines.map((l) => l.name.toLowerCase());
  if (new Set(folded).size !== folded.length) return null;
  return { seed: Number(s), era, built, version: Number(v), lines };
}

// Lineups from a decoded link against its slate, or null if any is not a legal lineup.
export function checkLink(slate, lines) {
  const entries = lines.map((l) => ({ name: l.name, lineup: Object.fromEntries(SLOTS.map((k, i) => [k, l.idx[i]])) }));
  return entries.every((e) => validLineup(slate, e.lineup)) ? entries : null;
}
