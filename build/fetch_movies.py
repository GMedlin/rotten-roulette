"""Build site/movies.json from Wikidata's Rotten Tomatoes Tomatometer scores.

Run: uv run python build/fetch_movies.py
Stdlib only. Raw query results are cached in build/cache/ so a re-run is offline.
"""

import csv
import hashlib
from collections import Counter
import io
import json
import pathlib
import re
import sys
import time
import urllib.parse
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
CACHE = ROOT / "build" / "cache"
OUT = ROOT / "site" / "movies.json"
ENDPOINT = "https://query.wikidata.org/sparql"
USER_AGENT = "rotten-roulette/0.1 (personal movie-night project)"
MIN_SITELINKS = 15
MIN_ROLES = 5  # an actor needs this many films in the set to be kept (and be a challenge)
BATCH = 300

# Split by popularity band: one big query gets cut off by the endpoint's timeout
# without an error, so the CSV just ends early.
SCORE_QUERY = """
SELECT DISTINCT ?film ?score ?rank ?when ?links WHERE {
  # film, animated film, anime film, animated feature film: animation is not tagged plain "film"
  VALUES ?type { wd:Q11424 wd:Q202866 wd:Q20650540 wd:Q29168811 }
  ?film wdt:P31 ?type; wikibase:sitelinks ?links .
  FILTER(?links >= %d && ?links < %d)
  ?film p:P444 ?st . ?st ps:P444 ?score ; pq:P447 wd:Q105584 ; pq:P459 wd:Q108403393 ; wikibase:rank ?rank .
  OPTIONAL { ?st pq:P585 ?when }
}
"""
BANDS = [(MIN_SITELINKS, 17), (17, 19), (19, 22), (22, 25), (25, 30), (30, 36), (36, 45), (45, 60), (60, 85), (85, 10000)]

INFO_QUERY = """
SELECT ?film (SAMPLE(?en) AS ?enl) (SAMPLE(?mul) AS ?mull) (MIN(YEAR(?date)) AS ?year) WHERE {
  VALUES ?film { %s }
  OPTIONAL { ?film rdfs:label ?en . FILTER(LANG(?en) = "en") }
  OPTIONAL { ?film rdfs:label ?mul . FILTER(LANG(?mul) = "mul") }
  OPTIONAL { ?film wdt:P577 ?date }
} GROUP BY ?film
"""

# One query per relation keeps each under the public endpoint's timeout.
RELATION_QUERY = """
SELECT ?film ?name ?fame WHERE {
  VALUES ?film { %s }
  ?film wdt:%s ?x . ?x wikibase:sitelinks ?fame .
  ?x rdfs:label ?name . FILTER(LANG(?name) = "en" || LANG(?name) = "mul")
}
"""
RELATIONS = {"directors": "P57", "cast": "P161", "genres": "P136"}

# Wikidata genre label -> display name. Only these become genre challenges.
GENRES = {
    "action film": "Action",
    "war film": "War",
    "crime film": "Crime",
    "Western film": "Western",
    "thriller film": "Thriller",
    "science fiction film": "Sci-Fi",
    "comedy film": "Comedy",
    "sports film": "Sports",
    "heist film": "Heist",
    "martial arts film": "Martial Arts",
    "buddy film": "Buddy Movie",
    "horror film": "Horror",
    "adventure film": "Adventure",
    "gangster film": "Gangster",
    "disaster film": "Disaster",
    "spy film": "Spy",
    "superhero film": "Superhero",
    "action thriller": "Action Thriller",
    "crime thriller film": "Crime Thriller",
    "post-apocalyptic film": "Post-Apocalyptic",
    "monster film": "Monster",
    "zombie film": "Zombie",
    "boxing film": "Boxing",
    "submarine film": "Submarine",
    "documentary film": "Documentary",  # dropped below; archive footage made presidents "actors"
    "concert film": "Documentary",
}


def sparql(query, cache_name):
    digest = hashlib.sha1(query.encode()).hexdigest()[:10]
    path = CACHE / f"{cache_name}-{digest}.csv"
    if path.exists():
        return list(csv.DictReader(io.StringIO(path.read_text())))
    data = urllib.parse.urlencode({"query": query}).encode()
    req = urllib.request.Request(
        ENDPOINT, data=data, headers={"Accept": "text/csv", "User-Agent": USER_AGENT}
    )
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=90) as resp:
                text = resp.read().decode()
            break
        except Exception as exc:  # network or 429: back off and retry
            if attempt == 3:
                raise
            print(f"  retry {cache_name}: {exc}", file=sys.stderr)
            time.sleep(5 * (attempt + 1))
    CACHE.mkdir(parents=True, exist_ok=True)
    path.write_text(text)
    return list(csv.DictReader(io.StringIO(text)))


def qid(uri):
    return uri.rsplit("/", 1)[-1]


def parse_percent(value):
    m = re.fullmatch(r"\s*(\d{1,3})\s*%\s*", value or "")
    if not m:
        return None
    n = int(m.group(1))
    return n if 0 <= n <= 100 else None


RANK_ORDER = {"PreferredRank": 2, "NormalRank": 1, "DeprecatedRank": 0}


def pick_scores(rows):
    """One Tomatometer score per film: preferred rank first, then the latest date."""
    best = {}
    for row in rows:
        score = parse_percent(row["score"])
        if score is None:
            continue
        film = qid(row["film"])
        rank = RANK_ORDER.get(row["rank"].rsplit("#", 1)[-1], 1)
        if rank == 0:
            continue
        key = (rank, row.get("when") or "")
        current = best.get(film)
        if current is None or key > current["_key"]:
            best[film] = {"_key": key, "id": film, "score": score, "links": int(row["links"])}
    for film in best.values():
        del film["_key"]
    return best


def main():
    print("films...", file=sys.stderr)
    rows = []
    for lo, hi in BANDS:
        rows += sparql(SCORE_QUERY % (lo, hi), f"scores-{lo:05d}")
    films = pick_scores(rows)
    ids = sorted(films)
    print(f"  {len(ids)} films with a Tomatometer score", file=sys.stderr)
    for i in range(0, len(ids), BATCH):
        values = " ".join(f"wd:{x}" for x in ids[i : i + BATCH])
        for row in sparql(INFO_QUERY % values, f"info-{i:05d}"):
            film = films[qid(row["film"])]
            film["title"] = row["enl"] or row["mull"]
            film["year"] = int(row["year"]) if row.get("year") else None
    for field in RELATIONS:
        for film in films.values():
            film[field] = []
    fame = {}  # person -> Wikidata sitelinks, a proxy for how recognizable they are
    for field, prop in RELATIONS.items():
        for i in range(0, len(ids), BATCH):
            chunk = ids[i : i + BATCH]
            values = " ".join(f"wd:{x}" for x in chunk)
            rows = sparql(RELATION_QUERY % (values, prop), f"{field}-{i:05d}")
            for row in rows:
                name = row["name"]
                if field == "genres":
                    name = GENRES.get(name)
                    if not name:
                        continue
                if field != "genres":
                    fame[name] = max(fame.get(name, 0), int(row["fame"]))
                lst = films[qid(row["film"])][field]
                if name not in lst:
                    lst.append(name)
            print(f"  {field} {i + len(chunk)}/{len(ids)}", file=sys.stderr)
    films = {k: f for k, f in films.items() if "Documentary" not in f["genres"]}
    roles = Counter(name for f in films.values() for name in f["cast"])
    for film in films.values():
        film["cast"] = [name for name in film["cast"] if roles[name] >= MIN_ROLES]
    kept = {n for f in films.values() for n in f["cast"] + f["directors"]}
    out = sorted(
        (f for f in films.values() if f.get("title") and f.get("year")), key=lambda f: (-f["links"], f["title"])
    )
    OUT.write_text(json.dumps({"source": "Wikidata (Rotten Tomatoes Tomatometer)",
                               "built": time.strftime("%Y-%m-%d"),
                               "fame": {n: fame[n] for n in sorted(kept)},
                               "films": out}, separators=(",", ":")))
    print(f"wrote {len(out)} films to {OUT} ({OUT.stat().st_size // 1024} KB)", file=sys.stderr)


if __name__ == "__main__":
    main()
