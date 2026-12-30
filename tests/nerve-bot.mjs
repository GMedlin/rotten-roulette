// Plays any Neon Nerve course the way a phone player could, and returns the taps.
import * as N from "../site/neonnerve-game.js";

const VIEW_Q = (480 - N.RUNNER_X) * N.Q; // track visible ahead of the runner
// late: ticks from deciding to the thumb moving. every: ticks between jetpack decisions.
export const HUMAN = { late: 12, every: 9, view: VIEW_Q }; // 100 ms, 75 ms, what is on screen
export const CASUAL = { late: 24, every: 15, view: VIEW_Q }; // 200 ms and slower corrections
export const PERFECT = { late: 0, every: 2, view: Infinity };

// Feet height to steer for: through the next gate on screen, leaning towards the one after.
function aim(s, side, { view, late }) {
  const ways = [];
  for (let i = s.next; i < s.next + 2; i++) {
    const o = s.course.at(i);
    if (!o.boxes || o.long || o.left - s.xQ > view) break;
    const [a, b] = o.boxes;
    if (!b && !side.has(i)) side.set(i, s.yQ + s.vy * late + 19 * N.Q > (a[0] + a[1]) / 2 * N.Q); // over or under, decided once
    const over = side.get(i);
    ways.push(b ? [a[1], b[0]] : over ? [a[1], N.CEILING] : [0, a[0]]);
  }
  if (!ways.length) return s.yQ < 60 * N.Q || s.yQ > 280 * N.Q ? N.CEILING / 2 - 19 : s.yQ / N.Q; // nothing to aim at yet: off the edges, then hold
  const [lo, hi] = ways[0], [lo2, hi2] = ways[1] || ways[0];
  const mid = (lo + hi) / 2 - 19, lean = (lo2 + hi2) / 2 - 19;
  return Math.max(mid - 12, Math.min(mid + 12, lean));
}

// clear: how many obstacles to handle before going hands-off. off: ticks every on-foot and flip tap is late.
export function playBot(seed, { version = N.RUN_VERSION, clear = Infinity, ticks = 120 * 120, off = 0, skill = HUMAN } = {}) {
  const { late, every } = skill;
  const s = N.newRun(seed, version);
  s.events = null;
  const edges = [];
  const at = new Map();
  const plan = (tick, down) => at.set(tick, [...(at.get(tick) || []), down]);
  const side = new Map();
  let planned = 0;
  let want = false;
  while (!s.dead && s.tick < ticks) {
    const o = s.course.at(s.next);
    // On foot: the recommended press for every obstacle, planned as it nears.
    for (let p; (p = s.course.at(planned)).T - 80 <= s.tick; planned++) {
      const def = N.OBSTACLES[p.type];
      if (planned >= clear || def.press === null) continue;
      plan(p.T - def.press + off, true);
      plan(p.T - def.press + off + def.rec, false);
    }
    const hands = s.next < clear;
    if (s.mode === "flip" && hands && (o.type === "F" || o.type === "C")) {
      const onSide = s.up === (o.type === "C");
      if (onSide && s.grounded && s.tick >= o.T - 32 + off && !at.has(s.tick)) { plan(s.tick, true); plan(s.tick + 5, false); }
    }
    if (s.mode === "jet" && s.tick % every === 0) {
      let hold = false;
      if (hands) {
        const feet = aim(s, side, skill) * N.Q;
        // Where the runner will be when the thumb moves, then whichever choice brings the speed nearest to what is needed.
        let y = s.yQ, vy = s.vy, held = s.held;
        for (let k = 0; k < late; k++) {
          for (const down of at.get(s.tick + k) || []) held = down;
          vy = Math.max(-s.jet.max, Math.min(s.jet.max, vy + (held ? s.jet.up : -s.jet.down)));
          y += vy;
        }
        const need = Math.max(-s.jet.max, Math.min(s.jet.max, (feet - y) / (every + 9)));
        hold = Math.abs(vy + s.jet.up * every - need) < Math.abs(vy - s.jet.down * every - need);
      }
      if (hold !== want) { want = hold; plan(s.tick + late, hold); }
    }
    if (s.mode !== "jet" && want) { want = false; plan(s.tick + late, false); }
    const downs = at.get(s.tick) || [];
    for (const down of downs) edges.push({ tick: s.tick, down });
    N.step(s, downs);
  }
  return { edges, s };
}
