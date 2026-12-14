import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { rngFrom } from "../site/game.js";
import { skip } from "../site/fx.js";
import {
  POSITIONS, BUDGETS, RESERVE, MAX_RESPINS, AVAIL_MIN, AVAIL_MAX, price, buildPool, spinQueue, roundSeed,
  newDraft, draftPick, respin, legalPicks, blocked, lineup, spent, remaining, draftDone, openSlots,
  simulateLine, simulateLineup, perGame, standings, newMatch, recordRound, matchOver, matchTable,
  encodeSetup, decodeSetup,
} from "../site/fantasy-game.js";

const data = JSON.parse(readFileSync(new URL("../site/nba-stats.json", import.meta.url), "utf8"));
const pool = buildPool(data);

// Every permutation of the five positions: the order a player fills the slots.
function permutations(xs) {
  if (xs.length <= 1) return [xs];
  return xs.flatMap((x, i) => permutations([...xs.slice(0, i), ...xs.slice(i + 1)]).map((p) => [x, ...p]));
}

test("dataset is sane: every decade from the 1950s, known lines present", () => {
  const decades = new Set(data.teams.map((t) => t.d));
  for (let d = 1950; d <= 2020; d += 10) assert.ok(decades.has(d), `missing ${d}s`);
  assert.ok(pool.spinnable.length >= 150, `only ${pool.spinnable.length} spinnable team-decades`);
  for (const id of pool.spinnable) for (const p of POSITIONS) {
    assert.ok(pool.teams[id].lines.some((l) => l.pos === p && l.price <= RESERVE), `${pool.teams[id].label} has no reserve ${p}`);
  }
  const mj = pool.teams.find((t) => t.name === "Chicago Bulls" && t.decade === 1990).lines.find((l) => l.name === "Michael Jordan");
  assert.equal(mj.pos, "SG");
  assert.ok(mj.ppg > 29 && mj.ppg < 32, `Jordan 1990s ppg ${mj.ppg}`);
  for (const t of pool.teams) for (const l of t.lines) {
    assert.ok(l.games >= 40, `${l.name} ${t.label} has ${l.games} games`);
    assert.ok(POSITIONS.includes(l.pos));
  }
});

test("price is monotonic in PRA and five stars cannot fit any budget", () => {
  let prev = 0;
  for (let pra = 0; pra <= 90; pra += 0.1) {
    const p = price(pra);
    assert.ok(p >= prev, `price drops at ${pra}`);
    prev = p;
  }
  assert.deepEqual([10, 20, 30, 40].map(price), [11, 24, 39, 56]);
  assert.ok(price(35) * 5 > Math.max(...BUDGETS));
});

test("one player per position; a filled slot is blocked", () => {
  const team = pool.teams[pool.spinnable[0]];
  let d = newDraft(150);
  const pg = team.lines.find((l) => l.pos === "PG" && !blocked(d, l));
  d = draftPick(d, pg);
  const pg2 = team.lines.find((l) => l.pos === "PG" && l !== pg);
  assert.equal(blocked(d, pg2), "PG filled");
  assert.throws(() => draftPick(d, pg2));
  assert.equal(lineup(d).length, 1);
  assert.equal(d.slots.PG, pg);
});

test("no dead ends: every spin offers a legal pick, across seeds and every pick order", () => {
  const strategies = [
    (legal) => legal.reduce((a, b) => (b.price > a.price ? b : a)),   // spend big
    (legal) => legal.reduce((a, b) => (b.price < a.price ? b : a)),   // spend small
  ];
  const orders = permutations(POSITIONS);
  let drafts = 0;
  const run = (seed, budget, choose, respins = 0, respinWhen = () => false) => {
    const queue = spinQueue(pool, seed);
    let d = newDraft(budget, respins);
    while (!draftDone(d)) {
      assert.ok(d.cursor < queue.length, "ran out of spins");
      const team = pool.teams[queue[d.cursor]];
      const legal = legalPicks(d, team);
      assert.ok(legal.length > 0, `dead end: seed ${seed}, ${team.label}, $${remaining(d)} for ${openSlots(d)}`);
      if (d.respinsLeft > 0 && respinWhen(d)) { d = respin(d); continue; }
      d = draftPick(d, choose(legal));
    }
    assert.equal(lineup(d).length, 5);
    assert.deepEqual(lineup(d).map((l) => l.pos), POSITIONS);
    assert.ok(spent(d) <= budget, `over budget: ${spent(d)} > ${budget}`);
    drafts += 1;
  };
  for (const budget of BUDGETS) {
    // every fill order, greedy at each step, over many seeds
    for (let s = 0; s < 40; s++) {
      const seed = (s * 2654435761) >>> 0;
      for (const order of orders) for (const choose of strategies) {
        run(seed, budget, (legal) => {
          const pos = order.find((p) => legal.some((l) => l.pos === p));
          return choose(legal.filter((l) => l.pos === pos));
        });
      }
    }
    // random legal picks with respins mixed in
    for (let s = 0; s < 400; s++) {
      const rng = rngFrom(s + 7);
      run(s * 7919, budget, (legal) => legal[Math.floor(rng() * legal.length)], MAX_RESPINS, () => rng() < 0.3);
    }
  }
  assert.ok(drafts > 25000);
});

test("spin queue is seeded: same seed same spins, no repeats, rounds differ", () => {
  const a = spinQueue(pool, 42);
  assert.deepEqual(a, spinQueue(pool, 42));
  assert.equal(new Set(a).size, a.length);
  assert.equal(a.length, POSITIONS.length + MAX_RESPINS);
  assert.notDeepEqual(spinQueue(pool, roundSeed(42, 1)), spinQueue(pool, roundSeed(42, 2)));
});

const star = { key: "t:1", pid: 1, name: "Test Star", pos: "SF", games: 600, ppg: 25, rpg: 8, apg: 5, avail: 0.9, pra: 38, price: price(38) };

test("simulation is deterministic for a seed and lineup", () => {
  assert.deepEqual(simulateLine(star, 99), simulateLine(star, 99));
  assert.notDeepEqual(simulateLine(star, 99), simulateLine(star, 100));
  const lines = pool.teams[pool.spinnable[3]].lines.slice(0, 5);
  assert.deepEqual(simulateLineup(lines, 7), simulateLineup(lines, 7));
});

test("simulation is centred on real averages and availability", () => {
  const n = 400;
  let games = 0, pts = 0, reb = 0, ast = 0;
  for (let s = 0; s < n; s++) {
    const sim = simulateLine(star, s);
    games += sim.games; pts += sim.pts; reb += sim.reb; ast += sim.ast;
    assert.ok(sim.pts >= 0 && sim.reb >= 0 && sim.ast >= 0);
  }
  const near = (x, want, tol) => assert.ok(Math.abs(x - want) / want < tol, `${x} vs ${want}`);
  near(games / n, 82 * 0.9, 0.01);
  near(pts / games, 25, 0.015);
  near(reb / games, 8, 0.02);
  near(ast / games, 5, 0.02);
  // availability is clamped: an iron man still misses a game or two, a cameo still plays half
  assert.ok(simulateLine({ ...star, avail: 1 }, 3).games <= 82);
  assert.equal(AVAIL_MIN, 0.5);
  assert.equal(AVAIL_MAX, 0.98);
  const pg = perGame(simulateLine(star, 5));
  assert.ok(pg.ppg > 20 && pg.ppg < 30);
});

test("standings rank by season PRA; ties share the win; match scores 1 per round win", () => {
  const lines = pool.teams[pool.spinnable[0]].lines;
  const a = lines.slice(0, 5);
  const result = standings([{ name: "A", lines: a }, { name: "B", lines: a }, { name: "C", lines: lines.slice(-5) }], 11);
  assert.deepEqual(result.winners.sort(), ["A", "B"]);
  assert.ok(result.rows[0].total >= result.rows[2].total);
  let m = recordRound(newMatch(2), result);
  assert.deepEqual(m.scores, { A: 1, B: 1, C: 0 });
  assert.equal(matchOver(m), false);
  m = recordRound(m, { rows: result.rows, winners: ["C"] });
  assert.equal(matchOver(m), true);
  assert.deepEqual(matchTable(m).leaders.sort(), ["A", "B", "C"]);
});

test("share link round-trips and rejects tampering", () => {
  const s = { seed: 3141592653, budget: 120, respins: 1, rounds: 3 };
  assert.deepEqual(decodeSetup(encodeSetup(s)), s);
  const bad = [
    "s=-1&b=120&x=1&n=1", "s=4294967296&b=120&x=1&n=1", "s=12&b=125&x=1&n=1", "s=12&b=120&x=3&n=1",
    "s=12&b=120&x=1&n=0", "s=12&b=120&x=1&n=11", "s=1e3&b=120&x=1&n=1", "s=12&b=120&x=1", "b=120&x=1&n=1",
    "s=12&b=120&x=1.5&n=1", "",
  ];
  for (const q of bad) assert.equal(decodeSetup(q), null, q);
});

// ---------- page reloads ----------
// A tiny fake DOM so the real fantasy.js can be loaded, driven and reloaded. localStorage and the
// address bar survive a reload; the elements do not.

class FakeEl {
  constructor(tag = "div") {
    this.tag = tag; this.children = []; this.listeners = []; this.dataset = {};
    this.hidden = false; this.disabled = false; this.textContent = ""; this.value = ""; this.className = "";
    const cls = new Set();
    this.classList = { add: (c) => cls.add(c), remove: (c) => cls.delete(c), contains: (c) => cls.has(c),
      toggle: (c, on) => ((on ?? !cls.has(c)) ? cls.add(c) : cls.delete(c)) };
  }
  append(...kids) { this.children.push(...kids.filter((k) => typeof k === "object")); }
  replaceChildren(...kids) { this.children = []; this.append(...kids); }
  addEventListener(type, fn) { this.listeners.push(fn); }
  click() { for (const fn of this.listeners) fn({ target: this }); }
  querySelector(tag) { for (const c of this.children) { if (c.tag === tag) return c; const d = c.querySelector(tag); if (d) return d; } return null; }
  setAttribute() {}
  scrollIntoView() {}
  before() {}
  after() {}
  remove() {}
  closest() { return null; }
  querySelectorAll() { return []; }
  getBoundingClientRect() { return { top: 0 }; }
  get style() { return { setProperty() {} }; }
}

const page = { els: new Map(), storage: new Map(), search: "", loads: 0 };
const g = (name, value) => Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
g("document", {
  getElementById: (id) => page.els.get(id) ?? page.els.set(id, new FakeEl()).get(id),
  createElement: (tag) => new FakeEl(tag),
  querySelectorAll: () => [],
  addEventListener() {},
  documentElement: { style: { setProperty() {} } },
});
g("window", { scrollTo() {}, matchMedia: () => ({ matches: true }) });
g("matchMedia", () => ({ matches: true }));
g("localStorage", {
  getItem: (k) => page.storage.get(k) ?? null,
  setItem: (k, v) => page.storage.set(k, String(v)),
  removeItem: (k) => page.storage.delete(k),
});
g("location", { origin: "https://example.test", pathname: "/fantasy.html", get search() { return page.search; } });
g("history", { replaceState: (_s, _t, url) => { page.search = url.startsWith("?") ? url : ""; } });
g("fetch", async () => ({ json: async () => data }));

const $ = (id) => document.getElementById(id);
const settle = async (done) => { for (let i = 0; i < 2000 && !done(); i++) await new Promise((r) => setTimeout(r, 0)); assert.ok(done(), "page never settled"); };

// A fresh page load: new elements and a fresh copy of fantasy.js, same storage and address bar.
async function load() {
  page.els.clear();
  await import(`../site/fantasy.js?load=${++page.loads}`);
  await settle(() => $("start").disabled === false);
}

// Every player drafts the first legal pick at each spin, then locks in, until the verdict shows.
async function playRound() {
  const players = JSON.parse(page.storage.get("rr.players") || "[]").length || 1;
  for (let turn = 0; turn < players; turn++) {
    if (turn) $("ready").click();
    for (let pick = 0; pick < POSITIONS.length; pick++) {
      $("roster").children.find((li) => li.listeners.length).click();
      $("pick").click();
    }
    $("pick").click(); // lock in
  }
  skip(); // what the reveal's Skip button does
  await settle(() => $("verdict").hidden === false);
}

const savedMatch = () => JSON.parse(page.storage.get("rr.fantasy.match") ?? "null");

test("refresh on the results screen mid-match keeps the score and readies the next round", async () => {
  page.storage.clear();
  page.search = "";
  page.storage.set("rr.players", JSON.stringify(["Ann", "Ben"]));
  await load();
  $("rounds-up").click();
  $("start").click();
  await playRound();
  assert.equal($("again").textContent, "Next round (2 of 2)");
  const before = savedMatch();
  assert.equal(before.played, 1);
  assert.equal(Object.values(before.scores).reduce((a, b) => a + b, 0) >= 1, true);

  await load(); // refresh before tapping Next round
  const after = savedMatch();
  assert.deepEqual(after, before, "the saved match survived the reload");
  assert.equal($("match-card").hidden, false);
  assert.equal($("from-link").hidden, true);
  assert.equal($("m-label").textContent, "Match: Round 2 of 2");
  assert.equal($("start").textContent, "Start round 2 of 2");
  const board = Object.fromEntries($("m-board").children.map((li) => [li.children[0].textContent, Number(li.children.at(-1).textContent)]));
  assert.deepEqual(board, before.scores);

  $("start").click();
  assert.match($("d-label").textContent, /^Round 2 of 2 /);
  assert.equal(page.search, "", "a match keeps its setup out of the address bar");
});

test("a genuine share link still starts fresh over a saved match", async () => {
  const saved = recordRound({ ...newMatch(2), setup: { seed: 99, budget: 120, respins: 1, rounds: 2 } },
    { rows: [{ name: "Ann" }, { name: "Ben" }], winners: ["Ann"] });
  page.storage.set("rr.fantasy.match", JSON.stringify(saved));
  page.search = "";
  await load();
  assert.equal($("match-card").hidden, false, "the saved match loads without a link");
  const link = { seed: 2718281828, budget: 150, respins: 2, rounds: 3 };
  page.search = `?${encodeSetup(link)}`;
  await load();
  assert.equal(savedMatch(), null, "the link replaced the saved match");
  assert.equal($("match-card").hidden, true);
  assert.equal($("from-link").hidden, false);
  assert.equal($("rounds").textContent, "3");
  assert.equal($("start").textContent, "Start the match (3 rounds)");
});

test("a single-round link still works and stays in the address bar through a reload", async () => {
  page.storage.clear();
  page.storage.set("rr.players", JSON.stringify(["Ann", "Ben"]));
  const link = { seed: 1234567, budget: 100, respins: 0, rounds: 1 };
  page.search = `?${encodeSetup(link)}`;
  await load();
  assert.equal($("from-link").hidden, false);
  assert.equal($("start").textContent, "Start the draft");
  $("start").click();
  assert.equal(page.search, `?${encodeSetup(link)}`);
  assert.equal($("d-label").textContent, "$100 cap");
  const firstTeam = $("spin-team").textContent;
  await load(); // a reload mid-draft lands on the same link and the same spins
  $("start").click();
  assert.equal($("spin-team").textContent, firstTeam);
  await playRound();
  assert.equal(savedMatch(), null, "a single round saves no match");
  assert.equal($("again").textContent, "New round");
});
