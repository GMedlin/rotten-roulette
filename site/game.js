// Pure game logic: no DOM. Imported by app.js and by tests/game.test.mjs.

export const GUY_GENRES = [
  "Action", "War", "Western", "Heist", "Crime", "Martial Arts", "Buddy Movie", "Spy",
  "Sports", "Boxing", "Gangster", "Disaster", "Sci-Fi", "Comedy", "Superhero",
  "Post-Apocalyptic", "Zombie", "Monster", "Horror", "Action Thriller", "Crime Thriller",
];

export const ERAS = { any: 0, "1980": 1980, "1990": 1990, "2000": 2000 };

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
  // Marquee pools: the names a group of guys will actually recognize. Blend the
  // person's own fame with how well-known their films are, so neither a cameo-heavy
  // celebrity nor a prolific character actor tops the list.
  const top = (m, minFilms, n) => [...m.values()].filter((e) => e.films >= minFilms)
    .sort((a, b) => b.fame * b.reach - a.fame * a.reach).slice(0, n);
  return {
    films,
    byId,
    actors,
    directors,
    marqueeActors: top(actors, 8, 250),
    marqueeDirectors: top(directors, 5, 120),
    names: [...top(actors, 6, 3000), ...top(directors, 4, 800)].map((e) => e.name),
  };
}

export function poolFor(index, kind, value, era = 0) {
  const minYear = ERAS[era] ?? era;
  return index.films.filter((f) => {
    if (f.year < minYear) return false;
    if (kind === "actor") return f.cast.includes(value);
    if (kind === "director") return f.directors.includes(value);
    if (kind === "genre") return f.genres.includes(value) && f.links >= 30;
    return false;
  });
}

function chooseFilms(rng, pool, count) {
  // Lean toward the well-known films, but leave room for a deep cut.
  const ranked = [...pool].sort((a, b) => b.links - a.links).slice(0, Math.max(count * 4, 12));
  const chosen = [];
  const scores = new Set();
  let guard = 0;
  while (chosen.length < count && guard++ < 500) {
    const f = weightedPick(rng, ranked.filter((x) => !chosen.includes(x)), (x) => Math.sqrt(x.links));
    if (!f) break;
    // Distinct scores so there is always one clear winner.
    if (scores.has(f.score) && guard < 400) continue;
    chosen.push(f);
    scores.add(f.score);
  }
  return chosen;
}

function chooseRule(rng) {
  const r = rng();
  if (r < 0.6) return { rule: "closest", target: 40 + 5 * Math.floor(rng() * 12) }; // 40..95
  if (r < 0.85) return { rule: "highest" };
  return { rule: "lowest" };
}

export function makeChallenge(index, { seed, mode = "surprise", era = "1980", name = "" } = {}) {
  const rng = rngFrom(seed ?? Math.floor(Math.random() * 2 ** 32));
  for (let attempt = 0; attempt < 40; attempt++) {
    let kind;
    let value;
    if (name) {
      kind = index.actors.has(name) ? "actor" : index.directors.has(name) ? "director" : null;
      if (!kind) return { error: `No films found for "${name}".` };
      value = name;
    } else {
      kind = mode === "surprise" ? pick(rng, ["actor", "actor", "director", "genre"]) : mode;
      if (kind === "actor") value = weightedPick(rng, index.marqueeActors, (e) => Math.sqrt(e.fame)).name;
      else if (kind === "director") value = weightedPick(rng, index.marqueeDirectors, (e) => Math.sqrt(e.fame)).name;
      else value = pick(rng, GUY_GENRES);
    }
    const pool = poolFor(index, kind, value, era);
    const rule = chooseRule(rng);
    const count = kind === "genre" ? 4 : 3;
    if (pool.length < count) {
      if (name && era !== "any") return makeChallenge(index, { seed, era: "any", name });
      if (name) return { error: `${name} needs at least ${count} films with a Tomatometer score.` };
      continue;
    }
    const films = chooseFilms(rng, pool, count);
    if (films.length < count) continue;
    return { kind, value, era, ...rule, films: films.map((f) => f.id) };
  }
  return { error: "Couldn't build a challenge. Spin again." };
}

export function winnerOf(challenge, index) {
  const films = challenge.films.map((id) => index.byId.get(id));
  const key = (f) => {
    if (challenge.rule === "highest") return -f.score;
    if (challenge.rule === "lowest") return f.score;
    // closest: distance first, the fresher film breaks a tie
    return Math.abs(f.score - challenge.target) * 1000 - f.score;
  };
  return films.reduce((best, f) => (key(f) < key(best) ? f : best));
}

export function vetoFilm(challenge, index, filmId, seed) {
  const rng = rngFrom(seed ?? Math.floor(Math.random() * 2 ** 32));
  const inUse = new Set(challenge.films);
  const scores = new Set(challenge.films.filter((id) => id !== filmId).map((id) => index.byId.get(id).score));
  const pool = poolFor(index, challenge.kind, challenge.value, challenge.era)
    .filter((f) => !inUse.has(f.id) && !scores.has(f.score));
  if (!pool.length) return null;
  const [replacement] = chooseFilms(rng, pool, 1);
  return { ...challenge, films: challenge.films.map((id) => (id === filmId ? replacement.id : id)) };
}

export function ruleText(c) {
  if (c.rule === "closest") return `Closest to ${c.target}% gets the remote.`;
  if (c.rule === "highest") return "Freshest tomato wins.";
  return "Most rotten wins. It's bad movie night, boys.";
}

export function headline(c) {
  const era = c.era && c.era !== "any" ? ` (${c.era}+)` : "";
  if (c.kind === "actor") return { label: "Starring", value: c.value };
  if (c.kind === "director") return { label: "Directed by", value: c.value };
  return { label: "Genre", value: `${c.value}${era}` };
}

// Share links carry the exact films, so a veto before sharing sticks.
export function encodeChallenge(c) {
  const p = new URLSearchParams({ k: c.kind, v: c.value, r: c.rule, e: c.era, f: c.films.join(",") });
  if (c.rule === "closest") p.set("t", String(c.target));
  return p.toString();
}

export function decodeChallenge(query, index) {
  const p = new URLSearchParams(query);
  const films = (p.get("f") || "").split(",").filter((id) => index.byId.has(id));
  const rule = p.get("r");
  const kind = p.get("k");
  if (films.length < 2 || !["closest", "highest", "lowest"].includes(rule)) return null;
  if (!["actor", "director", "genre"].includes(kind)) return null;
  const c = { kind, value: p.get("v") || "", rule, era: p.get("e") || "any", films };
  if (rule === "closest") {
    const t = Number(p.get("t"));
    if (!Number.isInteger(t) || t < 0 || t > 100) return null;
    c.target = t;
  }
  return c;
}
