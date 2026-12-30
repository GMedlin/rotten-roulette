// Neon Nerve UI: canvas renderer, input capture, screens, persistence.
// The simulation lives in neonnerve-game.js; this file only feeds it timestamped edges and draws it.
import * as N from "./neonnerve-game.js";
import * as D from "./neonnerve-daily.js";
import { sound, mountMuteToggle, shake, confetti, reducedMotion, wait } from "./fx.js";
import { foldName } from "./chips.js";
import { refreshIfStale } from "./fresh.js";

const KEY = "rr.neonnerve.match";
const LINK_KEY = "rr.neonnerve.link";
const RUNNER_KEY = "rr.neonnerve.runner"; // who the Daily Run is credited to
const CODE_KEY = "rr.neonnerve.code";
const UNSENT_KEY = "rr.neonnerve.unsent";
const PLAYERS_KEY = "rr.players";
const $ = (id) => document.getElementById(id);

// ---------- storage ----------
let storageOk = true;
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) {
    try { localStorage.setItem(k, JSON.stringify(v)); }
    catch { storageOk = false; $("storage-note").hidden = false; }
  },
  del(k) { try { localStorage.removeItem(k); } catch { /* blocked */ } },
};

function loadPlayers() {
  const p = store.get(PLAYERS_KEY);
  return Array.isArray(p) ? p.filter((x) => typeof x === "string").map(N.cleanName).filter(Boolean).slice(0, N.MAX_PLAYERS) : [];
}

function newSeed() {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return a[0];
}

// ---------- geometry ----------
const W = 480;
const MAIN = { W, H: 640, horizon: 358, ground: 536, sunX: 300, sunY: 290, sunR: 100, sky: 1 };
const PREVIEW = { W, H: 165, horizon: 116, ground: 138, sunX: 300, sunY: 92, sunR: 56, sky: 0.5 };
const RX = N.RUNNER_X;
const QU = N.Q;

let reduced = reducedMotion();
try { matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", (e) => { reduced = e.matches; }); } catch { /* old browser */ }

function surface(wu, hu, k) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.ceil(wu * k));
  c.height = Math.max(1, Math.ceil(hu * k));
  const g = c.getContext("2d");
  g.setTransform(k, 0, 0, k, 0, 0);
  return { c, g };
}

const deco = (seed) => { const r = N.makeRandom(seed); return () => r() / 4294967296; };

// ---------- painters (run once per stage size, never per frame) ----------

// One look per district: the sky and far skyline change every 500 m, starting somewhere new each day.
const LOOKS = [
  { sky: ["#090923", "#38135d", "#d44288", "#ff9464"], sun: ["#fff0a8", "#ffad62", "#ff407f"], halo: "#ff9065", glow: "#ffb08a", floor: ["#2b0f4a", "#160d36"], bloom: "#c16cff", far: ["#361953", "#3f1d60", "#2d1548"], haze: "#ff7aa0", grid: "#ac52ff" },
  { sky: ["#03121f", "#06364a", "#138f86", "#b8f28a"], sun: ["#f6ffc2", "#8df58c", "#12b5a0"], halo: "#7dffb0", glow: "#c8ff9a", floor: ["#06323c", "#051d2a"], bloom: "#3affc8", far: ["#0b3a48", "#0e4655", "#092f3c"], haze: "#5fe0b0", grid: "#20d6a4" },
  { sky: ["#050a24", "#102a6b", "#3f7fe0", "#c4ecff"], sun: ["#ffffff", "#d3f0ff", "#7fb4ff"], halo: "#a8d8ff", glow: "#d8f2ff", floor: ["#10245c", "#0a1538"], bloom: "#6cb0ff", far: ["#1a2f6b", "#20397c", "#15285c"], haze: "#8fc4ff", grid: "#4d8dff" },
  { sky: ["#140508", "#4a0a14", "#c22525", "#ffb03a"], sun: ["#ffe9a0", "#ff8a2a", "#e01f2d"], halo: "#ff5a2a", glow: "#ffb050", floor: ["#3d0b14", "#1e0710"], bloom: "#ff5a3c", far: ["#42101a", "#501420", "#360c15"], haze: "#ff6a3a", grid: "#ff4d3d" },
  { sky: ["#07060f", "#1a1430", "#4b3a78", "#a58ad8"], sun: ["#ffffff", "#e6dcff", "#b9a4f0"], halo: "#cbb8ff", glow: "#bfa8f0", floor: ["#1c1636", "#100c22"], bloom: "#9a80e0", far: ["#241b40", "#2b214c", "#1d1635"], haze: "#8f78c8", grid: "#7d62c8" },
];
const DISTRICT_Q = 500 * 12 * QU;

function paintSky(g, L, C = LOOKS[0]) {
  const sky = g.createLinearGradient(0, 0, 0, L.horizon);
  sky.addColorStop(0, C.sky[0]);
  sky.addColorStop(0.5, C.sky[1]);
  sky.addColorStop(0.83, C.sky[2]);
  sky.addColorStop(1, C.sky[3]);
  g.fillStyle = sky;
  g.fillRect(0, 0, L.W, L.horizon);

  // Stars: fixed decorative seed, upper sky only.
  const r = deco(0x51a2);
  for (let i = 0; i < 48; i++) {
    const x = r() * L.W, y = r() * L.horizon * 0.55, s = r();
    g.globalAlpha = 0.25 + s * 0.6;
    g.fillStyle = s > 0.8 ? "#c9a6ff" : "#fff6e1";
    g.fillRect(x, y, s > 0.85 ? 1.6 : 1, s > 0.85 ? 1.6 : 1);
    if (s > 0.93) { g.globalAlpha = 0.35; g.fillRect(x - 3, y + 0.3, 7.6, 0.6); g.fillRect(x + 0.5, y - 3, 0.6, 7.6); }
  }
  g.globalAlpha = 1;

  // Sun, halo and bands.
  const { sunX: x, sunY: y, sunR: rr } = L;
  const halo = g.createRadialGradient(x, y, rr * 0.6, x, y, rr * 1.9);
  halo.addColorStop(0, `${C.halo}6b`);
  halo.addColorStop(1, `${C.halo}00`);
  g.fillStyle = halo;
  g.fillRect(x - 2 * rr, y - 2 * rr, 4 * rr, 4 * rr);
  g.save();
  g.beginPath();
  g.arc(x, y, rr, 0, Math.PI * 2);
  g.clip();
  const sun = g.createLinearGradient(0, y - rr, 0, y + rr);
  sun.addColorStop(0, C.sun[0]);
  sun.addColorStop(0.42, C.sun[1]);
  sun.addColorStop(1, C.sun[2]);
  g.fillStyle = sun;
  const split = y - 0.15 * rr;
  g.fillRect(x - rr, y - rr, 2 * rr, split - (y - rr));
  const step = (1.15 * rr) / 9;
  for (let i = 0; i < 9; i++) {
    const gap = step * (0.1 + 0.055 * i);
    g.fillRect(x - rr, split + step * i + gap, 2 * rr, step - gap);
  }
  g.restore();

  // Horizon glow.
  const hg = g.createLinearGradient(0, L.horizon - 34 * L.sky, 0, L.horizon);
  hg.addColorStop(0, `${C.glow}00`);
  hg.addColorStop(1, `${C.glow}88`);
  g.fillStyle = hg;
  g.fillRect(0, L.horizon - 34 * L.sky, L.W, 34 * L.sky);

  // Floor: a sheet of dark purple glass.
  const fl = g.createLinearGradient(0, L.horizon, 0, L.H);
  fl.addColorStop(0, C.floor[0]);
  fl.addColorStop(0.35, C.floor[1]);
  fl.addColorStop(1, "#06051a");
  g.fillStyle = fl;
  g.fillRect(0, L.horizon, L.W, L.H - L.horizon);
  const bloom = g.createLinearGradient(0, L.horizon, 0, L.horizon + 46 * L.sky);
  bloom.addColorStop(0, `${C.bloom}55`);
  bloom.addColorStop(1, `${C.bloom}00`);
  g.fillStyle = bloom;
  g.fillRect(0, L.horizon, L.W, 46 * L.sky);

  // The sun's broken reflection.
  const depth = L.H - L.horizon;
  for (let i = 0; i < 16; i++) {
    const t = i / 16;
    const yy = L.horizon + 3 + depth * 0.62 * t * t + i * 1.2;
    const w = rr * (1.05 - t * 0.7) * (0.75 + 0.25 * Math.sin(i * 2.3));
    g.globalAlpha = 0.34 * (1 - t);
    g.fillStyle = i < 5 ? C.sun[1] : C.sun[2];
    g.fillRect(x - w / 2, yy, w, 1.4 + t * 2);
  }
  g.globalAlpha = 1;
}

// Far skyline: flat violet silhouettes, no windows, atmospheric haze at the base.
function paintFar(g, L, C = LOOKS[0]) {
  const s = L.sky, base = 100 * s;
  const r = deco(0xfa12);
  const shades = C.far;
  let x = 0;
  while (x < 960) {
    const w = (12 + r() * 30) * Math.max(0.7, s);
    const h = (22 + r() * 70) * s;
    g.fillStyle = shades[Math.floor(r() * 3)];
    for (const o of [0, -960, 960]) {
      g.fillRect(x + o, base - h, w, h);
    }
    if (r() > 0.78) {
      const ax = x + w * (0.3 + r() * 0.4), ah = (8 + r() * 16) * s;
      for (const o of [0, -960, 960]) g.fillRect(ax + o, base - h - ah, 1.2, ah);
    }
    x += w - 1;
  }
  const haze = g.createLinearGradient(0, base - 46 * s, 0, base);
  haze.addColorStop(0, `${C.haze}00`);
  haze.addColorStop(1, `${C.haze}6b`);
  g.fillStyle = haze;
  g.fillRect(0, base - 46 * s, 960, 46 * s);
}

// Mid skyline: stepped crowns, tanks, masts and a fixed window lattice (about 18% lit).
function paintMid(g, L) {
  const s = L.sky, base = 140 * s;
  const r = deco(0x3d1d);
  const lights = ["#ffbb82", "#8fe4ff", "#c9a6ff"];
  let x = 0;
  while (x < 960) {
    const w = (26 + r() * 38) * Math.max(0.6, s);
    const outer = Math.abs(Math.cos((Math.PI * (x + w / 2)) / 960)); // tallest near the outer thirds
    const h = (32 + r() * 94 * (0.55 + 0.45 * outer)) * s;
    const crown = r();
    const draw = (o) => {
      const bx = x + o, top = base - h;
      g.fillStyle = "#100e2b";
      g.fillRect(bx, top, w, h);
      let roof = top;
      if (crown > 0.55) {
        const cw = w * 0.62, ch = (8 + crown * 14) * s;
        g.fillRect(bx + (w - cw) / 2, top - ch, cw, ch);
        roof = top - ch;
        g.fillStyle = "#ff6aa055";
        g.fillRect(bx + (w - cw) / 2, top - ch, cw, 1);
        g.fillStyle = "#100e2b";
      } else if (crown > 0.35) {
        g.fillRect(bx + w * 0.2, top - 7 * s, 9 * s, 7 * s);
        g.fillRect(bx + w * 0.2 + 1, top - 10 * s, 7 * s, 3 * s);
      }
      if (crown > 0.82) {
        g.fillRect(bx + w * 0.5, roof - 22 * s, 1.4, 22 * s);
        g.fillStyle = "#ff637d";
        g.fillRect(bx + w * 0.5 - 0.6, roof - 23 * s, 2.6, 2.6);
      }
      g.fillStyle = "#ff6aa05a";
      g.fillRect(bx, top, w, 1);
      g.fillStyle = "#54f5ed1c";
      g.fillRect(bx, top, 1, h);
    };
    for (const o of [0, -960, 960]) draw(o);
    // Windows on an 8u x 11u lattice.
    const wr = deco(Math.floor(x * 97) + 11);
    for (let wy = base - h + 8 * s; wy < base - 6 * s; wy += 11 * s) {
      for (let wx = x + 5; wx < x + w - 6; wx += 8 * Math.max(0.6, s)) {
        if (wr() < 0.18) {
          g.fillStyle = lights[Math.floor(wr() * 3)];
          g.globalAlpha = 0.4 + wr() * 0.25;
          for (const o of [0, -960, 960]) g.fillRect(wx + o, wy, 3 * Math.max(0.6, s), 4 * s);
          g.globalAlpha = 1;
        }
      }
    }
    x += w + (r() > 0.7 ? 3 : 0);
  }
}

// Wick, the lantern runner. Origin at the centre of the feet; +y is down.
function drawWick(g, frame, airborne = false, flame = true) {
  const a = (frame * Math.PI) / 4;
  const bob = airborne ? 0 : Math.abs(Math.sin(a)) * 2;
  const stride = airborne ? 5 : Math.sin(a) * 11;
  function line(color, width, pts) {
    g.strokeStyle = color; g.lineWidth = width; g.lineCap = "round"; g.lineJoin = "round";
    g.beginPath(); g.moveTo(...pts[0]);
    for (let i = 1; i < pts.length; i++) g.lineTo(...pts[i]);
    g.stroke();
  }
  function leg(side, color) {
    const foot = side * stride;
    const lift = airborne ? (side === 1 ? 8 : 13) : Math.max(0, side * Math.cos(a)) * 7;
    line(color, 3.5, [[side * 4, -15 - bob], [foot * 0.35 - 4, -8 - lift * 0.6], [foot, -2 - lift], [foot + 5, -2 - lift]]);
  }
  g.save();
  leg(-1, "#8377bd");
  g.translate(0, -bob);
  line("#ff9f72", 2, [[-9, -32], [-19, -34], [-27, -31]]);
  line("#54f5ed", 1.8, [[-10, -27], [-22, -25], [-31, -28]]);
  g.beginPath();
  g.moveTo(-12, -35); g.lineTo(-3, -41); g.lineTo(9, -39); g.lineTo(16, -28); g.lineTo(8, -16); g.lineTo(-5, -13); g.lineTo(-14, -24);
  g.closePath();
  g.fillStyle = "#fff6e1"; g.fill();
  g.beginPath();
  g.moveTo(-6, -33); g.lineTo(5, -36); g.lineTo(11, -28); g.lineTo(5, -20); g.lineTo(-4, -18); g.lineTo(-9, -25);
  g.closePath();
  g.fillStyle = "#261b45"; g.fill();
  if (flame) {
    g.beginPath();
    g.moveTo(3, -34); g.quadraticCurveTo(9, -27, 4, -22); g.quadraticCurveTo(-5, -19, -4, -27); g.quadraticCurveTo(0, -26, 3, -34);
    g.fillStyle = "#ffd166"; g.fill();
  }
  line("#54f5ed", 2.2, [[-9, -38], [-13, -46]]);
  line("#fff6e1", 2.2, [[5, -40], [10, -45]]);
  g.translate(0, bob);
  leg(1, "#8fe4ff");
  g.restore();
}

function glowDisc(g, x, y, r, color) {
  const rg = g.createRadialGradient(x, y, 0, x, y, r);
  rg.addColorStop(0, color);
  rg.addColorStop(1, color.slice(0, 7) + "00");
  g.fillStyle = rg;
  g.fillRect(x - r, y - r, 2 * r, 2 * r);
}

const CELL = 80, CX = 36, CY = 64;
function buildAtlas(k) {
  const { c, g } = surface(CELL * 11, CELL, k);
  for (let f = 0; f < 11; f++) {
    g.save();
    g.translate(f * CELL + CX, CY);
    if (f < 10) glowDisc(g, 1, -27, 24, "#ffd16655");
    if (f < 8) drawWick(g, f, false);
    else if (f === 8) drawWick(g, 2, true);
    else if (f === 9) drawWick(g, 6, true);
    else drawWick(g, 0, false, false); // extinguished
    g.restore();
  }
  return c;
}

function hazardPath(g, pts) {
  g.beginPath();
  g.moveTo(pts[0][0], pts[0][1]);
  for (const p of pts.slice(1)) g.lineTo(p[0], p[1]);
  g.closePath();
}
function hazard(g, pts, { fill = "#501a3e" } = {}) {
  g.save();
  g.shadowColor = "#ff637d";
  g.shadowBlur = 10; // baked once into the sprite cache, never per frame
  hazardPath(g, pts);
  g.fillStyle = fill; g.fill();
  g.restore();
  hazardPath(g, pts);
  g.lineWidth = 2; g.strokeStyle = "#ff637d"; g.lineJoin = "round"; g.stroke();
}
function hatch(g, x, y, w, n) {
  g.strokeStyle = "#ff637daa"; g.lineWidth = 1.4; g.beginPath();
  for (let i = 0; i < n; i++) { const hx = x + 4 + i * (w - 8) / Math.max(1, n - 1); g.moveTo(hx - 2, y + 5); g.lineTo(hx + 2, y + 1); }
  g.stroke();
}

// Obstacle sprites: canvas origin is (pad, pad) at the art's top-left.
const PAD = 12;
function buildSprites(k) {
  const mk = (w, h, fn) => { const s = surface(w + 2 * PAD, h + 2 * PAD, k); s.g.translate(PAD, PAD); fn(s.g, w, h); return { c: s.c, w, h }; };
  const box = (g, w, h) => {
    hazard(g, [[4, 0], [w - 4, 0], [w, 4], [w, h], [0, h], [0, 4]]);
    hatch(g, 0, 2, w, 3);
    g.fillStyle = "#ff637d"; g.fillRect(w / 2 - 2, h - 10, 4, 4);
  };
  return {
    S: mk(36, 30, box),
    W: mk(64, 36, (g, w, h) => {
      hazard(g, [[5, 0], [w - 5, 0], [w, 5], [w, h], [0, h], [0, 5]]);
      for (let i = 0; i < 4; i++) {
        const rx = 11 + i * 13;
        glowDisc(g, rx + 1.5, h / 2 + 2, 9, "#ff8fa366");
        g.fillStyle = "#ffb3c0"; g.fillRect(rx, 8, 3, h - 14);
      }
      hatch(g, 0, 1, w, 5);
    }),
    H: mk(36, 135, (g, w, h) => {
      hazard(g, [[2, 6], [16, 0], [16, h], [0, h], [0, 8]]);
      hazard(g, [[20, 0], [34, 6], [36, 8], [36, h], [20, h]]);
      g.strokeStyle = "#fff6e1"; g.lineWidth = 2.2; g.lineCap = "round"; g.lineJoin = "round";
      for (const cy of [h * 0.32, h * 0.52]) { g.beginPath(); g.moveTo(9, cy + 7); g.lineTo(18, cy); g.lineTo(27, cy + 7); g.stroke(); }
      glowDisc(g, 18, 2, 10, "#ff637dcc");
      g.fillStyle = "#ffd0d8"; g.fillRect(16.5, 0.5, 3, 3);
    }),
    A: mk(36, 30, box),
    beam: mk(72, 26, (g, w, h) => {
      hazard(g, [[0, 0], [w, 0], [w, h - 4], [w - 4, h], [4, h], [0, h - 4]]);
      g.save(); hazardPath(g, [[0, 0], [w, 0], [w, h - 4], [w - 4, h], [4, h], [0, h - 4]]); g.clip();
      g.strokeStyle = "#ff637d55"; g.lineWidth = 5; g.beginPath();
      for (let i = -2; i < 10; i++) { g.moveTo(i * 11, h); g.lineTo(i * 11 + 14, 0); }
      g.stroke(); g.restore();
      g.fillStyle = "#ff637d"; g.fillRect(3, h - 3, w - 6, 2);
    }),
    wire: mk(48, 20, (g, w, h) => {
      hazard(g, [[4, 0], [w - 4, 0], [w, 5], [w - 6, h], [6, h], [0, 5]], { fill: "#5a4312" });
      g.strokeStyle = "#ffe395"; g.lineWidth = 2; g.lineJoin = "round"; g.beginPath();
      g.moveTo(9, 6); g.lineTo(17, 13); g.lineTo(21, 5); g.lineTo(28, 14); g.lineTo(32, 6); g.lineTo(39, 12); g.stroke();
      for (const x of [10, 24, 38]) glowDisc(g, x, h, 8, "#ffe395aa");
    }),
    B: mk(66, 46, (g, w, h) => {
      hazard(g, [[27, 24], [20, 12], [23, 2], [32, 0], [37, 6], [36, 12], [45, 24]]); // the rider, up to the collision height
      g.fillStyle = "#fff6e1"; g.fillRect(22, 5, 8, 3);
      g.translate(0, 12); h -= 12;
      glowDisc(g, 6, 17, 16, "#fff6e199");
      hazard(g, [[2, 17], [14, 9], [24, 9], [30, 2], [38, 2], [40, 11], [58, 8], [w, 14], [56, 24], [12, 24]]);
      g.fillStyle = "#fff6e1"; g.fillRect(3, 15, 7, 4);
      g.fillStyle = "#54f5ed"; g.fillRect(12, h - 7, 14, 3); g.fillRect(40, h - 7, 14, 3);
      glowDisc(g, 19, h - 5, 9, "#54f5ed88"); glowDisc(g, 47, h - 5, 9, "#54f5ed88");
    }),
    pad: mk(34, 14, (g, w, h) => {
      g.strokeStyle = "#54f5ed"; g.lineWidth = 2; g.beginPath();
      g.moveTo(5, h); g.lineTo(w - 5, h - 5); g.moveTo(w - 5, h); g.lineTo(5, h - 5); g.stroke();
      g.shadowColor = "#54f5ed"; g.shadowBlur = 10;
      g.fillStyle = "#c8fffb"; g.fillRect(0, 2, w, 5);
    }),
    flag: mk(30, 20, (g) => {
      g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(14, 2, 30, 9); g.quadraticCurveTo(14, 15, 0, 20); g.closePath();
      g.fillStyle = "#e8b33d"; g.fill();
      g.strokeStyle = "#ffe395"; g.lineWidth = 1.2; g.stroke();
    }),
    spark: mk(30, 30, (g) => glowDisc(g, 15, 15, 15, "#ffd16677")),
  };
}

function buildScene(L, k) {
  const looks = (L === MAIN ? LOOKS : LOOKS.slice(0, 1)).map((C) => {
    const sky = surface(L.W, L.H, k); paintSky(sky.g, L, C);
    const far = surface(960, 100 * L.sky + 30, k); far.g.translate(0, 30); paintFar(far.g, L, C);
    return { sky: sky.c, far: far.c, grid: C.grid };
  });
  const mid = surface(960, 140 * L.sky + 40, k); mid.g.translate(0, 40); paintMid(mid.g, L);
  const under = surface(4, 60, k);
  const ug = under.g.createLinearGradient(0, 0, 0, 60);
  ug.addColorStop(0, "#2a1d6acc"); ug.addColorStop(1, "#2a1d6a00");
  under.g.fillStyle = ug; under.g.fillRect(0, 0, 4, 60);
  const glow = surface(4, 18, k);
  const gg = glow.g.createLinearGradient(0, 0, 0, 18);
  gg.addColorStop(0, "#54f5ed00"); gg.addColorStop(1, "#54f5ed55");
  glow.g.fillStyle = gg; glow.g.fillRect(0, 0, 4, 18);
  return {
    L, k,
    looks, farH: 100 * L.sky + 30, farPad: 30,
    mid: mid.c, midH: 140 * L.sky + 40, midPad: 40,
    under: under.c, glow: glow.c,
    atlas: buildAtlas(k),
    sp: buildSprites(k),
  };
}

// ---------- frame drawing ----------

function strip(g, img, offset, y, h, k) {
  const o = Math.round((((offset % 960) + 960) % 960) * k) / k;
  g.drawImage(img, -o, y, 960, h);
  g.drawImage(img, 960 - o, y, 960, h);
}

function drawGrid(g, L, travelU, beat, color) {
  const depth = L.H - L.horizon;
  const t = travelU * 0.32 * (reduced ? 0.25 : 1);
  const phase = (t % 72) / 72;
  g.save();
  g.beginPath(); g.rect(0, L.horizon, L.W, depth); g.clip();
  g.beginPath();
  for (let i = -11; i <= 11; i++) {
    g.moveTo(L.sunX, L.horizon);
    g.lineTo(L.sunX + (i - phase) * 72, L.H + 60);
  }
  g.strokeStyle = color; g.globalAlpha = 0.36; g.lineWidth = 1.25; g.stroke();
  const rp = (t % 96) / 96;
  g.beginPath();
  for (let i = 0; i < 15; i++) {
    const tt = (i + rp) / 15;
    const y = L.horizon + depth * tt * tt;
    g.moveTo(0, y); g.lineTo(L.W, y);
  }
  g.globalAlpha = 0.34 + (reduced ? 0 : 0.1 * beat);
  g.lineWidth = 1.35; g.stroke();
  g.restore();
}

// Visible track segments between gaps, in screen units.
function segments(gaps) {
  let segs = [[-20, W + 20]];
  for (const [a, b] of gaps) {
    const out = [];
    for (const [s0, s1] of segs) {
      if (b <= s0 || a >= s1) { out.push([s0, s1]); continue; }
      if (a > s0) out.push([s0, a]);
      if (b < s1) out.push([b, s1]);
    }
    segs = out;
  }
  return segs;
}

function drawTrack(g, S, cam, obs) {
  const gy = S.L.ground;
  const gaps = [];
  for (const o of obs) if (o.g0 !== undefined) gaps.push([RX + (o.g0 / QU - cam) - 6, RX + (o.g1 / QU - cam) + 6]);
  const segs = segments(gaps);
  const inSeg = (x) => segs.some(([a, b]) => x >= a && x <= b);
  // supports
  g.fillStyle = "#140f33";
  const first = Math.floor((cam - RX - 20) / 144) * 144;
  for (let wx = first; wx < cam + W; wx += 144) {
    const sx = RX + wx - cam;
    if (inSeg(sx - 6) && inSeg(sx + 6)) g.fillRect(sx - 5, gy + 25, 10, S.L.H - gy);
  }
  for (const [a, b] of segs) {
    g.drawImage(S.under, a, gy + 25, b - a, 60);
    g.drawImage(S.glow, a, gy - 18, b - a, 18);
    g.fillStyle = "#1b1442"; g.fillRect(a, gy + 8, b - a, 17);
    g.fillStyle = "#54f5ed"; g.fillRect(a, gy + 3, b - a, 5);
    g.fillStyle = "#f4fbff"; g.fillRect(a, gy, b - a, 3);
  }
  // fascia seams every 48u
  g.beginPath();
  const fs = Math.floor((cam - RX - 20) / 48) * 48;
  for (let wx = fs; wx < cam + W; wx += 48) {
    const sx = RX + wx - cam;
    if (inSeg(sx) && inSeg(sx - 8)) { g.moveTo(sx, gy + 10); g.lineTo(sx - 8, gy + 24); }
  }
  g.strokeStyle = "#3b2d80"; g.lineWidth = 1.2; g.stroke();
  // broken rail lips and dangling cables
  for (const [a, b] of gaps) {
    g.strokeStyle = "#54f5ed"; g.lineWidth = 1.5; g.beginPath();
    g.moveTo(a, gy + 3); g.lineTo(a + 4, gy + 6); g.lineTo(a + 1, gy + 9); g.lineTo(a + 5, gy + 12);
    g.moveTo(b, gy + 3); g.lineTo(b - 4, gy + 6); g.lineTo(b - 1, gy + 9); g.lineTo(b - 5, gy + 12);
    g.stroke();
    g.strokeStyle = "#ff9f72aa"; g.lineWidth = 1.2; g.beginPath();
    g.moveTo(a - 2, gy + 18); g.quadraticCurveTo(a + 8, gy + 40, a + 3, gy + 58);
    g.moveTo(b + 2, gy + 18); g.quadraticCurveTo(b - 10, gy + 36, b - 4, gy + 50);
    g.stroke();
  }
}

// Words only on the first tap, first hold and first short of a course, and on its featured obstacles.
function firstOfCue(o) {
  if (N.OBSTACLES[o.type].say) return true;
  for (let i = 0; i < o.i; i++) if (run.s.course.at(i).label === o.label) return false;
  return true;
}
function drawCues(g, S, cam, obs) {
  const gy = S.L.ground;
  for (const o of obs) {
    if (o.boxes) continue;
    const sx = RX + o.cueQ / QU - cam;
    if (sx < -30 || sx > W + 30) continue;
    const cue = N.OBSTACLES[o.type].cue;
    if (cue === "tap") { g.fillStyle = "#fff6e1"; g.fillRect(sx - 8, gy + 14, 16, 3); }
    else if (cue === "hold") {
      g.fillStyle = "#54f5ed"; g.fillRect(sx - 15, gy + 14, 12, 3); g.fillRect(sx - 1, gy + 14, 16, 3); g.fillRect(sx - 4, gy + 15, 5, 1);
    } else if (cue === "stay") {
      g.strokeStyle = "#ffe395"; g.lineWidth = 3; g.beginPath();
      g.moveTo(sx - 5, gy + 11); g.lineTo(sx + 5, gy + 21); g.moveTo(sx + 5, gy + 11); g.lineTo(sx - 5, gy + 21); g.stroke();
    } else if (cue === "launch") {
      g.strokeStyle = "#54f5ed"; g.lineWidth = 3; g.beginPath();
      for (const y of [14, 21]) { g.moveTo(sx - 7, gy + y + 5); g.lineTo(sx, gy + y - 2); g.lineTo(sx + 7, gy + y + 5); }
      g.stroke();
    } else { g.fillStyle = "#fff6e1"; g.fillRect(sx - 9, gy + 14, 13, 3); g.fillRect(sx + 3, gy + 14, 3, 8); }
    if (o.label && firstOfCue(o)) {
      g.font = "400 15px 'Bebas Neue', Impact, sans-serif";
      g.textAlign = "center";
      g.fillStyle = cue === "hold" ? "#8ff7f1" : "#fff6e1";
      g.fillText(N.OBSTACLES[o.type].say ?? (cue === "tap" ? "TAP" : cue === "hold" ? "HOLD" : "SHORT"), sx, gy + 44);
    }
  }
}

// ---------- zones (version 4) ----------

// Portals with the track they open, in screen units. The zone after next may not exist yet; it is off screen.
function zonesInView(s, cam) {
  const zones = s.course.zones || [];
  return zones.map((z, i) => ({ ...z, i, a: RX + z.xQ / QU - cam, b: zones[i + 1] ? RX + zones[i + 1].xQ / QU - cam : W + 200 }))
    .filter((z) => z.b > -60 && z.a < W + 60);
}

const PORTAL = { run: "#ffd166", jet: "#54f5ed", flip: "#c69bff" };
function drawZones(g, S, zones) {
  const gy = S.L.ground, top = gy - N.CEILING;
  for (const z of zones) {
    if (z.mode !== "run") {
      const a = Math.max(-20, z.a), b = Math.min(W + 20, z.b);
      g.fillStyle = "#1b1442"; g.fillRect(a, top - 25, b - a, 17);
      g.fillStyle = PORTAL[z.mode]; g.fillRect(a, top - 8, b - a, 5);
      g.fillStyle = "#f4fbff"; g.fillRect(a, top - 3, b - a, 3);
    }
    if (!z.i || z.a < -60) continue;
    const glow = g.createLinearGradient(z.a - 34, 0, z.a + 34, 0);
    glow.addColorStop(0, `${PORTAL[z.mode]}00`); glow.addColorStop(0.5, `${PORTAL[z.mode]}99`); glow.addColorStop(1, `${PORTAL[z.mode]}00`);
    g.fillStyle = glow; g.fillRect(z.a - 34, top - 25, 68, gy - top + 25);
    g.fillStyle = "#fff6e1"; g.fillRect(z.a - 2, top - 25, 4, gy - top + 25);
  }
}

// Everything solid in a jetpack or gravity flip zone: dark body, coral on the faces that end a run.
function drawBoxes(g, o, a, b, gy) {
  const at = (u) => gy - u;
  if (o.long) {
    const down = o.type === "C", base = at(down ? N.CEILING : 0), dir = down ? 1 : -1;
    const n = Math.max(2, Math.round((b - a) / 22)), w = (b - a) / n;
    const from = Math.max(0, Math.floor(-a / w) - 1), to = Math.min(n, Math.ceil((W - a) / w) + 1);
    g.fillStyle = "#ff637d"; g.fillRect(Math.max(a, -20), down ? base : base - 8, Math.min(b, W + 20) - Math.max(a, -20), 8);
    g.beginPath();
    for (let i = from; i < to; i++) { g.moveTo(a + i * w, base + dir * 7); g.lineTo(a + (i + 0.5) * w, base + dir * N.SPIKES); g.lineTo(a + (i + 1) * w, base + dir * 7); }
    g.fill();
    g.strokeStyle = "#ffd3c4"; g.lineWidth = 1.4; g.stroke();
    return;
  }
  for (const [lo, hi] of o.boxes) {
    const y = at(hi), h = hi - lo;
    g.fillStyle = "#221449"; g.fillRect(a, y, b - a, h);
    g.fillStyle = "#ffbb8255";
    for (let k = y + 14; k < y + h - 12; k += 18) g.fillRect(a + 8, k, b - a - 16, 5);
    g.strokeStyle = "#ff637d"; g.lineWidth = 3; g.strokeRect(a + 1.5, y + 1.5, b - a - 3, h - 3);
    g.fillStyle = "#ffd3c4"; // the lit lips of the way through
    if (hi < N.CEILING) g.fillRect(a - 4, y, b - a + 8, 6);
    if (lo > 0) g.fillRect(a - 4, y + h - 6, b - a + 8, 6);
  }
}

// A roof to land on: lit cyan on top like the track, coral on the wall that ends a run.
function drawRoof(g, a, b, gy) {
  if (b < -20 || a > W + 20) return;
  const y = gy - N.OBSTACLES.R.top;
  g.fillStyle = "#1b1442"; g.fillRect(a, y, b - a, gy - y);
  g.fillStyle = "#ffbb82";
  for (let x = a + 14; x < b - 12; x += 22) g.fillRect(x, y + 18, 9, 11);
  g.fillStyle = "#54f5ed"; g.fillRect(a, y + 2, b - a, 4);
  g.fillStyle = "#f4fbff"; g.fillRect(a, y, b - a, 2.5);
  g.fillStyle = "#ff637d"; g.fillRect(a, y + 6, 4, gy - y - 6);
}

function drawObstacles(g, S, cam, obs, sparkTaken, tick) {
  const gy = S.L.ground;
  const sp = S.sp;
  const put = (s, cx, bottom) => g.drawImage(s.c, cx - s.w / 2 - PAD, bottom - s.h - PAD, s.w + 2 * PAD, s.h + 2 * PAD);
  for (const o of obs) {
    if (o.type === "G") continue;
    if (o.type === "P") { put(sp.pad, RX + o.padQ / QU - cam + 15, gy); continue; }
    if (o.boxes) {
      const a = RX + o.left / QU - cam, b = RX + o.right / QU - cam;
      if (b > -20 && a < W + 20) drawBoxes(g, o, a, b, gy);
      continue;
    }
    if (o.type === "R") { drawRoof(g, RX + o.left / QU - cam, RX + o.right / QU - cam, gy); continue; }
    const sx = RX + (o.type === "B" ? N.bikeQ(o, tick) : o.xQ) / QU - cam;
    if (sx < -60 || sx > W + 60) continue;
    if (o.type === "K") {
      const y = gy - N.OBSTACLES.K.bottom + 4;
      g.strokeStyle = "#ffe39577"; g.lineWidth = 1.6; g.beginPath();
      for (const dx of [-16, 0, 16]) { g.moveTo(sx + dx, 0); g.lineTo(sx + dx, y - 18); }
      g.stroke();
      if (!reduced) {
        const f = (tick >> 3) % 3;
        g.strokeStyle = "#fff6e1"; g.beginPath(); g.moveTo(sx + (f - 1) * 16, y - 150);
        for (let i = 1; i <= 6; i++) g.lineTo(sx + (f - 1) * 16 + (i % 2 ? 5 : -5), y - 150 + i * 22);
        g.stroke();
      }
      put(sp.wire, sx, y);
      continue;
    }
    if (o.type === "A") {
      const beamB = N.OBSTACLES.A.beam.bottom - 4;
      g.strokeStyle = "#ff637d55"; g.lineWidth = 1.2; g.beginPath();
      g.moveTo(sx - 30, gy - beamB - 26); g.lineTo(sx - 30, 0);
      g.moveTo(sx + 30, gy - beamB - 26); g.lineTo(sx + 30, 0);
      g.stroke();
      put(sp.beam, sx, gy - beamB);
    }
    put(sp[o.type], sx, gy);
  }
  for (const o of obs) {
    if (!o.spark || o.i <= sparkTaken) continue;
    const sx = RX + o.spark.xQ / QU - cam, sy = gy - o.spark.yQ / QU;
    if (sx < -20 || sx > W + 20) continue;
    g.drawImage(sp.spark.c, sx - 15 - PAD, sy - 15 - PAD, 30 + 2 * PAD, 30 + 2 * PAD);
    g.beginPath(); g.moveTo(sx, sy - 7); g.lineTo(sx + 6, sy); g.lineTo(sx, sy + 7); g.lineTo(sx - 6, sy); g.closePath();
    g.strokeStyle = "#ffd166"; g.lineWidth = 1.8; g.stroke();
  }
}

// ---------- the live run ----------

const canvas = $("stage");
const ctx = canvas.getContext("2d", { alpha: false });
let scene = null;
let stageK = 0;

const run = {
  s: null, clock: null, edges: [], lastEdgeTick: 0,
  phase: "idle", // idle | countdown | running | paused | crashed
  leader: null, passed: false,
  trail: [], parts: [], lines: [],
  jumpAt: -1e9, landAt: -1e9, holdFrom: -1e9, crashAt: 0, crash: null,
  pointer: null, keyHeld: false, ignorePointer: false,
  lastFrame: 0, manualPauses: 0, pauses: 0,
  closeAt: -1e9, calloutAt: -1e9, jumps: 0,
  ignoreUntil: 0, camOffset: 0, look: 0,
};
let raf = 0;

function obstaclesInView(s, cam) {
  const out = [];
  for (let i = Math.max(0, s.next - 2); i < s.next + 9; i++) {
    const o = s.course.at(i);
    if (o.left / QU > cam + W + 80) break;
    out.push(o);
  }
  return out;
}

function sizeStage() {
  const wrap = $("surface");
  const avW = wrap.clientWidth || Math.min(innerWidth - 32, 488);
  const top = wrap.getBoundingClientRect().top;
  const thumb = $("thumb").offsetHeight || 64;
  const safe = 16;
  const avH = Math.max(240, innerHeight - Math.max(0, top) - thumb - 8 - safe);
  const scale = Math.max(0.4, Math.min(avW / W, avH / MAIN.H));
  const dpr = Math.min(2, devicePixelRatio || 1);
  canvas.style.width = `${Math.floor(W * scale)}px`;
  canvas.style.height = `${Math.floor(MAIN.H * scale)}px`;
  canvas.width = Math.round(W * scale * dpr);
  canvas.height = Math.round(MAIN.H * scale * dpr);
  const k = canvas.width / W;
  if (!scene || Math.abs(k - stageK) > 0.01) { scene = buildScene(MAIN, k); stageK = k; }
}

function emitParts(list) {
  if (reduced) return;
  for (const p of list) {
    if (run.parts.length >= 32) run.parts.shift();
    run.parts.push({ age: 0, g: 0, rot: 0, vr: 0, ...p });
  }
}

// Ticks into the run, with the fraction since the last step, for things that move on their own.
function travelTick(now) {
  const s = run.s;
  return run.phase === "running" && !s.dead ? s.tick + Math.min(1, Math.max(0, (now - run.clock.start - run.clock.pausedMs) * 0.12 - s.tick)) : s.tick;
}

function camAt(now) {
  const s = run.s;
  if (!s) return 0;
  let x = s.xQ / QU;
  if (run.phase === "running" && run.clock && !s.dead) {
    const exact = (now - run.clock.start - run.clock.pausedMs) * 120 / 1000;
    const frac = Math.min(1, Math.max(0, exact - s.tick));
    x += frac * N.speedAt(s.xQ, s.max) / QU;
  }
  return x + run.camOffset;
}

function render(now, dtMs) {
  const s = run.s;
  if (!s || !scene) return;
  const S = scene, L = S.L, g = ctx;
  g.setTransform(S.k, 0, 0, S.k, 0, 0);
  const cam = camAt(now);
  const travelU = cam;
  const dec = reduced ? 0.25 : 1;
  // District looks cross-fade over the last 40 m before each 500 m mark, or just past each portal.
  const zones = zonesInView(s, cam);
  let at = Math.max(0, cam) * QU / DISTRICT_Q;
  if (s.course.zones) {
    const here = s.course.zones.findLastIndex((z) => z.xQ <= Math.max(0, cam) * QU);
    const past = cam - s.course.zones[here].xQ / QU;
    at = here && past < 160 ? here - 1 + 0.92 + 0.08 * past / 160 : here;
  }
  const from = Math.floor(at);
  const look = (n) => S.looks[(run.look + n) % S.looks.length];
  const fade = Math.max(0, (at - from - 0.92) / 0.08);
  for (const [n, alpha] of [[from, 1], [from + 1, fade]]) {
    if (!alpha) continue;
    g.globalAlpha = alpha;
    g.drawImage(look(n).sky, 0, 0, L.W, L.H);
    strip(g, look(n).far, travelU * 0.045 * dec, L.horizon - S.farH, S.farH, S.k);
  }
  g.globalAlpha = 1;
  strip(g, S.mid, travelU * 0.16 * dec, L.horizon - S.midH, S.midH, S.k);
  const beat = reduced || run.phase !== "running" ? 0 : Math.exp(-((s.tick % 60) / 60) * 7);
  drawGrid(g, L, travelU, beat, look(fade > 0.5 ? from + 1 : from).grid);

  // speed lines past 400 m, upper and lower edges only
  if (!reduced && run.phase === "running" && s.xQ > 400 * 12 * QU) {
    const sp = N.speedAt(s.xQ, s.max);
    const rate = (sp - 300) / 420;
    if (Math.random() < 0.05 + rate * 0.25 && run.lines.length < 6) {
      const top = Math.random() < 0.6;
      run.lines.push({ x: W + 20, y: top ? 70 + Math.random() * 90 : 596 + Math.random() * 36, len: 30 + Math.random() * 60, life: 120 + Math.random() * 100, age: 0 });
    }
    g.beginPath();
    for (const l of run.lines) {
      l.age += dtMs; l.x -= (sp * 1.3 * dtMs) / 1000;
      g.moveTo(l.x, l.y); g.lineTo(l.x + l.len, l.y);
    }
    g.strokeStyle = "#fff6e1"; g.globalAlpha = 0.22; g.lineWidth = 1.2; g.stroke(); g.globalAlpha = 1;
    run.lines = run.lines.filter((l) => l.age < l.life);
  }

  const obs = obstaclesInView(s, cam);
  // leader flag, behind the track and every hazard
  if (run.leader) {
    const fx = RX + run.leader.score * 144 / QU - cam;
    if (fx > -40 && fx < W + 40) {
      const gy = L.ground;
      g.fillStyle = "#e8b33d"; g.fillRect(fx - 1, gy - 82, 2, 82);
      glowDisc(g, fx, gy - 82, 8, "#ffe39588");
      if (!run.passed) {
        g.drawImage(S.sp.flag.c, fx + 1 - PAD, gy - 82 - PAD, 30 + 2 * PAD, 20 + 2 * PAD);
        g.font = "400 14px 'Bebas Neue', Impact, sans-serif"; g.textAlign = "center";
        g.fillStyle = "#1b1208"; g.fillText(run.leader.initial, fx + 11, gy - 67);
      } else {
        g.save(); g.translate(fx - 1, gy - 82); g.scale(-0.7, 0.7);
        g.drawImage(S.sp.flag.c, -PAD, -PAD, 30 + 2 * PAD, 20 + 2 * PAD); g.restore();
      }
    }
  }
  drawTrack(g, S, cam, obs);
  drawZones(g, S, zones);
  drawCues(g, S, cam, obs);

  // light trail
  const gy = L.ground;
  const chamberY = gy - s.yQ / QU - chamberOf(s);
  if (reduced) {
    g.strokeStyle = "#fff6e1"; g.globalAlpha = 0.5; g.lineWidth = 2;
    g.beginPath(); g.moveTo(RX - 18, chamberY); g.lineTo(RX - 4, chamberY); g.stroke(); g.globalAlpha = 1;
  } else if (run.trail.length > 1 && !(run.crash && now - run.crashAt > 90)) {
    const pts = run.trail.map(([wx, wy]) => [RX + wx - cam, gy - wy]);
    pts.push([RX, chamberY]);
    const n = pts.length;
    for (const [w, col, al] of [[6, "#54f5ed", 0.14], [2, "#fff6e1", 0.65]]) {
      g.strokeStyle = col; g.globalAlpha = al; g.lineCap = "round"; g.lineJoin = "round";
      for (let sec = 0; sec < 3; sec++) {
        const a = Math.floor((sec * (n - 1)) / 3), b = Math.floor(((sec + 1) * (n - 1)) / 3);
        g.lineWidth = w * (0.34 + 0.33 * sec);
        g.beginPath(); g.moveTo(pts[a][0], pts[a][1]);
        for (let i = a + 1; i <= b; i++) g.lineTo(pts[i][0], pts[i][1]);
        g.stroke();
      }
    }
    g.globalAlpha = 1;
  }

  drawRunner(g, S, now, s);
  drawObstacles(g, S, cam, obs, s.sparkTaken, travelTick(now));

  // particles
  for (const p of run.parts) {
    p.age += dtMs;
    const t = dtMs / 1000;
    p.vy -= p.g * t; p.wx += p.vx * t; p.wy += p.vy * t; p.rot += p.vr * t;
  }
  run.parts = run.parts.filter((p) => p.age < p.life);
  for (const p of run.parts) {
    const x = RX + p.wx - cam, y = gy - p.wy, a = 1 - p.age / p.life;
    g.globalAlpha = Math.max(0, a);
    g.fillStyle = p.color;
    if (p.kind === "frag") {
      g.save(); g.translate(x, y); g.rotate(p.rot);
      g.beginPath(); g.moveTo(-p.size, -p.size * 0.4); g.lineTo(p.size, -p.size * 0.6); g.lineTo(0, p.size * 0.8); g.closePath(); g.fill();
      g.restore();
    } else if (p.kind === "flame") {
      glowDisc(g, x, y, 16, "#ffd16699");
      g.beginPath(); g.moveTo(x, y - 9); g.quadraticCurveTo(x + 6, y, x, y + 5); g.quadraticCurveTo(x - 6, y, x, y - 9); g.fill();
    } else if (p.kind === "ribbon") {
      g.fillRect(x, y, 12, 2);
    } else {
      g.fillRect(x - p.size / 2, y - p.size / 2, p.size, p.size);
    }
  }
  g.globalAlpha = 1;

  // distance, drawn on the canvas so the DOM is never touched per frame
  const tenths = N.distanceTenths(s.xQ);
  const whole = String(Math.floor(tenths / 10)).padStart(4, "0");
  const label = `${whole}.${tenths % 10}`;
  g.textAlign = "left";
  g.font = "400 44px 'Bebas Neue', Impact, sans-serif";
  g.fillStyle = "#07061a99"; g.fillText(label, 17, 54);
  g.fillStyle = "#fff6e1"; g.fillText(label, 15, 52);
  const lw = g.measureText(label).width;
  g.font = "400 18px 'Bebas Neue', Impact, sans-serif";
  g.fillStyle = "#ffe395"; g.fillText("M", 15 + lw + 4, 52);
}

// Lantern height above the lowest point of the runner, who may be upside down.
const chamberOf = (s) => (s.up ? N.HIT_H - N.CHAMBER_Y : N.CHAMBER_Y);

function drawRunner(g, S, now, s) {
  const gy = S.L.ground;
  let y = gy - s.yQ / QU;
  let frame, sx = 1, sy = 1, alpha = 1;
  const c = run.crash;
  if (c) {
    const t = now - run.crashAt;
    if (reduced) { frame = 10; alpha = 0.6; }
    else if (c.gap) {
      const ft = Math.min(t, 320) / 1000;
      y += 0.5 * 1400 * ft * ft;
      frame = t < 320 ? 9 : 10;
      if (t >= 320) alpha = Math.max(0, 1 - (t - 320) / 200);
    } else {
      if (t < 90) { frame = s.grounded ? 0 : 8; sx = 1 - 0.25 * (t / 90); sy = 1 + 0.08 * (t / 90); }
      else return; // shell has split into fragments
    }
  } else if (!s.grounded) {
    frame = s.vy > 0 ? 8 : 9;
    const since = now - run.jumpAt;
    if (since < 75) { sx = 0.9; sy = 1.12; }
  } else {
    frame = Math.floor(s.xQ / QU / 12) % 8;
    const since = now - run.landAt;
    if (since < 50) { sx = 1.16; sy = 0.82; }
    else if (since < 140) { const p = 1 - Math.pow(1 - (since - 50) / 90, 3); sx = 1.16 - 0.16 * p; sy = 0.82 + 0.18 * p; }
  }
  if (run.phase === "countdown" || run.phase === "idle") frame = 0;
  g.save();
  g.globalAlpha = alpha;
  g.translate(RX, s.up ? y - N.HIT_H : y);
  g.scale(sx, s.up ? -sy : sy);
  if (s.mode === "jet" && !c) drawJet(g, s, now);
  // the chamber brightens over the first 200 ms of a held jump
  if (!s.grounded && s.held && s.boost && !c) {
    const p = Math.min(1, (now - run.holdFrom) / 200);
    glowDisc(g, 1, -27, 20 + 10 * p, `#ffe395${Math.round(0x30 + 0x50 * p).toString(16)}`);
  }
  // the atlas is k device pixels per unit, so its source rect is in pixels
  g.drawImage(S.atlas, frame * CELL * S.k, 0, CELL * S.k, CELL * S.k, -CX, -CY, CELL, CELL);
  g.restore();
}

// The pack on Wick's back, and its flame while the thumb is down.
function drawJet(g, s, now) {
  if (s.held && run.phase === "running") {
    const len = 24 + (reduced ? 0 : 8 * Math.sin(now / 22));
    glowDisc(g, -14, -4, 22, "#ffd16699");
    for (const [w, h, col] of [[7, len, "#ff9f72"], [4, len * 0.62, "#fff6e1"]]) {
      g.fillStyle = col; g.beginPath(); g.moveTo(-14 - w, -12); g.lineTo(-14 + w, -12); g.lineTo(-14, -12 + h); g.closePath(); g.fill();
    }
  }
  g.fillStyle = "#54f5ed"; g.fillRect(-20, -36, 11, 24);
  g.fillStyle = "#1b1442"; g.fillRect(-18, -33, 7, 12);
}

// ---------- simulation driving ----------

function advanceTo(now) {
  const s = run.s;
  const target = run.clock.target(now);
  const downs = [];
  let checkpoint = false;
  while (s.tick < target && !s.dead) {
    downs.length = 0;
    while (run.edges.length && run.edges[0].tick <= s.tick) downs.push(run.edges.shift().down);
    const wasGrounded = s.grounded;
    for (const down of downs) run.taps.push({ tick: s.tick, down });
    N.step(s, downs);
    if (wasGrounded && !s.grounded) run.holdFrom = now;
    if (s.tick % 2 === 0) {
      run.trail.push([s.xQ / QU, s.yQ / QU + chamberOf(s)]);
      if (run.trail.length > 14) run.trail.shift();
    }
    if (s.tick % 120 === 0) checkpoint = true;
  }
  present(now);
  if (s.dead) onCrash(now);
  else if (checkpoint) saveCheckpoint();
}

const PRIORITY = { ko: 9, flag: 7, milestone: 6, close: 5, jump: 4, spark: 3, land: 1 };
function present(now) {
  const s = run.s;
  let best = null;
  const want = (name, p) => { if (!best || p > best.p) best = { name, p }; };
  let closeNow = false;
  for (const ev of s.events) {
    if (ev.type === "jump") {
      run.jumpAt = now; run.jumps++;
      if (run.jumps === 3) $("thumb").classList.add("quiet");
      want("flip", PRIORITY.jump);
    } else if (ev.type === "flip") {
      run.jumpAt = now; run.jumps++;
      if (run.jumps === 3) $("thumb").classList.add("quiet");
      want("flip", PRIORITY.jump);
    } else if (ev.type === "zone") {
      announceZone(ev.mode);
      want("lock", PRIORITY.flag);
    } else if (ev.type === "spring") {
      want("lock", PRIORITY.milestone);
    } else if (ev.type === "land") {
      run.landAt = now;
      emitParts(Array.from({ length: 6 }, (_, i) => ({
        kind: "fleck", wx: s.xQ / QU - 6 - i * 2, wy: s.yQ / QU + 2, vx: -(50 + Math.random() * 90), vy: 20 + Math.random() * 40,
        g: 200, life: 180, color: "#54f5ed", size: 2,
      })));
      want("hit", PRIORITY.land);
    } else if (ev.type === "spark") {
      emitParts(Array.from({ length: 5 }, () => ({
        kind: "ribbon", wx: s.xQ / QU + 4, wy: s.yQ / QU + N.CHAMBER_Y + (Math.random() - 0.5) * 10, vx: -120 - Math.random() * 80, vy: 0, life: 160, color: "#ffd166",
      })));
      want("tick", PRIORITY.spark);
    } else if (ev.type === "close") {
      closeNow = true;
      if (now - run.closeAt > 1200 && now - run.calloutAt > 600) {
        run.closeAt = now;
        callout("close", 400);
      }
      want("whoosh", PRIORITY.close);
    } else if (ev.type === "milestone") {
      milestone(ev.metres);
      want("coin", PRIORITY.milestone);
    }
  }
  s.events.length = 0;
  // passing the leader's flag: only once the scored distance beats it
  if (run.leader && !run.passed && N.distanceTenths(s.xQ) > run.leader.score) {
    run.passed = true;
    run.calloutAt = now;
    callout("newlead", 600);
    const f = $("hud-flag");
    f.classList.add("passed");
    f.innerHTML = "NEW LEAD<small>past " + esc(run.leader.name) + "</small>";
    emitParts(Array.from({ length: 8 }, (_, i) => ({
      kind: "ribbon", wx: run.leader.score * 144 / QU, wy: 80 - i * 3, vx: -60 - i * 15, vy: 20 + i * 4, g: 40, life: 500, color: i % 2 ? "#ffe395" : "#e8b33d",
    })));
    want("coin", PRIORITY.flag);
  }
  if (best && !(best.name === "hit" && closeNow)) sound.play(best.name);
}

function callout(id, ms) {
  if (run.phase !== "running") return;
  const el = $(id);
  el.hidden = true; void el.offsetWidth; el.hidden = false;
  clearTimeout(el._t);
  el._t = setTimeout(() => { el.hidden = true; }, reduced ? Math.max(ms, 600) : ms);
}

const CAPTIONS = { 500: "STILL LIT", 1000: "FOUR FIGURES", 1500: "NO BRAKES", 2000: "WHO INVITED THIS GUY?" };
function milestone(m) {
  $("live").textContent = `${m} metres`;
  if (performance.now() < run.zoneUntil) return; // the controls just changed: that message stays
  stinger(`${m.toLocaleString()} M`, CAPTIONS[m] || "STILL GOING", 800);
}
function stinger(big, small, ms) {
  const el = $("stinger");
  $("st-m").textContent = big;
  $("st-c").textContent = small;
  el.style.animationDuration = `${ms}ms`;
  run.calloutAt = performance.now();
  el.hidden = true; void el.offsetWidth; el.hidden = false;
  clearTimeout(el._t);
  el._t = setTimeout(() => { el.hidden = true; }, ms);
}
function announceZone(mode) {
  const z = N.ZONES[mode];
  run.zoneUntil = performance.now() + 1600;
  run.jumps = 0;
  $("thumb").classList.remove("quiet");
  $("thumb-text").textContent = z.thumb;
  stinger(z.name, z.say, 1600);
  $("live").textContent = `${z.name.toLowerCase()}: ${z.how}`;
}

function saveCheckpoint() {
  if (!env || env.phase !== "run") return;
  env.active = { checkpoint: N.distanceTenths(run.s.xQ), sparks: run.s.sparks, pauses: run.pauses };
  saveEnv();
}

function frame(now) {
  raf = requestAnimationFrame(frame);
  const dt = run.lastFrame ? Math.min(100, now - run.lastFrame) : 16;
  if (run.phase === "running") {
    if (run.lastFrame && now - run.lastFrame > 250) pauseRun("stall", run.lastFrame);
    else advanceTo(now);
  }
  run.lastFrame = now;
  render(now, dt);
  if (run.phase === "crashed" && now - run.crashAt > 900 && !run.parts.length) { cancelAnimationFrame(raf); raf = 0; }
}

function startLoop() {
  if (!raf) { run.lastFrame = 0; raf = requestAnimationFrame(frame); }
}
function stopLoop() { cancelAnimationFrame(raf); raf = 0; }

// ---------- input ----------

function normTs(ts) {
  const now = performance.now();
  if (!(ts > 0) || ts > now + 60000) return now; // legacy epoch timestamps
  return Math.min(ts, now);
}

function edge(down, ts) {
  if (run.phase !== "running" || !run.clock) return;
  const t = Math.max(run.clock.inputTick(normTs(ts)), run.s.tick, run.lastEdgeTick);
  run.lastEdgeTick = t;
  run.edges.push({ tick: t, down });
}

const thumbEl = $("thumb");
function onDown(e) {
  if (e.target.closest("button, a, input")) return;
  if (!e.isPrimary || run.pointer !== null) return;
  if (run.phase === "crashed" && performance.now() < run.ignoreUntil) { e.preventDefault(); return; }
  if (run.phase !== "running" && run.phase !== "countdown") return;
  e.preventDefault();
  run.pointer = e.pointerId;
  run.ignorePointer = run.phase !== "running"; // a finger held through the countdown is ignored until lifted
  thumbEl.classList.add("down");
  if (!run.ignorePointer) edge(true, e.timeStamp);
}
function onUp(e) {
  if (e.pointerId !== run.pointer) return;
  run.pointer = null;
  thumbEl.classList.remove("down");
  if (!run.ignorePointer) edge(false, e.timeStamp);
  run.ignorePointer = false;
}
// The whole screen is the button, so a thumb that strays off the pad still counts.
document.addEventListener("pointerdown", onDown);
document.addEventListener("pointerup", onUp);
document.addEventListener("pointercancel", onUp);
// iOS reads fast taps as double-tap zoom or text selection (the Copy and Look Up bar), whatever the
// pointer handlers do. Only cancelling the touch itself stops it, up to just after a crash.
const inPlay = () => ["countdown", "running", "paused"].includes(run.phase) || (run.phase === "crashed" && performance.now() < run.ignoreUntil);
for (const type of ["touchstart", "touchend", "touchmove", "gesturestart", "dblclick", "selectstart", "contextmenu"]) {
  document.addEventListener(type, (e) => {
    const at = e.target instanceof Element ? e.target : e.target?.parentElement;
    if (inPlay() && !at?.closest("button, a, input") && e.cancelable) e.preventDefault();
  }, { passive: false });
}

const JUMP_KEY = (e) => e.code === "Space" || e.key === " " || e.key === "ArrowUp";
const typing = (e) => e.target instanceof HTMLElement && e.target.closest("input, textarea");
document.addEventListener("keydown", (e) => {
  if (!JUMP_KEY(e) || typing(e)) return;
  e.preventDefault(); // never scroll the page, never activate a focused button
  if (e.repeat || run.keyHeld) return;
  run.keyHeld = true;
  run.keyIgnored = run.phase !== "running";
  if (!run.keyIgnored) edge(true, e.timeStamp);
}, { capture: true });
document.addEventListener("keyup", (e) => {
  if (!JUMP_KEY(e) || typing(e)) return;
  e.preventDefault();
  if (!run.keyHeld) return;
  run.keyHeld = false;
  if (!run.keyIgnored) edge(false, e.timeStamp);
}, { capture: true });

// ---------- pause ----------

const PAUSE_COPY = {
  manual: "Take a breath. The course waits exactly where you left it.",
  hidden: "The phone looked away, so the run froze.",
  orientation: "The screen turned, so the run froze.",
  stall: "The phone hiccuped, so the run froze instead of skipping ahead.",
};

function pauseRun(reason, atMs = performance.now()) {
  if (run.phase !== "running") return;
  run.clock.pause(atMs);
  run.phase = "paused";
  run.pauses++;
  if (reason === "manual") run.manualPauses++;
  // a held press ends at the pause tick
  if (run.s.held) {
    run.edges = run.edges.filter((x) => x.tick < run.s.tick);
    run.edges.push({ tick: run.s.tick, down: false });
  }
  run.ignorePointer = true;
  run.keyIgnored = true;
  $("paused-title").textContent = "Paused";
  $("paused-why").textContent = PAUSE_COPY[reason];
  $("paused").hidden = false;
  $("resume").disabled = false;
  $("pause").disabled = true;
  saveCheckpoint();
}

async function resumeRun() {
  if (run.phase !== "paused") return;
  $("resume").disabled = true;
  $("paused").hidden = true;
  run.phase = "countdown";
  for (const n of ["3", "2", "1"]) { showCount(n); sound.play("tick"); await sleep(400); }
  hideCount();
  run.phase = "running";
  run.clock.resume(performance.now());
  run.lastFrame = 0;
  $("pause").disabled = run.manualPauses >= 1;
  startLoop();
}

document.addEventListener("visibilitychange", () => { if (document.hidden) pauseRun("hidden", run.lastFrame || performance.now()); });
let orient = innerWidth > innerHeight;
addEventListener("resize", () => {
  const o = innerWidth > innerHeight;
  if (o !== orient) { orient = o; pauseRun("orientation", run.lastFrame || performance.now()); }
  if (!$("play").hidden) { sizeStage(); render(performance.now(), 0); }
});

// ---------- screens ----------

const SCREENS = ["link", "badlink", "setup", "handoff", "play", "results", "champion"];
function show(id) {
  for (const s of SCREENS) $(s).hidden = s !== id;
  document.body.classList.toggle("nn-running", id === "play");
  if (id !== "play") stopLoop();
  scrollTo(0, 0);
}

const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fmt = (tenths) => N.formatTenths(tenths);
const ordinal = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? "TH" : ["TH", "ST", "ND", "RD"][n % 10] || "TH");

let mode = "match";
let env = null;
let setupSeed = newSeed();
let linkSeed = null;
let linkVersion = N.RUN_VERSION;
let crew = loadPlayers();
let rounds = N.DEFAULT_ROUNDS;

// A Daily Run is never saved: it can be run again any time, and a finished one is already on its way to the board.
const envKey = () => (mode === "link" ? LINK_KEY : KEY);
function saveEnv() { if (env && mode !== "daily") store.set(envKey(), env); }

function route() {
  if (!env) return showSetup();
  if (env.phase === "handoff") return showHandoff();
  if (env.phase === "ticket") return showTicketStatic();
  if (env.phase === "results") return showResults();
  if (env.phase === "champion") return showChampion();
  return showSetup();
}

// Setup
function renderCrew() {
  const ul = $("crew");
  ul.innerHTML = "";
  if (!crew.length) {
    const li = document.createElement("li");
    li.className = "nn-empty"; li.textContent = "Add at least one player";
    ul.append(li);
  }
  crew.forEach((name, i) => {
    const li = document.createElement("li");
    const span = document.createElement("span"); span.textContent = name;
    const x = document.createElement("button");
    x.type = "button"; x.textContent = "×"; x.setAttribute("aria-label", `Remove ${name}`);
    x.addEventListener("click", () => { crew.splice(i, 1); store.set(PLAYERS_KEY, crew); renderCrew(); });
    li.append(span, x);
    ul.append(li);
  });
  $("start").disabled = crew.length === 0;
  $("add-name").disabled = crew.length >= N.MAX_PLAYERS;
}

function addPlayer(name, err) {
  err.hidden = true;
  if (crew.length >= N.MAX_PLAYERS) { err.textContent = "Eight names max. Remove one under Pass the phone."; err.hidden = false; return false; }
  crew.push(name);
  store.set(PLAYERS_KEY, crew);
  return true;
}
const inCrew = (name) => crew.find((c) => foldName(c) === foldName(name));

$("add-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const name = N.cleanName($("add-name").value);
  const err = $("crew-error");
  if (!name) return;
  if (inCrew(name)) { err.textContent = `${name} is already on the list.`; err.hidden = false; return; }
  if (!addPlayer(name, err)) return;
  $("add-name").value = "";
  renderCrew();
});

// Who the Daily Run is credited to. With several names on the phone and none picked yet, it asks.
let addingRunner = false;
function runner() {
  const saved = store.get(RUNNER_KEY);
  return (typeof saved === "string" && inCrew(saved)) || (crew.length === 1 ? crew[0] : "");
}
function pickRunner(name) {
  store.set(RUNNER_KEY, name);
  addingRunner = false;
  renderRunners();
  paintBoards();
}
function renderRunners() {
  const me = runner();
  const box = $("runners");
  box.replaceChildren();
  const chip = (text, on, act) => {
    const b = document.createElement("button");
    b.type = "button"; b.textContent = text;
    b.className = on ? "chip on" : "chip";
    b.setAttribute("aria-pressed", String(on));
    b.addEventListener("click", act);
    box.append(b);
  };
  for (const name of crew) chip(name, name === me && !addingRunner, () => pickRunner(name));
  if (crew.length) chip("Someone else", addingRunner, () => { addingRunner = true; renderRunners(); $("runner-name").focus(); });
  $("runner-form").hidden = crew.length > 0 && !addingRunner;
  $("runner-error").hidden = true;
  const ready = me && !addingRunner;
  $("daily-start").disabled = !ready;
  $("daily-start").textContent = ready ? `Run as ${me}` : crew.length && !addingRunner ? "Pick your name" : "Add your name";
}
$("runner-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const name = N.cleanName($("runner-name").value);
  if (!name) return;
  if (!inCrew(name) && !addPlayer(name, $("runner-error"))) return;
  $("runner-name").value = "";
  document.activeElement?.blur();
  pickRunner(inCrew(name));
});

function paintRounds() {
  $("rounds").value = String(rounds);
  $("r-minus").disabled = rounds <= 1;
  $("r-plus").disabled = rounds >= N.MAX_ROUNDS;
}
$("r-minus").addEventListener("click", () => { rounds = Math.max(1, rounds - 1); paintRounds(); });
$("r-plus").addEventListener("click", () => { rounds = Math.min(N.MAX_ROUNDS, rounds + 1); paintRounds(); });

function showSetup() {
  show("setup");
  const link = mode === "link";
  const daily = !link && setupTab === "daily";
  const open = link ? null : unfinished();
  $("setup-back").hidden = !open;
  if (open) $("setup-back").textContent = open.match.rounds > 1 ? `Resume match, round ${Math.min(open.match.played + (open.phase === "results" ? 0 : 1), open.match.rounds)} of ${open.match.rounds}` : "Resume match";
  $("modes").hidden = link;
  for (const [id, on] of [["tab-daily", daily], ["tab-match", !daily]]) {
    $(id).classList.toggle("on", on);
    $(id).setAttribute("aria-pressed", String(on));
  }
  $("daily").hidden = !daily;
  $("match").hidden = daily;
  if (daily) {
    $("daily-join").hidden = !!api;
    $("daily-run").hidden = !api;
    addingRunner = false;
    const day = D.dayKey(Date.now());
    $("daily-new").hidden = false;
    $("daily-new").textContent = `Today opens with ${zonesOf(D.dailySeed(day))[0].name.toLowerCase()}`;
    showCode(false);
    renderRunners();
    refreshBoard();
    return;
  }
  $("rounds-field").hidden = link;
  $("start").textContent = open ? "Start a new match" : "Start match";
  $("start-note").hidden = !open;
  renderCrew();
  paintRounds();
  paintPreview();
}
// Out of sight until asked for, so a screenshot of the board does not give the code away.
function showCode(on) {
  $("crew-code").textContent = on ? store.get(CODE_KEY) || "" : "";
  $("code-line").hidden = !on;
  $("show-code").textContent = on ? "Hide crew code" : "Show crew code";
}
$("show-code").addEventListener("click", () => showCode($("code-line").hidden));

let setupTab = "daily"; // first, so a phone that has not joined sees the code box
function openTab(tab) { setupTab = tab; showSetup(); }
$("tab-daily").addEventListener("click", () => openTab("daily"));
$("tab-match").addEventListener("click", () => openTab("match"));

function unfinished() {
  const e = load(KEY);
  return e && e.phase !== "champion" ? e : null;
}

$("start").addEventListener("click", () => {
  if (!crew.length) return;
  const seed = mode === "link" ? linkSeed : setupSeed;
  env = N.newEnvelope(seed, crew.slice(0, N.MAX_PLAYERS), mode === "link" ? 1 : rounds, mode === "link" ? linkVersion : N.RUN_VERSION);
  saveEnv();
  sound.play("lock");
  showHandoff();
});
$("share-setup").addEventListener("click", () => (mode === "link" ? share(linkSeed, [], linkVersion) : share(setupSeed)));

let previewDone = false;
function paintPreview() {
  if (previewDone) return;
  const c = $("preview");
  const cssW = c.clientWidth;
  if (!cssW) return;
  const dpr = Math.min(2, devicePixelRatio || 1);
  const L = PREVIEW;
  const k = (cssW * dpr) / W;
  c.width = Math.round(cssW * dpr);
  c.height = Math.round(112 * dpr);
  const S = buildScene(L, k);
  const g = c.getContext("2d");
  const ky = c.height / L.H;
  g.setTransform(k, 0, 0, ky, 0, 0);
  g.drawImage(S.looks[0].sky, 0, 0, L.W, L.H);
  strip(g, S.looks[0].far, 140, L.horizon - S.farH, S.farH, k);
  strip(g, S.mid, 380, L.horizon - S.midH, S.midH, k);
  drawGrid(g, L, 0, 0, S.looks[0].grid);
  const gy = L.ground;
  g.drawImage(S.glow, 0, gy - 18, W, 18);
  g.fillStyle = "#1b1442"; g.fillRect(0, gy + 8, W, 17);
  g.fillStyle = "#54f5ed"; g.fillRect(0, gy + 3, W, 5);
  g.fillStyle = "#f4fbff"; g.fillRect(0, gy, W, 3);
  g.fillStyle = "#fff6e1"; g.fillRect(232, gy + 14, 16, 3);
  const box = S.sp.S;
  g.drawImage(box.c, 330 - box.w / 2 - PAD, gy - box.h - PAD, box.w + 2 * PAD, box.h + 2 * PAD);
  // a mid-air Wick with its trail
  g.strokeStyle = "#54f5ed"; g.globalAlpha = 0.18; g.lineWidth = 6; g.lineCap = "round";
  g.beginPath(); g.moveTo(170, gy - 27); g.quadraticCurveTo(220, gy - 90, 262, gy - 92); g.stroke();
  g.strokeStyle = "#fff6e1"; g.globalAlpha = 0.6; g.lineWidth = 2; g.stroke();
  g.globalAlpha = 1;
  g.drawImage(S.atlas, 8 * CELL * k, 0, CELL * k, CELL * k, 280 - CX, gy - 66 - CY, CELL, CELL);
  previewDone = true;
}

// Handoff
function leaderOf(runs) {
  if (!runs.length) return null;
  const best = N.rankRuns(runs)[0];
  return { name: best.name, score: best.score, initial: (best.name.trim()[0] || "?").toUpperCase() };
}

function roundLabel() {
  const r = env.match.played + 1;
  const parts = [];
  if (env.match.rounds > 1) parts.push(`Round ${r} of ${env.match.rounds}`);
  if (env.order.length > 1) parts.push(`Runner ${env.activeIndex + 1} of ${env.order.length}`);
  else parts.push("Solo run");
  return parts.join(" · ");
}

const zonesOf = (seed) => N.ORDERS[N.orderOf(seed)].map((k) => N.ZONES[k]);

function showHandoff() {
  show("handoff");
  const name = env.order[env.activeIndex];
  const daily = mode === "daily";
  $("h-round").textContent = daily ? "Daily Run" : roundLabel();
  $("h-name").textContent = name;
  $("h-setup").textContent = daily ? "Back" : "Daily Run and setup";
  const lead = daily ? dailyLeader() : leaderOf(env.runs);
  if (lead) {
    $("h-mark").textContent = !daily ? `${lead.name} set the mark.` : foldName(lead.name) === foldName(name) ? "You lead today with" : `Today's best is ${lead.name}'s`;
    $("h-dist").textContent = `${fmt(lead.score)} M`;
    $("h-dist").hidden = false;
  } else {
    $("h-mark").textContent = daily ? "Farthest run today leads the crew board." : "Set the mark.";
    $("h-dist").hidden = true;
  }
  const zoned = env.version >= 4;
  const news = env.version >= 3 ? [...N.guestsOf(env.roundSeed)] : [];
  $("h-new").hidden = !news.length;
  $("h-cues").hidden = zoned; // the zone list says it all
  $("h-new").innerHTML = zoned ? zonesOf(env.roundSeed).map((z) => `<li><b>${z.name}</b> ${z.how}</li>`).join("") : news.map((t) => `<li><b>Watch</b> ${N.OBSTACLES[t].how}</li>`).join("");
  $("ready").disabled = false;
}

$("ready").addEventListener("click", () => { $("ready").disabled = true; startRun(); });

function resetRun() {
  run.s = N.newRun(env.roundSeed, env.version);
  run.clock = null;
  const day = mode === "daily" && D.dayOfSeed(env.roundSeed, Date.now());
  run.look = (day ? Date.parse(day) / 86400000 : env.roundSeed) % LOOKS.length; // never yesterday's
  run.edges = []; run.lastEdgeTick = 0; run.taps = [];
  run.leader = mode === "daily" ? dailyLeader() : leaderOf(env.runs);
  run.passed = false;
  run.trail = []; run.parts = []; run.lines = [];
  run.crash = null; run.camOffset = 0;
  run.pointer = null; run.ignorePointer = false;
  run.manualPauses = 0; run.pauses = 0; run.jumps = 0;
  run.closeAt = -1e9; run.calloutAt = -1e9; run.zoneUntil = 0;
  $("thumb-text").textContent = env.version >= 4 ? N.ZONES[run.s.mode].thumb : "Tap or hold here";
  for (const id of ["count", "stinger", "close", "newlead", "paused", "ticket"]) $(id).hidden = true;
  thumbEl.classList.remove("quiet", "down");
}

function paintHud() {
  const name = env.order[env.activeIndex];
  $("hud-name").textContent = name;
  $("hud-name").setAttribute("aria-label", name);
  const daily = mode === "daily";
  $("hud-round").textContent = daily ? "Daily Run" : env.match.rounds > 1 ? `Round ${env.match.played + 1} / ${env.match.rounds}` : env.order.length > 1 ? "One round" : "Solo";
  const f = $("hud-flag");
  f.classList.remove("passed");
  f.innerHTML = run.leader ? `${esc(run.leader.name.toUpperCase())} ${fmt(run.leader.score)} M<small>${daily ? "best today" : "the gold flag"}</small>` : daily ? "" : "SET THE MARK<small>first runner</small>";
  $("pause").disabled = false;
}

function showCount(t) {
  const el = $("count");
  el.textContent = t;
  el.classList.toggle("go", t === "GO");
  el.hidden = true; void el.offsetWidth; el.hidden = false;
}
const hideCount = () => { $("count").hidden = true; };

async function startRun() {
  show("play");
  resetRun();
  paintHud();
  sizeStage();
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  try { await document.fonts.load("44px 'Bebas Neue'"); } catch { /* fallback font */ }
  run.phase = "countdown";
  startLoop();
  sound.play("lock");
  // Countdown runs at real-time pace; the arcade's 2x speed never touches it.
  for (const n of ["3", "2", "1"]) { showCount(n); sound.play("tick"); await sleep(600); }
  showCount("GO");
  sound.play("lock");
  const t0 = performance.now();
  run.clock = N.makeClock(t0);
  run.clock.start = t0; // the camera interpolates between ticks from the same origin
  env.phase = "run";
  env.active = { checkpoint: 0, sparks: 0, pauses: 0 };
  saveEnv();
  run.phase = "running";
  run.lastFrame = 0;
  setTimeout(hideCount, 250);
  if (env.version >= 4) announceZone(run.s.mode);
  if (env.version < 4) $("live").textContent = "Go";
}

// ---------- crash and ticket ----------

function onCrash(now) {
  const s = run.s;
  run.phase = "crashed";
  run.crashAt = now;
  run.ignoreUntil = now + 600;
  run.crash = { gap: s.cause === "gap-short" || s.cause === "gap-walk" };
  run.lines = [];
  $("pause").disabled = true;
  sound.play("ko");
  shake($("shaker"), 1);
  if (!reduced && !run.crash.gap) {
    const x = s.xQ / QU, y = s.yQ / QU;
    setTimeout(() => {
      const frags = Array.from({ length: 6 }, (_, i) => {
        const a = (i / 6) * Math.PI * 2 + 0.4;
        return { kind: "frag", wx: x, wy: y + 26, vx: Math.cos(a) * (60 + Math.random() * 80) - 40, vy: Math.sin(a) * 90 + 60, g: 300, vr: (Math.random() - 0.5) * 12, life: 290, color: "#fff6e1", size: 7 };
      });
      const sparks = Array.from({ length: 16 }, () => ({ kind: "spark", wx: x, wy: y + 26, vx: (Math.random() - 0.7) * 260, vy: Math.random() * 220, g: 500, life: 290, color: Math.random() > 0.5 ? "#ffd166" : "#ff9f72", size: 2 }));
      emitParts([...frags, ...sparks]);
    }, 90);
    setTimeout(() => emitParts([{ kind: "flame", wx: x + 1, wy: y + 27, vx: -10, vy: 106, life: 340, color: "#ffd166" }]), 140);
  } else if (!reduced) {
    setTimeout(() => emitParts([{ kind: "flame", wx: s.xQ / QU, wy: -20, vx: 0, vy: 120, life: 340, color: "#ffd166" }]), 320);
  }
  const r = N.result(s);
  const name = env.order[env.activeIndex];
  // Commit before any presentation: the attempt id makes this idempotent across reloads.
  env = N.commitRun(env, { name, score: r.score, cause: r.cause, causeType: r.causeType, sparks: r.sparks, pauses: run.pauses });
  saveEnv();
  window.__nn.last = { crashTick: r.crashTick, metres: r.metres, seed: s.seed };
  if (mode === "daily") postRun(name, s.seed, run.taps);
  (async () => {
    await wait(280);
    showTicket();
  })();
}

function ticketFor() {
  const me = env.runs[env.runs.length - 1];
  const done = env.runs.length === env.order.length;
  const multi = env.order.length > 1;
  return { me, done, multi };
}

function fillTicket() {
  const { me, done, multi } = ticketFor();
  $("t-name").textContent = me.name;
  $("t-dist").textContent = `${fmt(me.score)} M`;
  if (multi && env.runs.length === 1) {
    $("t-rank").textContent = "The mark to beat";
    $("t-vs").textContent = `${env.order.length - 1} to go`;
  } else if (multi) {
    const ranked = N.rankRuns(env.runs);
    const mine = ranked.find((r) => r.id === me.id);
    $("t-rank").textContent = `${ordinal(mine.rank)} of ${env.runs.length}${done ? "" : " so far"}`;
    const others = ranked.filter((r) => r.id !== me.id);
    if (others.length) {
      const top = others[0];
      const d = me.score - top.score;
      $("t-vs").textContent = d > 0 ? `${fmt(d)} m past ${top.name}` : d === 0 ? `Level with ${top.name}` : `${fmt(-d)} m short of ${top.name}`;
    } else $("t-vs").textContent = "You set the mark.";
  } else {
    $("t-rank").textContent = "";
    $("t-vs").textContent = "";
  }
  $("t-out") && ($("t-out").textContent = me.interrupted ? "Run cut short" : "The light's out");
  const copy = N.crashCopy(me.cause, me.causeType);
  $("t-what").textContent = me.interrupted ? "Run interrupted" : copy.what;
  $("t-tip").textContent = me.interrupted ? "The page reloaded mid-run, so the last saved distance counts." : copy.tip;
  paintBoardLine();
  const extra = [`◇ ${me.sparks || 0} spark${me.sparks === 1 ? "" : "s"}`];
  if (me.pauses) extra.push(`${me.pauses} pause${me.pauses === 1 ? "" : "s"}`);
  $("t-extra").textContent = extra.join("  ·  ");
  const next = env.order[env.activeIndex + 1];
  $("t-board-go").hidden = mode !== "daily";
  $("t-next").textContent = mode === "daily" ? "Try again" : !done && next ? `Pass to ${next}` : multi ? "See the round" : "See your result";
  $("live").textContent = `${me.name}: ${fmt(me.score)} metres. ${$("t-rank").textContent}`;
}

function showTicket() {
  fillTicket();
  const t = $("ticket");
  t.hidden = false;
  const btns = [$("t-next"), $("t-share"), $("t-board-go")];
  btns.forEach((b) => { b.disabled = true; });
  setTimeout(() => btns.forEach((b) => { b.disabled = false; }), Math.max(0, run.ignoreUntil - performance.now()));
}

function showTicketStatic() {
  show("play");
  resetRun();
  const me = env.runs[env.runs.length - 1];
  run.leader = leaderOf(env.runs.slice(0, -1)); // the flag this runner chased, not their own
  paintHud();
  $("pause").disabled = true;
  thumbEl.classList.add("quiet");
  sizeStage();
  // Freeze the world at the committed distance.
  run.s.xQ = me.score * 144;
  run.phase = "crashed";
  run.crash = { gap: false };
  run.crashAt = -1e9;
  run.ignoreUntil = 0;
  render(performance.now(), 0);
  fillTicket();
  $("ticket").hidden = false;
  $("t-next").disabled = false;
  $("t-share").disabled = false;
}

$("t-next").addEventListener("click", () => {
  if (performance.now() < run.ignoreUntil) return;
  if (mode === "daily") { startDaily(env.names[0]); startRun(); return; } // today's course, even if midnight has passed
  env = N.advance(env);
  saveEnv();
  route();
});
$("t-share").addEventListener("click", () => share(env.roundSeed, env.runs.slice(-1), env.version));
$("t-board-go").addEventListener("click", leaveToSetup);

// ---------- results ----------

function runsList(ol, runs, me = "") {
  ol.innerHTML = "";
  for (const r of N.rankRuns(runs)) {
    const li = document.createElement("li");
    if (r.rank === 1) li.className = "top";
    li.innerHTML = `<span class="rk">${r.rank}</span><span class="nm"></span><span class="ds">${fmt(r.score)} <small>m</small></span>`;
    li.querySelector(".nm").textContent = r.name;
    if (me && foldName(r.name) === foldName(me)) {
      li.classList.add("me");
      const you = document.createElement("small"); you.textContent = "You";
      li.querySelector(".nm").append(" ", you);
    }
    ol.append(li);
  }
}

function board(ol, gains = {}) {
  ol.innerHTML = "";
  for (const row of N.matchTable(env.match).table) {
    const li = document.createElement("li");
    const top = N.matchTable(env.match).leaders.includes(row.name) && row.points > 0;
    if (top) li.className = "lead";
    li.innerHTML = `<span class="sb-name"></span>${gains[row.name] ? '<span class="sb-gain pulse">+1</span>' : ""}<span class="sb-pts">${row.points}</span>`;
    li.querySelector(".sb-name").textContent = row.name;
    ol.append(li);
  }
}

function headFor(runs) {
  const winners = N.roundWinners(runs);
  if (runs.length === 1) return "Your run";
  if (winners.length === 1) return `${winners[0]} wins`;
  return `${winners.join(" and ")} tie`;
}

function marginOf(runs) {
  const ranked = N.rankRuns(runs);
  const second = ranked.find((r) => r.score < ranked[0].score);
  if (runs.length < 2) return "";
  if (!second) return "Dead level";
  return `Won by ${fmt(ranked[0].score - second.score)} m`;
}

function showResults() {
  show("results");
  const last = env.history[env.history.length - 1];
  $("r-round").textContent = `Round ${last.round + 1} of ${env.match.rounds}`;
  $("r-head").textContent = headFor(last.runs);
  $("r-dist").textContent = `${fmt(N.rankRuns(last.runs)[0].score)} M`;
  runsList($("r-list"), last.runs);
  $("r-margin").textContent = marginOf(last.runs);
  board($("r-board"), env.match.last || {});
  $("r-next").textContent = `Start round ${env.match.played + 1}`;
  if (last.runs.length > 1) sound.play("lock");
}
$("r-next").addEventListener("click", () => { env = N.nextRound(env); saveEnv(); showHandoff(); });
$("r-share").addEventListener("click", () => { const last = env.history[env.history.length - 1]; share(last.seed, last.runs, env.version); });

function showChampion() {
  show("champion");
  const multi = env.names.length > 1;
  const last = env.history[env.history.length - 1];
  const matchMode = env.match.rounds > 1;
  const { table, leaders } = N.matchTable(env.match);
  if (matchMode) {
    $("c-label").textContent = leaders.length > 1 ? "Match champions" : "Match champion";
    $("c-names").textContent = leaders.join(" & ");
    const pts = table[0].points;
    $("c-points").textContent = `${pts} point${pts === 1 ? "" : "s"}`;
  } else {
    const w = N.roundWinners(last.runs);
    $("c-label").textContent = multi ? (w.length > 1 ? "Round winners" : "Round winner") : "Your run";
    $("c-names").textContent = multi ? w.join(" & ") : last.runs[0].name;
    $("c-points").textContent = `${fmt(N.rankRuns(last.runs)[0].score)} M`;
  }
  runsList($("c-list"), last.runs);
  $("c-match").hidden = !matchMode;
  if (matchMode) board($("c-board"), env.match.last || {});
  let best = null;
  for (const h of env.history) for (const r of h.runs) if (!best || r.score > best.score) best = r;
  const lp = $("c-longest");
  lp.textContent = best ? best.name : "";
  if (best) { const b = document.createElement("b"); b.textContent = `${fmt(best.score)} m`; lp.append(b); }
  paintEmblem();
  if (multi) {
    sound.play("win");
    const rect = $("c-names").getBoundingClientRect();
    setTimeout(() => confetti({ count: 42, x: innerWidth / 2, y: Math.max(80, rect.top) }), 150);
  }
}

function paintEmblem() {
  const c = $("emblem");
  const dpr = Math.min(2, devicePixelRatio || 1);
  c.width = 120 * dpr; c.height = 120 * dpr;
  const g = c.getContext("2d");
  g.setTransform(dpr * 1.9, 0, 0, dpr * 1.9, 0, 0);
  g.clearRect(0, 0, 80, 80);
  glowDisc(g, 33, 28, 30, "#ffd16655");
  g.translate(32, 56);
  drawWick(g, 2, true);
}

$("again").addEventListener("click", () => {
  const link = mode === "link";
  env = N.newEnvelope(link ? linkSeed : newSeed(), env.names, env.match.rounds, link ? linkVersion : N.RUN_VERSION);
  saveEnv();
  showHandoff();
});
$("c-share").addEventListener("click", () => { const last = env.history[env.history.length - 1]; share(last.seed, last.runs, env.version); });
// Setup from the middle of a match: the match stays saved, with a way back to it.
function leaveToSetup() {
  if (mode === "link") history.replaceState(null, "", location.pathname);
  mode = "match";
  env = null;
  openTab("daily");
}
$("h-setup").addEventListener("click", leaveToSetup);
$("r-setup").addEventListener("click", leaveToSetup);
$("setup-back").addEventListener("click", () => { resumeSaved(load(KEY)); route(); });

$("c-setup").addEventListener("click", () => {
  store.del(envKey());
  env = null;
  if (mode === "link") history.replaceState(null, "", location.pathname);
  mode = "match";
  setupSeed = newSeed();
  openTab("match");
});

// ---------- share ----------

function toast(text) {
  const t = $("toast");
  t.textContent = text; t.hidden = false;
  clearTimeout(t._t);
  t._t = setTimeout(() => { t.hidden = true; }, 1800);
}

async function share(seed, runs = [], version = N.RUN_VERSION) {
  const url = `${location.origin}${location.pathname}${N.encodeChallenge(seed, version)}`;
  const text = N.shareText(runs);
  if (navigator.share) {
    try { await navigator.share({ title: "Neon Nerve", text, url }); return; }
    catch (e) { if (e && e.name === "AbortError") return; }
  }
  try { await navigator.clipboard.writeText(`${text} ${url}`); toast(runs.length ? "Score and link copied" : "Course link copied"); return; } catch { /* fall through */ }
  $("share-url").value = `${text} ${url}`;
  $("share-box").hidden = false;
  $("share-url").select();
}
$("share-close").addEventListener("click", () => { $("share-box").hidden = true; });

// ---------- daily run and crew board ----------

const apiUrl = location.hostname === "127.0.0.1" ? "http://127.0.0.1:8787" : D.API_URL;
const CODE_SHAPE = /^[\w-]{6,64}$/;
let api = null;
let boards = null;
let boardTab = "today";
let boardNote = "";
let boardFailed = false;
let boardLine = "";

function useCode(code) {
  api = apiUrl && code ? D.makeApi(apiUrl, code) : null;
  if (api) $("foot").textContent = "Daily Run names and taps go to the crew board. Everything else stays on this phone.";
}

// For the Home Screen copy of the arcade, which can't see a code saved by an invite link in Safari.
$("code-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const code = $("code").value.trim().toLowerCase();
  if (!CODE_SHAPE.test(code)) { toast("That doesn't look like a crew code"); return; }
  store.set(CODE_KEY, code);
  useCode(code);
  openTab("daily");
});

function startDaily(name) {
  const day = D.dayKey(Date.now());
  mode = "daily";
  boardLine = "";
  env = N.newEnvelope(D.dailySeed(day), [name], 1, D.courseVersion(day));
}
// The run to beat: the crew's best today, if the board on hand is for this course.
const dailyLeader = () => (boards && D.dailySeed(boards.day) === env.seed ? leaderOf(boards.today) : null);
$("daily-start").addEventListener("click", () => {
  if (!runner()) return;
  sound.play("lock");
  startDaily(runner());
  showHandoff();
});

const TABS = { today: "Today", best: "All time" };
function boardCaption() {
  if (boardTab === "today") return "Each runner's best on today's course.";
  return boards.day >= D.NEW_DAY ? "Each runner's longest Daily Run since December 30, when the zones arrived." : "Each runner's longest Daily Run on any day.";
}
function paintBoards() {
  const box = $("daily-board");
  box.replaceChildren();
  const line = (text) => {
    const p = document.createElement("p");
    p.className = "nn-copy nn-boardnote"; p.textContent = text;
    box.append(p);
  };
  if (boards) {
    const tabs = document.createElement("div");
    tabs.className = "chips";
    for (const [key, label] of Object.entries(TABS)) {
      const b = document.createElement("button");
      b.type = "button"; b.textContent = label;
      b.className = key === boardTab ? "chip on" : "chip";
      b.setAttribute("aria-pressed", String(key === boardTab));
      b.addEventListener("click", () => { boardTab = key; paintBoards(); });
      tabs.append(b);
    }
    box.append(tabs);
    const rows = boards[boardTab];
    line(rows.length ? boardCaption() : boardTab === "today" ? "No runs yet today. Go first." : "No runs yet.");
    if (rows.length) {
      const ol = document.createElement("ol");
      ol.className = "nn-runs";
      runsList(ol, rows, runner());
      box.append(ol);
    }
  }
  if (boardNote) line(boardNote);
  if (boardFailed) {
    const b = document.createElement("button");
    b.type = "button"; b.className = "ghost wide"; b.textContent = "Try the board again";
    b.addEventListener("click", refreshBoard);
    box.append(b);
  }
}

function paintBoardLine() {
  $("t-board").hidden = mode !== "daily" || !boardLine;
  $("t-board").textContent = boardLine;
}

const boardError = (e) => (e.status === 401 ? "That crew code isn't right. Ask for a new invite link." : "Can't reach the crew board. You can still run; your score goes up when you're back online.");

async function refreshBoard() {
  if (!api) return;
  boardTab = "today";
  boardFailed = false;
  boardNote = boards ? "" : "Loading the crew board...";
  paintBoards();
  try {
    await sendUnsent();
    boards = await api.board();
    boardNote = "";
  } catch (e) {
    boardNote = boardError(e);
    boardFailed = e.status !== 401;
    if (e.status === 401) $("daily-join").hidden = false;
  }
  paintBoards();
}

const loadUnsent = () => { const u = store.get(UNSENT_KEY); return Array.isArray(u) ? u : []; };

// Runs wait in storage until the server has answered, so a dead signal loses nothing.
// One send at a time: two passes over the same list could drop a run saved in between.
let sending = null;
function sendUnsent() {
  sending ??= (async () => {
    let last = null;
    for (let next = loadUnsent()[0]; next; next = loadUnsent()[0]) {
      try { last = { ...(await api.submit(next)), id: next.id }; }
      catch (e) {
        if (!D.isFinal(e)) throw e;
        last = { error: e.message, id: next.id };
      }
      store.set(UNSENT_KEY, loadUnsent().filter((r) => r.id !== next.id));
    }
    return last;
  })().finally(() => { sending = null; });
  return sending;
}

async function postRun(name, seed, taps) {
  const day = D.dayOfSeed(seed, Date.now());
  if (!api || !day) return;
  const id = `${Date.now()}-${newSeed()}`;
  store.set(UNSENT_KEY, [...loadUnsent(), { id, version: env.version, day, name, edges: D.packEdges(taps) }].slice(-20));
  boardLine = "Sending to the crew board...";
  paintBoardLine();
  try {
    let out = await sendUnsent();
    if (out?.id !== id && loadUnsent().some((r) => r.id === id)) out = await sendUnsent();
    if (out?.id !== id) boardLine = "On the crew board";
    else if (out.error) boardLine = "The crew board didn't take this run.";
    else {
      boards = out;
      boardNote = "";
      const mine = N.rankRuns(out.today).find((r) => foldName(r.name) === foldName(name));
      boardLine = !mine ? "On the crew board" : mine.score > out.score
        ? `Your best today is still ${fmt(mine.score)} m`
        : `Crew board: ${ordinal(mine.rank).toLowerCase()} today`;
    }
  } catch (e) {
    boardLine = e.status === 401 ? boardError(e) : "No signal. This run goes up next time you're online.";
  }
  paintBoardLine();
}

// ---------- link flow ----------

$("link-solo").addEventListener("click", () => {
  const name = crew[0] || "You";
  env = N.newEnvelope(linkSeed, [name], 1, linkVersion);
  saveEnv();
  showHandoff();
});
$("link-crew").addEventListener("click", () => showSetup());

$("pause").addEventListener("click", () => { if (run.manualPauses < 1) pauseRun("manual"); });
$("resume").addEventListener("click", resumeRun);

// ---------- boot ----------

mountMuteToggle($("mute"));

function load(key) {
  const e = store.get(key);
  if (!N.validEnvelope(e)) { if (e) store.del(key); return null; }
  return e;
}

function resumeSaved(saved) {
  if (!saved) return;
  env = saved.phase === "run" ? N.recoverEnvelope(saved) : saved;
  saveEnv();
}

// An invite opened over a page that is already here only changes the hash.
addEventListener("hashchange", () => { if (location.hash.startsWith("#crew=")) location.reload(); });

// A home-screen copy can sit open for days; look again when it comes back to the setup screen.
document.addEventListener("visibilitychange", () => {
  const idle = () => !$("setup").hidden && !(document.activeElement instanceof HTMLInputElement);
  if (!document.hidden && idle()) refreshIfStale(idle);
});

function boot() {
  const invite = location.hash.startsWith("#crew=") ? location.hash.slice(6) : "";
  if (CODE_SHAPE.test(invite)) {
    store.set(CODE_KEY, invite);
    history.replaceState(null, "", location.pathname);
    useCode(invite);
    openTab("daily"); // even with a match in progress
    return;
  }
  useCode(store.get(CODE_KEY));
  const hash = location.hash;
  if (hash && hash !== "#") {
    const ch = N.decodeChallenge(hash);
    if (!ch) { show("badlink"); return; }
    mode = "link";
    linkSeed = ch.seed;
    linkVersion = ch.version;
    const saved = load(LINK_KEY);
    if (saved && saved.seed === linkSeed && saved.version === linkVersion) {
      resumeSaved(saved);
      route();
      return;
    }
    $("link-back").hidden = !load(KEY);
    show("link");
    return;
  }
  openTab("daily"); // an open match is one tap away at the top
}

// Debug hook for headless checks: steps the pure sim from the current seed.
window.__nn = {
  runEdges(edges) {
    const seed = env ? env.roundSeed : mode === "link" ? linkSeed : setupSeed;
    const r = N.runEdges(seed, edges, undefined, env?.version);
    return { crashTick: r.crashTick, metres: r.metres };
  },
  get seed() { return env ? env.roundSeed : mode === "link" ? linkSeed : setupSeed; },
  get state() { const s = run.s; return s && { phase: run.phase, tick: s.tick, metres: N.distanceTenths(s.xQ) / 10, y: s.yQ / QU, dead: s.dead, next: s.next, jumps: s.jumps, presses: s.presses }; },
  env: () => env,
  // Queue the recommended jump for the next n obstacles of the live run.
  autopilot(n = 5) {
    const s = run.s;
    if (!s) return 0;
    const add = [];
    for (let i = s.next; i < s.next + n; i++) {
      const o = s.course.at(i), d = N.OBSTACLES[o.type];
      if (d.press === null) continue;
      const p = o.T - d.press;
      if (p < s.tick) continue;
      add.push({ tick: p, down: true }, { tick: p + d.rec, down: false });
    }
    run.edges.push(...add);
    run.edges.sort((a, b) => a.tick - b.tick);
    return add.length / 2;
  },
  queue(edges) { run.edges.push(...edges); run.edges.sort((a, b) => a.tick - b.tick); },
  last: null,
};

boot();
