import test from "node:test";
import assert from "node:assert/strict";
import * as N from "../site/neonnerve-game.js";
import { dailySeed, dayKey } from "../site/neonnerve-daily.js";
import { playBot, PERFECT, CASUAL } from "./nerve-bot.mjs";

const { OBSTACLES, PRESS_SLACK, BOOST_TICKS } = N;
const BOUNDARY_SEEDS = [0, 1, 0x7fffffff, 0x80000000, 0xffffffff];
const MAX_HOLD = BOOST_TICKS + 10; // a hold past the boost window behaves like a full hold

// Press and release edges for one jump; a 0-tick hold is a same-tick press and release.
const jumpEdges = (press, hold) => [{ tick: press, down: true }, { tick: press + hold, down: false }];

// Step the production sim with edges until `until` ticks or a crash.
function simulate(seed, edges, until, version = 1) {
  const s = N.newRun(seed, version);
  s.events = null;
  const byTick = new Map();
  for (const e of edges) {
    if (!byTick.has(e.tick)) byTick.set(e.tick, []);
    byTick.get(e.tick).push(e.down);
  }
  const none = [];
  while (!s.dead && s.tick < until) N.step(s, byTick.get(s.tick) || none);
  return s;
}

// One isolated jump against obstacle i of a course.
function isolated(seed, i, offset, hold, version = 1) {
  const c = N.makeCourse(seed, version);
  const o = c.at(i);
  const press = o.T - OBSTACLES[o.type].press + offset;
  const earlier = [];
  for (let k = 0; k < i; k++) {
    const p = c.at(k);
    if (OBSTACLES[p.type].press === null) continue;
    earlier.push(...jumpEdges(p.T - OBSTACLES[p.type].press, OBSTACLES[p.type].rec));
  }
  return simulate(seed, [...earlier, ...jumpEdges(press, hold)], Math.min(o.T + (o.type === "R" ? 115 : 80), c.at(i + 1).T - 40), version); // stop before the next hazard
}

const holdRange = (type) => {
  const [a, b] = OBSTACLES[type].hold;
  return [a, Math.min(b, MAX_HOLD)];
};

// ---------- determinism ----------

test("same seed generates the same 2,000 obstacles, in any chunk size", () => {
  for (const v of N.VERSIONS) {
    const a = N.makeCourse(0x72cb8000, v), b = N.makeCourse(0x72cb8000, v);
    b.at(7); b.at(500); b.at(1999);
    for (let i = 0; i < 2000; i++) assert.deepEqual(a.at(i), b.at(i));
  }
});

test("different seeds give different courses", () => {
  const sig = (seed) => { const c = N.makeCourse(seed, 1); return Array.from({ length: 60 }, (_, i) => c.at(i).type + c.at(i).T).join(); };
  const seen = new Set([...BOUNDARY_SEEDS, 0x72cb8000, 12345, 999999].map(sig));
  assert.ok(seen.size >= 7);
});

test("same seed and edges give the same crash tick, cause, distance and sparks", () => {
  const edges = [...jumpEdges(212, 8), ...jumpEdges(385, 3), ...jumpEdges(545, 30), ...jumpEdges(700, 12)];
  const a = N.runEdges(0x72cb8000, edges), b = N.runEdges(0x72cb8000, edges);
  assert.deepEqual(a, b);
  assert.notEqual(a.crashTick, null);
});

test("frame schedule cannot change the simulation (render at 30, 60, 90, 120 Hz or irregularly)", () => {
  const seed = 0x0badf00d;
  const c = N.makeCourse(seed, 1);
  const edges = [];
  for (let i = 0; i < 20; i++) { const o = c.at(i); edges.push(...jumpEdges(o.T - OBSTACLES[o.type].press, OBSTACLES[o.type].rec)); }
  const until = c.at(19).T + 100;
  const ref = simulate(seed, edges, until);
  for (const frameTicks of [[4], [2], [1, 2], [1], [1, 7, 3, 11, 2]]) {
    const s = N.newRun(seed, 1); s.events = null;
    let f = 0;
    while (!s.dead && s.tick < until) {
      const target = Math.min(until, s.tick + frameTicks[f++ % frameTicks.length]);
      while (!s.dead && s.tick < target) {
        const d = edges.filter((e) => e.tick === s.tick).map((e) => e.down);
        N.step(s, d);
      }
    }
    assert.equal(s.xQ, ref.xQ); assert.equal(s.yQ, ref.yQ); assert.equal(s.sparks, ref.sparks); assert.equal(s.dead, ref.dead);
  }
});

// ---------- golden physics ----------

function trajectory(hold) {
  const edges = hold === 0 ? [{ tick: 0, down: true }, { tick: 0, down: false }] : jumpEdges(0, hold);
  const s = N.newRun(0, 1); s.events = null;
  let peak = 0;
  do {
    N.step(s, edges.filter((e) => e.tick === s.tick).map((e) => e.down));
    peak = Math.max(peak, s.yQ);
  } while (!s.grounded);
  return { peak, air: s.tick };
}

test("golden jumps", () => {
  assert.deepEqual(trajectory(0), { peak: 8700, air: 59 });
  assert.deepEqual(trajectory(12), { peak: 13440, air: 75 });
  assert.deepEqual(trajectory(18), { peak: 15582, air: 82 });
  assert.deepEqual(trajectory(27), { peak: 18510, air: 92 });
  assert.deepEqual(trajectory(30), { peak: 19410, air: 95 });
  assert.deepEqual(trajectory(55), trajectory(30), "holding past the boost window changes nothing");
});

test("releasing ends the boost; a second press mid-air cannot restart it", () => {
  const s = N.newRun(0, 1); s.events = null;
  const edges = [...jumpEdges(0, 6), { tick: 10, down: true }, { tick: 40, down: false }];
  let peak = 0;
  do { N.step(s, edges.filter((e) => e.tick === s.tick).map((e) => e.down)); peak = Math.max(peak, s.yQ); } while (!s.grounded);
  assert.equal(peak, trajectory(6).peak);
});

test("golden travel and speed", () => {
  assert.equal(N.travel(240), 72000);
  const cross = (m) => { let t = 0; while (N.travel(t) < m * 12 * 120) t++; return t; };
  assert.equal(cross(500), 2191);
  assert.equal(cross(1000), 3974);
  assert.equal(cross(1200), 4604);
  assert.equal(cross(2800), 8547);
  assert.equal(N.speedAt(N.travel(8547)), 720);
  assert.equal(N.speedAt(N.travel(30000)), 720);
});

test("no input crashes into the first switchbox at step 230 (0-based), 48.1 m", () => {
  const r = N.runEdges(0x72cb8000, [], undefined, 1);
  assert.equal(r.crashTick, 230);
  assert.equal(r.score, 481);
  assert.equal(r.cause, "ground");
  assert.equal(r.causeType, "S");
});

// ---------- golden course ----------

test("golden course, seed 0x72cb8000 (intro variation zero)", () => {
  const c = N.makeCourse(0x72cb8000, 1);
  const got = Array.from({ length: 9 }, (_, i) => [c.at(i).type, c.at(i).T, c.at(i).xQ]);
  assert.deepEqual(got, [
    ["S", 240, 72000], ["W", 414, 124200], ["H", 588, 178020], ["G", 762, 232830], ["A", 936, 287640],
    ["W", 1110, 345030], ["G", 1254, 392550], ["S", 1410, 444570], ["A", 1554, 494250],
  ]);
  assert.equal(got.slice(5).map((g) => g[0]).join(""), "WGSA", "first generated chunk");
});

test("golden course, seed 0x72cb82e7 pins introExtra", () => {
  assert.deepEqual([0, 1, 2, 3, 4].map((i) => N.introExtra(0x72cb82e7, i)), [18, 6, 12, 18, 12]);
  const c = N.makeCourse(0x72cb82e7, 1);
  assert.deepEqual(Array.from({ length: 6 }, (_, i) => [c.at(i).type, c.at(i).T]),
    [["S", 240], ["W", 432], ["H", 612], ["G", 798], ["A", 990], ["A", 1176]]);
});

test("spacing: chunk offsets apply, minimum centre gap is 120 ticks, no overlapping hazards", () => {
  for (const seed of BOUNDARY_SEEDS) {
    const c = N.makeCourse(seed, 1);
    for (let i = 1; i < 600; i++) {
      const a = c.at(i - 1), b = c.at(i);
      assert.ok(b.T - a.T >= 120, `seed ${seed} obstacle ${i}`);
      assert.ok(b.left > a.right, "hazards never overlap");
    }
  }
});

test("golden course, version 2", () => {
  const c = N.makeCourse(0x72cb8000, 2);
  assert.deepEqual(Array.from({ length: 40 }, (_, i) => c.at(i).type).join("") + c.at(39).T, "WSHAGHGAHHGWHSWWHHAAWSHAGGHGAGGHAGAGAAHH5556");
});

test("golden course, version 3", () => {
  const c = N.makeCourse(0x72cb8000, 3);
  assert.deepEqual(Array.from({ length: 40 }, (_, i) => c.at(i).type).join("") + c.at(39).T, "RGBSABBRRBRABRBRGKPKHBHGBHKPHGRGKGRHGRBG5618");
});

test("golden course, version 5", () => {
  const c = N.makeCourse(0x72cb8000, 5);
  assert.equal(Array.from({ length: 60 }, (_, i) => c.at(i).type).join("") + c.at(59).T + c.zones.map((z) => z.mode + z.T).join(""), "JJJJJJJJJMMFCFCFCCFCFCCFCFCFCRGKGRHGRBGPGHBHBGJJJJJJJJJMMJJJ8039jet0flip2025run4259jet6479");
});

test("golden course, version 4", () => {
  const c = N.makeCourse(0x72cb8000, 4);
  assert.equal(Array.from({ length: 60 }, (_, i) => c.at(i).type).join("") + c.at(59).T + c.zones.map((z) => z.mode + z.T).join(""), "JJJJJJJJJJJJJJJJJJJJJFCFCFFCFCFCFCFCBRHGRBGPGHBHBGHRJJJJJJJJ6876jet0flip2020run4072jet6226");
});

test("version 2 spacing: every gap keeps its floor, the intro is roomy and shows each obstacle", () => {
  for (let seed = 1; seed <= 300; seed++) {
    const c = N.makeCourse(seed * 2654435761, 2);
    const intro = [0, 1, 2, 3, 4].map((i) => c.at(i));
    assert.equal(intro.map((o) => o.type).sort().join(""), "AGHSW");
    assert.match(intro[0].type + intro[1].type, /^(SW|WS)$/);
    assert.equal(intro[0].T, N.FIRST_TICK);
    for (let i = 1; i < 500; i++) {
      const a = c.at(i - 1), b = c.at(i);
      assert.ok(b.T - a.T >= (i < 5 ? N.INTRO_GAP : N.FLOOR[b.type]), `seed ${seed} obstacle ${i}`);
      assert.ok(b.left > a.right, "hazards never overlap");
    }
  }
});

test("version 3: every gap keeps its floor, and both featured obstacles come in the first five", () => {
  const all = new Set();
  for (let seed = 1; seed <= 300; seed++) {
    const c = N.makeCourse(seed * 2654435761, 3);
    const types = Array.from({ length: 500 }, (_, i) => c.at(i).type).join("");
    const guests = N.guestsOf(seed * 2654435761);
    all.add(guests);
    for (const g of guests) assert.ok(types.slice(0, 5).includes(g), `${guests} missing from ${types.slice(0, 5)}`);
    assert.ok(!/KK|PP|(.)\1\1/.test(types), "no long repeats");
    for (let i = 1; i < 500; i++) {
      const a = c.at(i - 1), b = c.at(i);
      assert.ok(b.T - a.T >= (i < 5 ? N.INTRO_GAP : N.minGap(a.type, b.type)), `seed ${seed} obstacle ${i}`);
      assert.ok(b.left > a.right, "hazards never overlap");
    }
    assert.ok([..."HGAKBRP"].every((t) => types.includes(t)), "every obstacle turns up in a long run");
  }
  assert.equal(all.size, 5);
});

// The first obstacle of a type in a course, reached with the right moves before it.
const firstOf = (type) => {
  for (let seed = 1; ; seed++) {
    const c = N.makeCourse(seed, 3);
    for (let i = 0; i < 5; i++) if (c.at(i).type === type) return { seed, i, o: c.at(i) };
  }
};
const played = (type, ...own) => {
  const { seed, i, o } = firstOf(type);
  const c = N.makeCourse(seed, 3), edges = [];
  for (let k = 0; k < i; k++) {
    const p = c.at(k), d = OBSTACLES[p.type];
    if (d.press !== null) edges.push(...jumpEdges(p.T - d.press, d.rec));
  }
  for (const [lead, hold] of own) edges.push(...jumpEdges(o.T - lead, hold));
  return simulate(seed, edges, c.at(i + 1).T - 60, 3);
};
test("live wire: running under is safe, jumping into it is not", () => {
  assert.ok(!played("K").dead);
  assert.equal(played("K", [20, 8]).cause, "wire");
});
test("hover bike: rides in, so it must be jumped, and an old-timing late tap fails", () => {
  assert.equal(played("B").causeType, "B");
  assert.ok(!played("B", [30, 8]).dead);
  assert.equal(played("B", [8, 8]).causeType, "B");
});
test("rooftop: a tap lands on top and runs off the end; running into the wall ends the run", () => {
  assert.equal(played("R").causeType, "R");
  const s = played("R", [30, 8]);
  assert.ok(!s.dead && s.grounded && s.yQ === 0);
  const { o } = firstOf("R");
  const { seed, i } = firstOf("R");
  const c = N.makeCourse(seed, 3), edges = [];
  for (let k = 0; k <= i; k++) { const p = c.at(k), d = OBSTACLES[p.type]; if (d.press !== null) edges.push(...jumpEdges(p.T - d.press, d.rec)); }
  const top = simulate(seed, edges, o.T + 70, 3);
  assert.ok(top.grounded && top.yQ === OBSTACLES.R.top * N.Q, "standing on the roof");
});
test("spring pad: launches a runner who leaves it alone; a jump over the pad falls short", () => {
  assert.ok(!played("P").dead);
  assert.equal(played("P", [70, 8]).cause, "gap-short");
});

test("days do not feel alike: over 60 days nearly every opening is new", () => {
  const seen = (n) => new Set(Array.from({ length: 60 }, (_, d) => {
    const c = N.makeCourse(dailySeed(dayKey(Date.UTC(2026, 11, 26, 18) + d * 86400000)));
    return Array.from({ length: n }, (_, i) => c.at(i).type + c.at(i).T + c.at(i).boxes).join("");
  })).size;
  assert.ok(seen(5) >= 25, `${seen(5)} different first five`);
  assert.ok(seen(9) >= 55, `${seen(9)} different first nine obstacles`);
});

// ---------- version 4 zones ----------

const seeds = (n) => Array.from({ length: n }, (_, i) => Math.imul(i + 1, 2654435761) >>> 0);
const zoneSeed = (order) => seeds(200).find((seed) => N.orderOf(seed) === order);

test("zones: every course can be finished, and is fair to a player with human reactions", () => {
  const TWO_MINUTES = 120 * 120;
  for (const seed of seeds(150)) {
    for (const off of [-PRESS_SLACK, 0, PRESS_SLACK]) {
      const { s } = playBot(seed, { skill: PERFECT, off });
      assert.ok(!s.dead, `seed ${seed} off ${off}: ${s.mode} ${s.causeType} ${s.cause} at ${s.crashTick}`);
    }
  }
  const runs = seeds(150).map((seed) => playBot(seed, { ticks: TWO_MINUTES }).s);
  const early = runs.filter((s) => s.dead && s.crashTick < 120 * 40);
  assert.ok(early.length <= 3, `${early.length} of 150 human-paced runs ended inside 40 s`);
  assert.ok(runs.filter((s) => !s.dead).length >= 75, "half last two minutes");
  // Garett, on version 4: "jetpack is too hard". A slow thumb loses its first jetpack 56% of the time there.
  const lostFirst = (version) => seeds(150).filter((seed) => {
    const { s } = playBot(seed, { version, skill: CASUAL });
    return s.dead && s.mode === "jet" && s.course.zones.slice(0, s.zone + 1).filter((z) => z.mode === "jet").length === 1;
  }).length;
  assert.ok(lostFirst(5) <= 8, "a slow thumb gets through its first jetpack");
  assert.ok(lostFirst(4) >= 60, "and this check can tell");
});

test("zones: the first three zones are one of each, opening off foot, and none repeats back to back", () => {
  for (const seed of seeds(300)) {
    const c = N.makeCourse(seed);
    c.at(300);
    const modes = c.zones.map((z) => z.mode);
    assert.notEqual(modes[0], "run");
    assert.equal(new Set(modes.slice(0, 3)).size, 3);
    for (let i = 1; i < modes.length; i++) assert.notEqual(modes[i], modes[i - 1]);
    for (const [k, z] of c.zones.entries()) {
      const last = c.zones[k + 1];
      if (last) assert.ok(last.T - z.T > 1800 && last.T - z.T < 2700, `zone of ${last.T - z.T} ticks`);
    }
    for (let i = 0; i < 300; i++) {
      const o = c.at(i), z = c.zones.findLast((x) => x.T <= o.T);
      assert.equal("JM".includes(o.type) ? "jet" : "FC".includes(o.type) ? "flip" : "run", z.mode);
      assert.ok(o.T - z.T >= N.ZONE_LEAD, "a clear stretch after every portal");
      assert.ok(o.left > (i ? c.at(i - 1).right : 0), "hazards never overlap");
    }
  }
});

test("zones: doing nothing, or holding on for ever, ends the run in the first zone", () => {
  for (const seed of seeds(100)) {
    for (const edges of [[], [{ tick: 0, down: true }]]) {
      const r = N.runEdges(seed, edges);
      assert.ok(r.crashTick !== null && r.crashTick < 1970, `seed ${seed} ${edges.length}`);
    }
  }
});

test("jetpack: holding rises to the ceiling, letting go falls back, and the ceiling does not hurt", () => {
  const s = N.newRun(zoneSeed(0));
  assert.equal(s.mode, "jet");
  N.step(s, [true]);
  while (s.tick < 135) N.step(s);
  assert.equal(s.yQ, (N.CEILING - N.HIT_H) * N.Q);
  N.step(s, [false]);
  while (s.tick < 160) N.step(s);
  assert.ok(s.yQ > 0 && s.yQ < (N.CEILING - N.HIT_H) * N.Q);
});

test("gravity flip: a tap swaps sides, a tap in the air waits only 12 ticks", () => {
  const top = (N.CEILING - N.HIT_H) * N.Q;
  const after = (taps, tick) => {
    const s = N.newRun(zoneSeed(1));
    assert.equal(s.mode, "flip");
    while (s.tick < tick) N.step(s, taps.includes(s.tick) ? [true, false] : []);
    return s;
  };
  assert.equal(after([20], 80).yQ, top);
  assert.equal(after([20, 80], 140).yQ, 0);
  assert.equal(after([20, 30], 140).yQ, top, "too early to count");
  assert.equal(after([20, 58], 140).yQ, 0, "kept until landing");
});

test("a run is the same in version 4 however its taps reach the sim", () => {
  const { edges, s } = playBot(12345, { clear: 60 });
  assert.ok(s.dead);
  const r = N.runEdges(12345, edges);
  assert.deepEqual([r.crashTick, r.score, r.cause], [s.crashTick, N.distanceTenths(s.xQ), s.cause]);
});

// ---------- guaranteed windows ----------

for (const version of [1, 2, 3]) test(`version ${version} isolated windows: every press offset and hold in the guaranteed window clears, across speed bands`, () => {
  // Sample encounters from every speed band up to the cap on several seeds.
  let checked = 0;
  for (const seed of [0x72cb8000, 7, 0xdeadbeef]) {
    const c = N.makeCourse(seed, version);
    for (let i = 0; c.at(i).T < 9500; i += 3) {
      const o = c.at(i);
      if (OBSTACLES[o.type].press === null) continue;
      const [h0, h1] = holdRange(o.type);
      for (let off = -PRESS_SLACK; off <= PRESS_SLACK; off++) {
        for (let h = h0; h <= h1; h++) {
          const s = isolated(seed, i, off, h, version);
          assert.ok(!s.dead, `seed ${seed} #${i} ${o.type} T${o.T} off ${off} hold ${h}: ${s.cause}`);
          checked++;
        }
      }
    }
  }
  assert.ok(checked > 10000);
});

test("tap/hold band: no hold clears both the bridge and the tower at the same press offset", () => {
  // Hazards at the same speed, same centre tick; vary press offset widely and every hold.
  const seed = 0x72cb8000;
  const c = N.makeCourse(seed, 1);
  const find = (type, from) => { for (let i = from; ; i++) if (c.at(i).type === type) return i; };
  for (const from of [0, 40, 120]) {
    const h = find("H", from), a = find("A", from);
    for (let lead = 20; lead <= 70; lead++) {
      for (let hold = 0; hold <= MAX_HOLD; hold++) {
        const tower = isolated(seed, h, OBSTACLES.H.press - lead, hold);
        const bridge = isolated(seed, a, OBSTACLES.A.press - lead, hold);
        assert.ok(tower.dead || bridge.dead, `lead ${lead} hold ${hold} clears both`);
      }
    }
  }
  // The bands themselves: bridge takes at least 0-18 ticks (150 ms); the tower needs more than that.
  assert.ok(OBSTACLES.A.hold[1] >= 18);
  assert.ok(OBSTACLES.H.hold[0] > OBSTACLES.A.hold[1]);
});

test("gap boundary is supported: press T-55 with a 27-tick hold lands exactly on the far edge and survives", () => {
  const c = N.makeCourse(0x72cb8000, 1);
  const g = c.at(3);
  assert.equal(g.type, "G");
  const s = isolated(0x72cb8000, 3, -PRESS_SLACK, 27);
  assert.ok(!s.dead);
  // The landing step is T + 36 (0-based), which completes tick T + 37: exactly the far boundary.
  const t = N.newRun(0x72cb8000, 1);
  const edges = [];
  for (let k = 0; k < 3; k++) { const p = c.at(k); edges.push(...jumpEdges(p.T - OBSTACLES[p.type].press, OBSTACLES[p.type].rec)); }
  edges.push(...jumpEdges(g.T - 55, 27));
  let landedAt = null;
  const byTick = (k) => edges.filter((e) => e.tick === k).map((e) => e.down);
  while (t.tick < g.T + 60) {
    const air = !t.grounded;
    N.step(t, byTick(t.tick));
    if (air && t.grounded && t.tick - 1 > g.T - 55) { landedAt = { tick: t.tick - 1, xQ: t.xQ }; break; }
  }
  assert.deepEqual(landedAt, { tick: g.T + 36, xQ: g.g1 });
  // One tick less hold lands one tick short, inside the gap.
  assert.equal(isolated(0x72cb8000, 3, -PRESS_SLACK, 26).cause, "gap-short");
});

// ---------- negative controls ----------

test("negative controls fail as they should", () => {
  const seed = 0x72cb8000;
  // No input into a switchbox.
  assert.equal(N.runEdges(seed, [], undefined, 1).cause, "ground");
  // A minimum tap at a tower, anywhere in the press window.
  for (let off = -PRESS_SLACK; off <= PRESS_SLACK; off++) assert.equal(isolated(seed, 2, off, 0).cause, "tower");
  // A hold past the bridge window under the bridge.
  for (const h of [19, 24, 30, 40]) assert.equal(isolated(seed, 4, 0, h).cause, "roof");
  // An early landing inside the broken rail.
  assert.equal(isolated(seed, 3, 0, 8).cause, "gap-short");
});

test("negative control: an exclusive gap boundary would kill the boundary landing", () => {
  // Same jump as the boundary golden; nudging the far edge one unit further makes it a crash,
  // so the golden proves the inclusive rule rather than slack.
  const c = N.makeCourse(0x72cb8000, 1);
  const g = c.at(3);
  const s = N.newRun(0x72cb8000, 1); s.events = null;
  s.course = { seed: c.seed, at: (i) => (i === 3 ? { ...g, g1: g.g1 + 1, right: g.right + 1 } : c.at(i)) };
  const edges = [];
  for (let k = 0; k < 3; k++) { const p = c.at(k); edges.push(...jumpEdges(p.T - OBSTACLES[p.type].press, OBSTACLES[p.type].rec)); }
  edges.push(...jumpEdges(g.T - 55, 27));
  while (!s.dead && s.tick < g.T + 60) N.step(s, edges.filter((e) => e.tick === s.tick).map((e) => e.down));
  assert.equal(s.cause, "gap-short");
});

test("coyote time: last eligible press survives, one tick later crashes", () => {
  const seed = 0x72cb8000;
  const c = N.makeCourse(seed, 1);
  const g = c.at(3);
  const before = [];
  for (let k = 0; k < 3; k++) { const p = c.at(k); before.push(...jumpEdges(p.T - OBSTACLES[p.type].press, OBSTACLES[p.type].rec)); }
  // First tick the walking runner is over the gap.
  const s = simulate(seed, before, g.T - 60);
  let k0 = s.tick;
  const probe = simulate(seed, before, g.T - 60);
  while (!(probe.xQ > g.g0)) { N.step(probe, []); }
  k0 = probe.tick - 1;
  const ok = simulate(seed, [...before, ...jumpEdges(k0 + 9, 30)], g.T + 120);
  assert.ok(!ok.dead || ok.cause !== "gap-walk", "press on the 9th coyote tick launches");
  const late = simulate(seed, [...before, ...jumpEdges(k0 + 10, 30)], g.T + 120);
  assert.equal(late.cause, "gap-walk");
  assert.equal(late.crashTick, k0 + 9);
});

test("jump buffer: a press within 12 ticks of landing jumps on the tick after landing", () => {
  const air = trajectory(0).air; // lands during step air-1
  const s = simulate(0x72cb8000, [{ tick: 0, down: true }, { tick: 0, down: false }, { tick: air - 12, down: true }, { tick: air - 12, down: false }], air + 2);
  assert.equal(s.buffered, 1);
  const t = simulate(0x72cb8000, [{ tick: 0, down: true }, { tick: 0, down: false }, { tick: air - 14, down: true }, { tick: air - 14, down: false }], air + 2);
  assert.equal(t.buffered, 0);
});

// ---------- generated courses: the clearability contract ----------

// Versions 1 and 2 are frozen, so a sample of each is enough.
for (const [version, seeds] of [[1, 100], [2, 100], [3, 500]]) test(`version ${version}: ${seeds} seeds x 500 encounters x 7 input schedules: 0 deaths, 0 buffered jumps`, () => {
  const SCHEDULES = [
    () => [0, null],
    () => [-PRESS_SLACK, "min"],
    () => [-PRESS_SLACK, "max"],
    () => [PRESS_SLACK, "min"],
    () => [PRESS_SLACK, "max"],
    (i, r) => [(r() % (2 * PRESS_SLACK + 1)) - PRESS_SLACK, "rand"],
    (i) => (i % 2 ? [PRESS_SLACK, "min"] : [-PRESS_SLACK, "max"]),
  ];
  const ENC = 500;
  let deaths = 0, buffered = 0, sparksMissed = 0, runs = 0;
  const downs = [true], ups = [false], both = [true, false], none = [];
  for (let seed = 1; seed <= seeds; seed++) {
    const c = N.makeCourse(seed * 2654435761, version);
    for (let k = 0; k < SCHEDULES.length; k++) {
      const r = N.makeRandom(seed * 31 + k);
      const pressAt = new Int32Array(ENC), relAt = new Int32Array(ENC);
      let sparkable = 0;
      for (let i = 0; i < ENC; i++) {
        const o = c.at(i), def = OBSTACLES[o.type];
        if (def.press === null) { // the right move is no press at all
          pressAt[i] = relAt[i] = -1;
          if (k === 0 && o.spark) sparkable++;
          continue;
        }
        const [off, which] = SCHEDULES[k](i, r);
        const [h0, h1] = [def.hold[0], Math.min(def.hold[1], MAX_HOLD)];
        const hold = which === null ? def.rec : which === "min" ? h0 : which === "max" ? h1 : h0 + (r() % (h1 - h0 + 1));
        pressAt[i] = o.T - def.press + off;
        relAt[i] = pressAt[i] + hold;
        if (k === 0 && o.spark) sparkable++;
      }
      const s = N.newRun(c.seed, version);
      s.course = c;
      s.events = null;
      const until = Math.min(c.at(ENC - 1).T + 80, c.at(ENC).T - 56); // stop before the first obstacle nobody plays
      let p = 0, q = 0;
      while (!s.dead && s.tick < until) {
        const t = s.tick;
        while (p < ENC && pressAt[p] === -1) p++;
        while (q < ENC && relAt[q] === -1) q++;
        const d = p < ENC && pressAt[p] === t, u = q < ENC && relAt[q] === t;
        if (d) p++;
        if (u) q++;
        N.step(s, d && u ? both : d ? downs : u ? ups : none);
      }
      runs++;
      if (s.dead) { deaths++; if (deaths < 4) console.log("death", seed, k, s.cause, s.causeType, s.causeObstacle); }
      buffered += s.buffered;
      if (k === 0 && s.sparks !== sparkable) sparksMissed++;
    }
  }
  assert.equal(runs, seeds * 7);
  assert.equal(deaths, 0);
  assert.equal(buffered, 0);
  assert.equal(sparksMissed, 0, "every recommended spark is collectible");
});

// ---------- clock and pause ----------

test("pause: input ticks after a pause use startMs + pausedMs, matching the sim target", () => {
  const clock = N.makeClock(1000);
  assert.equal(clock.target(2000), 120);
  clock.pause(2000);
  assert.equal(clock.target(7000), 120, "the course does not advance while paused");
  clock.resume(7000);
  assert.equal(clock.target(7500), 180);
  assert.equal(clock.inputTick(7500), 180, "a tap after resume lands on the tick the player sees");
  assert.equal(N.inputTick(7500, 1000 + clock.pausedMs), 180);
  assert.equal(N.inputTick(500, 1000), 0, "events before the start clamp to tick 0");
});

// ---------- match ----------

const run = (name, score) => ({ name, score });

test("scores compare as integer tenths; ties share the point and share a rank", () => {
  const m = N.recordRunRound({ rounds: 3, played: 0, scores: {}, hands: {} }, [run("A", 6043), run("B", 6043), run("C", 4157)]);
  assert.deepEqual(m.scores, { A: 1, B: 1, C: 0 });
  assert.deepEqual(N.rankRuns([run("C", 1), run("A", 5), run("B", 5)]).map((r) => [r.name, r.rank]), [["A", 1], ["B", 1], ["C", 3]]);
  const t = N.matchTable({ scores: { A: 2, B: 2, C: 0 } });
  assert.deepEqual(t.leaders, ["A", "B"]);
});

test("starting seat rotates each round", () => {
  assert.deepEqual(N.roundOrder(["a", "b", "c"], 0), ["a", "b", "c"]);
  assert.deepEqual(N.roundOrder(["a", "b", "c"], 1), ["b", "c", "a"]);
  assert.deepEqual(N.roundOrder(["a", "b", "c"], 4), ["b", "c", "a"]);
  assert.equal(N.roundSeed(0x72cb8000, 0), 0x72cb8000);
  assert.notEqual(N.roundSeed(0x72cb8000, 1), 0x72cb8000);
});

test("envelope: one attempt per seat, last run scores once, reload cannot score twice", () => {
  let e = N.newEnvelope(0x72cb8000, ["Garett", "Riley"], 2);
  assert.ok(N.validEnvelope(e));
  e = N.commitRun(e, run("Garett", 5354));
  assert.equal(N.commitRun(e, run("Garett", 9999)), e, "same seat cannot submit twice");
  e = N.advance(e);
  assert.equal(e.phase, "handoff");
  assert.equal(e.order[e.activeIndex], "Riley");
  e = N.commitRun(e, run("Riley", 6043));
  assert.deepEqual(e.match.scores, { Garett: 0, Riley: 1 });
  const reloaded = JSON.parse(JSON.stringify(e));
  assert.ok(N.validEnvelope(reloaded));
  assert.deepEqual(N.commitRun(reloaded, run("Riley", 7000)).match.scores, { Garett: 0, Riley: 1 }, "a second commit after reload awards nothing");
  e = N.advance(e);
  assert.equal(e.phase, "results");
  e = N.nextRound(e);
  assert.deepEqual(e.order, ["Riley", "Garett"]);
  assert.equal(e.roundSeed, N.roundSeed(0x72cb8000, 1));
  e = N.advance(N.commitRun(e, run("Riley", 100)));
  e = N.advance(N.commitRun(e, run("Garett", 100)));
  assert.equal(e.phase, "champion");
  assert.deepEqual(e.match.scores, { Garett: 1, Riley: 2 });
});

test("an active run interrupted by a reload records its checkpoint once", () => {
  let e = N.newEnvelope(5, ["Solo"], 1);
  e = { ...e, phase: "run", active: { checkpoint: 1234, sparks: 2, pauses: 0 } };
  assert.ok(N.validEnvelope(e));
  const r = N.recoverEnvelope(e);
  assert.equal(r.runs.length, 1);
  assert.equal(r.runs[0].score, 1234);
  assert.equal(r.runs[0].interrupted, true);
  assert.equal(N.recoverEnvelope(r), r, "recovering a committed envelope is a no-op");
});

test("corrupt, obsolete and hostile saved state is rejected safely", () => {
  const good = N.newEnvelope(1, ["A", "B"], 3);
  for (const bad of [null, 7, "x", [], { ...good, version: 0 }, { ...good, names: [] }, { ...good, names: ["A", "A"] },
    { ...good, phase: "nope" }, { ...good, seed: -1 }, { ...good, match: { ...good.match, rounds: 99 } },
    { ...good, match: { ...good.match, scores: { Z: 1 } } }, { ...good, runs: [{ name: "A", score: "9", id: "x" }] },
    { ...good, activeIndex: 5 }, { ...good, phase: "run", active: null }]) {
    assert.equal(N.validEnvelope(bad), false, JSON.stringify(bad));
  }
  const proto = N.newEnvelope(1, ["__proto__", "constructor", "toString"], 1);
  assert.ok(N.validEnvelope(JSON.parse(JSON.stringify(proto))));
  const m = N.recordRunRound(proto.match, [run("__proto__", 5), run("constructor", 3), run("toString", 1)]);
  assert.equal(m.scores.__proto__, 1);
  assert.equal(Object.getPrototypeOf(m.scores), Object.prototype);
  assert.equal(m.scores.constructor, 0);
});

test("names are trimmed to 20 characters", () => {
  assert.equal(N.cleanName("   Riley    Q   "), "Riley Q");
  assert.equal(N.cleanName("x".repeat(40)).length, 20);
});

// ---------- share links ----------

test("links round-trip every boundary seed and 10,000 generated seeds", () => {
  const r = N.makeRandom(42);
  for (const seed of [...BOUNDARY_SEEDS, ...Array.from({ length: 10000 }, r)]) {
    const h = N.encodeChallenge(seed);
    assert.match(h, /^#v=5&s=[0-9a-f]{8}$/);
    assert.deepEqual(N.decodeChallenge(h), { version: 5, seed: seed >>> 0 });
    assert.deepEqual(N.decodeChallenge(N.encodeChallenge(seed, 1)), { version: 1, seed: seed >>> 0 });
  }
});

test("links reject bad versions and malformed seeds", () => {
  for (const h of ["", "#", "#v=0&s=72cb8000", "#v=6&s=72cb8000", "#v=1", "#s=72cb8000", "#v=1&s=72cb800", "#v=1&s=72cb80000",
    "#v=1&s=72CB8000", "#v=1&s=-2cb8000", "#v=1&s=72cb8000&s=00000000", "#v=1&v=1&s=72cb8000", "#v=1&s=zzzzzzzz",
    "#v=99999&s=72cb8000"]) {
    assert.equal(N.decodeChallenge(h), null, h);
  }
});

test("a decoded link generates the exact golden course on a clean client", () => {
  const { seed, version } = N.decodeChallenge("#v=1&s=72cb8000"); // a link shared before version 2
  const c = N.makeCourse(seed, version);
  assert.deepEqual([c.at(0).T, c.at(5).type, c.at(8).xQ], [240, "W", 494250]);
});

test("the share message carries the scores, best first", () => {
  const ann = { name: "Ann", score: 8123 }, ben = { name: "Ben", score: 9040 };
  assert.match(N.shareText([]), /same track on every phone/);
  assert.equal(N.shareText([ann]), "Ann ran 812.3 m in Neon Nerve. Same track, your turn.");
  assert.equal(N.shareText([{ name: "You", score: 8123 }]), "I ran 812.3 m in Neon Nerve. Same track, your turn.");
  assert.equal(N.shareText([ann, ben]), "Neon Nerve: Ben 904.0 m, Ann 812.3 m. Same track, your turn.");
});
