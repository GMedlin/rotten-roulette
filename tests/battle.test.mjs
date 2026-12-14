import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  buildRoster, fight, odds, edge, maxHp, TAGS, STATS, SIM_VERSION, snakeSeat, draftOrder, firstRound,
  crewBattle, playRound, recordRound, newMatch, dealPool, famous, FAMOUS, poolSize, shuffle, subSeed, parseSeed,
  encodeQuick, decodeQuick, encodeResults, decodeResults, search, callouts, eventLine,
} from "../site/battle-game.js";

const data = JSON.parse(readFileSync(new URL("../site/battle-roster.json", import.meta.url), "utf8"));
const roster = buildRoster(data);
const L = roster.list;
const real = L.filter((f) => !f.joke);
const card = (o = {}, tags = [], beats = [], weak = []) => ({
  name: "x", tags, beats, weak, stats: { power: 5, speed: 5, toughness: 5, skill: 5, special: 5, ...o },
});
const REF = 4000; // reference matchups run long so band edges are not seed luck

test("roster: size, schema, vocabulary, unique ids", () => {
  assert.ok(L.length >= 50 && L.length <= 2500, `roster has ${L.length}`);
  assert.equal(new Set(L.map((f) => f.id)).size, L.length);
  // Names repeat across series (three Zeros); name plus series may not.
  assert.equal(new Set(L.map((f) => `${f.name}|${f.from}`)).size, L.length);
  for (const f of data.fighters) {
    assert.match(f.id, /^[a-z0-9_]+$/, f.id);
    assert.equal(f.stats.length, 5, f.id);
    if (f.fame !== undefined) assert.ok(Number.isInteger(f.fame) && f.fame >= 0, `${f.id} fame`);
    if (f.qid !== undefined) assert.match(f.qid, /^Q\d+$/, `${f.id} qid`);
    for (const s of f.stats) assert.ok(Number.isInteger(s) && s >= 1 && s <= 10, `${f.id} stat ${s}`);
    assert.ok(f.tags.length >= 1 && f.tags.length <= 4, `${f.id} tags`);
    for (const t of [...f.tags, ...f.beats, ...f.weak]) assert.ok(TAGS.includes(t), `${f.id} tag ${t}`);
    for (const k of ["name", "from", "strength", "weakness", "move"]) assert.ok(f[k] && f[k].length <= 80, `${f.id} ${k}`);
  }
});

test("fight is deterministic, integer HP, and the seed matters", () => {
  const [a, b] = [roster.byId.get("mario"), roster.byId.get("bowser")];
  assert.deepEqual(fight(a, b, 42), fight(a, b, 42));
  const winners = new Set();
  for (let s = 1; s <= 50; s++) {
    const r = fight(a, b, s);
    winners.add(r.winner);
    for (const ev of r.events) assert.ok(Number.isInteger(ev.dmg) && ev.hp.every(Number.isInteger));
  }
  assert.equal(winners.size, 2, "50 seeds should produce both winners");
});

test("golden fights: if these move, bump SIM_VERSION so old links say they are stale", () => {
  const g = (x, y, s) => { const r = fight(roster.byId.get(x), roster.byId.get(y), s); return [r.winner, r.hp, r.exchanges]; };
  assert.equal(SIM_VERSION, 2);
  assert.deepEqual(g("kratos", "pac_man", 7), GOLDEN[0], "bump v");
  assert.deepEqual(g("link", "ganondorf", 1234), GOLDEN[1], "bump v");
  assert.deepEqual(g("pikachu", "magikarp", 99), GOLDEN[2], "bump v");
});
const GOLDEN = [
  [0, [70, 0], 3],
  [1, [0, 9], 6],
  [0, [46, 0], 5],
];

test("edge counts counters minus weak spots and clamps", () => {
  assert.equal(edge(card({}, [], ["fire", "ice", "dark"]), card({}, ["fire", "ice", "dark"])), 2);
  assert.equal(edge(card({}, [], [], ["fire"]), card({}, ["fire"])), -1);
  assert.equal(edge(card({}, [], ["fire"], ["fire"]), card({}, ["fire"])), 0);
});

test("tuning: mirror, each stat, edge, bout length", () => {
  const m = odds(card(), card(), undefined, undefined, REF);
  assert.ok(m >= 0.4 && m <= 0.6, `mirror ${m}`);
  for (const s of STATS) {
    const p = odds(card({ [s]: 8 }), card(), undefined, undefined, REF);
    assert.ok(p >= 0.6 && p <= 0.78, `+3 ${s} ${p}`);
  }
  const e1 = odds(card({}, [], ["fire"]), card({}, ["fire"]), undefined, undefined, REF);
  const e2 = odds(card({}, [], ["fire", "ice"]), card({}, ["fire", "ice"]), undefined, undefined, REF);
  assert.ok(e1 >= 0.55 && e1 <= 0.75, `edge+1 ${e1}`);
  assert.ok(e2 >= 0.62 && e2 <= 0.85, `edge+2 ${e2}`);
  let ex = 0;
  let n = 0;
  for (let i = 0; i < real.length; i += 3) for (let j = i + 1; j < real.length; j += 4) { ex += fight(real[i], real[j], i * 997 + j).exchanges; n++; }
  assert.ok(ex / n >= 3 && ex / n <= 7, `avg exchanges ${ex / n}`);
});

// Each fighter against a fixed seeded sample of the field: all pairs at 2,000 fighters is millions of fights.
const SAMPLE = 40;
test("roster balance: no non-joke fighter above 92% or below 8% of the field; jokes can still win", () => {
  const field = shuffle(real, 2024).slice(0, SAMPLE + 1);
  for (const f of real) {
    const opp = field.filter((o) => o !== f).slice(0, SAMPLE);
    const w = opp.reduce((s, o) => s + odds(f, o, undefined, undefined, 60), 0) / opp.length;
    assert.ok(w > 0.08 && w < 0.92, `${f.id} ${w}`);
  }
  for (const f of L.filter((x) => x.joke)) {
    assert.ok(STATS.reduce((s, k) => s + f.stats[k], 0) >= 11, `${f.id} total`);
    assert.ok(odds(f, card(), undefined, undefined, REF) >= 0.01, `${f.id} never beats an all-5s card`);
  }
});

test("odds respect starting HP", () => {
  const a = roster.byId.get("link");
  const b = roster.byId.get("cloud");
  assert.ok(odds(a, b, 10) < odds(a, b));
});

test("snake draft and rotation", () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5].map((i) => snakeSeat(i, 3)), [0, 1, 2, 2, 1, 0]);
  assert.deepEqual(draftOrder(["A", "B", "C"], 1), ["B", "C", "A"]);
  assert.deepEqual(draftOrder(["A", "B", "C"], 3), ["A", "B", "C"]);
});

test("bracket: byes to the last seats, every seat placed once, 2-8 players", () => {
  assert.deepEqual(firstRound(2), { pairs: [[0, 1]], byes: [] });
  assert.deepEqual(firstRound(3), { pairs: [[0, 1]], byes: [2] });
  assert.deepEqual(firstRound(5), { pairs: [[0, 1]], byes: [2, 3, 4] });
  for (let n = 2; n <= 8; n++) {
    const { pairs, byes } = firstRound(n);
    const seats = [...pairs.flat(), ...byes].sort((x, y) => x - y);
    assert.deepEqual(seats, [...Array(n).keys()]);
    assert.ok(byes.every((s) => s >= n - byes.length));
  }
});

test("crew battle: HP carries over with recovery; a full round names one champion", () => {
  const b = crewBattle(roster, ["kratos", "link"], ["goomba", "frogger"], 5);
  assert.equal(b.bouts[0].start[0], maxHp(roster.byId.get("kratos")));
  if (b.bouts[0].winner === 0) {
    const k = roster.byId.get("kratos");
    assert.equal(b.bouts[1].start[0], Math.min(maxHp(k), b.bouts[0].hp[0] + Math.round(0.2 * maxHp(k))));
  }
  for (let n = 2; n <= 8; n++) {
    const pool = dealPool(roster, n, 2, 77);
    assert.equal(pool.length, Math.max(n * 2 + 4, 10));
    const players = Array.from({ length: n }, (_, i) => ({ name: `P${i}`, squad: pool.slice(i * 2, i * 2 + 2) }));
    const r = playRound(roster, players, 9);
    assert.equal(r.battles.length, n - 1);
    assert.ok(r.champion >= 0 && r.champion < n);
    assert.deepEqual(playRound(roster, players, 9), r);
  }
});

test("scoring: champion 1 point, flawless 2", () => {
  const players = [{ name: "A", squad: ["kratos", "doom_slayer"] }, { name: "B", squad: ["goomba", "frogger"] }];
  let seed = 1;
  let r = playRound(roster, players, seed);
  while (!r.flawless) r = playRound(roster, players, ++seed);
  const m = recordRound(newMatch(3), players, r);
  assert.deepEqual(m.scores, { A: 2, B: 0 });
  assert.equal(m.played, 1);
});

test("deal draws from the best-known fighters unless deep cuts", () => {
  const big = buildRoster({ fighters: Array.from({ length: 400 }, (_, i) => ({ ...data.fighters[0], id: `f${i}`, fame: i })) });
  const top = new Set(famous(big).map((f) => f.id));
  assert.equal(top.size, FAMOUS);
  assert.ok(top.has("f399") && !top.has("f0"));
  for (let s = 1; s <= 20; s++) assert.ok(dealPool(big, 4, 3, s).every((id) => top.has(id)));
  const deep = new Set();
  for (let s = 1; s <= 20; s++) for (const id of dealPool(big, 4, 3, s, true)) deep.add(id);
  assert.ok([...deep].some((id) => !top.has(id)), "deep cuts reaches past the famous set");
  assert.deepEqual(dealPool(big, 4, 3, 9, true), dealPool(big, 4, 3, 9, true));
});

test("deal and shuffle are seeded Fisher-Yates", () => {
  assert.deepEqual(shuffle([1, 2, 3, 4, 5], 3), shuffle([1, 2, 3, 4, 5], 3));
  assert.deepEqual([...shuffle([1, 2, 3, 4, 5], 3)].sort(), [1, 2, 3, 4, 5]);
  assert.notEqual(subSeed(1, 2), subSeed(1, 3));
  assert.equal(poolSize(2, 1), 10);
});

test("seed parsing rejects missing, blank, exponent, padded and oversized", () => {
  for (const bad of [null, "", " 7", "7 ", "1e3", "-1", "4294967296", "12345678901", "0x10"]) assert.equal(parseSeed(bad), null, String(bad));
  assert.equal(parseSeed("0"), 0);
  assert.equal(parseSeed("4294967295"), 4294967295);
});

test("quick fight link round-trips and rejects tampering", () => {
  const q = encodeQuick({ a: "kratos", b: "pac_man", seed: 123 });
  assert.deepEqual(decodeQuick(q, roster), { a: "kratos", b: "pac_man", seed: 123 });
  assert.deepEqual(decodeQuick(q.replace("v=2", "v=1"), roster), { stale: true });
  assert.equal(decodeQuick("v=2&a=kratos&b=nobody&r=1", roster), null);
  assert.equal(decodeQuick("v=2&a=kratos&b=kratos&r=1", roster), null);
  assert.equal(decodeQuick("v=2&a=kratos&b=link", roster), null);
});

test("results link round-trips odd names and rejects bad squads", () => {
  const players = [{ name: "Jo: the | best, ok", squad: ["kratos", "link"] }, { name: "Sam", squad: ["mario", "sonic"] }];
  const q = encodeResults({ seed: 55, players });
  assert.deepEqual(decodeResults(q, roster), { seed: 55, players });
  const bad = (fn) => { const p = new URLSearchParams(q); fn(p); return decodeResults(p.toString(), roster); };
  assert.equal(bad((p) => p.set("f", "kratos,link")), null); // both squads now identical
  assert.equal(bad((p) => { p.delete("f"); p.append("f", "kratos,link"); p.append("f", "mario"); }), null);
  assert.equal(bad((p) => { p.delete("n"); p.append("n", "A"); p.append("n", "A"); }), null);
  assert.equal(bad((p) => p.set("r", "")), null);
  assert.deepEqual(bad((p) => p.set("v", "1")), { stale: true });
});

test("search and text", () => {
  assert.deepEqual(search(L, "mas chi").map((f) => f.id), ["master_chief"]);
  assert.equal(search(L, "street fighter").length, 0, "series names do not match");
  const [a, b] = [roster.byId.get("simon_belmont"), roster.byId.get("dracula")];
  assert.ok(callouts(a, b).some((l) => l.includes(a.strength)));
  assert.match(eventLine({ by: 0, kind: "sig", dmg: 30 }, a, b), /Holy Water/);
});

test("search puts the character you typed ahead of the rest of their series", () => {
  const { list: L } = buildRoster(JSON.parse(readFileSync(new URL("../site/battle-roster.json", import.meta.url))));
  for (const [q, id] of [["Mario", "mario"], ["mario", "mario"], ["Zelda", null], ["Link", null], ["Sonic", null], ["Kirby", null]]) {
    const top = search(L, q)[0];
    assert.ok(top, q);
    if (id) assert.equal(top.id, id, q);
    else assert.equal(top.name.toLowerCase().startsWith(q.toLowerCase()), true, `${q} -> ${top.name}`);
  }
  assert.ok(search(L, "Zelda").every((f) => /zelda/i.test(f.name)), "character names only");
  assert.ok(!search(L, "Mario").some((f) => f.id === "bowser"), "Bowser is not a Mario match");
});
