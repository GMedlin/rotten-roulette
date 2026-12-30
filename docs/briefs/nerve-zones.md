# Neon Nerve version 4: zones that change the controls

Garett, 2026-12-30: version 3 "still feels samey". Measured on six daily courses: the median gap between obstacles is 0.96-1.00 s every day, and every obstacle is answered by tap, hold or don't press, on one speed curve. New obstacles changed what is jumped, never what the thumb does. Garett picked zones over a daily twist or forks in the road.

## Rules

- The run is a chain of zones about 17 seconds long. Each has its own controls, still one thumb:
  - **On foot** (`run`): the version 3 game, all nine obstacles.
  - **Jetpack** (`jet`): hold to rise, let go to fall. Floor and ceiling are safe to touch. Gates, caves (six gates close together) and floating bars (over or under).
  - **Gravity flip** (`flip`): a tap while standing swaps floor and ceiling. Spike strips sit on one side or the other; some follow on the same side, where a tap is wrong. A tap up to 12 ticks before landing is kept.
- Every course opens in a jetpack or gravity flip zone. The first three zones are one of each; after that the order is random with no zone twice running.
- Zones start at fixed ticks. Horizontal travel never depends on input, so a tick is also a place, and the server replays a run exactly as before.
- At least 170 ticks (1.4 s) with nothing to hit after each portal, enough to fall from the ceiling and see what is next.
- Top speed is 570 u/s, not 720: a jetpack gate must be on screen for about 0.65 s. Difficulty comes from tighter gaps at 400, 1,200 and 2,500 m.
- The sky changes at each portal, not every 500 m.

## Daily Run

The order of the first three zones steps through four openings and the featured pair of on-foot obstacles through five, so the opening zone alternates daily and the full mix repeats after 20 days. `NEW_DAY` moves to the first version 4 day, so the all-time list starts over (distances do not compare). Versions 1 to 3 stay frozen for old links, saved matches and yesterday's course.

## Checks

A test bot plays whole courses with a phone player's limits: in the jetpack it sees only gates on screen, acts 100 ms late and changes its mind at most every 75 ms. A perfect bot must finish every course; the human-paced one must last two minutes on at least half of them (61% on 400 courses; its earliest loss came at 1,483 m). Old versions keep their golden courses. Order of release: Worker first, site second.

## Version 5: gentler jetpack (2026-12-30)

Garett after a phone run (1,272 m): "Jetpack is too hard." Version 4 set jetpack difficulty by distance, so on days when the jetpack comes third the first one was already tight. Version 5 counts jetpack zones flown instead, widens the ways through (208 to 154 units, was 156 to 112), spaces gates further apart, and slows thrust, fall and top speed by about a third. A test bot with a slow thumb (200 ms late) lost its first jetpack 56% of the time in version 4 and 1% in version 5. Daily Run from 2026-12-31; the all-time list still counts from 2026-12-30.

Same report: fast taps made iOS zoom in or show the text selection bar. During a run the page now cancels touches everywhere except on buttons, and a press anywhere on the screen counts.
