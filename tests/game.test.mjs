import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  buildIndex, portfolio, randomCategory, suggestTarget, handReady, scoreHand, standings,
  ruleText, encodeRound, decodeRound, kindOf, searchNames,
  newMatch, roundPoints, recordRound, matchOver, matchTable, validMatch,
} from "../site/game.js";

const tiny = [
  { id: "Q1", title: "A", year: 1999, score: 81, links: 100, cast: ["Brad Pitt"], directors: ["D1"], genres: ["Action"] },
  { id: "Q2", title: "B", year: 2001, score: 74, links: 90, cast: ["Brad Pitt"], directors: ["D1"], genres: ["Action"] },
  { id: "Q3", title: "C", year: 2004, score: 53, links: 80, cast: ["Brad Pitt"], directors: ["D2"], genres: ["War"] },
  { id: "Q4", title: "D", year: 1970, score: 90, links: 70, cast: ["Brad Pitt"], directors: ["D2"], genres: ["War"] },
  { id: "Q5", title: "E", year: 1985, score: 12, links: 60, cast: ["Brad Pitt"], directors: ["D2"], genres: ["War"] },
];
const index = buildIndex(tiny);
const round = { kind: "actor", value: "Brad Pitt", era: "any", target: 150, picks: 2, priceIsRight: true };

test("portfolio is the whole filmography, oldest first, era-filtered", () => {
  assert.deepEqual(portfolio(index, "actor", "Brad Pitt", "any").map((f) => f.id), ["Q4", "Q5", "Q1", "Q2", "Q3"]);
  assert.deepEqual(portfolio(index, "actor", "Brad Pitt", "1980").map((f) => f.id), ["Q5", "Q1", "Q2", "Q3"]);
  assert.equal(kindOf(index, "Brad Pitt"), "actor");
  assert.equal(kindOf(index, "War"), "genre");
  assert.equal(kindOf(index, "Nobody"), null);
});

test("hand scores by sum; over the target busts under Price Is Right", () => {
  assert.deepEqual(scoreHand(index, ["Q1", "Q2"], 150, true), { sum: 155, diff: 5, off: 5, bust: true });
  assert.deepEqual(scoreHand(index, ["Q1", "Q2"], 150, false), { sum: 155, diff: 5, off: 5, bust: false });
  assert.deepEqual(scoreHand(index, ["Q1", "Q3"], 150, true), { sum: 134, diff: -16, off: 16, bust: false });
});

test("Price Is Right: a survivor beats a closer bust", () => {
  const s = standings(index, round, [
    { name: "Mike", hand: ["Q1", "Q2"] }, // 155, 5 over: bust
    { name: "Dave", hand: ["Q1", "Q3"] }, // 134, 16 under
  ]);
  assert.deepEqual(s.winners, ["Dave"]);
  assert.equal(s.rows[0].name, "Dave");
});

test("rules off: closest either way wins", () => {
  const s = standings(index, { ...round, priceIsRight: false }, [
    { name: "Mike", hand: ["Q1", "Q2"] },
    { name: "Dave", hand: ["Q1", "Q3"] },
  ]);
  assert.deepEqual(s.winners, ["Mike"]);
});

test("everyone busts: smallest overage wins", () => {
  const s = standings(index, { ...round, target: 100 }, [
    { name: "Mike", hand: ["Q1", "Q2"] }, // 155
    { name: "Dave", hand: ["Q1", "Q3"] }, // 134
  ]);
  assert.equal(s.allBust, true);
  assert.deepEqual(s.winners, ["Dave"]);
});

test("ties share the win", () => {
  const s = standings(index, round, [{ name: "A", hand: ["Q1", "Q3"] }, { name: "B", hand: ["Q3", "Q1"] }]);
  assert.deepEqual(s.winners, ["A", "B"]);
});

test("exact pick count vs any", () => {
  assert.equal(handReady(["Q1"], 2), false);
  assert.equal(handReady(["Q1", "Q2"], 2), true);
  assert.equal(handReady([], "any"), false);
  assert.equal(handReady(["Q1", "Q2", "Q3"], "any"), true);
});

test("suggested targets scale with the pick count", () => {
  for (let seed = 1; seed < 200; seed++) {
    const t = suggestTarget({ picks: 5, seed });
    assert.ok(t >= 150 && t <= 400 && t % 5 === 0, `5 picks -> ${t}`);
    const a = suggestTarget({ picks: "any", seed });
    assert.ok(a >= 60 && a <= 400, `any -> ${a}`);
  }
});

test("rule text", () => {
  assert.equal(ruleText({ picks: 5, target: 50, priceIsRight: true }), "Pick exactly 5 films. Their scores add up to 50, without going over.");
  assert.equal(ruleText({ picks: "any", target: 80, priceIsRight: false }), "Pick as many films as you want. Their scores add up to 80, closest wins, over or under.");
});

test("share link round-trips and rejects tampering", () => {
  assert.deepEqual(decodeRound(encodeRound(round), index), round);
  const any = { ...round, picks: "any", priceIsRight: false };
  assert.deepEqual(decodeRound(encodeRound(any), index), any);
  assert.equal(decodeRound("k=actor&v=Brad+Pitt&e=any&t=150&n=99&p=1", index), null);
  assert.equal(decodeRound("k=actor&v=Brad+Pitt&e=any&t=-5&n=2&p=1", index), null);
  assert.equal(decodeRound("k=actor&v=Nobody&e=any&t=150&n=2&p=1", index), null);
});

test("real dataset: random categories always have a real portfolio", () => {
  const data = JSON.parse(readFileSync(new URL("../site/movies.json", import.meta.url)));
  const real = buildIndex(data.films, data.fame);
  const marquee = real.marqueeActors.slice(0, 40).map((e) => e.name);
  assert.ok(marquee.includes("Brad Pitt"), "Brad Pitt is marquee");
  assert.ok(!marquee.includes("James Remar"), "character actors are not marquee");
  for (let seed = 1; seed <= 200; seed++) {
    for (const mode of ["surprise", "actor", "director", "genre"]) {
      const c = randomCategory(real, { seed, mode, era: "1980" });
      assert.ok(c, `seed ${seed} ${mode}`);
      const films = portfolio(real, c.kind, c.value, "1980");
      assert.ok(films.length >= 8 && films.every((f) => f.year >= 1980));
    }
  }
  assert.ok(portfolio(real, "actor", "Brad Pitt", "any").length >= 40, "full Brad Pitt filmography");
});

test("name search: partial, accent-blind, real people and genres", () => {
  const data = JSON.parse(readFileSync(new URL("../site/movies.json", import.meta.url)));
  const real = buildIndex(data.films, data.fame);
  const first = (q) => searchNames(real, q)[0];
  assert.deepEqual([first("miyaz").name, first("miyaz").kind], ["Hayao Miyazaki", "director"]);
  assert.equal(first("hayao").name, "Hayao Miyazaki");
  assert.equal(first("de niro").name, "Robert De Niro");
  assert.equal(first("almodovar").name, "Pedro Almodóvar");
  assert.equal(first("brad pi").name, "Brad Pitt");
  assert.equal(first("west").kind, "genre");
  assert.deepEqual(searchNames(real, "zzqx"), []);
  assert.ok(portfolio(real, "director", "Hayao Miyazaki", "any").some((f) => f.title === "Spirited Away"), "animated films are in");
});

test("match: winner gets 1, dead on gets 2, ties both score, champion picks from all hands", () => {
  const r = { ...round, target: 155 };
  // Ann hits 155 dead on; Bo is under.
  const res1 = standings(index, r, [{ name: "Ann", hand: ["Q1", "Q2"] }, { name: "Bo", hand: ["Q1", "Q3"] }]);
  assert.deepEqual(roundPoints(res1), { Ann: 2 });
  let m = recordRound(newMatch(3), res1);
  assert.deepEqual(m.scores, { Ann: 2, Bo: 0 });
  assert.equal(matchOver(m), false);
  assert.ok(validMatch(m));
  // Tie: both play the same hand, under the target.
  const res2 = standings(index, { ...round, target: 200 }, [{ name: "Ann", hand: ["Q3", "Q5"] }, { name: "Bo", hand: ["Q3", "Q5"] }]);
  assert.deepEqual(roundPoints(res2), { Ann: 1, Bo: 1 });
  m = recordRound(m, res2);
  // Everyone busts: smallest bust still takes the round's point.
  const res3 = standings(index, { ...round, target: 100 }, [{ name: "Ann", hand: ["Q1", "Q2"] }, { name: "Bo", hand: ["Q1", "Q3"] }]);
  assert.deepEqual(roundPoints(res3), { Bo: 1 });
  m = recordRound(m, res3);
  assert.equal(matchOver(m), true);
  assert.equal(validMatch(m), false); // a finished match is not resumed
  assert.deepEqual(matchTable(m).table, [{ name: "Ann", points: 3 }, { name: "Bo", points: 2 }]);
  assert.deepEqual(matchTable(m).leaders, ["Ann"]);
  assert.deepEqual(m.hands.Ann.sort(), ["Q1", "Q2", "Q3", "Q5"]);
  assert.equal(validMatch({ rounds: 1, played: 0, scores: {}, hands: {} }), false);
  assert.equal(validMatch(null), false);
});
