// Slot-machine reveal and champion screen shared by the four score games (Movies, NBA Salaries,
// NBA Fantasy, Video Games). Design: docs/briefs/flashy-design.md section 5.
// Each game computes standings first and hands this module plain hands; it only reveals them.
// Every pause goes through fx.wait so Skip and 2x apply; nothing here touches a game's RNG.
import * as fx from "./fx.js";

// ---------- pure helpers (tested in tests/reveal.test.mjs) ----------

// The target line sits at 80% of the track; the last 20% shows up to 25% over.
export function meterState(total, target) {
  if (!(target > 0)) return { ratio: 0, fill: 0, overFill: 0, over: 0, hot: false };
  const ratio = total / target;
  return {
    ratio,
    fill: Math.min(1, ratio) * 0.8,
    overFill: Math.min(1, Math.max(0, ratio - 1) / 0.25),
    over: Math.max(0, total - target),
    hot: ratio >= 0.85,
  };
}

// Roll length per card: slower for the last card and near the target, faster for big crews
// and long hands (the last three cards of a long hand keep the normal pace).
export function countMs({ index, length, players = 1, before = 0, target = 0 }) {
  const final = index === length - 1;
  const near = target > 0 && before >= target * 0.85;
  if (length > 10 && index < length - 3) return 160;
  if (players > 3) return final || near ? 420 : 260;
  return final || near ? 620 : 420;
}

// At most six ticks per roll, progressively further apart.
export const tickTimes = (ms) => [0.08, 0.2, 0.35, 0.53, 0.73, 0.91].map((f) => Math.round(f * ms));

// Index of the pick whose lock first takes a busted hand over the target (-1 if it never busts).
export function bustIndex(values, target, bust) {
  if (!bust) return -1;
  let sum = 0;
  for (const [i, v] of values.entries()) {
    sum += v;
    if (sum > target) return i;
  }
  return values.length - 1;
}

// Fan positions for up to five mini cards: 44px apart, 8 degrees per step, centred.
export function fanLayout(n) {
  const k = Math.min(5, n);
  return Array.from({ length: k }, (_, i) => {
    const off = i - (k - 1) / 2;
    return { x: off * 44, rot: off * 8 };
  });
}

// ---------- DOM ----------

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

let controls = null;

// Skip and 1x/2x bar above the hands list. Built once per page, shown only during playback.
function mountControls(list) {
  if (controls) return controls;
  const bar = el("div", "rv-bar");
  bar.hidden = true;
  const progress = el("span", "rv-progress");
  const speed = el("button", "rv-btn rv-speed");
  speed.type = "button";
  const skip = el("button", "rv-btn rv-skip", "Skip all");
  skip.type = "button";
  const paintSpeed = () => {
    speed.textContent = `${fx.getSpeed()}x`;
    speed.setAttribute("aria-pressed", String(fx.getSpeed() === 2));
    speed.setAttribute("aria-label", `Speed ${fx.getSpeed()}x, tap to switch`);
  };
  speed.addEventListener("click", () => { fx.setSpeed(fx.getSpeed() === 2 ? 1 : 2); paintSpeed(); });
  paintSpeed();
  bar.append(el("span", "rv-label", "The reveal"), progress, speed, skip);
  list.before(bar);
  const live = el("p", "rv-live");
  live.setAttribute("aria-live", "polite");
  list.after(live);
  controls = { bar, progress, skip, live, onSkip: null };
  skip.addEventListener("click", () => controls.onSkip?.());
  // Tap on the reveal area (not a control) skips too.
  list.addEventListener("click", (ev) => {
    if (bar.hidden || ev.target.closest("button, a, input")) return;
    controls.onSkip?.();
  });
  return controls;
}

function buildMeter(binding) {
  const wrap = el("div", "rv-meter-wrap");
  const meter = el("div", `rv-meter${binding ? " rv-binding" : ""}`);
  meter.setAttribute("aria-hidden", "true");
  const under = el("span", "rv-under");
  const over = el("span", "rv-over");
  meter.append(under, over, el("span", "rv-line"), el("span", "rv-crack rv-crack-a"), el("span", "rv-crack rv-crack-b"), el("span", "rv-ring"), el("span", "rv-ring rv-ring-b"));
  const cap = el("div", "rv-cap");
  const caption = el("span", "rv-caption");
  const mark = el("span", "rv-mark");
  cap.append(caption, mark);
  wrap.append(meter, cap);
  return { wrap, under, over, caption, mark };
}

function paintMeter(m, total, target, format, label) {
  if (!m || !(target > 0)) return;
  const s = meterState(total, target);
  m.under.style.transform = `scaleX(${s.fill})`;
  m.under.classList.toggle("hot", s.hot);
  m.over.style.transform = `scaleX(${s.overFill})`;
  m.caption.textContent = s.over > 0 ? `+${format(s.over)} over` : total === target ? "On the number" : `${format(target - total)} to go`;
  m.mark.textContent = `${label} ${format(target)}`;
}

/*
  playReveal({
    list,                 // the <ol id="hands">
    hands: [{ name, picks: [{ value, title, sub?, tone?, lead?(locked) -> Node, detail? -> Node }],
              bust, deadOn, points, stamp: { text, bust?, detail? } }],
    target,               // number, or "best" (highest completed total so far, NBA Fantasy)
    binding,              // over the target busts (coral) rather than just runs over (cyan)
    format,               // value -> display string, used for picks and totals
    meterLabel,           // "Target" or "Score to beat"
    result,               // { rows (best first), winners, allBust } from the game's standings()
  })
  Resolves once every hand is shown and the cards sit in standings order.
*/
export async function playReveal({ list, hands, target, binding, format = String, meterLabel = "Target", result }) {
  const c = mountControls(list);
  fx.endSkip();
  let skipped = false;
  const timers = new Set();
  c.onSkip = () => {
    if (skipped) return;
    skipped = true;
    for (const t of timers) clearTimeout(t);
    timers.clear();
    fx.skip();
  };
  c.bar.hidden = false;
  list.replaceChildren();
  const cards = new Map();
  const heads = new Map();
  const totals = [];
  try {
    for (const [hi, h] of hands.entries()) {
      c.progress.textContent = hands.length > 1 ? `Player ${hi + 1} of ${hands.length}` : "";
      for (const prev of cards.values()) prev.classList.add("rv-collapsed");
      const goal = target === "best" ? (totals.length ? Math.max(...totals) : null) : target;
      const card = el("li", "hand rv-hand");
      const head = el("div", "hand-head rv-head");
      const stampSlot = el("span", "rv-stamp-slot");
      const total = el("span", "total", format(0));
      head.append(el("strong", null, h.name), stampSlot, total);
      const meter = goal > 0 ? buildMeter(binding) : null;
      const picks = el("ul", "hand-films");
      card.append(head);
      if (meter) card.append(meter.wrap);
      const first = !meter && target === "best" ? el("p", "rv-first sub", "Sets the score to beat.") : null;
      if (first) card.append(first);
      card.append(picks);
      list.append(card);
      cards.set(h.name, card);
      heads.set(card, head);
      if (!fx.isSkipping()) card.scrollIntoView({ behavior: fx.reducedMotion() ? "auto" : "smooth", block: "nearest" });
      paintMeter(meter, 0, goal, format, meterLabel);

      const values = h.picks.map((p) => p.value);
      const crack = binding && goal > 0 ? bustIndex(values, goal, h.bust) : -1;
      let sum = 0;
      for (const [i, p] of h.picks.entries()) {
        const li = el("li", "hf rv-pick fx-pop");
        const lead = p.lead ? p.lead(false) : null;
        const title = el("span", "hf-title", p.title);
        if (p.sub) title.append(el("span", "hf-season", ` ${p.sub}`));
        const score = el("span", "hf-score rv-rolling", "??");
        if (lead) li.append(lead);
        li.append(title, score);
        picks.append(li);
        fx.sound.play("flip");
        await fx.wait(100);
        const before = sum;
        const ms = countMs({ index: i, length: h.picks.length, players: hands.length, before, target: goal || 0 });
        for (const t of tickTimes(ms)) {
          const id = setTimeout(() => { timers.delete(id); fx.sound.play("tick"); }, t / fx.getSpeed());
          timers.add(id);
        }
        await fx.countUp(score, p.value, {
          ms, format, tick: false,
          onTick: (v) => { total.textContent = format(before + v); paintMeter(meter, before + v, goal, format, meterLabel); },
        });
        sum = before + p.value;
        // Locked: now the score may show its colour, icon and detail.
        score.classList.remove("rv-rolling");
        if (p.tone) score.classList.add(...p.tone.split(" "));
        if (p.lead) li.firstChild.replaceWith(p.lead(true));
        if (p.detail) title.after(p.detail());
        c.live.textContent = `${h.name}: ${p.title}, ${format(p.value)}. Total ${format(sum)}.`;
        if (i === crack) {
          card.classList.add("rv-bust");
          fx.sound.play("bust");
          await fx.wait(100);
          stampSlot.replaceChildren(el("span", "rv-bust-stamp fx-pop", "Bust"));
          await fx.wait(200);
        } else {
          await fx.wait(160);
        }
      }
      totals.push(sum);
      first?.remove();
      const stamp = el("span", h.stamp.bust ? "stamp bust" : "stamp", h.stamp.text);
      card.append(stamp);
      if (h.stamp.detail) card.append(el("span", "rv-detail", h.stamp.detail));
      if (h.deadOn) {
        card.classList.add("rv-dead");
        fx.sound.play("win");
        await fx.banner(h.points === 2 ? "Dead on +2" : "Dead on", { tone: "gold", ms: 760 });
      } else {
        await fx.wait(450);
      }
    }
  } finally {
    for (const t of timers) clearTimeout(t);
    c.bar.hidden = true;
    c.onSkip = null;
  }

  // Final standings: winners open with a gold rim, everyone else folds to one line.
  for (const [name, card] of cards) {
    const won = result.winners.includes(name);
    card.classList.toggle("winner", won);
    card.classList.toggle("rv-collapsed", !won && cards.size > 1);
    if (won && result.allBust && cards.size > 1) card.append(el("p", "rv-note", "Everyone went over. Closest wins."));
    const head = heads.get(card);
    head.setAttribute("role", "button");
    head.tabIndex = 0;
    head.setAttribute("aria-expanded", String(!card.classList.contains("rv-collapsed")));
    const toggle = () => {
      card.classList.toggle("rv-collapsed");
      head.setAttribute("aria-expanded", String(!card.classList.contains("rv-collapsed")));
    };
    head.addEventListener("click", toggle);
    head.addEventListener("keydown", (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); toggle(); } });
  }
  const ordered = result.rows.map((r) => cards.get(r.name)).filter(Boolean);
  const animate = !skipped && !fx.reducedMotion();
  const first = animate ? new Map(ordered.map((card) => [card, card.getBoundingClientRect().top])) : null;
  list.replaceChildren(...ordered);
  if (animate) {
    const moved = [];
    for (const card of ordered) {
      const dy = first.get(card) - card.getBoundingClientRect().top;
      if (!dy) continue;
      card.style.transition = "none";
      card.style.transform = `translateY(${dy}px)`;
      moved.push(card);
    }
    void list.offsetWidth;
    for (const card of moved) {
      card.style.transition = `transform ${300 / fx.getSpeed()}ms var(--ease-smooth)`;
      card.style.transform = "";
    }
    await fx.wait(300);
    for (const card of moved) card.style.transition = "";
  }
  fx.endSkip();
  c.live.textContent = `Winner: ${result.winners.join(" and ")}.`;
}

/*
  celebrate(verdict, { kind, cards, note })
  kind: "champion" (match won, or a multiplayer single round), "round" (a match round), "solo",
        "solo-dead" (solo dead on). cards: [{ value, label }] for the champion's fan.
  The verdict is already fully rendered and usable; this only decorates it.
*/
export function celebrate(verdict, { kind, cards = [], note = "" }) {
  for (const old of verdict.querySelectorAll(".rv-fan-wrap, .rv-roundstamp")) old.remove();
  const name = document.getElementById("w-name");
  verdict.classList.toggle("rv-champion", kind === "champion");
  const reduced = fx.reducedMotion();
  if (kind === "round") {
    const s = el("span", "rv-roundstamp fx-pop", "Round win");
    name.before(s);
  }
  if (kind === "champion" && cards.length) {
    const wrap = el("div", "rv-fan-wrap");
    const fan = el("div", "rv-fan");
    fan.setAttribute("aria-hidden", "true");
    const spots = fanLayout(cards.length);
    for (const [i, spot] of spots.entries()) {
      const card = el("div", String(cards[i].value).length > 4 ? "rv-mini rv-wide" : "rv-mini");
      card.style.setProperty("--x", `${spot.x}px`);
      card.style.setProperty("--rot", `${spot.rot}deg`);
      card.style.setProperty("--i", String(i));
      card.append(el("strong", null, cards[i].value), el("span", null, cards[i].label));
      fan.append(card);
    }
    wrap.append(fan);
    if (cards.length > 5) wrap.append(el("p", "rv-more", `+${cards.length - 5} more`));
    if (note) wrap.append(el("p", "rv-fan-note", note));
    const listing = el("ul", "rv-sr");
    for (const cd of cards) listing.append(el("li", null, `${cd.label}: ${cd.value}`));
    wrap.append(listing);
    name.after(wrap);
  }
  if (reduced) return;
  // Timeline from the design doc: gains pulse, name pops, fan opens, confetti from both corners.
  const play = (cls, nodes) => nodes.forEach((n) => { n.classList.remove(cls); void n.offsetWidth; n.classList.add(cls); });
  setTimeout(() => play("fx-count", [...verdict.querySelectorAll(".sb-gain")]), 80);
  if (kind === "round") return;
  if (kind === "solo") return;
  setTimeout(() => play("fx-pop", [name]), 180);
  setTimeout(() => verdict.querySelector(".rv-fan")?.classList.add("rv-open"), 300);
  setTimeout(() => {
    fx.sound.play("win");
    const colors = ["#e8b33d", "#f3e6c8", "#ff8b80", "#8fe4ff"];
    const burst = (x, dir) => Array.from({ length: 21 }, () => ({
      x, y: 24,
      vx: dir * (2 + Math.random() * 6),
      vy: -Math.random() * 6 - 1,
      color: colors[Math.floor(Math.random() * colors.length)],
      life: 72, size: 8,
    }));
    fx.emit([...burst(12, 1), ...burst(innerWidth - 12, -1)]);
  }, 400);
}
