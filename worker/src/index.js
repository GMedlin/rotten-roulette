// Neon Nerve crew leaderboard. Brief: docs/briefs/leaderboard.md
import { checkRun, dayKey, NEW_DAY } from "../../site/neonnerve-daily.js";

const ORIGINS = ["https://gmedlin.github.io", "http://127.0.0.1:8765"];
const MAX_BODY = 64 * 1024;
const NAMES_PER_DAY = 40; // keeps a leaked code from filling the database

const digest = async (s) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
async function sameCode(given, secret) {
  if (!secret) return false; // no secret set: closed, not open
  const [a, b] = await Promise.all([digest(given ?? ""), digest(secret)]);
  return a.reduce((diff, x, i) => diff | (x ^ b[i]), 0) === 0;
}

async function board(db, day) {
  const [today, best] = await db.batch([
    db.prepare("SELECT name, score FROM runs WHERE day = ? ORDER BY score DESC, created_at LIMIT 20").bind(day),
    // SQLite takes name and day from the row that holds the MAX.
    db.prepare("SELECT name, day, MAX(score) AS score FROM runs WHERE day >= ? GROUP BY name_key ORDER BY score DESC LIMIT 20")
      .bind(day >= NEW_DAY ? NEW_DAY : ""), // older courses were easier, so their distances don't compare
  ]);
  return { day, today: today.results, best: best.results };
}

async function submit(db, body, now) {
  const run = checkRun(body, now);
  if (run.error) return { status: 422, out: { error: run.error } };
  const key = run.name.toLowerCase();
  const seen = await db.prepare("SELECT COUNT(*) AS n, COALESCE(SUM(name_key = ?), 0) AS mine FROM runs WHERE day = ?").bind(key, run.day).first();
  if (!seen.mine && seen.n >= NAMES_PER_DAY) return { status: 409, out: { error: "board full" } };
  await db.prepare(`INSERT INTO runs (day, name_key, name, score) VALUES (?, ?, ?, ?)
    ON CONFLICT (day, name_key) DO UPDATE SET name = excluded.name, score = excluded.score, created_at = CURRENT_TIMESTAMP
    WHERE excluded.score > runs.score`).bind(run.day, key, run.name, run.score).run();
  return { status: 200, out: { score: run.score, ...(await board(db, run.day)) } };
}

export async function handle(req, env, now = Date.now()) {
  const origin = req.headers.get("origin");
  const headers = { "vary": "origin", "cache-control": "no-store" };
  if (ORIGINS.includes(origin)) headers["access-control-allow-origin"] = origin;
  const reply = (status, out) => Response.json(out, { status, headers });

  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: { ...headers, "access-control-allow-methods": "GET, POST", "access-control-allow-headers": "content-type, x-crew-code", "access-control-max-age": "86400" } });
  }
  if (!(await sameCode(req.headers.get("x-crew-code"), env.CREW_CODE))) return reply(401, { error: "crew code" });

  const route = `${req.method} ${new URL(req.url).pathname}`;
  if (route === "GET /board") return reply(200, await board(env.DB, dayKey(now)));
  if (route === "POST /runs") {
    if (Number(req.headers.get("content-length")) > MAX_BODY) return reply(413, { error: "too big" });
    const text = await req.text();
    if (text.length > MAX_BODY) return reply(413, { error: "too big" });
    let body;
    try { body = JSON.parse(text); } catch { return reply(400, { error: "bad run" }); }
    const { status, out } = await submit(env.DB, body, now);
    return reply(status, out);
  }
  return reply(404, { error: "not found" });
}

export default { fetch: (req, env) => handle(req, env) };
