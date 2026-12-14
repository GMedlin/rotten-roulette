import { onTap, wireSuggest, fitSuggest } from "./suggest.js";
import {
  buildRoster, fight, odds, maxHp, edge, dealPool, snakeSeat, draftOrder, firstRound, playRound, stageName,
  recordRound, newMatch, matchOver, matchTable, validMatch, search, callouts, eventLine, pct, defaultSquad,
  encodeQuick, decodeQuick, encodeResults, decodeResults, STATS, STAT_NAMES, MIN_PLAYERS, MAX_PLAYERS,
  MAX_SQUAD, MAX_ROUNDS, FAMOUS, famous, fold,
} from "./battle-game.js";
import { wait, skip, endSkip, isSkipping, getSpeed, setSpeed, reducedMotion, sound, shake, confetti } from "./fx.js";
import { createWallets } from "./chips.js";
import {
  Arena, emblem, rarityMap, TIERS, battleOdds, settleBets, decimalReturn, BET_SIZES, eventMs, EVENT_MS, isUpset,
  chanceText, boutCalls, battleCalls, entranceCall, upsetStinger, say, whenVisible,
} from "./battle-fx.js";

const $ = (id) => document.getElementById(id);
const PLAYERS_KEY = "rr.players"; // shared with the other games so the crew's names carry over
const MATCH_KEY = "rr.battle.match";
const BETS_KEY = "rr.battle.bets";
const VOICE_KEY = "rr.battle.voice";
const safeStorage = {
  getItem(k) { try { return localStorage.getItem(k); } catch { return null; } },
  setItem(k, v) { try { localStorage.setItem(k, v); } catch { /* storage blocked */ } },
};
const state = {
  roster: null, mode: "crew", players: loadPlayers(), squad: 3, squadTouched: false, rounds: 1, deep: false, match: loadMatch(),
  seed: 0, order: [], pool: [], squads: [], pick: 0, open: null, quick: { a: null, b: null }, replay: false,
  bets: loadFlag(BETS_KEY, true), voice: loadFlag(VOICE_KEY, false), rarity: new Map(), packShown: false, justTaken: null,
};
const wallets = createWallets({ storage: safeStorage });
function loadFlag(key, dflt) {
  const v = safeStorage.getItem(key);
  return v == null ? dflt : v === "1";
}
const saveFlag = (key, v) => safeStorage.setItem(key, v ? "1" : "0");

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
  if (id !== "fight") document.body.classList.remove("is-playing");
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

function statCard(f, { compact = false, tier = null } = {}) {
  const card = el("div", "card");
  const head = el("div", "card-head");
  head.append(el("strong", "card-name", f.name));
  if (tier) head.append(el("span", "rar", tier.label.toUpperCase()));
  card.append(head);
  card.append(el("span", "card-from", f.from));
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
  $("bet-toggle").classList.toggle("on", state.bets);
  $("bet-toggle").setAttribute("aria-pressed", String(state.bets));
  $("voice-toggle").classList.toggle("on", state.voice);
  $("voice-toggle").setAttribute("aria-pressed", String(state.voice));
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
    const all = search(state.roster.list, q);
    // Typed a full name that nothing longer starts with: pick it, no tap needed.
    if (all.length === 1 && fold(all[0].name) === fold(q)) { choose(all[0]); input.blur(); return; }
    const hits = all.slice(0, 8);
    list.replaceChildren();
    if (!hits.length) list.append(el("div", "none", "No one by that name."));
    for (const f of hits) {
      const h = el("div", "hit");
      h.append(el("span", "hit-name", f.name), el("span", "hit-kind", f.from));
      onTap(h, () => choose(f));
      list.append(h);
    }
    list.hidden = false;
    fitSuggest(list);
  });
  wireSuggest(input, list, close);
  input.addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    const [top] = search(state.roster.list, input.value);
    if (top) { e.preventDefault(); choose(top); input.blur(); }
  });
  function choose(f) {
    state.quick[side] = f.id;
    input.value = f.name;
    close();
    renderSetup();
  }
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
  state.rarity = rarityMap(state.deep ? state.roster.list : famous(state.roster));
  state.packShown = false;
  state.justTaken = null;
  history.replaceState(null, "", location.pathname);
  show("draft");
  renderDraft();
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
    const tier = state.rarity.get(id) ?? TIERS.at(-1);
    const li = el("li", `pool-item rar-${tier.key}${gone.has(id) ? " gone" : ""}${state.justTaken === id ? " just" : ""}`);
    const open = state.open === id && !gone.has(id);
    const btn = el("button", "pool-head");
    const em = el("span", "pool-em");
    em.append(emblem(f, { size: 44, ticks: open ? STATS.map((k) => f.stats[k]) : null }));
    btn.append(em, statCard(f, { compact: !open, tier }));
    if (gone.has(id)) {
      const owner = state.squads.findIndex((s) => s.includes(id));
      btn.append(el("span", "owner", `TAKEN · ${state.order[owner]}`));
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
  state.justTaken = null;
  if (!state.packShown) openPack();
}

// ---------- pack opening: once per deal, never on re-render ----------

const isLegend = (id) => state.rarity.get(id)?.key === "legend";

function packCard(id) {
  const f = fighter(id);
  const tier = state.rarity.get(id) ?? TIERS.at(-1);
  const shell = el("div", `pack-card fx-flip-shell down rar-${tier.key}`);
  const inner = el("div", "pk-inner");
  const face = el("div", "fx-face");
  face.append(emblem(f, { size: 52 }), el("strong", null, f.name), el("span", "rar", tier.label.toUpperCase()));
  inner.append(face, el("div", "fx-back"));
  shell.append(inner);
  return shell;
}

async function flipCard(shell, legend) {
  shell.classList.remove("down");
  shell.querySelector(".pk-inner").classList.add("fx-flip-inner");
  sound.play("flip");
  if (legend) {
    await wait(240);
    shell.querySelector(".fx-face").classList.add("fx-foil");
    sound.play("coin");
    await wait(720);
  } else {
    await wait(240);
  }
}

async function openPack() {
  state.packShown = true;
  const pack = $("pack");
  const packet = pack.querySelector(".packet");
  const cards = $("pack-cards");
  if (reducedMotion()) return finishPack();
  $("d-pool").hidden = true;
  $("d-squads").hidden = true;
  pack.hidden = false;
  $("pack-count").textContent = `${state.pool.length} dealt`;
  cards.replaceChildren();
  packet.hidden = false;
  packet.classList.remove("open");
  try { packet.animate([{ transform: "none" }, { transform: "translateY(-24px)" }, { transform: "none" }], { duration: 240 / getSpeed(), easing: "ease-out" }); } catch { /* no WAAPI */ }
  sound.play("whoosh");
  await wait(240);
  packet.classList.add("open");
  shake(packet, 2 / 3);
  await wait(180);
  packet.hidden = true;
  const shells = state.pool.slice(0, 6).map(packCard);
  cards.append(...shells);
  await wait(180);
  for (const [i, shell] of shells.entries()) await flipCard(shell, isLegend(state.pool[i]));
  // A Legend dealt after the first six gets its own spotlight in its real deal position.
  for (const [i, id] of state.pool.entries()) {
    if (i < 6 || !isLegend(id) || isSkipping()) continue;
    const shell = packCard(id);
    shell.classList.add("spot");
    cards.replaceChildren(shell);
    $("pack-count").textContent = `Card ${i + 1} of ${state.pool.length}`;
    await flipCard(shell, true);
  }
  await wait(240);
  finishPack();
}

function finishPack() {
  endSkip();
  $("pack").hidden = true;
  $("pack-cards").replaceChildren();
  $("d-pool").hidden = false;
  $("d-squads").hidden = false;
  if (!reducedMotion()) {
    try { $("d-pool").animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180 / getSpeed() }); } catch { /* no WAAPI */ }
  } else {
    $("d-pool").classList.add("fx-reduced-fade");
  }
}

function draftPick(id) {
  const seat = snakeSeat(state.pick, state.order.length);
  state.squads[seat].push(id);
  state.pick++;
  state.open = null;
  sound.play("lock");
  if (state.pick >= totalPicks()) return runRound();
  state.justTaken = id;
  renderDraft();
  window.scrollTo({ top: 0 });
}

// ---------- the fight ----------
// Results come first: playRound/fight run before any animation and bets settle the moment they
// lock. Playback only reveals them; Skip renders the end state once (fx.skip then fx.endSkip).

const play = { skipBout: false, skipBattle: false, waiter: null, active: false, corner: [null, null], betReveal: null };
let arena = null;

// Playback controls follow the active sequence; the compact broadcast header lasts the whole round.
function setPlaying(on) {
  play.active = on;
  $("f-controls").hidden = !on;
}
const broadcast = (on) => document.body.classList.toggle("is-playing", on);

function waitForNext(label) {
  $("next").textContent = label;
  $("next").hidden = false;
  setPlaying(false);
  $("next").scrollIntoView({ block: "nearest" });
  return new Promise((resolve) => { play.waiter = resolve; });
}

function setCorner(i, f, hp, team, left) {
  play.corner[i] = { f, team, left };
  const c = $(`c${i}`);
  const max = maxHp(f);
  const low = hp > 0 && hp / max < 0.3;
  c.querySelector(".c-team").textContent = team;
  c.querySelector(".c-name").textContent = f.name;
  const bar = c.querySelector(".hpbar");
  bar.style.setProperty("--health", String(hp / max));
  bar.classList.toggle("low", hp / max < 0.3);
  bar.setAttribute("aria-label", `${f.name} health`);
  bar.setAttribute("aria-valuemax", String(max));
  bar.setAttribute("aria-valuenow", String(hp));
  const hpText = c.querySelector(".c-hp");
  hpText.replaceChildren(document.createTextNode(`${hp} / ${max} HP`));
  if (low) hpText.append(el("b", null, "LOW"));
  c.querySelector(".c-left").textContent = left;
  arena.tok[i].classList.toggle("down", hp === 0);
}
function setHp(i, hp) {
  const k = play.corner[i];
  if (k) setCorner(i, k.f, hp, k.team, k.left);
}

function caption(head, kind, text, kindCls = "") {
  $("cap-ex").textContent = head;
  $("cap-kind").textContent = kind;
  $("cap-kind").className = kindCls;
  $("cap-line").textContent = text;
}
const KIND = { hit: "", miss: "MISS", crit: "CRITICAL", sig: "SIGNATURE" };

function log(text, cls) {
  const list = $("f-log");
  list.append(el("li", cls, text));
  list.scrollTop = list.scrollHeight;
}

const leftText = (n) => (n > 0 ? `${n} in reserve` : "Last fighter");

// Plays one bout. teams: [name, name]; rest: fighters still waiting per side; prev: last bout.
async function showBout(bout, teams, rest, prev, n) {
  const a = fighter(bout.a);
  const b = fighter(bout.b);
  const maxes = [maxHp(a), maxHp(b)];
  const pA = odds(a, b, bout.start[0], bout.start[1]);
  const pW = bout.winner === 0 ? pA : 1 - pA;
  arena.clearEnding();
  $("f-bout").textContent = `Bout ${n}`;
  // The bout winner stays on: the sim's next start HP minus its end HP is the recovery.
  const stays = [0, 1].map((s) => !!prev && (s === 0 ? prev.a : prev.b) === (s === 0 ? bout.a : bout.b));
  const fresh = [0, 1].filter((s) => !stays[s]);
  for (const s of fresh) arena.setFighter(s, s === 0 ? a : b);
  for (const s of [0, 1]) setCorner(s, s === 0 ? a : b, stays[s] ? prev.hp[s] : bout.start[s], teams[s], leftText(rest[s]));
  log(`${a.name} vs ${b.name}`, "bout");
  const intro = entranceCall(rest);
  caption(`Bout ${n}`, "", `${a.name} vs ${b.name}.${intro ? ` ${intro}` : ""}`);
  say(`${a.name} versus ${b.name}`, state.voice);
  await arena.entrance(fresh);
  for (const s of [0, 1]) {
    if (!stays[s]) continue;
    const gain = bout.start[s] - prev.hp[s];
    setHp(s, bout.start[s]);
    if (gain > 0) {
      caption(`Bout ${n}`, "RECOVERY", `${(s === 0 ? a : b).name} gets ${gain} HP back. +${gain} HP`);
      arena.number(s, `+${gain}`, "heal");
      await wait(240);
    }
  }
  const calls = callouts(a, b);
  for (const c of calls) log(c, "callout");
  if (calls.length) { caption(`Bout ${n}`, "MATCHUP", calls[0]); await wait(700); }
  const attacks = [0, 0];
  let before = bout.start.slice();
  for (const ev of bout.events) {
    await whenVisible();
    const apply = () => {
      setHp(0, ev.hp[0]);
      setHp(1, ev.hp[1]);
      const text = eventLine(ev, a, b);
      caption(`Exchange ${ev.exchange}`, KIND[ev.kind], text, ev.kind);
      log(text, ev.kind);
      if (ev.kind === "sig") say((ev.by === 0 ? a : b).move, state.voice);
    };
    await arena.play(ev, a, b, attacks[ev.by]++, apply);
    const extra = eventMs(ev, before, maxes) - EVENT_MS[ev.kind];
    if (extra) await wait(extra);
    before = ev.hp;
  }
  // Authoritative end state, rendered once whether or not playback was skipped.
  setHp(0, bout.hp[0]);
  setHp(1, bout.hp[1]);
  const w = bout.winner === 0 ? a : b;
  const l = bout.winner === 0 ? b : a;
  const koLine = bout.ko ? `KO! ${w.name} beats ${l.name}.` : `Time! ${w.name} wins on HP.`;
  log(koLine, "ko");
  await arena.ending(bout, w.name);
  const after = boutCalls({ bout, a, b, pWinner: pW });
  for (const c of after) log(c, "callout");
  caption(bout.ko ? "KO" : "Time", `${bout.hp[bout.winner]} HP LEFT`, [koLine, ...after].join(" "));
  $("f-odds").textContent = isUpset(pW) ? `Upset! The sim had ${w.name} at ${chanceText(pW)}.` : `The sim had ${w.name} at ${chanceText(pW)}.`;
  $("f-odds").hidden = false;
  say(bout.ko ? `K O. ${w.name}.` : `Time. ${w.name} on points.`, state.voice);
  if (isUpset(pW)) await upsetStinger(chanceText(pW));
  if (play.skipBout && !play.skipBattle) { play.skipBout = false; endSkip(); }
  await wait(500);
}

async function showBattle(battle, names, label, title = `${names[0]} vs ${names[1]}`) {
  $("f-log").replaceChildren();
  $("f-odds").hidden = true;
  $("f-label").textContent = label;
  $("f-title").textContent = title;
  $("next").hidden = true;
  $("ring").hidden = false;
  setPlaying(true);
  play.skipBattle = false;
  play.skipBout = false;
  const sizes = [battle.squadSizes[0], battle.squadSizes[1]];
  const out = [0, 0];
  let prev = null;
  for (const [k, bout] of battle.bouts.entries()) {
    await showBout(bout, names, [sizes[0] - out[0] - 1, sizes[1] - out[1] - 1], prev, k + 1);
    out[1 - bout.winner]++;
    prev = bout;
  }
  const w = battle.winner;
  if (sizes[0] > 1 || sizes[1] > 1) {
    const line = `${names[w]} wins the battle with ${sizes[w] - battle.lost[w]} fighter${sizes[w] - battle.lost[w] === 1 ? "" : "s"} standing.`;
    log(line, "ko");
    const extra = battleCalls({ battle, sizes });
    for (const c of extra) log(c, "callout");
    caption("Battle over", names[w].toUpperCase(), [line, ...extra].join(" "));
  }
  endSkip();
  play.skipBout = false;
  play.skipBattle = false;
  setPlaying(false);
}

// ---------- play-chip intermission ----------

function betIntermission(players, battle) {
  const [s, t] = battle.seats;
  const names = [players[s].name, players[t].name];
  const pA = battleOdds(state.roster, players[s].squad, players[t].squad);
  const ps = [pA, 1 - pA];
  $("ring").hidden = true;
  $("bets").hidden = false;
  $("next").hidden = true;
  setPlaying(false);
  for (const i of [0, 1]) {
    const box = $(`bs${i}`);
    box.querySelector(".bs-name").textContent = names[i];
    box.querySelector(".bs-odds").textContent = `Sim estimate ${chanceText(ps[i])} · pays ${decimalReturn(ps[i]).toFixed(2)}x`;
  }
  const choice = new Map(state.order.map((n) => [n, { side: null, amount: BET_SIZES[1] }]));
  const rows = $("bet-rows");
  const lockBtn = $("bets-lock");
  const paint = () => {
    rows.replaceChildren();
    for (const name of state.order) {
      const c = choice.get(name);
      const bal = wallets.balance(name);
      const li = el("li", "bet-row");
      const who = el("div", "bet-who");
      who.append(el("strong", null, name), el("span", "wallet-bal", `${bal.toLocaleString()} chips`));
      const pick = el("div", "bet-pick");
      for (const side of [0, 1, null]) {
        const b = el("button", `ghost small${c.side === side ? " on" : ""}`, side == null ? "No bet" : names[side]);
        b.setAttribute("aria-pressed", String(c.side === side));
        b.disabled = side != null && bal < BET_SIZES[0];
        b.addEventListener("click", () => { c.side = side; if (c.amount > bal) c.amount = BET_SIZES.filter((x) => x <= bal).at(-1) ?? 0; paint(); });
        pick.append(b);
      }
      const amt = el("div", "bet-amt");
      amt.hidden = c.side == null;
      for (const x of BET_SIZES) {
        const b = el("button", `ghost small${c.amount === x ? " on" : ""}`, `${x}`);
        b.setAttribute("aria-pressed", String(c.amount === x));
        b.disabled = x > bal;
        b.addEventListener("click", () => { c.amount = x; paint(); });
        amt.append(b);
      }
      li.append(who, pick, amt);
      rows.append(li);
    }
    const any = [...choice.values()].some((c) => c.side != null && c.amount > 0);
    lockBtn.textContent = any ? "Lock bets · Fight" : "No bets · Fight";
  };
  paint();
  return new Promise((resolve) => {
    lockBtn.onclick = () => {
      lockBtn.onclick = null;
      const bets = [...choice.entries()].filter(([, c]) => c.side != null && c.amount > 0).map(([name, c]) => ({ name, side: c.side, amount: c.amount }));
      $("bets").hidden = true;
      sound.play(bets.length ? "lock" : "tick");
      resolve({ bets, pA, names });
    };
  });
}

function revealBets(rec) {
  const box = $("bet-result");
  if (!rec || !rec.bets.length) { box.hidden = true; return; }
  box.replaceChildren();
  const parts = rec.bets.filter((b) => b.placed);
  if (!parts.length) { box.hidden = true; return; }
  parts.forEach((b, i) => {
    if (i) box.append(document.createTextNode(" · "));
    box.append(document.createTextNode(`${b.name} `), el("b", null, b.won ? `+${b.won - b.amount}` : `-${b.amount}`), document.createTextNode(` on ${rec.names[b.side]}`));
  });
  box.hidden = false;
  if (parts.some((b) => b.won)) sound.play("coin");
}

function renderWallets(names) {
  const list = $("w-chips");
  list.replaceChildren();
  for (const n of names) {
    const li = el("li");
    li.append(el("span", null, n), el("span", "wallet-bal", `${wallets.balance(n).toLocaleString()} chips`));
    list.append(li);
  }
  list.hidden = false;
}

async function runRound(seed = state.seed) {
  const players = state.order.map((name, i) => ({ name, squad: state.squads[i] }));
  const result = playRound(state.roster, players, seed);
  const betting = state.bets && !state.replay;
  show("fight");
  broadcast(true);
  $("verdict").hidden = true;
  $("bet-result").hidden = true;
  for (const [i, b] of result.battles.entries()) {
    const names = b.seats.map((s) => players[s].name);
    b.squadSizes = b.seats.map((s) => players[s].squad.length);
    const stage = stageName(b.stage, result.stages);
    const label = `${state.match ? `${roundOf(state.match)} · ` : ""}${stage}${result.battles.filter((x) => x.stage === b.stage).length > 1 ? ` ${result.battles.filter((x, j) => x.stage === b.stage && j <= i).length}` : ""}`;
    if (i > 0) await waitForNext(betting ? "Bets for the next battle" : "Next battle");
    $("bet-result").hidden = true;
    let rec = null;
    if (betting) {
      $("f-label").textContent = label;
      $("f-title").textContent = `${names[0]} vs ${names[1]}`;
      $("f-bout").textContent = "";
      const { bets, pA } = await betIntermission(players, b);
      // Settled now, from the precomputed winner; the fight below only reveals it.
      rec = { ...settleBets(wallets, `battle:${seed}:${i}`, bets, pA, b.winner), names };
    }
    await showBattle(b, names, label);
    revealBets(rec);
  }
  finishRound(players, result, betting);
}

function finishRound(players, result, betting = false) {
  setPlaying(false);
  broadcast(false);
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
  if (betting) renderWallets(players.map((p) => p.name));
  else $("w-chips").hidden = true;
  state.lastResults = encodeResults({ seed: state.seed, players });
  if (!state.replay) history.replaceState(null, "", `?${state.lastResults}`);
  $("send").textContent = "Send the results";
  $("verdict").hidden = false;
  sound.play("win");
  if (!reducedMotion()) confetti({ y: innerHeight / 3, count: 50 });
  $("verdict").scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "start" });
}

// ---------- quick fight ----------

async function runQuick(a, b, seed) {
  state.quick = { a, b };
  state.seed = seed;
  history.replaceState(null, "", `?${encodeQuick({ a, b, seed })}`);
  show("fight");
  broadcast(true);
  $("verdict").hidden = true;
  $("bet-result").hidden = true;
  $("bets").hidden = true;
  const r = fight(fighter(a), fighter(b), seed);
  const battle = { bouts: [{ a, b, start: [maxHp(fighter(a)), maxHp(fighter(b))], ...r }], winner: r.winner, lost: [r.winner === 0 ? 0 : 1, r.winner === 1 ? 0 : 1], squadSizes: [1, 1] };
  await showBattle(battle, ["Fighter 1", "Fighter 2"], "Quick Fight", `${fighter(a).name} vs ${fighter(b).name}`);
  const w = fighter(r.winner === 0 ? a : b);
  $("w-label").textContent = "Winner";
  $("w-name").textContent = w.name;
  const e = edge(fighter(a), fighter(b)) - edge(fighter(b), fighter(a));
  $("w-line").textContent = e === 0 ? "No type advantage either way: straight stats and dice." : `Matchup edge to ${fighter(e > 0 ? a : b).name}.`;
  $("w-recap").replaceChildren();
  $("w-board").hidden = true;
  $("w-chips").hidden = true;
  broadcast(false);
  $("again").textContent = "Rematch";
  $("send").textContent = "Send this fight";
  state.lastResults = encodeQuick({ a, b, seed });
  $("verdict").hidden = false;
  sound.play("win");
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
  $("skip").addEventListener("click", skipBout);
  $("sim-rest").addEventListener("click", () => { if (!play.active) return; play.skipBattle = true; skip(); });
  // Tap an empty part of the stage to skip to the KO.
  $("stage").addEventListener("click", (e) => { if (!e.target.closest("button, a, input")) skipBout(); });
  $("speed").addEventListener("click", () => { setSpeed(getSpeed() === 2 ? 1 : 2); paintSpeed(); });
  $("pack-skip").addEventListener("click", () => { if (!$("pack").hidden) skip(); });
  $("bet-toggle").addEventListener("click", () => { state.bets = !state.bets; saveFlag(BETS_KEY, state.bets); renderSetup(); });
  $("voice-toggle").addEventListener("click", () => {
    state.voice = !state.voice;
    saveFlag(VOICE_KEY, state.voice);
    if (!state.voice) try { globalThis.speechSynthesis?.cancel(); } catch { /* no speech */ }
    renderSetup();
  });
  $("next").addEventListener("click", () => { const w = play.waiter; play.waiter = null; if (w) w(); });
  $("again").addEventListener("click", again);
  $("send").addEventListener("click", share);
  $("back").addEventListener("click", () => { state.replay = false; history.replaceState(null, "", location.pathname); renderSetup(); show("setup"); });
  wireSearch("a");
  wireSearch("b");
}

function skipBout() {
  if (!play.active) return;
  play.skipBout = true;
  skip();
}
function paintSpeed() {
  $("speed").textContent = `${getSpeed()}x`;
  $("speed").setAttribute("aria-pressed", String(getSpeed() === 2));
}

async function boot() {
  arena = new Arena($("stage"));
  wire();
  paintSpeed();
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
