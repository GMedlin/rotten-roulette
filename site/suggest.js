// Autocomplete behaviour shared by the Movies, Video Games and Battle Sim search boxes.
// The list scrolls on its own (style.css .suggest); a row is picked only by a tap that did
// not move, so dragging the list to scroll never picks whoever the finger landed on.

const SLOP = 10; // px a finger may wander and still count as a tap

// Call fn when `row` is tapped or clicked, never when the touch was a scroll.
export function onTap(row, fn) {
  let start = null;
  const list = () => row.closest(".suggest");
  row.addEventListener("pointerdown", (e) => {
    start = { x: e.clientX, y: e.clientY, page: scrollY, list: list()?.scrollTop ?? 0 };
  });
  row.addEventListener("pointermove", (e) => {
    if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > SLOP) start = null;
  });
  // The browser cancels the pointer when it takes the gesture over as a scroll.
  row.addEventListener("pointercancel", () => { start = null; });
  row.addEventListener("click", () => {
    const s = start;
    start = null;
    if (!s) return;
    if (Math.abs(scrollY - s.page) > 2 || Math.abs((list()?.scrollTop ?? 0) - s.list) > 2) return;
    fn();
  });
}

// Wire an input and its list: close on a tap outside, on Escape, or when focus moves to
// another control; on a phone, lift the input to the top so the list clears the keyboard.
export function wireSuggest(input, list, close) {
  const wrap = input.closest(".search-wrap") ?? input.parentElement;
  document.addEventListener("pointerdown", (e) => { if (!wrap.contains(e.target)) close(); });
  input.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
  input.addEventListener("blur", (e) => {
    if (e.relatedTarget && !wrap.contains(e.relatedTarget)) close();
  });
  input.addEventListener("focus", () => {
    if (!matchMedia("(pointer: coarse)").matches) return;
    // After the keyboard has opened, so the scroll lands where the user can see it.
    setTimeout(() => input.scrollIntoView({ block: "start", behavior: "smooth" }), 300);
  });
}
