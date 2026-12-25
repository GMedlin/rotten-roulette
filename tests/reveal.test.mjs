import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { meterState, countMs, tickTimes, bustIndex, fanLayout } from "../site/reveal.js";

test("meter puts the target line at 80% and the overflow in the last 20%", () => {
  assert.deepEqual(meterState(0, 250), { ratio: 0, fill: 0, overFill: 0, over: 0, hot: false });
  const at = meterState(250, 250);
  assert.equal(at.fill, 0.8);
  assert.equal(at.overFill, 0);
  assert.equal(at.over, 0);
  const half = meterState(125, 250);
  assert.equal(half.fill, 0.4);
  assert.equal(half.hot, false);
  assert.equal(meterState(213, 250).hot, true); // within the last 15%
  const over = meterState(275, 250);
  assert.equal(over.fill, 0.8);
  assert.ok(Math.abs(over.overFill - 0.4) < 1e-9);
  assert.equal(over.over, 25);
  assert.equal(meterState(1000, 250).overFill, 1); // past the track stays full, exact +N kept
  assert.equal(meterState(1000, 250).over, 750);
});

test("the fill spans the whole track, so its 0.8 scale lands on the target line", () => {
  const css = readFileSync(new URL("../site/style.css", import.meta.url), "utf8");
  assert.match(css, /\.rv-under \{ left: 0; width: 100%;/);
  assert.match(css, /\.rv-over \{ left: 80%; width: 20%;/);
});

test("meter with no target draws nothing", () => {
  assert.equal(meterState(40, 0).fill, 0);
  assert.equal(meterState(40, null).fill, 0);
});

test("count lengths follow the design doc", () => {
  assert.equal(countMs({ index: 0, length: 5, players: 2, before: 0, target: 250 }), 420);
  assert.equal(countMs({ index: 4, length: 5, players: 2, before: 100, target: 250 }), 620); // final card
  assert.equal(countMs({ index: 2, length: 5, players: 2, before: 220, target: 250 }), 620); // near the target
  assert.equal(countMs({ index: 0, length: 5, players: 4 }), 260);
  assert.equal(countMs({ index: 4, length: 5, players: 4 }), 420);
  assert.equal(countMs({ index: 3, length: 12, players: 2 }), 160); // long hand
  assert.equal(countMs({ index: 9, length: 12, players: 2 }), 420); // last three keep normal pace
  assert.equal(countMs({ index: 11, length: 12, players: 2 }), 620);
});

test("at most six ticks, inside the roll", () => {
  const t = tickTimes(420);
  assert.equal(t.length, 6);
  assert.ok(t.every((x) => x > 0 && x < 420));
  assert.deepEqual(t, [...t].sort((a, b) => a - b));
});

test("bust cracks on the first pick that crosses the target", () => {
  assert.equal(bustIndex([80, 90, 70, 60], 250, true), 3);
  assert.equal(bustIndex([200, 90, 10], 250, true), 1);
  assert.equal(bustIndex([80, 90], 250, false), -1);
  assert.equal(bustIndex([100, 100], 250, true), 1); // bust by another rule still cracks at the end
});

test("fan is centred, 44px apart, eight degrees a step, five cards at most", () => {
  assert.deepEqual(fanLayout(1), [{ x: 0, rot: 0 }]);
  assert.deepEqual(fanLayout(5).map((s) => s.rot), [-16, -8, 0, 8, 16]);
  assert.deepEqual(fanLayout(5).map((s) => s.x), [-88, -44, 0, 44, 88]);
  assert.deepEqual(fanLayout(2), [{ x: -22, rot: -4 }, { x: 22, rot: 4 }]);
  assert.equal(fanLayout(9).length, 5);
});
