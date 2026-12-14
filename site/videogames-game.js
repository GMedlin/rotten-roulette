// Pure game logic for the video game variant: no DOM. Imported by videogames.js and
// tests/videogames.test.mjs. Scoring, matches and the dice RNG come from the movie game.

import { rngFrom, fold, nameTier, validPickCount, MAX_PICKS } from "./game.js";

export {
  standings, handReady, MAX_PICKS, MAX_ROUNDS, newMatch, recordRound, matchOver, matchTable, validMatch, fold,
} from "./game.js";

export const KINDS = ["developer", "publisher", "franchise", "platform", "genre"];
const FIELD = { developer: "devs", publisher: "pubs", franchise: "series", platform: "platforms", genre: "genres" };
const LABEL = {
  developer: "Developed by", publisher: "Published by", franchise: "Franchise", platform: "Platform", genre: "Genre",
};
export const KIND_NAME = {
  developer: "Developer", publisher: "Publisher", franchise: "Franchise", platform: "Platform", genre: "Genre",
};
// Studios and franchises show their best-known games; platforms and genres run to thousands.
const CAP = { developer: 60, publisher: 60, franchise: 60, platform: 150, genre: 150 };
// A spin only lands on names the crew has heard of: count games with 5+ Wikipedia sitelinks.
const KNOWN_LINKS = 5;
const MARQUEE_MIN = { developer: 8, publisher: 10, franchise: 8, platform: 0, genre: 0 };
const SURPRISE = ["developer", "developer", "publisher", "franchise", "franchise", "platform", "genre"];
// 2015 has no chip since version 2 but stays valid so version 1 share links still open.
export const ERAS = { any: 0, "1990": 1990, "2000": 2000, "2010": 2010, "2015": 2015, "2020": 2020 };
export const MIN_CATALOG = 8;
const TARGET_POOL = 40;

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

// Compact JSON row -> game object. standings() in game.js reads `.score` off byId.
export function loadGames(data) {
  const n = data.names;
  return data.games.map(([id, title, year, score, links, d, p, s, pl, g]) => ({
    id, title, year, score, links,
    devs: d.map((i) => n[i]), pubs: p.map((i) => n[i]), series: s.map((i) => n[i]),
    platforms: pl.map((i) => n[i]), genres: g.map((i) => n[i]),
  }));
}

export function buildIndex(games) {
  const byId = new Map(games.map((g) => [g.id, g]));
  const tallies = {};
  for (const kind of KINDS) {
    const m = new Map();
    for (const g of games) for (const name of g[FIELD[kind]]) {
      const e = m.get(name) || { name, kind, games: 0, known: 0, reach: 0, years: [] };
      e.games += 1;
      e.years.push(g.year);
      if (g.links >= KNOWN_LINKS) e.known += 1;
      e.reach += g.links;
      m.set(name, e);
    }
    tallies[kind] = m;
  }
  const marquee = {};
  for (const kind of KINDS) {
    marquee[kind] = [...tallies[kind].values()].filter((e) => e.known >= MARQUEE_MIN[kind] && e.games >= MIN_CATALOG)
      .sort((a, b) => b.reach - a.reach);
  }
  return { games, byId, tallies, marquee };
}

export function catalog(index, kind, value, era = "any") {
  const field = FIELD[kind];
  if (!field) return [];
  const minYear = ERAS[era] ?? 0;
  return index.games.filter((g) => g.year >= minYear && g[field].includes(value))
    .sort((a, b) => b.links - a.links).slice(0, CAP[kind])
    .sort((a, b) => a.year - b.year || a.title.localeCompare(b.title));
}

export function randomCategory(index, { mode = "surprise", era = "any", seed = newSeed() } = {}) {
  const rng = rngFrom(seed);
  const minYear = ERAS[era] ?? 0;
  // Only names that still have a full catalog in this era: most older franchises have few 2020+ games.
  const eligible = (kind) => (index.marquee[kind] || [])
    .filter((e) => e.years.reduce((n, y) => n + (y >= minYear), 0) >= MIN_CATALOG);
  const kinds = mode === "surprise" ? SURPRISE.filter((k) => eligible(k).length) : [mode];
  if (!kinds.length) return null;
  const kind = pick(rng, kinds);
  const pool = eligible(kind);
  if (!pool.length) return null;
  return { kind, value: weightedPick(rng, pool, (e) => Math.sqrt(e.reach)).name };
}

// Autocomplete over every kind. Nintendo the developer and Nintendo the publisher have
// different catalogs, so a hit is kind plus name and both rows show.
export function searchNames(index, query, limit = 8) {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const matches = (name) => {
    const parts = fold(name).split(/[\s.\-':&|]+/);
    return words.every((w) => parts.some((p) => p.startsWith(w)));
  };
  const out = [];
  for (const kind of KINDS) {
    const broad = kind === "platform" || kind === "genre";
    for (const e of index.tallies[kind].values()) {
      if ((broad || e.games >= 3) && matches(e.name)) {
        out.push({ name: e.name, kind, games: e.games, rank: broad ? Infinity : e.reach });
      }
    }
  }
  return out.sort((a, b) => nameTier(b.name, words) - nameTier(a.name, words) || b.rank - a.rank || a.name.localeCompare(b.name)).slice(0, limit);
}

// The sum of a random hand of best-known games, rounded up to 5: some hand is always at or
// under it, so Price Is Right never forces everyone to bust.
export function suggestTarget({ games, picks, seed = newSeed() }) {
  const rng = rngFrom(seed);
  let n = picks === "any" ? 2 + Math.floor(rng() * 4) : picks;
  n = Math.max(1, Math.min(n, games.length));
  const pool = [...games].sort((a, b) => b.links - a.links).slice(0, Math.max(TARGET_POOL, n));
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const j = i + Math.floor(rng() * (pool.length - i));
    [pool[i], pool[j]] = [pool[j], pool[i]];
    sum += pool[i].score;
  }
  return Math.max(5, Math.ceil(sum / 5) * 5);
}

export function ruleText(round) {
  const count = round.picks === "any" ? "as many games as you want" : `exactly ${round.picks} game${round.picks === 1 ? "" : "s"}`;
  const how = round.priceIsRight ? "without going over" : "closest wins, over or under";
  return `Pick ${count}. Their critic scores add up to ${round.target}, ${how}.`;
}

export function headline(round) {
  const era = round.era && round.era !== "any" ? ` (${round.era}+)` : "";
  return { label: LABEL[round.kind], value: `${round.value}${era}` };
}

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
  if (!KINDS.includes(kind) || !Object.hasOwn(ERAS, era)) return null;
  if (!Number.isInteger(target) || target < 1 || target > MAX_PICKS * 100) return null;
  if (!validPickCount(picks)) return null;
  if (catalog(index, kind, value, era).length === 0) return null;
  return { kind, value, era, target, picks, priceIsRight: p.get("p") !== "0" };
}
