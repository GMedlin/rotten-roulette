# Neon Nerve crew leaderboard

Garett, 2026-12-24: "a shared crew leaderboard on Cloudflare would be great". The crew was comparing screenshots.

## What it is

- **Daily Run:** one course a day for everyone, changing at midnight Central. The seed comes from the date, so phones and server agree without asking. One round, pass the phone as usual, as many tries as you like; the best one counts.
- **Two lists:** today, and all time (each player's best daily run).
- **Checked scores:** the phone sends its taps, never a score. The Worker replays them with `site/neonnerve-game.js` and stores the distance it gets. Only a run that ends in a crash inside ten minutes counts.
- **One crew, one code:** the code is the Worker secret `CREW_CODE`. It is never in this public repo. The invite link is `neonnerve.html#crew=<code>`; the phone keeps the code and removes it from the address bar. Names are not protected: anyone with the code can type any name.
- **Hidden until ready:** the Daily Run panel shows only when the phone has a code and `API_URL` in `site/neonnerve-daily.js` is set. Everything else works without the server.
- **Offline:** an unsent run waits on the phone and goes up next time. The server takes today's and yesterday's runs.

## Parts

- `site/neonnerve-daily.js`: pure rules shared by page and Worker (day, seed, tap packing, checking a run) plus the small API client.
- `site/neonnerve.js`: Daily Run panel, mode `daily`, board lists.
- `worker/`: `src/index.js`, `migrations/`, `wrangler.jsonc`. `GET /board?day=`, `POST /runs`; code in the `x-crew-code` header.
- `tests/leaderboard.test.mjs`: rules, and the Worker against real SQLite.

Changing the physics changes old replays: bump `RUN_VERSION`, then redeploy the Worker with the site.

## Live setup (2026-12-25)

- Worker `neonnerve-board` at https://neonnerve-board.code-monkey-arcade.workers.dev, database `neonnerve-board` (D1), in Garett's Cloudflare account.
- Redeploy from `worker/`: `npx wrangler deploy`. New migration: `npx wrangler d1 migrations apply neonnerve-board --remote`.
- Change the crew code: `npx wrangler secret put CREW_CODE` (6 to 64 letters, digits, `-` or `_`), then send the crew a new invite link. The old code stops working at once.
- Remove a player or a bad run: `npx wrangler d1 execute neonnerve-board --remote --command "DELETE FROM runs WHERE name_key = '<name in lower case>'"`.
