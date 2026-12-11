import {
  buildRoster, fight, odds, maxHp, edge, dealPool, snakeSeat, draftOrder, firstRound, playRound, stageName,
  recordRound, newMatch, matchOver, matchTable, validMatch, search, callouts, eventLine, pct, defaultSquad,
  encodeQuick, decodeQuick, encodeResults, decodeResults, STATS, STAT_NAMES, MIN_PLAYERS, MAX_PLAYERS,
  MAX_SQUAD, MAX_ROUNDS, FAMOUS,
} from "./battle-game.js";

const $ = (id) => document.getElementById(id);
const PLAYERS_KEY = "rr.players"; // shared with the other games so the crew's names carry over
const MATCH_KEY = "rr.battle.match";
const TICK = 380;
const state = {
  roster: null, mode: "crew", players: loadPlayers(), squad: 3, squadTouched: false, rounds: 1, deep: false, match: loadMatch(),
  seed: 0, order: [], pool: [], squads: [], pick: 0, open: null, quick: { a: null, b: null }, replay: false,
};

const WIN_LINES = ["The sim has spoken.", "Bragging rights secured.", "Screenshot it. Frame it.", "No rematch can undo this."];
const line = (lines) => lines[Math.floor(Math.random() * lines.length)];
const newSeed = () => Math.floor(Math.random() * 2 ** 32);
const fighter = (id) => state.roster.byId.get(id);

function loadPlayers() {
  try {
    const p = JSON.parse(localStorage.getItem(PLAYERS_KEY));
    if (Array.isArray(p) && p.every((x) => typeof x === "string")) return p.slice(0, 12);
  } catch { /* first visit */ }
  return [];
}
function savePlayers() {
  try { localStorage.setItem(PLAYERS_KEY, JSON.stringify(state.players)); } catch { /* storage blocked */ }
}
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
  for (const s of ["setup", "draft", "fight"]) $(s).hidden = s !== id;
  window.scrollTo({ top: 0 });
}
function showError(msg) { $("error").textContent = msg; $("error").hidden = false; }
function hideError() { $("error").hidden = true; }

function renderBoard(list, match, pts = {}) {
  list.replaceChildren();
  const { table, leaders } = matchTable(match);
  for (const r of table) {
    const li = el("li", leaders.includes(r.name) && r.points > 0 ? "lead" : null);
    li.append(el("span", "sb-name", r.name));
    if (pts[r.name]) li.append(el("span", "sb-gain", `+${pts[r.name]}`));
    li.append(el("span", "sb-pts", String(r.points)));
    list.append(li);
  }
  if (!table.length) list.append(el("li", "sub", "No points yet."));
}

// ---------- stat card ----------

function statCard(f, { compact = false } = {}) {
  const card = el("div", "card");
  const head = el("div", "card-head");
  head.append(el("strong", "card-name", f.name), el("span", "card-from", f.from));
  card.append(head);
  const tags = el("div", "tags");
  for (const t of f.tags) tags.append(el("span", "tagpill", t));
  card.append(tags);
  if (compact) return card;
  const stats = el("div", "stats");
  for (const k of STATS) {
    const row = el("div", "stat");
    const bar = el("span", "bar");
    const fill = el("i");
    fill.style.width = `${f.stats[k] * 10}%`;
    bar.append(fill);
    row.append(el("span", "stat-k", STAT_NAMES[k]), bar, el("span", "stat-v", String(f.stats[k])));
    stats.append(row);
  }
  card.append(stats);
  card.append(el("p", "card-line good", `+ ${f.strength}`), el("p", "card-line bad", `- ${f.weakness}`));
  const mt = el("p", "card-match");
  if (f.beats.length) mt.append(el("span", null, `Counters ${f.beats.join(", ")}.`), document.createTextNode(" "));
  if (f.weak.length) mt.append(el("span", null, `Weak to ${f.weak.join(", ")}.`));
  card.append(mt, el("p", "card-move", `Signature: ${f.move}`));
  return card;
}

// ---------- setup ----------

const crewNames = () => state.players;

function renderSetup() {
  for (const c of $("modes").children) c.classList.toggle("on", c.dataset.mode === state.mode);
  $("crew-setup").hidden = state.mode !== "crew";
  $("quick-setup").hidden = state.mode !== "quick";
  const m = state.match;
  $("match-card").hidden = !m;
  $("rounds-field").hidden = !!m;
  if (m) {
    $("m-label").textContent = `Match: ${roundOf(m)}`;
    renderBoard($("m-board"), m);
  }
  if (!state.squadTouched) state.squad = defaultSquad(Math.max(2, crewNames().length));
  $("squad").textContent = String(state.squad);
  $("squad-down").disabled = state.squad <= 1;
  $("squad-up").disabled = state.squad >= MAX_SQUAD;
  // Until the roster outgrows the best-known set, both deals draw from everyone.
  $("deal-field").hidden = !state.roster || state.roster.list.length <= FAMOUS;
  for (const c of $("deal").children) c.classList.toggle("on", (c.dataset.deep === "1") === state.deep);
  $("deal-note").textContent = state.deep
    ? `Anyone from all ${state.roster ? state.roster.list.length.toLocaleString() : ""} fighters. Expect strangers.`
    : `Dealt from the ${FAMOUS} best-known fighters.`;
  $("rounds").textContent = String(state.rounds);
  $("rounds-down").disabled = state.rounds <= 1;
  $("rounds-up").disabled = state.rounds >= MAX_ROUNDS;
  $("rounds-note").textContent = state.rounds === 1 ? "One and done." : "Win the bracket for 1 point; win it without losing a fighter for 2.";
  const players = $("players");
  players.replaceChildren();
  for (const [i, name] of state.players.entries()) {
    const chip = el("button", "chip on", `${name}  x`);
    chip.setAttribute("aria-label", `Remove ${name}`);
    chip.addEventListener("click", () => { state.players.splice(i, 1); savePlayers(); renderSetup(); });
    players.append(chip);
  }
  if (!state.players.length) players.append(el("span", "sub", "Add at least two names."));
  const n = crewNames().length;
  $("rule-preview").textContent = n >= MIN_PLAYERS
    ? `${n} players draft ${state.squad} fighter${state.squad > 1 ? "s" : ""} each from a pool of ${Math.max(n * state.squad + 4, 10)}, snake order, then fight a bracket.`
    : "Crew Battle needs two to eight players.";
  $("start").disabled = !state.roster || n < MIN_PLAYERS || n > MAX_PLAYERS;
  $("start").textContent = m ? `Start ${roundOf(m).toLowerCase()}` : state.rounds > 1 ? `Start ${state.rounds} rounds` : "Deal the fighters";
  renderQuickPick("a");
  renderQuickPick("b");
  $("q-fight").disabled = !(state.quick.a && state.quick.b && state.quick.a !== state.quick.b);
}

function addPlayer() {
  const name = $("new-player").value.trim().slice(0, 20);
  if (!name) return;
  if (state.players.includes(name)) return toast(`${name} is already in.`);
  if (state.players.length >= MAX_PLAYERS) return toast("Eight players max.");
  state.players.push(name);
  savePlayers();
  $("new-player").value = "";
  renderSetup();
}

// ---------- quick fight pickers ----------

function renderQuickPick(side) {
  const box = $(`q${side}-card`);
  box.replaceChildren();
  const id = state.quick[side];
  if (id) box.append(statCard(fighter(id)));
}

function wireSearch(side) {
  const input = $(`q${side}`);
  const list = $(`q${side}-suggest`);
  const close = () => { list.hidden = true; };
  input.addEventListener("input", () => {
    const q = input.value.trim();
    if (!q) return close();
    const hits = search(state.roster.list, q).slice(0, 8);
    list.replaceChildren();
    if (!hits.length) list.append(el("div", "none", "No one by that name."));
    for (const f of hits) {
      const h = el("div", "hit");
      h.append(el("span", "hit-name", f.name), el("span", "hit-kind", f.from));
      h.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        state.quick[side] = f.id;
        input.value = f.name;
        close();
        renderSetup();
      });
      list.append(h);
    }
    list.hidden = false;
  });
  input.addEventListener("blur", () => setTimeout(close, 150));
}

function randomPair() {
  const ids = state.roster.list.map((f) => f.id);
  const a = ids[Math.floor(Math.random() * ids.length)];
  let b = a;
  while (b === a) b = ids[Math.floor(Math.random() * ids.length)];
  state.quick = { a, b };
  $("qa").value = fighter(a).name;
  $("qb").value = fighter(b).name;
  renderSetup();
}

// ---------- crew: deal and draft ----------

function startCrew() {
  const names = crewNames();
  if (names.length < MIN_PLAYERS) return showError("Add at least two players.");
  hideError();
  if (!state.match && state.rounds > 1) state.match = newMatch(state.rounds);
  saveMatch();
  state.replay = false;
  state.seed = newSeed();
  state.order = draftOrder(names, state.match ? state.match.played : 0);
  state.pool = dealPool(state.roster, names.length, state.squad, state.seed, state.deep);
  state.squads = state.order.map(() => []);
  state.pick = 0;
  state.open = null;
  history.replaceState(null, "", location.pathname);
  renderDraft();
  show("draft");
}

const totalPicks = () => state.order.length * state.squad;
const taken = () => new Set(state.squads.flat());

// The seat a player meets in the first round, or null for a bye.
function firstOpponent(seat) {
  const { pairs } = firstRound(state.order.length);
  for (const [s, t] of pairs) {
    if (s === seat) return t;
    if (t === seat) return s;
  }
  return null;
}

function renderBracketPreview(list) {
  list.replaceChildren();
  const { pairs, byes } = firstRound(state.order.length);
  for (const [s, t] of pairs) list.append(el("li", null, `${state.order[s]} vs ${state.order[t]}`));
  for (const s of byes) list.append(el("li", "bye", `${state.order[s]}: bye to the next round`));
}

function renderDraft() {
  const seat = snakeSeat(state.pick, state.order.length);
  const name = state.order[seat];
  const mine = state.squads[seat].length;
  const opp = firstOpponent(seat);
  $("d-label").textContent = `${state.match ? `${roundOf(state.match)} · ` : ""}Draft, pick ${state.pick + 1} of ${totalPicks()}`;
  $("d-player").textContent = `${name}, you're up`;
  $("d-rule").textContent = `Fighter ${mine + 1} of ${state.squad}. ${opp == null ? "You have a first-round bye." : `First up: ${state.order[opp]}.`} Fighters go in draft order.`;
  renderBracketPreview($("d-bracket"));

  const squads = $("d-squads");
  squads.replaceChildren();
  for (const [i, n] of state.order.entries()) {
    const li = el("li", i === seat ? "up" : null);
    li.append(el("strong", null, n));
    const picks = state.squads[i].map((id) => fighter(id).name);
    li.append(el("span", "sub", picks.length ? picks.join(" > ") : "No picks yet"));
    squads.append(li);
  }

  const pool = $("d-pool");
  pool.replaceChildren();
  const gone = taken();
  for (const id of state.pool) {
    const f = fighter(id);
    const li = el("li", gone.has(id) ? "pool-item gone" : "pool-item");
    const open = state.open === id && !gone.has(id);
    const btn = el("button", "pool-head");
    btn.append(statCard(f, { compact: !open }));
    if (gone.has(id)) {
      const owner = state.squads.findIndex((s) => s.includes(id));
      btn.append(el("span", "owner", state.order[owner]));
      btn.disabled = true;
    }
    btn.addEventListener("click", () => { state.open = open ? null : id; renderDraft(); });
    li.append(btn);
    if (open) {
      const take = el("button", "big slim", `Draft ${f.name}`);
      take.addEventListener("click", () => draftPick(id));
      li.append(take);
    }
    pool.append(li);
  }
}

function draftPick(id) {
  const seat = snakeSeat(state.pick, state.order.length);
  state.squads[seat].push(id);
  state.pick++;
  state.open = null;
  if (state.pick >= totalPicks()) return runRound();
  renderDraft();
  window.scrollTo({ top: 0 });
}

// ---------- the fight ----------

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const play = { skipBout: false, skipBattle: false, waiter: null };

function waitForNext(label) {
  $("next").textContent = label;
  $("next").hidden = false;
  $("f-controls").hidden = true;
  return new Promise((resolve) => { play.waiter = resolve; });
}

function setCorner(i, f, hp, team, left) {
  const c = $(`c${i}`);
  c.querySelector(".c-team").textContent = team;
  c.querySelector(".c-name").textContent = f.name;
  const max = maxHp(f);
  const bar = c.querySelector(".hpbar i");
  bar.style.width = `${(100 * hp) / max}%`;
  bar.classList.toggle("low", hp / max < 0.3);
  c.querySelector(".c-hp").textContent = `${hp} / ${max} HP`;
  c.querySelector(".c-left").textContent = left;
  c.classList.toggle("down", hp === 0);
}

function log(text, cls) {
  const list = $("f-log");
  list.append(el("li", cls, text));
  list.scrollTop = list.scrollHeight;
}

const leftText = (n) => (n > 0 ? `${n} more behind` : "Last fighter");

// Plays one bout on screen. teams: [name, name]; rest: fighters still waiting per side.
async function showBout(bout, teams, rest) {
  const a = fighter(bout.a);
  const b = fighter(bout.b);
  setCorner(0, a, bout.start[0], teams[0], leftText(rest[0]));
  setCorner(1, b, bout.start[1], teams[1], leftText(rest[1]));
  log(`${a.name} vs ${b.name}`, "bout");
  for (const c of callouts(a, b)) log(c, "callout");
  for (const ev of bout.events) {
    if (!play.skipBout && !play.skipBattle) await sleep(TICK);
    setCorner(0, a, ev.hp[0], teams[0], leftText(rest[0]));
    setCorner(1, b, ev.hp[1], teams[1], leftText(rest[1]));
    if (!play.skipBattle && (ev.kind !== "hit" || !play.skipBout)) log(eventLine(ev, a, b), ev.kind);
  }
  const w = bout.winner === 0 ? a : b;
  const l = bout.winner === 0 ? b : a;
  log(bout.ko ? `KO! ${w.name} beats ${l.name}.` : `Time! ${w.name} wins on HP.`, "ko");
  const p = odds(a, b, bout.start[0], bout.start[1]);
  const wp = bout.winner === 0 ? p : 1 - p;
  $("f-odds").textContent = wp < 0.35 ? `Upset! The sim had ${w.name} at ${pct(wp)}.` : `The sim had ${w.name} at ${pct(wp)}.`;
  $("f-odds").hidden = false;
  play.skipBout = false;
  if (!play.skipBattle) await sleep(TICK * 2);
}

async function showBattle(battle, names, label) {
  $("f-log").replaceChildren();
  $("f-odds").hidden = true;
  $("f-label").textContent = label;
  $("f-title").textContent = `${names[0]} vs ${names[1]}`;
  $("next").hidden = true;
  $("f-controls").hidden = false;
  play.skipBattle = false;
  play.skipBout = false;
  const sizes = [battle.squadSizes[0], battle.squadSizes[1]];
  const out = [0, 0];
  for (const bout of battle.bouts) {
    const at = [out[0], out[1]];
    await showBout(bout, names, [sizes[0] - at[0] - 1, sizes[1] - at[1] - 1]);
    out[1 - bout.winner]++;
  }
  const w = battle.winner;
  if (sizes[0] > 1 || sizes[1] > 1) log(`${names[w]} wins the battle with ${sizes[w] - battle.lost[w]} fighter${sizes[w] - battle.lost[w] === 1 ? "" : "s"} standing.`, "ko");
}

async function runRound(seed = state.seed) {
  const players = state.order.map((name, i) => ({ name, squad: state.squads[i] }));
  const result = playRound(state.roster, players, seed);
  show("fight");
  $("verdict").hidden = true;
  for (const [i, b] of result.battles.entries()) {
    const names = b.seats.map((s) => players[s].name);
    b.squadSizes = b.seats.map((s) => players[s].squad.length);
    const stage = stageName(b.stage, result.stages);
    const label = `${state.match ? `${roundOf(state.match)} · ` : ""}${stage}${result.battles.filter((x) => x.stage === b.stage).length > 1 ? ` ${result.battles.filter((x, j) => x.stage === b.stage && j <= i).length}` : ""}`;
    await showBattle(b, names, label);
    if (i < result.battles.length - 1) await waitForNext("Next battle");
  }
  finishRound(players, result);
}

function finishRound(players, result) {
  $("f-controls").hidden = true;
  $("next").hidden = true;
  const champ = players[result.champion];
  const recap = $("w-recap");
  recap.replaceChildren();
  for (const b of result.battles) {
    const [s, t] = b.seats;
    recap.append(el("li", null, `${stageName(b.stage, result.stages)}: ${players[b.winner === 0 ? s : t].name} beat ${players[b.winner === 0 ? t : s].name}`));
  }
  $("w-label").textContent = state.replay ? "Replayed from a link" : "Champion";
  $("w-name").textContent = champ.name;
  $("w-line").textContent = `${champ.squad.map((id) => fighter(id).name).join(", ")}. ${result.flawless ? "Flawless: never lost a fighter." : line(WIN_LINES)}`;
  const board = $("w-board");
  if (state.match && !state.replay) {
    state.match = recordRound(state.match, players, result);
    renderBoard(board, state.match, state.match.last);
    board.hidden = false;
    if (matchOver(state.match)) {
      const { leaders } = matchTable(state.match);
      $("w-label").textContent = leaders.length > 1 ? "Match tied" : "Match champion";
      $("w-name").textContent = leaders.join(" and ");
      $("w-line").textContent = `Round ${state.match.played} went to ${champ.name}${result.flawless ? ", flawless" : ""}.`;
      state.match = null;
      $("again").textContent = "New match";
    } else {
      $("again").textContent = `Start ${roundOf(state.match).toLowerCase()}`;
    }
    saveMatch();
  } else {
    board.hidden = true;
    $("again").textContent = state.replay ? "Play your own" : "New round";
  }
  state.lastResults = encodeResults({ seed: state.seed, players });
  if (!state.replay) history.replaceState(null, "", `?${state.lastResults}`);
  $("send").textContent = "Send the results";
  $("verdict").hidden = false;
  $("verdict").scrollIntoView({ behavior: "smooth", block: "start" });
}

// ---------- quick fight ----------

async function runQuick(a, b, seed) {
  state.quick = { a, b };
  state.seed = seed;
  history.replaceState(null, "", `?${encodeQuick({ a, b, seed })}`);
  show("fight");
  $("verdict").hidden = true;
  const r = fight(fighter(a), fighter(b), seed);
  const battle = { bouts: [{ a, b, start: [maxHp(fighter(a)), maxHp(fighter(b))], ...r }], winner: r.winner, lost: [r.winner === 0 ? 0 : 1, r.winner === 1 ? 0 : 1], squadSizes: [1, 1] };
  await showBattle(battle, ["Fighter 1", "Fighter 2"], "Quick Fight");
  $("f-title").textContent = `${fighter(a).name} vs ${fighter(b).name}`;
  $("f-controls").hidden = true;
  const w = fighter(r.winner === 0 ? a : b);
  $("w-label").textContent = "Winner";
  $("w-name").textContent = w.name;
  const e = edge(fighter(a), fighter(b)) - edge(fighter(b), fighter(a));
  $("w-line").textContent = e === 0 ? "No type advantage either way: straight stats and dice." : `Matchup edge to ${fighter(e > 0 ? a : b).name}.`;
  $("w-recap").replaceChildren();
  $("w-board").hidden = true;
  $("again").textContent = "Rematch";
  $("send").textContent = "Send this fight";
  state.lastResults = encodeQuick({ a, b, seed });
  $("verdict").hidden = false;
}

// ---------- share ----------

async function share() {
  const url = `${location.origin}${location.pathname}?${state.lastResults}`;
  const text = state.mode === "quick"
    ? `Battle Sim: ${fighter(state.quick.a).name} vs ${fighter(state.quick.b).name}. Watch who wins.`
    : `Battle Sim: ${$("w-name").textContent} won the bracket. Watch the replay.`;
  if (navigator.share) {
    try { await navigator.share({ title: "Battle Sim", text, url }); } catch { /* cancelled */ }
    return;
  }
  try {
    await navigator.clipboard.writeText(`${text} ${url}`);
    toast("Link copied. Paste it in the group text.");
  } catch {
    toast("Couldn't copy. Long-press the address bar instead.");
  }
}

function again() {
  const wasReplay = state.replay;
  state.replay = false;
  if (state.mode === "quick") return runQuick(state.quick.a, state.quick.b, newSeed());
  if (wasReplay) { history.replaceState(null, "", location.pathname); renderSetup(); return show("setup"); }
  history.replaceState(null, "", location.pathname);
  renderSetup();
  show("setup");
  if (state.match) startCrew();
}

// ---------- boot ----------

function wire() {
  for (const c of $("modes").children) c.addEventListener("click", () => { state.mode = c.dataset.mode; hideError(); renderSetup(); });
  for (const c of $("deal").children) c.addEventListener("click", () => { state.deep = c.dataset.deep === "1"; renderSetup(); });
  $("add-player").addEventListener("click", addPlayer);
  $("new-player").addEventListener("keydown", (e) => { if (e.key === "Enter") addPlayer(); });
  $("squad-down").addEventListener("click", () => { state.squad--; state.squadTouched = true; renderSetup(); });
  $("squad-up").addEventListener("click", () => { state.squad++; state.squadTouched = true; renderSetup(); });
  $("rounds-down").addEventListener("click", () => { state.rounds--; renderSetup(); });
  $("rounds-up").addEventListener("click", () => { state.rounds++; renderSetup(); });
  $("end-match").addEventListener("click", () => { state.match = null; saveMatch(); renderSetup(); });
  $("start").addEventListener("click", startCrew);
  $("q-random").addEventListener("click", randomPair);
  $("q-fight").addEventListener("click", () => { state.replay = false; runQuick(state.quick.a, state.quick.b, newSeed()); });
  $("skip").addEventListener("click", () => { play.skipBout = true; });
  $("sim-rest").addEventListener("click", () => { play.skipBattle = true; });
  $("next").addEventListener("click", () => { const w = play.waiter; play.waiter = null; if (w) w(); });
  $("again").addEventListener("click", again);
  $("send").addEventListener("click", share);
  $("back").addEventListener("click", () => { state.replay = false; history.replaceState(null, "", location.pathname); renderSetup(); show("setup"); });
  wireSearch("a");
  wireSearch("b");
}

async function boot() {
  wire();
  renderSetup();
  try {
    const res = await fetch("battle-roster.json");
    state.roster = buildRoster(await res.json());
  } catch {
    showError("Couldn't load the roster. Check the connection and reload.");
    return;
  }
  $("roster-note").textContent = `${state.roster.list.length} fighters.`;
  renderSetup();
  const q = location.search.slice(1);
  if (!q) return;
  const quick = decodeQuick(q, state.roster);
  const res = quick ?? decodeResults(q, state.roster);
  if (res && res.stale) return showError("This link is from an older version of the sim, so it can't replay the same fight. Start a new one.");
  if (!res) return showError("That link didn't make sense. Start a new fight.");
  state.replay = true;
  if (quick) {
    state.mode = "quick";
    renderSetup();
    return runQuick(res.a, res.b, res.seed);
  }
  state.mode = "crew";
  state.seed = res.seed;
  state.order = res.players.map((p) => p.name);
  state.squads = res.players.map((p) => p.squad);
  state.squad = res.players[0].squad.length;
  runRound(res.seed);
}

boot();
