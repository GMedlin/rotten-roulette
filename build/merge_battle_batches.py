"""Merge authored card batches into site/battle-roster.json.

    python3 build/merge_battle_batches.py          # report only
    python3 build/merge_battle_batches.py --write  # write the roster

Every candidate must end up with a card or a skip entry, ids and qids must be unique across all
batches, and existing fighters keep their cards and ids (they gain qid and fame). Run
`node --test tests/*.test.mjs` after --write.
"""

import json
import pathlib
import sys
from collections import Counter

ROOT = pathlib.Path(__file__).resolve().parent.parent
ROSTER = ROOT / "site" / "battle-roster.json"
CANDIDATES = ROOT / "build" / "battle-candidates.json"
BATCHES = ROOT / "build" / "battle-batches"
SLICES = ROOT / "build" / "battle-slices"
KEYS = ["id", "qid", "fame", "name", "from", "stats", "tags", "beats", "weak", "strength", "weakness", "move", "joke"]


def main():
    write = "--write" in sys.argv
    roster = json.loads(ROSTER.read_text())
    cands = json.loads(CANDIDATES.read_text())["candidates"]
    by_existing = {c["existing_id"]: c for c in cands if c["existing_id"]}
    problems = []

    old = []
    for f in roster["fighters"]:
        if f.get("qid") and f["id"] not in by_existing:
            continue  # a card merged by an earlier run; re-read from its batch below
        c = by_existing.get(f["id"])
        if c:
            f = {**f, "qid": c["qid"], "fame": c["fame"]}
        old.append(f)

    cards, skipped = [], {}
    for p in sorted(BATCHES.glob("*.json")):
        data = json.loads(p.read_text())
        if p.name.endswith(".skip.json"):
            for s in data:
                skipped[s["qid"]] = f"{p.name}: {s.get('why', '')}"
        else:
            cards += data if isinstance(data, list) else data["cards"]

    wanted = set()
    for p in sorted(SLICES.glob("*.json")):
        wanted |= {c["qid"] for c in json.loads(p.read_text())}
        if not (BATCHES / p.name).exists():
            problems.append(f"slice {p.name}: no batch file yet")
    have = {c["qid"] for c in cards}
    missing = wanted - have - set(skipped)
    if missing:
        problems.append(f"{len(missing)} candidates with neither a card nor a skip: {sorted(missing)[:10]}")
    for k, n in Counter(c["qid"] for c in cards).items():
        if n > 1:
            problems.append(f"qid {k} has {n} cards")
    ids = Counter([f["id"] for f in old] + [c["id"] for c in cards])
    for k, n in ids.items():
        if n > 1:
            problems.append(f"id {k} used {n} times")

    new = sorted(cards, key=lambda c: (c["from"].lower(), c["name"].lower()))
    fighters = old + [{k: c[k] for k in KEYS if k in c} for c in new]
    print(f"existing {len(old)}, new {len(new)}, skipped {len(skipped)}, total {len(fighters)}")
    print(f"jokes {sum(1 for f in fighters if f.get('joke'))}")
    for p in problems:
        print("PROBLEM", p)
    if write:
        if problems:
            sys.exit("not writing: fix the problems above")
        roster["fighters"] = fighters
        lines = ",\n".join(json.dumps(f, ensure_ascii=False, separators=(",", ":")) for f in fighters)
        note = json.dumps(roster["note"], ensure_ascii=False)
        ROSTER.write_text(f'{{"note": {note},\n"fighters": [\n{lines}\n]}}\n')
        print(f"wrote {ROSTER.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
