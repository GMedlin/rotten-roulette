// Phones keep each file for ten minutes (GitHub Pages sets that), so a page opened soon after an update
// can be the old one, or a mix of old and new files. On opening, compare the copies this page was built
// from with the server's; the check itself refreshes the saved copies, so one reload shows the update.

let touched = false;
for (const type of ["pointerdown", "keydown"]) addEventListener(type, () => { touched = true; }, { once: true, capture: true });

const KEY = "rr.fresh";
const text = (url, cache) => fetch(url, { cache }).then((r) => (r.ok ? r.text() : Promise.reject(new Error(String(r.status)))));

export async function isStale() {
  const files = performance.getEntriesByType("resource").map((e) => e.name.split("#")[0])
    .filter((u) => u.startsWith(location.origin) && /\.(js|css)$/.test(u));
  const changed = await Promise.all([location.origin + location.pathname, ...new Set(files)].map(async (url) => {
    const mine = await text(url, "force-cache");
    return mine !== await text(url, "no-cache");
  }));
  return changed.includes(true);
}

// ok: says whether a reload would interrupt anything.
export async function refreshIfStale(ok) {
  try {
    if (Date.now() - Number(sessionStorage.getItem(KEY)) < 60000) return; // never loop
    if (!(await isStale()) || !ok()) return;
    sessionStorage.setItem(KEY, String(Date.now()));
    location.reload();
  } catch { /* offline or storage blocked: play the copy on hand */ }
}

if (document.readyState === "complete") refreshIfStale(() => !touched);
else addEventListener("load", () => refreshIfStale(() => !touched), { once: true });
