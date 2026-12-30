// Neon Nerve: pure game logic. No DOM, no clock, no Math.random.
// Seeded course, integer fixed-timestep physics, scoring, match and share links.
// Design: docs/briefs/runner-design.md; build brief docs/briefs/runner-build.md wins where they differ.
// Bump RUN_VERSION whenever a change could alter the outcome of an existing challenge.

export const RUN_VERSION = 5; // course generator; older versions still play for older links and saved matches
export const VERSIONS = [1, 2, 3, 4, 5];
export const HZ = 120;
export const Q = 120; // position units per world unit (u)
export const UNITS_PER_METRE = 12;
export const RUNNER_X = 88;
export const HIT_W = 18;
export const HIT_H = 38;
export const CHAMBER_Y = 27; // lantern chamber centre above the feet, for sparks and the trail

// Jump, retuned per the build brief: taps (0-18 boosted ticks) fit under the bridge,
// the tower needs 27+, and the tower top sits above the bridge's safe ceiling so no hold clears both.
export const JUMP_VY = 600;
export const GRAVITY = 20; // velocity units per tick
export const HELD_GRAVITY = 6;
export const BOOST_TICKS = 30;
export const COYOTE_TICKS = 9;
export const BUFFER_TICKS = 12;
export const SPEED_START = 300;
export const SPEED_STEP = 15; // per 100 m
export const SPEED_MAX = 720;
export const PRESS_SLACK = 7; // guaranteed press window is recommended press +/- 7 ticks

const BAND_Q = 100 * UNITS_PER_METRE * Q;
const METRE_Q = UNITS_PER_METRE * Q;

// Collision geometry in world units above the track; widths are collision widths.
// press: recommended press ticks before the centre tick T. hold: guaranteed boosted-tick window.
export const OBSTACLES = {
  S: { name: "Switchbox", w: 28, top: 26, press: 30, rec: 8, hold: [0, 18], cue: "tap" },
  W: { name: "Heat sink", w: 56, top: 32, press: 30, rec: 8, hold: [0, 18], cue: "tap" },
  H: { name: "Signal tower", w: 28, top: 131, press: 48, rec: 30, hold: [27, Infinity], cue: "hold" },
  G: { name: "Broken rail", before: 37, after: 37, press: 48, rec: 30, hold: [27, Infinity], cue: "hold" },
  A: { name: "Low bridge", w: 28, top: 26, beam: { w: 64, bottom: 168, top: 186 }, press: 30, rec: 8, hold: [0, 18], cue: "short" },
  // Version 3. press null: the right move is not to press.
  K: { name: "Live wire", w: 40, bottom: 56, press: null, cue: "stay", say: "DON'T JUMP", many: "live wires", how: "Stay down under live wires" },
  B: { name: "Hover bike", w: 56, top: 42, speed: 150, press: 30, rec: 8, hold: [0, 18], cue: "tap", say: "TAP", many: "hover bikes", how: "Hover bikes come at you: tap" },
  R: { name: "Rooftop", top: 62, long: 90, press: 30, rec: 8, hold: [0, 18], cue: "tap", say: "TAP ONTO IT", many: "rooftops", how: "Tap to land on rooftops" },
  P: { name: "Spring pad", pad: 50, before: 40, after: 40, press: null, cue: "launch", say: "DON'T JUMP", many: "spring pads", how: "Don't jump, spring pads launch you" },
  // Version 4, jetpack and gravity flip zones. Solid boxes come with each one; see zoneObstacle.
  J: { name: "Gate", w: 36, press: null },
  M: { name: "Floating bar", w: 64, press: null },
  F: { name: "Floor spikes", press: null },
  C: { name: "Ceiling spikes", press: null },
};
export const SPRING_VY = 1000; // 100 ticks of flight: off the pad at T - 50, down at T + 50
const PAD_Q = 30 * Q;

// ---------- version 3 courses ----------

// Around an obstacle's centre tick: the runner must be down LEAD ticks before it, and is down again
// LAND ticks after it, both with presses 7 ticks off in the worst direction. 6 more ticks on the ground between.
export const LEAD = { S: 37, W: 37, A: 37, B: 37, R: 37, H: 55, G: 55, K: 14, P: 52 };
export const LAND = { S: 59, W: 59, A: 59, B: 59, R: 122, H: 54, G: 54, K: 14, P: 50 };
export const minGap = (a, b) => Math.max(84, LAND[a] + 6 + LEAD[b]);
export const GUESTS = ["KB", "KR", "BR", "BP", "RP"]; // live wires with spring pads would leave too little to press
const COMBOS = ["HGH", "GAG", "HAH", "HKH", "GKG", "HK", "GK", "KH", "HBH", "BG", "GB", "BHB", "RH", "RG", "HR", "GR", "PH", "PG", "HP", "GP"];

function picker(seed) {
  let h = Math.imul(seed ^ (seed >>> 16), 0x45d9f3b); // neighbouring seeds must not start alike
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  const random = makeRandom(h ^ (h >>> 16));
  return (list) => list[Math.floor((random() >>> 8) * list.length / 16777216)];
}
// The two new obstacles a course is built around; the other two turn up from 500 m.
export const guestsOf = (seed) => picker(seed)(GUESTS);

function* sequenceV3(seed, metresNow) {
  const pick = picker(seed);
  const guests = pick(GUESTS);
  const first = pick([0, 1]);
  const start = guests[first] + pick("HG") + guests[1 - first] + pick("SW") + "A"; // open on something new
  let last = "";
  for (const type of start) {
    yield { type, gap: last ? Math.max(INTRO_GAP, minGap(last, type)) + pick([0, 6, 12, 18]) : 0 };
    last = type;
  }
  let before = "";
  let rest = 0;
  for (;;) {
    const m = metresNow();
    const set = nextSet(pick, m, guests, last, before);
    const ease = band(EASE, m) + pick(m < 1000 ? [0, 6, 12, 24] : [0, 0, 6, 12]) + rest;
    for (const [i, type] of [...set].entries()) {
      yield { type, gap: minGap(last, type) + (i ? 0 : ease) };
      before = last;
      last = type;
    }
    rest = set.length > 1 ? 12 : 0;
  }
}

// The next obstacle, or a tight run of two or three. Shared with version 4; its draws are frozen.
function nextSet(pick, m, guests, last, before) {
  const others = [..."KBRP"].filter((t) => !guests.includes(t)).join("");
  const allowed = "SWHGA" + guests + (m >= 500 ? others : "");
  if (m >= 350 && pick(m < 1000 ? [1, 0] : [1, 1, 0])) return pick(COMBOS.filter((c) => c[0] !== last && [...c].every((t) => allowed.includes(t))));
  const pool = pick(m < 500 ? [1, 1, 0] : [1, 0]) ? guests : m >= 500 && pick([1, 0]) ? others : band(MIX, m);
  let set;
  do set = pick(pool); while (set === last && (set === before || "KP".includes(set)));
  return set;
}

// ---------- version 4 courses: zones that change the controls ----------
// Brief: docs/briefs/nerve-zones.md

export const CEILING = 380;
const TOP_Q = (CEILING - HIT_H) * Q; // feet height with the head on the ceiling
export const SPEED_MAX_V4 = 570; // a jetpack gate must be on screen long enough to react to
const JETS = { 4: { up: 18, down: 16, max: 540 }, 5: { up: 12, down: 10, max: 400 } }; // by version: thrust, fall, top speed
export const FLIP_GRAVITY = 40;
export const SPIKES = 44;
export const ZONES = {
  run: { name: "ON FOOT", say: "TAP TO JUMP, HOLD TO GO HIGHER", thumb: "Tap or hold to jump", how: "Tap to jump, hold to jump higher" },
  jet: { name: "JETPACK", say: "HOLD TO RISE, LET GO TO FALL", thumb: "Hold to rise", how: "Hold to rise, let go to fall" },
  flip: { name: "GRAVITY FLIP", say: "TAP TO SWAP FLOOR AND CEILING", thumb: "Tap to flip", how: "Tap to swap floor and ceiling" },
};
export const ZONE_TICKS = 1800;
export const ZONE_LEAD = 170; // clear ticks after a portal: a fall from the ceiling, then time to look
export const ORDERS = [["jet", "run", "flip"], ["flip", "run", "jet"], ["jet", "flip", "run"], ["flip", "jet", "run"]];
const LEVELS = [[400, 0], [1200, 1], [2500, 2], [Infinity, 3]];

function opening(seed) {
  const pick = picker(seed);
  const guests = pick(GUESTS); // first draw, so guestsOf holds for version 4 too
  return { pick, guests, order: pick([0, 1, 2, 3]) };
}
export const orderOf = (seed) => opening(seed).order;

// Yields { zone, T } at each portal and { type, T, ... } for each obstacle, in order.
function* sequenceV4(seed, metresAt, version) {
  const { pick, guests, order } = opening(seed);
  const parts = { run: runZone, jet: jetZone, flip: flipZone };
  let T = 0, zone = "", flown = 0;
  for (let z = 0; ; z++) {
    zone = z < 3 ? ORDERS[order][z] : pick(Object.keys(ZONES).filter((k) => k !== zone));
    yield { zone, T };
    const from = T + (z ? ZONE_LEAD : FIRST_TICK);
    T = yield* parts[zone](pick, from, from + ZONE_TICKS, metresAt, { guests, version, flown });
    if (zone === "jet") flown++;
  }
}

// Each zone returns the tick its portal out stands at.
function* runZone(pick, T, end, metresAt, { guests }) {
  const first = pick([0, 1]);
  let last = "", before = "", rest = 24;
  for (let set = guests[first]; T < end; set = nextSet(pick, metresAt(T), guests, last, before)) {
    const ease = last ? band(EASE, metresAt(T)) + pick([0, 0, 6, 12]) + rest : 0;
    for (const [i, type] of [...set].entries()) {
      if (last) T += minGap(last, type) + (i ? 0 : ease);
      yield { type, T };
      before = last;
      last = type;
    }
    rest = set.length > 1 ? 12 : 0;
  }
  return T + LAND[last] + 24;
}

// One entry per level. Version 5 (Garett: "jetpack is too hard") counts levels by jetpack zones flown, not
// metres, so the first one is always the gentlest, wherever it falls in the run. Version 4 is frozen.
const SHIFTS = [50, 80, 110, 130], TIGHT_SHIFTS = [50, 80, 100, 110], STEPS = [20, 30, 38], TIGHT_STEPS = [18, 24, 30];
const SETS = ["gates", "cave", "bar"];
const JET_ZONES = {
  4: {
    level: (metres) => band(LEVELS, metres), bar: 90,
    levels: [
      { gap: 156, wait: [130, 145], shifts: SHIFTS, steps: STEPS, sets: SETS },
      { gap: 138, wait: [110, 120, 135], shifts: SHIFTS, steps: STEPS, sets: SETS },
      { gap: 124, wait: [102, 110, 124], shifts: TIGHT_SHIFTS, steps: TIGHT_STEPS, sets: SETS },
      { gap: 112, wait: [96, 104, 116], shifts: TIGHT_SHIFTS, steps: TIGHT_STEPS, sets: SETS },
    ],
  },
  5: {
    level: (metres, flown) => Math.min(3, flown), bar: 60,
    levels: [
      { gap: 208, wait: [165, 180], shifts: [30, 50, 70], steps: [12], sets: ["gates", "gates", "bar"] },
      { gap: 188, wait: [150, 165], shifts: [40, 60, 80], steps: [12, 16], sets: SETS },
      { gap: 170, wait: [135, 150], shifts: [40, 60, 90], steps: [14, 20], sets: SETS },
      { gap: 154, wait: [125, 140], shifts: [50, 70, 100], steps: [16, 22], sets: SETS },
    ],
  },
};
function* jetZone(pick, T, end, metresAt, { version, flown }) {
  const rules = JET_ZONES[version];
  let mid = CEILING / 2; // centre of the way through
  let near = true; // after a portal or a bar the runner can be anywhere, so the next gate stays near the middle
  for (let first = true; ; first = false) {
    const { gap, wait, shifts, steps, sets } = rules.levels[rules.level(metresAt(T), flown)];
    const lo = 34 + gap / 2, hi = CEILING - lo;
    const inside = (y) => Math.max(lo, Math.min(hi, Math.round(y)));
    const set = pick(first ? ["gates"] : sets);
    if (set === "gates") {
      for (let i = 0; i < 3; i++) {
        const shift = pick(near && !i ? [20, 40] : shifts) * pick([1, -1]);
        mid = inside(mid + shift) === mid ? inside(mid - shift) : inside(mid + shift);
        yield { type: "J", T, lo: mid - gap / 2, hi: mid + gap / 2 };
        T += pick(wait);
      }
    } else if (set === "cave") {
      let dir = mid > CEILING / 2 ? -1 : 1;
      const step = pick(steps);
      for (let i = 0; i < 6; i++) {
        if (i) { T += 38; if (inside(mid + dir * step) !== mid + dir * step || !pick([0, 1, 1])) dir = -dir; mid = inside(mid + dir * step); }
        yield { type: "J", T, lo: mid - gap / 2, hi: mid + gap / 2, spark: mid };
      }
      T += wait[0];
    } else {
      const under = 118 + pick([0, 16, 32]);
      yield { type: "M", T, lo: under, hi: under + rules.bar, spark: under / 2 };
      mid = CEILING / 2; // the way out is reachable from above and below
      T += Math.max(130, wait[0]);
    }
    near = set === "bar";
    if (T >= end) return T - 60;
  }
}

const FLIP_GAP = [56, 44, 34, 27];
function* flipZone(pick, T, end, metresAt) {
  let side = "C", repeats = 0; // so the first strip is on the floor, where the runner is
  for (;;) {
    const gap = FLIP_GAP[band(LEVELS, metresAt(T))];
    for (const long of pick([[48, 60, 48], [36, 36, 36, 36], [150], [72, 36, 36], [36, 110]])) {
      if (repeats < 1 && T > FIRST_TICK && !pick([0, 1, 2, 3, 4])) repeats++; // same side again: leave it alone
      else { side = side === "F" ? "C" : "F"; repeats = 0; }
      yield { type: side, T, long };
      T += long + gap + pick([0, 0, 8, 20]);
    }
    T += pick([0, 20]);
    if (T >= end) return T;
  }
}

function zoneObstacle(i, d, travelTo) {
  const x = travelTo(d.T);
  const o = { i, type: d.type, T: d.T, xQ: x, cueQ: x, label: null, spark: null };
  if (d.long) {
    o.long = d.long;
    o.left = x;
    o.right = travelTo(d.T + d.long);
    o.boxes = [d.type === "F" ? [0, SPIKES] : [CEILING - SPIKES, CEILING]];
  } else {
    const half = OBSTACLES[d.type].w / 2 * Q;
    o.left = x - half;
    o.right = x + half;
    o.boxes = d.type === "M" ? [[d.lo, d.hi]] : [[0, d.lo], [d.hi, CEILING]];
    if (d.spark) o.spark = { xQ: x, yQ: (d.spark - HIT_H / 2 + CHAMBER_Y) * Q };
  }
  return o;
}

function makeCourseV4(seed, version) {
  seed >>>= 0;
  const list = [], zones = [], seen = new Set();
  const travelTo = (T) => travel(T, SPEED_MAX_V4);
  const next = sequenceV4(seed, (T) => metresOf(travelTo(T)), version);
  return {
    seed, zones,
    at(i) {
      while (list.length <= i) {
        const d = next.next().value;
        if (d.zone) { zones.push({ mode: d.zone, T: d.T, xQ: travelTo(d.T) }); continue; }
        const def = OBSTACLES[d.type];
        const o = def.cue ? makeObstacle(list.length, d.type, d.T, travelTo) : zoneObstacle(list.length, d, travelTo);
        const word = def.say ? d.type : def.cue; // words only the first time each move comes up
        o.label = def.cue && !seen.has(word) ? def.cue : null;
        seen.add(word);
        list.push(o);
      }
      return list[i];
    },
    get length() { return list.length; },
  };
}

// ---------- version 2 courses (frozen) ----------

// Least ticks between obstacle centres, by the later one. A hold needs its press sooner, so it needs
// more room; both leave 6 ticks on the ground when both presses are 7 ticks off in the worst direction.
export const FLOOR = { S: 102, W: 102, A: 102, H: 120, G: 120 };
const INTRO_ENDS = ["HGA", "HAG", "GHA", "GAH", "AHG", "AGH"];
const MIX = [[500, "SSWWWHHHHGGGGAAA"], [1200, "SWWHHHHHGGGGAAAA"], [Infinity, "WHHHHHHGGGGGAAAA"]];
const EASE = [[400, 24], [700, 12], [Infinity, 0]];
export const SET_PIECES = ["HA", "AH", "GA", "SHA", "HAH", "ASA", "GAG", "HGH"];
const band = (table, metres) => table.find(([to]) => metres < to)[1];

// Towers and broken rails end the most runs, so their share grows with distance.
// Yields each obstacle's type and its gap from the one before. The intro is roomy and has one of
// everything; then a weighted draw, broken up from 600 m by tight set pieces with a breather after.
function* sequence(seed, metresNow) {
  const random = makeRandom(seed);
  const pick = (list) => list[Math.floor((random() >>> 8) * list.length / 16777216)];
  const intro = pick(["SW", "WS"]) + pick(INTRO_ENDS);
  for (const [i, type] of [...intro].entries()) yield { type, gap: i ? INTRO_GAP + pick([0, 6, 12, 18]) : 0 };
  let last = intro.slice(-2);
  let rest = 0;
  for (;;) {
    const m = metresNow();
    const roomy = () => band(EASE, m) + pick(m < 1500 ? [0, 6, 12, 24] : [0, 0, 6, 12]) + rest;
    if (m >= 600 && pick(m < 1500 ? [1, 0, 0, 0] : [1, 0])) {
      const set = pick(SET_PIECES);
      for (const [i, type] of [...set].entries()) yield { type, gap: FLOOR[type] + (i ? 0 : roomy()) };
      last = (last + set).slice(-2);
      rest = 24;
      continue;
    }
    let type;
    do type = pick(band(MIX, m)); while (last === type + type);
    yield { type, gap: FLOOR[type] + roomy() };
    last = last[1] + type;
    rest = 0;
  }
}

// ---------- version 1 courses (frozen) ----------

export const INTRO = "SWHGA";
export const PATTERNS = ["SWHG", "HASW", "WGSA", "AHGS", "GHWA", "WAHG", "HGAH", "AGWH"];
export const CHUNK_OFFSETS = [0, 12, 0, 24];
export const FIRST_TICK = 240;
export const INTRO_GAP = 174;

export function speedAt(xQ, max = SPEED_MAX) {
  return Math.min(max, SPEED_START + SPEED_STEP * Math.floor(xQ / BAND_Q));
}

// Horizontal travel never depends on input or seed, so one cache per top speed serves every course and run.
const travelCaches = { [SPEED_MAX]: [0], [SPEED_MAX_V4]: [0] };
export function travel(tick, max = SPEED_MAX) {
  const travelCache = travelCaches[max];
  if (!Number.isSafeInteger(tick) || tick < 0) throw new RangeError("Invalid tick");
  while (travelCache.length <= tick) {
    const x = travelCache[travelCache.length - 1];
    travelCache.push(x + speedAt(x, max));
  }
  return travelCache[tick];
}

export const distanceTenths = (xQ) => Math.floor(xQ / (METRE_Q / 10));
export const metresOf = (xQ) => Math.floor(xQ / METRE_Q);
export const formatTenths = (t) => `${Math.floor(t / 10)}.${t % 10}`;

export function makeRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s;
  };
}

export const introExtra = (seed, i) => 6 * ((seed >>> (i * 2)) & 3);

// metres is sampled at the centre of the chunk's first obstacle.
export function nextPattern(random, metres) {
  return PATTERNS[random() >>> (metres < 500 ? 30 : 29)];
}

export function gapTicks(metres) {
  if (metres < 200) return 174;
  if (metres < 500) return 144;
  if (metres < 1000) return 126;
  return 120;
}

// Height (position units) and vertical velocity after n airborne ticks of a jump with `hold` boosted ticks.
export function jumpAt(hold, n) {
  let y = 0, vy = JUMP_VY;
  for (let a = 0; a < n; a++) {
    vy -= a < hold && a < BOOST_TICKS ? HELD_GRAVITY : GRAVITY;
    y += vy;
  }
  return { y, vy };
}

const INTRO_LENGTH = 5;

function makeObstacle(i, type, T, travelTo = travel) {
  const def = OBSTACLES[type];
  const o = {
    i, type, T,
    xQ: travelTo(T),
    cueQ: travelTo(T - (def.press ?? def.pad ?? 30)),
    label: i < INTRO_LENGTH ? def.cue : null,
    spark: null,
  };
  if (type === "G" || type === "P") {
    o.g0 = travelTo(T - def.before); // boundary positions are supported (inclusive)
    o.g1 = travelTo(T + def.after);
    o.left = o.g0;
    o.right = o.g1;
    if (type === "P") o.padQ = o.cueQ;
  } else if (type === "R") { // xQ is the front edge
    o.left = o.xQ;
    o.right = travelTo(T + def.long);
  } else {
    const half = (def.beam ? Math.max(def.w, def.beam.w) : def.w) / 2;
    o.left = o.xQ - half * Q;
    o.right = o.xQ + half * Q;
  }
  if (type === "H" || type === "G" || type === "A") {
    o.spark = { xQ: o.xQ, yQ: jumpAt(def.rec, def.press).y + CHAMBER_Y * Q };
  }
  if (type === "P") o.spark = { xQ: o.xQ, yQ: (SPRING_VY * 50 - GRAVITY * 1275) + CHAMBER_Y * Q };
  return o;
}

// Endless deterministic course. course.at(i) generates on demand; nothing reads input or the clock.
export function makeCourse(seed, version = RUN_VERSION) {
  if (version >= 4) return makeCourseV4(seed, version);
  return version === 1 ? makeCourseV1(seed) : fromSequence(seed, version === 2 ? sequence : sequenceV3);
}

function fromSequence(seed, sequence) {
  seed >>>= 0;
  const list = [];
  let T = FIRST_TICK;
  const next = sequence(seed, () => metresOf(travel(T)));
  return {
    seed,
    at(i) {
      while (list.length <= i) {
        const { type, gap } = next.next().value;
        T += gap;
        list.push(makeObstacle(list.length, type, T));
      }
      return list[i];
    },
    get length() { return list.length; },
  };
}

function makeCourseV1(seed) {
  seed >>>= 0;
  const random = makeRandom(seed);
  const list = [];
  let T = FIRST_TICK;
  let chunk = "";
  let pos = 0;
  function push(type, nextGap) {
    list.push(makeObstacle(list.length, type, T));
    T += nextGap;
  }
  function more() {
    const i = list.length;
    if (i < INTRO.length) {
      push(INTRO[i], INTRO_GAP + introExtra(seed, i));
      return;
    }
    if (pos === 0) chunk = nextPattern(random, metresOf(travel(T)));
    const type = chunk[pos];
    const gap = gapTicks(metresOf(travel(T))) + CHUNK_OFFSETS[pos];
    pos = (pos + 1) % 4;
    push(type, gap);
  }
  return {
    seed,
    at(i) {
      while (list.length <= i) more();
      return list[i];
    },
    get length() { return list.length; },
  };
}

// ---------- simulation ----------

export function newRun(seed, version = RUN_VERSION) {
  const course = makeCourse(seed, version);
  course.at(0);
  return {
    seed: seed >>> 0,
    course,
    jet: JETS[version],
    max: version >= 4 ? SPEED_MAX_V4 : SPEED_MAX,
    zone: 0, mode: course.zones?.[0].mode ?? "run", up: false, // up: gravity points at the ceiling
    tick: 0,
    xQ: 0, yQ: 0, vy: 0,
    grounded: true, airTicks: 0, held: false, boost: false, boostTicks: 0,
    coyote: 0, buffer: 0,
    dead: false, crashTick: -1, cause: null, causeType: null, causeObstacle: -1,
    next: 0, clear: Infinity,
    sparks: 0, sparkTaken: -1,
    jumps: 0, buffered: 0, presses: 0,
    milestone: 0,
    events: [],
  };
}

function emit(s, type, extra) {
  if (s.events) s.events.push(extra ? { type, tick: s.tick, ...extra } : { type, tick: s.tick });
}

function launch(s) {
  s.grounded = false;
  s.vy = JUMP_VY;
  s.airTicks = 0;
  s.coyote = 0;
  s.buffer = 0;
  s.boost = s.held;
  s.boostTicks = 0;
  s.jumps++;
  emit(s, "jump");
}

function unsupported(s, xQ) {
  const c = s.course;
  for (let k = Math.max(0, s.next - 1); k <= s.next + 1; k++) {
    const o = c.at(k);
    if (o.g0 !== undefined && xQ > o.g0 && xQ < o.g1) return o;
  }
  return null;
}

// Height of the ground under the runner: a rooftop holds until the whole body is past its end.
function floorAt(s) {
  for (let k = Math.max(0, s.next - 1); k <= s.next + 1; k++) {
    const o = s.course.at(k);
    if (o.type === "R" && s.xQ + (HIT_W / 2) * Q > o.left && s.xQ - (HIT_W / 2) * Q < o.right) return OBSTACLES.R.top * Q;
  }
  return 0;
}

function crash(s, cause, o) {
  s.dead = true;
  s.crashTick = s.tick; // 0-based index of the step that crashed = steps completed before it
  s.cause = cause;
  s.causeType = o ? o.type : null;
  s.causeObstacle = o ? o.i : -1;
  emit(s, "crash", { cause });
}

// Strict overlap: exact edge contact is safe.
function overlapX(s, xQ, w) {
  return Math.abs(s.xQ - xQ) < (HIT_W / 2 + w / 2) * Q;
}
function overlapY(s, bottom, top) {
  return s.yQ < top * Q && s.yQ + HIT_H * Q > bottom * Q;
}

export const bikeQ = (o, tick) => o.xQ + (o.T - tick) * OBSTACLES.B.speed;

function solidCause(s, o, roof) {
  if (s.grounded) return "ground";
  if (roof) return "roof";
  if (o.type === "H" && s.boostTicks < OBSTACLES.H.hold[0]) return "tower";
  return s.vy < 0 ? "late" : "early";
}

function testSolid(s, o) {
  const def = OBSTACLES[o.type];
  if (o.boxes) {
    if (s.xQ + (HIT_W / 2) * Q <= o.left || s.xQ - (HIT_W / 2) * Q >= o.right) return;
    for (const [lo, hi] of o.boxes) {
      if (overlapY(s, lo, hi)) return crash(s, o.type === "J" ? (lo ? "high" : "low") : "solid", o);
      s.clear = Math.min(s.clear, Math.max(s.yQ - hi * Q, lo * Q - s.yQ - HIT_H * Q));
    }
    return;
  }
  if (o.type === "K") {
    if (overlapX(s, o.xQ, def.w) && s.yQ + HIT_H * Q > def.bottom * Q) crash(s, "wire", o);
    return;
  }
  if (o.type === "R") {
    if (s.yQ < def.top * Q && floorAt(s)) crash(s, s.grounded ? "ground" : s.vy < 0 ? "late" : "early", o);
    return;
  }
  // A hover bike rides towards the runner and is at xQ on the centre tick.
  const xQ = o.type === "B" ? bikeQ(o, s.tick + 1) : o.xQ;
  let hit = false, roof = false, clear = Infinity;
  if (overlapX(s, xQ, def.w)) {
    if (overlapY(s, -1, def.top)) hit = true;
    else clear = s.yQ - def.top * Q;
  }
  if (def.beam && overlapX(s, xQ, def.beam.w)) {
    if (overlapY(s, def.beam.bottom, def.beam.top)) { hit = true; roof = true; }
    else clear = Math.min(clear, def.beam.bottom * Q - (s.yQ + HIT_H * Q));
  }
  if (hit) { crash(s, solidCause(s, o, roof), o); return; }
  if (clear < s.clear) s.clear = clear;
}

// Through a portal: the new zone's controls take over from wherever the runner is.
function enterZone(s) {
  s.zone++;
  s.mode = s.course.zones[s.zone].mode;
  s.up = false; s.boost = false; s.buffer = 0; s.coyote = 0;
  s.grounded = s.yQ === 0;
  s.airTicks = BOOST_TICKS; // no jump to boost
  s.vy = Math.min(s.vy, 300);
  emit(s, "zone", { mode: s.mode });
}

function flip(s) {
  s.up = !s.up;
  s.grounded = false;
  s.vy = 0;
  s.buffer = 0;
  s.jumps++;
  emit(s, "flip");
}

// Vertical movement in a jetpack or gravity flip zone; floor and ceiling both hold the runner.
function glide(s, press) {
  if (s.mode === "jet") {
    s.vy = Math.max(-s.jet.max, Math.min(s.jet.max, s.vy + (s.held ? s.jet.up : -s.jet.down)));
  } else {
    if (press) { if (s.grounded) flip(s); else s.buffer = BUFFER_TICKS; }
    else if (s.buffer > 0) { if (s.grounded) flip(s); else s.buffer--; }
    if (!s.grounded) s.vy += s.up ? FLIP_GRAVITY : -FLIP_GRAVITY;
  }
  s.yQ += s.vy;
  const was = s.grounded;
  s.grounded = false;
  if (s.yQ <= 0) { s.yQ = 0; s.vy = 0; s.grounded = !s.up; }
  else if (s.yQ >= TOP_Q) { s.yQ = TOP_Q; s.vy = 0; s.grounded = s.up; }
  if (s.grounded && !was) emit(s, "land");
}

// One fixed 1/120 s step. downs: edges assigned to this tick in timestamp order (true = press).
const NONE = [];
export function step(s, downs = NONE) {
  if (s.dead) return;
  // 1. input edges
  let press = false;
  for (let k = 0; k < downs.length; k++) {
    if (downs[k]) {
      if (!s.held) { s.held = true; press = true; s.presses++; }
    } else if (s.held) {
      s.held = false;
      s.boost = false; // releasing ends this jump's boost for good
    }
  }
  const portal = s.course.zones?.[s.zone + 1];
  if (portal && s.tick >= portal.T) enterZone(s);
  const onFoot = s.mode === "run";
  // 2. start a jump
  if (!onFoot) { /* see glide */ } else if (press) {
    if (s.grounded) launch(s);
    else s.buffer = BUFFER_TICKS;
  } else if (s.buffer > 0) {
    if (s.grounded) { s.buffered++; launch(s); }
    else s.buffer--;
  }
  // 3. horizontal
  s.xQ += speedAt(s.xQ, s.max);
  // 4. vertical
  if (!onFoot) glide(s, press);
  const wasQ = s.yQ;
  const floor = floorAt(s);
  if (onFoot && s.grounded && s.yQ > floor) { s.grounded = false; s.vy = 0; s.boost = false; s.airTicks = BOOST_TICKS; } // off the end of a roof
  if (onFoot && !s.grounded) {
    const boosting = s.boost && s.held && s.airTicks < BOOST_TICKS;
    if (boosting) s.boostTicks++;
    s.vy -= boosting ? HELD_GRAVITY : GRAVITY;
    s.yQ += s.vy;
    s.airTicks++;
  }
  // 5 and 7. support, landing, gaps
  const c = s.course;
  if (!onFoot) { /* no gaps to fall into */ } else if (!s.grounded) {
    if (s.yQ <= floor && wasQ >= floor && s.vy < 0) {
      const gap = !floor && unsupported(s, s.xQ);
      if (gap) { s.yQ = 0; crash(s, "gap-short", gap); }
      else {
        s.yQ = floor; s.vy = 0; s.grounded = true; s.coyote = 0;
        let close = false;
        for (let k = Math.max(0, s.next - 1); k <= s.next; k++) {
          const o = c.at(k);
          if (o.type === "G" && s.xQ >= o.g1 && s.xQ - o.g1 < 8 * Q) close = true;
        }
        emit(s, "land", close ? { close: true } : null);
        if (close) emit(s, "close", { gap: true });
      }
    }
  } else {
    const gap = unsupported(s, s.xQ);
    if (gap) {
      if (s.coyote === 0) s.coyote = COYOTE_TICKS + 1;
      s.coyote--;
      if (s.coyote === 0) crash(s, "gap-walk", gap);
    } else s.coyote = 0;
  }
  if (s.dead) { s.tick++; return; }
  const p = c.at(s.next);
  if (p.type === "P" && s.grounded && s.xQ >= p.padQ && s.xQ < p.padQ + PAD_Q) {
    launch(s);
    s.vy = SPRING_VY; s.boost = false; s.airTicks = BOOST_TICKS;
    emit(s, "spring");
  }
  // 6. solids
  for (let k = s.next; k <= s.next + 1; k++) {
    const o = c.at(k);
    if (o.g0 === undefined) testSolid(s, o);
    if (s.dead) { s.tick++; return; }
  }
  // 8. sparks, passing and near misses
  const o = c.at(s.next);
  if (o.spark && s.sparkTaken < o.i) {
    const dx = s.xQ - o.spark.xQ, dy = s.yQ + CHAMBER_Y * Q - o.spark.yQ;
    if (dx * dx + dy * dy <= (12 * Q) ** 2) { s.sparkTaken = o.i; s.sparks++; emit(s, "spark"); }
  }
  if (s.xQ - (HIT_W / 2) * Q > o.right) {
    if (o.type !== "G" && s.clear < 5 * Q) emit(s, "close", { obstacle: o.i });
    s.next++;
    s.clear = Infinity;
  }
  // 9. milestones
  const m = Math.floor(s.xQ / (500 * METRE_Q));
  if (m > s.milestone) { s.milestone = m; emit(s, "milestone", { metres: m * 500 }); }
  // 10.
  s.tick++;
}

// Step a whole run from sorted edges [{ tick, down }]; stops at a crash or maxTicks.
export function runEdges(seed, edges, maxTicks = 120 * 60 * 20, version = RUN_VERSION) {
  const s = newRun(seed, version);
  s.events = null;
  const sorted = [...edges].sort((a, b) => a.tick - b.tick);
  const downs = [];
  let e = 0;
  while (!s.dead && s.tick < maxTicks) {
    downs.length = 0;
    while (e < sorted.length && sorted[e].tick < s.tick) e++; // edges for ticks already simulated are dropped
    while (e < sorted.length && sorted[e].tick === s.tick) downs.push(!!sorted[e++].down);
    step(s, downs);
    if (!s.dead && e >= sorted.length && s.grounded && s.tick > (sorted.length ? sorted[sorted.length - 1].tick : 0) + 2000) break;
  }
  return result(s);
}

export function result(s) {
  return {
    crashTick: s.dead ? s.crashTick : null,
    score: distanceTenths(s.xQ),
    metres: distanceTenths(s.xQ) / 10,
    cause: s.cause,
    causeType: s.causeType,
    sparks: s.sparks,
    jumps: s.jumps,
    buffered: s.buffered,
  };
}

export const CAUSE_COPY = {
  ground: "Jump before the rail mark.",
  tower: "Hold a little longer.",
  roof: "A shorter tap gets under it.",
  "gap-short": "Hold through the gap.",
  "gap-walk": "Jump from the lit edge.",
  late: "Try jumping a little later.",
  early: "Jump a touch earlier.",
  wire: "Stay on the ground under it.",
  low: "Hold sooner to rise.",
  high: "Let go sooner to drop.",
  interrupted: "Run interrupted.",
};

const TIPS = { B: "It rides at you. Tap on the rail mark.", R: "Tap on the rail mark to land on top.", P: "Don't jump. The pad launches you over.", M: "Go over it or under it.", F: "Tap to flip up before the spikes.", C: "Tap to flip down before the spikes." };

export function crashCopy(cause, type) {
  return {
    what: type ? OBSTACLES[type].name : "Run interrupted",
    tip: TIPS[type] || CAUSE_COPY[cause] || "",
  };
}

// ---------- clock ----------

// Ticks from monotonic time, excluding paused intervals. Input edges use the same origin.
export function makeClock(startMs) {
  let paused = 0, pausedAt = null;
  return {
    pause(ms) { if (pausedAt === null) pausedAt = ms; },
    resume(ms) { if (pausedAt !== null) { paused += ms - pausedAt; pausedAt = null; } },
    get paused() { return pausedAt !== null; },
    get pausedMs() { return paused; },
    target(ms) { return Math.max(0, Math.floor(((pausedAt ?? ms) - startMs - paused) * HZ / 1000)); },
    inputTick(eventMs) { return inputTick(eventMs, startMs + paused); },
  };
}

export function inputTick(eventMs, t0) {
  return Math.max(0, Math.floor((eventMs - t0) * HZ / 1000));
}

// ---------- match ----------

export const MAX_PLAYERS = 8;
export const MAX_ROUNDS = 10;
export const DEFAULT_ROUNDS = 3;

export function roundSeed(seed, roundIndex) {
  return (seed + Math.imul(roundIndex, 0x9e3779b9)) >>> 0;
}

export function roundOrder(names, played) {
  const start = played % names.length;
  return [...names.slice(start), ...names.slice(0, start)];
}

// Best first; equal scores share a rank number.
export function rankRuns(runs) {
  const sorted = [...runs].sort((a, b) => b.score - a.score);
  let rank = 0;
  return sorted.map((r, i) => {
    if (i === 0 || r.score !== sorted[i - 1].score) rank = i + 1;
    return { ...r, rank };
  });
}

export function roundWinners(runs) {
  if (!runs.length) return [];
  const best = Math.max(...runs.map((r) => r.score));
  return runs.filter((r) => r.score === best).map((r) => r.name);
}

// Every round winner gets a point; exact ties share it (no tiebreak).
export function recordRunRound(match, runs) {
  const scores = new Map(Object.entries(match.scores));
  for (const r of runs) if (!scores.has(r.name)) scores.set(r.name, 0);
  const last = {};
  for (const name of roundWinners(runs)) {
    scores.set(name, scores.get(name) + 1);
    last[name] = 1;
  }
  return { ...match, played: match.played + 1, scores: Object.fromEntries(scores), last };
}

export function matchTable(match) {
  const table = Object.entries(match.scores).map(([name, points]) => ({ name, points }))
    .sort((a, b) => b.points - a.points || a.name.localeCompare(b.name));
  const top = table.length ? table[0].points : 0;
  return { table, leaders: table.filter((r) => r.points === top).map((r) => r.name) };
}

export function newEnvelope(seed, names, rounds, version = RUN_VERSION) {
  return {
    version,
    seed: seed >>> 0,
    names: [...names],
    match: { rounds, played: 0, scores: Object.fromEntries(names.map((n) => [n, 0])), hands: {} },
    roundSeed: seed >>> 0,
    order: [...names],
    runs: [],
    history: [],
    phase: "handoff",
    activeIndex: 0,
    active: null,
    pauses: 0,
  };
}

// Commit one attempt. The attempt id (seed, round, seat) makes it idempotent: a reload or a
// replayed callback cannot add a second run, and the last run scores the round in the same envelope.
export function commitRun(env, run) {
  const round = env.match.played;
  const id = `${env.seed}:${round}:${env.activeIndex}`;
  if (env.runs.some((r) => r.id === id)) return env;
  if (env.order[env.activeIndex] !== run.name) return env;
  const runs = [...env.runs, { ...run, id }];
  let next = { ...env, runs, active: null, phase: "ticket" };
  if (runs.length === env.order.length) {
    const match = recordRunRound(env.match, runs);
    next = {
      ...next,
      match,
      history: [...env.history, { round, seed: env.roundSeed, runs }],
    };
  }
  return next;
}

export function advance(env) {
  if (env.phase !== "ticket") return env;
  if (env.runs.length < env.order.length) return { ...env, activeIndex: env.activeIndex + 1, phase: "handoff" };
  return { ...env, phase: env.match.played >= env.match.rounds ? "champion" : "results" };
}

export function nextRound(env) {
  if (env.phase !== "results") return env;
  const played = env.match.played;
  return {
    ...env,
    roundSeed: roundSeed(env.seed, played),
    order: roundOrder(env.names, played),
    runs: [],
    activeIndex: 0,
    phase: "handoff",
    active: null,
  };
}

// A reload mid-run records an interrupted attempt at the last saved checkpoint.
export function recoverEnvelope(env) {
  if (!env || env.phase !== "run" || !env.active) return env;
  const name = env.order[env.activeIndex];
  const score = Math.max(0, Math.floor(env.active.checkpoint || 0));
  return commitRun({ ...env, phase: "run" }, { name, score, cause: "interrupted", causeType: null, sparks: env.active.sparks || 0, pauses: env.active.pauses || 0, interrupted: true });
}

const PHASES = new Set(["handoff", "run", "ticket", "results", "champion"]);
const isName = (n) => typeof n === "string" && n.length > 0 && n.length <= 20;
const isRun = (r) => r && isName(r.name) && Number.isSafeInteger(r.score) && r.score >= 0 && typeof r.id === "string";

export function validEnvelope(e) {
  try {
    if (!e || typeof e !== "object" || !VERSIONS.includes(e.version)) return false;
    if (!Number.isInteger(e.seed) || e.seed < 0 || e.seed > 0xffffffff) return false;
    if (!Number.isInteger(e.roundSeed) || e.roundSeed < 0 || e.roundSeed > 0xffffffff) return false;
    if (!Array.isArray(e.names) || e.names.length < 1 || e.names.length > MAX_PLAYERS || !e.names.every(isName)) return false;
    if (new Set(e.names).size !== e.names.length) return false;
    const m = e.match;
    if (!m || !Number.isInteger(m.rounds) || m.rounds < 1 || m.rounds > MAX_ROUNDS) return false;
    if (!Number.isInteger(m.played) || m.played < 0 || m.played > m.rounds) return false;
    if (!m.scores || typeof m.scores !== "object" || Array.isArray(m.scores)) return false;
    for (const [k, v] of Object.entries(m.scores)) if (!e.names.includes(k) || !Number.isInteger(v) || v < 0) return false;
    if (!Array.isArray(e.order) || e.order.length !== e.names.length || !e.order.every((n) => e.names.includes(n))) return false;
    if (!Array.isArray(e.runs) || e.runs.length > e.order.length || !e.runs.every(isRun)) return false;
    if (!Array.isArray(e.history)) return false;
    if (!PHASES.has(e.phase)) return false;
    if (!Number.isInteger(e.activeIndex) || e.activeIndex < 0 || e.activeIndex >= e.order.length) return false;
    if (e.phase === "champion" && m.played < m.rounds) return false;
    if (e.phase === "run" && (!e.active || typeof e.active !== "object")) return false;
    return true;
  } catch {
    return false;
  }
}

// ---------- share links ----------

export function encodeChallenge(seed, version = RUN_VERSION) {
  return `#v=${version}&s=${(seed >>> 0).toString(16).padStart(8, "0")}`;
}

export function decodeChallenge(hash) {
  const m = /^#v=(\d{1,4})&s=([0-9a-f]{8})$/.exec(hash);
  if (!m) return null;
  const version = VERSIONS.find((v) => String(v) === m[1]);
  if (!version) return null;
  return { version, seed: Number.parseInt(m[2], 16) >>> 0 };
}

// The message that goes with a course link: the scores when there are some, best first.
export function shareText(runs = []) {
  if (!runs.length) return "Neon Nerve: same track on every phone. Compare distances when you're done.";
  const ranked = rankRuns(runs);
  const m = (r) => `${formatTenths(r.score)} m`;
  if (ranked.length > 1) return `Neon Nerve: ${ranked.map((r) => `${r.name} ${m(r)}`).join(", ")}. Same track, your turn.`;
  const who = ranked[0].name === "You" ? "I" : ranked[0].name;
  return `${who} ran ${m(ranked[0])} in Neon Nerve. Same track, your turn.`;
}

// ---------- names ----------

export function cleanName(raw) {
  return String(raw ?? "").replace(/\s+/g, " ").trim().slice(0, 20);
}
