"""Build site/nba-salaries.json from Basketball-Reference team-season pages.

Run: python3 build/fetch_nba_salaries.py
Stdlib only. Raw pages are cached gzipped in build/cache/nba/, so a re-run is offline;
delete that folder to refresh. Basketball-Reference asks for at most 20 requests a minute
and blocks an IP for about an hour past that, so the crawl takes one page every 4.5s
(about 85 minutes cold for ~1,100 pages) and stops at the first 429 instead of retrying;
re-run after the block lifts and the cache resumes where it stopped.

Source: each team-season page (basketball-reference.com/teams/CHI/1998.html) carries a
roster table (player id, listed position) and a Salaries table (player id, salary for that
season). Joining on Basketball-Reference's player id avoids name matching.

Rules:
- A season belongs to the decade of the year it starts: 1997-98 is a 1990s season.
- Salary per season: the largest figure listed for the player that season (a player traded
  mid-season can appear on two teams' tables).
- A player's value in a decade: his highest single-season salary in that decade, nominal
  dollars, no inflation adjustment.
- Position: one per player per decade, from PG, SG, SF, PF, C. Count the team-seasons he was
  listed at each position that decade (a combo like "SG-SF" counts as its first position)
  and take the most frequent; a tie goes to the most recent listing. A player with a salary
  but no roster listing that decade takes his nearest listing from another decade, else he
  is dropped.
- A decade ships only when at least MIN_COVERAGE (75%) of rostered player-seasons carry a salary.
  The 1980s are not crawled: in 1980-81 and 1981-82, 3 of ~500 rostered players had a salary
  on Basketball-Reference (checked 2026-12-03), so the decade cannot be near-complete.
"""

import gzip
import json
import pathlib
import re
import sys
import time
import urllib.request
from collections import Counter, defaultdict
from datetime import date

ROOT = pathlib.Path(__file__).resolve().parent.parent
CACHE = ROOT / "build" / "cache" / "nba"
OUT = ROOT / "site" / "nba-salaries.json"
BASE = "https://www.basketball-reference.com"
USER_AGENT = "Mozilla/5.0 (Macintosh; rotten-roulette personal game build)"
FIRST_SEASON_END = 1991  # 1990-91
LAST_SEASON_END = 2026  # 2025-26
DELAY = 4.5  # seconds between requests: about 13 a minute, well under the limit of 20
# Roster tables include two-way and ten-day players whom the Salaries table leaves out, so
# even complete decades sit at 81-87% (2026-12-03 build); the 1980s were under 1%.
MIN_COVERAGE = 0.75
POSITIONS = ["PG", "SG", "SF", "PF", "C"]

_last = [0.0]


def cache_file(path):
    return CACHE / (path.strip("/").replace("/", "_") + ".gz")


def fetch(path):
    """GET a Basketball-Reference path, cached gzipped on disk."""
    f = cache_file(path)
    if f.exists():
        return gzip.decompress(f.read_bytes()).decode("utf-8")
    for attempt in range(4):
        wait = DELAY - (time.time() - _last[0])
        if wait > 0:
            time.sleep(wait)
        _last[0] = time.time()
        req = urllib.request.Request(BASE + path, headers={"User-Agent": USER_AGENT})
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                html = r.read().decode("utf-8")
            break
        except urllib.error.HTTPError as e:
            if e.code == 404:
                html = ""
                break
            if e.code == 429:
                sys.exit(f"429 on {path}: rate limited. Wait an hour, then re-run (the cache resumes).")
            raise
        except (urllib.error.URLError, TimeoutError) as e:
            print(f"  {e} on {path}, retrying", file=sys.stderr)
            time.sleep(15)
    else:
        raise RuntimeError(f"gave up on {path}")
    CACHE.mkdir(parents=True, exist_ok=True)
    f.write_bytes(gzip.compress(html.encode("utf-8")))
    return html


def teams_for(season_end):
    html = fetch(f"/leagues/NBA_{season_end}.html")
    found = re.findall(rf'href="/teams/([A-Z0-9]+)/{season_end}\.html">([^<]+)</a>', html)
    return dict(found)  # abbr -> full name


ROW = re.compile(r"<tr[^>]*>(.*?)</tr>", re.S)
PLAYER = re.compile(r'data-append-csv="([^"]+)" data-stat="player"[^>]*>(?:<a[^>]*>)?([^<]+)')
POS = re.compile(r'data-stat="pos"[^>]*>([^<]*)<')
SALARY = re.compile(r'data-stat="salary" csk="(\d+)"')


def table(html, table_id):
    i = html.find(f'id="{table_id}"')
    if i < 0:
        return ""
    j = html.find("</table>", i)
    return html[i:j]


def parse_team(html):
    roster, salaries = {}, {}
    for row in ROW.findall(table(html, "roster")):
        p, pos = PLAYER.search(row), POS.search(row)
        if p and pos:
            roster[p.group(1)] = (p.group(2).strip(), pos.group(1).strip())
    for row in ROW.findall(table(html, "salaries2")):
        p, s = PLAYER.search(row), SALARY.search(row)
        if p and s:
            salaries[p.group(1)] = (p.group(2).strip(), int(s.group(1)))
    return roster, salaries


def first_position(pos):
    head = pos.split("-")[0].strip().upper()
    return head if head in POSITIONS else None


def season_label(end):
    return f"{end - 1}-{str(end)[2:]}"


def nickname(full):
    # "Portland Trail Blazers" -> "Trail Blazers"; everything else is the last word.
    return "Trail Blazers" if full.endswith("Trail Blazers") else full.split()[-1]


def main():
    seasons = range(FIRST_SEASON_END, LAST_SEASON_END + 1)
    salary = defaultdict(dict)  # pid -> {season_end: dollars}
    listings = defaultdict(list)  # pid -> [(season_end, pos)]
    teams = defaultdict(lambda: defaultdict(set))  # pid -> decade -> {nickname}
    names = {}
    rostered = Counter()  # decade -> rostered player-seasons
    paid = Counter()  # decade -> rostered player-seasons with a salary
    leagues = {end: teams_for(end) for end in seasons}
    for end in seasons:
        decade = (end - 1) // 10 * 10
        league = leagues[end]
        print(f"{season_label(end)}: {len(league)} teams", file=sys.stderr)
        for abbr, full in sorted(league.items()):
            roster, sal = parse_team(fetch(f"/teams/{abbr}/{end}.html"))
            for pid, (name, pos) in roster.items():
                names.setdefault(pid, name)
                p = first_position(pos)
                if p:
                    listings[pid].append((end, p))
                rostered[decade] += 1
                paid[decade] += pid in sal
            for pid, (name, dollars) in sal.items():
                names.setdefault(pid, name)
                salary[pid][end] = max(salary[pid].get(end, 0), dollars)
                teams[pid][decade].add(nickname(full))

    decades = {}
    for decade in sorted(rostered):
        coverage = paid[decade] / rostered[decade]
        seasons_in = [e for e in seasons if (e - 1) // 10 * 10 == decade]
        print(f"{decade}s: salary coverage {coverage:.1%} of {rostered[decade]} rostered player-seasons", file=sys.stderr)
        if coverage < MIN_COVERAGE:
            print(f"  {decade}s skipped (under {MIN_COVERAGE:.0%})", file=sys.stderr)
            continue
        players = []
        for pid, by_season in salary.items():
            mine = {e: d for e, d in by_season.items() if e in seasons_in and d > 0}
            if not mine:
                continue
            best_end = max(mine, key=lambda e: (mine[e], e))
            here = [(e, p) for e, p in listings[pid] if e in seasons_in]
            if here:
                counts = Counter(p for _, p in here)
                last_seen = {p: e for e, p in sorted(here)}
                pos = max(counts, key=lambda p: (counts[p], last_seen[p]))
            elif listings[pid]:
                pos = min(listings[pid], key=lambda ep: abs(ep[0] - best_end))[1]
            else:
                continue
            players.append([names[pid], pos, sorted(teams[pid][decade]), mine[best_end], season_label(best_end)])
        players.sort(key=lambda p: (-p[3], p[0]))
        decades[str(decade)] = {
            "seasons": f"{season_label(seasons_in[0])} to {season_label(seasons_in[-1])}",
            "players": players,
        }

    out = {
        "built": date.today().isoformat(),
        "source": "Basketball-Reference",
        "fields": ["name", "pos", "teams", "salary", "season"],
        "decades": decades,
    }
    OUT.write_text(json.dumps(out, separators=(",", ":"), ensure_ascii=False))
    print(f"\nwrote {OUT} ({OUT.stat().st_size / 1e6:.2f} MB)", file=sys.stderr)
    for d, v in decades.items():
        by_pos = Counter(p[1] for p in v["players"])
        print(f"{d}s ({v['seasons']}): {len(v['players'])} players  " + "  ".join(f"{p} {by_pos[p]}" for p in POSITIONS), file=sys.stderr)

    # Spot checks against Basketball-Reference's own tables.
    checks = [
        ("1990", "Michael Jordan", 33140000, "1997-98"),
        ("1990", "Patrick Ewing", None, None),
        ("2000", "Kevin Garnett", None, None),
        ("2010", "Kobe Bryant", None, None),
        ("2020", "Stephen Curry", None, None),
        ("2020", "LeBron James", None, None),
    ]
    print("\nspot checks:", file=sys.stderr)
    for d, name, want, season in checks:
        row = next((p for p in decades.get(d, {}).get("players", []) if p[0] == name), None)
        if not row:
            print(f"  MISSING {name} in {d}s", file=sys.stderr)
            continue
        ok = "" if want is None else ("OK" if row[3] == want and row[4] == season else "MISMATCH")
        print(f"  {d}s {name}: {row[1]} ${row[3]:,} in {row[4]} {row[2]} {ok}", file=sys.stderr)


if __name__ == "__main__":
    main()
