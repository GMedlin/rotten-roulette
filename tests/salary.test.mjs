import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  buildPools, catalog, emptyLineup, tapPlayer, lineupIds, lineupReady, scoreLineup, standings,
  roundPoints, recordRound, newMatch, matchOver, matchTable, validMatch,
  suggestTarget, lineupRange, money, ruleText, offText, encodeRound, decodeRound, POSITIONS,
} from "../site/salary-game.js";

const M = 1e6;
const tiny = {
  decades: {
    1990: {
      seasons: "1990-91 to 1999-00",
      players: [
        ["Michael Jordan", "SG", ["Bulls"], 33.14 * M, "1997-98"],
        ["Patrick Ewing", "C", ["Knicks"], 18.5 * M, "1997-98"],
        ["Scottie Pippen", "SF", ["Bulls", "Rockets"], 11 * M, "1999-00"],
        ["John Stockton", "PG", ["Jazz"], 5 * M, "1999-00"],
        ["Karl Malone", "PF", ["Jazz"], 10 * M, "1998-99"],
        ["Mark Jackson", "PG", ["Pacers"], 3 * M, "1997-98"],
        ["Dennis Rodman", "PF", ["Spurs", "Bulls"], 4.5 * M, "1997-98"],
        ["Bench Guy", "C", ["Nets"], 0.4 * M, "1993-94"],
      ],
    },
  },
};
const pools = buildPools(tiny);
const pool = pools[1990];
const byName = (n) => pool.players.find((p) => p.name === n);
const round = { decade: "1990", target: 60, priceIsRight: true };
const five = (...names) => names.map((n) => byName(n).id);

test("one player per position: a second pick at a filled position swaps, never adds a sixth", () => {
  let lineup = emptyLineup();
  for (const n of ["John Stockton", "Michael Jordan", "Scottie Pippen", "Karl Malone", "Patrick Ewing"]) {
    lineup = tapPlayer(lineup, byName(n)).lineup;
  }
  assert.equal(lineupReady(lineup), true);
  assert.equal(lineupIds(lineup).length, 5);
  const swap = tapPlayer(lineup, byName("Mark Jackson"));
  assert.equal(swap.swappedOut, byName("John Stockton").id);
  assert.equal(swap.lineup.PG, byName("Mark Jackson").id);
  assert.equal(lineupIds(swap.lineup).length, 5);
  const out = tapPlayer(swap.lineup, byName("Mark Jackson"));
  assert.equal(out.removed, byName("Mark Jackson").id);
  assert.equal(out.lineup.PG, null);
  assert.equal(lineupReady(out.lineup), false);
  // A player only ever fills his own position.
  for (const pos of POSITIONS) if (out.lineup[pos] != null) assert.equal(pool.byId.get(out.lineup[pos]).pos, pos);
});

test("catalog is alphabetical by last name, never salary order, and filters by position and name", () => {
  const all = catalog(pool).map((p) => p.name);
  assert.deepEqual(all.slice(0, 3), ["Patrick Ewing", "Bench Guy", "Mark Jackson"]);
  assert.deepEqual(catalog(pool, { pos: "PG" }).map((p) => p.name), ["Mark Jackson", "John Stockton"]);
  assert.deepEqual(catalog(pool, { query: "jor" }).map((p) => p.name), ["Michael Jordan"]);
  assert.deepEqual(catalog(pool, { query: "karl mal" }).map((p) => p.name), ["Karl Malone"]);
  const names = buildPools({ decades: { 2020: { seasons: "", players: [
    ["Gary Trent Jr.", "SG", ["Raptors"], M, "2021-22"],
    ["Joe Barry Carroll", "C", ["Nets"], M, "1990-91"],
    ["Bam Adebayo", "C", ["Heat"], M, "2024-25"],
  ] } } })[2020];
  assert.deepEqual(catalog(names).map((p) => p.name), ["Bam Adebayo", "Joe Barry Carroll", "Gary Trent Jr."]);
});

test("bust and dead-on scoring", () => {
  const hand = five("John Stockton", "Michael Jordan", "Scottie Pippen", "Karl Malone", "Patrick Ewing"); // 77.64M
  const over = scoreLineup(pool, hand, 77, true);
  assert.equal(over.bust, true);
  assert.equal(over.deadOn, false);
  assert.equal(scoreLineup(pool, hand, 77, false).bust, false);
  assert.equal(scoreLineup(pool, hand, 77, false).deadOn, false); // 0.64 off
  assert.equal(scoreLineup(pool, hand, 78, true).deadOn, true); // 0.36 under
  assert.equal(offText(scoreLineup(pool, hand, 78, true)), "Dead on.");
  assert.equal(offText(scoreLineup(pool, hand, 90, true)), "$12.4M under");
});

test("standings: survivors beat busts; if everyone busts the smallest overage wins; points", () => {
  const players = [
    { name: "A", hand: five("John Stockton", "Michael Jordan", "Scottie Pippen", "Karl Malone", "Patrick Ewing") }, // 77.64
    { name: "B", hand: five("Mark Jackson", "Michael Jordan", "Scottie Pippen", "Dennis Rodman", "Bench Guy") }, // 52.04
  ];
  const r = standings(pool, round, players);
  assert.deepEqual(r.winners, ["B"]);
  assert.deepEqual(roundPoints(r), { B: 1 });
  const allBust = standings(pool, { ...round, target: 40 }, players);
  assert.equal(allBust.allBust, true);
  assert.deepEqual(allBust.winners, ["B"]);
  const dead = standings(pool, { ...round, target: 52.5 }, players); // B 0.46 under
  assert.deepEqual(roundPoints(dead), { B: 2 });
});

test("a match records rounds and survives validation", () => {
  const players = [
    { name: "A", hand: five("John Stockton", "Michael Jordan", "Scottie Pippen", "Karl Malone", "Patrick Ewing") },
    { name: "B", hand: five("Mark Jackson", "Michael Jordan", "Scottie Pippen", "Dennis Rodman", "Bench Guy") },
  ];
  let m = newMatch(2);
  m = recordRound(m, standings(pool, { ...round, target: 52.5 }, players));
  assert.equal(validMatch(JSON.parse(JSON.stringify(m))), true);
  m = recordRound(m, standings(pool, { ...round, target: 80 }, players));
  assert.equal(matchOver(m), true);
  assert.deepEqual(matchTable(m).table, [{ name: "B", points: 2 }, { name: "A", points: 1 }]);
});

test("money and rule text", () => {
  assert.equal(money(33.14 * M), "$33.1M");
  assert.equal(money(400000), "$400K");
  assert.match(ruleText(round), /starting five.*\$60M, without going over/);
});

test("share link round-trips and rejects tampering", () => {
  const q = encodeRound(round);
  assert.deepEqual(decodeRound(q, pools), round);
  assert.deepEqual(decodeRound(encodeRound({ ...round, priceIsRight: false }), pools).priceIsRight, false);
  assert.equal(decodeRound("d=1970&t=60&p=1", pools), null);
  assert.equal(decodeRound("d=__proto__&t=60&p=1", pools), null);
  assert.equal(decodeRound("d=1990&t=0&p=1", pools), null);
  assert.equal(decodeRound("d=1990&t=12.5&p=1", pools), null);
  assert.equal(decodeRound("d=1990&t=5000&p=1", pools), null);
  assert.equal(decodeRound("t=60", pools), null);
});

test("shipped data: highest single-season salary per decade, five positions, reachable targets", () => {
  const data = JSON.parse(readFileSync(new URL("../site/nba-salaries.json", import.meta.url)));
  const real = buildPools(data);
  for (const d of ["1990", "2000", "2010", "2020"]) assert.ok(real[d], `${d}s missing`);
  const mj = real[1990].players.find((p) => p.name === "Michael Jordan");
  assert.equal(mj.salary, 33140000);
  assert.equal(mj.season, "1997-98");
  for (const p of Object.values(real)) {
    for (const pos of POSITIONS) assert.ok(p.players.filter((x) => x.pos === pos).length >= 20, `${p.decade} ${pos}`);
    for (const x of p.players) assert.ok(POSITIONS.includes(x.pos) && x.salary > 0 && x.teams.length > 0);
    const { lo, hi } = lineupRange(p);
    for (let seed = 1; seed < 300; seed++) {
      const t = suggestTarget(p, seed);
      assert.ok(Number.isInteger(t) && t * M >= lo && t * M <= hi, `${p.decade}: target ${t} outside the reachable range`);
      // Not a five-minimum-contracts target: above five median salaries.
      const median = p.players.map((x) => x.salary).sort((a, b) => a - b)[Math.floor(p.players.length / 2)];
      assert.ok(t * M > 5 * median, `${p.decade}: target ${t} is a bench-only total`);
    }
  }
});
