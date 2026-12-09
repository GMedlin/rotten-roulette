import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  loadGames, buildIndex, catalog, randomCategory, searchNames, suggestTarget, standings, ruleText, headline,
  encodeRound, decodeRound, newMatch, recordRound, matchTable, KINDS, MIN_CATALOG,
} from "../site/videogames-game.js";

const real = JSON.parse(readFileSync(new URL("../site/videogames.json", import.meta.url)));
const index = buildIndex(loadGames(real));

// [id, title, year, score, links, devs, pubs, series, platforms, genres] with name indexes
const tinyData = {
  names: ["Nintendo", "Capcom", "Zelda", "Switch", "PC", "RPG", "Resident Evil"],
  games: [
    [1, "Zelda A", 2017, 97, 60, [0], [0], [2], [3], [5]],
    [2, "Zelda B", 2023, 95, 40, [0], [0], [2], [3], [5]],
    [3, "RE Village", 2021, 84, 30, [1], [1], [6], [3, 4], []],
    [4, "RE 4", 2023, 92, 25, [1], [1], [6], [4], []],
    [5, "Obscure", 2012, 60, 1, [1], [0], [], [4], [5]],
  ],
};

test("loader expands the compact rows into named fields", () => {
  const [g] = loadGames(tinyData);
  assert.deepEqual(g, {
    id: 1, title: "Zelda A", year: 2017, score: 97, links: 60,
    devs: ["Nintendo"], pubs: ["Nintendo"], series: ["Zelda"], platforms: ["Switch"], genres: ["RPG"],
  });
});

test("standings on the real data shape gives finite sums and a winner", () => {
  const ids = [...index.byId.keys()];
  const players = [{ name: "A", hand: ids.slice(0, 3) }, { name: "B", hand: ids.slice(3, 6) }];
  const res = standings(index, { target: 250, priceIsRight: true }, players);
  for (const r of res.rows) assert.ok(Number.isFinite(r.sum) && r.sum > 0);
  assert.ok(res.winners.length >= 1);
});

test("real data: enough spinnable names of every kind, all scores 0-100", () => {
  assert.ok(index.games.length > 7000);
  for (const g of index.games) assert.ok(Number.isInteger(g.score) && g.score >= 0 && g.score <= 100, g.title);
  assert.ok(index.marquee.developer.length >= 50);
  assert.ok(index.marquee.publisher.length >= 30);
  assert.ok(index.marquee.franchise.length >= 30);
  assert.ok(index.marquee.platform.length >= 10);
  assert.ok(index.marquee.genre.length >= 15);
});

test("older games are in: 1,000+ before 2010 and retro platforms spin", () => {
  assert.ok(index.games.filter((g) => g.year < 2010).length >= 1000);
  assert.ok(index.games.filter((g) => g.year < 2000).length >= 300);
  const plats = index.marquee.platform.map((e) => e.name);
  for (const p of ["PS1", "PS2", "N64"]) assert.ok(plats.includes(p), p);
});

test("catalogs filter by kind and era, cap studios at 60 and platforms at 150", () => {
  const t = buildIndex(loadGames(tinyData));
  assert.deepEqual(catalog(t, "developer", "Capcom").map((g) => g.id), [5, 3, 4]);
  assert.deepEqual(catalog(t, "publisher", "Nintendo").map((g) => g.id), [5, 1, 2]);
  assert.deepEqual(catalog(t, "developer", "Capcom", "2015").map((g) => g.id), [3, 4]);
  assert.deepEqual(catalog(t, "nope", "Capcom"), []);
  assert.equal(catalog(index, "platform", "PC").length, 150);
  assert.ok(catalog(index, "publisher", "Nintendo").length <= 60);
  const pc = catalog(index, "platform", "PC");
  assert.ok(pc.every((g, i) => i === 0 || pc[i - 1].year <= g.year));
});

test("spins always land on a catalog of at least 8 games, in every mode and era", () => {
  for (const mode of ["surprise", ...KINDS]) {
    for (const era of ["any", "1990", "2000", "2020"]) {
      for (let seed = 1; seed <= 40; seed++) {
        const c = randomCategory(index, { mode, era, seed });
        assert.ok(c, `${mode} ${era} ${seed}`);
        assert.ok(catalog(index, c.kind, c.value, era).length >= MIN_CATALOG, `${c.kind} ${c.value} ${era}`);
      }
    }
  }
});

test("spins only reach names with well-known games", () => {
  for (const e of index.marquee.developer) assert.ok(e.known >= 8, e.name);
  assert.ok(!index.marquee.developer.some((e) => e.known < 8));
});

test("search keeps Nintendo the developer and Nintendo the publisher apart", () => {
  const capcom = searchNames(index, "capcom").filter((h) => h.name === "Capcom");
  assert.deepEqual(capcom.map((h) => h.kind).sort(), ["developer", "publisher"]);
  const dev = catalog(index, "developer", "Capcom").map((g) => g.id);
  const pub = catalog(index, "publisher", "Capcom").map((g) => g.id);
  assert.notDeepEqual(dev, pub);
  assert.ok(searchNames(index, "zelda").some((h) => h.kind === "franchise"));
  assert.ok(searchNames(index, "plat").some((h) => h.kind === "genre" && h.name === "Platformer"));
  assert.ok(searchNames(index, "ps5").some((h) => h.kind === "platform"));
  assert.deepEqual(searchNames(index, ""), []);
});

test("dice target is always reachable under Price Is Right", () => {
  for (let seed = 1; seed <= 300; seed++) {
    const c = randomCategory(index, { seed });
    const games = catalog(index, c.kind, c.value);
    for (const picks of [1, 3, 5, "any"]) {
      const target = suggestTarget({ games, picks, seed });
      const n = picks === "any" ? 1 : Math.min(picks, games.length);
      const lowest = games.map((g) => g.score).sort((a, b) => a - b).slice(0, n).reduce((s, x) => s + x, 0);
      assert.ok(target >= lowest, `${c.value} picks ${picks}: target ${target} < lowest hand ${lowest}`);
      assert.equal(target % 5, 0);
    }
  }
  // An 8-game catalog with 5 picks: the old percentile rule could make every hand bust.
  const eight = Array.from({ length: 8 }, (_, i) => ({ score: 90 - i, links: 10 }));
  for (let seed = 1; seed < 100; seed++) assert.ok(suggestTarget({ games: eight, picks: 5, seed }) >= 83 + 84 + 85 + 86 + 87 - 0);
});

test("bust and dead-on scoring match the movie rules", () => {
  const t = buildIndex(loadGames(tinyData));
  const res = standings(t, { target: 192, priceIsRight: true }, [
    { name: "Ann", hand: [1, 2] }, // 192 dead on
    { name: "Bo", hand: [1, 4] }, // 189
    { name: "Cy", hand: [1, 3, 4] }, // 273 bust
  ]);
  assert.deepEqual(res.winners, ["Ann"]);
  assert.ok(res.rows.find((r) => r.name === "Cy").bust);
  const m = recordRound(newMatch(2), res);
  assert.deepEqual(matchTable(m).table[0], { name: "Ann", points: 2 });
});

test("rule text and headline read in games", () => {
  assert.equal(ruleText({ picks: 3, target: 240, priceIsRight: true }),
    "Pick exactly 3 games. Their critic scores add up to 240, without going over.");
  assert.deepEqual(headline({ kind: "developer", value: "Capcom", era: "2015" }), { label: "Developed by", value: "Capcom (2015+)" });
  assert.equal(headline({ kind: "platform", value: "PS5", era: "any" }).label, "Platform");
});

test("share link round-trips and rejects tampering", () => {
  const r = { kind: "publisher", value: "Nintendo", era: "2015", target: 400, picks: 5, priceIsRight: false };
  assert.deepEqual(decodeRound(encodeRound(r), index), r);
  const any = { ...r, picks: "any", priceIsRight: true };
  assert.deepEqual(decodeRound(encodeRound(any), index), any);
  const bad = (patch) => decodeRound(encodeRound({ ...r, ...patch }), index);
  assert.equal(bad({ kind: "actor" }), null);
  assert.equal(bad({ era: "1980" }), null);
  assert.equal(bad({ era: "toString" }), null);
  assert.equal(bad({ target: 0 }), null);
  assert.equal(bad({ picks: 11 }), null);
  assert.equal(bad({ value: "No Such Studio" }), null);
});
