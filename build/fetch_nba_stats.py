"""Build site/nba-stats.json for the NBA Fantasy game.

Run: python3 build/fetch_nba_stats.py
Stdlib only. Source: Basketball-Reference's season tables as published in the
sumitrodatta/bball-reference-datasets repository (one CSV per table, refreshed
through the current season), downloaded once into build/cache/csv/. Delete that
folder to refresh. Basketball-Reference itself rate-limits page scrapes to 20 a
minute with an hour's lock-out, so the published tables are the better source.

Files used:
- Player Per Game.csv: season, league, player id, team, position, games, per-game
  PTS/TRB/AST. Traded players have one row per team plus a combined "2TM"/"3TM" row;
  only the per-team rows are used.
- Team Summaries.csv: each team-season's wins and losses (team games) and full name.

Rules:
- NBA only, seasons 1950-51 (the first with rebounds) through the last finished season.
- Decade is the season's start year: 1990-91 through 1999-2000 are the 1990s.
- A line is one player with one team (by its name that season) in one decade:
  games-weighted per-game points, rebounds and assists over his seasons there, his
  games, and his availability (his games over the team's games in those seasons).
  Lines under MIN_GAMES are dropped as cameos.
- Primary position, per player per decade: the position he was listed at most often
  (one listing per team-season row), the first listed for a combo like "SG-SF",
  ties broken by games played. If a decade has no listing, his most-listed position
  across all decades is used; a player never listed is dropped.
"""

from collections import Counter, defaultdict
import csv
import io
import json
import pathlib
import time
import urllib.parse
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
CACHE = ROOT / "build" / "cache" / "csv"
OUT = ROOT / "site" / "nba-stats.json"
BASE = "https://raw.githubusercontent.com/sumitrodatta/bball-reference-datasets/master/Data/"
FIRST_SEASON = 1951  # season ending year: 1950-51
LAST_SEASON = 2026   # 2025-26, the last finished season at the snapshot
MIN_GAMES = 40
POSITIONS = ["PG", "SG", "SF", "PF", "C"]
LEGACY_POS = {"G": "SG", "F": "SF"}  # bare early listings: the usual guard/forward spot


def table(name):
    path = CACHE / f"{name}.csv"
    if not path.exists():
        CACHE.mkdir(parents=True, exist_ok=True)
        with urllib.request.urlopen(BASE + urllib.parse.quote(f"{name}.csv"), timeout=120) as r:
            path.write_bytes(r.read())
    return list(csv.DictReader(io.StringIO(path.read_text(encoding="utf-8"))))


def num(v):
    try:
        return float(v)
    except (TypeError, ValueError):
        return 0.0


def primary(pos):
    first = (pos or "").split("-")[0].strip().upper()
    first = LEGACY_POS.get(first, first)
    return first if first in POSITIONS else None


def in_range(row):
    return row["lg"] == "NBA" and FIRST_SEASON <= int(row["season"]) <= LAST_SEASON


def main():
    teams = {}  # (season, abbr) -> (name, games)
    for row in table("Team Summaries"):
        if in_range(row) and row["abbreviation"] and row["abbreviation"] != "NA":
            teams[(int(row["season"]), row["abbreviation"])] = (row["team"].rstrip("*").strip(), int(num(row["w"]) + num(row["l"])))

    players = {}
    lines = defaultdict(lambda: {"g": 0, "pts": 0.0, "trb": 0.0, "ast": 0.0, "tg": 0})
    listings = defaultdict(Counter)
    pos_games = defaultdict(Counter)
    raw_pos = Counter()
    missing_team = Counter()
    for row in table("Player Per Game"):
        if not in_range(row) or row["team"] in ("TOT", "") or row["team"].endswith("TM"):
            continue
        season = int(row["season"])
        decade = (season - 1) // 10 * 10
        pid = row["player_id"]
        g = int(num(row["g"]))
        if g <= 0:
            continue
        players[pid] = row["player"].rstrip("*").strip()
        raw_pos[row["pos"]] += 1
        pos = primary(row["pos"])
        if pos:
            listings[(pid, decade)][pos] += 1
            pos_games[(pid, decade)][pos] += g
        if (season, row["team"]) not in teams:
            missing_team[row["team"]] += 1
            continue
        team_name, team_g = teams[(season, row["team"])]
        line = lines[(pid, team_name, decade)]
        line["g"] += g
        line["pts"] += num(row["pts_per_game"]) * g
        line["trb"] += num(row["trb_per_game"]) * g
        line["ast"] += num(row["ast_per_game"]) * g
        line["tg"] += max(team_g, g)

    career, career_games = defaultdict(Counter), defaultdict(Counter)
    for (pid, decade), c in listings.items():
        career[pid].update(c)
        career_games[pid].update(pos_games[(pid, decade)])

    def position(pid, decade):
        c, g = listings.get((pid, decade)), pos_games.get((pid, decade))
        if not c:
            c, g = career.get(pid), career_games.get(pid)
        if not c:
            return None
        return max(c, key=lambda p: (c[p], g[p], -POSITIONS.index(p)))

    pid_index, names = {}, []
    by_team = defaultdict(list)
    no_pos = 0
    for (pid, team_name, decade), ln in lines.items():
        if ln["g"] < MIN_GAMES:
            continue
        pos = position(pid, decade)
        if pos is None:
            no_pos += 1
            continue
        if pid not in pid_index:
            pid_index[pid] = len(names)
            names.append(players[pid])
        g = ln["g"]
        by_team[(team_name, decade)].append([
            pid_index[pid], POSITIONS.index(pos), g,
            round(ln["pts"] / g, 1), round(ln["trb"] / g, 1), round(ln["ast"] / g, 1),
            round(min(1.0, g / ln["tg"]), 2),
        ])

    teams_out = []
    for (team_name, decade), ls in sorted(by_team.items(), key=lambda kv: (kv[0][1], kv[0][0])):
        ls.sort(key=lambda x: -(x[3] + x[4] + x[5]))
        teams_out.append({"n": team_name, "d": decade, "l": ls})

    data = {
        "built": time.strftime("%Y-%m-%d"),
        "seasons": f"{FIRST_SEASON - 1}-{str(FIRST_SEASON)[2:]} to {LAST_SEASON - 1}-{str(LAST_SEASON)[2:]}",
        "source": "Basketball-Reference",
        "positions": POSITIONS,
        "fields": ["player", "pos", "games", "ppg", "rpg", "apg", "avail"],
        "players": names,
        "teams": teams_out,
    }
    OUT.write_text(json.dumps(data, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")

    # ---- report ----
    print(f"wrote {OUT.relative_to(ROOT)}: {OUT.stat().st_size / 1e6:.2f} MB, {len(names)} players, "
          f"{sum(len(t['l']) for t in teams_out)} lines, {len(teams_out)} team-decades")
    print("raw position labels:", dict(raw_pos.most_common(12)))
    print(f"lines dropped for no position ever listed: {no_pos}; rows with no team summary: {dict(missing_team)}")
    per_decade, per_pos, full = Counter(), Counter(), Counter()
    for t in teams_out:
        per_decade[t["d"]] += len(t["l"])
        have = set()
        for ln in t["l"]:
            per_pos[POSITIONS[ln[1]]] += 1
            have.add(ln[1])
        if len(have) == 5:
            full[t["d"]] += 1
    print("lines per decade:", dict(sorted(per_decade.items())))
    print("lines per position:", {p: per_pos[p] for p in POSITIONS})
    print(f"team-decades filling all five positions: {sum(full.values())} of {len(teams_out)}", dict(sorted(full.items())))
    for who, team, dec in [("Michael Jordan", "Chicago Bulls", 1990), ("Michael Jordan", "Chicago Bulls", 1980),
                           ("Wilt Chamberlain", "Philadelphia Warriors", 1950), ("Magic Johnson", "Los Angeles Lakers", 1980),
                           ("Stephen Curry", "Golden State Warriors", 2010), ("Nikola Jokić", "Denver Nuggets", 2020)]:
        t = next((t for t in teams_out if t["n"] == team and t["d"] == dec), None)
        ln = next((x for x in (t["l"] if t else []) if names[x[0]] == who), None)
        print(f"spot check {who}, {dec}s {team}:", ln and dict(zip(data["fields"][1:], [POSITIONS[ln[1]], *ln[2:]])))


if __name__ == "__main__":
    main()
