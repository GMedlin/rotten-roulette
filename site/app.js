import {
  buildIndex, makeChallenge, winnerOf, vetoFilm, ruleText, headline, encodeChallenge, decodeChallenge,
} from "./game.js";

const $ = (id) => document.getElementById(id);
const state = { index: null, challenge: null, call: null, revealed: false, mode: "surprise", era: "1980" };

const CALLED_IT = ["Called it. Your pick, your popcorn.", "Called it. Insufferable for the rest of the night.", "Nailed it. Take a victory lap to the fridge."];
const MISSED_IT = ["Wrong. You're buying the next round.", "Missed. You're on snack duty.", "Wrong. Hand over the remote and sit down."];
const NO_CALL = ["The Tomatometer has spoken. No arguments.", "Settled. No 45 minutes of scrolling tonight."];
const pickLine = (lines) => lines[Math.floor(Math.random() * lines.length)];

function toast(msg) {
  const t = $("toast");
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { t.hidden = true; }, 2200);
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

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

function showChallenge(c, { fromLink = false } = {}) {
  state.challenge = c;
  state.call = null;
  state.revealed = false;
  history.replaceState(null, "", `?${encodeChallenge(c)}`);
  const hl = headline(c);
  $("hl-label").textContent = hl.label;
  $("hl-value").textContent = hl.value;
  $("rule").textContent = ruleText(c);
  $("hint").textContent = fromLink
    ? "One of the guys sent this. Tap the one you think wins, then reveal."
    : "Tap the one you think wins. Veto anything nobody will watch.";
  $("setup").hidden = true;
  $("board").hidden = false;
  $("actions").hidden = false;
  $("verdict").hidden = true;
  renderFilms();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function renderFilms() {
  const list = $("films");
  list.replaceChildren();
  const winner = state.revealed ? winnerOf(state.challenge, state.index) : null;
  for (const id of state.challenge.films) {
    const f = state.index.byId.get(id);
    const li = el("li", "film");
    li.dataset.id = id;
    if (state.call === id) li.classList.add("called");
    if (winner && winner.id === id) li.classList.add("winner");
    const meter = el("div", "meter");
    meter.append(icon("tomato"), el("span", "pct", "?"));
    const body = el("div", "body");
    body.append(el("h3", null, f.title));
    const who = f.directors.length ? ` · ${f.directors.slice(0, 2).join(", ")}` : "";
    body.append(el("p", "meta", `${f.year}${who}`));
    if (state.call === id) body.append(el("p", "badge", "Your call"));
    li.append(meter, body);
    if (!state.revealed) {
      const veto = el("button", "veto", "Veto");
      veto.addEventListener("click", (ev) => { ev.stopPropagation(); doVeto(id); });
      li.append(veto);
      li.addEventListener("click", () => {
        state.call = state.call === id ? null : id;
        renderFilms();
      });
    } else {
      setScore(meter, f.score, false);
    }
    list.append(li);
  }
}

function setScore(meter, score, animate) {
  const fresh = score >= 60;
  meter.replaceChildren(icon(fresh ? "tomato" : "splat"), el("span", "pct", animate ? "0%" : `${score}%`));
  meter.classList.add("shown", fresh ? "fresh" : "rotten");
  if (!animate) return Promise.resolve();
  const pct = meter.querySelector(".pct");
  return new Promise((resolve) => {
    const start = performance.now();
    const dur = 900;
    const step = (now) => {
      const k = Math.min(1, (now - start) / dur);
      pct.textContent = `${Math.round(score * (1 - (1 - k) ** 3))}%`;
      if (k < 1) requestAnimationFrame(step); else resolve();
    };
    requestAnimationFrame(step);
  });
}

async function reveal() {
  if (state.revealed) return;
  state.revealed = true;
  $("actions").hidden = true;
  const cards = [...$("films").children];
  for (const li of cards) {
    li.querySelector(".veto")?.remove();
    li.classList.add("locked");
  }
  for (const li of cards) {
    const f = state.index.byId.get(li.dataset.id);
    li.classList.add("flip");
    await setScore(li.querySelector(".meter"), f.score, true);
    if (state.challenge.rule === "closest") {
      const off = Math.abs(f.score - state.challenge.target);
      li.querySelector(".body").append(el("p", "off", off === 0 ? "Dead on." : `${off} off`));
    }
    await new Promise((r) => setTimeout(r, 350));
  }
  const w = winnerOf(state.challenge, state.index);
  cards.find((li) => li.dataset.id === w.id).classList.add("winner");
  $("v-title").textContent = `${w.title} (${w.year})`;
  $("v-call").textContent = state.call == null ? pickLine(NO_CALL) : state.call === w.id ? pickLine(CALLED_IT) : pickLine(MISSED_IT);
  const q = encodeURIComponent(`${w.title} ${w.year}`);
  $("v-watch").href = `https://www.justwatch.com/us/search?q=${encodeURIComponent(w.title)}`;
  $("v-rt").href = `https://www.rottentomatoes.com/search?search=${q}`;
  $("verdict").hidden = false;
  $("verdict").scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function doVeto(id) {
  const next = vetoFilm(state.challenge, state.index, id);
  if (!next) { toast("Nothing left in the pool. Spin again."); return; }
  if (state.call === id) state.call = null;
  state.challenge = next;
  history.replaceState(null, "", `?${encodeChallenge(next)}`);
  renderFilms();
  toast("Vetoed. Fresh one off the shelf.");
}

function spin() {
  const name = $("name").value.trim();
  const c = makeChallenge(state.index, { mode: state.mode, era: state.era, name });
  if (c.error) {
    $("error").textContent = c.error;
    $("error").hidden = false;
    return;
  }
  $("error").hidden = true;
  showChallenge(c);
}

async function share() {
  const url = `${location.origin}${location.pathname}?${encodeChallenge(state.challenge)}`;
  const hl = headline(state.challenge);
  const text = `Movie night: ${hl.value}. ${ruleText(state.challenge)} Make your call.`;
  if (navigator.share) {
    try { await navigator.share({ title: "Rotten Roulette", text, url }); } catch { /* cancelled */ }
    return;
  }
  await navigator.clipboard.writeText(`${text} ${url}`);
  toast("Link copied. Paste it in the group text.");
}

function backToSetup() {
  history.replaceState(null, "", location.pathname);
  $("board").hidden = true;
  $("setup").hidden = false;
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function wireChips() {
  for (const group of document.querySelectorAll(".chips")) {
    group.addEventListener("click", (ev) => {
      const b = ev.target.closest(".chip");
      if (!b) return;
      for (const c of group.children) c.classList.toggle("on", c === b);
      state[group.dataset.group] = b.dataset.v;
    });
  }
}

async function main() {
  wireChips();
  $("spin").addEventListener("click", spin);
  $("respin").addEventListener("click", spin);
  $("again").addEventListener("click", backToSetup);
  $("reveal").addEventListener("click", reveal);
  $("share").addEventListener("click", share);
  $("name").addEventListener("keydown", (ev) => { if (ev.key === "Enter") spin(); });

  const data = await (await fetch("movies.json")).json();
  state.index = buildIndex(data.films, data.fame);
  $("built").textContent = data.built;
  const dl = $("names");
  for (const n of state.index.names) dl.append(new Option(n));
  $("spin").disabled = false;
  $("spin").textContent = "Spin";

  const shared = location.search ? decodeChallenge(location.search.slice(1), state.index) : null;
  if (shared) showChallenge(shared, { fromLink: true });
}

main().catch((err) => {
  $("error").textContent = `Couldn't load the movie list: ${err.message}`;
  $("error").hidden = false;
});
