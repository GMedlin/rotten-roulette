import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  NIGHT_VERSION, SLOTS, blocked, buildSlate, emptyLineup, encodeLink, place,
} from "../site/capclash-game.js";

const stats = readFileSync(new URL("../site/nba-stats.json", import.meta.url), "utf8");
const { built } = JSON.parse(stats);
const SEED = 123456;
const ERA = "2010";

// Just enough of a page for capclash.js to open on: elements that remember what is set on them.
function fakeElement() {
  return {
    hidden: false, textContent: "", value: "", dataset: {}, style: { setProperty() {} }, children: [],
    classList: { add() {}, remove() {}, toggle() {} },
    addEventListener() {}, setAttribute() {}, append() {}, replaceChildren() {},
  };
}

let opened = 0;
// Opens the page with this query and this phone storage; returns the section on screen.
async function open(query, storage) {
  const ids = new Map();
  const byId = (id) => {
    if (!ids.has(id)) ids.set(id, fakeElement());
    return ids.get(id);
  };
  for (const id of ["slate", "build", "handoff", "ready", "broadcast"]) byId(id).hidden = true; // as in capclash.html
  globalThis.document = {
    getElementById: byId, createElement: fakeElement, addEventListener() {}, body: fakeElement(), documentElement: fakeElement(),
  };
  globalThis.window = { scrollTo() {} };
  globalThis.location = { search: query && `?${query}`, pathname: "/capclash.html", origin: "https://example.test" };
  globalThis.localStorage = {
    getItem: (k) => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, String(v)), removeItem: (k) => storage.delete(k),
  };
  globalThis.fetch = async () => ({ json: async () => JSON.parse(stats) });
  await import(`../site/capclash.js?open=${opened += 1}`); // a new query is a fresh copy, like a reload
  for (let i = 0; i < 5; i++) await new Promise((r) => setImmediate(r)); // let the roster load finish
  assert.equal(byId("built").textContent, built, "the page finished loading");
  return ["setup", "slate", "build", "handoff", "ready", "broadcast"].filter((id) => !byId(id).hidden).join();
}

// A phone where Ann and Bo have locked their lineups but not watched the night.
function phoneWithNight() {
  const slate = buildSlate(JSON.parse(stats), SEED, ERA);
  const lineup = (order) => {
    let l = emptyLineup();
    for (const s of SLOTS) l = place(slate, l, s, slate.players.filter((p) => !blocked(slate, l, s, p)).sort(order)[0].idx);
    return SLOTS.map((s) => l[s]);
  };
  const entries = [
    { name: "Ann", idx: lineup((a, b) => b.salary - a.salary) },
    { name: "Bo", idx: lineup((a, b) => a.salary - b.salary) },
  ];
  return new Map([
    ["rr.players", JSON.stringify(["Ann", "Bo"])],
    ["rr.capclash.night", JSON.stringify({ seed: SEED, era: ERA, built, v: NIGHT_VERSION, fee: 25, entries })],
  ]);
}

const slateLink = (seed, era = ERA) => encodeLink({ seed, era, built });
const balances = (phone) => Object.values(JSON.parse(phone.get("rr.chips")).w).map((w) => w.bal);

test("reloading after the last lineup locks returns to the saved night and pays once", async () => {
  // Spinning puts the slate's own link in the address bar, so that is what a reload opens.
  const phone = phoneWithNight();
  assert.equal(await open(slateLink(SEED), phone), "ready");
  const paid = balances(phone);
  assert.deepEqual([...paid].sort(), [1025, 975]);
  assert.equal(await open(slateLink(SEED), phone), "ready", "a second reload");
  assert.deepEqual(balances(phone), paid);
});

test("the saved night also opens from the plain page", async () => {
  assert.equal(await open("", phoneWithNight()), "ready");
});

test("a link to a different slate still opens that slate, and keeps the saved night", async () => {
  for (const link of [slateLink(SEED + 1), slateLink(SEED, "2020")]) {
    const phone = phoneWithNight();
    assert.equal(await open(link, phone), "setup");
    assert.ok(phone.has("rr.capclash.night"));
  }
});
