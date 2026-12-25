---
name: verify
description: Check a change to Code Monkey Arcade by running the tests and playing the changed page in a real browser at phone width. Use before opening or updating a pull request that changes anything under site/, but not for docs alone.
---

Done means a person could play the changed page on a phone right now.

1. Run `node --test tests/*.test.mjs`. All tests pass; keep the summary lines.
2. Serve the site from `site/` with `python3 -m http.server 8765 --bind 127.0.0.1` in the background. Pages load modules and JSON, so opening the file directly does not work.
3. Play the changed page at 390x844 in a headless browser: set up a round, finish it, reload in the middle, open a share link. Then try to break it with a double tap, an empty name, Back halfway through. For a change to a shared file (`fx.js`, `fx.css`, `chips.js`, `reveal.js`, `game.js`, `suggest.js`, `style.css`), also open every page that loads it.
4. The page has no console errors and does not scroll sideways (`document.documentElement.scrollWidth` is 390).
5. Look at a screenshot of each state you changed, at full size.
6. Report what you ran, the test summary, the scroll width, any console errors, and the screenshots. If something could not be checked, say which part and why.

Browser: use `agent-browser` if it is installed. In a cloud session, Chrome is at `$CHROME_PATH`; drive it with `npx -y agent-browser --executable-path "$CHROME_PATH"` or Playwright. Install tools outside the repo: the site has no dependencies and stays that way.

Do not run `build/fetch_*`: those scripts pull from rate-limited sites and one takes 85 minutes. If a change needs fresh data, say so and stop.
