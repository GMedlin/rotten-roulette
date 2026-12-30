import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import * as N from "../site/neonnerve-game.js";
import * as D from "../site/neonnerve-daily.js";
import { handle } from "../worker/src/index.js";
import { playBot, PERFECT } from "./nerve-bot.mjs";

const NOW = Date.parse("2027-01-10T18:00:00Z");
const DAY = "2027-01-10";
const scoreOf = (n, day = DAY) => N.runEdges(D.dailySeed(day), goodRun(day, n), undefined, D.courseVersion(day)).score;
const CODE = "test-code";

// Clear the first n obstacles the way a player would, then go hands-off until something hits.
const goodRun = (day, n, ticks) => playBot(D.dailySeed(day), { version: D.courseVersion(day), clear: n, ticks, skill: { ...PERFECT, every: 9 } }).edges;
const runBody = (name, n, day = DAY) => ({ version: D.courseVersion(day), day, name, edges: D.packEdges(goodRun(day, n)) });

// The D1 calls the Worker makes, over real SQLite.
function fakeD1() {
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync(new URL("../worker/migrations/0001_runs.sql", import.meta.url), "utf8"));
  const wrap = (sql, args = []) => ({
    bind: (...a) => wrap(sql, a),
    first: async () => db.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...args) }),
    run: async () => db.prepare(sql).run(...args),
  });
  return { prepare: (sql) => wrap(sql), batch: (list) => Promise.all(list.map((s) => s.all())) };
}
function server() {
  const env = { DB: fakeD1(), CREW_CODE: CODE };
  return async (method, path, { body, code = CODE, now = NOW, headers = {} } = {}) => {
    const res = await handle(new Request(`https://board.test${path}`, {
      method, headers: { ...(code ? { "x-crew-code": code } : {}), ...headers },
      body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
    }), env, now);
    return { status: res.status, headers: res.headers, out: await res.json().catch(() => null) };
  };
}
const pairs = (rows) => rows.map((r) => [r.name, r.score]);

test("the day turns over at midnight Central, in winter and summer", () => {
  assert.equal(D.dayKey(Date.parse("2026-12-25T05:59:59Z")), "2026-12-24");
  assert.equal(D.dayKey(Date.parse("2026-12-25T06:00:00Z")), "2026-12-25");
  assert.equal(D.dayKey(Date.parse("2027-07-01T04:59:59Z")), "2027-06-30");
  assert.equal(D.dayKey(Date.parse("2027-07-01T05:00:00Z")), "2027-07-01");
  assert.equal(D.previousDay("2027-01-01"), "2026-12-31");
  assert.equal(D.previousDay("2027-03-15"), "2027-03-14");
});

test("each day has its own fixed course", () => {
  const days = Array.from({ length: 366 }, (_, i) => D.dayKey(NOW + i * 86400000));
  assert.equal(new Set(days.map(D.dailySeed)).size, 366);
  assert.equal(D.dayOfSeed(D.dailySeed(DAY), NOW), DAY);
  assert.equal(D.dayOfSeed(D.dailySeed("2027-01-09"), NOW), "2027-01-09");
  assert.equal(D.dayOfSeed(D.dailySeed("2027-01-08"), NOW), null);
});

test("taps survive packing, and malformed ones are refused", () => {
  const edges = goodRun(DAY, 12);
  assert.deepEqual(D.unpackEdges(D.packEdges(edges)), edges);
  for (const bad of [null, "1,2", [1.5], [-1], ["3"], [NaN], [D.MAX_TICKS * 2 + 2], [D.MAX_TICKS * 2, D.MAX_TICKS * 2], Array(D.MAX_EDGES + 1).fill(0)]) {
    assert.equal(D.unpackEdges(bad), null);
  }
});

test("the server scores the replay and ignores a claimed score", async () => {
  const call = server();
  const expected = scoreOf(6);
  const r = await call("POST", "/runs", { body: { ...runBody("Ann", 6), score: 99999999 } });
  assert.equal(r.status, 200);
  assert.equal(r.out.score, expected);
  assert.deepEqual(pairs(r.out.today), [["Ann", expected]]);
});

test("the best run counts, names ignore case, and lists are sorted", async () => {
  const call = server();
  const at = scoreOf;
  await call("POST", "/runs", { body: runBody("Ann", 6) });
  await call("POST", "/runs", { body: runBody("ann", 2) });
  await call("POST", "/runs", { body: runBody("Ben", 9) });
  await call("POST", "/runs", { body: runBody("Ann", 24, "2027-01-09") });
  const { out } = await call("GET", "/board");
  assert.deepEqual(pairs(out.today), [["Ben", at(9)], ["Ann", at(6)]]);
  assert.deepEqual(pairs(out.best), [["Ann", at(24, "2027-01-09")], ["Ben", at(9)]]);
  assert.equal(out.best[0].day, "2027-01-09");
});

test("closed days, wrong versions, empty names and unfinished runs are refused", async () => {
  const call = server();
  const refuse = async (body, error) => {
    const r = await call("POST", "/runs", { body });
    assert.deepEqual([r.status, r.out.error], [422, error]);
  };
  await refuse(runBody("Ann", 3, "2027-01-08"), "day closed");
  await refuse(runBody("Ann", 3, "2027-01-11"), "day closed");
  await refuse({ ...runBody("Ann", 3), version: 0 }, "game version");
  await refuse({ ...runBody("Ann", 3), name: "   " }, "name");
  await refuse({ ...runBody("Ann", 3), edges: "nope" }, "bad taps");
  await refuse(null, "bad run");
  assert.equal(D.checkRun({ ...runBody("Ann", 0), edges: D.packEdges(goodRun(DAY, Infinity, D.MAX_TICKS)) }, NOW).error, "unfinished run");
  assert.equal((await call("POST", "/runs", { body: "{" })).status, 400);
  assert.equal((await call("POST", "/runs", { body: "x".repeat(70000) })).status, 413);
  assert.deepEqual((await call("GET", "/board")).out.today, []);
});

test("nothing works without the crew code, or when none is set", async () => {
  const call = server();
  for (const code of [null, "", "wrong", CODE + " x"]) {
    assert.equal((await call("GET", "/board", { code })).status, 401);
    assert.equal((await call("POST", "/runs", { code, body: runBody("Ann", 3) })).status, 401);
  }
  const res = await handle(new Request("https://board.test/board", { headers: { "x-crew-code": "" } }), { DB: fakeD1() }, NOW);
  assert.equal(res.status, 401);
});

test("only the arcade's own pages may read replies", async () => {
  const call = server();
  const from = async (origin) => (await call("GET", "/board", { headers: { origin } })).headers.get("access-control-allow-origin");
  assert.equal(await from("https://gmedlin.github.io"), "https://gmedlin.github.io");
  assert.equal(await from("https://example.com"), null);
  assert.equal((await call("OPTIONS", "/runs", { code: null, headers: { origin: "https://gmedlin.github.io" } })).status, 204);
});

test("a day takes at most 40 names, and those on it can still improve", async () => {
  const call = server();
  for (let i = 0; i < 40; i++) assert.equal((await call("POST", "/runs", { body: runBody(`P${i}`, 1) })).status, 200);
  assert.equal((await call("POST", "/runs", { body: runBody("Late", 1) })).status, 409);
  assert.equal((await call("POST", "/runs", { body: runBody("P3", 5) })).status, 200);
});

test("the client keeps a run it may retry and drops one the server refused", async () => {
  const api = (status) => D.makeApi("https://b.test", CODE, async () => Response.json({ error: "x" }, { status }));
  const final = async (status) => D.isFinal(await api(status).submit({}).catch((e) => e));
  assert.deepEqual(await Promise.all([422, 409, 401, 429, 500].map(final)), [true, true, false, false, false]);
  assert.equal(D.isFinal(new TypeError("offline")), false);
});

test("new courses start with their day, and the all-time list starts over with them", async () => {
  const call = server();
  const before = Date.parse("2026-12-30T05:00:00Z"), after = Date.parse("2026-12-30T07:00:00Z"); // 11 pm and 1 am Central
  assert.deepEqual(["2026-12-24", "2026-12-25", "2026-12-29", "2026-12-30", "2026-12-31"].map(D.courseVersion), [1, 3, 3, 4, 5]);
  assert.equal((await call("POST", "/runs", { body: runBody("Ann", 9, "2026-12-29"), now: before })).status, 200);
  assert.deepEqual(pairs((await call("GET", "/board", { now: before })).out.best), [["Ann", scoreOf(9, "2026-12-29")]]);
  // A run from the old day can still arrive after midnight; it stays off the new all-time list.
  assert.equal((await call("POST", "/runs", { body: runBody("Ben", 9, "2026-12-29"), now: after })).status, 200);
  assert.equal((await call("POST", "/runs", { body: runBody("Cy", 3, "2026-12-30"), now: after })).status, 200);
  assert.equal((await call("POST", "/runs", { body: { ...runBody("Cy", 3, "2026-12-30"), version: 1 }, now: after })).out.error, "game version");
  assert.deepEqual(pairs((await call("GET", "/board", { now: after })).out.best), [["Cy", scoreOf(3, "2026-12-30")]]);
});

test("the featured pair and the opening zone change every day, for years", () => {
  const seeds = new Set();
  let before = "", opened = "";
  for (let i = 0; i < 2000; i++) {
    const seed = D.dailySeed(D.dayKey(Date.parse("2026-12-25T18:00:00Z") + i * 86400000));
    const pair = N.guestsOf(seed);
    assert.notEqual(pair, before, `day ${i}`);
    before = pair;
    const opens = N.makeCourse(seed);
    opens.at(0);
    if (i > 5) assert.notEqual(opens.zones[0].mode, opened, `day ${i}`);
    opened = opens.zones[0].mode;
    seeds.add(seed);
  }
  assert.equal(seeds.size, 2000);
  assert.equal(D.dailySeed("2026-12-24"), 4107895348, "older days keep their course");
  assert.equal(D.dailySeed("2026-12-29"), 1703407959, "older days keep their course");
});
