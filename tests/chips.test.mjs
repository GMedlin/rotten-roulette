import { test } from "node:test";
import assert from "node:assert/strict";
import { createWallets, START, FLOOR, KEY } from "../site/chips.js";

function fakeStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), m };
}
const DAY = 86400000;

test("a new name gets welcome chips; names fold case and accents", () => {
  const s = fakeStorage();
  const w = createWallets({ storage: s, now: () => 0 });
  assert.equal(w.balance("José"), START);
  assert.ok(w.stake("jose", 300));
  assert.equal(w.balance(" JOSÉ "), START - 300);
  assert.ok(s.m.has(KEY));
});

test("stake never goes negative", () => {
  const w = createWallets({ storage: fakeStorage(), now: () => 0 });
  assert.equal(w.stake("a", START + 1), false);
  assert.equal(w.balance("a"), START);
  assert.equal(w.stake("a", -5), false);
  assert.ok(w.stake("a", START));
  assert.equal(w.balance("a"), 0);
});

test("daily top-up to the floor, once per day, only when under it", () => {
  let t = 0;
  const s = fakeStorage();
  const w = createWallets({ storage: s, now: () => t });
  w.stake("a", START);
  assert.equal(w.balance("a"), 0);
  t = DAY;
  assert.equal(w.balance("a"), FLOOR);
  w.stake("a", FLOOR);
  assert.equal(w.balance("a"), 0, "no second top-up the same day");
  t = 2 * DAY;
  w.payout("a", 800);
  assert.equal(w.balance("a"), FLOOR + 800, "topped up at the day change, then paid");
});

// Every player's day is their own phone's calendar day. Central is UTC-6 in December, so UTC midnight is 6 PM.
function inZone(tz, fn) {
  const before = process.env.TZ;
  process.env.TZ = tz;
  try { fn(); } finally { if (before === undefined) delete process.env.TZ; else process.env.TZ = before; }
}
const at = (iso) => Date.parse(iso);

test("top-up waits for local midnight, not UTC midnight", () => {
  for (const [tz, broke, sameDay, nextDay] of [
    ["America/Chicago", "2026-12-25T17:30:00-06:00", "2026-12-25T23:59:00-06:00", "2026-12-26T00:01:00-06:00"],
    ["Asia/Tokyo", "2026-12-25T08:30:00+09:00", "2026-12-25T23:59:00+09:00", "2026-12-26T00:01:00+09:00"],
  ]) inZone(tz, () => {
    let t = at(broke);
    const w = createWallets({ storage: fakeStorage(), now: () => t });
    w.stake("a", START);
    t = at(sameDay);
    assert.equal(w.balance("a"), 0, `${tz}: still the same day`);
    t = at(nextDay);
    assert.equal(w.balance("a"), FLOOR, `${tz}: topped up after midnight`);
    w.stake("a", FLOOR);
    assert.equal(w.balance("a"), 0, `${tz}: only once`);
  });
});

test("wallets saved with the old UTC day keep their chips and get one top-up per local day", () => {
  const saved = (bal, day, log) => {
    const s = fakeStorage();
    s.setItem(KEY, JSON.stringify({ w: { a: { bal, day, log } }, settled: [] }));
    return s;
  };
  inZone("America/Chicago", () => {
    // Topped up at 6:30 PM on the 25th, which the old code saved as the 26th, then lost it all.
    let t = at("2026-12-25T21:00:00-06:00");
    const evening = at("2026-12-25T18:30:00-06:00");
    const w = createWallets({ now: () => t, storage: saved(0, "2026-12-26", [
      { t: evening + 60000, d: -FLOOR, memo: "Stake" }, { t: evening, d: FLOOR, memo: "Daily top-up" },
    ]) });
    assert.equal(w.balance("a"), 0, "no second top-up the same evening");
    t = at("2026-12-26T09:00:00-06:00");
    assert.equal(w.balance("a"), FLOOR, "the next morning is not blocked by the old date");
    assert.equal(w.balance("a"), FLOOR);

    const rich = createWallets({ now: () => t, storage: saved(2340, "2026-12-24", [{ t: evening, d: 1340, memo: "Payout" }]) });
    assert.equal(rich.balance("a"), 2340, "a healthy balance is untouched");
  });
});

test("wallets persist across instances", () => {
  const s = fakeStorage();
  createWallets({ storage: s, now: () => 0 }).payout("b", 250);
  assert.equal(createWallets({ storage: s, now: () => 0 }).balance("b"), START + 250);
});

test("settleOnce pays a night only once, even after a reload", () => {
  const s = fakeStorage();
  const w = createWallets({ storage: s, now: () => 0 });
  assert.equal(w.settleOnce("night:1", () => w.payout("c", 100)), true);
  const again = createWallets({ storage: s, now: () => 0 });
  assert.equal(again.settleOnce("night:1", () => again.payout("c", 100)), false);
  assert.equal(again.balance("c"), START + 100);
});

test("affordable fee is capped by the poorest entrant, zero allowed", () => {
  const w = createWallets({ storage: fakeStorage(), now: () => 0 });
  w.stake("poor", START - 40);
  assert.equal(w.affordableFee(["rich", "poor"], 100), 40);
  w.stake("poor", 40);
  assert.equal(w.affordableFee(["rich", "poor"], 100), 0);
});

test("corrupt or blocked storage starts fresh without throwing", () => {
  const bad = { getItem: () => "{nope", setItem: () => { throw new Error("blocked"); } };
  const w = createWallets({ storage: bad, now: () => 0 });
  assert.equal(w.balance("d"), START);
  assert.ok(w.stake("d", 10));
  assert.equal(w.balance("d"), START - 10);
});
