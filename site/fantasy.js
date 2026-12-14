import {
  POSITIONS, DEFAULT_BUDGET, MAX_ROUNDS, RESERVE, buildPool, spinQueue, roundSeed,
  newDraft, draftPick, respin, blocked, lineup, remaining, openSlots, draftDone, maxPrice,
  standings, perGame, newMatch, recordRound, matchOver, matchTable, validMatch,
  encodeSetup, decodeSetup, newSeed,
} from "./fantasy-game.js";
import { playReveal, celebrate } from "./reveal.js";

const $ = (id) => document.getElementById(id);
const PLAYERS_KEY = "rr.players"; // shared with the movie game
const MATCH_KEY = "rr.fantasy.match";
const state = {
  pool: null, budget: DEFAULT_BUDGET, respins: 1, rounds: 1, seed: null,
  players: loadPlayers(), match: loadMatch(), roundNo: 1, queue: [], turn: 0, entries: [], draft: null, chosen: null,
};

const WIN_LINES = ["Front office of the year.", "Banner goes up in the rafters.", "Cap genius. Take a bow."];
const line = (lines) => lines[Math.floor(Math.random() * lines.length)];
const money = (n) => `$${n}`;
const one = (n) => n.toFixed(1);

function loadPlayers() {
  try {
    const p = JSON.parse(localStorage.getItem(PLAYERS_KEY));
    if (Array.isArray(p) && p.every((x) => typeof x === "string")) return p.slice(0, 12);
  } catch { /* first visit */ }
  return [];
}
const savePlayers = () => localStorage.setItem(PLAYERS_KEY, JSON.stringify(state.players));

// A match survives a reload, including its seed and rules so later rounds keep the same queue.
function loadMatch() {
  try {
    const m = JSON.parse(localStorage.getItem(MATCH_KEY));
    if (validMatch(m) && decodeSetup(encodeSetup({ ...m.setup, rounds: m.rounds }))) return m;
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
  for (const s of ["setup", "draft", "handoff", "reveal"]) $(s).hidden = s !== id;
  window.scrollTo({ top: 0 });
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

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

const setup = () => ({ seed: state.seed, budget: state.budget, respins: state.respins, rounds: state.rounds });

function setChips(group, value) {
  for (const c of document.querySelectorAll(`[data-group="${group}"] .chip`)) c.classList.toggle("on", c.dataset.v === String(value));
}

function renderSetup() {
  const m = state.match;
  $("match-card").hidden = !m;
  $("rounds-field").hidden = !!m;
  for (const g of ["budget", "respins"]) {
    for (const c of document.querySelectorAll(`[data-group="${g}"] .chip`)) c.disabled = !!m;
  }
  if (m) {
    $("m-label").textContent = `Match: ${roundOf(m)}`;
    renderBoard($("m-board"), m);
  }
  $("rounds").textContent = String(state.rounds);
  $("rounds-down").disabled = state.rounds <= 1;
  $("rounds-up").disabled = state.rounds >= MAX_ROUNDS;
  $("rounds-note").textContent = state.rounds === 1 ? "One and done." : "Each round win is 1 point. Most points takes the match.";
  const players = $("players");
  players.replaceChildren();
  for (const [i, name] of state.players.entries()) {
    const chip = el("button", "chip on", `${name}  x`);
    chip.setAttribute("aria-label", `Remove ${name}`);
    chip.addEventListener("click", () => { state.players.splice(i, 1); savePlayers(); renderSetup(); });
    players.append(chip);
  }
  if (!state.players.length) players.append(el("span", "sub", "Just you for now. Add the crew to pass the phone."));
  const r = m ? m.setup : setup();
  $("rule-preview").textContent = `Five spins, one player per position, ${money(r.budget)} cap, `
    + `${r.respins ? `${r.respins} respin${r.respins > 1 ? "s" : ""}` : "no respins"}.`;
  $("start").textContent = m ? `Start ${roundOf(m).toLowerCase()}` : state.rounds > 1 ? `Start the match (${state.rounds} rounds)` : "Start the draft";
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

function start() {
  if (!state.match && state.rounds > 1) state.match = { ...newMatch(state.rounds), setup: setup() };
  saveMatch();
  const s = state.match ? state.match.setup : setup();
  state.roundNo = state.match ? state.match.played + 1 : 1;
  state.round = { ...s, seed: roundSeed(s.seed, state.roundNo) };
  state.queue = spinQueue(state.pool, state.round.seed);
  state.turn = 0;
  state.entries = [];
  history.replaceState(null, "", state.match ? location.pathname : `?${encodeSetup(s)}`);
  beginTurn();
}

// ---------- drafting ----------

const playerNames = () => (state.players.length ? state.players : ["You"]);

function beginTurn() {
  const name = playerNames()[state.turn];
  state.draft = newDraft(state.round.budget, state.round.respins);
  state.chosen = null;
  $("d-label").textContent = `${state.match ? `${roundOf(state.match)} · ` : ""}${money(state.round.budget)} cap`;
  $("d-player").textContent = playerNames().length > 1 ? `${name}, you're up` : "Your draft";
  $("d-rule").textContent = "Draft one player per position. Stats stay hidden until the season.";
  show("draft");
  renderDraft(true);
}

function renderSlots() {
  const list = $("slots");
  list.replaceChildren();
  for (const p of POSITIONS) {
    const l = state.draft.slots[p];
    const li = el("li", l ? "slot filled" : "slot");
    li.append(el("span", "slot-pos", p));
    const body = el("span", "slot-body");
    if (l) body.append(el("strong", null, l.name), el("span", "sub", l.label));
    else body.append(el("span", "sub", "Open"));
    li.append(body, el("span", "slot-price", l ? money(l.price) : ""));
    list.append(li);
  }
}

async function renderDraft(animate) {
  const d = state.draft;
  renderSlots();
  $("cap-left").textContent = `${money(remaining(d))} left`;
  if (draftDone(d)) {
    $("spin").hidden = true;
    $("roster").replaceChildren();
    $("respin").hidden = true;
    $("pick").disabled = false;
    $("pick").textContent = "Lock in lineup";
    return;
  }
  $("spin").hidden = false;
  $("respin").hidden = d.respinsLeft <= 0;
  $("respin").textContent = `Respin (${d.respinsLeft})`;
  const team = state.pool.teams[state.queue[d.cursor]];
  const filled = POSITIONS.length - openSlots(d).length;
  $("spin-label").textContent = `Spin ${filled + 1} of ${POSITIONS.length}`;
  $("roster").replaceChildren();
  $("pick").disabled = true;
  $("pick").textContent = "Pick one";
  if (animate && !reduced()) await spinAnimation();
  $("spin-team").textContent = team.label;
  $("spin").classList.remove("rolling");
  const open = openSlots(d).length;
  $("spin-note").textContent = open > 1
    ? `Spend up to ${money(maxPrice(d))} here: ${money(RESERVE)} is held back for each of the other ${open - 1} open spots.`
    : `Last spot: spend up to ${money(maxPrice(d))}.`;
  renderRoster(team);
}

async function spinAnimation() {
  const spin = $("spin");
  spin.classList.add("rolling");
  const ids = state.pool.spinnable;
  for (let i = 0; i < 9; i++) {
    $("spin-team").textContent = state.pool.teams[ids[Math.floor(Math.random() * ids.length)]].label;
    await sleep(45 + i * 12);
  }
}

function renderRoster(team) {
  const d = state.draft;
  const list = $("roster");
  list.replaceChildren();
  // Open positions first, then by price, so the useful choices sit on top.
  const rows = team.lines.map((l) => ({ l, why: blocked(d, l) }))
    .sort((a, b) => (!!a.why - !!b.why) || b.l.price - a.l.price);
  for (const { l, why } of rows) {
    const picked = state.chosen === l;
    const li = el("li", `pickable${picked ? " picked" : ""}${why ? " off" : ""}`);
    li.append(el("span", "box", l.pos));
    const body = el("div", "body");
    body.append(el("h3", null, l.name), el("p", "meta", why || `${l.games} games with the team`));
    li.append(body, el("span", "price", money(l.price)));
    if (!why) li.addEventListener("click", () => choose(l, team));
    list.append(li);
  }
}

function choose(l, team) {
  state.chosen = state.chosen === l ? null : l;
  $("pick").disabled = !state.chosen;
  $("pick").textContent = state.chosen ? `Draft ${state.chosen.name.split(" ").slice(-1)[0]} ${money(state.chosen.price)}` : "Pick one";
  renderRoster(team);
}

function pickOrLock() {
  if (draftDone(state.draft)) return lockIn();
  if (!state.chosen) return;
  state.draft = draftPick(state.draft, state.chosen);
  state.chosen = null;
  window.scrollTo({ top: 0, behavior: reduced() ? "auto" : "smooth" });
  renderDraft(true);
}

function doRespin() {
  if (state.draft.respinsLeft <= 0) return;
  state.draft = respin(state.draft);
  state.chosen = null;
  renderDraft(true);
}

function lockIn() {
  const names = playerNames();
  if (state.turn >= names.length || !draftDone(state.draft)) return;
  state.entries.push({ name: names[state.turn], lines: lineup(state.draft) });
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
  // Results first: the simulated season is settled before playback.
  const result = standings(state.entries, state.round.seed);
  const byName = new Map(result.rows.map((r) => [r.name, r]));
  $("r-label").textContent = state.match ? `Round ${state.match.played + 1} of ${state.match.rounds}` : "The season";
  $("verdict").hidden = true;
  show("reveal");
  const hands = state.entries.map((e) => {
    const row = byName.get(e.name);
    return {
      name: e.name,
      bust: false,
      deadOn: false,
      stamp: { text: `Season PRA ${row.total.toLocaleString()}` },
      picks: row.players.map((p) => {
        const pg = perGame(p);
        return {
          value: p.pra,
          title: `${p.line.pos} ${p.line.name}`,
          sub: p.line.label,
          detail: () => el("span", "sim-line", `${p.games} games · ${one(pg.ppg)} ppg · ${one(pg.rpg)} rpg · ${one(pg.apg)} apg`),
        };
      }),
    };
  });
  await playReveal({
    list: $("hands"), hands, target: "best", binding: false, meterLabel: "Score to beat",
    format: (n) => n.toLocaleString(), result,
  });
  lastResult = result;
  showVerdict(result);
}

// The winners' rosters from this round, for the champion fan.
let lastResult = null;
function fanCards(names) {
  if (!lastResult) return [];
  return lastResult.rows.filter((r) => names.includes(r.name)).flatMap((r) => r.players)
    .map((p) => ({ value: p.pra.toLocaleString(), label: p.line.name.split(" ").slice(-1)[0] }));
}

function showVerdict(result) {
  const solo = state.entries.length === 1;
  const winners = result.winners;
  if (state.match) {
    const m = recordRound(state.match, result);
    state.match = m;
    saveMatch();
    renderBoard($("w-board"), m, m.last);
    $("w-board").hidden = false;
    const gained = Object.keys(m.last).map((n) => `${n} +1`).join(", ");
    if (!matchOver(m)) {
      $("w-label").textContent = `Round ${m.played} of ${m.rounds}: ${winners.length > 1 ? "dead heat" : "winner"}`;
      $("w-name").textContent = winners.join(" & ");
      $("w-line").textContent = `${gained}.`;
      $("again").textContent = `Next round (${m.played + 1} of ${m.rounds})`;
    } else {
      const { leaders } = matchTable(m);
      $("w-label").textContent = leaders.length > 1 ? "Match tied" : "Match champion";
      $("w-name").textContent = leaders.join(" & ");
      $("w-line").textContent = `Last round: ${gained}. ${leaders.length > 1 ? "Tied on points." : line(WIN_LINES)}`;
      $("again").textContent = "New match";
    }
  } else {
    $("w-board").hidden = true;
    $("w-label").textContent = solo ? "Your season" : winners.length > 1 ? "Dead heat" : "Winner";
    $("w-name").textContent = solo ? `${result.rows[0].total.toLocaleString()} PRA` : winners.join(" & ");
    $("w-line").textContent = solo ? "Send the draft to the crew and see who beats it." : line(WIN_LINES);
    $("again").textContent = "New round";
  }
  $("verdict").hidden = false;
  $("verdict").scrollIntoView({ behavior: reduced() ? "auto" : "smooth", block: "nearest" });
  if (state.match && !matchOver(state.match)) celebrate($("verdict"), { kind: "round" });
  else if (state.match) {
    const { leaders } = matchTable(state.match);
    celebrate($("verdict"), { kind: "champion", cards: fanCards(leaders), note: "Final round lineup" });
  } else celebrate($("verdict"), solo ? { kind: "solo" } : { kind: "champion", cards: fanCards(winners) });
}

// ---------- share ----------

async function share() {
  const s = state.match ? { ...state.match.setup, rounds: state.match.rounds } : setup();
  const url = `${location.origin}${location.pathname}?${encodeSetup(s)}`;
  const text = `Fantasy Draft: ${money(s.budget)} cap, same spins for everyone. Beat my season.`;
  if (navigator.share) {
    try { await navigator.share({ title: "Fantasy Draft", text, url }); } catch { /* cancelled */ }
    return;
  }
  await navigator.clipboard.writeText(`${text} ${url}`);
  toast("Link copied. Paste it in the group text.");
}

// ---------- wiring ----------

function wire() {
  for (const group of document.querySelectorAll(".chips[data-group]")) {
    group.addEventListener("click", (ev) => {
      const b = ev.target.closest(".chip");
      if (!b || b.disabled) return;
      state[group.dataset.group] = Number(b.dataset.v);
      setChips(group.dataset.group, b.dataset.v);
      state.seed = newSeed(); // new rules, new draft
      $("from-link").hidden = true;
      renderSetup();
    });
  }
  $("rounds-down").addEventListener("click", () => { state.rounds = Math.max(1, state.rounds - 1); renderSetup(); });
  $("rounds-up").addEventListener("click", () => { state.rounds = Math.min(MAX_ROUNDS, state.rounds + 1); renderSetup(); });
  $("end-match").addEventListener("click", () => { state.match = null; saveMatch(); toast("Match ended."); renderSetup(); });
  $("add-player").addEventListener("click", addPlayer);
  $("new-player").addEventListener("keydown", (ev) => { if (ev.key === "Enter") addPlayer(); });
  $("start").addEventListener("click", start);
  $("share").addEventListener("click", share);
  $("pick").addEventListener("click", pickOrLock);
  $("respin").addEventListener("click", doRespin);
  $("ready").addEventListener("click", beginTurn);
  $("again").addEventListener("click", () => {
    history.replaceState(null, "", location.pathname);
    $("from-link").hidden = true;
    if (state.match && matchOver(state.match)) state.match = null;
    if (!state.match) state.seed = newSeed();
    renderSetup();
    show("setup");
  });
}

function applySetup(s) {
  state.seed = s.seed;
  state.budget = s.budget;
  state.respins = s.respins;
  state.rounds = s.rounds;
  setChips("budget", s.budget);
  setChips("respins", s.respins);
  $("from-link").hidden = false;
}

async function main() {
  wire();
  const data = await (await fetch("nba-stats.json")).json();
  state.pool = buildPool(data);
  $("built").textContent = data.built;
  $("seasons").textContent = data.seasons;
  const shared = location.search ? decodeSetup(location.search.slice(1)) : null;
  if (shared) {
    // A link starts its own match; a saved match from another night yields to it.
    state.match = null;
    saveMatch();
    applySetup(shared);
  } else if (state.match) {
    applySetup({ ...state.match.setup, rounds: state.match.rounds });
    $("from-link").hidden = true;
  } else {
    state.seed = newSeed();
  }
  $("start").disabled = false;
  renderSetup();
}

main().catch((err) => { $("error").textContent = `Couldn't load the rosters: ${err.message}`; $("error").hidden = false; });
