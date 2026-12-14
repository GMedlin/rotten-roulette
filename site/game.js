// Pure game logic: no DOM. Imported by app.js and by tests/game.test.mjs.
//
// A round: a category (actor, director or genre), a target SUM of Tomatometer
// scores, a pick count (exact number or "any"), and Price Is Right rules
// (over the target busts). Every player picks from the full portfolio.

export const GENRES = [
  "Action", "War", "Western", "Heist", "Crime", "Martial Arts", "Buddy Movie", "Spy",
  "Sports", "Boxing", "Gangster", "Disaster", "Sci-Fi", "Comedy", "Superhero",
  "Post-Apocalyptic", "Zombie", "Monster", "Horror", "Action Thriller", "Crime Thriller",
];
export const ERAS = { any: 0, "1980": 1980, "1990": 1990, "2000": 2000 };
export const MAX_PICKS = 10;
const GENRE_PORTFOLIO = 150; // genres have hundreds of films; keep the recognizable ones

export function rngFrom(seed) {
  // mulberry32
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const newSeed = () => Math.floor(Math.random() * 2 ** 32);
const pick = (rng, list) => list[Math.floor(rng() * list.length)];

function weightedPick(rng, items, weight) {
  const total = items.reduce((s, x) => s + weight(x), 0);
  let r = rng() * total;
  for (const x of items) {
    r -= weight(x);
    if (r <= 0) return x;
  }
  return items[items.length - 1];
}

export function buildIndex(films, fame = {}) {
  const byId = new Map(films.map((f) => [f.id, f]));
  const tally = (field) => {
    const m = new Map();
    for (const f of films) for (const name of f[field]) {
      const e = m.get(name) || { name, films: 0, reach: 0, fame: fame[name] ?? 0 };
      e.films += 1;
      e.reach += f.links;
      m.set(name, e);
    }
    return m;
  };
  const actors = tally("cast");
  const directors = tally("directors");
  // Marquee pools: the person's own fame times how well-known their films are, so
  // neither a cameo-heavy celebrity nor a prolific character actor tops the list.
  const top = (m, minFilms, n) => [...m.values()].filter((e) => e.films >= minFilms)
    .sort((a, b) => b.fame * b.reach - a.fame * a.reach).slice(0, n);
  return {
    films,
    byId,
    actors,
    directors,
    marqueeActors: top(actors, 10, 250),
    marqueeDirectors: top(directors, 7, 120),
    names: [...top(actors, 6, 3000), ...top(directors, 4, 800)].map((e) => e.name),
  };
}

export function portfolio(index, kind, value, era = "any") {
  const minYear = ERAS[era] ?? 0;
  let list = index.films.filter((f) => {
    if (f.year < minYear) return false;
    if (kind === "actor") return f.cast.includes(value);
    if (kind === "director") return f.directors.includes(value);
    if (kind === "genre") return f.genres.includes(value);
    return false;
  });
  if (kind === "genre") list = list.sort((a, b) => b.links - a.links).slice(0, GENRE_PORTFOLIO);
  return list.sort((a, b) => a.year - b.year || a.title.localeCompare(b.title));
}

export function kindOf(index, name) {
  if (index.actors.has(name)) return "actor";
  if (index.directors.has(name)) return "director";
  if (GENRES.includes(name)) return "genre";
  return null;
}

export const fold = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// What you typed exactly beats a longer name that merely contains it.
export function nameTier(name, words) {
  const n = fold(name), q = words.join(" ");
  return n === q ? 2 : n.startsWith(q) ? 1 : 0;
}

// Autocomplete over actors, directors and genres. Every typed word must start a word
// in the name ("miyaz", "hayao miy", "de niro"), accents ignored; best-known first.
export function searchNames(index, query, limit = 8) {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const matches = (name) => {
    const parts = fold(name).split(/[\s.\-']+/);
    return words.every((w) => parts.some((p) => p.startsWith(w)));
  };
  const out = [];
  for (const g of GENRES) if (matches(g)) out.push({ name: g, kind: "genre", rank: Infinity });
  for (const [kind, m] of [["actor", index.actors], ["director", index.directors]]) {
    for (const e of m.values()) {
      if (e.films >= 3 && matches(e.name)) out.push({ name: e.name, kind, films: e.films, rank: e.fame * e.reach });
    }
  }
  // Someone who acts and directs appears once, under whichever role has more films.
  const best = new Map();
  for (const o of out) {
    const prev = best.get(o.name);
    if (!prev || (o.films ?? 0) > (prev.films ?? 0)) best.set(o.name, o);
  }
  return [...best.values()].sort((a, b) => nameTier(b.name, words) - nameTier(a.name, words) || b.rank - a.rank).slice(0, limit);
}

export function randomCategory(index, { mode = "surprise", era = "1980", seed = newSeed() } = {}) {
  const rng = rngFrom(seed);
  for (let i = 0; i < 50; i++) {
    const kind = mode === "surprise" ? pick(rng, ["actor", "actor", "director", "genre"]) : mode;
    let value;
    if (kind === "actor") value = weightedPick(rng, index.marqueeActors, (e) => Math.sqrt(e.fame)).name;
    else if (kind === "director") value = weightedPick(rng, index.marqueeDirectors, (e) => Math.sqrt(e.fame)).name;
    else value = pick(rng, GENRES);
    if (portfolio(index, kind, value, era).length >= 8) return { kind, value };
  }
  return null;
}

// A target that is reachable but takes some thought: picks x a per-film average
// somewhere between "pretty rotten" and "pretty fresh", rounded to 5.
export function suggestTarget({ picks, seed = newSeed() }) {
  const rng = rngFrom(seed);
  const n = picks === "any" ? 2 + Math.floor(rng() * 4) : picks;
  const perFilm = 30 + rng() * 50;
  return Math.max(5, Math.round((n * perFilm) / 5) * 5);
}

export function validPickCount(picks) {
  return picks === "any" || (Number.isInteger(picks) && picks >= 1 && picks <= MAX_PICKS);
}

export function handReady(hand, picks) {
  return picks === "any" ? hand.length >= 1 : hand.length === picks;
}

export function scoreHand(index, hand, target, priceIsRight) {
  const sum = hand.reduce((s, id) => s + index.byId.get(id).score, 0);
  const diff = sum - target;
  return { sum, diff, off: Math.abs(diff), bust: priceIsRight && diff > 0 };
}

// players: [{ name, hand: [ids] }]. Returns rows best-first; `winners` share the top spot.
export function standings(index, round, players) {
  const rows = players.map((p) => ({ ...p, ...scoreHand(index, p.hand, round.target, round.priceIsRight) }));
  const allBust = rows.every((r) => r.bust);
  // Price Is Right: survivors beat busts. If everyone busted, the smallest overage wins.
  const key = (r) => (r.bust && !allBust ? 1e6 : 0) + r.off;
  rows.sort((a, b) => key(a) - key(b));
  const best = key(rows[0]);
  return { rows, winners: rows.filter((r) => key(r) === best).map((r) => r.name), allBust };
}

// ---------- matches: several rounds, running score ----------
// Round winner gets 1 point; landing dead on the target (no bust) earns a bonus point.
// `hands` keeps every film each player played so the champion picks from all of them.

export const MAX_ROUNDS = 10;

export function newMatch(rounds) {
  return { rounds, played: 0, scores: {}, hands: {} };
}

export function roundPoints(result) {
  const pts = {};
  for (const r of result.rows) {
    if (!result.winners.includes(r.name)) continue;
    pts[r.name] = 1 + (r.off === 0 && !r.bust ? 1 : 0);
  }
  return pts;
}

export function recordRound(match, result) {
  const scores = { ...match.scores };
  const hands = { ...match.hands };
  for (const r of result.rows) {
    scores[r.name] = scores[r.name] ?? 0;
    hands[r.name] = [...new Set([...(hands[r.name] || []), ...r.hand])];
  }
  const pts = roundPoints(result);
  for (const [name, p] of Object.entries(pts)) scores[name] += p;
  return { ...match, played: match.played + 1, scores, hands, last: pts };
}

export const matchOver = (match) => match.played >= match.rounds;

// Best-first [{ name, points }], and the names sharing the top score.
export function matchTable(match) {
  const table = Object.entries(match.scores).map(([name, points]) => ({ name, points }))
    .sort((a, b) => b.points - a.points || a.name.localeCompare(b.name));
  const top = table.length ? table[0].points : 0;
  return { table, leaders: table.filter((r) => r.points === top).map((r) => r.name) };
}

export function validMatch(m) {
  return !!m && Number.isInteger(m.rounds) && m.rounds >= 2 && m.rounds <= MAX_ROUNDS
    && Number.isInteger(m.played) && m.played >= 0 && m.played < m.rounds
    && m.scores && typeof m.scores === "object" && m.hands && typeof m.hands === "object";
}

export function ruleText(round) {
  const count = round.picks === "any" ? "as many films as you want" : `exactly ${round.picks} film${round.picks === 1 ? "" : "s"}`;
  const how = round.priceIsRight ? "without going over" : "closest wins, over or under";
  return `Pick ${count}. Their scores add up to ${round.target}, ${how}.`;
}

export function headline(round) {
  const era = round.era && round.era !== "any" ? ` (${round.era}+)` : "";
  if (round.kind === "actor") return { label: "Starring", value: round.value };
  if (round.kind === "director") return { label: "Directed by", value: round.value };
  return { label: "Genre", value: `${round.value}${era}` };
}

// Share links carry the round setup; each player picks on their own phone.
export function encodeRound(r) {
  return new URLSearchParams({
    k: r.kind, v: r.value, e: r.era, t: String(r.target), n: String(r.picks), p: r.priceIsRight ? "1" : "0",
  }).toString();
}

export function decodeRound(query, index) {
  const p = new URLSearchParams(query);
  const kind = p.get("k");
  const value = p.get("v") || "";
  const era = p.get("e") || "any";
  const target = Number(p.get("t"));
  const n = p.get("n");
  const picks = n === "any" ? "any" : Number(n);
  if (!["actor", "director", "genre"].includes(kind) || !(era in ERAS)) return null;
  if (!Number.isInteger(target) || target < 1 || target > MAX_PICKS * 100) return null;
  if (!validPickCount(picks)) return null;
  if (portfolio(index, kind, value, era).length === 0) return null;
  return { kind, value, era, target, picks, priceIsRight: p.get("p") !== "0" };
}
