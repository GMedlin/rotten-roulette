# Neon Nerve - Game design and implementation brief

**Code Monkey Arcade · Version 1.0 · December 13, 2026**

Proposed file `docs/briefs/neon-nerve.md`

This document is delivered inline because the workspace is read-only. The physics and clearance calculations have been checked numerically. Rendering performance, touch responsiveness and visual quality on actual phones remain unverified.

---

## 1. The game

### Name

| Candidate | Why it works |
|---|---|
| **Neon Nerve** | A little competitive, a little ridiculous. Captures the feeling of waiting until the last possible moment to jump. |
| Last Light | Strong visual identity, especially with the disappearing sunset. |
| Midnight Miles | Friendly, immediately understandable and easy to say across the room. |

**Choose Neon Nerve.**

- Browser title `Neon Nerve - Code Monkey Arcade`
- Navigation label `Neon Nerve`
- Tagline **One track. One thumb. Who cracks first?**
- Setup button **Hit the streets**
- Handoff button **I'm ready**
- Rematch button **Run it back**

### The experience

A tiny mechanical lantern sprints along an elevated glass railway through a city caught in an endless electric sunset. Every footfall leaves a streak of light. The skyline gets faster, the obstacles get closer together, and somewhere ahead is a little gold flag showing exactly where your friend crashed.

The room should get loud when you approach that flag.

Everyone plays the same course once per round. The longest distance wins. A new round brings a new course.

### Files

| File | Responsibility |
|---|---|
| `site/neonnerve.html` | Semantic screens, canvas, controls, navigation |
| `site/neonnerve.js` | Canvas renderer, input capture, audio integration, screen transitions, persistence |
| `site/neonnerve-game.js` | Seeded course generation, physics, collision, scoring, match and link functions |
| `site/neonnerve.css` | Variant colors, stage geometry, HUD and responsive layout |
| `tests/neonnerve.test.mjs` | Determinism, physics, clearance, scoring, persistence validation and link tests |

No data file, asset directory, dependencies or build step.

Load `style.css`, `fx.css`, then `neonnerve.css`. Import existing helpers from `fx.js`, `game.js` and `chips.js` where specified. Leave the shared implementation unchanged.

Add Neon Nerve to its own `.games` navigation as the seventh, active entry. Integrate the reciprocal link into existing pages as a separate arcade navigation change, respecting the repository's variant ownership rule.

### Scoring contract

- One attempt per player per round.
- Distance is the only score.
- Every round winner receives one match point.
- Equal winning distances share the point.
- Most points after the configured rounds wins the match.
- Tied champions share the win.
- No play-chip stakes, payouts, purchases, revives or scoring multipliers.

---

## 2. Art direction

### A city made of light

The visual centerpiece is an enormous striped sun sinking between two banks of dark skyscrapers. Its reflection breaks apart across a purple perspective grid. An almost-white strip of elevated track cuts across the lower third.

The sky is rich and saturated. The playable surface is exceptionally clear.

Use warm arcade chrome around a cool, luminous world. Coming back to the scoreboard should feel like coming back into the theater lobby.

### Palette

Retain the shared tokens everywhere outside the game world.

| Role | Hex | Treatment |
|---|---|---|
| Arcade background | `#14110f` | Existing `--bg` |
| Panels | `#1f1a16` | Existing `--panel` |
| Text | `#f3e6c8` | Existing `--cream` |
| Main action | `#ad2b24` | Existing `--action` |
| Winner | `#e8b33d` | Existing `--gold` |
| Winner highlight | `#ffe395` | Existing `--gold-hi` |
| Live information | `#8fe4ff` | Existing `--cyan` |
| Upper sky | `#090923` | Deep midnight blue |
| Lower sky | `#38135d` | Violet twilight |
| Horizon | `#d44288` | Electric rose |
| Sunset rim | `#ff9464` | Warm orange |
| Sun crown | `#fff0a8` | Lemon cream |
| Sun base | `#ff407f` | Hot pink |
| Far buildings | `#361953` | Atmospheric purple |
| Near buildings | `#100e2b` | Nearly black indigo |
| Grid floor | `#110d30` | Dark reflection bed |
| Grid lines | `#ac52ff` | Violet |
| Track edge | `#54f5ed` | Electric turquoise |
| Runner shell | `#fff6e1` | Existing `--white` |
| Runner core | `#ffd166` | Candle gold |
| Hazard edge | `#ff637d` | Saturated coral |
| Hazard interior | `#501a3e` | Dark wine |

Reserve gold for the runner's heart, distance milestones, leader flag and winners. Reserve solid coral outlines for dangerous geometry.

Window lights never use the hazard color.

### Camera and coordinate system

Physics operates in **world units**, abbreviated `u`.

- Visible world width is always `480u`.
- Runner center is always at `x = 88u`.
- Portrait world height is `640u`.
- Landscape world height is `300u`.
- Track baseline is `H - 104u` in portrait and `H - 60u` in landscape.
- The horizon is `0.56H` in portrait and `0.43H` in landscape.
- `12u` of horizontal travel equals one displayed metre.

At 390px viewport width, the portrait canvas occupies the available 358px and is approximately 477px tall.

Landscape maintains the same 480u horizontal view. Fit the canvas uniformly inside the available space and center it. Use dark side margins where necessary.

**Landscape grants no extra warning distance.** Never stretch the world horizontally or reveal additional obstacles because the device is wider.

```js
function sizeStage(canvas, cssWidth, cssHeight, landscape) {
  const W = 480;
  const H = landscape ? 300 : 640;
  const scale = Math.min(cssWidth / W, cssHeight / H);
  const dpr = Math.min(2, devicePixelRatio || 1);

  canvas.style.width = `${W * scale}px`;
  canvas.style.height = `${H * scale}px`;
  canvas.width = Math.round(W * scale * dpr);
  canvas.height = Math.round(H * scale * dpr);

  const g = canvas.getContext("2d", { alpha: false });
  g.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);

  return {
    g, W, H, scale,
    ground: H - (landscape ? 60 : 104),
    horizon: H * (landscape ? .43 : .56),
  };
}
```

Resize only when the available stage bounds or orientation change. Freeze the run during an orientation change and offer **Resume**.

### Layer stack

Parallax is expressed as a fraction of horizontal course travel. Positive travel moves scenery left.

| Back to front | Speed | Rendering |
|---|---:|---|
| Sky gradient | 0 | Cached background |
| Sun and halo | 0 | Baked into sky cache |
| 48 stars | 0.008× | Transparent repeating strip |
| Far skyline | 0.045× | Cached repeating silhouette |
| Atmospheric haze | 0 | Cached gradient |
| Mid skyline | 0.16× | Cached building and window strip |
| Grid floor | 0.32× | Cached floor color, two batched line paths |
| Track supports | 0.72× | Repeating cached strip, clipped at gaps |
| Track surface | 1.00× | Solid segments and edge strokes |
| Leader flag | 1.00× | Cached pennant, dynamically positioned |
| Runner trail | World history | Two batched paths |
| Runner | Fixed horizontal position | Cached animation frames |
| Obstacles | 1.00× | Cached shapes positioned from course data |
| Dust and sparks | Event dependent | Pooled particles on game canvas |
| HUD | 0 | Stationary semantic HTML |
| Callouts | 0 | Reserved HTML strip above the playfield |

Reduced motion multiplies decorative scrolling speeds by `0.25`. Track, obstacles and runner physics retain their exact positions.

### Sky and skyline

The sun's center sits at `x = 300u`, slightly ahead of the runner, with its lower portion disappearing behind the skyline.

Use radius `100u` in portrait and `66u` in landscape.

Create one static sky canvas per stage size.

```js
function paintSky(g, W, H, horizon) {
  const sky = g.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, "#090923");
  sky.addColorStop(.50, "#38135d");
  sky.addColorStop(.83, "#d44288");
  sky.addColorStop(1, "#ff9464");

  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);

  const r = H > 400 ? 100 : 66;
  paintSun(g, 300, horizon - r * .68, r);
}

function paintSun(g, x, y, r) {
  const halo = g.createRadialGradient(x, y, r * .6, x, y, r * 1.85);
  halo.addColorStop(0, "#ff90656b");
  halo.addColorStop(1, "#ff407f00");
  g.fillStyle = halo;
  g.fillRect(x - 2*r, y - 2*r, 4*r, 4*r);

  g.save();
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.clip();

  const sun = g.createLinearGradient(0, y - r, 0, y + r);
  sun.addColorStop(0, "#fff0a8");
  sun.addColorStop(.42, "#ffad62");
  sun.addColorStop(1, "#ff407f");
  g.fillStyle = sun;

  // Solid upper crown. Lower bands reveal the sky beneath.
  const split = y - .15*r;
  g.fillRect(x - r, y - r, 2*r, split - (y - r));

  const step = 1.15*r / 9;
  for (let i = 0; i < 9; i++) {
    const gap = step * (.10 + .055*i);
    g.fillRect(x - r, split + step*i + gap, 2*r, step - gap);
  }

  g.restore();
}
```

Build each skyline as a seamless `960u` strip.

**Far skyline**

- Buildings 12-42u wide and 22-92u tall.
- Mostly flat roofs, with occasional narrow antennae.
- Use three shades of violet.
- No individual windows.

**Mid skyline**

- Buildings 26-64u wide and 32-126u tall.
- Stepped crowns, rooftop tanks and narrow antenna masts.
- Windows on an 8u horizontal and 11u vertical lattice.
- Light approximately 18% of windows.
- Window colors `#ffbb82`, `#8fe4ff` and `#c9a6ff` at 40-65% opacity.
- Keep the tallest structures near the strip's outer thirds.

Use a separate fixed decorative seed for construction. Windows never flicker.

Two `drawImage()` calls per strip handle wrapping. Perform all window drawing when generating the cache.

### Perspective grid

The grid should look like a sheet of purple glass extending beneath the elevated railway.

Draw the floor gradient and a narrow vertical reflection of the sun into an offscreen canvas. Composite the moving lines above it.

The following function operates in world coordinates. `distance` is the current course travel in world units. `beat` ranges from zero to one.

```js
function drawGrid(g, W, H, horizon, distance, beat, reduced) {
  const depth = H - horizon;
  const vanishingX = 300;
  const travel = distance * .32 * (reduced ? .25 : 1);
  const phase = (travel % 72) / 72;

  g.save();
  g.beginPath();
  g.rect(0, horizon, W, depth);
  g.clip();

  // Rays converge at the same point as the sun's reflection.
  g.beginPath();
  for (let i = -11; i <= 11; i++) {
    const bottomX = vanishingX + (i - phase) * 72;
    g.moveTo(vanishingX, horizon);
    g.lineTo(bottomX, H);
  }

  g.strokeStyle = "#ac52ff";
  g.globalAlpha = .36;
  g.lineWidth = 1.25;
  g.stroke();

  // Squared spacing compresses the distant rows.
  const rowPhase = (travel % 96) / 96;
  g.beginPath();

  for (let i = 0; i < 15; i++) {
    const t = (i + rowPhase) / 15;
    const y = horizon + depth * t * t;
    g.moveTo(0, y);
    g.lineTo(W, y);
  }

  g.globalAlpha = .34 + (reduced ? 0 : .10 * beat);
  g.strokeStyle = "#c16cff";
  g.lineWidth = 1.35;
  g.stroke();

  g.restore();
}
```

Bake a low-opacity bloom into the cached floor beneath these lines. Do not use `shadowBlur` in the frame loop.

### Track

The track is a floating ceramic rail with three visible edges.

1. A 3u ice-white running surface.
2. A 5u turquoise illuminated strip immediately beneath it.
3. A 17u dark indigo fascia with diagonal seams every 48u.

The underside fades into the grid. Occasional supports extend down and out of view.

Cut gaps through all three edges and the supporting structure. A missing track must read as empty space even in a grayscale screenshot.

### Performance budget

Targets apply to a representative midrange phone during sustained play.

| Resource | Budget |
|---|---:|
| Rendering target | 60fps |
| Simulation | 120 fixed ticks/second |
| CPU time for simulation and drawing | p95 ≤ 8ms per rendered frame |
| Presented frame interval at 60Hz | p95 ≤ 16.7ms |
| Backing resolution | DPR ≤ 2 |
| Active game canvases | 1 |
| Offscreen caches | ≤ 8 surfaces, packed where practical |
| Total cached bitmap memory | ≤ 12 MiB |
| Canvas paint operations | ≤ 85/frame normally, ≤ 120 during crash |
| Live gameplay particles | 24 |
| Crash particles, replacing gameplay pool | 32 |
| Trail history | 14 samples |
| Visible hazards | ≤ 5 |
| Per-frame gradient creation | 0 |
| Per-frame canvas blur/filter operations | 0 |
| Per-frame layout measurements | 0 |

Use cached sprites at native stage resolution for the runner and obstacles. Render distant scenery caches at one pixel per world unit.

Separate `requestAnimationFrame` rendering from simulation. On 120Hz displays, cap presentation at 60fps using timestamp-based frame scheduling while retaining the 120Hz simulation.

If the rolling p95 drawing time exceeds 10ms over 120 rendered frames, drop the decorative star layer, halve particle capacity and render the background caches at reduced resolution. Never simplify collision, change speed or alter the course.

---

## 3. The runner

### Meet Wick

Wick is a little self-propelled lantern.

Its body is an asymmetrical folded ceramic shell surrounding a bright vertical flame. Two long, reverse-jointed spring legs end in curved sliding feet. A pair of thin copper streamers trails from the shell.

No human head, face, recognizable animal outline, costume or borrowed character proportions.

At rest, Wick looks like a precious object that someone accidentally taught to run.

### Silhouette

```text
       ╲     ╱
        ╲___╱
    ───╱     ╲
   ───│  ◇    ╲
       ╲     ╱
        ╲___╱
        ╱   ╲
      _╱     ╲__
```

- Nominal art bounds are 36u wide and 46u tall, excluding streamers.
- Collision bounds are 18u wide and 38u tall.
- The collision rectangle is centered on the runner's fixed horizontal anchor and starts at the feet.
- Streamers, light, swinging feet and squash never collide.

### Canvas character

Render this function into an animation atlas at initialization. Its origin is the center of Wick's feet. Positive vertical canvas coordinates point down.

```js
function drawWick(g, frame, airborne = false) {
  const a = frame * Math.PI / 4;
  const bob = airborne ? 0 : Math.abs(Math.sin(a)) * 2;
  const stride = airborne ? 5 : Math.sin(a) * 11;

  function line(color, width, points) {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.lineCap = "round";
    g.lineJoin = "round";
    g.beginPath();
    g.moveTo(...points[0]);
    for (let i = 1; i < points.length; i++) {
      g.lineTo(...points[i]);
    }
    g.stroke();
  }

  function leg(side, color) {
    const foot = side * stride;
    const lift = airborne
      ? (side === 1 ? 8 : 13)
      : Math.max(0, side * Math.cos(a)) * 7;

    line(color, 3.5, [
      [side * 4, -15 - bob],
      [foot * .35 - 4, -8 - lift * .6],
      [foot, -2 - lift],
      [foot + 5, -2 - lift],
    ]);
  }

  g.save();

  leg(-1, "#8377bd");

  g.translate(0, -bob);

  // Two independent trailing copper filaments.
  line("#ff9f72", 2, [
    [-9, -32], [-19, -34], [-27, -31],
  ]);
  line("#54f5ed", 1.8, [
    [-10, -27], [-22, -25], [-31, -28],
  ]);

  // Folded porcelain shell.
  g.beginPath();
  g.moveTo(-12, -35);
  g.lineTo(-3, -41);
  g.lineTo(9, -39);
  g.lineTo(16, -28);
  g.lineTo(8, -16);
  g.lineTo(-5, -13);
  g.lineTo(-14, -24);
  g.closePath();
  g.fillStyle = "#fff6e1";
  g.fill();

  // Recessed chamber.
  g.beginPath();
  g.moveTo(-6, -33);
  g.lineTo(5, -36);
  g.lineTo(11, -28);
  g.lineTo(5, -20);
  g.lineTo(-4, -18);
  g.lineTo(-9, -25);
  g.closePath();
  g.fillStyle = "#261b45";
  g.fill();

  // Suspended flame.
  g.beginPath();
  g.moveTo(3, -34);
  g.quadraticCurveTo(9, -27, 4, -22);
  g.quadraticCurveTo(-5, -19, -4, -27);
  g.quadraticCurveTo(0, -26, 3, -34);
  g.fillStyle = "#ffd166";
  g.fill();

  line("#54f5ed", 2.2, [
    [-9, -38], [-13, -46],
  ]);
  line("#fff6e1", 2.2, [
    [5, -40], [10, -45],
  ]);

  g.translate(0, bob);
  leg(1, "#8fe4ff");
  g.restore();
}
```

Give the chamber a soft, cached, 24u-radius gold halo behind the sprite.

### Run cycle

Use eight frames.

| Frame | Pose |
|---:|---|
| 0 | Front foot passing beneath the body |
| 1 | Front foot extending |
| 2 | Maximum stride |
| 3 | Front foot settling |
| 4 | Opposite foot passing |
| 5 | Opposite extension |
| 6 | Maximum reverse stride |
| 7 | Recovery |

Advance by distance, with one cycle every 96u.

```js
const frame = Math.floor(distance / 12) % 8;
```

This produces a 320ms cycle at starting speed and a 200ms cycle at maximum speed. Footwork accelerates as the world does.

### Jump and landing

| Event | Visual treatment |
|---|---|
| Takeoff | Immediately apply jump impulse. Stretch to 90% width and 112% height for 75ms. |
| Rising | Fold back leg and extend front foot. |
| Holding | Chamber grows brighter over the first 200ms. |
| Apex | Return to natural proportions. Both legs tuck. |
| Falling | Extend both legs toward the track. |
| Landing | Compress to 116% width and 82% height for 50ms. |
| Recovery | Return to neutral over 90ms with `--ease-out`. |

Anchor every transformation at the feet. No anticipation delay before takeoff.

On landing, emit six turquoise flecks originating behind the feet, traveling 8-24u left and 3-9u upward over 180ms.

A second jump may interrupt the landing animation immediately.

### Light trail

Record the world position of the lantern chamber every two simulation ticks.

Retain 14 samples, representing approximately 233ms of movement.

Draw two smooth paths through the history.

- Outer ribbon, 6u wide, turquoise at 14% opacity.
- Inner ribbon, 2u wide, cream at 65% opacity.

Taper by splitting each ribbon into three progressively narrower sections. Translate historical horizontal positions using the current world distance.

The trail should reveal the exact shape of the player's jump.

Reduced motion retains a short, static 18u tail.

### Crash

Wick's flame escapes.

| Time | Action |
|---:|---|
| 0ms | Commit the run. Freeze the distance. Play `ko`. |
| 0-90ms | Compress the shell against the contact point. |
| 0-180ms | Advance decorative recoil at one-third speed. |
| 90ms | Split the shell into six cached angular fragments. |
| 90-380ms | Fragments travel outward 18-42u. Emit 16 small amber sparks. |
| 140-480ms | A single gold flame rises 36u and fades. |
| 280ms | Reveal the crash ticket and enable its actions. |
| 560ms | End remaining effects. |

A gap crash sends the intact lantern below the track before releasing its flame.

The simulation has already ended before the crash sequence begins. A skip immediately renders the final ticket.

Reduced motion shows a stationary extinguished lantern and the result with a 100ms fade.

---

## 4. Obstacles, physics and seeded course

### Obstacle vocabulary

The five obstacles teach three actions.

**Tap. Hold. Release early.**

All dimensions below use world units. Solid hazards are axis-aligned in collision space, even when their decorative corners are beveled.

| ID | Name | Art | Collision | Intended action |
|---|---|---|---|---|
| S | Switchbox | 36 × 30 coral ceramic block with clipped corners | 28 × 26 | Tap |
| W | Heat sink | 64 × 36 dark wine block with four luminous cooling ribs | 56 × 32 | Tap |
| H | Signal tower | 40 × 88 tall split column with two upward chevrons | 32 × 84 | Hold |
| G | Broken rail | Exposed turquoise rail ends, falling cables and empty center | Gap between deterministic support boundaries | Hold |
| A | Low bridge | Switchbox below a suspended 72 × 26 coral beam | Lower box 28 × 26, upper beam 64 × 18 | Short tap |

Solid obstacles are inset 4u on each horizontal side and 4u from their exposed top. Ground-level hazards extend to the track baseline.

For the bridge, the artwork's underside is 138u above the surface. Its collision underside is 142u. The highest safe runner-foot position while beneath it is therefore 104u.

Every hazard receives a 2u coral perimeter and dark interior. Small hatch marks reinforce dangerous faces.

#### Broken rail

Generate the unsupported interval from world distances at `T - 30` and `T + 30`, where `T` is the obstacle's center encounter tick.

Move the visible rail edges 6u farther apart than those collision boundaries. This creates forgiving invisible support at both lips.

The runner's center determines support. Feet may visibly overlap the edge.

#### Jump cues

Paint launch marks into the track fascia.

- One short cream dash for a normal tap.
- Two connected cyan dashes for a hold.
- One short dash followed by a downward hook for a low bridge.

Place the center of the cue at the recommended takeoff world position. It passes directly under Wick at the ideal jump tick.

Show a tiny `TAP`, `HOLD` or `SHORT` label above the first occurrence of each action. Remove instructional labels after the introductory five obstacles.

The marks remain throughout the course.

### Collectibles

Include **sparks**.

One small hollow gold diamond appears on the recommended arc above each Signal Tower, Broken Rail and Low Bridge.

- Art radius 7u.
- Collection radius 12u around the diamond center.
- Contact tested against the runner's chamber center.
- Position it at the recommended trajectory's chamber position at tick `T`.
- Collection produces a short gold streak into the lantern.
- Show the collected count on the crash card.

Sparks have **zero scoring value**. They reward controlled jumps and teach trajectory without changing the competitive rules.

### Physics constants

Use positive vertical velocity for upward movement.

| Constant | Value |
|---|---:|
| Simulation frequency | 120Hz |
| Fixed timestep | 1/120 second |
| Starting speed | 300u/s |
| Maximum speed | 480u/s |
| Gravity | 2,400u/s² |
| Jump impulse | 600u/s |
| Additional upward acceleration while held | 1,200u/s² |
| Hold boost window | 24 ticks, 200ms |
| Maximum effective hold | 200ms |
| Coyote time | 9 ticks, 75ms |
| Jump buffer | 12 ticks, 100ms |
| Runner hitbox | 18 × 38u |
| Distance conversion | 12u/metre |

The jump is deliberately generous. A tap clears low obstacles comfortably. A long press produces a materially different arc.

### Integer simulation

Maintain positions in `1/120u` increments. Velocities are integer world units per second.

At each tick, gravity subtracts 20 velocity units. Holding adds 10 back.

```js
export const HZ = 120;
export const Q = 120;
export const RUN_VERSION = 1;

export function speedAt(xQ) {
  const band = Math.floor(xQ / (100 * 12 * Q));
  return Math.min(480, 300 + 15 * band);
}

export function advanceVertical(s) {
  if (s.grounded) return;

  const boost = s.held && s.airTicks < 24;

  s.vy += boost ? -10 : -20;
  s.yQ += s.vy;
  s.airTicks++;
}

export function launch(s) {
  s.grounded = false;
  s.vy = 600;
  s.airTicks = 0;
  s.coyote = 0;
  s.buffer = 0;
}

export function distanceTenths(xQ) {
  return Math.floor(xQ / 144);
}
```

A position of `yQ = 0` means the runner's feet are on track level. Convert to canvas coordinates with `ground - yQ / Q`.

### Jump measurements

The following values come from numerically evaluating the discrete update above.

| Hold | Peak height | Airborne duration |
|---:|---:|---:|
| 0ms | 72.5u | 492ms |
| 50ms | 86.75u | 542ms |
| 100ms | 99.5u | 592ms |
| 150ms | 110.75u | 625ms |
| 200ms | 120.5u | 667ms |

A full hold clears the tall tower. It collides with the Low Bridge's ceiling when launched on the intended approach.

There is no double jump, downward slam or variable gravity after the boost window.

Releasing permanently ends the current jump's boost. A second press during that jump may buffer the next jump but cannot restart the boost.

### Tick order

For simulation tick `k`, execute these operations in order.

1. Apply input edges assigned to tick `k` in timestamp order.
2. Start a jump if a fresh or buffered press is eligible.
3. Advance horizontal distance by `speedAt(xQ)`.
4. Advance vertical velocity and position.
5. Resolve track support and landing.
6. Test all overlapping solid hazards.
7. Resolve falling into a gap.
8. Resolve spark collection and near misses.
9. Record distance milestones.
10. Increment the tick counter.

A grounded runner crossing a gap edge receives nine ticks of coyote time at track height. A jump during those ticks starts normally. On expiry, the run ends.

An airborne runner descending to track height inside an unsupported interval immediately crashes. Coyote time is exclusively for walking off an edge.

Landing makes a buffered jump eligible on the following tick.

Use strict overlap for collisions. Exact edge contact is safe.

```js
export function solidHit(s, obstacle) {
  const dxQ = Math.abs(s.xQ - obstacle.xQ);

  const horizontal =
    dxQ < (9 + obstacle.width / 2) * Q;

  const vertical =
    s.yQ < obstacle.top * Q &&
    s.yQ + 38 * Q > obstacle.bottom * Q;

  return horizontal && vertical;
}
```

Maximum horizontal movement is 4u per tick. No solid collision interval is narrow enough to be skipped at that speed.

### Speed curve

Increase speed by 15u/s every 100 metres. Cap at 480u/s after 1,200 metres.

| Distance | Speed | Approximate time remaining when a hazard center first enters view |
|---:|---:|---:|
| 0m | 300u/s | 1.31s |
| 300m | 345u/s | 1.14s |
| 600m | 390u/s | 1.01s |
| 900m | 435u/s | 0.90s |
| 1,200m+ | 480u/s | 0.82s |

No abrupt difficulty change after the cap. Later difficulty comes from the sequence of required jump types.

### Course generation

Generate an endless sequence of encounters on a deterministic horizontal travel timeline.

Each obstacle has a center encounter tick `T`. Its horizontal position is the distance the runner will have covered at that tick, assuming the run continues.

This allows spacing to be specified in reaction time while preserving physically correct world positions through speed changes.

Use a small integer PRNG with fully specified arithmetic.

```js
export function makeRandom(seed) {
  let s = seed >>> 0;

  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s;
  };
}

export function makeTravel() {
  const d = [0];

  return function distanceAt(tick) {
    if (!Number.isSafeInteger(tick) || tick < 0) {
      throw new RangeError("Invalid tick");
    }

    while (d.length <= tick) {
      const x = d[d.length - 1];
      d.push(x + speedAt(x));
    }

    return d[tick];
  };
}
```

The example travel function is suitable for tests. In production, retain a rolling travel window covering the previous 120 ticks and the next 480 ticks, with absolute tick offsets. Discard retired obstacles and historical travel samples.

No procedural decision reads the viewport, input, device speed, wall clock or particle state.

#### Introductory sequence

The first encounter is at tick 240, exactly two seconds into the run.

Introduce obstacles in this order:

```text
S → W → H → G → A
```

Use 174 ticks between introductory centers, plus a small deterministic variation derived from the round seed.

```js
const introExtra = (seed, i) =>
  6 * ((seed >>> (i * 2)) & 3);
```

Apply `introExtra(seed, i)` after introductory obstacle `i`, indexed from zero. The arrangement teaches the complete vocabulary before difficult combinations begin.

#### Pattern library

After the introduction, generate chunks of four obstacles.

| Index | Pattern | Character |
|---:|---|---|
| 0 | `SWHG` | Build upward |
| 1 | `HASW` | Hold, then immediately control height |
| 2 | `WGSA` | Long obstacle, gap, two short jumps |
| 3 | `AHGS` | Short, high, high, reset |
| 4 | `GHWA` | Long hold sequence ending low |
| 5 | `WAHG` | Change height twice |
| 6 | `HGAH` | Hold, hold, release, hold |
| 7 | `AGWH` | Precision opening, fast finish |

Use the high bits of one PRNG draw per chunk. Before 500m, choose among the first four patterns. After 500m, choose among all eight.

```js
const PATTERNS = [
  "SWHG", "HASW", "WGSA", "AHGS",
  "GHWA", "WAHG", "HGAH", "AGWH",
];

function nextPattern(random, metres) {
  const index = random() >>> (metres < 500 ? 30 : 29);
  return PATTERNS[index];
}

function gapTicks(metres) {
  if (metres < 200) return 174;
  if (metres < 500) return 144;
  if (metres < 1000) return 126;
  return 108;
}
```

After each generated obstacle, add the base gap evaluated at that obstacle's center distance, plus the corresponding chunk offset from `[0, 12, 0, 24]`.

Apply the fourth offset across the chunk boundary.

### Minimum spacing

| Band | Minimum center gap | Minimum time | Lower-bound center distance within band |
|---|---:|---:|---:|
| 0-199m | 174 ticks | 1,450ms | 435u |
| 200-499m | 144 ticks | 1,200ms | 396u |
| 500-999m | 126 ticks | 1,050ms | 393.75u |
| 1,000m+ | 108 ticks | 900ms | 405u |
| At speed cap | 108 ticks | 900ms | 432u |

Calculate exact position differences using `distanceAt()`. Never convert spacing using just the current speed when a gap crosses a speed boundary.

### Guaranteed-clearable rules

Define the recommended jump for each obstacle relative to its encounter tick.

| Obstacle | Press tick | Recommended hold | Guaranteed press window | Guaranteed hold window |
|---|---:|---:|---:|---:|
| Switchbox | `T - 30` | 8 ticks | ±7 ticks | 0-24 ticks |
| Heat sink | `T - 30` | 8 ticks | ±7 ticks | 0-24 ticks |
| Signal tower | `T - 40` | 24 ticks | ±7 ticks | 20-24 ticks |
| Broken rail | `T - 40` | 24 ticks | ±7 ticks | 20-24 ticks |
| Low bridge | `T - 30` | 8 ticks | ±7 ticks | 0-14 ticks |

Each recommended press has at least 116ms of total timing tolerance.

I checked these windows against the specified integer jump integration and obstacle dimensions over **5,018,625 isolated combinations** of encounter tick, press timing and hold duration, including all speed transitions through the cap. Every checked combination cleared its obstacle.

That check covers local geometry. The implementation must also test complete sequences.

The minimum 108-tick center spacing allows consecutive jumps inside these windows:

- Latest previous landing is `T + 57` for a full-height jump launched 23 ticks before an encounter.
- Earliest next press is `T + 108 - 47`, or `T + 61`.
- At least four grounded ticks remain even under those conservative extremes.

Keep the timing windows as a versioned contract. If an obstacle cannot satisfy them, reject that obstacle definition during tests.

Do not silently reroll individual hazards during play.

### Fixed-timestep input

The simulation consumes timestamped press and release edges.

```js
// t0 and event.timeStamp must share the same time origin.
export function inputTick(eventMs, t0) {
  return Math.max(0, Math.floor((eventMs - t0) * 120 / 1000));
}
```

Capture `pointerdown`, `pointerup`, `pointercancel` and lost pointer capture. Support Space and Arrow Up for desktop play. Ignore key repeat and secondary pointers.

- Use `touch-action: none` on the active play surface.
- Capture the active pointer.
- Treat cancellation as release.
- Normalize legacy epoch-based event timestamps to the `performance.now()` time origin.
- Preserve edge ordering when press and release occupy the same tick.
- A same-tick press and release still launches a minimum-height jump.
- Ignore a finger already held during countdown until it is released.

Derive the simulation's target tick from elapsed monotonic time, excluding paused intervals.

```js
function advanceTo(now) {
  const target = Math.floor((now - startMs - pausedMs) * 120 / 1000);

  while (state.tick < target && !state.dead) {
    step(state, inputsForTick(state.tick));
  }

  render(state);
}
```

Maintain a rolling 30-tick snapshot history. If a browser delivers an event after its assigned tick has been simulated, restore the corresponding snapshot and replay the buffered edges up to the current tick.

Hold irreversible crash persistence for four ticks, approximately 33ms, to accommodate ordinary late delivery. Deduplicate presentation events by tick and event ID during resimulation.

For a main-thread interruption exceeding 250ms, pause at the last simulated tick and require **Resume**. Never fast-forward through seconds of unseen obstacles.

A hidden document also pauses immediately. Resume with a stationary three-beat countdown, preserving the prior jump state and requiring a fresh press to boost only if the original hold remains physically active.

The deterministic guarantee applies to equal normalized input ticks. Different physical touch hardware can introduce different input latency, which requires separate phone testing.

---

## 5. Game feel

### The important moments

The game should feel responsive even with sound disabled and all decorative motion removed.

Give the most attention to five moments.

1. The first press.
2. Clearing something by a hair.
3. Passing a friend's flag.
4. Reaching a distance milestone.
5. Losing the lantern.

### Speed lines

Begin at 400m.

Use three to six faint horizontal streaks confined to the upper and lower edges of the world. They move at 1.3 times course speed and last 120-220ms.

Increase their frequency gradually to maximum speed. Keep the central obstacle-reading area clear.

No speed lines under reduced motion.

### Screen shake

| Event | Strength | Duration |
|---|---:|---:|
| Ordinary jump or landing | None | - |
| Near miss | None | - |
| Milestone | None | - |
| Crash | 3 CSS px | 240ms |

Call `shake()` on a wrapper containing only the canvas. The HUD and controls remain stationary.

Never call `flash()` during a run.

Disable shake, spatial callouts, moving particles and the crash slow-motion sequence under reduced motion.

### Near misses

Track the smallest positive vertical clearance while the player's hitbox horizontally overlaps a solid obstacle.

For a gap, measure the world distance beyond the far support boundary at landing.

Trigger **CLOSE!** once when:

- A solid hazard was cleared with less than 5u of vertical clearance.
- A landing occurred within 8u of the far edge of a gap.

Do not trigger for a crash.

Show the word in 24px condensed cream type above the track, with two short coral rules. Scale from 90% to 100% over 100ms and hold for 300ms.

Use a 1,200ms cooldown. Crossing the leader flag or a milestone takes presentation priority.

### Milestones

Every 500m, give the whole room a clear indication of the achievement.

```text
        ━━━━━  500 M  ━━━━━
             STILL LIT
```

| Distance | Caption |
|---:|---|
| 500m | STILL LIT |
| 1,000m | FOUR FIGURES |
| 1,500m | NO BRAKES |
| 2,000m | WHO INVITED THIS GUY? |
| Every subsequent 500m | STILL GOING |

Use a variant-local HTML stinger positioned in the upper 18% of the stage. The shared `banner()` covers the center of the viewport, which would obstruct the upcoming course.

- 100ms entrance.
- 550ms hold.
- 150ms exit.
- 32px Bebas Neue distance.
- 13px Roboto Slab caption.
- Dark translucent backing and gold rules.

The course keeps moving normally.

Under reduced motion, display the same information statically for 800ms.

### Beat-synced grid

Use a 120 BPM pulse, locked to simulation time. One beat occurs every 60 simulation ticks.

```js
function gridBeat(tick) {
  const phase = (tick % 60) / 60;
  return Math.exp(-phase * 7);
}
```

The pulse raises line opacity from 34% to 44% and returns smoothly. It never changes the brightness of the whole sky or screen.

Music follows the grid's clock. Audio availability has no effect on the simulation.

Under reduced motion, use constant opacity.

### HUD

```text
 RILEY                     ROUND 2 / 3
  0472.6 m             FLAG  535.4 m
```

- Use a fixed-width numeric area.
- Distance appears in 44px Bebas Neue with tabular figures.
- The first runner sees `SET THE MARK`.
- Subsequent runners see the best completed distance this round.
- Update the numeric distance whenever its displayed tenth changes.
- Keep the leader mark fixed during the attempt.
- Once passed, replace it with `NEW LEAD` and a gold underline.
- Screen readers receive milestones and final results, without continuous distance announcements.

### The ghost flag

This is the signature feature.

Store the exact horizontal position of the leading crash. Draw an 82u gold flagpole at that position.

```js
const flagX = 88 + (leaderXQ - state.xQ) / 120;
```

The pole stands behind the track and cannot collide. Place the pennant above the runner's ordinary foot-level obstacle silhouettes.

When the flag enters the visible course, its gold pennant shows the leader's first initial. The HUD supplies the complete name and distance.

When Wick passes the mark:

1. The pennant folds backward.
2. Two gold ribbons stream off the pole.
3. `NEW LEAD` appears for 600ms.
4. Play a rising two-note sound.

Only declare a new lead after the visible, scored distance exceeds the previous best. Exact ties display `LEVEL`.

A flag is never allowed to obscure an obstacle. Draw the obstacle fully in front.

### Optional replay ghost

**Leave the running ghost out of version 1.**

With identical forward speed, a replay runner would occupy Wick's horizontal position for the entire attempt. Its overlapping jump arcs would make the most important part of a portrait screen harder to read.

The flag delivers the competitive information in a single unmistakable moment.

Record input edges for deterministic testing. Do not retain player recordings in ordinary match storage.

---

## 6. Crew flow and screens

### Shared layout rules

At a 390px viewport:

- 16px outer gutters.
- 358px content width.
- 8px gaps.
- 14px card radii.
- 18px stage radius.
- 44px minimum touch targets, including `.fx-mute`.
- Existing Bebas Neue and Roboto Slab fonts.
- Existing red physical primary button.
- Gold dashed borders reserved for result tickets.

Use a condensed `Games` disclosure during active play. Collapse the full masthead to a 44px header.

Names wrap on setup and results. Truncate long names in the live header with an accessible full label.

### Screen 1 - Setup

```text
┌─────────────────────────────────────┐
│  ◇  NEON NERVE          [Sound on] │
│     One track. One thumb.           │
│     Who cracks first?               │
├─────────────────────────────────────┤
│ Movies     NBA Salaries NBA Fantasy│
│ Battle Sim Video Games  Cap Clash  │
│         [ NEON NERVE ]             │
├─────────────────────────────────────┤
│                                     │
│         ▄▄  ░░░░░  ▄▄              │
│       ▄███  ▀▀▀▀▀  ███▄            │
│   ──◇──────────────────────         │
│         TAP OR HOLD                 │
│                                     │
├─────────────────────────────────────┤
│ THE CREW                            │
│ [Garett ×] [Riley ×] [Morgan ×]    │
│ [ Add a name                ] [Add] │
│                                     │
│ ROUNDS             [−]  3  [+]     │
│                                     │
│ One run each. Same track.           │
│ Farthest wins the round.            │
│                                     │
│ [        HIT THE STREETS          ] │
│ [        Share this course        ] │
└─────────────────────────────────────┘
```

Use a static 112px preview generated by the game's own renderer. The preview is decorative and contains no actual upcoming obstacle sequence.

Default to one round.

Support one to eight players and one to ten rounds. A solo player can practice a shared course.

Reuse `rr.players` for names. Trim names to 20 characters and use `foldName()` from `chips.js` to reject equivalent duplicates. Never initialize a chip wallet.

Collect the full crew before starting and lock the roster for the duration of the match.

### Screen 2 - Handoff

```text
┌─────────────────────────────────────┐
│ NEON NERVE              [Sound on] │
├─────────────────────────────────────┤
│          ROUND 1 OF 3               │
│          RUNNER 2 OF 3              │
│                                     │
│              RILEY                  │
│            YOU'RE UP                │
│                                     │
│        Garett set the mark.         │
│             535.4 M                 │
│                                     │
│      ━━     Tap to jump             │
│      ══     Hold to go higher       │
│      ━┓     Release for low roofs   │
│                                     │
│ [           I'M READY             ] │
└─────────────────────────────────────┘
```

For the first runner, replace the target with **Set the mark.**

The incoming player must explicitly press **I'm ready**. The outgoing player's final touch cannot begin the next run.

Rotate the starting player one seat each round.

```js
function roundOrder(names, played) {
  const start = played % names.length;
  return [...names.slice(start), ...names.slice(0, start)];
}
```

### Screen 3 - Countdown

```text
┌─────────────────────────────────────┐
│ RILEY         ROUND 1    [Sound on] │
│ 0000.0 m              FLAG 535.4 m  │
├─────────────────────────────────────┤
│       .                    .        │
│                     ▄▄▄▄▄           │
│                   ▄███████▄         │
│                  ▀▀▀▀▀▀▀▀▀▀        │
│                                     │
│                 3                   │
│                                     │
│    ▄█▄         ▄▄       ▄██▄        │
│ ▄██████▄   ▄██████▄  ▄███████▄     │
│                                     │
│      ◇                              │
│ ═══════════════════════════════════ │
│     ╲       ╲     ╱       ╱         │
│ ─────────────────────────────────── │
└─────────────────────────────────────┘
```

Display `3`, `2`, `1` for 600ms each. `GO` appears for 250ms as simulation tick zero begins.

Use 100px Bebas Neue. Each numeral grows from 94% to 100% over 120ms.

The city is stationary until `GO`. The countdown does not receive the site's playback speed multiplier.

The first hazard arrives two seconds after `GO`.

### Screen 4 - Run

```text
┌─────────────────────────────────────┐
│ RILEY          1 / 3     [Sound on] │
│  0472.6 m                [Pause]    │
│                 GARETT  535.4 m     │
├─────────────────────────────────────┤
│       .              .              │
│                 ▄████████▄          │
│                ████████████         │
│               ──────────────        │
│                ────────────         │
│  ▄▄      ▄█▄      ▄▄      ▄██▄      │
│ ████  ▄█████▄  ▄██████▄  ██████     │
│                                     │
│       ◇                     ╱█      │
│   ───╯             ▄▄       │       │
│ ═══════════════════██══════════════ │
│   ╲       ╲       ╱        ╱        │
│ ─────────────────────────────────── │
│    ╲       ╲     ╱        ╱         │
├─────────────────────────────────────┤
│          TAP OR HOLD HERE           │
└─────────────────────────────────────┘
```

The entire canvas and the lower 64px thumb strip form one input surface.

The thumb strip keeps fingers away from approaching obstacles. Hide its instructional text after the first three jumps, retaining the touch area and a subtle turquoise line.

Pause and sound remain separate controls outside the input surface.

At 390 × 667, compress header spacing and the thumb strip to 48px. Preserve course width, warning distance and touch target size.

In landscape, put the HUD in a side rail outside the canvas. The playfield remains uniformly scaled.

### Screen 5 - Crash ticket

```text
┌─────────────────────────────────────┐
│          THE LIGHT'S OUT            │
│                                     │
│               RILEY                 │
│              604.3 M                │
│                                     │
│         1ST OF 2 SO FAR             │
│        68.9 m past Garett           │
│                                     │
│          Signal tower               │
│        Hold a little longer.        │
│                                     │
│            ◇  9 sparks              │
│                                     │
│ [        PASS TO MORGAN           ] │
│ [         Share course            ] │
└─────────────────────────────────────┘
```

The visual result is a warm, dashed arcade ticket layered over a darkened frozen world.

Show the actual crash cause. Use one useful line of feedback.

| Cause | Copy |
|---|---|
| Ground collision without jumping | `Jump before the rail mark.` |
| Tower with insufficient hold | `Hold a little longer.` |
| Bridge roof | `A shorter tap gets under it.` |
| Gap, early landing | `Hold through the gap.` |
| Gap, no jump | `Jump from the lit edge.` |
| Descending onto a solid | `Try jumping a little later.` |

Only show feedback that follows from the simulated collision and recorded input.

Rank uses completed attempts, including the current player. Label it `SO FAR` until everyone finishes.

For a solo attempt, show the personal result without a fabricated competitive rank.

### Screen 6 - Round results

```text
┌─────────────────────────────────────┐
│           ROUND 1 OF 3              │
│                                     │
│           RILEY WINS                │
│             604.3 M                 │
│                                     │
│   1   Riley              604.3 m    │
│   2   Garett             535.4 m    │
│   3   Morgan             415.7 m    │
│                                     │
│         WON BY 68.9 M               │
│                                     │
│ MATCH SCORE                         │
│   Riley                      +1  1  │
│   Garett                         0  │
│   Morgan                         0  │
│                                     │
│ [        START ROUND 2            ] │
│ [          Share course           ] │
└─────────────────────────────────────┘
```

The final player's completed attempt triggers round scoring immediately.

Display all distances in descending order. Identical scored distances receive identical rank numbers.

Use the existing `.scoreboard`, `.sb-name`, `.sb-gain` and `.sb-pts` conventions.

A 300ms scoreboard reorder and one gold point pulse are sufficient for an intermediate round.

### Screen 7 - Match champion

```text
┌─────────────────────────────────────┐
│          MATCH CHAMPION             │
│                                     │
│               RILEY                 │
│              2 POINTS               │
│                                     │
│        ◇ ━━━━━━━━━━━━━ ◇            │
│                                     │
│   1   Riley                   2     │
│   2   Garett                  1     │
│   3   Morgan                  0     │
│                                     │
│ LONGEST RUN                         │
│ Riley                 908.8 m       │
│                                     │
│ [         RUN IT BACK             ] │
│ [ Share last course ] [ Setup ]     │
└─────────────────────────────────────┘
```

Use 52px champion type, a gold underline and a large stationary Wick emblem.

Call `confetti({ count: 42 })` once on a completed multiplayer match or a multiplayer single-round win. Stop the gameplay renderer and clear its particles first.

On a tied match, display every champion with equal prominence.

**Run it back** retains names and round count, generates a new match seed and returns to the first handoff.

### Match state

Import `newMatch`, `matchTable`, `matchOver` and `MAX_ROUNDS` from `game.js`.

Use a variant-specific round recorder. The movie game's `recordRound()` assumes hands and exact-target bonuses that do not belong here.

```js
export function recordRunRound(match, runs) {
  const best = Math.max(...runs.map(r => r.score));
  const scores = new Map(Object.entries(match.scores));
  const last = new Map();

  for (const r of runs) {
    const point = Number(r.score === best);
    scores.set(r.name, (scores.get(r.name) ?? 0) + point);
    if (point) last.set(r.name, point);
  }

  return {
    ...match,
    played: match.played + 1,
    scores: Object.fromEntries(scores),
    last: Object.fromEntries(last),
  };
}
```

`score` is the integer number of tenths of a metre. Compare that exact displayed precision for rankings and ties.

Initialize multiplayer matches with `newMatch(rounds)`. Preserve its `hands` field as an empty object.

Use a separate validator for this game's saved envelope, including single-round and completed states.

### Persistence

| Key | Contents |
|---|---|
| `rr.players` | Shared crew names |
| `rr.neonnerve.match` | Saved match, current round, committed attempts and screen |
| `rr.neonnerve.music` | Optional bass preference |
| `rr.muted` | Existing shared sound preference |
| `rr.speed` | Existing shared presentation preference |

Persist the match in one JSON envelope.

```js
{
  version: 1,
  seed: 0x72cb8000,
  names: ["Garett", "Riley", "Morgan"],
  match: {
    rounds: 3,
    played: 0,
    scores: {},
    hands: {}
  },
  roundSeed: 0x72cb8000,
  order: ["Garett", "Riley", "Morgan"],
  runs: [],
  history: [],
  phase: "handoff",
  activeIndex: 0
}
```

Assign each attempt a unique identity consisting of match seed, round number and player seat.

- Save the handoff before the countdown.
- Mark the attempt active at `GO`.
- On confirmed crash, append the result once.
- If it is the last attempt, update match points in the same envelope before saving.
- Preserve the completed result across reloads.
- Never award points in a rendering callback.

Reloading during an active attempt records an interrupted run at the most recent one-second distance checkpoint, with zero if no checkpoint exists. Cap it at the last successfully saved distance. Show `Run interrupted` on the ticket.

Save checkpoints once per second outside the simulation step. Avoid synchronous storage operations on every frame.

A blocked storage write leaves the game playable in memory with the message **This match won't survive a reload.**

### Share link

Use a short URL fragment.

```text
neonnerve.html#v=1&s=72cb8000
```

The seed is an eight-digit lowercase hexadecimal unsigned 32-bit integer. Version 1 identifies course generation, jump physics, obstacle geometry and scoring precision.

```js
export function encodeChallenge(seed) {
  return `#v=${RUN_VERSION}&s=${
    (seed >>> 0).toString(16).padStart(8, "0")
  }`;
}

export function decodeChallenge(hash) {
  const m = /^#v=(\d+)&s=([0-9a-f]{8})$/.exec(hash);
  if (!m) return null;
  if (m[1] !== String(RUN_VERSION)) return null;

  return {
    version: RUN_VERSION,
    seed: Number.parseInt(m[2], 16) >>> 0,
  };
}
```

Generate the initial seed using `crypto.getRandomValues()` once when preparing a new challenge. Keep that seed fixed while the setup is visible, including after sharing.

Derive subsequent round seeds without consuming the course generator.

```js
export function roundSeed(seed, roundIndex) {
  return (seed + Math.imul(roundIndex, 0x9e3779b9)) >>> 0;
}
```

Round index zero reproduces the initial seed.

Opening a shared link creates a separate one-round challenge. Offer **Run solo** and **Pass the phone**. Preserve any existing local match and provide a route back to it.

Share the current round's seed. Do not transmit names, wallets, match scores or tap recordings.

Use `navigator.share()` when available, then clipboard copy, then a selectable text field.

Explain the limitation directly:

> Same track on every phone. Compare distances when you're done.

There is no synchronized leaderboard or live room.

Reject malformed and unsupported-version links with **This course needs a different game version.** Never substitute a random course.

Increment `RUN_VERSION` whenever a change could alter the outcome of an existing challenge.

---

## 7. Sound design

### Sonic direction

A small warm arcade synthesizer sitting underneath the electric city.

Jumping should sound light. Landing should sound physical. Passing the flag should sound expensive. A crash should sound like someone pulled the plug.

Reuse shared `sound.play()` recipes for version 1 event effects.

The current `fx.js` keeps its `AudioContext`, oscillator helper, noise buffer and master gain private. It exposes named recipes and mute controls. The event mapping below works with that public API.

### Event table

Envelope values are attack / hold / release in milliseconds.

| Event | Shared recipe | Oscillators | Envelope | Noise |
|---|---|---|---|---|
| Ready | `lock` | Triangle 330 → 165Hz, quiet sine 660Hz | 2 / 12 / 75 | Band-pass 1,600Hz, 20ms |
| Countdown 3, 2, 1 | `tick` | Sine 920 → 760Hz | 1 / 3 / 24 | None |
| GO | `lock` | Triangle 330 → 165Hz, quiet sine 660Hz | 2 / 12 / 75 | Band-pass 1,600Hz, 20ms |
| Jump | `flip` | Triangle 420 → 190Hz | 2 / 8 / 65 | High-pass 2,400Hz, 45ms |
| Land | `hit` | Triangle 330 → 165Hz at 60% strength | 2 / 12 / 75 | Quiet band-pass |
| Collect spark | `tick` | Sine 920 → 760Hz | 1 / 3 / 24 | None |
| Near miss | `whoosh` | Quiet triangle 280 → 110Hz | 6 / 25 / 90 | Band-pass sweep 500 → 2,200Hz |
| Pass flag | `coin` | Sine 988Hz and 1,319Hz, 65ms apart | 2 / 20 / 150 | None |
| 500m milestone | `coin` | Sine 988Hz and 1,319Hz | 2 / 20 / 150 | None |
| Crash | `ko` | Sine 180 → 55Hz, triangle 110 → 65Hz | 3 / 65 / 310 | Low-pass 1,200Hz, 120ms |
| Round win | `lock` | Triangle and sine | 2 / 12 / 75 | Short filtered burst |
| Match win | `win` | Triangle C5, E5, G5, C6 at 85ms intervals | 4 / 45 / 150 each | None |

Suppress ordinary landing sound when a near miss or flag crossing occurs within 100ms.

Priority order:

`Crash > Match win > Flag > Milestone > Near miss > Jump > Collect > Land`

Do not play sounds for resimulated events already presented.

### Optional music loop

Include an opt-in **Bass beat** control on setup. Default off.

The music requires a variant-local, lazily created WebAudio context because the frozen shared helper does not expose its synthesis graph. This is the sole additional audio context, created only when the player enables music.

Use one triangle oscillator per note, a low-pass filter and a dedicated gain. No samples, percussion files or continuous oscillator.

| Parameter | Value |
|---|---|
| Tempo | 120 BPM |
| Beat | 60 simulation ticks |
| Pattern | D2, D2, A2, C3, D2, F2, C3, A2 |
| Frequencies | 73.42, 73.42, 110, 130.81, 73.42, 87.31, 130.81, 110Hz |
| Oscillator | Triangle with a subtle octave harmonic |
| Envelope | 8 / 55 / 175ms |
| Filter | Low-pass 420Hz |
| Peak gain | 0.018 at the destination |
| Maximum music voices | 2 |

```js
const BASS = [
  73.42, 73.42, 110, 130.81,
  73.42, 87.31, 130.81, 110,
];

function bassNote(ctx, output, beat, at) {
  const hz = BASS[beat % BASS.length];
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = "triangle";
  osc.frequency.setValueAtTime(hz * 1.025, at);
  osc.frequency.exponentialRampToValueAtTime(hz, at + .045);

  gain.gain.setValueAtTime(.0001, at);
  gain.gain.linearRampToValueAtTime(.018, at + .008);
  gain.gain.setValueAtTime(.018, at + .063);
  gain.gain.exponentialRampToValueAtTime(.0001, at + .238);

  osc.connect(gain).connect(output);
  osc.start(at);
  osc.stop(at + .25);

  osc.onended = () => {
    osc.disconnect();
    gain.disconnect();
  };

  return osc;
}
```

Use the triangle's natural harmonic content. Add no second oscillator per note.

Schedule only the next beat, with a maximum lookahead of 80ms. Derive its time from the simulation clock and the current WebAudio clock.

Keep a registry of scheduled music nodes. Immediately stop them and close the music gain when:

- `sound.muted` becomes true.
- The game pauses.
- The document becomes hidden.
- The run ends.
- A player disables the bass beat.
- A presentation sequence is skipped.

Mount the existing mute button with `mountMuteToggle()`. Register the music synchronization listener after that helper so it sees the updated `sound.muted` value.

No music or game sound before a user gesture.

Reduced motion leaves the sound preference intact.

### Shared timing helpers

Use `wait()`, `skip()`, `endSkip()` and `getSpeed()` for the post-crash presentation and scoreboard reveal.

The live run and countdown always execute at their specified real-time pace. A previously saved `2×` preference cannot accelerate the course.

A gameplay tap always means jump. A result-stage tap may skip decoration.

---

## 8. Things not to do

1. **No borrowed visual identity.** Keep Wick, the railway, hazard vocabulary and interface geometry original.
2. **No separate course for each player.** Player name, turn order and device must never influence generation.
3. **No extra landscape visibility.** The same hazard must enter the world at the same distance on every device.
4. **No frame-dependent movement.** Animations may miss a rendered frame. Physics may never skip a simulation tick.
5. **No invisible punishment.** Decorative streamers, glows, feet and animation deformation cannot enlarge collision.
6. **No untelegraphed obstacles.** Every hazard enters from the right and carries a readable launch cue.
7. **No random changes mid-jump.** Hazards have fixed geometry and positions once generated.
8. **No scrolling camera on jump.** The skyline, horizon and track retain their vertical positions.
9. **No page-wide flashes, animated blur or constant shake.**
10. **No full-screen milestone banners during play.**
11. **No sound dependence.** Every meaningful audio cue has an equivalent visual event.
12. **No forced music.** Keep the bass loop opt-in and subordinate to the site mute setting.
13. **No chip economy.** Distance alone decides the round.
14. **No second attempt after seeing somebody else's score.**
15. **No full replay ghost occupying the player's silhouette.**
16. **No leaderboard claims across phones.** A shared URL carries a reproducible course.
17. **No persistence from animation callbacks.** A crash or scoreboard animation cannot award points twice.
18. **No changes to frozen shared modules.**

---

## 9. Acceptance checks

### A. Headless tests

Add all pure-logic tests to `tests/neonnerve.test.mjs`.

Run:

```sh
node --test tests/neonnerve.test.mjs
node --test tests/*.test.mjs
```

#### Determinism

| Test | Pass condition |
|---|---|
| Same seed, repeated generation | First 2,000 obstacle descriptors match exactly |
| Different seeds | Course hashes differ across a representative seed set |
| Generation in different chunk sizes | Identical positions, types, cues and sparks |
| Same seed and input edges | Identical tick, crash cause, distance and spark count |
| Render at 30, 60, 90 and 120Hz | Identical final simulation state |
| Irregular frame schedule | Identical state after every corresponding simulation tick |
| Reduced motion enabled | Identical course and score |
| Music enabled | Identical course and score |
| Site playback at 2× | Identical live run |
| Late edge rollback | Identical result to supplying the edge before its assigned tick |

Include boundary seeds `0`, `1`, `0x7fffffff`, `0x80000000` and `0xffffffff`.

#### Golden physics

Assert the following exact values for `RUN_VERSION = 1`.

| Input | Expected |
|---|---|
| Minimum jump | Peak `8700` position units, 59 airborne ticks |
| 12-tick hold | Peak `11940` position units, 71 airborne ticks |
| 24-tick hold | Peak `14460` position units, 80 airborne ticks |
| Hold beyond 24 ticks | Identical trajectory to 24-tick hold |
| Travel after 240 ticks | `72000` horizontal position units, 50m |
| First crossing of 500m | Tick 2191 |
| First crossing of 1,000m | Tick 3974 |
| First arrival at speed-cap distance | Tick 4604 |
| No input on introductory Switchbox | Crash at tick 231, scored distance 48.1m |

Also test coyote time on its last eligible tick and first expired tick. Do the same for jump buffering.

#### Golden course

With seed `0x72cb8000`, the introductory variation is zero.

| Encounter | Type | Center tick | Position |
|---:|---|---:|---:|
| 1 | Switchbox | 240 | 50m |
| 2 | Heat sink | 414 | 86.25m |
| 3 | Signal tower | 588 | 123.625m |
| 4 | Broken rail | 762 | 161.6875m |
| 5 | Low bridge | 936 | 199.75m |
| 6 | Heat sink | 1110 | 239.60416…m |

The first generated four-obstacle chunk is `WGSA`.

Store golden positions as integers in tests.

#### Clearability

Run four test families.

**1. Exhaustive isolated obstacle windows**

Evaluate every permitted press and hold in the guaranteed-clearance table for all encounter ticks from 240 through 4700.

Assert no collision.

**2. Adjacent transitions**

Evaluate all 25 ordered obstacle pairs at every speed band and at the minimum 108-tick spacing.

Exercise the earliest and latest permitted presses, shortest and longest permitted holds, and transitions across speed boundaries.

Assert that each recommended jump is available and both obstacles are cleared.

**3. Generated courses**

Generate 1,000 seeded courses of 500 encounters each. Feed the recommended jump schedule into the actual production `step()` function.

Assert:

- No deaths.
- No accidental double jumps.
- No buffered extra jumps.
- No overlapping hazard definitions.
- No missing chunk-boundary spacing.
- Every recommended spark is collectible.
- Full speed-cap operation remains clearable.

**4. Negative controls**

Deliberately feed incorrect inputs.

- No input into a Switchbox.
- Minimum jump into a Signal Tower.
- Full hold under a Low Bridge.
- Early landing inside a Broken Rail.
- Press one tick after coyote time expires.

Every case must produce the expected failure. A clearance test that passes because collision is broken is worthless.

#### Match and storage tests

- Distances compare using integer tenths.
- Equal winning scores award equal points.
- A tied match exposes all leaders.
- One player cannot submit two attempts for one round.
- The starting seat rotates correctly.
- Reload after a committed crash preserves its exact score.
- Reload after the final runner cannot award a second point.
- An active interrupted run uses its saved checkpoint.
- A shared challenge preserves the existing local match.
- Corrupt or obsolete saved state is rejected safely.
- Duplicate normalized player names are rejected.
- Names resembling JavaScript object properties are handled safely.
- Blocked local storage allows the current session to continue.
- `rr.chips` remains untouched.

#### Link tests

Round-trip every boundary seed and at least 10,000 generated seeds.

Reject invalid versions, missing fields, duplicate fields, non-hexadecimal values, negative numbers and oversized inputs.

A valid challenge must generate the exact same golden course when opened on a clean client.

### B. Phone acceptance

Headless tests cannot establish whether the game feels good.

Test on an actual midrange Android phone and an iPhone, including a 120Hz device.

| Check | Pass condition |
|---|---|
| 390 × 844 portrait | Whole running surface, current score and controls visible |
| 390 × 667 portrait | Same course visibility with no required scrolling |
| 320px width | Setup and results usable, no horizontal overflow |
| Landscape | Same horizontal warning distance, readable HUD |
| One-handed play | Thumb can stay below the obstacle line |
| Tap response | Takeoff visible within two rendered frames under normal load |
| Hold response | Height difference unmistakable on the first attempt |
| Tower versus bridge | Players identify the required action from geometry and cues |
| Ghost flag | Spectators recognize the mark before Wick reaches it |
| Near miss | Flourish is readable without distracting from the next jump |
| Crash | Failure cause is visually apparent |
| Sound | Mute persists and stops all scheduled effects and bass |
| Reduced motion | No shake, flashes, particles or traveling callouts, slower scenery |
| Interruptions | Locking the phone pauses the run without advancing the course |
| Orientation change | No free distance or unexpected crash |
| Share | Two devices produce the same obstacle sequence |
| Performance | Sustained target frame time over a five-minute run |
| Thermal behavior | No progressive particle, cache or audio-node accumulation |
| Touch targets | At least 44 × 44 CSS pixels |
| Text contrast | 4.5:1 normal text, 3:1 large text |

### C. The couch test

Give the phone to three people who have never seen the game.

Explain only:

> Tap to jump. Hold to go higher. Beat the gold flag.

Watch their first round.

The design passes when:

- Everyone understands the controls without another explanation.
- The first player understands why they crashed.
- The second player notices the first player's flag.
- Someone watching calls out an approaching obstacle.
- Everyone understands who won when the scoreboard appears.
- Somebody reaches for **Run it back**.

That last moment is the reason to build Neon Nerve.