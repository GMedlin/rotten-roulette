import {
  buildPools, decadeLabel, randomDecade, catalog, emptyLineup, tapPlayer, lineupIds, lineupReady,
  standings, recordRound, newMatch, matchOver, matchTable, validMatch, suggestTarget,
  money, millions, ruleText, offText, encodeRound, decodeRound, POSITIONS, POSITION_NAMES,
  MAX_ROUNDS, MAX_TARGET,
} from "./salary-game.js";
import { playReveal, celebrate } from "./reveal.js";

const $ = (id) => document.getElementById(id);
const PLAYERS_KEY = "rr.players"; // shared with the movie game so the crew's names carry over
const MATCH_KEY = "rr.salary.match";
const state = {
  pools: null, decades: [], decade: null, rounds: 1, players: loadPlayers(), match: loadMatch(),
  round: null, turn: 0, hands: [], lineup: emptyLineup(), pos: "all",
};

const BUST_LINES = ["BUST. Over the cap.", "BUST. The luxury tax got you.", "BUST. Ownership said no."];
const WIN_LINES = ["Best front office in the room.", "Executive of the Year.", "Ring night. Smart money."];
const line = (lines) => lines[Math.floor(Math.random() * lines.length)];

function loadPlayers() {
  try {
    const p = JSON.parse(localStorage.getItem(PLAYERS_KEY));
    if (Array.isArray(p) && p.every((x) => typeof x === "string")) return p.slice(0, 12);
  } catch { /* first visit */ }
  return [];
}
const savePlayers = () => localStorage.setItem(PLAYERS_KEY, JSON.stringify(state.players));

function loadMatch() {
  try {
    const m = JSON.parse(localStorage.getItem(MATCH_KEY));
    if (validMatch(m)) return m;
  } catch { /* none saved */ }
  return null;
}
function saveMatch() {
  try {
    if (state.match && !matchOver(state.match)) localStorage.setItem(MATCH_KEY, JSON.stringify(state.match));
    else localStorage.removeItem(MATCH_KEY);
  } catch { /* storage blocked: the match just won't survive a reload */ }
}
const roundOf = (m) => `Round ${m.played + 1} of ${m.rounds}`;

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}
function toast(msg) {
  const t = $("toast");
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { t.hidden = true; }, 2200);
}
function show(id) {
  for (const s of ["setup", "turn", "handoff", "reveal"]) $(s).hidden = s !== id;
  window.scrollTo({ top: 0 });
}
const pool = () => state.pools[state.round ? state.round.decade : state.decade];

function renderBoard(list, match, pts = {}) {
  list.replaceChildren();
  const { table, leaders } = matchTable(match);
  const names = new Set(table.map((r) => r.name));
  for (const name of state.players) if (!names.has(name)) table.push({ name, points: 0 });
  for (const r of table) {
    const li = el("li", leaders.includes(r.name) && r.points > 0 ? "lead" : null);
    li.append(el("span", "sb-name", r.name));
    if (pts[r.name]) li.append(el("span", "sb-gain", `+${pts[r.name]}`));
    li.append(el("span", "sb-pts", String(r.points)));
    list.append(li);
  }
  if (!table.length) list.append(el("li", "sub", "No points yet."));
}

// ---------- setup ----------

function readRound() {
  const target = Number($("target").value);
  return { decade: state.decade, target: Number.isInteger(target) ? target : 0, priceIsRight: $("pir").checked };
}

function renderSetup() {
  if (state.decade) {
    const p = state.pools[state.decade];
    $("era-value").textContent = decadeLabel(state.decade);
    $("era-count").textContent = `${p.players.length} players, ${p.seasons}`;
  }
  for (const c of $("decades").children) c.classList.toggle("on", c.dataset.v === state.decade);
  const m = state.match;
  $("match-card").hidden = !m;
  $("rounds-field").hidden = !!m;
  if (m) {
    $("m-label").textContent = `Match: ${roundOf(m)}`;
    renderBoard($("m-board"), m);
  }
  $("rounds").textContent = String(state.rounds);
  $("rounds-down").disabled = state.rounds <= 1;
  $("rounds-up").disabled = state.rounds >= MAX_ROUNDS;
  $("rounds-note").textContent = state.rounds === 1 ? "One and done." : "Round wins are 1 point, dead on (within $0.5M) is 2.";
  const players = $("players");
  players.replaceChildren();
  for (const [i, name] of state.players.entries()) {
    const chip = el("button", "chip on", `${name}  x`);
    chip.setAttribute("aria-label", `Remove ${name}`);
    chip.addEventListener("click", () => { state.players.splice(i, 1); savePlayers(); renderSetup(); });
    players.append(chip);
  }
  if (!state.players.length) players.append(el("span", "sub", "Just you for now. Add the crew to pass the phone."));
  const r = readRound();
  $("rule-preview").textContent = r.target > 0 ? ruleText(r) : "Set a target total.";
  $("start").textContent = m ? `Start ${roundOf(m).toLowerCase()}` : state.rounds > 1 ? `Start the match (${state.rounds} rounds)` : "Start the round";
}

function setDecade(decade) {
  state.decade = decade;
  hideError();
  renderSetup();
}
const spin = () => setDecade(randomDecade(state.decades));

function rollTarget() {
  $("target").value = String(suggestTarget(state.pools[state.decade]));
  renderSetup();
}

function addPlayer() {
  const name = $("new-player").value.trim().slice(0, 20);
  if (!name) return;
  if (state.players.includes(name)) return toast(`${name} is already in.`);
  if (state.players.length >= 12) return toast("Twelve players max.");
  state.players.push(name);
  savePlayers();
  $("new-player").value = "";
  renderSetup();
}

function showError(msg) { $("error").textContent = msg; $("error").hidden = false; }
function hideError() { $("error").hidden = true; }

function start() {
  const r = readRound();
  if (!r.decade) return showError("Spin an era first.");
  if (r.target < 1 || r.target > MAX_TARGET) return showError(`Target has to be a whole number of millions, 1 to ${MAX_TARGET}.`);
  hideError();
  if (!state.match && state.rounds > 1) state.match = newMatch(state.rounds);
  saveMatch();
  state.round = r;
  state.turn = 0;
  state.hands = [];
  history.replaceState(null, "", `?${encodeRound(r)}`);
  beginTurn();
}

// ---------- turns ----------

const playerNames = () => (state.players.length ? state.players : ["You"]);

function setTicket(prefix, r) {
  const label = "The era";
  $(`${prefix}-label`).textContent = state.match ? `${roundOf(state.match)} · ${label}` : label;
  $(`${prefix}-value`).textContent = decadeLabel(r.decade);
  $(`${prefix}-rule`).textContent = ruleText(r);
}

function beginTurn() {
  const name = playerNames()[state.turn];
  state.lineup = emptyLineup();
  state.pos = "all";
  setTicket("t", state.round);
  $("t-player").textContent = playerNames().length > 1 ? `${name}, you're up` : "Build your five";
  $("search").value = "";
  renderPosFilter();
  renderTurn();
  show("turn");
}

function renderPosFilter() {
  const box = $("pos-filter");
  box.replaceChildren();
  for (const v of ["all", ...POSITIONS]) {
    const b = el("button", v === state.pos ? "chip on" : "chip", v === "all" ? "All" : v);
    b.addEventListener("click", () => { state.pos = v; renderPosFilter(); renderTurn(); });
    box.append(b);
  }
}

function renderTurn() {
  const p = pool();
  const slots = $("slots");
  slots.replaceChildren();
  for (const pos of POSITIONS) {
    const id = state.lineup[pos];
    const li = el("li", id == null ? "slot empty" : "slot filled");
    li.append(el("span", "pos", pos), el("span", "slot-name", id == null ? POSITION_NAMES[pos] : p.byId.get(id).name));
    if (id != null) {
      const x = el("button", "slot-x", "Drop");
      x.setAttribute("aria-label", `Drop ${p.byId.get(id).name}`);
      x.addEventListener("click", () => tap(p.byId.get(id)));
      li.append(x);
    } else {
      li.addEventListener("click", () => { state.pos = pos; renderPosFilter(); renderTurn(); });
    }
    slots.append(li);
  }
  const list = $("catalog");
  list.replaceChildren();
  const hits = catalog(p, { query: $("search").value.trim(), pos: state.pos });
  for (const player of hits) {
    const picked = state.lineup[player.pos] === player.id;
    const li = el("li", picked ? "pickable picked" : "pickable");
    const body = el("div", "body");
    body.append(el("h3", null, player.name), el("p", "meta", player.teams.join(", ")));
    li.append(el("span", "pos", player.pos), body);
    li.addEventListener("click", () => tap(player));
    list.append(li);
  }
  if (!hits.length) list.append(el("li", "sub", "Nobody by that name here."));
  $("cat-count").textContent = `${hits.length} player${hits.length === 1 ? "" : "s"}${state.pos === "all" ? "" : ` at ${state.pos}`}. Tap to put one in his slot.`;
  const n = lineupIds(state.lineup).length;
  $("tray-count").textContent = `${n} / 5 picked`;
  $("lock").disabled = !lineupReady(state.lineup);
}

function tap(player) {
  const p = pool();
  const { lineup, swappedOut } = tapPlayer(state.lineup, player);
  state.lineup = lineup;
  if (swappedOut != null) toast(`${player.name} in at ${player.pos}, ${p.byId.get(swappedOut).name} out.`);
  renderTurn();
}

function lockIn() {
  const names = playerNames();
  if (state.turn >= names.length || !lineupReady(state.lineup)) return;
  state.hands.push({ name: names[state.turn], hand: lineupIds(state.lineup) });
  state.lineup = emptyLineup();
  $("lock").disabled = true;
  state.turn += 1;
  if (state.turn < names.length) {
    $("h-next").textContent = names[state.turn];
    $("ready").textContent = `I'm ${names[state.turn]}. Show me.`;
    show("handoff");
  } else {
    runReveal();
  }
}

// ---------- reveal ----------

async function runReveal() {
  const r = state.round;
  const p = pool();
  setTicket("r", r);
  // Results first: standings (and the match points they earn) are settled before playback.
  const result = standings(p, r, state.hands);
  const byName = new Map(result.rows.map((row) => [row.name, row]));
  const points = state.match ? recordRound(state.match, result).last : {};
  const target = r.target * 1e6;
  const dollars = (n) => `$${Math.round(n).toLocaleString("en-US")}`;
  $("verdict").hidden = true;
  show("reveal");
  const hands = state.hands.map((h) => {
    const row = byName.get(h.name);
    const gap = row.total - target;
    return {
      name: h.name,
      bust: row.bust,
      deadOn: row.deadOn,
      points: points[h.name] || 0,
      stamp: {
        text: row.bust ? line(BUST_LINES) : offText(row),
        bust: row.bust,
        detail: `Payroll ${dollars(row.total)}, ${gap === 0 ? "exactly on" : `${dollars(Math.abs(gap))} ${gap < 0 ? "under" : "over"}`}.`,
      },
      picks: h.hand.map((id) => {
        const pl = p.byId.get(id);
        return { value: pl.salary, title: pl.name, sub: pl.season, tone: "pay", lead: () => el("span", "pos", pl.pos) };
      }),
    };
  });
  await playReveal({ list: $("hands"), hands, target, binding: r.priceIsRight, format: money, result });
  lastRound = { result, pool: p };
  showVerdict(result);
}

// The winners' lineups from this round, for the champion fan.
let lastRound = null;
function fanCards(names) {
  if (!lastRound) return [];
  const rows = lastRound.result.rows.filter((row) => names.includes(row.name));
  return rows.flatMap((row) => row.hand).map((id) => lastRound.pool.byId.get(id)).filter(Boolean)
    .map((pl) => ({ value: money(pl.salary), label: pl.name.split(" ").slice(-1)[0] }));
}

function showVerdict(result) {
  const solo = state.hands.length === 1;
  const bustNote = result.allBust && !solo ? "Everybody busted, so the smallest bust takes it. " : "";
  if (state.match) {
    const m = recordRound(state.match, result);
    state.match = m;
    saveMatch();
    const { leaders } = matchTable(m);
    const gained = Object.entries(m.last).map(([n, pts]) => `${n} +${pts}`).join(", ");
    renderBoard($("w-board"), m, m.last);
    $("w-board").hidden = false;
    if (!matchOver(m)) {
      $("w-label").textContent = `Round ${m.played} of ${m.rounds}: ${result.winners.length > 1 ? "dead heat" : "winner"}`;
      $("w-name").textContent = result.winners.join(" & ");
      $("w-line").textContent = `${bustNote}${gained}.`;
      $("again").textContent = `Next round (${m.played + 1} of ${m.rounds})`;
    } else {
      $("w-label").textContent = leaders.length > 1 ? "Match tied" : "Match champion";
      $("w-name").textContent = leaders.join(" & ");
      $("w-line").textContent = `${bustNote}Last round: ${gained}. ${leaders.length > 1 ? "Tied on points." : line(WIN_LINES)}`;
      $("again").textContent = "New match";
    }
  } else {
    const row = result.rows[0];
    $("w-label").textContent = solo ? "Your total" : result.winners.length > 1 ? "Dead heat" : "Winner";
    $("w-name").textContent = solo ? (row.bust ? "Bust" : offText(row).replace(/\.$/, "")) : result.winners.join(" & ");
    $("w-line").textContent = `${bustNote}${line(WIN_LINES)}`;
    $("w-board").hidden = true;
    $("again").textContent = "New round";
  }
  $("verdict").hidden = false;
  $("verdict").scrollIntoView({ behavior: "smooth", block: "nearest" });
  if (state.match && !matchOver(state.match)) celebrate($("verdict"), { kind: "round" });
  else if (state.match) {
    const { leaders } = matchTable(state.match);
    celebrate($("verdict"), { kind: "champion", cards: fanCards(leaders), note: "Final round lineup" });
  } else if (solo) celebrate($("verdict"), { kind: result.rows[0].deadOn ? "solo-dead" : "solo" });
  else celebrate($("verdict"), { kind: "champion", cards: fanCards(result.winners) });
}

// ---------- share ----------

async function share() {
  const r = readRound();
  if (!r.decade || r.target < 1) return showError("Spin an era and set a target first.");
  const url = `${location.origin}${location.pathname}?${encodeRound(r)}`;
  const text = `Salary Roulette: ${decadeLabel(r.decade)}. ${ruleText(r)}`;
  if (navigator.share) {
    try { await navigator.share({ title: "Salary Roulette", text, url }); } catch { /* cancelled */ }
    return;
  }
  await navigator.clipboard.writeText(`${text} ${url}`);
  toast("Link copied. Paste it in the group text.");
}

// ---------- wiring ----------

function wire() {
  $("spin").addEventListener("click", () => { spin(); rollTarget(); });
  $("roll-target").addEventListener("click", rollTarget);
  $("target").addEventListener("input", renderSetup);
  $("pir").addEventListener("change", renderSetup);
  $("rounds-down").addEventListener("click", () => { state.rounds = Math.max(1, state.rounds - 1); renderSetup(); });
  $("rounds-up").addEventListener("click", () => { state.rounds = Math.min(MAX_ROUNDS, state.rounds + 1); renderSetup(); });
  $("end-match").addEventListener("click", () => { state.match = null; saveMatch(); toast("Match ended."); renderSetup(); });
  $("add-player").addEventListener("click", addPlayer);
  $("new-player").addEventListener("keydown", (ev) => { if (ev.key === "Enter") addPlayer(); });
  $("start").addEventListener("click", start);
  $("share").addEventListener("click", share);
  $("search").addEventListener("input", renderTurn);
  $("lock").addEventListener("click", lockIn);
  $("ready").addEventListener("click", beginTurn);
  $("again").addEventListener("click", () => {
    history.replaceState(null, "", location.pathname);
    $("from-link").hidden = true;
    if (state.match && matchOver(state.match)) state.match = null;
    else if (state.match) { spin(); rollTarget(); } // fresh era each match round
    renderSetup();
    show("setup");
  });
}

async function main() {
  wire();
  const data = await (await fetch("nba-salaries.json")).json();
  state.pools = buildPools(data);
  state.decades = Object.keys(state.pools).sort();
  $("built").textContent = data.built;
  const latest = state.pools[state.decades[state.decades.length - 1]];
  $("span-note").textContent = `Eras: ${state.decades.map((d) => `${d}s`).join(", ")}; the ${latest.decade}s cover ${latest.seasons}.`;
  for (const d of state.decades) {
    const b = el("button", "chip", `${d}s`);
    b.dataset.v = d;
    b.addEventListener("click", () => { setDecade(d); rollTarget(); });
    $("decades").append(b);
  }
  const shared = location.search ? decodeRound(location.search.slice(1), state.pools) : null;
  if (shared) {
    state.decade = shared.decade;
    $("target").value = String(shared.target);
    $("pir").checked = shared.priceIsRight;
    $("from-link").hidden = false;
  } else {
    spin();
    rollTarget();
  }
  $("spin").disabled = false;
  $("start").disabled = false;
  renderSetup();
}

main().catch((err) => showError(`Couldn't load the salaries: ${err.message}`));
