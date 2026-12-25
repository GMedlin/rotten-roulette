import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { guardTaps } from "../site/taps.js";

// Just enough of a page: elements that can hide or be replaced, and clicks that pass through
// the window's capturing listeners before they reach their target, as in a browser.
function fakePage() {
  const win = new EventTarget();
  const el = (onclick) => ({
    isConnected: true, shown: true, clicks: 0, onclick,
    getClientRects() { return this.isConnected && this.shown ? [{}] : []; },
  });
  const mouse = (type, target, at, { x = 195, y = 600, detail = 1 } = {}) => {
    const e = new Event(type, { cancelable: true });
    for (const [k, v] of Object.entries({ target, timeStamp: at, clientX: x, clientY: y, detail })) {
      Object.defineProperty(e, k, { value: v });
    }
    return e;
  };
  // True when the press would move focus to the target.
  const press = (target, at) => win.dispatchEvent(mouse("mousedown", target, at));
  const click = (target, at, where) => {
    const e = mouse("click", target, at, where);
    let stopped = false;
    e.stopImmediatePropagation = () => { stopped = true; };
    win.dispatchEvent(e);
    if (stopped) return;
    target.clicks += 1;
    target.onclick?.();
  };
  guardTaps(win);
  return { el, press, click };
}

test("a double tap on Start does not also pick the film that lands under the finger", () => {
  const { el, click } = fakePage();
  const start = el(() => { start.shown = false; });
  const film = el();
  click(start, 1000);
  click(film, 1120, { x: 199, y: 604 });
  click(film, 1240); // a third quick tap is still the same burst
  assert.equal(start.clicks, 1);
  assert.equal(film.clicks, 0);
  click(film, 2000);
  assert.equal(film.clicks, 1, "a deliberate tap afterwards works");
});

test("a double tap on a row that was redrawn does not reach its replacement", () => {
  const { el, click } = fakePage();
  const row = el(() => { row.isConnected = false; });
  const next = el();
  click(row, 1000);
  click(next, 1100);
  assert.equal(next.clicks, 0);
});

test("a double tap on a button that turns into another button presses it once", () => {
  const { el, click } = fakePage();
  const pick = el(() => { pick.textContent = "Lock in lineup"; });
  pick.textContent = "Draft Jordan";
  click(pick, 1000);
  click(pick, 1100);
  assert.equal(pick.clicks, 1);
});

test("a double tap does not focus the search box that lands under the finger", () => {
  const { el, press, click } = fakePage();
  const start = el(() => { start.shown = false; });
  const search = el();
  assert.equal(press(start, 1000), true);
  click(start, 1000);
  assert.equal(press(search, 1100), false);
  click(search, 1100);
  assert.equal(press(search, 2000), true, "a deliberate tap still focuses it");
});

test("quick taps that mean something still count", () => {
  const { el, click } = fakePage();
  const plus = el();
  for (const at of [1000, 1100, 1200, 1300]) click(plus, at);
  assert.equal(plus.clicks, 4, "a stepper that stays on screen takes every tap");

  const start = el(() => { start.shown = false; });
  const film = el();
  click(start, 2000);
  click(film, 2150, { x: 195, y: 400 });
  assert.equal(film.clicks, 1, "a tap somewhere else is a new tap");

  const lock = el(() => { lock.shown = false; });
  const ready = el();
  click(lock, 3000);
  click(ready, 3100, { x: 0, y: 0, detail: 0 });
  assert.equal(ready.clicks, 1, "Enter and Space are not taps");
});

test("every game page loads the tap guard", () => {
  const site = new URL("../site/", import.meta.url);
  const pages = readdirSync(site).filter((f) => f.endsWith(".html") && f !== "index.html");
  assert.ok(pages.includes("movies.html"));
  for (const page of pages) {
    assert.match(readFileSync(new URL(page, site), "utf8"), /<script type="module" src="taps\.js"><\/script>/, page);
  }
});
