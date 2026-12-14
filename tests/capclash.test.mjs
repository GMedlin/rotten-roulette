import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createWallets } from "../site/chips.js";
import {
  NIGHT_VERSION, SLOTS, ELIGIBLE, CAP, ERAS, DEEP_ERAS, TEAMS_PER_SLATE, PER_TEAM, MIN_SALARY, DOLLARS_PER_FP,
  CHECKPOINTS, buildSlate, misprice, minFill, emptyLineup, place, remove, blocked, validLineup, spent, openSlots,
  lineupDone, playerNight, playNight, rankRows, pot, payouts, settleId, lineupsHash, encodeLink, decodeLink, checkLink,
} from "../site/capclash-game.js";

const data = JSON.parse(readFileSync(new URL("../site/nba-stats.json", import.meta.url), "utf8"));
const ALL_ERAS = [...ERAS, ...DEEP_ERAS];
const lineupOf = (idx) => Object.fromEntries(SLOTS.map((s, i) => [s, idx[i]]));

// Fill slot by slot with the first legal pick under `pref`, as a careful player would.
function auto(slate, pref) {
  let l = emptyLineup();
  for (const s of SLOTS) {
    const c = slate.players.filter((p) => !blocked(slate, l, s, p)).sort(pref)[0];
    assert.ok(c, `no legal pick for ${s}`);
    l = place(slate, l, s, c.idx);
  }
  return l;
}

test("slate: 8 qualifying teams x top 10, every position covered, same seed same slate", () => {
  for (const era of ALL_ERAS) {
    const a = buildSlate(data, 99, era);
    assert.equal(a.teams.length, TEAMS_PER_SLATE);
    assert.equal(a.players.length, TEAMS_PER_SLATE * PER_TEAM);
    a.players.forEach((p, i) => assert.equal(p.idx, i));
    for (const t of a.teams) {
      const lines = a.players.filter((p) => p.team === t.id);
      assert.deepEqual(new Set(lines.map((p) => p.pos)).size, 5);
    }
    if (era !== "all") assert.ok(a.players.every((p) => String(p.decade) === era));
    else assert.ok(a.players.every((p) => p.decade >= 1980));
    assert.deepEqual(buildSlate(data, 99, era).players.map((p) => [p.key, p.salary]), a.players.map((p) => [p.key, p.salary]));
  }
  assert.throws(() => buildSlate(data, 1, "1950"));
});

test("slate is always fillable under the cap, and the reserve rule never strands a lineup", () => {
  for (const era of ALL_ERAS) {
    for (let s = 0; s < 40; s++) {
      const slate = buildSlate(data, s * 2654435761 >>> 0, era);
      assert.ok(minFill(slate, SLOTS, new Set()) <= CAP, `${era} seed ${s}`);
    }
  }
  // Greedy stars-first, value-first and random-order builds always finish legally.
  for (let s = 0; s < 25; s++) {
    const slate = buildSlate(data, 1000 + s, ALL_ERAS[s % ALL_ERAS.length]);
    for (const pref of [(a, b) => b.salary - a.salary, (a, b) => b.fppg / b.salary - a.fppg / a.salary, (a, b) => (a.idx * 37 + s) % 80 - (b.idx * 37 + s) % 80]) {
      const l = auto(slate, pref);
      assert.ok(lineupDone(l) && validLineup(slate, l));
      assert.ok(spent(slate, l) <= CAP);
    }
  }
});

test("mispricing stays within 0.80-1.20 of $200 per fantasy point, $100 steps, $3,000 floor", () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    const slate = buildSlate(data, seed, "all");
    const factors = slate.players.map((p) => misprice(p, seed));
    assert.ok(factors.every((f) => f >= 0.8 && f < 1.2));
    assert.ok(Math.max(...factors) - Math.min(...factors) > 0.2, "factors actually vary");
    for (const p of slate.players) {
      assert.equal(p.salary % 100, 0);
      assert.ok(p.salary >= MIN_SALARY);
      const fair = p.fppg * DOLLARS_PER_FP;
      if (p.salary > MIN_SALARY) assert.ok(p.salary >= fair * 0.8 - 50 && p.salary <= fair * 1.2 + 50, `${p.name} ${p.salary} vs ${fair}`);
    }
  }
});

test("lineup rules: slot eligibility, one line per person, cap and reserve explained", () => {
  const slate = buildSlate(data, 4242, "all");
  let l = emptyLineup();
  const pg = slate.players.find((p) => p.pos === "PG");
  const c = slate.players.find((p) => p.pos === "C");
  assert.match(blocked(slate, l, "PG", c), /PG takes/);
  assert.equal(blocked(slate, l, "UTIL", c), null);
  assert.equal(blocked(slate, l, "G", pg), null);
  assert.match(blocked(slate, l, "F", pg), /SF or PF/);
  l = place(slate, l, "PG", pg.idx);
  assert.equal(blocked(slate, l, "PG", pg), "PG filled");
  assert.equal(blocked(slate, l, "G", pg), "Already in your lineup");
  assert.deepEqual(openSlots(l), SLOTS.slice(1));
  assert.equal(remove(l, "PG").PG, null);
  // The priciest lines eventually trip the reserve rule with a reason naming the amount.
  let msg = null;
  for (const p of [...slate.players].sort((a, b) => b.salary - a.salary)) {
    for (const s of openSlots(l)) {
      if (!ELIGIBLE[s].includes(p.pos)) continue;
      const why = blocked(slate, l, s, p);
      if (why) { msg = why; break; }
      l = place(slate, l, s, p.idx);
      break;
    }
    if (msg) break;
  }
  assert.match(msg, /^Over (by|the cap by) \$[\d,]+/);
});

test("night: deterministic, quarters add up, hot and cold land near 12% each", () => {
  const slate = buildSlate(data, 31337, "all");
  let hot = 0, cold = 0, n = 0;
  for (const p of slate.players) {
    const a = playerNight(p, slate.seed);
    assert.deepEqual(playerNight(p, slate.seed), a);
    const sum = a.cps.reduce((s, [pt, rb, as]) => [s[0] + pt, s[1] + rb, s[2] + as], [0, 0, 0]);
    assert.deepEqual(sum, [a.pts, a.reb, a.ast]);
    assert.equal(a.cps.length, CHECKPOINTS);
    assert.equal(a.fp, a.pts + 1.25 * a.reb + 1.5 * a.ast);
  }
  for (let seed = 0; seed < 60; seed++) {
    for (const p of buildSlate(data, seed, "2000").players) {
      const m = playerNight(p, seed).mood;
      n++; if (m === "hot") hot++; if (m === "cold") cold++;
    }
  }
  assert.ok(Math.abs(hot / n - 0.12) < 0.02 && Math.abs(cold / n - 0.12) < 0.02, `${hot / n} ${cold / n}`);
});

test("playNight: snapshots climb to the final totals; a shared player scores the same for everyone", () => {
  const slate = buildSlate(data, 8, "1990");
  const a = auto(slate, (x, y) => y.fppg - x.fppg);
  const entries = [{ name: "Ann", lineup: a }, { name: "Bo", lineup: a }, { name: "Cy", lineup: auto(slate, (x, y) => x.salary - y.salary) }];
  const night = playNight(slate, entries);
  assert.equal(night.snapshots.length, CHECKPOINTS);
  for (let c = 1; c < CHECKPOINTS; c++) entries.forEach((_, i) => assert.ok(night.snapshots[c].totals[i] >= night.snapshots[c - 1].totals[i]));
  const last = night.snapshots.at(-1);
  night.boxes.forEach((box, i) => assert.equal(last.totals[i], box.reduce((s, b) => s + b.fp, 0)));
  assert.equal(last.totals[0], last.totals[1]);
  assert.equal(night.final.find((r) => r.id === 0).rank, night.final.find((r) => r.id === 1).rank);
  assert.equal(last.quarter, 4);
  assert.equal(last.clock, "00:00");
});

test("rankRows: ties share a rank and keep the previous order", () => {
  const r = rankRows({ 0: 10, 1: 20, 2: 20, 3: 5 }, [2, 0, 1, 3]);
  assert.deepEqual(r.order, [2, 1, 0, 3]);
  assert.deepEqual(r.rank, { 2: 1, 1: 1, 0: 3, 3: 4 });
});

// Golden nights: a change to pricing, slate or simulation fails here until NIGHT_VERSION is bumped.
const GOLDEN = [
  { seed: 1, era: "all", team0: "1980s Atlanta Hawks", idx: [[31, 20, 70, 61, 60, 17, 16, 15], [65, 50, 10, 1, 55, 56, 54, 26], [17, 19, 16, 78, 15, 8, 18, 14]], totals: [["Ann", 262], ["Bo", 252], ["Cy", 134]] },
  { seed: 20261213, era: "1990", team0: "1990s Charlotte Hornets", idx: [[40, 10, 11, 70, 1, 67, 77, 79], [43, 4, 23, 70, 49, 17, 8, 62], [17, 79, 77, 19, 76, 73, 78, 75]], totals: [["Ann", 260.25], ["Bo", 252.5], ["Cy", 121.75]] },
  { seed: 777, era: "1960", team0: "1960s Atlanta Hawks", idx: [[28, 69, 49, 29, 17, 8, 77, 26], [19, 72, 71, 51, 48, 11, 37, 0], [9, 8, 26, 77, 27, 19, 7, 17]], totals: [["Bo", 268.5], ["Ann", 251.25], ["Cy", 128.75]] },
];

test(`golden nights (NIGHT_VERSION ${NIGHT_VERSION}, data ${data.built})`, () => {
  assert.equal(NIGHT_VERSION, 1, "bumped NIGHT_VERSION: re-pin GOLDEN below");
  for (const g of GOLDEN) {
    const slate = buildSlate(data, g.seed, g.era);
    assert.equal(slate.teams[0].label, g.team0);
    const entries = ["Ann", "Bo", "Cy"].map((name, i) => ({ name, lineup: lineupOf(g.idx[i]) }));
    assert.ok(entries.every((e) => validLineup(slate, e.lineup)));
    assert.deepEqual(playNight(slate, entries).final.map((r) => [r.name, r.total]), g.totals);
  }
});

test("payouts: winner takes it under 4, 60/30/10 from 4, ties pool and split, every chip paid", () => {
  const f = (totals) => {
    const r = rankRows(Object.fromEntries(totals.map((t, i) => [i, t])), totals.map((_, i) => i));
    return r.order.map((id) => ({ id, rank: r.rank[id] }));
  };
  assert.equal(pot(25, 3), 75);
  assert.deepEqual(payouts(25, f([10, 30, 20])), { 0: 0, 1: 75, 2: 0 });
  assert.deepEqual(payouts(25, f([30, 30, 20])), { 0: 38, 1: 37, 2: 0 });
  assert.deepEqual(payouts(25, f([40, 30, 20, 10])), { 0: 60, 1: 30, 2: 10, 3: 0 });
  assert.deepEqual(payouts(25, f([40, 40, 20, 10])), { 0: 45, 1: 45, 2: 10, 3: 0 });
  assert.deepEqual(payouts(25, f([40, 30, 30, 30])), { 0: 60, 1: 14, 2: 13, 3: 13 });
  assert.deepEqual(payouts(0, f([1, 2])), { 0: 0, 1: 0 });
  for (let n = 1; n <= 12; n++) {
    for (const fee of [0, 1, 7, 25, 33, 100]) {
      for (let k = 0; k < 5; k++) {
        const totals = Array.from({ length: n }, (_, i) => ((i * 7 + k * 3) % 4) * 10);
        const out = payouts(fee, f(totals));
        assert.equal(Object.values(out).reduce((a, b) => a + b, 0), pot(fee, n), `n ${n} fee ${fee}`);
        assert.ok(Object.values(out).every((v) => Number.isInteger(v) && v >= 0));
      }
    }
  }
});

test("settlement with wallets pays once and conserves chips", () => {
  const mem = new Map();
  const storage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  const w = createWallets({ storage, now: () => Date.UTC(2026, 11, 13) });
  const names = ["Ann", "Bo", "Cy", "Di"];
  w.payout("Ann", 1, "seed"); // everyone starts at 1,000; Ann has 1,001
  const fee = w.affordableFee(names, 50);
  assert.equal(fee, 50);
  const final = [{ id: 2, rank: 1 }, { id: 0, rank: 2 }, { id: 3, rank: 3 }, { id: 1, rank: 4 }];
  const out = payouts(fee, final);
  const entries = names.map((name) => ({ name, lineup: lineupOf([0, 1, 2, 3, 4, 5, 6, 7]) }));
  const id = settleId(5, entries);
  const settle = () => w.settleOnce(id, () => {
    for (const n of names) w.stake(n, fee, "Cap Clash entry");
    names.forEach((n, i) => w.payout(n, out[i], "Cap Clash"));
  });
  const before = names.reduce((s, n) => s + w.balance(n), 0);
  assert.equal(settle(), true);
  assert.equal(settle(), false);
  assert.deepEqual(names.map((n) => w.balance(n)), [1001 - 50 + 60, 950, 1000 - 50 + 120, 950 + 20]);
  assert.equal(names.reduce((s, n) => s + w.balance(n), 0), before);
  assert.notEqual(lineupsHash(entries), lineupsHash([...entries].reverse()));
});

test("share link round-trips and rejects tampering", () => {
  const slate = buildSlate(data, 123456, "2010");
  const entries = [
    { name: "Ann Lee", lineup: auto(slate, (a, b) => b.fppg - a.fppg) },
    { name: "Bo~Z", lineup: auto(slate, (a, b) => a.salary - b.salary) },
  ];
  const q = encodeLink({ seed: 123456, era: "2010", built: data.built, entries });
  const d = decodeLink(q);
  assert.equal(d.seed, 123456);
  assert.equal(d.era, "2010");
  assert.equal(d.built, data.built);
  assert.equal(d.version, NIGHT_VERSION);
  assert.deepEqual(checkLink(slate, d.lines), entries);
  // A slate link carries no lineups.
  assert.deepEqual(decodeLink(encodeLink({ seed: 1, era: "all", built: data.built })).lines, []);
  const bad = [
    q.replace("s=123456", "s=abc"), q.replace("s=123456", "s=99999999999"), q.replace("e=2010", "e=1950"),
    q.replace(`b=${data.built}`, "b=yesterday"), q.replace(`v=${NIGHT_VERSION}`, "v=x"),
    `${q}&l=Ann%20Lee~1.2.3.4.5.6.7.8`, `${q}&l=~1.2.3.4.5.6.7.8`, `${q}&l=Zed~1.2.3`,
  ];
  for (const b of bad) assert.equal(decodeLink(b), null, b);
  // Well-formed but illegal lineups: swapped slots, a repeated person, out of range, over the cap.
  const swap = d.lines.map((l) => ({ ...l, idx: [l.idx[4], ...l.idx.slice(1, 4), l.idx[0], ...l.idx.slice(5)] }));
  assert.equal(checkLink(slate, swap), null);
  assert.equal(checkLink(slate, [{ name: "X", idx: [...d.lines[0].idx.slice(0, 7), d.lines[0].idx[5]] }]), null);
  assert.equal(checkLink(slate, [{ name: "X", idx: [...d.lines[0].idx.slice(0, 7), 999] }]), null);
  const rich = auto(slate, (a, b) => b.salary - a.salary);
  assert.ok(validLineup(slate, rich));
  const pricey = slate.players.filter((p) => p.pos === "C").sort((a, b) => b.salary - a.salary);
  const over = { ...rich, C: pricey.find((p) => p.idx !== rich.UTIL && p.pid !== slate.players[rich.UTIL].pid).idx };
  if (spent(slate, over) > CAP) assert.equal(validLineup(slate, over), false);
});
