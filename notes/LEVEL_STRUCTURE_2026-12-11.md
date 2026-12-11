# Level structure across all 100 levels - 2026-12-11

Measured, not estimated. `tests/level-shape.mjs` lifts the pure level code out of
index.html (the inline script is an IIFE, so the functions are not reachable through
window) and runs the shipped `generate()` and `applyTwist()` for every level. Per
level it records the arrow count, the minimum tap count (one per arrow plus one per
shackle), the mean number of legal moves at each step of one greedy solve, and the
silhouette. The solve is the game's own rule: an arrow may leave when nothing blocks
its line; frozen arrows wait until three others have gone.

Sanity check: L1 reports 7 arrows, matching the live board.

## The curve

| levels | mean arrows | mean legal moves per step |
|---|---|---|
| 1-20 | 38.6 | 5.31 |
| 21-40 | 86.2 | 7.88 |
| 41-60 | 105.3 | 8.53 |
| 61-80 | 102.5 | 9.16 |
| 81-100 | 100.5 | 8.93 |

Level 1: 7 arrows, 2.29 legal moves. Level 100: 119 arrows, 9.55 legal moves.
All 100 levels are solvable under the greedy solve (no level gets stuck).

So the curve rises steeply for about 35 levels and then stops. From level 40 on, a
level's size is 43 to 178 arrows (4x spread) with no trend by level number, and the
number of choices per move sits between 8.2 and 9.3. A player at level 100 does
about the same amount of work as a player at level 45.

## Why

`spec(L)` caps the board: columns at 34, rows at 44, arrow length at 26. Columns reach
the cap at level 36, after which the board can only change shape, not grow. The arrow
count therefore tracks the silhouette's area rather than the level number, which is
also why the biggest level-to-level swings are all silhouette changes - L69 142 -> 43,
L53 140 -> 46, L81 150 -> 58.

## What does not collapse

The worry that the shapes collapse to a handful does not hold up:

- all 13 silhouettes are used
- 43 distinct board sizes
- 100 distinct arrow-length signatures out of 100 levels, so no two levels are the
  same board

The boards are varied. What is flat is the difficulty curve, and the variance is
shape-driven rather than earned.

## What a fix would touch

Only `spec()` and the generator's target sizing: a monotone arrow count by level
inside the existing caps, with the silhouette changing the board's outline rather
than its amount of work. That keeps the user's design, the rule set and the level
count intact. Nothing has been changed here - this is a measurement.
