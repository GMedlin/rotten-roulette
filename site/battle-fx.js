// Battle Sim presentation: emblems, rarity, betting arithmetic, announcer lines (pure, tested in
// tests/battle-fx.test.mjs) and the arena's DOM effects (only touch the document when called).
// Spec: docs/briefs/flashy-design.md sections 3 and 4. Nothing here consumes a simulation RNG:
// visual jitter uses Math.random, and every result comes from battle-game.js before playback.

import { crewBattle, maxHp, pct } from "./battle-game.js";
import { wait, isSkipping, getSpeed, reducedMotion, sound, emit, floater, flash, shake } from "./fx.js";

// ---------- pure: emblems ----------

export const ELEMENTS = new Set(["fire", "ice", "water", "electric", "magic", "holy", "dark", "undead", "tech", "psychic", "godlike"]);
export const BODIES = ["giant", "tiny", "robot", "beast", "flying", "undead"];
export const TAG_COLOR = {
  fire: "#ff7958", ice: "#a5eaff", water: "#68baff", electric: "#ffe663", magic: "#c49aff", holy: "#fff0b6",
  dark: "#af8ce7", undead: "#b0c6aa", tech: "#64e5e8", robot: "#a9bdd6", gun: "#ffc276", blade: "#e5edf7",
  brawler: "#ef9c72", flying: "#a8deeb", giant: "#d6a078", tiny: "#f7b8db", beast: "#ebae78", stealth: "#9fa5c3",
  psychic: "#f39bd9", godlike: "#ffe395", speedster: "#83f0cf", ranged: "#e6c99e",
};
// Most fighters have no body tag; their silhouette comes from their first tag of any kind.
const TAG_SHAPE = {
  fire: "beast", ice: "tiny", water: "default", electric: "flying", magic: "flying", holy: "undead",
  dark: "undead", tech: "robot", gun: "robot", blade: "default", brawler: "giant", stealth: "tiny",
  psychic: "flying", godlike: "giant", speedster: "flying", ranged: "robot",
};
export const SHAPES = {
  default: { w: 82, d: "M25 8H75L96 50 75 92H25L4 50Z" },
  giant: { w: 104, d: "M16 14H84L98 34V80L80 94H20L2 80V34Z" },
  tiny: { w: 58, d: "M50 4L94 50 50 96 6 50Z" },
  robot: { w: 86, d: "M20 8H80L92 20V80L80 92H20L8 80V20Z" },
  beast: { w: 88, d: "M8 12L32 24 50 6 68 24 92 12 86 72 50 96 14 72Z" },
  flying: { w: 98, d: "M2 20L32 30 50 12 68 30 98 20 78 64 50 90 22 64Z" },
  undead: { w: 80, d: "M12 12H88V62L66 86 55 76 46 96 12 62Z" },
};

// FNV-1a: a stable hue for fighters with no elemental tag.
export function hashId(id) {
  let h = 0x811c9dc5;
  for (const ch of String(id)) h = Math.imul(h ^ ch.codePointAt(0), 0x01000193) >>> 0;
  return h >>> 0;
}

export function emblemSpec(f) {
  const element = f.tags.find((t) => ELEMENTS.has(t));
  const body = BODIES.find((t) => f.tags.includes(t));
  const shape = body ?? TAG_SHAPE[f.tags[0]] ?? "default";
  const words = f.name.trim().split(/\s+/u);
  const initials = words.length > 1
    ? [Array.from(words[0])[0], Array.from(words.at(-1))[0]].join("")
    : Array.from(words[0]).slice(0, 2).join("");
  const tint = element ? TAG_COLOR[element] : `hsl(${hashId(f.id) % 360} 70% 64%)`;
  return {
    shape, element: element ?? null, tint, initials: initials.toUpperCase(),
    marks: f.tags.filter((t) => t !== element && t !== body).slice(0, 2),
  };
}

// ---------- pure: rarity by fame rank within the deal's source ----------

export const TIERS = [
  { key: "legend", label: "Legend", upto: 30 },
  { key: "headliner", label: "Headliner", upto: 100 },
  { key: "star", label: "Star", upto: 200 },
  { key: "featured", label: "Featured", upto: 300 },
  { key: "regular", label: "Regular", upto: Infinity },
];
// source: the fighters the pool was dealt from. Same order as battle-game.js famous().
export function rarityMap(source) {
  const ranked = source.slice().sort((a, b) => b.fame - a.fame || (a.id < b.id ? -1 : 1));
  return new Map(ranked.map((f, i) => [f.id, TIERS.find((t) => i < t.upto)]));
}

// ---------- pure: betting ----------

export const ODDS_SAMPLES = 200;
export const VIG = 0.95;
export const BET_SIZES = [50, 100, 250];
export const clampP = (p) => Math.min(0.95, Math.max(0.05, p));

// Squad A's win share over a fixed seed set: the same estimate on every phone.
export function battleOdds(roster, squadA, squadB, samples = ODDS_SAMPLES) {
  let wins = 0;
  for (let s = 1; s <= samples; s++) if (crewBattle(roster, squadA, squadB, s).winner === 0) wins++;
  return wins / samples;
}
export const payoutFor = (stake, p) => Math.floor((stake * VIG) / clampP(p));
export const decimalReturn = (p) => Math.floor((VIG / clampP(p)) * 100) / 100;

// bets: [{ name, side: 0|1, amount }]; pA: squad A's estimate; winner: 0|1 from the sim.
// Debits and credits inside settleOnce, so a reload or a second call never pays twice.
export function settleBets(wallets, id, bets, pA, winner, memo = "Battle Sim bet") {
  const out = bets.map((b) => ({ ...b, won: 0, placed: false }));
  const ran = wallets.settleOnce(id, () => {
    for (const b of out) {
      if (!(b.amount > 0) || !wallets.stake(b.name, b.amount, memo)) continue;
      b.placed = true;
      if (b.side === winner) {
        b.won = payoutFor(b.amount, b.side === 0 ? pA : 1 - pA);
        wallets.payout(b.name, b.won, `${memo} win`);
      }
    }
  });
  return { ran, bets: out };
}

// ---------- pure: playback ----------

export const EVENT_MS = { hit: 300, miss: 260, crit: 480, sig: 980 };
export const LOW_HP = 0.3;
export const UPSET_BELOW = 0.35;

// Rotates through the attacker's tags by attack count; a signature prefers the elemental tag.
export function effectTag(f, attackCount, kind) {
  if (kind === "sig") return f.tags.find((t) => ELEMENTS.has(t)) ?? f.tags[0];
  return f.tags[attackCount % f.tags.length];
}

// ms for one event at 1x: the doc's beat plus reading time when either fighter entered it low.
export function eventMs(ev, prevHp, maxes) {
  const low = prevHp.some((h, i) => h / maxes[i] < LOW_HP);
  return EVENT_MS[ev.kind] + (low ? 120 : 0);
}

export const isUpset = (pWinner) => pWinner < UPSET_BELOW;
// A rounded 35% that is still under the threshold keeps one decimal.
export function chanceText(p) {
  const whole = pct(p);
  return whole === "35%" && p < UPSET_BELOW ? `${(p * 100).toFixed(1)}%` : whole;
}

const NUMS = ["Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];
const spell = (n) => NUMS[n] ?? String(n);

// Announcer lines for the end of a bout; every claim follows from the bout data.
export function boutCalls({ bout, a, b, pWinner }) {
  const out = [];
  const w = bout.winner;
  const left = bout.hp[w];
  if (isUpset(pWinner)) out.push(`That was a ${chanceText(pWinner)} chance.`);
  if (left <= 5) out.push(`${spell(left)} HP left. Still standing.`);
  else if (left === maxHp(w === 0 ? a : b)) out.push("Not a scratch.");
  return out;
}
export function battleCalls({ battle, sizes }) {
  const w = battle.winner;
  return battle.lost[w] === 0 && sizes[1 - w] > 1 ? ["One fighter took the whole squad."] : [];
}
export const entranceCall = (rest) =>
  rest[0] === 0 && rest[1] === 0 ? "Last fighters. No backup on either side."
    : rest[0] === 0 || rest[1] === 0 ? "Last fighter. No backup." : null;

// ---------- DOM: emblems ----------

const SVGNS = "http://www.w3.org/2000/svg";
function svgEl(tag, attrs = {}) {
  const e = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  return e;
}

// opts: { side: 0|1 (mirrors decoration), ticks: stats array for five radial ticks }
export function emblem(f, { side = 0, ticks = null, size } = {}) {
  const s = emblemSpec(f);
  const shape = SHAPES[s.shape];
  const svg = svgEl("svg", { viewBox: "0 0 100 100", "aria-hidden": "true", class: "emblem" });
  svg.style.setProperty("--tint", s.tint);
  svg.style.width = `${size ?? shape.w}px`;
  const flip = side === 1 ? "matrix(-1 0 0 1 100 0)" : null;
  const g = svgEl("g", flip ? { transform: flip } : {});
  g.append(
    svgEl("path", { d: shape.d, fill: "#0e0c0b", transform: "translate(0 4)" }),
    svgEl("path", { d: shape.d, fill: "currentColor", stroke: "#fff6e1", "stroke-opacity": ".4", "stroke-width": "1.5" }),
    svgEl("path", { d: shape.d, fill: "#1f1a16", transform: "translate(6 6) scale(.88)" }),
    svgEl("path", { d: "M30 27H70", stroke: "currentColor", "stroke-width": "3" }),
  );
  s.marks.forEach((t, i) => {
    const x = 50 + (i === 0 ? -7 : 7) * (s.marks.length > 1 ? 1 : 0);
    g.append(svgEl("path", { d: `M${x} 70l3.5 3.5-3.5 3.5-3.5-3.5z`, fill: TAG_COLOR[t] ?? "#c4b49b" }));
  });
  if (ticks) {
    ticks.forEach((v, i) => {
      const ang = (-90 + i * 72) * (Math.PI / 180);
      const r0 = 48, r1 = 48 + 2 + ((v - 1) / 9) * 6;
      g.append(svgEl("line", {
        x1: 50 + r0 * Math.cos(ang), y1: 50 + r0 * Math.sin(ang), x2: 50 + r1 * Math.cos(ang), y2: 50 + r1 * Math.sin(ang),
        stroke: "currentColor", "stroke-width": "3", "stroke-linecap": "round",
      }));
    });
  }
  svg.append(g);
  const text = svgEl("text", { x: 50, y: 61, "text-anchor": "middle", fill: "#fff6e1", "font-size": 32 });
  text.textContent = s.initials;
  svg.append(text);
  return svg;
}

// ---------- DOM: animation helpers ----------

const ms = (t) => t / getSpeed();
const quiet = () => isSkipping() || reducedMotion();

// Web Animation that never blocks playback: callers wait() on their own clock.
function anim(el, frames, dur, opts = {}) {
  if (!el || quiet()) return null;
  try { return el.animate(frames, { duration: ms(dur), easing: "linear", fill: "none", ...opts, delay: ms(opts.delay ?? 0) }); }
  catch { return null; }
}

function layerAt(stage) { return stage.querySelector(".fx-layer"); }

// Temporary element in the stage's fx layer, removed after `life` ms (scaled by speed).
function tmp(stage, html, cls, style, life) {
  const layer = layerAt(stage);
  const e = document.createElement("div");
  e.className = `fxa ${cls}`;
  if (html) e.innerHTML = html;
  Object.assign(e.style, style);
  layer.append(e);
  setTimeout(() => e.remove(), ms(life) + 60);
  return e;
}

// ---------- DOM: the arena ----------

export class Arena {
  constructor(stage) {
    this.stage = stage;
    this.tok = [stage.querySelector("#t0"), stage.querySelector("#t1")];
    this.heavyUntil = 0;
    this.floaters = [0, 0];
  }

  // Token centre in stage percent and viewport px.
  center(side) {
    const t = this.tok[side].querySelector(".tok-art");
    const sr = this.stage.getBoundingClientRect();
    const r = t.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    return { vx: cx, vy: cy, x: ((cx - sr.left) / sr.width) * 100, y: ((cy - sr.top) / sr.height) * 100, px: cx - sr.left, py: cy - sr.top, w: r.width, h: r.height, sw: sr.width };
  }

  setFighter(side, f) {
    const art = this.tok[side].querySelector(".tok-art");
    const svg = emblem(f, { side });
    art.replaceChildren(Object.assign(document.createElement("span"), { className: "token-aura" }), svg);
    art.style.setProperty("--tint", emblemSpec(f).tint);
    this.tok[side].classList.remove("down", "gone");
    this.tok[side].dataset.base = side === 0 ? "solid" : "double";
    // Nameplate sits outside .tok-move, so it stays put through lunges and the KO shatter.
    let plate = this.tok[side].querySelector(".tok-name");
    if (!plate) plate = this.tok[side].appendChild(Object.assign(document.createElement("span"), { className: "tok-name" }));
    plate.className = "tok-name";
    plate.textContent = f.name;
  }

  async entrance(sides = [0, 1]) {
    for (const s of sides) {
      const dir = s === 0 ? -1 : 1;
      anim(this.tok[s].querySelector(".tok-move"), [{ transform: `translateX(${dir * 40}px)`, opacity: 0 }, { transform: "none", opacity: 1 }], 300, { easing: "cubic-bezier(.16,1,.3,1)" });
      this.pulse(s);
    }
    sound.play("whoosh");
    await wait(300);
  }

  pulse(side) {
    anim(this.tok[side].querySelector(".token-aura"), [{ opacity: 0.23 }, { opacity: 0.75 }, { opacity: 0.23 }], 420);
  }

  // Attacker lunge in its own direction; keyframes are px toward the opponent.
  lunge(side, frames, dur) {
    const dir = side === 0 ? 1 : -1;
    anim(this.tok[side].querySelector(".tok-move"), frames.map(([o, x, s = 1]) => ({ offset: o, transform: `translateX(${x * dir}px) scale(${s})` })), dur);
  }
  recoil(side, px, dur, up = 0) {
    const dir = side === 0 ? -1 : 1;
    anim(this.tok[side].querySelector(".tok-move"), [
      { transform: "none" }, { offset: 0.3, transform: `translate(${px * dir}px, ${-up}px)` }, { transform: "none" },
    ], dur, { easing: "cubic-bezier(.16,1,.3,1)" });
  }
  rim(side, color) {
    const art = this.tok[side].querySelector(".tok-art");
    if (isSkipping()) return;
    const r = document.createElement("span");
    r.className = "tok-rim";
    r.style.setProperty("--rim", color);
    art.append(r);
    setTimeout(() => r.remove(), ms(240));
  }

  number(side, text, tone) {
    if (isSkipping() || this.floaters[side] >= 2) return;
    const c = this.center(side);
    this.floaters[side]++;
    setTimeout(() => this.floaters[side]--, 700);
    floater(this.stage, text, { tone, x: c.x, y: Math.max(14, c.y - 34) });
  }

  // One event's choreography at the doc's timings. apply() commits HP and the caption at impact.
  async play(ev, fa, fb, attackCount, apply) {
    const by = ev.by, def = 1 - by;
    const att = by === 0 ? fa : fb;
    const tag = effectTag(att, attackCount, ev.kind);
    const tint = TAG_COLOR[tag] ?? "#e8b33d";
    if (ev.kind === "miss") {
      this.lunge(by, [[0, 0], [0.27, 15], [0.54, 15], [0.92, 0], [1, 0]], 260);
      await wait(70);
      anim(this.tok[def].querySelector(".tok-move"), [{ transform: "none" }, { offset: 0.3, transform: `translate(${def === 0 ? -12 : 12}px,-5px)` }, { transform: "none" }], 190);
      sound.play("whoosh");
      await wait(30);
      apply();
      this.number(def, "MISS", "miss");
      this.whiff(def);
      await wait(160);
      return;
    }
    if (ev.kind === "hit") {
      this.lunge(by, [[0, 0], [0.2, -5, 0.96], [0.37, -5, 0.96], [0.53, 24], [0.77, 24], [0.93, 0], [1, 0]], 300);
      await wait(110);
      apply();
      sound.play("hit");
      this.effect(tag, by, def);
      this.recoil(def, 8, 120);
      this.rim(def, tint);
      this.number(def, `-${ev.dmg}`, "");
      await wait(190);
      return;
    }
    if (ev.kind === "crit") {
      this.lunge(by, [[0, 0], [0.19, -10], [0.31, 32], [0.44, 32], [0.94, 0], [1, 0]], 480);
      this.goldLine(by);
      await wait(150);
      apply();
      sound.play("crit");
      this.number(def, `-${ev.dmg}`, "crit");
      this.effect(tag, by, def);
      flash(this.stage, "var(--gold-hi)", 0.24);
      await wait(60);
      shake(this.stage.querySelector(".stage-art"), 4 / 3);
      this.recoil(def, 14, 240);
      this.rim(def, "#ffe395");
      await wait(270);
      return;
    }
    // Signature: the move name gets its own shot.
    this.pulse(by);
    anim(this.tok[by].querySelector(".tok-move"), [{ transform: "none" }, { offset: 0.1, transform: "scale(1.12)" }, { offset: 0.55, transform: "scale(1.12)" }, { offset: 0.63, transform: `translateX(${by === 0 ? 36 : -36}px) scale(1.12)` }, { offset: 0.71, transform: `translateX(${by === 0 ? 36 : -36}px)` }, { transform: "none" }], 980);
    this.stage.classList.add("dim");
    sound.play("sig");
    await wait(100);
    const banner = this.stage.querySelector(".sig-banner");
    banner.textContent = att.move;
    banner.style.setProperty("--rule", tint);
    banner.classList.toggle("long", att.move.length > 18);
    banner.hidden = false;
    anim(banner, [{ transform: "translateX(-105%)", opacity: 0 }, { offset: 0.18, transform: "none", opacity: 1 }, { offset: 0.82, transform: "none", opacity: 1 }, { transform: "translateX(105%)", opacity: 0 }], 520);
    await wait(Math.max(440, 240 * getSpeed())); // the frozen read stays at least 240ms at 2x
    banner.hidden = true;
    await wait(80);
    apply();
    this.effect(tag, by, def);
    const second = att.tags.find((t) => t !== tag);
    if (second) this.effect(second, by, def, true);
    this.number(def, `-${ev.dmg}`, "crit");
    this.rim(def, tint);
    await wait(80);
    this.recoil(def, 16, 200);
    this.stage.classList.remove("dim");
    await wait(280);
  }

  goldLine(side) {
    if (quiet()) return;
    const c = this.center(side);
    const e = tmp(this.stage, "", "gold-line", { left: `${c.px - 30}px`, top: `${c.py + c.h / 2 + 2}px` }, 200);
    anim(e, [{ opacity: 0, transform: "scaleX(.2)" }, { opacity: 1, transform: "none" }, { opacity: 0 }], 200);
  }

  whiff(side) {
    if (quiet()) return;
    const c = this.center(side);
    const e = tmp(this.stage, "", "whiff", { left: `${c.px - 40}px`, top: `${c.py - 10}px` }, 220);
    anim(e, [{ opacity: 0, transform: "translateX(-20px)" }, { opacity: 0.8 }, { opacity: 0, transform: "translateX(30px)" }], 220);
  }

  // ---------- 22 tag effects: one per tag, canvas through fx.emit or a short CSS/SVG piece ----------

  effect(tag, by, def, accent = false) {
    if (quiet()) return;
    const A = this.center(by), D = this.center(def);
    const heavy = ["fire", "giant", "godlike"].includes(tag);
    const now = performance.now();
    if (heavy) {
      if (now < this.heavyUntil) return; // one H effect at a time
      this.heavyUntil = now + ms(420);
    }
    const color = TAG_COLOR[tag] ?? "#e8b33d";
    const dir = by === 0 ? 1 : -1;
    const rnd = (a, b) => a + Math.random() * (b - a);
    const n = (k) => (accent ? Math.ceil(k / 2) : k);
    const at = (x, y, w = 0, h = 0) => ({ left: `${x - w / 2}px`, top: `${y - h / 2}px`, width: w ? `${w}px` : undefined, height: h ? `${h}px` : undefined });
    const svgPiece = (w, h, inner, life, frames, x = D.px, y = D.py) => {
      const e = tmp(this.stage, `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" style="color:${color}">${inner}</svg>`, "fx-svg", at(x, y, w, h), life);
      anim(e, frames, life);
      return e;
    };
    const fade = (from = "scale(.6)", to = "scale(1.1)") => [{ opacity: 0, transform: from }, { offset: 0.2, opacity: 1 }, { opacity: 0, transform: to }];
    switch (tag) {
      case "fire":
        return emit(Array.from({ length: n(10) }, () => ({ x: D.vx + rnd(-14, 14), y: D.vy + rnd(-6, 10), vx: rnd(-1.2, 1.2), vy: rnd(-3.6, -1.6), g: 0.02, life: 22, color: Math.random() < 0.5 ? color : "#e0362c", size: rnd(3, 6), shape: "dot" })));
      case "ice":
        return emit(Array.from({ length: n(6) }, (_, i) => { const a = (i / 6) * 6.28 + rnd(0, 0.5); return { x: D.vx, y: D.vy, vx: Math.cos(a) * 3.6, vy: Math.sin(a) * 3.6, g: 0.05, life: 18, color, size: 8, shape: "rect" }; }));
      case "water":
        for (const d of [0, 80]) { const e = tmp(this.stage, "", "ring water", at(D.px, D.py + D.h / 3, 70, 22), 340 + d); anim(e, [{ opacity: 0.9, transform: "scale(.4)" }, { opacity: 0, transform: "scale(1.6)" }], 340, { delay: d }); }
        return;
      case "electric": {
        const x1 = A.px, x2 = D.px, y = (A.py + D.py) / 2, w = Math.abs(x2 - x1) || 1;
        const pts = (o) => Array.from({ length: 7 }, (_, i) => `${(i / 6) * w},${20 + (i % 2 ? -1 : 1) * rnd(4, 12) + o}`).join(" ");
        return svgPiece(w, 40, `<polyline points="${pts(-3)}" fill="none" stroke="currentColor" stroke-width="3"/><polyline points="${pts(4)}" fill="none" stroke="#fff6e1" stroke-width="1.5"/>`, 160, [{ opacity: 1 }, { opacity: 0 }], Math.min(x1, x2) + w / 2, y);
      }
      case "magic":
        return svgPiece(80, 80, [0, 120, 240].map((r) => `<circle cx="40" cy="40" r="30" fill="none" stroke="currentColor" stroke-width="4" stroke-dasharray="40 149" transform="rotate(${r} 40 40)"/>`).join(""), 320, [{ opacity: 0, transform: "rotate(0) scale(1.3)" }, { offset: 0.3, opacity: 1 }, { opacity: 0, transform: "rotate(120deg) scale(.7)" }]);
      case "holy": {
        const e = tmp(this.stage, "", "beam", at(D.px, D.py - 20, 18, 140), 280);
        anim(e, [{ opacity: 0, transform: "scaleY(.2)" }, { offset: 0.3, opacity: 1, transform: "none" }, { opacity: 0 }], 280);
        const r = tmp(this.stage, "", "ring holy", at(D.px, D.py, 60, 60), 280);
        return anim(r, fade("scale(.5)", "scale(1.3)"), 280);
      }
      case "dark":
        return emit(Array.from({ length: n(8) }, (_, i) => { const a = (i / 8) * 6.28; return { x: D.vx + Math.cos(a) * 44, y: D.vy + Math.sin(a) * 44, vx: -Math.cos(a) * 2.4, vy: -Math.sin(a) * 2.4, g: 0, life: 18, color, size: 7, shape: "rect" }; }));
      case "undead": {
        const ghost = this.tok[def].querySelector(".emblem")?.cloneNode(true);
        if (!ghost) return;
        const e = tmp(this.stage, "", "fx-ghost", at(D.px, D.py, D.w, D.h), 280);
        e.append(ghost);
        return anim(e, [{ opacity: 0.55, transform: "none" }, { opacity: 0, transform: `translateX(${-dir * 18}px)` }], 280);
      }
      case "tech":
        return emit(Array.from({ length: n(8) }, (_, i) => { const a = (i % 4) * 1.5708; return { x: D.vx + rnd(-6, 6), y: D.vy + rnd(-6, 6), vx: Math.round(Math.cos(a)) * rnd(2, 4), vy: Math.round(Math.sin(a)) * rnd(2, 4), g: 0, life: 14, color, size: 5, shape: "rect" }; }));
      case "robot":
        return emit(Array.from({ length: n(6) }, () => ({ x: D.vx, y: D.vy, vx: rnd(-3, 3), vy: rnd(-5, -2.5), g: 0.45, life: 18, color, size: 7, shape: "rect" })));
      case "gun": {
        const w = Math.abs(D.px - A.px) || 1;
        svgPiece(w, 10, `<line x1="0" y1="5" x2="${w}" y2="5" stroke="currentColor" stroke-width="2" stroke-dasharray="3 6"/>`, 120, [{ opacity: 1 }, { opacity: 0 }], (A.px + D.px) / 2, D.py);
        return svgPiece(40, 40, `<path d="M20 2 24 16 38 20 24 24 20 38 16 24 2 20 16 16Z" fill="currentColor"/>`, 120, fade("scale(.4)", "scale(1.2)"));
      }
      case "blade":
        return svgPiece(80, 80, `<path d="M8 72Q40 40 72 8Q46 46 8 72Z" fill="currentColor" stroke="#fff6e1" stroke-width="1"/>`, 170, [{ opacity: 0, transform: "translate(-12px,12px)" }, { offset: 0.25, opacity: 1 }, { opacity: 0, transform: "translate(12px,-12px)" }]);
      case "brawler":
        for (const [d, s] of [[0, 46], [60, 70]]) { const e = tmp(this.stage, "", "ring brawl", at(D.px, D.py, s, s), 210 + d); anim(e, fade("scale(.5)", "scale(1.2)"), 210, { delay: d }); }
        return;
      case "flying":
        return svgPiece(70, 60, [10, 28, 46].map((y) => `<path d="M6 ${y}Q35 ${y - 14} 64 ${y}" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>`).join(""), 260, [{ opacity: 0, transform: "translateY(10px)" }, { offset: 0.3, opacity: 1 }, { opacity: 0, transform: "translateY(-24px)" }]);
      case "giant":
        shake(this.stage.querySelector(".stage-art"), 0.8);
        return emit([
          ...Array.from({ length: n(8) }, () => ({ x: D.vx + rnd(-30, 30), y: D.vy + D.h / 2, vx: rnd(-1.5, 1.5), vy: rnd(-4, -2), g: 0.3, life: 20, color, size: 4, shape: "dot" })),
          { x: D.vx - 4, y: D.vy + D.h / 2 + 2, vx: -3, vy: 0.2, g: 0, life: 20, color: "#0e0c0b", shape: "line" },
          { x: D.vx + 4, y: D.vy + D.h / 2 + 2, vx: 3, vy: 0.3, g: 0, life: 20, color: "#0e0c0b", shape: "line" },
        ]);
      case "tiny":
        return svgPiece(50, 50, `<circle cx="25" cy="25" r="9" fill="none" stroke="currentColor" stroke-width="3"/><circle cx="25" cy="25" r="16" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M25 2V8M25 42V48M2 25H8M42 25H48" stroke="currentColor" stroke-width="3"/>`, 160, fade("scale(.4)", "scale(1.2)"));
      case "beast":
        [0, 1, 2].forEach((i) => {
          const e = tmp(this.stage, `<svg viewBox="0 0 60 60" width="60" height="60" style="color:${color}"><path d="M${12 + i * 14} 6L${4 + i * 14} 54" stroke="currentColor" stroke-width="4" stroke-linecap="round"/></svg>`, "fx-svg", at(D.px, D.py, 60, 60), 240);
          anim(e, [{ opacity: 0, transform: "translateY(-10px)" }, { offset: 0.25, opacity: 1 }, { opacity: 0, transform: "translateY(6px)" }], 180, { delay: i * 30 });
        });
        return;
      case "stealth": {
        const ghost = this.tok[by].querySelector(".emblem")?.cloneNode(true);
        if (!ghost) return;
        const e = tmp(this.stage, "", "fx-ghost", at(A.px, A.py, A.w, A.h), 220);
        e.append(ghost);
        return anim(e, [{ opacity: 0.45 }, { opacity: 0 }], 220);
      }
      case "psychic":
        return svgPiece(60, 60, [10, 18, 26].map((r) => `<path d="M${30 - r * 0.2} ${30 - r}A${r} ${r} 0 0 1 ${30 - r * 0.2} ${30 + r}" fill="none" stroke="currentColor" stroke-width="3"/>`).join(""), 300, [{ opacity: 0, transform: `translateX(${-dir * 40}px) scaleX(${dir})` }, { offset: 0.3, opacity: 1 }, { opacity: 0, transform: `translateX(${dir * 6}px) scaleX(${dir})` }]);
      case "godlike":
        svgPiece(40, 24, `<path d="M4 20L8 6 15 14 20 2 25 14 32 6 36 20Z" fill="currentColor"/>`, 400, [{ opacity: 0 }, { offset: 0.2, opacity: 1 }, { offset: 0.8, opacity: 1 }, { opacity: 0 }], D.px, D.py - D.h / 2 - 12);
        return emit(Array.from({ length: n(12) }, (_, i) => { const a = (i / 12) * 6.28; return { x: D.vx, y: D.vy, vx: Math.cos(a) * 4.5, vy: Math.sin(a) * 4.5, g: 0, life: 22, color, shape: "line" }; }));
      case "speedster":
        return emit(Array.from({ length: n(8) }, () => ({ x: A.vx - dir * rnd(10, 40), y: A.vy + rnd(-A.h / 3, A.h / 3), vx: -dir * rnd(3, 5), vy: 0, g: 0, life: 11, color, shape: "line" })));
      case "ranged":
        return emit(Array.from({ length: n(3) }, (_, i) => ({ x: A.vx + dir * 20, y: A.vy - 10 + i * 10, vx: dir * ((D.vx - A.vx) * dir - 20) / 13, vy: 0, g: 0, life: 13, color, size: 7, shape: "rect" })));
      default:
        return undefined;
    }
  }

  // ---------- endings ----------

  shatter(side) {
    const art = this.tok[side].querySelector(".tok-art");
    const svg = art.querySelector(".emblem");
    if (!svg || quiet()) { this.tok[side].classList.add("gone"); return; }
    const c = this.center(side);
    const polys = ["50% 50%,0 0,50% 0", "50% 50%,50% 0,100% 0,100% 30%", "50% 50%,100% 30%,100% 100%", "50% 50%,100% 100%,40% 100%", "50% 50%,40% 100%,0 100%,0 60%", "50% 50%,0 60%,0 0"];
    polys.forEach((p, i) => {
      const e = tmp(this.stage, "", "shard", at0(c), 400);
      e.style.clipPath = `polygon(${p})`;
      e.append(svg.cloneNode(true));
      const a = (i / 6) * 6.28 - 1.2;
      const d = 12 + Math.random() * 30;
      anim(e, [{ transform: "none", opacity: 1 }, { transform: `translate(${Math.cos(a) * d}px, ${Math.sin(a) * d + 24}px) rotate(${(Math.random() - 0.5) * 70}deg)`, opacity: 0 }], 340, { easing: "cubic-bezier(.16,1,.3,1)" });
    });
    this.tok[side].classList.add("gone");
    function at0(cc) { return { left: `${cc.px - cc.w / 2}px`, top: `${cc.py - cc.h / 2}px`, width: `${cc.w}px`, height: `${cc.h}px` }; }
  }

  // KO or TIME: the word slams into the loser's half and stays; both nameplates stay,
  // the loser's dimmed and the winner's lit gold.
  async ending(bout, winnerName) {
    const loser = 1 - bout.winner;
    const slam = this.stage.querySelector(".ko-slam");
    slam.className = `ko-slam side-${bout.ko ? loser : "mid"}`;
    if (bout.ko) {
      await wait(180);
      sound.play("ko");
      this.shatter(loser);
      await wait(100);
    } else {
      sound.play("lock");
    }
    slam.textContent = bout.ko ? "KO" : "TIME";
    slam.hidden = false;
    anim(slam, [{ opacity: 0, transform: "scale(1.8)" }, { opacity: 1, transform: "scale(.96)" }, { transform: "none" }], 180, { easing: "cubic-bezier(.2,.9,.25,1.25)" });
    this.rim(bout.winner, "#ffe395");
    this.tok[loser].querySelector(".tok-name")?.classList.add("lost");
    const plate = this.tok[bout.winner].querySelector(".tok-name");
    if (plate) { plate.classList.add("won"); plate.textContent = `${winnerName} wins`; }
    await wait(bout.ko ? 620 : 600);
  }

  clearEnding() {
    const slam = this.stage.querySelector(".ko-slam");
    slam.hidden = true;
    slam.textContent = "";
    // The winner stays on in a crew battle: their plate goes back to just the name.
    for (const t of this.tok) {
      const plate = t.querySelector(".tok-name");
      if (plate?.classList.contains("won")) plate.textContent = plate.textContent.replace(/ wins$/, "");
      plate?.classList.remove("won", "lost");
    }
    this.stage.classList.remove("dim");
    this.stage.querySelector(".sig-banner").hidden = true;
  }
}

// Upset stinger: gold, two lines, after the KO or timeout.
export async function upsetStinger(chance) {
  if (isSkipping()) return;
  const b = document.createElement("div");
  b.className = "fx-stinger fx-gold upset-sting";
  b.setAttribute("role", "status");
  b.style.setProperty("--t-banner-hold", `${ms(1300)}ms`);
  b.append(Object.assign(document.createElement("strong"), { textContent: "UPSET" }), Object.assign(document.createElement("span"), { textContent: `${chance} chance. Won anyway.` }));
  document.body.append(b);
  sound.play("win");
  await wait(1300);
  b.remove();
}

// ---------- announcer voice (off by default) ----------

export function say(text, enabled) {
  if (!enabled || isSkipping()) return;
  const s = globalThis.speechSynthesis;
  if (!s || typeof SpeechSynthesisUtterance !== "function") return;
  try {
    const u = new SpeechSynthesisUtterance(text);
    u.rate = Math.min(2, 1.05 * getSpeed());
    s.speak(u);
  } catch { /* no voice */ }
}

// Waits while the tab is hidden, so playback resumes from the same event.
export function whenVisible() {
  if (typeof document === "undefined" || !document.hidden) return Promise.resolve();
  return new Promise((resolve) => {
    const on = () => { if (!document.hidden) { document.removeEventListener("visibilitychange", on); resolve(); } };
    document.addEventListener("visibilitychange", on);
  });
}

