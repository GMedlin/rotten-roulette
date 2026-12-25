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

## Going live

1. Garett signs in once: `npx wrangler login`.
2. Create the database, put its id in `worker/wrangler.jsonc`, apply the migration, set `CREW_CODE`, deploy.
3. Put the Worker's address in `API_URL`, merge, and play one Daily Run on the live page.
