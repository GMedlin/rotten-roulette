// Cap Clash UI. Logic lives in capclash-game.js; effects and wallets in the shared fx.js and chips.js.
// Results first: the night and the chip settlement are computed and committed when the last
// lineup locks; the broadcast only reveals them.

import {
  NIGHT_VERSION, SLOTS, ELIGIBLE, SLOT_HINT, CAP, ERAS, DEEP_ERAS, DEFAULT_ERA, FEES, DEFAULT_FEE, MAX_ENTRANTS,
  CHECKPOINTS, PER_QUARTER, eraLabel, buildSlate, emptyLineup, picked, spent, capLeft, openSlots, lineupDone,
  blocked, place, remove, playNight, pot, payouts, payoutRule, settleId, encodeLink, decodeLink, checkLink,
  dollars, newSeed,
} from "./capclash-game.js";
import { createWallets, foldName } from "./chips.js";
import * as fx from "./fx.js";

const $ = (id) => document.getElementById(id);
const PLAYERS_KEY = "rr.players";
const NIGHT_KEY = "rr.capclash.night";
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage blocked */ } },
  del(k) { try { localStorage.removeItem(k); } catch { /* storage blocked */ } },
};
const wallets = createWallets({ storage: safeStorage() });

const state = {
  data: null, era: DEFAULT_ERA, deep: false, fee: DEFAULT_FEE, players: loadPlayers(), seed: null, fromLink: false,
  slate: null, entries: [], turn: 0, lineup: null, active: null, posf: "All", sort: "salary", search: "",
  night: null, actualFee: 0, replay: false, shown: -1, playing: false,
};

function safeStorage() {
  try { localStorage.setItem("rr.probe", "1"); localStorage.removeItem("rr.probe"); return localStorage; } catch {
    const m = new Map();
    return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) };
  }
}
function loadPlayers() {
  const p = store.get(PLAYERS_KEY);
  return Array.isArray(p) && p.every((x) => typeof x === "string") ? p.slice(0, MAX_ENTRANTS) : [];
}
const savePlayers = () => store.set(PLAYERS_KEY, state.players);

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
  toast.timer = setTimeout(() => { t.hidden = true; }, 2400);
}
const SECTIONS = ["setup", "slate", "build", "handoff", "ready", "broadcast"];
function show(id) {
  for (const s of SECTIONS) $(s).hidden = s !== id;
  document.body.classList.toggle("cc-playing", id === "build" || id === "broadcast");
  window.scrollTo({ top: 0 });
}
const chipsText = (n) => `${n.toLocaleString("en-US")} chip${n === 1 ? "" : "s"}`;
const fpText = (n) => n.toFixed(2);
const lastName = (n) => n.split(" ").slice(1).join(" ") || n;

// ---------- setup ----------

function eraList() { return state.deep ? [...DEEP_ERAS, ...ERAS] : ERAS; }

function renderSetup() {
  const eras = $("eras");
  eras.replaceChildren();
  for (const e of eraList()) {
    const b = el("button", `chip${e === state.era ? " on" : ""}`, eraLabel(e));
    b.type = "button";
    b.disabled = state.fromLink;
    b.addEventListener("click", () => { state.era = e; renderSetup(); });
    eras.append(b);
  }
  $("deep").checked = state.deep;
  $("deep").disabled = state.fromLink;

  const players = $("players");
  players.replaceChildren();
  for (const [i, name] of state.players.entries()) {
    const chip = el("button", "chip on");
    chip.type = "button";
    chip.append(`${name} `, el("span", "cc-bal", `${wallets.balance(name).toLocaleString("en-US")}`), "  x");
    chip.setAttribute("aria-label", `Remove ${name}`);
    chip.addEventListener("click", () => { state.players.splice(i, 1); savePlayers(); renderSetup(); });
    players.append(chip);
  }
  if (!state.players.length) players.append(el("span", "sub", "Add at least one name. Each name has its own play-chip wallet on this phone."));

  const fees = $("fees");
  fees.replaceChildren();
  for (const f of FEES) {
    const b = el("button", `chip${f === state.fee ? " on" : ""}`, f ? `${f}` : "Free");
    b.type = "button";
    b.addEventListener("click", () => { state.fee = f; renderSetup(); });
    fees.append(b);
  }
  const n = state.players.length;
  const fee = n ? wallets.affordableFee(state.players, state.fee) : state.fee;
  $("pot-line").replaceChildren("Entry ", el("b", null, chipsText(fee)), "  /  Pot ", el("b", null, chipsText(pot(fee, n))));
  $("fee-note").textContent = `${fee < state.fee ? `Capped at ${chipsText(fee)}: no one stakes more than the poorest entrant holds. ` : ""}${payoutRule(n)} Play chips are your score across games; the salary cap is a separate, fictional budget.`;
  $("spin").disabled = !state.data || !n;
  $("spin").textContent = !state.data ? "Loading the rosters..." : n ? "Spin the slate" : "Add a name to play";
}

function addPlayer() {
  const name = $("new-player").value.trim().slice(0, 20);
  if (!name) return;
  if (name.includes("~")) return toast("Names can't contain ~.");
  if (state.players.some((p) => foldName(p) === foldName(name))) return toast(`${name} is already in.`);
  if (state.players.length >= MAX_ENTRANTS) return toast(`${MAX_ENTRANTS} players max.`);
  state.players.push(name);
  savePlayers();
  $("new-player").value = "";
  renderSetup();
}

function spinSlate() {
  if (!state.fromLink || state.seed == null) state.seed = newSeed();
  try {
    state.slate = buildSlate(state.data, state.seed, state.era);
  } catch (e) {
    $("error").hidden = false;
    $("error").textContent = e.message;
    return;
  }
  state.entries = [];
  state.turn = 0;
  history.replaceState(null, "", `?${encodeLink({ seed: state.seed, era: state.era, built: state.data.built })}`);
  $("slate-era").textContent = `${eraLabel(state.era)} slate`;
  const ol = $("slate-teams");
  ol.replaceChildren(...state.slate.teams.map((t) => el("li", null, t.label)));
  $("slate-go").textContent = state.players.length > 1 ? `${state.players[0]} drafts first` : "Build my lineup";
  show("slate");
  fx.sound.play("whoosh");
}

async function share(query, text) {
  const url = `${location.origin}${location.pathname}?${query}`;
  if (navigator.share) {
    try { await navigator.share({ title: "Cap Clash", text, url }); } catch { /* cancelled */ }
    return;
  }
  try {
    await navigator.clipboard.writeText(`${text} ${url}`);
    toast("Link copied. Paste it in the group text.");
  } catch { toast(url); }
}

// ---------- builder ----------

function firstOpen(lineup) {
  return openSlots(lineup)[0] ?? null;
}

function beginTurn() {
  state.lineup = emptyLineup();
  state.active = "PG";
  state.posf = "All";
  state.search = "";
  $("search").value = "";
  show("build");
  renderBuild();
}

function eligibleFilter(slot) {
  const pos = { All: null, G: ["PG", "SG"], F: ["SF", "PF"], C: ["C"] }[state.posf];
  return (p) => (!slot || ELIGIBLE[slot].includes(p.pos)) && (!pos || pos.includes(p.pos));
}

function renderBuild(bump = false) {
  const { slate, lineup } = state;
  const name = state.players[state.turn];
  $("b-player").textContent = name;
  $("b-turn").textContent = `${state.turn + 1} / ${state.players.length}`;
  const left = capLeft(slate, lineup);
  const open = openSlots(lineup).length;
  $("b-cap").textContent = dollars(left);
  $("b-cap").classList.toggle("over", left < 0);
  $("b-avg").textContent = open ? dollars(Math.floor(left / open)) : "-";
  $("b-bar").style.transform = `scaleX(${Math.max(0, Math.min(1, spent(slate, lineup) / CAP))})`;
  $("b-filled").textContent = `${SLOTS.length - open}/${SLOTS.length} filled`;
  if (bump) for (const id of ["b-cap", "b-avg"]) { $(id).classList.remove("fx-pop"); void $(id).offsetWidth; $(id).classList.add("fx-pop"); }

  const slots = $("slots");
  slots.replaceChildren();
  for (const s of SLOTS) {
    const i = lineup[s];
    const b = el("button", `cc-slot${i != null ? " filled" : ""}${s === state.active ? " active" : ""}`);
    b.type = "button";
    b.dataset.slot = s;
    b.append(el("b", null, s), el("small", null, i != null ? lastName(slate.players[i].name) : "+ open"));
    b.setAttribute("aria-label", i != null ? `${s}: ${slate.players[i].name}. Tap to inspect or remove.` : `${s} slot, open`);
    if (bump && s === state.bumped) b.classList.add("fx-pop");
    b.addEventListener("click", () => {
      if (lineup[s] != null) return openSheet(s);
      state.active = s;
      renderBuild();
    });
    slots.append(b);
  }

  const posf = $("posf");
  posf.replaceChildren();
  for (const f of ["All", "G", "F", "C"]) {
    const b = el("button", `chip${f === state.posf ? " on" : ""}`, f);
    b.type = "button";
    b.addEventListener("click", () => { state.posf = f; renderBuild(); });
    posf.append(b);
  }
  $("slot-hint").textContent = state.active ? `${state.active} slot - ${SLOT_HINT[state.active]}` : "Lineup full - lock it in";
  renderList();
  $("open-sheet").textContent = `My lineup - ${SLOTS.length - open}`;
  $("lock").disabled = !lineupDone(lineup) || left < 0;
}

// Fantasy points per game stay hidden until tip-off: with them showing, sorting by value
// would expose the mispricing and the skill would vanish. Salary and games are the clues.
function sorter() {
  if (state.sort === "cheap") return (a, b) => a.salary - b.salary || a.idx - b.idx;
  if (state.sort === "name") return (a, b) => a.name.localeCompare(b.name) || a.idx - b.idx;
  return (a, b) => b.salary - a.salary || a.idx - b.idx;
}
const gamesText = (p) => `${p.games} games`;

function renderList() {
  const { slate, lineup, active } = state;
  const list = $("list");
  list.replaceChildren();
  if (!active) {
    list.append(el("li", "cc-empty", "All eight slots are filled. Check the lineup, then lock it."));
    return;
  }
  const q = foldName(state.search);
  const rows = slate.players.filter(eligibleFilter(active)).filter((p) => !q || foldName(p.name).includes(q)).sort(sorter());
  if (!rows.length) {
    list.append(el("li", "cc-empty", q ? `No one matches "${state.search}".` : `No ${state.posf} fits the ${active} slot. Pick another filter or slot.`));
    return;
  }
  for (const p of rows) {
    const why = blocked(slate, lineup, active, p);
    const li = el("li", `cc-row${why ? " off" : ""}`);
    const who = el("div", "cc-who");
    who.append(el("strong", null, p.name), el("span", null, p.label));
    if (why) who.append(el("span", "why", why));
    const money = el("div", "cc-money");
    money.append(el("strong", null, dollars(p.salary)), el("span", null, gamesText(p)));
    const add = el("button", "cc-add", "+");
    add.type = "button";
    add.disabled = !!why;
    add.setAttribute("aria-label", `Add ${p.name} at ${active} for ${dollars(p.salary)}`);
    add.addEventListener("click", () => addToLineup(p.idx));
    li.append(el("span", "cc-pos", p.pos), who, money, add);
    list.append(li);
  }
}

function addToLineup(idx) {
  const slot = state.active;
  try {
    state.lineup = place(state.slate, state.lineup, slot, idx);
  } catch (e) { toast(e.message); return; }
  fx.sound.play("lock");
  state.bumped = slot;
  state.active = firstOpen(state.lineup);
  state.posf = "All";
  renderBuild(true);
}

function openSheet(focusSlot = null) {
  const { slate, lineup } = state;
  const ul = $("sheet-list");
  ul.replaceChildren();
  for (const s of SLOTS) {
    const li = el("li");
    const i = lineup[s];
    li.append(el("span", "cc-pos", s));
    if (i == null) {
      li.append(el("span", "open", "Open"), el("span"), el("span"));
    } else {
      const p = slate.players[i];
      const who = el("div", "cc-who");
      who.append(el("strong", null, p.name), el("span", null, `${p.pos} - ${p.label}`));
      const money = el("div", "cc-money");
      money.append(el("strong", null, dollars(p.salary)), el("span", null, gamesText(p)));
      const rm = el("button", "ghost small", "Remove");
      rm.type = "button";
      rm.setAttribute("aria-label", `Remove ${p.name} from ${s}`);
      rm.addEventListener("click", () => {
        state.lineup = remove(state.lineup, s);
        state.active = s;
        fx.sound.play("whoosh");
        renderBuild();
        openSheet();
      });
      li.append(who, money, rm);
      if (s === focusSlot) li.classList.add("fx-pop");
    }
    ul.append(li);
  }
  $("sheet-title").textContent = `${state.players[state.turn]} - ${dollars(spent(slate, lineup))} of ${dollars(CAP)}`;
  if (!$("sheet").open) $("sheet").showModal();
}

function lockLineup() {
  if (!state.lineup || !lineupDone(state.lineup) || capLeft(state.slate, state.lineup) < 0) return;
  const name = state.players[state.turn];
  state.entries.push({ name, lineup: state.lineup });
  fx.sound.play("lock");
  // Clear the private picks out of the DOM before the phone changes hands.
  state.lineup = null;
  for (const id of ["list", "slots", "sheet-list"]) $(id).replaceChildren();
  if ($("sheet").open) $("sheet").close();
  state.turn += 1;
  if (state.turn < state.players.length) {
    const next = state.players[state.turn];
    $("h-next").textContent = next;
    $("h-locked").textContent = `${name}'s lineup is locked.`;
    $("h-ready").textContent = `I'm ${next}. Show me.`;
    show("handoff");
    return;
  }
  lockNight();
}

// ---------- the night: computed and settled at lock ----------

function lockNight() {
  const names = state.entries.map((e) => e.name);
  const fee = wallets.affordableFee(names, state.fee);
  const saved = {
    seed: state.seed, era: state.era, built: state.data.built, v: NIGHT_VERSION, fee,
    entries: state.entries.map((e) => ({ name: e.name, idx: SLOTS.map((s) => e.lineup[s]) })),
  };
  store.set(NIGHT_KEY, saved);
  resumeNight(saved);
}

function settle() {
  const names = state.entries.map((e) => e.name);
  const out = payouts(state.actualFee, state.night.final);
  wallets.settleOnce(settleId(state.seed, state.entries), () => {
    for (const n of names) wallets.stake(n, state.actualFee, "Cap Clash entry");
    names.forEach((n, i) => wallets.payout(n, out[i], "Cap Clash winnings"));
  });
  state.payouts = out;
}

// A saved night (fresh lock, or a reload after lock). Settling again is a no-op.
function resumeNight(saved) {
  state.seed = saved.seed;
  state.era = saved.era;
  state.slate = buildSlate(state.data, saved.seed, saved.era);
  state.entries = checkLink(state.slate, saved.entries.map((e) => ({ name: e.name, idx: e.idx })));
  if (!state.entries) { store.del(NIGHT_KEY); return false; }
  state.actualFee = saved.fee;
  state.replay = false;
  state.night = playNight(state.slate, state.entries);
  settle();
  showReady();
  return true;
}

function showReady() {
  const n = state.entries.length;
  const total = state.replay ? 0 : pot(state.actualFee, n);
  $("r-pot").textContent = state.replay ? "Replay" : chipsText(total);
  $("r-replay").hidden = !state.replay;
  $("r-replay").textContent = "A night someone sent you. Same slate, same lineups, same result. No chips change hands.";
  const shares = n >= 4 ? [60, 30, 10] : [100];
  const amounts = state.replay ? [] : payoutsPreview(total, shares);
  $("r-rule").textContent = state.replay ? "Watch it back." : total
    ? `${payoutRule(n)}${n >= 4 ? ` ${amounts.map((a, i) => `${["1st", "2nd", "3rd"][i]} ${a}`).join(", ")}.` : ""}`
    : "Free entry: bragging rights only.";
  $("r-entrants").replaceChildren(...state.entries.map((e) => el("li", null, e.name)));
  show("ready");
}

function payoutsPreview(total, shares) {
  const a = shares.map((s) => Math.floor((total * s) / 100));
  a[a.length - 1] += total - a.reduce((x, y) => x + y, 0);
  return a;
}

// ---------- the broadcast ----------

let gate = null; // resolves when playback may continue (page visible, box scores closed)
function paused() { return document.hidden || $("box").open; }
function waitUnpaused() {
  if (fx.isSkipping() || !paused()) return Promise.resolve();
  return new Promise((r) => { gate = r; });
}
function maybeResume() { if (gate && !paused()) { const g = gate; gate = null; g(); } }

function renderSegs(c) {
  const segs = $("segs");
  if (!segs.children.length) {
    for (let q = 0; q < CHECKPOINTS / PER_QUARTER; q++) {
      const span = el("span");
      for (let i = 0; i < PER_QUARTER; i++) span.append(el("i"));
      segs.append(span);
    }
  }
  [...segs.querySelectorAll("i")].forEach((i, k) => i.classList.toggle("on", k <= c));
}

function boardRow(id) {
  const li = el("li");
  li.dataset.id = String(id);
  li.append(el("span", "cc-rank", "-"), el("span", "cc-move", "-"), el("span", "cc-name", state.entries[id].name), el("span", "cc-fp", "0.00"));
  return li;
}

let anims = [];
function cancelAnims() { for (const a of anims) { try { a.cancel(); } catch { /* done */ } } anims = []; }

// FLIP: measure, move the existing nodes, animate the difference with transforms.
function reorderBoard(order) {
  const list = $("lb");
  const nodes = new Map([...list.children].map((n) => [n.dataset.id, n]));
  const before = new Map([...nodes].map(([id, n]) => [id, n.getBoundingClientRect().top]));
  list.replaceChildren(...order.map((id) => nodes.get(String(id))));
  cancelAnims();
  if (fx.reducedMotion() || fx.isSkipping()) return;
  for (const n of list.children) {
    const dy = before.get(n.dataset.id) - n.getBoundingClientRect().top;
    n.classList.toggle("up", dy > 0);
    if (dy) anims.push(n.animate([{ transform: `translateY(${dy}px)` }, { transform: "translateY(0)" }], { duration: 300 / fx.getSpeed(), easing: "cubic-bezier(.16,1,.3,1)" }));
  }
}

function paintRanks(snap) {
  for (const n of $("lb").children) {
    const id = Number(n.dataset.id);
    const r = snap.rank[id];
    n.querySelector(".cc-rank").textContent = String(r);
    const mv = n.querySelector(".cc-move");
    const d = snap.prevRank ? snap.prevRank[id] - r : 0;
    mv.textContent = d > 0 ? `↑${d}` : d < 0 ? `↓${-d}` : "-";
    mv.className = `cc-move${d > 0 ? " up" : d < 0 ? " down" : ""}`;
    n.classList.toggle("lead", r === 1 && snap.totals[id] > 0);
  }
}

function paintClock(snap) {
  $("q").textContent = `Q${snap.quarter}`;
  $("clock").textContent = snap.clock;
  renderSegs(snap.c);
}

function paintTicker(snap) {
  const t = $("ticker");
  t.replaceChildren();
  t.classList.remove("fx-pop");
  if (snap.play) {
    const p = snap.play;
    t.append(el("span", "label", "Biggest play"));
    const row = el("div", "cc-tk-row");
    row.append(el("strong", null, p.name), el("b", null, `+${fpText(p.gain)}`));
    t.append(row, el("p", "cc-tk-line", `${p.pts} PTS - ${p.reb} REB - ${p.ast} AST - ${p.owners.map((i) => state.entries[i].name).join(", ")}`));
  } else {
    t.append(el("span", "label", "Quiet stretch"), el("p", "cc-tk-line", "No one on the board scored."));
  }
  if (snap.leadChange != null) t.append(el("p", "cc-tk-head", `${state.entries[snap.leadChange].name} takes the lead`));
  if (!fx.reducedMotion()) { void t.offsetWidth; t.classList.add("fx-pop"); }
}

async function rollScores(snap, prev) {
  const rows = [...$("lb").children];
  let first = true;
  await Promise.all(rows.map((n) => {
    const id = Number(n.dataset.id);
    const to = snap.totals[id];
    const from = prev ? prev.totals[id] : 0;
    const cell = n.querySelector(".cc-fp");
    if (to === from) { cell.textContent = fpText(to); return null; }
    cell.classList.add("bump");
    setTimeout(() => cell.classList.remove("bump"), 500);
    const tick = first;
    first = false;
    if (fx.reducedMotion()) { cell.classList.remove("fx-reduced-fade"); void cell.offsetWidth; cell.classList.add("fx-reduced-fade"); }
    return fx.countUp(cell, Math.round(to * 4), { from: Math.round(from * 4), ms: 300, format: (v) => fpText(v / 4), tick });
  }));
}

function renderSnapshot(snap) {
  const rows = new Map([...$("lb").children].map((n) => [Number(n.dataset.id), n]));
  for (const [id, n] of rows) n.querySelector(".cc-fp").textContent = fpText(snap.totals[id]);
  reorderBoard(snap.order);
  paintRanks(snap);
  paintClock(snap);
  paintTicker(snap);
}

const BREAK = { 3: 800, 7: 1600, 11: 800 };

async function tipOff() {
  const { night } = state;
  state.playing = true;
  state.shown = -1;
  fx.endSkip();
  cancelAnims();
  $("final").hidden = true;
  $("skip").hidden = false;
  $("live").textContent = "Sim live";
  $("live").classList.remove("done");
  $("speed").textContent = `${fx.getSpeed()}x`;
  $("b-pot").textContent = state.replay ? "Replay" : `Pot ${pot(state.actualFee, state.entries.length)}`;
  $("lb").replaceChildren(...state.entries.map((_, i) => boardRow(i)));
  $("q").textContent = "Q1";
  $("clock").textContent = "12:00";
  $("segs").replaceChildren();
  renderSegs(-1);
  $("ticker").replaceChildren(el("span", "label", "Tip-off"), el("p", "cc-tk-line", `${state.entries.length} lineup${state.entries.length > 1 ? "s" : ""}, one simulated night. Here we go.`));
  show("broadcast");
  fx.sound.play("whoosh");
  await fx.wait(900);
  for (let c = 0; c < CHECKPOINTS && !fx.isSkipping(); c++) {
    await waitUnpaused();
    if (fx.isSkipping()) break;
    const snap = night.snapshots[c];
    const prev = c ? night.snapshots[c - 1] : null;
    paintClock(snap);
    await rollScores(snap, prev);
    state.shown = c;
    reorderBoard(snap.order);
    paintRanks(snap);
    await fx.wait(300);
    paintTicker(snap);
    if (snap.leadChange != null && c > 0) {
      fx.sound.play("coin");
      const lead = $("lb").querySelector(`[data-id="${snap.leadChange}"]`);
      if (lead && !fx.reducedMotion()) { lead.classList.remove("cc-pulse"); void lead.offsetWidth; lead.classList.add("cc-pulse"); }
    }
    await fx.wait(350);
    await fx.wait(150);
    if (BREAK[c]) {
      if (c === 7) $("q").textContent = "";
      $("clock").textContent = c === 7 ? "HALFTIME" : "END";
      await fx.wait(BREAK[c]);
    }
    if (c === CHECKPOINTS - 1) await fx.wait(900);
  }
  finish();
}

function skipToEnd() {
  if (!state.playing) return;
  fx.skip();
  cancelAnims();
}

// The authoritative end state, rendered once whether the broadcast played out or was skipped.
async function finish() {
  const { night } = state;
  const last = night.snapshots[CHECKPOINTS - 1];
  fx.skip(); // resolve any straggling waits from the loop
  fx.endSkip();
  state.playing = false;
  state.shown = CHECKPOINTS - 1;
  renderSnapshot(last);
  for (const n of $("lb").children) n.querySelector(".cc-move").textContent = "";
  $("q").textContent = "";
  $("clock").textContent = "FINAL";
  $("live").textContent = "Final";
  $("live").classList.add("done");
  $("skip").hidden = true;

  const fin = night.final;
  const champs = fin.filter((r) => r.rank === 1);
  $("f-champ").textContent = champs.map((r) => r.name).join(" & ");
  const second = fin.find((r) => r.rank > 1);
  $("f-margin").textContent = fin.length === 1 ? `${fpText(fin[0].total)} fantasy points on the night.`
    : champs.length > 1 ? `Dead even at ${fpText(champs[0].total)}. They split it.`
      : `${fpText(champs[0].total)} FP - wins by ${fpText(champs[0].total - second.total)} over ${second.name}.`;
  const ul = $("f-chips");
  ul.replaceChildren();
  const counts = [];
  if (!state.replay && state.actualFee > 0) {
    for (const r of fin) {
      const name = state.entries[r.id].name;
      const net = state.payouts[r.id] - state.actualFee;
      const bal = wallets.balance(name);
      const li = el("li");
      const balEl = el("span", "bal", (bal - net).toLocaleString("en-US"));
      li.append(el("strong", null, `${r.rank}. ${name}`), el("span", `net${net > 0 ? " plus" : ""}`, `${net > 0 ? "+" : ""}${net}`), balEl);
      ul.append(li);
      counts.push([balEl, bal - net, bal]);
    }
    $("f-note").textContent = `${chipsText(state.actualFee)} entry, ${chipsText(pot(state.actualFee, fin.length))} pot. ${payoutRule(fin.length)} Balances are play chips with no cash value.`;
  } else {
    for (const r of fin) {
      const li = el("li");
      li.append(el("strong", null, `${r.rank}. ${state.entries[r.id].name}`), el("span", "net", ""), el("span", "bal", fpText(r.total)));
      ul.append(li);
    }
    $("f-note").textContent = state.replay ? "Replay of a shared night. No chips change hands." : "Free entry: no chips moved.";
  }
  $("final").hidden = false;
  if (!state.replay) {
    store.del(NIGHT_KEY);
    // From here a reload is a replay of this night, which never pays.
    history.replaceState(null, "", `?${nightQuery()}`);
    state.replay = true;
    state.wasLive = true;
  }
  $("final").scrollIntoView({ block: "start", behavior: fx.reducedMotion() ? "auto" : "smooth" });
  fx.sound.play("win");
  fx.confetti({ count: 50 });
  fx.banner("FINAL", { tone: "gold", ms: 900 });
  if (counts.length) {
    fx.sound.play("coin");
    await Promise.all(counts.map(([e, from, to]) => fx.countUp(e, to, { from, ms: 900, tick: false, format: (v) => v.toLocaleString("en-US") })));
  }
}

const nightQuery = () => encodeLink({ seed: state.seed, era: state.era, built: state.data.built, entries: state.entries });

function openBox() {
  const body = $("box-body");
  body.replaceChildren();
  const upto = state.shown;
  $("box-title").textContent = upto < 0 ? "Lineups" : upto >= CHECKPOINTS - 1 ? "Box scores - final" : `Box scores - Q${Math.floor(upto / PER_QUARTER) + 1} ${night().snapshots[upto].clock}`;
  state.night.boxes.forEach((box, i) => {
    const sec = el("section", "cc-box");
    const total = upto < 0 ? 0 : night().snapshots[upto].totals[i];
    const h = el("h3");
    h.append(el("span", null, state.entries[i].name), el("span", null, `${fpText(total)} FP`));
    const table = el("table");
    const head = el("tr");
    for (const t of ["Player", "PTS", "REB", "AST", "FP"]) head.append(el("th", null, t));
    table.append(head);
    for (const b of box) {
      const sum = [0, 0, 0];
      for (let c = 0; c <= upto; c++) b.cps[c].forEach((v, k) => { sum[k] += v; });
      const tr = el("tr");
      const name = el("td", null, b.player.name);
      if (upto >= CHECKPOINTS - 1 && b.mood) name.append(" ", el("span", "mood", b.mood === "hot" ? "hot night" : "cold night"));
      tr.append(name, ...sum.map((v) => el("td", null, String(v))), el("td", null, fpText(sum[0] + 1.25 * sum[1] + 1.5 * sum[2])));
      table.append(tr);
    }
    sec.append(h, table);
    body.append(sec);
  });
  $("box").showModal();
}
const night = () => state.night;

// ---------- replay links ----------

function startReplay(link) {
  state.seed = link.seed;
  state.era = link.era;
  state.slate = buildSlate(state.data, link.seed, link.era);
  state.entries = checkLink(state.slate, link.lines);
  if (!state.entries) return false;
  state.replay = true;
  state.actualFee = 0;
  state.night = playNight(state.slate, state.entries);
  showReady();
  return true;
}

// ---------- wiring ----------

function wire() {
  $("add-player").addEventListener("click", addPlayer);
  $("new-player").addEventListener("keydown", (e) => { if (e.key === "Enter") addPlayer(); });
  $("deep").addEventListener("change", (e) => {
    state.deep = e.target.checked;
    if (!state.deep && DEEP_ERAS.includes(state.era)) state.era = DEFAULT_ERA;
    renderSetup();
  });
  $("spin").addEventListener("click", spinSlate);
  $("slate-go").addEventListener("click", beginTurn);
  $("slate-back").addEventListener("click", () => { show("setup"); renderSetup(); });
  $("share-slate").addEventListener("click", () => share(encodeLink({ seed: state.seed, era: state.era, built: state.data.built }),
    `Cap Clash: ${eraLabel(state.era)} slate, $50,000 cap. Build your eight and beat my night.`));
  $("search").addEventListener("input", (e) => { state.search = e.target.value; renderList(); });
  $("sort").addEventListener("change", (e) => { state.sort = e.target.value; renderList(); });
  $("open-sheet").addEventListener("click", () => openSheet());
  $("sheet-close").addEventListener("click", () => $("sheet").close());
  $("lock").addEventListener("click", lockLineup);
  $("h-ready").addEventListener("click", beginTurn);
  $("tipoff").addEventListener("click", tipOff);
  $("skip").addEventListener("click", skipToEnd);
  $("speed").addEventListener("click", () => {
    fx.setSpeed(fx.getSpeed() === 2 ? 1 : 2);
    $("speed").textContent = `${fx.getSpeed()}x`;
  });
  $("stage").addEventListener("click", (e) => {
    if (e.target.closest("button, a, input, select, summary, dialog")) return;
    skipToEnd();
  });
  $("box-open").addEventListener("click", openBox);
  $("box-close").addEventListener("click", () => $("box").close());
  $("box").addEventListener("close", maybeResume);
  document.addEventListener("visibilitychange", maybeResume);
  $("again").addEventListener("click", () => {
    state.replay = false;
    state.fromLink = false;
    state.seed = null;
    history.replaceState(null, "", location.pathname);
    $("from-link").hidden = true;
    show("setup");
    renderSetup();
  });
  $("share-night").addEventListener("click", () => {
    const champ = state.night.final.filter((r) => r.rank === 1).map((r) => r.name).join(" & ");
    share(nightQuery(), `Cap Clash: ${champ} took the ${eraLabel(state.era)} night. Watch it back.`);
  });
}

function stale(msg) {
  $("stale").hidden = false;
  $("stale").textContent = msg;
}

async function init() {
  wire();
  $("nv").textContent = String(NIGHT_VERSION);
  renderSetup();
  try {
    state.data = await (await fetch("nba-stats.json")).json();
  } catch {
    $("error").hidden = false;
    $("error").textContent = "Couldn't load the rosters. Check the connection and reload.";
    return;
  }
  $("seasons").textContent = state.data.seasons;
  $("built").textContent = state.data.built;

  // Only a query with a seed is a game link; anything else (a cache-buster, a tracking tag) is ignored.
  const q = new URLSearchParams(location.search).has("s") ? location.search.slice(1) : "";
  const link = q ? decodeLink(q) : null;
  if (q && !link) stale("That link is broken. Here's a fresh slate instead.");
  else if (link && (link.version !== NIGHT_VERSION || link.built !== state.data.built)) {
    stale("That link is from an older version of the game or the stats, so its night can't be replayed. Here's a fresh slate instead.");
  } else if (link && link.lines.length) {
    if (startReplay(link)) return;
    stale("That link's lineups don't fit its slate. Here's a fresh slate instead.");
  } else if (link) {
    state.fromLink = true;
    state.seed = link.seed;
    state.era = link.era;
    state.deep = DEEP_ERAS.includes(link.era);
    $("from-link").hidden = false;
  }
  // Spinning puts the slate's own link in the address bar, so a reload after lock arrives with that link.
  const saved = store.get(NIGHT_KEY);
  const ours = !link || (!link.lines.length && link.seed === saved?.seed && link.era === saved.era);
  if (saved && ours && saved.v === NIGHT_VERSION && saved.built === state.data.built && Array.isArray(saved.entries)) {
    try { if (resumeNight(saved)) return; } catch { store.del(NIGHT_KEY); }
  }
  renderSetup();
}

init();
