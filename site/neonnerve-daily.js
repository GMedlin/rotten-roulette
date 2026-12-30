// Daily Run rules shared by the page and the leaderboard Worker (worker/src/index.js), so both
// agree on the day, the course and what counts as a finished run. Plus the page's API client.
import { GUESTS, guestsOf, orderOf, ORDERS, HZ, runEdges, cleanName } from "./neonnerve-game.js";

export const API_URL = "https://neonnerve-board.code-monkey-arcade.workers.dev"; // worker/; empty hides the Daily Run
export const MAX_TICKS = 10 * 60 * HZ; // longest run the board takes
export const MAX_EDGES = 5000;
const DAY_MS = 86400000;

// ---------- day and course ----------

const central = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit" });
export const dayKey = (ms) => central.format(new Date(ms));
export const previousDay = (day) => new Date(Date.parse(`${day}T12:00:00Z`) - DAY_MS).toISOString().slice(0, 10);

export function dailySeed(day) {
  let h = 0x811c9dc5; // FNV-1a
  for (const ch of `neonnerve:${day}`) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193);
  const version = courseVersion(day);
  if (version < 3) return h >>> 0;
  // Step to a seed with the day's pair of obstacles and order of zones, so no two days running feel alike.
  const n = Date.parse(day) / DAY_MS, pair = GUESTS[n % GUESTS.length];
  while (guestsOf(h >>> 0) !== pair || (version > 3 && orderOf(h >>> 0) !== n % ORDERS.length)) h = Math.imul(h ^ 0x5bd1, 0x01000193) + 1;
  return h >>> 0;
}

// Courses with zones start on this day; the all-time list counts from it too (worker/src/index.js).
export const NEW_DAY = "2026-12-30";
export const courseVersion = (day) => (day >= "2026-12-31" ? 5 : day >= NEW_DAY ? 4 : day >= "2026-12-25" ? 3 : 1);

// The open day a course belongs to: today, or yesterday for a run that crossed midnight.
export function dayOfSeed(seed, nowMs) {
  const today = dayKey(nowMs);
  return [today, previousDay(today)].find((d) => dailySeed(d) === seed) ?? null;
}

// ---------- taps ----------

// Each edge is ticks since the last one, doubled, plus 1 for a press.
export function packEdges(edges) {
  let last = 0;
  return edges.map(({ tick, down }) => {
    const v = (tick - last) * 2 + (down ? 1 : 0);
    last = tick;
    return v;
  });
}

export function unpackEdges(packed) {
  if (!Array.isArray(packed) || packed.length > MAX_EDGES) return null;
  let tick = 0;
  const edges = [];
  for (const v of packed) {
    if (!Number.isInteger(v) || v < 0 || v > MAX_TICKS * 2 + 1) return null;
    tick += v >> 1;
    if (tick > MAX_TICKS) return null;
    edges.push({ tick, down: (v & 1) === 1 });
  }
  return edges;
}

// Replay a submitted run. The score is what the replay gives; the phone never sends one.
export function checkRun(body, nowMs) {
  const bad = (error) => ({ error });
  if (!body || typeof body !== "object") return bad("bad run");
  const today = dayKey(nowMs);
  if (body.day !== today && body.day !== previousDay(today)) return bad("day closed");
  const version = courseVersion(body.day);
  if (body.version !== version) return bad("game version");
  const name = typeof body.name === "string" ? cleanName(body.name) : "";
  if (!name) return bad("name");
  const edges = unpackEdges(body.edges);
  if (!edges) return bad("bad taps");
  const r = runEdges(dailySeed(body.day), edges, MAX_TICKS, version);
  if (r.crashTick === null) return bad("unfinished run");
  return { day: body.day, name, score: r.score };
}

// ---------- API client ----------

export function makeApi(url, code, fetcher = (...a) => fetch(...a)) {
  const call = async (path, init = {}) => {
    const res = await fetcher(url + path, {
      ...init,
      headers: { "x-crew-code": code, ...(init.body ? { "content-type": "application/json" } : {}) },
      signal: AbortSignal.timeout(8000),
    });
    const out = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(out.error || `HTTP ${res.status}`), { status: res.status });
    return out;
  };
  return {
    board: () => call("/board"),
    submit: (run) => call("/runs", { method: "POST", body: JSON.stringify(run) }),
  };
}

// A refusal the server would repeat forever. A wrong code can be fixed, so that run is kept.
export const isFinal = (err) => err.status >= 400 && err.status < 500 && ![401, 408, 429].includes(err.status);
