// Double-tap guard for every game page: loading this file is all a page has to do.
// Tapping a button often swaps what is under the finger (Start gives way to the film list),
// so the second half of a double tap used to press whatever appeared there.

const GAP = 400; // ms between taps that can still be one double tap
const REACH = 30; // px a finger may land from its first tap

// Swallow a click that closely follows another in the same spot when the first one's target
// has since been hidden, redrawn or relabelled. A control that stays put, such as a stepper,
// takes every quick tap.
export function guardTaps(win) {
  let last = null;
  const stray = (e) => last && e.detail && e.timeStamp - last.at < GAP
    && Math.hypot(e.clientX - last.x, e.clientY - last.y) <= REACH && changed(last);
  // Pressing moves focus before the click, so a search box could still open the keyboard.
  win.addEventListener("mousedown", (e) => { if (stray(e)) e.preventDefault(); }, true);
  win.addEventListener("click", (e) => {
    if (!e.detail) return; // Enter, Space or a scripted click, not a tap
    if (stray(e)) {
      last.at = e.timeStamp; // a third quick tap is still the same burst
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    last = { target: e.target, text: e.target.textContent, at: e.timeStamp, x: e.clientX, y: e.clientY };
  }, true);
}

// A detached element has no client rects either, so this covers hidden and redrawn alike.
const changed = ({ target, text }) => !target.getClientRects().length || target.textContent !== text;

if (typeof window !== "undefined") guardTaps(window);
