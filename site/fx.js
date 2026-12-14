// Shared juice for every game page: sound, timing, effects. No game logic.
// Spec: docs/briefs/flashy-design.md. Classes live in fx.css.
// Frozen shared module: a stream's new helper goes in its own file, not here.
// Visual randomness uses Math.random on purpose: it must never touch a game's seeded RNG.

const MUTE_KEY = "rr.muted";
const SPEED_KEY = "rr.speed";

const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* storage blocked */ } },
};

export const reducedMotion = () =>
  typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

// ---------- timing ----------
// Every playback wait goes through wait(): skip() resolves them all and speed scales them.
// Never await animationend: under reduced motion it may never fire. Game results are
// computed and committed before playback; playback only reveals them.

let skipping = false;
let speed = Number(store.get(SPEED_KEY)) === 2 ? 2 : 1;
const pending = new Set();

export function wait(ms) {
  if (skipping || ms <= 0) return Promise.resolve();
  return new Promise((resolve) => {
    const entry = { resolve };
    entry.t = setTimeout(() => { pending.delete(entry); resolve(); }, ms / speed);
    pending.add(entry);
  });
}

// Resolve every pending wait now and keep resolving until endSkip(); silences sound and speech.
export function skip() {
  skipping = true;
  for (const p of pending) { clearTimeout(p.t); p.resolve(); }
  pending.clear();
  stopVoices();
  try { globalThis.speechSynthesis?.cancel(); } catch { /* no speech */ }
}
export function endSkip() { skipping = false; }
export const isSkipping = () => skipping;

export function getSpeed() { return speed; }
export function setSpeed(v) {
  speed = v === 2 ? 2 : 1;
  store.set(SPEED_KEY, String(speed));
  document.documentElement.style.setProperty("--fx-speed", String(speed));
}
if (typeof document !== "undefined") document.documentElement.style.setProperty("--fx-speed", String(speed));

// ---------- sound: WebAudio synth, silent until the first tap, mute remembered ----------

let ctx = null;
let master = null;
let noise = null;
const voices = new Set();
const MAX_VOICES = 6;
let muted = store.get(MUTE_KEY) === "1";

function audio() {
  if (ctx) return ctx;
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -18; comp.knee.value = 12; comp.ratio.value = 4; comp.attack.value = 0.003; comp.release.value = 0.1;
  master = ctx.createGain();
  master.gain.value = 0.18;
  master.connect(comp).connect(ctx.destination);
  noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return ctx;
}
if (typeof document !== "undefined") {
  // Browsers allow audio only after a gesture.
  const unlock = () => { const c = audio(); if (c && c.state === "suspended") c.resume(); };
  document.addEventListener("pointerdown", unlock, { capture: true });
  document.addEventListener("visibilitychange", () => { if (document.hidden) stopVoices(); });
}

function track(node, end) {
  voices.add(node);
  node.onended = () => voices.delete(node);
  node.stop(end + 0.01);
}
function stopVoices() {
  for (const v of voices) { try { v.stop(); } catch { /* already stopped */ } }
  voices.clear();
}

// One pitched voice: hz to `to` (exponential), attack/hold/release in ms.
function tone({ type = "sine", hz, to = hz, mid, at = 0, attack = 2, hold = 10, release = 70, peak = 0.18 }) {
  const t0 = ctx.currentTime + at / 1000;
  const a = t0 + attack / 1000, h = a + hold / 1000, end = h + release / 1000;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(hz, t0);
  if (mid) osc.frequency.exponentialRampToValueAtTime(mid, (t0 + end) / 2);
  if (to !== hz) osc.frequency.exponentialRampToValueAtTime(to, end);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(peak, a);
  g.gain.setValueAtTime(peak, h);
  g.gain.exponentialRampToValueAtTime(0.0001, end);
  osc.connect(g).connect(master);
  osc.start(t0);
  track(osc, end);
}

// Filtered noise burst; `to` sweeps the filter.
function hiss({ filter = "bandpass", hz = 1600, to = hz, ms = 40, at = 0, peak = 0.1 }) {
  const t0 = ctx.currentTime + at / 1000, end = t0 + ms / 1000;
  const src = ctx.createBufferSource();
  src.buffer = noise;
  const f = ctx.createBiquadFilter();
  f.type = filter;
  f.frequency.setValueAtTime(hz, t0);
  if (to !== hz) f.frequency.exponentialRampToValueAtTime(to, end);
  const g = ctx.createGain();
  g.gain.setValueAtTime(peak, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, end);
  src.connect(f).connect(g).connect(master);
  src.start(t0);
  track(src, end);
}

// Recipes from the design doc's sound table (section 6).
export const RECIPES = {
  flip: () => { tone({ type: "triangle", hz: 420, to: 190, attack: 2, hold: 8, release: 65 }); hiss({ filter: "highpass", hz: 2400, ms: 45, peak: 0.06 }); },
  tick: () => tone({ hz: 920, to: 760, attack: 1, hold: 3, release: 24, peak: 0.1 }),
  lock: (v = 1) => { tone({ type: "triangle", hz: 330, to: 165, attack: 2, hold: 12, release: 75, peak: 0.2 * v }); tone({ hz: 660, attack: 2, hold: 12, release: 75, peak: 0.05 * v }); hiss({ hz: 1600, ms: 20, peak: 0.08 * v }); },
  bust: () => { tone({ type: "triangle", hz: 294, mid: 147, to: 98, attack: 5, hold: 60, release: 230, peak: 0.25 }); hiss({ filter: "lowpass", hz: 650, ms: 90, peak: 0.1 }); },
  win: () => [523.25, 659.25, 783.99, 1046.5].forEach((hz, i) => tone({ type: "triangle", hz, at: i * 85, attack: 4, hold: 45, release: 150, peak: 0.2 })),
  crit: () => { tone({ type: "triangle", hz: 160, to: 70, attack: 1, hold: 20, release: 130, peak: 0.3 }); tone({ hz: 1320, to: 660, attack: 1, hold: 20, release: 130, peak: 0.1 }); hiss({ hz: 2200, ms: 55, peak: 0.12 }); },
  ko: () => { tone({ hz: 180, to: 55, attack: 3, hold: 65, release: 310, peak: 0.35 }); tone({ type: "triangle", hz: 110, to: 65, attack: 3, hold: 65, release: 310, peak: 0.2 }); hiss({ filter: "lowpass", hz: 1200, ms: 120, peak: 0.14 }); },
  sig: () => { tone({ type: "triangle", hz: 220, mid: 440, to: 880, attack: 12, hold: 390, release: 110, peak: 0.18 }); tone({ hz: 660, at: 450, attack: 4, hold: 40, release: 120, peak: 0.15 }); hiss({ hz: 600, to: 2600, ms: 400, peak: 0.06 }); },
  coin: () => { tone({ hz: 988, attack: 2, hold: 20, release: 150, peak: 0.18 }); tone({ hz: 1319, at: 65, attack: 2, hold: 20, release: 150, peak: 0.18 }); },
  whoosh: () => { tone({ type: "triangle", hz: 280, to: 110, attack: 6, hold: 25, release: 90, peak: 0.05 }); hiss({ hz: 500, to: 2200, ms: 115, peak: 0.08 }); },
  hit: () => RECIPES.lock(0.6), // an ordinary hit is a quieter lock
};

export const sound = {
  get muted() { return muted; },
  set muted(v) { muted = !!v; store.set(MUTE_KEY, muted ? "1" : "0"); if (muted) stopVoices(); },
  play(name) {
    if (muted || skipping) return;
    if (typeof document !== "undefined" && document.hidden) return;
    const r = RECIPES[name];
    const c = audio();
    if (!c || !r || c.state !== "running") return;
    if (voices.size >= MAX_VOICES && name === "tick") return; // ticks drop first
    r();
  },
};

// Mute button. Base markup on every page: <button id="mute" class="fx-mute" type="button"></button>
export function mountMuteToggle(el) {
  if (!el) return;
  const paint = () => {
    el.textContent = sound.muted ? "Sound off" : "Sound on";
    el.setAttribute("aria-pressed", String(!sound.muted));
  };
  el.addEventListener("click", () => { sound.muted = !sound.muted; paint(); sound.play("tick"); });
  paint();
}

// ---------- effects: CSS classes from fx.css, transform and opacity only ----------

function restart(el, cls) {
  el.classList.remove(cls);
  void el.offsetWidth; // reflow so the animation restarts
  el.classList.add(cls);
}

export function shake(el, strength = 1) {
  if (!el || reducedMotion() || skipping) return;
  el.style.setProperty("--kick", `${Math.round(3 * strength)}px`);
  restart(el, "fx-shake");
}

// Colour wash over `el` (which must be positioned, e.g. .fx-stage).
export function flash(el, color = "var(--gold-hi)", alpha = 0.24) {
  if (!el || skipping) return;
  const f = document.createElement("div");
  f.className = "fx-flash";
  f.style.setProperty("--flash-color", color);
  f.style.setProperty("--flash-alpha", String(reducedMotion() ? Math.min(alpha, 0.12) : alpha));
  el.appendChild(f);
  setTimeout(() => f.remove(), 200);
}

// Floating number or word over a positioned container. tone: "", "crit", "miss", "heal", "bad".
export function floater(container, text, { tone = "", x = 50, y = 40 } = {}) {
  if (!container || skipping) return;
  const f = document.createElement("span");
  f.className = `fx-number fx-floater ${tone}`.trim();
  f.textContent = text;
  f.style.left = `${x}%`;
  f.style.top = `${y}%`;
  f.style.setProperty("--drift", `${Math.round((Math.random() - 0.5) * 16)}px`);
  container.appendChild(f);
  setTimeout(() => f.remove(), 700);
}

// Full-width stinger ("UPSET!", "DEAD ON", a signature move name). tone: gold, red, cyan.
export async function banner(text, { tone = "gold", ms = 1200 } = {}) {
  if (skipping) return;
  const b = document.createElement("div");
  b.className = `fx-stinger fx-${tone}`;
  b.setAttribute("role", "status");
  b.style.setProperty("--t-banner-hold", `${ms / speed}ms`);
  b.textContent = text;
  document.body.appendChild(b);
  await wait(ms);
  b.remove();
}

// Slot-machine count-up that brakes into the final value, ticking as it climbs.
export async function countUp(el, to, { from = 0, ms = 1400, format = String, tick = true, onTick } = {}) {
  if (!el) return;
  if (reducedMotion() || skipping || ms <= 0) {
    el.textContent = format(to);
    onTick?.(to);
    if (!skipping) sound.play("lock");
    return;
  }
  const dur = ms / speed;
  const start = performance.now();
  let last = null;
  await new Promise((resolve) => {
    const step = (now) => {
      const p = skipping ? 1 : Math.min(1, (now - start) / dur);
      const v = Math.round(from + (to - from) * (1 - Math.pow(1 - p, 3)));
      if (v !== last) {
        el.textContent = format(v);
        onTick?.(v);
        if (tick && last != null && p < 1) sound.play("tick");
        last = v;
      }
      if (p < 1) requestAnimationFrame(step);
      else resolve();
    };
    requestAnimationFrame(step);
  });
  if (!skipping) { sound.play("lock"); restart(el, "fx-count"); }
}

// ---------- particles: one shared canvas, at most 60 live ----------

export const MAX_PARTICLES = 60;
let canvas = null;
let parts = [];
let raf = 0;

function ensureCanvas() {
  if (canvas) return canvas;
  canvas = document.createElement("canvas");
  canvas.className = "fx-canvas";
  canvas.setAttribute("aria-hidden", "true");
  document.body.appendChild(canvas);
  const size = () => {
    const dpr = Math.min(2, devicePixelRatio || 1);
    canvas.width = innerWidth * dpr;
    canvas.height = innerHeight * dpr;
    canvas.getContext("2d").setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  addEventListener("resize", size);
  size();
  return canvas;
}

// emit(list): each particle is { x, y, vx, vy, life (frames), color, size, shape: "rect"|"dot"|"line", g }
// in viewport CSS pixels. Oldest particles drop past the cap.
export function emit(list) {
  if (reducedMotion() || skipping) return;
  ensureCanvas();
  for (const p of list) {
    if (parts.length >= MAX_PARTICLES) parts.shift();
    parts.push({ g: 0.25, size: 6, shape: "rect", life: 60, ...p, age: 0, rot: Math.random() * 6 });
  }
  if (!raf) raf = requestAnimationFrame(frame);
}

function frame() {
  const g = canvas.getContext("2d");
  g.clearRect(0, 0, innerWidth, innerHeight);
  if (skipping) parts = [];
  parts = parts.filter((p) => p.age < p.life);
  for (const p of parts) {
    p.age += speed;
    p.vy += p.g * speed;
    p.x += p.vx * speed;
    p.y += p.vy * speed;
    p.rot += 0.15 * speed;
    g.globalAlpha = Math.max(0, 1 - p.age / p.life);
    g.fillStyle = g.strokeStyle = p.color;
    if (p.shape === "dot") { g.beginPath(); g.arc(p.x, p.y, p.size / 2, 0, 7); g.fill(); }
    else if (p.shape === "line") { g.lineWidth = 2; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - p.vx * 3, p.y - p.vy * 3); g.stroke(); }
    else { g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2); g.restore(); }
  }
  g.globalAlpha = 1;
  raf = parts.length ? requestAnimationFrame(frame) : 0;
}

const CONFETTI = ["#e8b33d", "#ffe395", "#e0362c", "#f3e6c8", "#8fe4ff"];
export function confetti({ x = innerWidth / 2, y = innerHeight / 3, count = 60, colors = CONFETTI } = {}) {
  emit(Array.from({ length: Math.min(count, MAX_PARTICLES) }, () => ({
    x, y,
    vx: (Math.random() - 0.5) * 12,
    vy: -Math.random() * 12 - 3,
    color: colors[Math.floor(Math.random() * colors.length)],
    life: 70 + Math.random() * 40,
    size: 8,
  })));
}
