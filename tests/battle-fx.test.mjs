import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildRoster, famous, crewBattle, TAGS } from "../site/battle-game.js";
import { createWallets } from "../site/chips.js";
import {
  emblemSpec, SHAPES, TAG_COLOR, rarityMap, battleOdds, payoutFor, decimalReturn, clampP, settleBets, effectTag,
  eventMs, chanceText, isUpset, boutCalls, battleCalls, entranceCall, hashId,
} from "../site/battle-fx.js";

const roster = buildRoster(JSON.parse(readFileSync(new URL("../site/battle-roster.json", import.meta.url), "utf8")));
const L = roster.list;
const memStore = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };

test("every tag has a colour and every fighter gets a drawable emblem", () => {
  for (const t of TAGS) assert.match(TAG_COLOR[t], /^#[0-9a-f]{6}$/, t);
  for (const f of L) {
    const s = emblemSpec(f);
    assert.ok(SHAPES[s.shape], `${f.id} shape ${s.shape}`);
    assert.ok(s.initials.length >= 1 && s.initials.length <= 4, `${f.id} initials ${s.initials}`);
    assert.ok(s.tint, f.id);
    assert.ok(s.marks.length <= 2);
  }
});

test("emblems: elemental tint, hashed hue fallback, stable", () => {
  const mario = roster.byId.get("mario");
  assert.equal(emblemSpec(mario).tint, TAG_COLOR.fire);
  assert.equal(emblemSpec(mario).initials, "MA");
  const plain = L.find((f) => !f.tags.some((t) => ["fire", "ice", "water", "electric", "magic", "holy", "dark", "undead", "tech", "psychic", "godlike"].includes(t)));
  assert.match(emblemSpec(plain).tint, /^hsl\(\d+ 70% 64%\)$/);
  assert.deepEqual(emblemSpec(plain), emblemSpec(plain));
  assert.equal(hashId("mario"), hashId("mario"));
  assert.notEqual(hashId("mario"), hashId("luigi"));
  // Silhouettes vary across the roster, not just the six body tags.
  assert.ok(new Set(L.map((f) => emblemSpec(f).shape)).size >= 6);
});

test("rarity ranks by fame within the deal's source", () => {
  const src = famous(roster);
  const m = rarityMap(src);
  const count = (k) => [...m.values()].filter((t) => t.key === k).length;
  assert.equal(count("legend"), 30);
  assert.equal(count("headliner"), 70);
  assert.equal(count("star"), 100);
  assert.equal(count("featured"), 100);
  assert.equal(m.get(src[0].id).key, "legend");
  const all = rarityMap(L);
  assert.equal([...all.values()].filter((t) => t.key === "legend").length, 30);
  assert.equal(all.size, L.length);
});

test("bet pricing: clamp, vig, round down", () => {
  assert.equal(clampP(0.01), 0.05);
  assert.equal(clampP(0.99), 0.95);
  assert.equal(payoutFor(100, 0.5), 190);
  assert.equal(payoutFor(100, 0.99), 100); // clamped to 0.95: stake back, no profit
  assert.equal(payoutFor(50, 0.01), 950);
  assert.equal(payoutFor(250, 1 / 3), 712);
  assert.equal(decimalReturn(0.5), 1.9);
});

test("battle odds are a deterministic squad estimate", () => {
  const a = ["mario", "luigi"], b = L.slice(10, 12).map((f) => f.id);
  const p = battleOdds(roster, a, b, 60);
  assert.equal(p, battleOdds(roster, a, b, 60));
  assert.ok(p >= 0 && p <= 1);
  let wins = 0;
  for (let s = 1; s <= 60; s++) if (crewBattle(roster, a, b, s).winner === 0) wins++;
  assert.equal(p, wins / 60);
});

test("bets settle once: stake debited, winner paid, replay of the id pays nothing", () => {
  const w = createWallets({ storage: memStore(), now: () => Date.UTC(2026, 11, 13) });
  const bets = [{ name: "Garett", side: 0, amount: 100 }, { name: "Riley", side: 1, amount: 250 }, { name: "Sam", side: 0, amount: 0 }];
  const r = settleBets(w, "battle:7:0", bets, 0.5, 0);
  assert.equal(r.ran, true);
  assert.equal(w.balance("Garett"), 1000 - 100 + 190);
  assert.equal(w.balance("Riley"), 750);
  assert.equal(w.balance("Sam"), 1000);
  assert.deepEqual(r.bets.map((b) => [b.placed, b.won]), [[true, 190], [true, 0], [false, 0]]);
  const again = settleBets(w, "battle:7:0", bets, 0.5, 0);
  assert.equal(again.ran, false);
  assert.equal(w.balance("Garett"), 1090);
  assert.equal(w.balance("Riley"), 750);
});

test("a bet bigger than the wallet is refused, not taken negative", () => {
  const w = createWallets({ storage: memStore(), now: () => Date.UTC(2026, 11, 13) });
  const r = settleBets(w, "battle:8:0", [{ name: "Pat", side: 1, amount: 5000 }], 0.3, 1);
  assert.equal(r.bets[0].placed, false);
  assert.equal(w.balance("Pat"), 1000);
});

test("effect tag rotates by attack count; signatures prefer the elemental tag", () => {
  const f = { tags: ["brawler", "fire", "giant"] };
  assert.equal(effectTag(f, 0, "hit"), "brawler");
  assert.equal(effectTag(f, 1, "crit"), "fire");
  assert.equal(effectTag(f, 4, "hit"), "fire");
  assert.equal(effectTag(f, 0, "sig"), "fire");
  assert.equal(effectTag({ tags: ["gun"] }, 3, "sig"), "gun");
});

test("event timing and low-HP reading time", () => {
  assert.equal(eventMs({ kind: "hit" }, [80, 80], [80, 80]), 300);
  assert.equal(eventMs({ kind: "sig" }, [80, 20], [80, 80]), 1100);
  assert.equal(eventMs({ kind: "miss" }, [24, 80], [80, 80]), 260);
  assert.equal(eventMs({ kind: "crit" }, [23, 80], [80, 80]), 600);
});

test("upset threshold is decided before rounding", () => {
  assert.equal(isUpset(0.349), true);
  assert.equal(isUpset(0.35), false);
  assert.equal(chanceText(0.349), "34.9%");
  assert.equal(chanceText(0.3475), "34.8%");
  assert.equal(chanceText(0.23), "23%");
  assert.equal(chanceText(0.352), "35%");
});

test("announcer lines follow from the bout data", () => {
  const a = { stats: { toughness: 5 } }, b = { stats: { toughness: 5 } }; // max HP 70
  assert.deepEqual(boutCalls({ bout: { winner: 0, hp: [3, 0] }, a, b, pWinner: 0.31 }), ["That was a 31% chance.", "Three HP left. Still standing."]);
  assert.deepEqual(boutCalls({ bout: { winner: 1, hp: [0, 70] }, a, b, pWinner: 0.8 }), ["Not a scratch."]);
  assert.deepEqual(boutCalls({ bout: { winner: 1, hp: [0, 40] }, a, b, pWinner: 0.6 }), []);
  assert.deepEqual(battleCalls({ battle: { winner: 0, lost: [0, 3] }, sizes: [3, 3] }), ["One fighter took the whole squad."]);
  assert.deepEqual(battleCalls({ battle: { winner: 0, lost: [1, 3] }, sizes: [3, 3] }), []);
  assert.equal(entranceCall([0, 2]), "Last fighter. No backup.");
  assert.equal(entranceCall([1, 2]), null);
});
