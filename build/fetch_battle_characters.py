"""Battle Sim candidate list: every video game character with an English Wikipedia article.

Two sources, unioned: Wikidata items typed video game character (Q1569167) with an English
article, and English Wikipedia's "Video game characters introduced in <year>" categories.
Wikidata alone misses characters typed oddly (Pikachu, Knuckles, Master Chief); the categories
alone cover about half.

Writes build/battle-candidates.json, the authoring input for roster version 2
(docs/briefs/battle-roster-v2.md). Stdlib only; raw SPARQL results cache in build/cache/.

    python3 build/fetch_battle_characters.py
"""

import csv
import hashlib
import io
import json
import pathlib
import re
import sys
import time
import unicodedata
import urllib.parse
import urllib.request
from collections import Counter

ROOT = pathlib.Path(__file__).resolve().parent.parent
CACHE = ROOT / "build" / "cache"
OUT = ROOT / "build" / "battle-candidates.json"
EXCLUDE = ROOT / "build" / "battle-exclude.txt"
ROSTER = ROOT / "site" / "battle-roster.json"
ENDPOINT = "https://query.wikidata.org/sparql"
USER_AGENT = "rotten-roulette/0.1 (personal game build)"
BATCH = 300
EXPECTED_MIN = 2080  # 2,149 items on 2026-12-10; the endpoint truncates without an error

BASE_QUERY = """
SELECT DISTINCT ?c ?label ?desc ?links ?title WHERE {
  ?c wdt:P31/wdt:P279* wd:Q1569167 ; wikibase:sitelinks ?links .
  ?a schema:about ?c ; schema:isPartOf <https://en.wikipedia.org/> ; schema:name ?title .
  OPTIONAL { ?c rdfs:label ?label . FILTER(LANG(?label) = "en") }
  OPTIONAL { ?c schema:description ?desc . FILTER(LANG(?desc) = "en") }
}
"""

# English article titles -> items, for the Wikipedia category members.
TITLE_QUERY = """
SELECT ?c ?label ?desc ?links ?title WHERE {
  VALUES ?title { %s }
  ?a schema:name ?title ; schema:isPartOf <https://en.wikipedia.org/> ; schema:about ?c . ?c wikibase:sitelinks ?links .
  OPTIONAL { ?c rdfs:label ?label . FILTER(LANG(?label) = "en") }
  OPTIONAL { ?c schema:description ?desc . FILTER(LANG(?desc) = "en") }
}
"""
# Existing fighters whose roster name differs from the source's. The rest of the 119 match by name.
EXISTING_QIDS = {
    "zelda": "Q1067046", "ganondorf": "Q545044", "magikarp": "Q12357580", "sonic": "Q191626",
    "knuckles": "Q904189", "tails": "Q194135", "doom_slayer": "Q730684", "raiden_mgs": "Q2007514",
    "raiden_mk": "Q1245404", "noctis": "Q24204127", "ezio": "Q994344", "arthas": "Q819198",
    "illidan": "Q819544", "sylvanas": "Q820011", "shadow": "Q1136987", "ratchet": "Q2721772",
    "banjo": "Q7880555", "duck_hunt_dog": "Q56350537",
}
WIKI_API = "https://en.wikipedia.org/w/api.php"
YEARS_CAT = "Category:Video game characters by year of introduction"

# One relation per query keeps each under the public endpoint's timeout.
RELATION_QUERY = """
SELECT ?c ?name ?game WHERE {
  VALUES ?c { %s }
  ?c wdt:%s ?x . ?x rdfs:label ?name . FILTER(LANG(?name) = "en")
  BIND(EXISTS { ?x wdt:P31/wdt:P279* wd:Q7889 } AS ?game)
}
"""
# Order is the preference for the card's "from" line.
RELATIONS = {"series": "P179", "franchise": "P8345", "work": "P1441", "first": "P4584"}


def sparql(query, cache_name):
    digest = hashlib.sha1(query.encode()).hexdigest()[:10]
    path = CACHE / f"{cache_name}-{digest}.csv"
    if path.exists():
        return list(csv.DictReader(io.StringIO(path.read_text())))
    data = urllib.parse.urlencode({"query": query}).encode()
    req = urllib.request.Request(ENDPOINT, data=data, headers={"Accept": "text/csv", "User-Agent": USER_AGENT})
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=120) as resp:
                text = resp.read().decode()
            if "TimeoutException" in text[:2000]:
                raise RuntimeError("endpoint timeout")
            break
        except Exception as exc:
            if attempt == 3:
                raise
            print(f"  retry {cache_name}: {exc}", file=sys.stderr)
            time.sleep(5 * (attempt + 1))
    CACHE.mkdir(parents=True, exist_ok=True)
    path.write_text(text)
    return list(csv.DictReader(io.StringIO(text)))


def qid(uri):
    return uri.rsplit("/", 1)[-1]


def fold(s):
    s = unicodedata.normalize("NFD", s)
    return re.sub(r"[^a-z0-9]+", " ", "".join(ch for ch in s if not unicodedata.combining(ch)).lower()).strip()


def slug(s):
    return fold(s).replace(" ", "_")


def load_exclude():
    out = {}
    if EXCLUDE.exists():
        for line in EXCLUDE.read_text().splitlines():
            line = line.strip()
            if line and not line.startswith("#"):
                q, _, why = line.partition(" ")
                out[q] = why.strip()
    return out


def wiki(**params):
    params.update(format="json", formatversion=2, action="query")
    req = urllib.request.Request(f"{WIKI_API}?{urllib.parse.urlencode(params)}", headers={"User-Agent": USER_AGENT})
    for attempt in range(8):
        try:
            time.sleep(2)  # Wikipedia answers 429 to anything brisker
            with urllib.request.urlopen(req, timeout=60) as resp:
                return json.loads(resp.read())
        except Exception as exc:
            if attempt == 7:
                raise
            print(f"  retry wikipedia: {exc}", file=sys.stderr)
            time.sleep(60)


def category_titles():
    """[(year, article title)] from the introduced-in-year categories, cached."""
    path = CACHE / "battle-wpcat.json"
    if path.exists():
        return json.loads(path.read_text())
    subs = [m["title"] for m in wiki(list="categorymembers", cmtitle=YEARS_CAT, cmlimit=500, cmtype="subcat")["query"]["categorymembers"]]
    rows = []
    for cat in subs:
        cont = {}
        while True:
            d = wiki(list="categorymembers", cmtitle=cat, cmlimit=500, cmnamespace=0, **cont)
            rows += [(cat.rsplit(" ", 1)[-1], m["title"]) for m in d["query"]["categorymembers"]]
            if "continue" not in d:
                break
            cont = {"cmcontinue": d["continue"]["cmcontinue"]}
    CACHE.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(rows))
    return rows


def main():
    rows = sparql(BASE_QUERY, "battle-base")
    items = {}
    for r in rows:
        q = qid(r["c"])
        it = items.setdefault(q, {"qid": q, "name": r["label"] or "", "desc": r["desc"] or "",
                                  "fame": int(r["links"]), "title": r["title"]})
        it["name"] = it["name"] or r["label"] or ""
    print(f"items with an English article: {len(items)}")
    if len(items) < EXPECTED_MIN:
        sys.exit(f"only {len(items)} items, expected at least {EXPECTED_MIN}: the endpoint likely truncated")

    cat_rows = category_titles()
    titles = sorted({t for _, t in cat_rows})
    found = set()
    for i in range(0, len(titles), BATCH):
        chunk = " ".join(json.dumps(t) + "@en" for t in titles[i:i + BATCH])
        for r in sparql(TITLE_QUERY % chunk, "battle-titles"):
            q = qid(r["c"])
            found.add(r["title"])
            items.setdefault(q, {"qid": q, "name": r["label"] or "", "desc": r["desc"] or "",
                                 "fame": int(r["links"]), "title": r["title"], "category": True})
            items[q]["category"] = True
    print(f"category articles: {len(titles)}, matched to items: {len(found)}, union: {len(items)}")
    if len(found) < 0.97 * len(titles):
        sys.exit("too few category titles matched: check the title encoding")

    qs = sorted(items)
    rel = {q: {k: [] for k in RELATIONS} for q in qs}
    for key, prop in RELATIONS.items():
        for i in range(0, len(qs), BATCH):
            chunk = " ".join(f"wd:{q}" for q in qs[i:i + BATCH])
            for r in sparql(RELATION_QUERY % (chunk, prop), f"battle-{key}"):
                rel[qid(r["c"])][key].append((r["name"], r["game"] == "true"))

    steps = Counter()
    kept = {}
    exclude = load_exclude()
    for q, it in items.items():
        name = it["name"].strip() or it["title"]
        if re.fullmatch(r"Q\d+", name) or name.lower().startswith("list of"):
            steps["dropped: no English name"] += 1
            continue
        first = rel[q]["first"]
        if first and not any(g for _, g in first) and not it.get("category"):
            steps["dropped: first appeared outside games"] += 1
            continue
        if q in exclude:
            steps["dropped: exclude list"] += 1
            continue
        r = rel[q]
        frm = next((sorted(n for n, _ in r[k])[0] for k in RELATIONS if r[k]), "")
        kept[q] = {"qid": q, "name": name, "from": frm, "desc": it["desc"], "fame": it["fame"], "existing_id": None}

    # Same name twice: keep both only when the series differs; otherwise it is a duplicate item.
    by_key = {}
    for c in sorted(kept.values(), key=lambda c: -c["fame"]):
        k = (fold(c["name"]), fold(c["from"]))
        if k in by_key:
            steps["dropped: duplicate"] += 1
            del kept[c["qid"]]
        else:
            by_key[k] = c

    # Existing fighters keep their ids and cards; map them by name (then name + series).
    roster = json.loads(ROSTER.read_text())["fighters"]
    names = {}
    for c in kept.values():
        names.setdefault(fold(c["name"]), []).append(c)
    unmapped = []
    for f in roster:
        if f["id"] in EXISTING_QIDS:
            kept[EXISTING_QIDS[f["id"]]]["existing_id"] = f["id"]
            continue
        hits = names.get(fold(f["name"]), [])
        if len(hits) > 1:
            hits = [c for c in hits if fold(f["from"]) in fold(c["from"]) or fold(c["from"]) in fold(f["from"])] or hits[:1]
        if hits:
            hits[0]["existing_id"] = f["id"]
        else:
            unmapped.append(f)

    for label, n in sorted(steps.items()):
        print(f"{label}: {n}")
    out = sorted(kept.values(), key=lambda c: (fold(c["from"]), fold(c["name"])))
    print(f"candidates: {len(out)} ({sum(1 for c in out if c['existing_id'])} already on the roster)")
    print(f"no series or game found: {sum(1 for c in out if not c['from'])}")
    print(f"existing fighters not matched ({len(unmapped)}): " + ", ".join(f["name"] for f in unmapped))
    OUT.write_text(json.dumps({"note": "Generated by build/fetch_battle_characters.py; do not edit by hand.",
                               "candidates": out}, ensure_ascii=False, indent=0) + "\n")


if __name__ == "__main__":
    main()
