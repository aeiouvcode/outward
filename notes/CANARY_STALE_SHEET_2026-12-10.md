# Canary: stale delayed callbacks after a restart (2026-12-10)

Base: live public build 43a5957 (public origin main, the build his phone runs).
Harness: tests/stale-callback-race.mjs, real touch input through CDP at Pixel 6
portrait metrics (412x915 css @ DPR 2.625). Local branch only, nothing pushed.

## Problem
tapArrow() schedules the win sheet, the lose sheet, the heart pop and the level-1
auto-hint with plain setTimeout calls that nothing invalidates. Restarting during
those delays lets an old board's callback act on the new board.

Reachable path: the final arrow's release animation runs, the win sheet is scheduled
300+total*26 ms later, and #menu stays enabled because S.done is still false. A player
who taps restart in that window gets the old board's win on the fresh board.

## Measured before (43a5957), 3/3 reproductions
- Race (L1, restart 177-209 ms after the last tap): fresh board (7 arrows alive,
  moves 0) then becomes done=true with the win sheet on, "Clean clear",
  "0 arrows, not one wasted tap", and localStorage outward2.stars {"1":3} -
  a 3-star clear recorded for a board that was never played.
- Exposure window, from the shipped formula: 758 ms at L1, 1174 ms at L10,
  1720 ms at L30, 1460 ms at L60, 1850 ms at L100.
- Hint leak: restart at ~55 ms before the L1 auto-hint gives hint onset 198 ms after
  the restart, against 1513 ms for an untouched board.
- Control (normal clear, L1): win sheet at 788 ms, stars {"1":3},
  "7 arrows, not one wasted tap".
- Blocked tap unchanged: hearts 3->2, miss 1, arrow red + bump, lost heart drawn.

## Reachability
This is not an exotic window. The win sheet lands 758 ms after the final tap at level 1
and 1850 ms at level 100, and the restart button stays live the whole time, so "restart
within a second or two of the last tap" is ordinary behaviour after fumbling a level,
not a contrived interleaving. The cost of hitting it is the worst kind: a 3-star clear
recorded for a board that was never played, in the progress the owner keeps.

## Change (one mechanism)
S.gen increments in load(); load()'s L1 hint timer, and tapArrow()'s win, lose and
heart-pop timers, capture the generation and no-op when it has moved on.
CSP script hash recomputed over the exact script element text.

## Measured after (4/4 clean)
- Race: done=false, no sheet, moves 0, 7 arrows alive, stars {} - nothing recorded.
- Control unchanged: 791 ms, stars {"1":3}, "7 arrows, not one wasted tap".
- Hint onset 1542 ms after the restart; untouched control 1511 ms.
- Blocked tap unchanged (hearts 3->2, red + bump, lost heart).
- 0 console/CSP errors. Frames inspected at Pixel 6 portrait size.

Scope: live build only; no generator, level, timing or visual change. Not deployed.
