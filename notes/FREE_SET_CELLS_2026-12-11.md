# Letting the cells move

Same steering number as the orientation pass: mean legal moves per step of a solve,
measured by `tests/free-set.mjs` and cross-checked with `tests/level-shape.mjs`.
Build before this unit: bdf22c9, mean 6.19. Baseline 2296236: 7.96.

## What was built

A pass after the orientation pass. An arrow whose ray leaves the board cannot be blocked
by turning it round, so a patch of it and up to five neighbouring arrows is dissolved and
re-cut over exactly the same cells into exactly the same number of arrows, then oriented
by the rule above. A patch is kept only if the board still clears and the free set at the
start of the solve is smaller. One accepted patch per pass, three passes.

The guards that had to hold, checked over all 100 levels against 2296236:

- occupied-cell set identical: 0 levels differ
- arrow count identical: 0 levels differ
- silhouette mask identical: 0 levels differ
- no unclearable boards, no arrows blocking each other in a loop: none

## Before and after

| tenth | baseline | orientation only | cells too |
|---|---|---|---|
| 1-10 | 4.56 | 3.71 | 2.75 |
| 11-20 | 6.06 | 4.47 | 4.48 |
| 21-30 | 6.43 | 5.01 | 4.81 |
| 31-40 | 9.32 | 7.25 | 6.64 |
| 41-50 | 8.83 | 6.54 | 5.78 |
| 51-60 | 8.23 | 7.02 | 6.21 |
| 61-70 | 8.99 | 6.70 | 6.26 |
| 71-80 | 9.34 | 7.31 | 6.52 |
| 81-90 | 8.82 | 7.01 | 5.88 |
| 91-100 | 9.05 | 6.87 | 6.20 |
| mean | 7.96 | 6.19 | 5.55 |

Longest blocker chain 9.02 to 9.83 to 10.35. Forced share 0.061 to 0.083 to 0.102. The
profile still rises from 2.75 in the first tenth to 6.20 in the last, and the last tenth
is its second-highest, so the gain is not concentrated where difficulty matters least.

## Prediction, and the variant that was rejected

Predicted before running: mean to at most 5.0. It came in at 5.55, so the prediction
missed by 0.55, on the same axis the rule was aimed at.

A variant that accepted up to six patches per pass instead of one reached 5.32, at 31.2 ms
per `generate(42)` against 24.7 ms, and it was rejected: its last tenth fell to 5.54 from a
peak of 6.52, which is the profile flattening at the top that makes a lower mean worth
less. The cheaper version is the one that ships.

## Cost

`generate(L)` milliseconds, baseline then orientation then cells: L10 1.28 / 1.28 / 6.4,
L42 13.16 / 14.73 / 24.7, L60 12.39 / 13.48 / 19.0, L100 4.76 / 5.55 / 11.9. Generation
happens once per level behind the slide transition.

## The gates passed on a blank board

The first cut of this pass rebuilt the patched arrows without the `alive` flag, so nothing
was drawn: the board rendered empty. `core-loop` and `blocked-cue` both exited 0 on that
build, because both assert on game state and neither looks at the canvas. The screenshots
that caught it were four identical files where four different states should have been.

Fixed by carrying the flag through, and the harness now counts inked pixels on the canvas
and fails below 10,000. Proved both ways: the real build reads 87,603 inked pixels and
passes; a copy with the flag removed reads 0 and exits 1 with "canvas is blank".

## What would end this line of work

If the mean gain over the orientation-only build were under 0.3 while costing more than
half again the generation time, or if it bought the mean by flattening the top tenths,
cells would be done too, and the only number left that can move is the arrow count.
