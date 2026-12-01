import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  buildIndex, makeChallenge, winnerOf, vetoFilm, encodeChallenge, decodeChallenge, ruleText,
} from "../site/game.js";

const tiny = [
  { id: "Q1", title: "A", year: 1999, score: 81, links: 100, cast: ["Brad Pitt"], directors: ["D1"], genres: ["Action"] },
  { id: "Q2", title: "B", year: 2001, score: 74, links: 90, cast: ["Brad Pitt"], directors: ["D1"], genres: ["Action"] },
  { id: "Q3", title: "C", year: 2004, score: 53, links: 80, cast: ["Brad Pitt"], directors: ["D2"], genres: ["War"] },
  { id: "Q4", title: "D", year: 1970, score: 90, links: 70, cast: ["Brad Pitt"], directors: ["D2"], genres: ["War"] },
];
const index = buildIndex(tiny);

test("closest rule picks the nearest score", () => {
  const c = { kind: "actor", value: "Brad Pitt", rule: "closest", target: 75, films: ["Q1", "Q2", "Q3"] };
  assert.equal(winnerOf(c, index).id, "Q2");
});

test("closest tie goes to the fresher film", () => {
  const c = { kind: "actor", value: "Brad Pitt", rule: "closest", target: 85, films: ["Q1", "Q4"] };
  assert.equal(winnerOf(c, index).id, "Q1"); // 81 is 4 away, 90 is 5 away
  const exact = { kind: "actor", value: "Brad Pitt", rule: "closest", target: 67, films: ["Q1", "Q3"] };
  assert.equal(winnerOf(exact, index).id, "Q1"); // 81 and 53 both 14 away -> fresher wins
});

test("highest and lowest", () => {
  const films = ["Q1", "Q2", "Q3"];
  assert.equal(winnerOf({ rule: "highest", films }, index).id, "Q1");
  assert.equal(winnerOf({ rule: "lowest", films }, index).id, "Q3");
});

test("named challenge respects era and has distinct films", () => {
  const c = makeChallenge(index, { seed: 7, name: "Brad Pitt", era: "1980" });
  assert.equal(c.kind, "actor");
  assert.equal(c.films.length, 3);
  assert.equal(new Set(c.films).size, 3);
  assert.ok(!c.films.includes("Q4"), "1970 film excluded by 1980+ era");
});

test("unknown name returns an error, not a crash", () => {
  assert.match(makeChallenge(index, { seed: 1, name: "Nobody" }).error, /No films/);
});

test("share link round-trips", () => {
  const c = { kind: "actor", value: "Brad Pitt", rule: "closest", target: 75, era: "1980", films: ["Q1", "Q2", "Q3"] };
  assert.deepEqual(decodeChallenge(encodeChallenge(c), index), c);
});

test("tampered share links are rejected", () => {
  assert.equal(decodeChallenge("k=actor&r=closest&t=500&f=Q1,Q2", index), null);
  assert.equal(decodeChallenge("k=actor&r=drop&f=Q1,Q2", index), null);
  assert.equal(decodeChallenge("k=actor&r=highest&f=Q99", index), null);
});

test("veto swaps one film for an unused one", () => {
  const c = { kind: "actor", value: "Brad Pitt", rule: "highest", era: "any", films: ["Q1", "Q2", "Q3"] };
  const v = vetoFilm(c, index, "Q2", 3);
  assert.deepEqual(v.films.slice(0, 1), ["Q1"]);
  assert.equal(v.films[1], "Q4");
  assert.equal(vetoFilm({ ...c, era: "1980" }, index, "Q2", 3), null, "no replacement left");
});

test("rule text", () => {
  assert.equal(ruleText({ rule: "closest", target: 75 }), "Closest to 75% gets the remote.");
});

test("real dataset: 200 random spins all produce valid challenges", () => {
  const data = JSON.parse(readFileSync(new URL("../site/movies.json", import.meta.url)));
  const real = buildIndex(data.films, data.fame);
  const marquee = real.marqueeActors.slice(0, 40).map((e) => e.name);
  assert.ok(marquee.includes("Brad Pitt"), "Brad Pitt is marquee");
  assert.ok(!marquee.includes("James Remar"), "character actors are not marquee");
  for (let seed = 1; seed <= 200; seed++) {
    for (const mode of ["surprise", "actor", "director", "genre"]) {
      const c = makeChallenge(real, { seed, mode, era: "1980" });
      assert.ok(!c.error, `seed ${seed} ${mode}: ${c.error}`);
      const films = c.films.map((id) => real.byId.get(id));
      assert.ok(films.every((f) => f.year >= 1980));
      assert.equal(new Set(films.map((f) => f.score)).size, films.length, "distinct scores");
      assert.ok(winnerOf(c, real));
    }
  }
  const bp = makeChallenge(real, { seed: 42, name: "Brad Pitt" });
  assert.equal(bp.kind, "actor");
});
