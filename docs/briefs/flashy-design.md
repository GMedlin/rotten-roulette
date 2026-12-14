# Code Monkey Arcade - Visual design specification

**Proposed file** `docs/briefs/flashy-design.md`  
**Version** 1.0 · December 13, 2026  
**Applies to** Shared effects, Battle Sim, score reveals, salary-cap fantasy

This specification follows `docs/briefs/flashy-v1.md` and the current repository implementation. It is delivered inline because the workspace is read-only. Timing estimates use the existing simulation. Device performance remains unverified.

---

## 1. Design direction

**Give a vintage movie palace the production crew of a Saturday-night sports broadcast.** Keep the room dark, the typography enormous and the controls familiar, then spend the visual energy on the moments when everyone leans toward the phone.

### Evolve the palette

Keep the cinema red, gold, cream and warm black. They give the arcade a recognizable identity, and the existing ticket shapes, chunky buttons and condensed display typography are a good foundation.

Introduce an ice-blue accent for live information, a brighter coral for negative outcomes, and a pale gold for impact highlights. Reserve saturated colors for meaningful events.

Keep Bebas Neue and Roboto Slab. No additional fonts.

### Shared tokens

Put these in `site/fx.css`, loaded after `style.css` and before variant stylesheets. Existing variable names remain compatible.

```css
:root {
  /* Surfaces */
  --bg: #14110f;
  --well: #0e0c0b;
  --panel: #1f1a16;
  --panel-2: #2a231d;
  --panel-3: #352b23;
  --line: #493c30;
  --line-strong: #94806a;

  /* Typography */
  --cream: #f3e6c8;
  --white: #fff6e1;
  --muted: #c4b49b;
  --ink: #14110f;

  /* House colors */
  --red: #e0362c;
  --red-dark: #a8231b;
  --red-button: #ad2b24;
  --gold: #e8b33d;
  --gold-hi: #ffe395;
  --gold-dark: #8c581b;
  --green: #a8d793;
  --cyan: #8fe4ff;
  --violet: #c9a6ff;

  /* Semantic colors */
  --accent: var(--red);
  --action: var(--red-button);
  --action-text: var(--white);
  --win: var(--gold);
  --danger: #ff8b80;
  --live: var(--cyan);
  --hp: #a8d793;
  --hp-low: #ff8b80;
  --hp-ghost: #ffe395;
  --focus: #8fe4ff;

  /* Rarity */
  --rim-common: #a99d8e;
  --rim-featured: #83c8ee;
  --rim-star: #c49aff;
  --rim-headliner: #e8b33d;
  --rim-legend: #fff0ad;

  /* Type */
  --display: "Bebas Neue", Impact, "Arial Narrow", sans-serif;
  --slab: "Roboto Slab", Rockwell, Georgia, serif;

  /* Geometry */
  --gutter: 16px;
  --gap: 8px;
  --r-small: 6px;
  --r-control: 10px;
  --r-card: 14px;
  --r-stage: 18px;
  --r-pill: 999px;

  /* Depth */
  --shadow-card: 0 3px 0 #0006, 0 8px 18px #0003;
  --shadow-stage: inset 0 1px 0 #ffffff0d,
                  0 8px 24px #0005;
  --shadow-button: 0 5px 0 #701a15;
  --shadow-text: 0 2px 2px #000c;
  --glow-gold: 0 0 14px #e8b33d48;
  --glow-red: 0 0 14px #e0362c45;
  --glow-cyan: 0 0 14px #8fe4ff38;
  --glow-fighter: 0 0 18px var(--aura, #e8b33d40);

  /* Motion */
  --t-tap: 80ms;
  --t-flash: 120ms;
  --t-snap: 160ms;
  --t-pop: 220ms;
  --t-shake: 240ms;
  --t-slide: 300ms;
  --t-flip: 320ms;
  --t-count: 420ms;
  --t-float: 560ms;
  --t-foil: 720ms;
  --t-banner: 900ms;
  --t-glow: 1000ms;
  --t-fade: 100ms;

  --ease-out: cubic-bezier(.16, 1, .3, 1);
  --ease-in: cubic-bezier(.55, 0, 1, .45);
  --ease-slam: cubic-bezier(.2, .9, .25, 1.25);
  --ease-smooth: cubic-bezier(.45, 0, .2, 1);
  --ease-brake: cubic-bezier(.12, .72, .18, 1);

  /* Layers within an isolated game stage */
  --z-surface: 0;
  --z-fighter: 1;
  --z-particles: 2;
  --z-impact: 3;
  --z-number: 4;
  --z-banner: 5;
  --z-hud: 6;

  /* Page-level layers */
  --z-tray: 20;
  --z-menu: 30;
  --z-toast: 40;
  --z-dialog: 50;
}
```

### Typography and density

| Role | Font | Size / line height | Treatment |
|---|---|---|---|
| Game title | Bebas Neue | 44 / 44px | Existing offset shadow |
| Champion | Bebas Neue | 52 / 52px | Cream, gold underline |
| Main score | Bebas Neue | 44 / 44px | Tabular figures, reserved width |
| Damage | Bebas Neue | 38 / 38px | Dark outline |
| Stinger | Bebas Neue | 36 / 36px | 1px tracking |
| Section label | Bebas Neue | 18 / 20px | Gold, 1px tracking |
| Player/fighter | Roboto Slab 800 | 16 / 20px | Wrap naturally |
| Body | Roboto Slab 500 | 15 / 21px | Cream |
| Supporting information | Roboto Slab 500 | 13 / 17px | Muted |

Use `font-variant-numeric: tabular-nums` and reserve digit widths even when a fallback font lacks tabular figures.

The existing 520px maximum width stays. At 390px, retain 16px gutters, leaving **358px of working width**.

### Common chrome

- **Masthead:** Keep the existing game-specific symbols. Give each a 48px circular housing, thin gold rim and dark inset. Replace the large masthead with a compact 44px broadcast header during playback.
- **Game switcher:** Six marquee buttons in a three-column, two-row grid at 390px. Each is at least 44px high, with an 8px gap. Use condensed 18px labels. Active game gets a gold background, dark text and two small screw-like dots.
- **Panels:** Use a subtle top-edge highlight and a grounded shadow. Keep dashed gold borders exclusively for tickets and results.
- **Buttons:** Use the darker `--action` for readable text. Keep the existing physical press depth. Hover raises a card 2px only on devices supporting hover.
- **Playback:** Collapse game navigation into a `Games` disclosure. Keep playback controls visible. The lower half of the phone belongs to the action and the next decision.

Video Games keeps its violet surfaces and cyan score tiers. Change its action background to `#6335ba`. Winning gold, bust coral, timing and geometry remain shared across every game.

```css
.big {
  background: var(--action);
  color: var(--action-text);
  box-shadow: var(--shadow-button);
  transition: transform var(--t-tap) var(--ease-out);
}

.big:active {
  transform: translateY(3px);
  box-shadow: 0 2px 0 #701a15;
}

button, .games a {
  min-height: 44px;
}

:focus-visible {
  outline: 3px solid var(--focus);
  outline-offset: 3px;
}

.games {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}

.games a {
  display: grid;
  place-items: center;
  padding: 6px;
  text-align: center;
  font: 400 18px/1 var(--display);
  letter-spacing: .4px;
  border-radius: var(--r-control);
}

.games a.on {
  color: var(--ink);
  background: var(--gold);
  border-color: var(--gold-hi);
}

@media (hover: hover) and (pointer: fine) {
  .pickable:hover, .pool-head:hover {
    transform: translateY(-2px);
    border-color: var(--gold);
  }
}
```

---

## 2. Motion language

### The rhythm

Every important event has three beats.

1. **Anticipation** - 60-160ms. Pull back, draw attention, prepare the sound.
2. **Impact** - 40-120ms. Deliver the number, color change and sound together.
3. **Read** - 180-600ms. Let the audience understand what happened.

Ordinary actions are quick. Exceptional events earn a pause. Nothing continuously bounces while somebody is trying to make a decision.

| Easing | Purpose | Typical duration |
|---|---|---:|
| `--ease-out` | Cards arriving, HP settling | 160-300ms |
| `--ease-in` | Windups, exits | 80-160ms |
| `--ease-slam` | Locks, winner stamps, damage arrival | 160-220ms |
| `--ease-smooth` | Flips, leaderboard movement | 300-320ms |
| `--ease-brake` | Counters approaching their final value | 420-680ms |
| Linear | Particle travel, foil sweep, shake | Effect-specific |

### Shared keyframes

Place these in `fx.css`. Names are prefixed to avoid collisions with the existing `pop` animation.

```css
@keyframes fx-shake {
  0%, 100% { transform: translate3d(0, 0, 0); }
  15% { transform: translate3d(calc(-1 * var(--kick)), 1px, 0); }
  32% { transform: translate3d(var(--kick), -1px, 0); }
  49% { transform: translate3d(calc(-.65 * var(--kick)), 0, 0); }
  66% { transform: translate3d(calc(.4 * var(--kick)), 1px, 0); }
  83% { transform: translate3d(calc(-.2 * var(--kick)), 0, 0); }
}

@keyframes fx-flash {
  0% { opacity: 0; }
  15% { opacity: var(--flash-alpha, .24); }
  100% { opacity: 0; }
}

@keyframes fx-floater {
  0% {
    opacity: 0;
    transform: translate3d(0, 8px, 0) scale(.65);
  }
  15% {
    opacity: 1;
    transform: translate3d(0, -4px, 0) scale(1.18);
  }
  35% {
    opacity: 1;
    transform: translate3d(0, -10px, 0) scale(1);
  }
  72% {
    opacity: 1;
    transform: translate3d(var(--drift, 4px), -24px, 0);
  }
  100% {
    opacity: 0;
    transform: translate3d(var(--drift, 4px), -40px, 0);
  }
}

@keyframes fx-stinger {
  0% {
    opacity: 0;
    transform: translate3d(-105%, 0, 0);
  }
  16% {
    opacity: 1;
    transform: translate3d(3%, 0, 0);
  }
  23%, 76% {
    opacity: 1;
    transform: translate3d(0, 0, 0);
  }
  100% {
    opacity: 0;
    transform: translate3d(105%, 0, 0);
  }
}

@keyframes fx-foil {
  0% {
    opacity: 0;
    transform: translateX(-200%) skewX(-18deg);
  }
  20%, 75% { opacity: .65; }
  100% {
    opacity: 0;
    transform: translateX(400%) skewX(-18deg);
  }
}

@keyframes fx-flip {
  0% { transform: rotateY(180deg) scale(.94); }
  48% { transform: rotateY(90deg) scale(1.04); }
  82% { transform: rotateY(-7deg) scale(1.02); }
  100% { transform: rotateY(0) scale(1); }
}

@keyframes fx-pop {
  0% { opacity: 0; transform: translateY(8px) scale(.88); }
  70% { opacity: 1; transform: translateY(-2px) scale(1.04); }
  100% { opacity: 1; transform: translateY(0) scale(1); }
}

@keyframes fx-count-pulse {
  0%, 100% { transform: scale(1); }
  38% { transform: scale(1.12); }
  70% { transform: scale(.98); }
}

@keyframes fx-glow-pulse {
  0%, 100% { opacity: .25; }
  50% { opacity: .85; }
}

@keyframes fx-fade {
  from { opacity: .25; }
  to { opacity: 1; }
}
```

### Effect wrappers

One element owns each transform. A lunging fighter needs separate nested elements for movement, shake and emblem art.

```css
.fx-stage {
  position: relative;
  isolation: isolate;
  overflow: clip;
  contain: paint;
}

.fx-shake {
  --kick: 3px;
  animation: fx-shake var(--t-shake) linear;
}

.fx-flash {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: var(--flash-color, var(--gold-hi));
  opacity: 0;
  z-index: var(--z-impact);
  animation: fx-flash var(--t-flash) linear;
}

.fx-number {
  position: absolute;
  pointer-events: none;
  z-index: var(--z-number);
  font: 400 38px/1 var(--display);
  color: var(--white);
  -webkit-text-stroke: 3px var(--ink);
  paint-order: stroke fill;
  text-shadow: var(--shadow-text);
  animation: fx-floater var(--t-float) linear both;
}

.fx-foil {
  position: relative;
  overflow: hidden;
}

.fx-foil::after {
  content: "";
  position: absolute;
  inset: -25% auto -25% 0;
  width: 38%;
  pointer-events: none;
  background: linear-gradient(
    90deg, transparent, #fff5, #fff9, #9deaff66, transparent
  );
  animation: fx-foil var(--t-foil) linear both;
}

.fx-flip-shell { perspective: 800px; }

.fx-flip-inner {
  transform-style: preserve-3d;
  animation: fx-flip var(--t-flip) var(--ease-smooth) both;
}

.fx-face, .fx-back {
  backface-visibility: hidden;
}

.fx-back {
  position: absolute;
  inset: 0;
  transform: rotateY(180deg);
}
```

Apply glow pulses to a pre-rendered pseudo-element with a static shadow. Animate its opacity. Never animate the blur radius.

### Playback contract

Every stream uses the same controls.

- `1×` and `2×`, remembered in `localStorage` under `arcade-speed`.
- A visible skip button throughout playback.
- A site-wide mute toggle, with a text equivalent and `aria-pressed`.
- Tap an empty area of the playback stage to skip the current presentation sequence. Ignore taps originating on interactive elements.
- Pause playback while the document is hidden. Resume from the same event.
- Skip resolves pending waits immediately, cancels decorative animations and renders the authoritative end state exactly once.

Use an `AbortController` per sequence. Avoid making animation completion responsible for committing game results.

```js
export function wait(ms, signal) {
  return new Promise(resolve => {
    if (signal.aborted) return resolve();

    const finish = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", finish);
      resolve();
    };

    const timer = setTimeout(finish, ms);
    signal.addEventListener("abort", finish, { once: true });
  });
}
```

Apply speed to both the timeline and the corresponding animation durations. Scale the waits and Web Animations durations together.

### Reduced motion

Reduced motion keeps event order, scores, explanations and deliberate pauses. Replace movement with a single 100ms fade of the changed content.

```css
@media (prefers-reduced-motion: reduce) {
  .fx-shake, .fx-flash, .fx-number,
  .fx-foil::after, .fx-flip-inner,
  .fx-stinger, .fx-glow, .fx-pop,
  .fx-count, .hf {
    animation: none !important;
    transition: none !important;
  }

  .fx-reduced-fade {
    animation: fx-fade var(--t-fade) linear both;
  }

  .big:active, .pickable:active,
  .pickable:hover, .pool-head:hover {
    transform: none;
  }

  html { scroll-behavior: auto; }
}
```

JavaScript must also check `reducedMotion()` before starting canvas, scrolling, counter rolls or Web Animations. Listen for preference changes during playback.

---

## 3. Battle arena

### Layout at 390px

Replace the two static information cards and prominent scrolling log with a single continuous arena. The arena is the visual center of the page.

```text
        390px viewport / 358px content

┌─────────────────────────────────────┐
│ BATTLE SIM       [Sound] [1×] [≡]  │ 44
│ SEMIFINAL 1                BOUT 2   │ 28
│        GARETT  vs  RILEY            │ 40
├─────────────────────────────────────┤
│ Garett                        Riley │
│ Iron Comet              Frost Echo  │
│ ████████░░              ░░░███████  │
│ 68 / 82 HP              49 / 74 HP  │
│ 1 in reserve          Last fighter  │ 112
├─────────────────────────────────────┤
│                                     │
│      ╱─────╲             ◇          │
│     │  IC   │     VS    ╱FE╲        │
│      ╲─────╱            ╲  ╱        │
│        ▔▔▔                ▔▔▔       │
│                           -23       │
│ ────────────── floor ────────────── │ 208
├─────────────────────────────────────┤
│ EXCHANGE 4                CRITICAL  │
│ Iron Comet lands a critical hit.    │ 66
├─────────────────────────────────────┤
│  [ Skip to KO ]   [ Sim the rest ]   │ 52
│  ▸ Fight log                        │ 44
└─────────────────────────────────────┘
```

Example names above are illustrative.

**Measurements**

- HUD columns are 171px each with a 16px gap.
- Arena width is 358px. Height is `clamp(168px, 26svh, 224px)`.
- Token centers sit at 25% and 75% of arena width.
- Put both tokens on the same ground line, 28px above the arena bottom.
- Reserve the top 52px for floating numbers.
- The lower-third caption has two lines of text and grows for long names.
- Names wrap. Never shrink below 14px.
- Keep the controls reachable without scrolling at 390 × 844px with typical names.
- Move `#f-log` into an initially closed `<details>`. Continue recording every event, including missed attacks.
- Keep `#f-odds` visible after the bout. Show the estimate before the fight when play-chip wagering is enabled.

The stage background is a static CSS radial spotlight over a dark floor, with thin perspective lines created using a transformed repeating gradient. Use two faint pools of light beneath the fighters. No animated audience, video texture or moving background.

### Fighter emblems

Build an original set of abstract fighting pieces. Each should look like a collectible arcade token viewed straight on.

The visual hierarchy is:

1. Silhouette communicates physical type.
2. Element color communicates fighting style.
3. Initials establish identity.
4. Small marks communicate secondary tags.
5. The signature effect makes the fighter memorable.

No faces, costumes, weapons modeled after existing properties, portraits or recognizable character silhouettes.

#### Tag selection

Use roster order for elemental priority. Use a fixed body priority for reproducible silhouettes.

```js
const ELEMENTS = new Set([
  "fire", "ice", "water", "electric", "magic",
  "holy", "dark", "undead", "tech", "psychic", "godlike",
]);

const BODIES = [
  "giant", "tiny", "robot", "beast", "flying", "undead",
];

function emblemSpec(f) {
  const element = f.tags.find(t => ELEMENTS.has(t));
  const body = BODIES.find(t => f.tags.includes(t)) ?? "default";
  const words = f.name.trim().split(/\s+/u);

  const initials = words.length > 1
    ? [Array.from(words[0])[0], Array.from(words.at(-1))[0]].join("")
    : Array.from(words[0]).slice(0, 2).join("");

  return {
    body,
    tint: element ?? f.tags[0] ?? "default",
    initials: initials.toUpperCase(),
    marks: f.tags.filter(t => t !== element && t !== body).slice(0, 2),
  };
}
```

#### SVG construction

Use one inline SVG definition set in `battle.html`. All emblems use a `100 × 100` viewBox. Reference the shape with `<use>`. Set the tint through `currentColor`.

| Body | Width | Silhouette | SVG path |
|---|---:|---|---|
| Default | 82px | Beveled hexagon | `M25 8H75L96 50 75 92H25L4 50Z` |
| Giant | 104px | Broad fortress | `M16 14H84L98 34V80L80 94H20L2 80V34Z` |
| Tiny | 58px | Compact diamond | `M50 4L94 50 50 96 6 50Z` |
| Robot | 86px | Clipped square | `M20 8H80L92 20V80L80 92H20L8 80V20Z` |
| Beast | 88px | Angular crown | `M8 12L32 24 50 6 68 24 92 12 86 72 50 96 14 72Z` |
| Flying | 98px | Winged chevron | `M2 20L32 30 50 12 68 30 98 20 78 64 50 90 22 64Z` |
| Undead | 80px | Fractured shield | `M12 12H88V62L66 86 55 76 46 96 12 62Z` |

Render three layers of the shape.

```html
<svg viewBox="0 0 100 100" aria-hidden="true"
     class="emblem" style="--tint:#ff7958">
  <use href="#body-default"
       fill="#0e0c0b"
       transform="translate(0 4)"/>
  <use href="#body-default"
       fill="currentColor"
       stroke="#fff6e1"
       stroke-opacity=".4"
       stroke-width="1.5"/>
  <use href="#body-default"
       fill="#1f1a16"
       transform="translate(6 6) scale(.88)"/>
  <path d="M30 27H70"
        stroke="currentColor" stroke-width="3"/>
  <text x="50" y="61" text-anchor="middle"
        fill="#fff6e1" font-size="32">IC</text>
</svg>
```

```css
.emblem {
  display: block;
  color: var(--tint);
  overflow: visible;
  font-family: var(--display);
}

.token-aura {
  position: absolute;
  inset: 8%;
  border-radius: 50%;
  background: radial-gradient(
    ellipse, var(--tint), transparent 72%
  );
  opacity: .23;
  pointer-events: none;
}
```

- Mirror directional decoration on the right fighter. Keep letters upright.
- Draw secondary tag marks as two 5px diamonds under the initials.
- Use the fighter's five stats to draw five short, static radial ticks around the expanded draft emblem. Use the existing stat order and map values 1-10 to tick lengths of 2-8 SVG units.
- Show the textual stat bars, counters, weaknesses and signature in the expanded draft card. The arena only needs the emblem, name and HP.
- Trigger one aura pulse on entrance and before a signature. Otherwise the token is still.
- For equal initials, the full fighter names remain visible. Give side A a solid baseline and side B a double baseline.

### HP bars

Increase the current 12px bars to 18px. Use ten visual segments, continuous fill and a pale-gold damage ghost.

```html
<div class="hpbar" role="meter"
     aria-label="Iron Comet health"
     aria-valuemin="0" aria-valuemax="82"
     aria-valuenow="68">
  <span class="hp-ghost"></span>
  <i class="hp-fill"></i>
</div>
```

```css
.hpbar {
  position: relative;
  height: 18px;
  overflow: hidden;
  background: var(--well);
  border: 1px solid var(--line-strong);
  border-radius: 5px;
}

.hp-fill, .hp-ghost {
  position: absolute;
  inset: 0;
  width: 100%;
  transform-origin: left center;
  transform: scaleX(var(--health, 1));
}

.hpbar .hp-fill {
  background: var(--hp);
  transition: transform 110ms var(--ease-out);
}

.hp-ghost {
  background: var(--hp-ghost);
  transition: transform 180ms var(--ease-out) 140ms;
}

.hpbar.low .hp-fill { background: var(--hp-low); }

.hpbar::after {
  content: "";
  position: absolute;
  inset: 0;
  background: repeating-linear-gradient(
    90deg,
    transparent 0 calc(10% - 2px),
    var(--well) calc(10% - 2px) 10%
  );
}

#c1 :is(.hp-fill, .hp-ghost) {
  transform-origin: right center;
}

@media (prefers-reduced-motion: reduce) {
  .hp-fill, .hp-ghost { transition: none; }
}
```

Update `--health` using `ev.hp[side] / maxHp(f)`. Remove the current inline width mutation from `setCorner()`.

At impact, change the numeric HP immediately. The filled bar catches up in 110ms. The ghost stays at the previous HP until 140ms and settles by 320ms.

Below 30% HP, change to coral and add `LOW` beside the numbers. At zero, keep the final numeric HP legible. A defeated fighter's emblem fades, while the surrounding text retains full contrast.

For crew recovery, animate from the previous winning HP to the next `bout.start` value over 240ms. Display `+N HP` in the caption. Never calculate recovery independently in the UI.

### Event choreography

Replace the fixed `TICK = 380` loop in `showBout()` with a presentation timeline driven by `bout.events`.

All times below are milliseconds at 1×. Movement toward the opponent is positive in each fighter's local coordinate space.

#### Hit - 300ms

| Time | Action |
|---:|---|
| 0 | Attacker pulls back 5px and compresses to 96% scale. |
| 60 | Accelerate toward the opponent. |
| 110 | Reach +24px. Apply HP, play a low `lock` sound, emit the primary tag effect. |
| 110-230 | Defender recoils 8px. Flash the defender's rim in its attacker's tint. |
| 110 | Show cream `−N`, 34px. Start the ghost bar. |
| 160-280 | Attacker returns to rest. |
| 300 | Start the next event. |

The floater may complete during the following event. Limit each side to two concurrent numbers.

#### Miss - 260ms

| Time | Action |
|---:|---|
| 0-70 | Attacker lunges 15px. |
| 70-140 | Defender slips 12px away and 5px upward. Play `whoosh`. |
| 100 | Show muted `MISS` with a narrow white wind streak. |
| 140-240 | Both return to rest. |
| 260 | Continue. HP stays unchanged. |

#### Critical - 480ms

| Time | Action |
|---:|---|
| 0-90 | Attacker pulls back 10px. A thin gold line appears beneath it. |
| 90-150 | Lunge 32px. |
| 150 | Apply HP. Play `crit`. Show `CRITICAL` and gold `−N` at 46px. |
| 150-210 | Hold both fighters in their impact poses for 60ms. |
| 150-270 | Local gold flash at 24% peak opacity. |
| 210-450 | Shake the arena artwork by 4px and recoil the defender 14px. |
| 450-480 | Return to neutral. |

#### Signature - 980ms

This is the most theatrical attack. The move name gets its own shot.

| Time | Action |
|---:|---|
| 0-100 | Attacker scales to 1.12. Dim the arena backdrop by 25%. Start `sig`. |
| 100-180 | Introduce a full-width dark banner with a colored top and bottom rule. |
| 180-540 | Freeze both fighters. Show the exact `att.move` at 30px, centered, up to two lines. |
| 540-620 | Banner exits. Attacker accelerates 36px forward. |
| 620 | Apply HP. Emit the tag effect and show `−N` at 44px. |
| 620-700 | Hold impact pose. Flash only the contact area. |
| 700-900 | Defender recoils 16px. Background and attacker return to rest. |
| 980 | Continue. |

Keep the signature name in the lower-third caption after the banner disappears. Long move names use 24px and wrap to two lines.

#### KO - 900ms after the finishing event

The final attack still delivers its own damage, move name and sound. Its recovery transitions directly into the KO pose. Suppress any return-to-neutral animation for the defeated fighter.

| Time | Action |
|---:|---|
| 0-180 | Slow the remaining recoil to one-third speed. Keep the damage number visible. |
| 180 | Play `ko`. Split the defeated token into six angular fragments. |
| 180-520 | Fragments travel 12-42px outward, rotate up to 35° and fall 24px. Fade to zero. |
| 280-460 | Slam `KO` into the vacant half of the arena at 82px. |
| 460-760 | Hold the winner and exact remaining HP. Winner's rim glows gold once. |
| 760-900 | Replace `KO` with the winner's name. |

Implement shatter using six temporary SVG `<use>` clones clipped by fixed triangular `<clipPath>` regions. Animate the six wrappers with Web Animations. Remove them immediately afterward.

A timeout gets a **600ms `TIME`** treatment with both tokens intact. Always use `bout.ko` and `bout.winner` from the simulation.

#### UPSET - 900ms

Calculate pre-fight odds once at the actual starting HP.

```js
const pA = odds(a, b, ...bout.start);
const winnerProbability = bout.winner === 0 ? pA : 1 - pA;
const upset = winnerProbability < .35;
```

For an upset, play the shared stinger after the KO or timeout.

```text
╱══════════════════════════════════╲
            UPSET
      23% CHANCE. WON ANYWAY.
╲══════════════════════════════════╱
```

Use gold fill, dark lettering and a short three-note `win`. Display the pre-fight percentage using `pct()`. Make the threshold decision before percentage rounding.

For a rounded display of 35% that falls below the threshold, include one decimal place.

An estimate is a simulation result. Never present it as a guaranteed probability.

### Pacing and integration

- Bout entrance takes 300ms.
- Add 120ms of reading time to each event when either fighter entered that event below 30% HP.
- Use `ev.by` for the attacker and `1 - ev.by` for the defender.
- Use `ev.dmg` for the damage callout and `ev.hp` for remaining HP. Overkill can make those numbers differ.
- Keep `eventLine()`, `callouts()`, `odds()` and all existing result logic.
- Preserve `SIM_VERSION = 2`. Leave `battle-game.js` untouched.
- Visual randomness uses a separate stream. Never consume a simulation RNG value.

I modeled these timings against 100 seeded five-player brackets with the default two-fighter squads and the first ten fighters from each default deal. Median simulated playback was **52.4 seconds**, with a 95th percentile of **60 seconds**, excluding drafting, interaction pauses and rendering overhead.

At 2×, keep the signature's frozen reading interval at least 240ms. Skip to KO renders the bout's final state and outcome. Sim the rest resolves the current crew battle and returns to the existing next-battle control.

### Play-chip intermission

Before a bout, show two equal-width side buttons with the fighter name, current HP, estimated chance and offered decimal return. Put chip amount controls underneath. The primary neutral action is **No bets · Fight**.

Keep the accepted stake, potential chip return and settlement readable. All players' choices are complete before playback begins. Settle once from the stored bout result. A shared replay cannot debit or credit chips.

Use the persistent disclosure **Play chips have no cash value.**

### Announcer

Use the lower-third caption as the announcer. Write for the room.

- `That was a 31% chance.`
- `Three HP left. Still standing.`
- `One fighter took the whole squad.`
- `Last fighter. No backup.`

Every claim must follow from the bout data. Preserve the exact log underneath.

The brief proposes optional speech synthesis. For this version, follow the stricter WebAudio-only sound requirement and deliver the announcer through text and synthesized stings.

### Tag effect library

Every tag has a color and an effect. A normal hit plays one effect. A signature plays the primary effect plus one secondary accent. A miss uses the shared whiff treatment.

Choose the primary effect by rotating through the attacker's authored tags using its attack count in that bout. Signatures prefer the emblem's elemental tag.

**Cost key**

- **L** - One or two transformed CSS/SVG elements.
- **M** - One canvas burst of up to eight primitives or three SVG elements.
- **H** - One canvas burst of up to 16 primitives. Only one H effect may be active.

| Tag | Color | Visual effect | Implementation | Cost |
|---|---|---|---|---|
| fire | `#ff7958` | Embers rise from impact and cool to red | Canvas, 10 tapered sparks, 360ms | H |
| ice | `#a5eaff` | Angular ice splinters scatter outward | Canvas, six triangles, 300ms | M |
| water | `#68baff` | Two expanding elliptical ripples | CSS borders, scale and fade, 340ms | L |
| electric | `#ffe663` | Two jagged arcs connect the emblems | SVG paths, brief opacity decay, 160ms | L |
| magic | `#c49aff` | Broken geometric ring rotates and closes | Three SVG arcs, 320ms | M |
| holy | `#fff0b6` | Narrow vertical beam and soft halo | CSS gradient and ring, 280ms | L |
| dark | `#af8ce7` | Violet fragments collapse into a dark center | Canvas, eight inward particles, 300ms | M |
| undead | `#b0c6aa` | Ghostly gray silhouette lingers behind recoil | SVG duplicate, translate and fade, 280ms | L |
| tech | `#64e5e8` | Square pixels snap into a short circuit trace | Canvas, eight squares, 240ms | M |
| robot | `#a9bdd6` | Metallic hexagonal fragments bounce once | Canvas, six polygons, 300ms | M |
| gun | `#ffc276` | Brief abstract star-shaped impact and dotted trail | SVG star and dashed line, 100ms | L |
| blade | `#e5edf7` | Diagonal white crescent cuts across the defender | SVG tapered path, 170ms | L |
| brawler | `#ef9c72` | Double impact ring with thick outer edge | CSS circles, 210ms | L |
| flying | `#a8deeb` | Three curved gust lines lift away | SVG paths, 260ms | M |
| giant | `#d6a078` | Floor cracks and dust jump from the baseline | Canvas, two cracks and eight grains, 340ms | H |
| tiny | `#f7b8db` | Small concentric pop with four short rays | SVG symbol, 160ms | L |
| beast | `#ebae78` | Three staggered diagonal claw marks | SVG strokes, 30ms apart, 240ms total | M |
| stealth | `#9fa5c3` | Attacker leaves a translucent afterimage | CSS opacity and SVG duplicate, 220ms | L |
| psychic | `#f39bd9` | Three nested mind-wave arcs travel sideways | SVG paths, 300ms | M |
| godlike | `#ffe395` | Twelve-point radial burst with lingering crown | Canvas rays and static SVG crown, 400ms | H |
| speedster | `#83f0cf` | Parallel speed lines trail the lunge | Canvas, eight short streaks, 180ms | M |
| ranged | `#e6c99e` | Three bright geometric darts cross the arena | Canvas, three moving diamonds, 220ms | M |

These are original abstract marks. Color is decorative, and the text log identifies each attack independently.

### Particle budget

Use one transparent canvas per active arena.

- Match its CSS size to the stage. Cap backing resolution at `devicePixelRatio = 1.5`.
- Pool 32 particles. Drop decorative particles when the pool is full.
- Use one `requestAnimationFrame` loop and time-based progress.
- Cache stage dimensions on resize.
- Avoid canvas blur, `shadowBlur`, per-frame gradients and DOM measurements.
- Stop requesting frames when no particles remain.
- For reduced motion, emit zero particles. Show the colored rim and caption instead.

---

## 4. Pack-opening draft

The shared draft pool is a pack opening for the entire room. Deal it once at the start of a crew round. Later turns reuse that pool.

### Rarity

The current roster has 1,957 fighters. Only two have `fame >= 80`, and 292 have `fame >= 10`. The bands below give the default top-300 deal meaningful visual variety while preserving the requested foil threshold.

| Fame | Tier | Rim | Default pool count | Treatment |
|---:|---|---|---:|---|
| 0-11 | Regular | `#a99d8e` | 74 | Single 1px rim |
| 12-19 | Featured | `#83c8ee` | 132 | 2px rim, small diamond |
| 20-39 | Star | `#c49aff` | 79 | Double corner marks |
| 40-79 | Headliner | `#e8b33d` | 13 | Gold 2px rim, star marker |
| 80-100 | Legend | `#fff0ad` | 2 | Gold double rim, foil, crown |

Label tiers as **Fame** in expanded cards. Fame never suggests combat strength, odds or a scoring advantage.

### Opening sequence

```text
┌─────────────────────────────────────┐
│ CREW BATTLE                 14 DEALT│
│                                     │
│              ╱──────╲               │
│             │   CM   │              │
│             │ ARCADE │              │
│             │  PACK  │              │
│              ╲──────╱               │
│                                     │
│          [ Skip opening ]           │
└─────────────────────────────────────┘
```

Use a CSS striped packet with a perforated top seam, the letters `CM`, and the current pool size. No image asset.

| Time | Action |
|---:|---|
| 0-240ms | Packet rises 24px and settles. Play `whoosh`. |
| 240-420ms | Top seam separates. Apply one restrained 2px shake. |
| 420-600ms | The first card back emerges, followed by two offset backs. |
| 600ms onward | Flip the first six cards in deal order, one every 240ms. Each flip lasts 320ms. |
| After six | Reveal the remaining faces in a grouped 180ms fade. |
| Legend arrival | Pause an additional 720ms for one foil sweep and `coin`. |
| Finish | Display the existing draft ticket and enable the first player's picks. |

For large pools, never animate all 44 possible cards serially. Use a three-column preview of six cards, each 114px wide with 8px gaps.

If a Legend occurs after the first six, give it a brief separate spotlight in its actual deal position before the grouped reveal. Preserve the order of `state.pool`.

**Maximum opening duration:** approximately 4 seconds with both Legends.

### Draft cards

Return to a single-column list for actual drafting.

```text
┌────────────────────────────────────┐
│ ◇   Iron Comet               STAR  │
│     Example series                 │
│     TECH  ·  ROBOT  ·  ELECTRIC    │
└────────────────────────────────────┘
```

- Compact cards have a 48px emblem, name, origin, rarity label and up to four tag pills.
- Expanded cards show the existing five stats, strengths, weaknesses, counters and signature.
- Keep `Draft [name]` as a separate, explicit button.
- A successful pick plays `lock`, lights the owner's squad slot and stamps the card `TAKEN · GARETT`.
- Taken cards retain readable names. Dim the emblem and border only.
- Driver text stays prominent above the pool, such as `Riley, you're up · Pick 6 of 15`.

Do not replay the opening when `renderDraft()` runs after an expansion or pick. Use a presentation flag outside the roster and simulation data.

Reduced motion renders the complete pool immediately, with a 100ms fade and a static foil edge for Legends.

---

## 5. Score reveals

### One shared presentation, four scoring contracts

Keep `standings()` as the authority. Compute the result once, reveal in original player order, then reorder into final standings.

| Game | Counted value | Meter | Special result |
|---|---|---|---|
| Movies | `f.score` | Target total | Exact target, bust |
| Video Games | `g.score` | Target total | Exact target, bust |
| NBA Salaries | `pl.salary` in dollars | `r.target * 1e6` | Existing `row.deadOn` and `row.bust` |
| NBA Fantasy | `p.pra` | Best completed season total | Highest season PRA |

NBA Fantasy's existing game is a highest-total competition. Give its meter the label **Score to beat**. The first player establishes the benchmark. Solo mode uses a cumulative total without a competitive target.

### Reveal layout

```text
┌─────────────────────────────────────┐
│ THE REVEAL          PLAYER 2 OF 4   │
│                                     │
│ RILEY                         4 / 5 │
│                                     │
│              231                    │
│           19 TO GO                  │
│ ███████████████████░│░░░░░          │
│                   250               │
│                                     │
│ ─────────────────────────────────── │
│ Earlier pick                     76 │
│ Earlier pick                     81 │
│ Earlier pick                     74 │
│                                     │
│ Current pick                    [??]│
│                                     │
│ [ 2× ]                 [ Skip all ] │
└─────────────────────────────────────┘
```

Use a stable active-hand area. Completed hands collapse to a one-line summary above or below it. Expand the full breakdown on demand.

Avoid scrolling the document for every card. The currently revealing title, total and target should remain visible together.

### Slot-machine counter

Each pick rolls from zero to its actual value. The running total follows the same interpolated value. Numbers move monotonically and land exactly on the result.

A narrow dark window clips the active digit track. Roll the last two digits vertically by 8px on each visual tick; keep prefix, punctuation and higher digits stable.

**Normal card sequence**

| Time | Action |
|---:|---|
| 0-100ms | Reveal title and year, or player and season. Score remains `??`. |
| 100-520ms | Roll score and total. Play at most six progressively slower ticks. |
| 520ms | Lock the actual value, update its classification color and play `lock`. |
| 520-680ms | Pulse the completed score once. Continue. |

Use a 620ms count for a final card or a card beginning within 15% of the target. For more than three players, reduce ordinary counts to 260ms and final counts to 420ms. For hands longer than ten, use 160ms counts except for the final three picks.

The score's tier, icon and color remain neutral until lock. This matters because the existing Movies and Video Games implementations derive appearance from the hidden score.

```js
export function countUp(
  el,
  to,
  {
    ms = 420,
    from = 0,
    format = String,
    onTick = () => {},
    signal,
  } = {}
) {
  return new Promise(resolve => {
    let frame;
    let previous;
    let done = false;

    function paint(value) {
      if (value === previous) return;
      previous = value;
      el.textContent = format(value);
      onTick(value);
    }

    function finish() {
      if (done) return;
      done = true;
      cancelAnimationFrame(frame);
      signal?.removeEventListener("abort", finish);
      paint(to);
      resolve();
    }

    if (signal?.aborted || reducedMotion() || ms <= 0) {
      finish();
      return;
    }

    signal?.addEventListener("abort", finish, { once: true });
    const start = performance.now();

    function step(now) {
      const t = Math.min(1, (now - start) / ms);
      const eased = 1 - Math.pow(1 - t, 3);

      if (t >= 1) return finish();

      const n = from + Math.trunc((to - from) * eased);
      paint(n);
      frame = requestAnimationFrame(step);
    }

    paint(from);
    frame = requestAnimationFrame(step);
  });
}
```

Use the callback to update the live total and meter together.

```js
const before = sum;

await countUp(scoreEl, value, {
  ms: duration / speed,
  format,
  signal,
  onTick(current) {
    totalEl.textContent = format(before + current);
    paintMeter(before + current, target);
  },
});

sum = before + value;
```

Schedule sound ticks separately at 8%, 20%, 35%, 53%, 73% and 91% of roll duration. Suppress any tick within 45ms of the previous sound.

Never announce intermediate counter values to a screen reader. Use a polite live region for the locked result.

### Target meter

Make the meter 20px high. Place the target line at **80% of the track**. The final 20% provides a visible overflow zone.

```js
function meterState(total, target) {
  const ratio = total / target;
  return {
    fill: Math.min(1, ratio * .8),
    over: Math.max(0, total - target),
    beyondTrack: ratio > 1.25,
  };
}
```

- Before the target, use cream fill changing to gold within the last 15%.
- Draw the target as a 3px vertical gold line extending 4px beyond the track.
- If the total crosses the line, color the overflow separately. Use coral when bust rules apply and cyan when exceeding the target is permitted.
- When the bar fills completely, retain an exact numeric `+N OVER` label.
- For salary games, use integer dollars internally. Show exact dollar totals in the completed breakdown whenever compact rounding could obscure the result.
- For NBA Fantasy, hold the previous best completed score constant throughout the active player's reveal. Update it only after that hand finishes.

### Bust

Trigger on the first locked pick that crosses a binding target.

| Offset | Treatment |
|---:|---|
| 0ms | Meter overflow turns coral. Play `bust`. |
| 0-100ms | Draw two angular fracture marks beside the target line. |
| 100-300ms | Pop a coral `BUST` stamp into the hand header. |
| 300ms onward | Settle the caption to the exact amount over. Continue remaining reveals. |

The meter cracks. The screen stays steady. Remove the current `.hand.busted { opacity: .7; }` treatment.

If everybody busts, give the smallest overage its gold winner rim and show **Everyone went over. Closest wins.** Preserve its bust stamp.

### Dead on

Only celebrate a completed hand. A partial hand that happens to reach the target gets the normal lock animation.

- Movies and Video Games use `row.off === 0 && !row.bust`.
- NBA Salaries uses `row.deadOn`. The existing tolerance is $0.5M, and any binding-rule bust disqualifies the bonus.
- NBA Fantasy has no dead-on bonus.

At completion, fill the target marker with gold, play `win`, expand two fine concentric rings and display `DEAD ON` for 760ms. Show `+2` only when the match's recorded scoring actually awards two points.

For salary results within tolerance, include the exact difference beneath the stamp.

### Final standings

When all hands are locked, reorder existing cards into `result.rows` order using the same 300ms position animation specified for the new fantasy leaderboard in section 7.

Gold identifies every winner. Tied winners receive equal visual weight. Keep the actual point gain adjacent to each scoreboard name.

Call `showVerdict()` exactly once, including after a skip. Preserve existing match saves, result order and selection logic.

### Champion screen

The most important screen is the one somebody will screenshot.

```text
┌─────────────────────────────────────┐
│          ★ MATCH CHAMPION ★         │
│                                     │
│               RILEY                 │
│             5 POINTS                │
│                                     │
│          ╱▔▔╲ ┌───┐ ╱▔▔╲            │
│         │ 81│ │ 93│ │ 76│           │
│          ╲__╱ └───┘ ╲__╱            │
│                                     │
│          THE REMOTE IS YOURS        │
│                                     │
│  [ Choose tonight's movie ]         │
│                                     │
│  1   Riley                 +2   5   │
│  2   Garett                     3   │
│  3   Morgan                +1   2   │
│                                     │
│  [ New match ]                      │
└─────────────────────────────────────┘
```

**Sequence**

1. At 0ms, render the complete result and enable every action.
2. At 80ms, pulse the recorded point gains.
3. At 180ms, introduce the champion name with `fx-pop`.
4. At 300ms, fan out up to five miniature cards. Use rotations of −16°, −8°, 0°, 8°, 16° and 44px horizontal spacing. Center smaller hands.
5. At 400ms, emit one 42-piece confetti burst from the two upper corners. Use gold, cream, coral and cyan rectangles. End after 1,200ms.
6. At 700ms, settle the main action into its normal appearance.

Cards measure 70 × 98px. Show score and short title or surname. Under the fan, provide the complete accessible list. For more than five items, show `+N more` outside the fan.

**Game-specific actions**

| Game | Champion action |
|---|---|
| Movies | Choose tonight's movie from every eligible film using `offerFilms()` |
| Video Games | Choose the game using the existing `offerGames()` list |
| NBA Salaries | Inspect the winning starting five and exact payroll |
| NBA Fantasy | Inspect the winning season totals and player breakdown |
| Battle Sim | Inspect the winning squad and bracket recap |

For Movies and Video Games, use the existing accumulated match hands when the match ends. A tied match includes the eligible choices for all leaders.

Salary, NBA Fantasy and Battle Sim do not currently preserve full historical champion hands. Use the champion's current-round lineup where available and label it **Final round lineup**. Never imply that it represents every prior round.

Reserve full confetti for multiplayer single-round victories and completed matches. Intermediate rounds get the scoreboard bump and a smaller gold winner stamp. A solo attempt gets a personal result, with the special celebration reserved for dead on.

In reduced motion, render the stationary fan, champion, points and actions immediately.

---

## 6. Sound palette

The sound should resemble a small arcade cabinet heard from across the couch. Warm, short, distinct and comfortable at phone volume.

Use one lazily initialized `AudioContext`, one master gain, one compressor and a reusable mono white-noise buffer. No fetched audio.

### Mixing rules

- Initialize or resume the context during the first eligible user gesture.
- Persist `sound.muted` under `arcade-muted`.
- Default to sound enabled after the first gesture. Start a shared-link replay silently until a gesture occurs.
- Master gain is `0.18`. Keep individual oscillator peaks at or below `0.35`.
- Compressor settings are threshold −18dB, knee 12dB, ratio 4, attack 3ms, release 100ms.
- Cap simultaneous voices at six. Drop ticks first.
- Suppress queued sounds when skipping, muting or hiding the page.
- Use exponential frequency ramps for pitched sweeps and short gain ramps to prevent clicks.

### Recipes

Envelope values are attack / hold / release in milliseconds. Frequencies are Hz. Noise is mono, filtered and quieter than the pitched layer.

| Sound | Oscillators and frequency | Envelope | Noise | Use |
|---|---|---|---|---|
| `flip` | Triangle 420 → 190 | 2 / 8 / 65 | High-pass 2,400, 45ms | Card turns face-up |
| `tick` | Sine 920 → 760 | 1 / 3 / 24 | None | Counter and score increments |
| `lock` | Triangle 330 → 165, sine 660 at low gain | 2 / 12 / 75 | Band-pass 1,600, 20ms | Score settles, pick confirmed |
| `bust` | Triangle 294 → 147 → 98 | 5 / 60 / 230 | Low-pass 650, 90ms | Binding target exceeded |
| `win` | Triangle C5, E5, G5, C6 at 0, 85, 170, 255ms | 4 / 45 / 150 each | None | Dead on, champion, upset |
| `crit` | Triangle 160 → 70 plus sine 1,320 → 660 | 1 / 20 / 130 | Band-pass 2,200, 55ms | Critical impact |
| `ko` | Sine 180 → 55 plus triangle 110 → 65 | 3 / 65 / 310 | Low-pass 1,200, 120ms | Token shatters |
| `sig` | Triangle 220 → 440 → 880 over 450ms, then sine 660 | 12 / 390 / 110 | Rising band-pass 600 → 2,600, 400ms | Signature anticipation |
| `coin` | Sine 988, then 1,319 after 65ms | 2 / 20 / 150 each | None | Foil and chip settlement |
| `whoosh` | Quiet triangle 280 → 110 | 6 / 25 / 90 | Band-pass 500 → 2,200, 115ms | Miss, packet, banner |

For `win`, use 523.25, 659.25, 783.99 and 1046.5Hz.

### Shared oscillator helper

```js
function tone(ctx, output, {
  type = "sine",
  hz,
  to = hz,
  at = ctx.currentTime,
  attack = 2,
  hold = 10,
  release = 70,
  peak = .18,
}) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const a = at + attack / 1000;
  const h = a + hold / 1000;
  const end = h + release / 1000;

  osc.type = type;
  osc.frequency.setValueAtTime(hz, at);
  osc.frequency.exponentialRampToValueAtTime(to, end);

  gain.gain.setValueAtTime(.0001, at);
  gain.gain.linearRampToValueAtTime(peak, a);
  gain.gain.setValueAtTime(peak, h);
  gain.gain.exponentialRampToValueAtTime(.0001, end);

  osc.connect(gain).connect(output);
  osc.start(at);
  osc.stop(end + .01);

  osc.onended = () => {
    osc.disconnect();
    gain.disconnect();
  };

  return osc;
}
```

Use `AudioContext.currentTime` for scheduling short chords and sweeps. Keep a registry of active nodes so skip and mute can stop them.

### Sound priority

`KO > signature > critical > win > bust > coin > lock > flip > whoosh > tick`

An ordinary hit uses `lock` at 60% of its normal volume. A signature that causes a KO gets the anticipation sound and KO impact without an additional critical sting.

Reduced motion retains sound preferences. Limit rapidly repeating counter sounds to a single lock when counters resolve instantly.

---

## 7. New salary-cap daily fantasy game

### Name

| Candidate | Why it fits |
|---|---|
| **Cap Clash** | Short, competitive and immediately connected to the salary cap |
| Starting Eight | Friendly and specific to the eight-slot lineup |
| Monkey Ballers | A direct nod to Garett and the group |

**Choose Cap Clash.**

- Browser title `Cap Clash - Code Monkey Arcade`
- Navigation label `Cap Clash`
- Files `capclash.html`, `capclash.js`, `capclash-game.js`, `capclash.css`
- Tests `tests/capclash.test.mjs`
- Tagline **Eight players. One cap. Settle it tonight.**
- Setup button **Spin the slate**
- Final lineup button **Lock my eight**
- Playback button **Tip off**

### Visual identity

Give Cap Clash the look of a late-night basketball broadcast.

Use the shared warm-black surfaces, cream numbers and gold winner treatments. Introduce blue-black scoreboard panels, vivid ice-blue live indicators and thin horizontal rules.

```css
:root {
  --broadcast: #13212d;
  --broadcast-raised: #1c3040;
  --broadcast-line: #486579;
  --broadcast-live: #8fe4ff;
  --broadcast-action: #225c86;
  --action: var(--broadcast-action);
  --shadow-button: 0 5px 0 #102f48;
}
```

The masthead symbol is an original segmented `8` inside a tilted rectangle, drawn in SVG. Use small scoreboard dots at each corner.

The salary cap is a fictional lineup budget. Play chips are the game's separate scoring currency. Label both consistently.

### Setup

```text
┌─────────────────────────────────────┐
│  8   CAP CLASH                      │
│  Eight players. One cap.            │
├─────────────────────────────────────┤
│ TONIGHT'S SLATE                     │
│  [ 1990s ] [ 2000s ] [ All-time ]   │
│                                     │
│  8 teams           $50,000 cap      │
│  Simulated night   8 lineup slots   │
│                                     │
│ THE CREW                            │
│  Garett   Riley   Morgan   Casey    │
│                                     │
│ Entry             25 play chips     │
│ Pot              100 play chips     │
│                                     │
│ [ Spin the slate ]                  │
│ Play chips have no cash value.      │
└─────────────────────────────────────┘
```

Show the full decade selection as wrapping chips. All-time is the default.

Reveal eight team-decade labels on the slate ticket, using text only. Show a compact scoring explanation before the first draft.

The current `nba-stats.json` contains player, position, games, points, rebounds, assists and availability. It has no blocks, steals or individual game logs.

Use the available data:

**Fantasy points = points + 1.25 × rebounds + 1.5 × assists**

Display the simulated nature of the night everywhere results could be mistaken for actual games.

### Lineup builder at 390px

```text
┌─────────────────────────────────────┐
│ CAP CLASH         GARETT      1 / 4 │
├─────────────────────────────────────┤
│ CAP LEFT             AVG / OPEN     │
│ $18,600                  $6,200     │
│ ████████████░░░░░░      5/8 FILLED  │
├─────────────────────────────────────┤
│ PG ✓    SG ✓    SF ✓    PF ✓        │
│ C  ✓    G  +    F  +    UTIL +      │
├─────────────────────────────────────┤
│ [ Search players                  ] │
│ [G] [F] [C] [All]       [Salary ▾]  │
│                                     │
│ G SLOT · PG OR SG                   │
│                                     │
│ PG  Player name       $6,800    [+] │
│     2000s · Team        32.4 FP/G   │
│ ─────────────────────────────────── │
│ SG  Player name       $5,900    [+] │
│     1990s · Team        28.1 FP/G   │
│ ─────────────────────────────────── │
│ PG  Player name       $4,400    [+] │
│     2010s · Team        20.3 FP/G   │
│                                     │
├─────────────────────────────────────┤
│ [ My lineup · 5 ]    [ Lock my eight]│
└─────────────────────────────────────┘
```

Numbers and player rows are illustrative.

#### Builder rules

- Keep cap left and average available salary in a sticky scoreboard.
- Use a four-column, two-row slot grid. Each slot is at least 44px high. Give the active slot a cyan outline.
- Positions are PG, SG, SF, PF, C, G, F, UTIL. G accepts guards, F accepts forwards, UTIL accepts every position.
- Tap an open slot to filter eligible players. Default to the first open dedicated position.
- Tap a filled slot to inspect and remove its occupant.
- Display one player per full-width 68px row. Keep the salary column right-aligned.
- Show projected fantasy points per game to one decimal. Keep the simulated outcome hidden.
- Sort by salary descending initially. The explicit sort control switches to projected points and value.
- Disable picks that prevent completing a legal lineup. Explain the reason inline, including the amount needed for open slots.
- Expose the full lineup in a bottom sheet using a native `<dialog>`.
- Enable **Lock my eight** only after all eight valid slots fit the budget.

When a player is added, update the cap and slot together over 180ms, play `lock`, then highlight the next open slot. No automatic scrolling past the candidate list.

### Pass-one-phone privacy

After locking, clear the player list and lineup from the active DOM. Replace them with the familiar handoff panel.

```text
           NO PEEKING

             RILEY

     Garett's lineup is locked.

       [ I'm Riley. Show me. ]
```

Suppress previous roster names, salaries, projections and private selections from the handoff view.

After the last player locks, show the pot, entrants, payout structure and a single **Tip off** button. Allow a brief moment for everybody to gather around the phone.

The chip presentation must match the actual wallet model. A shared local wallet cannot claim to maintain separate personal balances unless the chip implementation explicitly supports them.

### Tip-off broadcast

```text
┌─────────────────────────────────────┐
│ CAP CLASH    ● SIM LIVE      [1×]  │
├─────────────────────────────────────┤
│ Q3          06:00        POT 100    │
│ ▰▰▰▰ ▰▰▰▰ ▰▰□□ □□□□                │
├─────────────────────────────────────┤
│ RANK       THE CREW            FP   │
│                                     │
│  1 ↑2      RILEY           183.75   │
│  2 ↓1      GARETT          179.50   │
│  3 ↓1      CASEY           172.25   │
│  4 -       MORGAN          158.00   │
│                                     │
├─────────────────────────────────────┤
│ BIGGEST PLAY                        │
│ Player name                  +7.25  │
│ 3 PTS  ·  1 REB  ·  2 AST           │
│                                     │
│ RILEY TAKES THE LEAD                │
├─────────────────────────────────────┤
│ [ Box scores ]        [ Skip to end ]│
└─────────────────────────────────────┘
```

### Broadcast timeline

The pure game module produces a deterministic series of scoring snapshots. Playback only consumes them.

Use four quarters and four checkpoints per quarter. Each corresponds to 9:00, 6:00, 3:00 and 0:00 on the simulated quarter clock.

| Phase | Duration |
|---|---:|
| Lineup reveal and tip-off | 900ms |
| Each regular checkpoint | 1,100ms |
| Quarter break after Q1 and Q3 | 800ms |
| Halftime | 1,600ms |
| Final Q4 checkpoint | 2,000ms |
| Final scoreboard and payout | 1,200ms |

Total playback is approximately 24 seconds at 1×.

The simulated clock indicates progress through the generated night. It makes no claim about actual play-by-play timing.

### Each checkpoint

1. **0-300ms:** Roll fantasy totals to the current snapshot. Highlight each changed score.
2. **300-600ms:** Reorder the leaderboard.
3. **600-950ms:** Replace the lower-third ticker with the largest scoring contribution or a lead change.
4. **950-1,100ms:** Hold the board for reading.

A change in leader gets a short `coin` and one gold pulse. Never sound a celebration for every individual point.

Use a single coordinated countdown for all rows. One score update can affect multiple lineups.

### Leaderboard movement

Use FLIP animation. Measure positions before the reorder, move the existing DOM nodes into their new order, then animate the difference with transforms.

```js
function reorderBoard(list, sortedRows, speed = 1) {
  const nodes = new Map(
    [...list.children].map(node => [node.dataset.id, node])
  );

  const before = new Map();

  for (const [id, node] of nodes) {
    before.set(id, node.getBoundingClientRect().top);
  }

  const fragment = document.createDocumentFragment();

  for (const row of sortedRows) {
    fragment.append(nodes.get(String(row.id)));
  }

  list.replaceChildren(fragment);

  if (reducedMotion()) return [];

  const moves = [...list.children].map(node => ({
    node,
    dy: before.get(node.dataset.id) -
        node.getBoundingClientRect().top,
  }));

  return moves
    .filter(({ dy }) => dy !== 0)
    .map(({ node, dy }) => node.animate(
      [
        { transform: `translateY(${dy}px)` },
        { transform: "translateY(0)" },
      ],
      {
        duration: 300 / speed,
        easing: "cubic-bezier(.16,1,.3,1)",
      }
    ));
}
```

Use stable participant IDs throughout. Assign rank numbers before movement. Display `↑2`, `↓1` and `-` alongside the rank.

- Equal scores share the same rank.
- Preserve previous visual order within ties.
- Draw rising rows above falling rows during the transition.
- Cancel active animations before skip, resize or a new presentation.
- Limit visible standings to six rows with a scrollable remainder.
- For reduced motion, reorder immediately and fade the changed score cells.

The lower-third ticker replaces its contents every checkpoint. It never scrolls continuously. A `Box scores` control pauses the timeline and opens each entrant's full lineup with cumulative points, rebounds, assists and fantasy points.

### Final horn

Freeze the quarter clock at `FINAL`. Show a 900ms gold `FINAL` stinger, the champion, the exact margin, the full leaderboard and chip settlement.

For four or more players, show the configured top-three split before tip-off and repeat the same distribution at settlement. For smaller groups, show the winner-takes-pot rule. The game module owns tie handling, payout calculations and integer rounding.

Use one chip count animation and a single `coin` sound. A replay reconstructs identical snapshots from the seed, lineup identifiers and version. It cannot settle a second time.

Footer:

> Simulated fantasy basketball using historical statistics. Fan-made and unaffiliated with the NBA or its teams. Play chips have no cash value.

---

## 8. Things not to do

1. **No page-wide flashes or camera shake.** Keep impacts inside the arena and away from controls. Never use rapid flashing.
2. **No permanent motion.** Marquee lights, foil, glows and ticker transitions finish and stop.
3. **No hidden-score leaks.** Hold classification colors, icons, meter outcomes and celebratory sound until the appropriate reveal.
4. **No HUD displacement.** A dramatic move never obscures HP, the active player's name, the target or the skip button.
5. **No unreadable losing states.** Retain full-contrast names, scores and explanations after a bust or knockout.
6. **No expensive effects.** Avoid animated shadows, large blur filters, backdrop filters, hundreds of DOM particles and full-resolution canvas rendering.
7. **No dependence on sound or color alone.** Every meaningful event has a textual description and persistent result.
8. **No visual changes to simulation outcomes.** Preserve seeded replay, existing scoring rules and chip settlement through skip, speed changes and reduced motion.
9. **No recognizable likenesses or borrowed visual identities.** Use original geometry, typography and abstract symbols throughout.
10. **No waiting for decoration.** Result actions become available as soon as the underlying result is ready.

### Release acceptance

Each engineer owns these checks for their pages.

| Check | Pass condition |
|---|---|
| Phone layout | 390 × 844 and 390 × 667, no horizontal overflow or unreachable controls |
| Small screens | 320px width remains usable, with wrapping where necessary |
| Readability | Normal text at least 4.5:1 contrast, large text at least 3:1 |
| Touch | Interactive targets at least 44 × 44px |
| Performance | Target 60fps on a midrange phone, p95 frame time at or below 16.7ms during representative playback |
| Reduced motion | No shake, spatial travel, flipping, particle emission or smooth auto-scrolling |
| Sound | Silent before initial activation, persistent mute, no lingering audio after skip |
| Replay | Identical outcomes at 1×, 2×, skip and reduced motion |
| Persistence | One match result and one eligible chip settlement per game |
| Regression | `node --test tests/*.test.mjs` passes, followed by 390px browser playthroughs with no console errors |

**The deciding design test:** Put the phone on a table, let three friends watch from different angles, and run one signature knockout followed by a close score reveal. Everyone should know who won, what changed and why, without needing to pick up the phone.