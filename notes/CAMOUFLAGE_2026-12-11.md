# Camouflage as a per-level dial

> **Superseded in part, 2026-12-11 22:37.** The dash table below is the dash as it was applied
> to *bumped* arrows, which was never the blocked cue, and "the distinction never disappears" is
> no longer true: the dial now closes the gap to zero and walks the rust all the way to the ink,
> so at camo 1 a blocked arrow is drawn exactly like a free one. Measured curve:
> `BLOCKED_CUE_2026-12-11.md`.

## What a free and a blocked arrow looked like before the dial

Measured at 13.4 px cells, the size the live build serves from level 30 up (not 10.6 - that
was the pre-normaliser build):

| | value |
|---|---|
| stroke width | 1.88 px |
| blocked dash | 4.02 px on, 2.95 px off |
| blocked colour | #C0462F, 4.27:1 against the paper |
| free colour | #5B4535, 7.56:1 against the paper |
| blocked against free | 1.77:1 |

At L42 about 45 of 111 arrows are blocked at any moment, so nearly half the board is drawn
in that dash. The distinction that carries the whole game is a 4 px dash on a 1.9 px stroke,
and 1.77:1 between the two colours.

## The dial

`camo()` runs 0 at level 8 to 1 at level 60 and does two things together: the dash tightens
and the rust moves toward the ink. The distinction never disappears - a blocked arrow is
always dashed - but late levels have to be read rather than scanned.

| level | camo | dash on / off | blocked colour | vs paper | vs a free arrow |
|---|---|---|---|---|---|
| 10 | 0.04 | 3.95 / 2.88 px | #BD462F | 4.35:1 | 1.73:1 |
| 42 | 0.65 | 2.79 / 1.72 px | #924632 | 5.64:1 | 1.33:1 |
| 60 | 1.00 | 2.14 / 1.07 px | #794533 | 6.54:1 | 1.16:1 |
| 100 | 1.00 | 2.14 / 1.07 px | #794533 | 6.54:1 | 1.16:1 |

Contrast against the paper rises as the colour darkens, so the late levels are not less
legible as shapes - they are less distinguishable from each other, which is the point.

Gates after the change: csp-hash match on script and style, core-loop exit 0, blocked-cue
exit 0 at L10 and at L60, frames written for both.
