"""Build site/videogames.json from Wikidata critic scores for video games.

Run: python3 build/fetch_video_games.py
Stdlib only. Raw query results are cached in build/cache/ so a re-run is offline.

Score per game: the OpenCritic Top Critic Average statement on P444, else the median of
its Metacritic /100 statements. The page never names either site.
"""

import csv
import hashlib
import io
import json
import pathlib
import re
import statistics
import sys
import time
import urllib.parse
import urllib.request
from collections import Counter, defaultdict

ROOT = pathlib.Path(__file__).resolve().parent.parent
CACHE = ROOT / "build" / "cache"
OUT = ROOT / "site" / "videogames.json"
ENDPOINT = "https://query.wikidata.org/sparql"
USER_AGENT = "rotten-roulette/0.1 (personal movie-night project)"
BATCH = 300

OPENCRITIC = "Q21039459"
OPENCRITIC_TCA = "Q114712322"  # "OpenCritic Top Critic Average"; the same items also carry a % "Critics Recommend"
METACRITIC = "Q150248"

# Sitelink bands. The public endpoint cuts long results off without an error, so each
# band is small and its row count is checked against a COUNT query.
BANDS = [(0, 1), (1, 2), (2, 3), (3, 4), (4, 5), (5, 7), (7, 10), (10, 15), (15, 25), (25, 100000)]

SCORE_FILTER = {
    "oc": f"?st pq:P447 wd:{OPENCRITIC} ; pq:P459 wd:{OPENCRITIC_TCA} .",
    "mc": f"?st pq:P447 wd:{METACRITIC} . FILTER(CONTAINS(STR(?score), \"/100\"))",
}

SCORE_QUERY = """
SELECT ?game ?score ?rank ?when ?links WHERE {
  ?game wdt:P31 wd:Q7889; wikibase:sitelinks ?links .
  FILTER(?links >= %d && ?links < %d)
  ?game p:P444 ?st . ?st ps:P444 ?score ; wikibase:rank ?rank .
  %s
  OPTIONAL { ?st pq:P585 ?when }
}
"""

COUNT_QUERY = """
SELECT (COUNT(*) AS ?n) WHERE {
  ?game wdt:P31 wd:Q7889; wikibase:sitelinks ?links .
  FILTER(?links >= %d && ?links < %d)
  ?game p:P444 ?st . ?st ps:P444 ?score ; wikibase:rank ?rank .
  %s
  OPTIONAL { ?st pq:P585 ?when }
}
"""

INFO_QUERY = """
SELECT ?game (SAMPLE(?en) AS ?enl) (SAMPLE(?mul) AS ?mull) (MIN(YEAR(?date)) AS ?year) WHERE {
  VALUES ?game { %s }
  OPTIONAL { ?game rdfs:label ?en . FILTER(LANG(?en) = "en") }
  OPTIONAL { ?game rdfs:label ?mul . FILTER(LANG(?mul) = "mul") }
  OPTIONAL { ?game wdt:P577 ?date }
} GROUP BY ?game
"""

RELATION_QUERY = """
SELECT ?game ?x (SAMPLE(?en) AS ?enl) (SAMPLE(?mul) AS ?mull) WHERE {
  VALUES ?game { %s }
  ?game wdt:%s ?x .
  OPTIONAL { ?x rdfs:label ?en . FILTER(LANG(?en) = "en") }
  OPTIONAL { ?x rdfs:label ?mul . FILTER(LANG(?mul) = "mul") }
} GROUP BY ?game ?x
"""
RELATIONS = {"devs": "P178", "pubs": "P123", "series": "P179", "platforms": "P400", "genres": "P136"}

# Wikidata platform label -> display name. Mac and Linux ports fold into nothing: PC is Windows.
PLATFORMS = {
    "Microsoft Windows": "PC",
    "PlayStation 2": "PS2", "PlayStation 3": "PS3", "PlayStation 4": "PS4", "PlayStation 5": "PS5",
    "PlayStation Vita": "PS Vita", "PlayStation Portable": "PSP",
    "Xbox": "Xbox", "Xbox 360": "Xbox 360", "Xbox One": "Xbox One", "Xbox Series X and Series S": "Xbox Series X|S",
    "Nintendo Switch": "Switch", "Nintendo Switch 2": "Switch 2", "Wii": "Wii", "Wii U": "Wii U",
    "Nintendo 3DS": "3DS", "Nintendo DS": "DS", "Nintendo GameCube": "GameCube",
    "iOS": "Mobile", "Android": "Mobile", "iPadOS": "Mobile",
}
MIN_PLATFORM = 100

# Wikidata genre label -> display genre. Sub-genres fold into one display genre.
# The broad labels (adventure, action, action-adventure, casual) say nothing and are left out.
GENRE_GROUPS = {
    "RPG": ["role-playing video game", "action role-playing game", "Japanese role-playing video game",
            "turn-based role-playing game", "turn-based Japanese role-playing game",
            "massively multiplayer online role-playing game", "dungeon crawl"],
    "Shooter": ["first-person shooter", "third-person shooter", "shooter game", "tactical shooter", "hero shooter",
                "battle royale game", "run and gun", "horde shooter", "rail shooter"],
    "Shoot 'em Up": ["shoot 'em up", "bullet hell"],
    "Platformer": ["platform game", "3D platform game", "2D platform game", "puzzle-platformer",
                   "collect-a-thon platformer"],
    "Metroidvania": ["Metroidvania", "soulsvania"],
    "Strategy": ["strategy video game", "real-time strategy", "turn-based strategy video game", "4X",
                 "grand strategy wargame", "tower defense"],
    "Tactics": ["tactical role-playing game", "turn-based tactics", "real-time tactics"],
    "Puzzle": ["puzzle video game", "nonogram video game"],
    "Racing": ["racing video game", "kart racing game", "sim racing", "vehicular combat game"],
    "Sports": ["sports video game", "association football video game", "baseball video game",
               "basketball video game", "American football video game", "golf video game", "ice hockey video game",
               "tennis video game", "association football management game", "professional wrestling video game"],
    "Fighting": ["fighting game", "2D fighting game", "3D fighting game", "airdasher"],
    "Brawler": ["beat 'em up", "hack and slash", "character-action video game", "crowd-combat video game"],
    "Horror": ["survival horror", "horror video game", "psychological horror video game",
               "psychological horror fiction"],
    "Survival": ["survival game"],
    "Roguelike": ["roguelike", "roguelite", "action roguelike", "roguelike deck-building game"],
    "Stealth": ["stealth game", "immersive sim"],
    "Simulation": ["simulation video game", "life simulation game", "business simulation game", "city-building game",
                   "construction and management simulation", "farming simulation game", "space flight simulation game"],
    "Visual Novel": ["visual novel", "otome game", "dating sim", "interactive fiction", "interactive film"],
    "Rhythm": ["rhythm game", "music video game", "dance video game"],
    "Point-and-Click": ["point-and-click adventure", "graphic adventure game"],
    "Party": ["party video game", "board video game"],
    "Sci-Fi": ["science fiction video game", "cyberpunk video game", "space opera video game"],
    "Post-Apocalyptic": ["post-apocalyptic video game"],
    "Sandbox": ["sandbox game"],
    "Card Game": ["collectible card video game", "card video game", "deck-building video game"],
    "Soulslike": ["soulslike"],
}
GENRES = {name: display for display, names in GENRE_GROUPS.items() for name in names}
MIN_GENRE = 30


def sparql(query, cache_name):
    digest = hashlib.sha1(query.encode()).hexdigest()[:10]
    path = CACHE / f"vg-{cache_name}-{digest}.csv"
    if path.exists():
        return list(csv.DictReader(io.StringIO(path.read_text())))
    data = urllib.parse.urlencode({"query": query}).encode()
    req = urllib.request.Request(ENDPOINT, data=data, headers={"Accept": "text/csv", "User-Agent": USER_AGENT})
    for attempt in range(5):
        try:
            with urllib.request.urlopen(req, timeout=120) as resp:
                text = resp.read().decode()
            break
        except Exception as exc:  # network, 429 or a 500 timeout: back off and retry
            if attempt == 4:
                raise
            print(f"  retry {cache_name}: {exc}", file=sys.stderr)
            time.sleep(10 * (attempt + 1))
    CACHE.mkdir(parents=True, exist_ok=True)
    path.write_text(text)
    return list(csv.DictReader(io.StringIO(text)))


def qid(uri):
    return uri.rsplit("/", 1)[-1]


def parse_score(value):
    m = re.fullmatch(r"\s*(\d{1,3}(?:\.\d+)?)\s*/\s*100\s*", value or "")
    if not m:
        return None
    n = float(m.group(1))
    return n if 0 <= n <= 100 else None


RANK_ORDER = {"PreferredRank": 2, "NormalRank": 1, "DeprecatedRank": 0}


def pick_scores(rows, mean_ties):
    """One score per game: best rank, then latest date. Ties (Metacritic, one per platform) take the
    median: a weak handheld or Wii port (Call of Duty 4 DS 75, Wii 76) must not drag down 92-94."""
    best = {}
    for row in rows:
        score = parse_score(row["score"])
        rank = RANK_ORDER.get(row["rank"].rsplit("#", 1)[-1], 1)
        if score is None or rank == 0:
            continue
        game = qid(row["game"])
        key = (rank, (row.get("when") or "")[:10])
        cur = best.get(game)
        if cur is None or key > cur["key"]:
            best[game] = {"key": key, "scores": [score], "links": int(row["links"])}
        elif key == cur["key"] and mean_ties:
            cur["scores"].append(score)
    return {g: {"score": round(statistics.median(v["scores"])), "links": v["links"], "n": len(v["scores"])}
            for g, v in best.items()}


def fetch_scores(source):
    rows = []
    for lo, hi in BANDS:
        got = sparql(SCORE_QUERY % (lo, hi, SCORE_FILTER[source]), f"{source}-{lo}")
        want = int(sparql(COUNT_QUERY % (lo, hi, SCORE_FILTER[source]), f"{source}-count-{lo}")[0]["n"])
        if len(got) < want:
            sys.exit(f"{source} band {lo}-{hi}: {len(got)} rows but COUNT says {want}; split the band")
        rows += got
    return rows


def label(row):
    return (row.get("enl") or row.get("mull") or "").strip()


def main():
    oc = pick_scores(fetch_scores("oc"), mean_ties=False)
    mc = pick_scores(fetch_scores("mc"), mean_ties=True)
    scored = {g: {**v, "src": "mc"} for g, v in mc.items()}
    scored.update({g: {**v, "src": "oc"} for g, v in oc.items()})
    print(f"scores: OpenCritic {len(oc)}, Metacritic {len(mc)}, union {len(scored)}")

    ids = sorted(scored)
    batches = [ids[i:i + BATCH] for i in range(0, len(ids), BATCH)]
    info = {}
    for n, batch in enumerate(batches):
        for row in sparql(INFO_QUERY % " ".join(f"wd:{g}" for g in batch), f"info-{n}"):
            info[qid(row["game"])] = row
    rel = {field: defaultdict(list) for field in RELATIONS}
    for field, prop in RELATIONS.items():
        for n, batch in enumerate(batches):
            for row in sparql(RELATION_QUERY % (" ".join(f"wd:{g}" for g in batch), prop), f"{field}-{n}"):
                name = label(row)
                if name and not re.fullmatch(r"Q\d+", name):
                    rel[field][qid(row["game"])].append(name)

    raw_genres = Counter(name for names in rel["genres"].values() for name in set(names))
    if "--genres" in sys.argv:
        for name, n in raw_genres.most_common(120):
            print(f"  {n:5d} {name}")
        return

    games = []
    for g in ids:
        row = info.get(g, {})
        title = label(row)
        year = row.get("year")
        if not title or not year or re.fullmatch(r"Q\d+", title):
            continue
        plats = sorted({PLATFORMS[p] for p in rel["platforms"][g] if p in PLATFORMS})
        genres = sorted({GENRES[x] for x in rel["genres"][g] if x in GENRES})
        games.append({
            "id": g, "title": title, "year": int(float(year)), "score": scored[g]["score"],
            "links": scored[g]["links"], "devs": sorted(set(rel["devs"][g])), "pubs": sorted(set(rel["pubs"][g])),
            "series": sorted(set(rel["series"][g])), "platforms": plats, "genres": genres,
        })

    plat_count = Counter(p for x in games for p in x["platforms"])
    genre_count = Counter(p for x in games for p in x["genres"])
    keep_plat = {p for p, n in plat_count.items() if n >= MIN_PLATFORM}
    keep_genre = {p for p, n in genre_count.items() if n >= MIN_GENRE}
    for x in games:
        x["platforms"] = [p for p in x["platforms"] if p in keep_plat]
        x["genres"] = [p for p in x["genres"] if p in keep_genre]

    # Compact: every name goes in one string table; a game is a flat array.
    table, where = [], {}

    def ix(name):
        if name not in where:
            where[name] = len(table)
            table.append(name)
        return where[name]

    out_games = [[int(x["id"][1:]), x["title"], x["year"], x["score"], x["links"],
                  [ix(n) for n in x["devs"]], [ix(n) for n in x["pubs"]], [ix(n) for n in x["series"]],
                  [ix(n) for n in x["platforms"]], [ix(n) for n in x["genres"]]] for x in games]
    payload = {"built": time.strftime("%Y-%m-%d"), "names": table, "games": out_games}
    OUT.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")))

    known = [x for x in games if x["links"] >= 5]
    print(f"games: {len(games)} ({len(known)} with 5+ sitelinks), {OUT.stat().st_size / 1e6:.2f} MB")
    print("decades: " + ", ".join(f"{d}s {n}" for d, n in sorted(Counter(x['year'] // 10 * 10 for x in games).items())))
    print("platforms: " + ", ".join(f"{p} {n}" for p, n in plat_count.most_common() if p in keep_plat))
    print("dropped platforms: " + ", ".join(f"{p} {n}" for p, n in plat_count.most_common() if p not in keep_plat))
    print("genres: " + ", ".join(f"{p} {n}" for p, n in genre_count.most_common() if p in keep_genre))
    for field, minimum in (("devs", 8), ("pubs", 10), ("series", 8)):
        c = Counter(n for x in known for n in x[field])
        print(f"spinnable {field}: {sum(1 for v in c.values() if v >= minimum)} (5+ sitelink games >= {minimum})")
    multi = sum(1 for g in mc.values() if g["n"] > 1)
    print(f"Metacritic games averaged over several statements: {multi}")


if __name__ == "__main__":
    main()
