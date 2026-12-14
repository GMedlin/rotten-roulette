import {
  buildIndex, portfolio, searchNames, fold, randomCategory, suggestTarget, handReady, standings,
  ruleText, headline, encodeRound, decodeRound, MAX_PICKS,
  MAX_ROUNDS, newMatch, recordRound, matchOver, matchTable, validMatch,
} from "./game.js";
import { playReveal, celebrate } from "./reveal.js";

const $ = (id) => document.getElementById(id);
const PLAYERS_KEY = "rr.players";
const MATCH_KEY = "rr.match";
const state = {
  index: null, mode: "surprise", era: "1980", cat: null, picks: 5, rounds: 1,
  players: loadPlayers(), match: loadMatch(), round: null, turn: 0, hands: [], hand: [], films: [],
};

const BUST_LINES = ["BUST. Sit down.", "BUST. Bob Barker is disappointed.", "BUST. Too greedy."];
const WIN_LINES = ["Pick tonight's movie from your hand.", "The remote is yours. Pick from your hand.", "Winner's choice. Pick from your hand."];
const line = (lines) => lines[Math.floor(Math.random() * lines.length)];

function loadPlayers() {
  try {
    const p = JSON.parse(localStorage.getItem(PLAYERS_KEY));
    if (Array.isArray(p) && p.every((x) => typeof x === "string")) return p.slice(0, 12);
  } catch { /* first visit */ }
  return [];
}
const savePlayers = () => localStorage.setItem(PLAYERS_KEY, JSON.stringify(state.players));

// A match survives a reload (phones drop background tabs mid-night).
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

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}
function icon(id) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 64 64");
  svg.setAttribute("aria-hidden", "true");
  const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
  use.setAttribute("href", `#${id}`);
  svg.append(use);
  return svg;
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

// ---------- setup ----------

function readRound() {
  const target = Number($("target").value);
  return {
    kind: state.cat?.kind, value: state.cat?.value, era: state.era,
    target: Number.isInteger(target) ? target : 0,
    picks: $("any").checked ? "any" : state.picks,
    priceIsRight: $("pir").checked,
  };
}

function renderSetup() {
  const c = state.cat;
  if (c) {
    const hl = headline({ ...c, era: state.era });
    $("cat-label").textContent = hl.label;
    $("cat-value").textContent = hl.value;
    const n = portfolio(state.index, c.kind, c.value, state.era).length;
    $("cat-count").textContent = `${n} film${n === 1 ? "" : "s"} to pick from`;
  }
  $("picks").textContent = $("any").checked ? "Any" : String(state.picks);
  $("picks-down").disabled = $("any").checked || state.picks <= 1;
  $("picks-up").disabled = $("any").checked || state.picks >= MAX_PICKS;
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
  $("rounds-note").textContent = state.rounds === 1 ? "One and done." : "Round wins are 1 point, dead on is 2. Most points picks the movie.";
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

function rollCategory() {
  $("name").value = "";
  hideSuggest();
  state.cat = randomCategory(state.index, { mode: state.mode, era: state.era });
  hideError();
  renderSetup();
}

// ---------- name search ----------

function setEra(era) {
  state.era = era;
  for (const c of document.querySelectorAll('[data-group="era"] .chip')) c.classList.toggle("on", c.dataset.v === era);
}

function chooseName(hit) {
  $("name").value = hit.name;
  hideSuggest();
  $("name").blur();
  // A name with nothing in the chosen era (Miyazaki before 1980, say) opens up to any era.
  if (portfolio(state.index, hit.kind, hit.name, state.era).length === 0) {
    setEra("any");
    toast("Opened it up to any era.");
  }
  state.cat = { kind: hit.kind, value: hit.name };
  hideError();
  renderSetup();
}

function hideSuggest() { $("suggest").hidden = true; }

function renderSuggest() {
  const q = $("name").value.trim();
  const list = $("suggest");
  list.replaceChildren();
  if (q.length < 2) return hideSuggest();
  const hits = searchNames(state.index, q);
  if (!hits.length) {
    list.append(el("li", "none", "No actor, director or genre by that name."));
  }
  for (const hit of hits) {
    const li = el("li", "hit");
    li.append(el("span", "hit-name", hit.name),
      el("span", "hit-kind", hit.kind === "genre" ? "Genre" : `${hit.kind === "actor" ? "Actor" : "Director"} · ${hit.films} films`));
    // pointerdown only keeps the input focused; the pick happens on click, which a
    // scroll or a touch that dismisses the keyboard never fires.
    li.addEventListener("pointerdown", (ev) => ev.preventDefault());
    li.addEventListener("click", () => chooseName(hit));
    list.append(li);
  }
  list.hidden = false;
}

function rollTarget() {
  $("target").value = String(suggestTarget({ picks: $("any").checked ? "any" : state.picks }));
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
  if (!r.kind) return showError("Spin a lineup first.");
  if (r.target < 1 || r.target > 1000) return showError("Target total has to be between 1 and 1000.");
  const films = portfolio(state.index, r.kind, r.value, r.era);
  if (r.picks !== "any" && films.length < r.picks) {
    return showError(`Only ${films.length} films in this lineup. Lower the films per player.`);
  }
  hideError();
  if (!state.match && state.rounds > 1) state.match = newMatch(state.rounds);
  saveMatch();
  state.round = r;
  state.films = films;
  state.turn = 0;
  state.hands = [];
  history.replaceState(null, "", `?${encodeRound(r)}`);
  beginTurn();
}

// ---------- turns ----------

const playerNames = () => (state.players.length ? state.players : ["You"]);

function setTicket(prefix, r) {
  const hl = headline(r);
  $(`${prefix}-label`).textContent = state.match ? `${roundOf(state.match)} · ${hl.label}` : hl.label;
  $(`${prefix}-value`).textContent = hl.value;
  $(`${prefix}-rule`).textContent = ruleText(r);
}

function beginTurn() {
  const name = playerNames()[state.turn];
  state.hand = [];
  setTicket("t", state.round);
  $("t-player").textContent = playerNames().length > 1 ? `${name}, you're up` : "Make your picks";
  $("search").value = "";
  renderCatalog();
  show("turn");
}

function renderCatalog() {
  const q = fold($("search").value.trim());
  const list = $("catalog");
  list.replaceChildren();
  for (const f of state.films) {
    if (q && !fold(f.title).includes(q)) continue;
    const picked = state.hand.includes(f.id);
    const li = el("li", picked ? "pickable picked" : "pickable");
    const box = el("span", "box", picked ? "IN" : "");
    const body = el("div", "body");
    body.append(el("h3", null, f.title));
    const who = f.directors.length ? ` · ${f.directors.slice(0, 2).join(", ")}` : "";
    body.append(el("p", "meta", `${f.year}${who}`));
    li.append(box, body);
    li.addEventListener("click", () => toggle(f.id));
    list.append(li);
  }
  if (!list.children.length) list.append(el("li", "sub", "Nothing matches."));
  const r = state.round;
  const n = state.hand.length;
  $("tray-count").textContent = r.picks === "any" ? `${n} picked` : `${n} / ${r.picks} picked`;
  $("lock").disabled = !handReady(state.hand, r.picks);
}

function toggle(id) {
  const r = state.round;
  const i = state.hand.indexOf(id);
  if (i >= 0) state.hand.splice(i, 1);
  else if (r.picks !== "any" && state.hand.length >= r.picks) return toast(`That's ${r.picks}. Drop one to swap.`);
  else state.hand.push(id);
  renderCatalog();
}

function lockIn() {
  const names = playerNames();
  if (state.turn >= names.length || !handReady(state.hand, state.round.picks)) return;
  state.hands.push({ name: names[state.turn], hand: [...state.hand] });
  state.hand = [];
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
  setTicket("r", r);
  // Results first: standings (and the match points they earn) are settled before playback.
  const result = standings(state.index, r, state.hands);
  const byName = new Map(result.rows.map((row) => [row.name, row]));
  const points = state.match ? recordRound(state.match, result).last : {};
  $("verdict").hidden = true;
  show("reveal");
  const hands = state.hands.map((h) => {
    const row = byName.get(h.name);
    return {
      name: h.name,
      bust: row.bust,
      deadOn: row.off === 0 && !row.bust,
      points: points[h.name] || 0,
      stamp: row.bust ? { text: line(BUST_LINES), bust: true }
        : { text: row.off === 0 ? "Dead on." : row.diff < 0 ? `${row.off} under` : `${row.off} over` },
      picks: h.hand.map((id) => {
        const f = state.index.byId.get(id);
        const fresh = f.score >= 60;
        return {
          value: f.score,
          title: `${f.title} (${f.year})`,
          tone: fresh ? "fresh" : "rotten",
          lead: (locked) => (locked ? icon(fresh ? "tomato" : "splat") : el("span", "rv-icon-wait")),
        };
      }),
    };
  });
  await playReveal({ list: $("hands"), hands, target: r.target, binding: r.priceIsRight, result });
  showVerdict(result);
}

// Short title for a champion fan card.
const shortTitle = (t) => (t.length > 18 ? `${t.slice(0, 17).trim()}...` : t);
const fanCards = (ids) => ids.map((id) => state.index.byId.get(id)).filter(Boolean)
  .map((f) => ({ value: String(f.score), label: shortTitle(f.title) }));

function showVerdict(result) {
  const solo = state.hands.length === 1;
  const winners = result.winners;
  if (state.match) return showMatchVerdict(result, solo);
  $("w-label").textContent = solo ? "Your total" : winners.length > 1 ? "Dead heat" : "Winner";
  const row = result.rows[0];
  if (solo) {
    $("w-name").textContent = row.bust ? "Bust" : row.off === 0 ? "Dead on" : `${row.off} ${row.diff < 0 ? "under" : "over"}`;
  } else {
    $("w-name").textContent = winners.join(" & ");
  }
  $("w-line").textContent = (result.allBust && !solo ? "Everybody busted, so the smallest bust takes it. " : "")
    + (winners.length > 1 ? "Tied. Either of you picks from your hand." : line(WIN_LINES));
  $("w-board").hidden = true;
  $("again").textContent = "New round";
  const winningIds = [...new Set(result.rows.filter((r) => winners.includes(r.name)).flatMap((r) => r.hand))];
  offerFilms(winningIds);
  finishVerdict();
  celebrate($("verdict"), solo
    ? { kind: row.off === 0 && !row.bust ? "solo-dead" : "solo" }
    : { kind: "champion", cards: fanCards(winningIds) });
}

function showMatchVerdict(result, solo) {
  const m = recordRound(state.match, result);
  state.match = m;
  saveMatch();
  const over = matchOver(m);
  const { leaders } = matchTable(m);
  const bustNote = result.allBust && !solo ? "Everybody busted, so the smallest bust takes it. " : "";
  const gained = Object.entries(m.last).map(([n, p]) => `${n} +${p}`).join(", ");
  renderBoard($("w-board"), m, m.last);
  $("w-board").hidden = false;
  if (!over) {
    $("w-label").textContent = `Round ${m.played} of ${m.rounds}: ${result.winners.length > 1 ? "dead heat" : "winner"}`;
    $("w-name").textContent = result.winners.join(" & ");
    $("w-line").textContent = `${bustNote}${gained}.`;
    $("again").textContent = `Next round (${m.played + 1} of ${m.rounds})`;
    offerFilms([]);
  } else {
    $("w-label").textContent = leaders.length > 1 ? "Match tied" : "Match champion";
    $("w-name").textContent = leaders.join(" & ");
    $("w-line").textContent = `${bustNote}Last round: ${gained}. `
      + (leaders.length > 1 ? "Tied on points. Either of you picks from any film you played tonight." : "Pick tonight's movie from any film you played tonight.");
    $("again").textContent = "New match";
    offerFilms([...new Set(leaders.flatMap((n) => m.hands[n] || []))]);
  }
  finishVerdict();
  celebrate($("verdict"), over
    ? { kind: "champion", cards: fanCards([...new Set(leaders.flatMap((n) => m.hands[n] || []))]), note: "Every film played this match" }
    : { kind: "round" });
}

function offerFilms(ids) {
  const choose = $("w-choose");
  choose.replaceChildren();
  choose.hidden = !ids.length;
  for (const id of ids) {
    const f = state.index.byId.get(id);
    const b = el("button", "ghost pickfilm", `${f.title} (${f.year})`);
    b.addEventListener("click", () => chooseFeature(f, b));
    choose.append(b);
  }
}

function finishVerdict() {
  $("w-links").hidden = true;
  $("verdict").hidden = false;
  $("verdict").scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function chooseFeature(f, button) {
  for (const b of $("w-choose").children) b.classList.toggle("on", b === button);
  $("w-title").textContent = `Tonight's feature: ${f.title} (${f.year})`;
  $("w-watch").href = `https://www.justwatch.com/us/search?q=${encodeURIComponent(f.title)}`;
  $("w-rt").href = `https://www.rottentomatoes.com/search?search=${encodeURIComponent(`${f.title} ${f.year}`)}`;
  $("w-links").hidden = false;
}

// ---------- share ----------

async function share() {
  const r = readRound();
  if (!r.kind || r.target < 1) return showError("Spin a lineup and set a target first.");
  const url = `${location.origin}${location.pathname}?${encodeRound(r)}`;
  const text = `Rotten Roulette: ${headline(r).value}. ${ruleText(r)}`;
  if (navigator.share) {
    try { await navigator.share({ title: "Rotten Roulette", text, url }); } catch { /* cancelled */ }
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
      if (!b) return;
      for (const c of group.children) c.classList.toggle("on", c === b);
      state[group.dataset.group] = b.dataset.v;
      if (group.dataset.group === "mode") rollCategory();
      else renderSetup();
    });
  }
  $("roll-cat").addEventListener("click", rollCategory);
  $("name").addEventListener("input", renderSuggest);
  $("name").addEventListener("focus", renderSuggest);
  $("name").addEventListener("blur", () => setTimeout(hideSuggest, 150));
  $("name").addEventListener("keydown", (ev) => {
    if (ev.key !== "Enter") return;
    const [first] = searchNames(state.index, $("name").value.trim(), 1);
    if (first) chooseName(first);
  });
  $("roll-target").addEventListener("click", rollTarget);
  $("target").addEventListener("input", renderSetup);
  $("picks-down").addEventListener("click", () => { state.picks = Math.max(1, state.picks - 1); renderSetup(); });
  $("picks-up").addEventListener("click", () => { state.picks = Math.min(MAX_PICKS, state.picks + 1); renderSetup(); });
  $("any").addEventListener("change", renderSetup);
  $("pir").addEventListener("change", renderSetup);
  $("rounds-down").addEventListener("click", () => { state.rounds = Math.max(1, state.rounds - 1); renderSetup(); });
  $("rounds-up").addEventListener("click", () => { state.rounds = Math.min(MAX_ROUNDS, state.rounds + 1); renderSetup(); });
  $("end-match").addEventListener("click", () => { state.match = null; saveMatch(); toast("Match ended."); renderSetup(); });
  $("add-player").addEventListener("click", addPlayer);
  $("new-player").addEventListener("keydown", (ev) => { if (ev.key === "Enter") addPlayer(); });
  $("start").addEventListener("click", start);
  $("share").addEventListener("click", share);
  $("search").addEventListener("input", renderCatalog);
  $("lock").addEventListener("click", lockIn);
  $("ready").addEventListener("click", beginTurn);
  $("again").addEventListener("click", () => {
    history.replaceState(null, "", location.pathname);
    $("from-link").hidden = true;
    if (state.match && matchOver(state.match)) state.match = null;
    else if (state.match) { rollCategory(); rollTarget(); } // fresh lineup each match round
    renderSetup();
    show("setup");
  });
}

function applyRound(r) {
  state.cat = { kind: r.kind, value: r.value };
  state.era = r.era;
  for (const c of document.querySelectorAll('[data-group="era"] .chip')) c.classList.toggle("on", c.dataset.v === r.era);
  $("target").value = String(r.target);
  $("any").checked = r.picks === "any";
  if (r.picks !== "any") state.picks = r.picks;
  $("pir").checked = r.priceIsRight;
  $("from-link").hidden = false;
}

async function main() {
  wire();
  const data = await (await fetch("movies.json")).json();
  state.index = buildIndex(data.films, data.fame);
  $("built").textContent = data.built;
  const shared = location.search ? decodeRound(location.search.slice(1), state.index) : null;
  if (shared) applyRound(shared);
  else { rollCategory(); rollTarget(); }
  $("roll-cat").disabled = false;
  $("start").disabled = false;
  renderSetup();
}

main().catch((err) => showError(`Couldn't load the movie list: ${err.message}`));
