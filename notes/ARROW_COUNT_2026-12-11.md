# Could the arrow count carry the difficulty profile?

Measured on 6463a19. The question was whether raising the arrow count is the number left
that can move, and whether the heart silhouette survives it.

## What the boards are

| tenth | cells | arrows | mean arrow length | board |
|---|---|---|---|---|
| 1-10 | 129 | 31.3 | 4.2 | 5x5 to 20x22 |
| 11-20 | 228.7 | 46.0 | 5.1 | 20x26 to 25x31 |
| 21-30 | 332.4 | 66.8 | 5.4 | 26x18 to 31x31 |
| 31-40 | 457.7 | 105.6 | 4.6 | 31x39 to 34x43 |
| 41-50 | 490.9 | 109.7 | 4.8 | 34x24 to 34x44 |
| 51-60 | 468.6 | 101.0 | 4.9 | 34x24 to 34x44 |
| 61-70 | 457.5 | 94.6 | 5.1 | 34x24 to 34x43 |
| 71-80 | 483.0 | 110.3 | 4.5 | 34x29 to 34x44 |
| 81-90 | 441.7 | 98.2 | 5.0 | 34x24 to 34x44 |
| 91-100 | 472.3 | 102.7 | 4.6 | 34x24 to 34x44 |

The board stops growing at 34x44 after level 30, so cells plateau near 440 to 490 and the
count plateaus near 95 to 110. The hard ceiling on count is one arrow per two cells:
329 at L42 against 178 today, 268 at L100 against 119, about 2.2x.

## What raising the count does

Each level's own cells were re-cut into k arrows, repaired until clearable, oriented by the
shipped rule, and measured. Same cells, same silhouette, only the count changes.

| level | shipped arrows | mean legal moves | re-cut arrows | mean legal moves |
|---|---|---|---|---|
| L42 | 178 | 6.97 | 282 | 13.26 |
| L60 | 163 | 7.98 | 264 | 11.37 |
| L85 | 105 | 5.88 | 157 | 10.41 |
| L100 | 119 | 6.32 | 149 | 12.22 |
| L100 | 119 | 6.32 | 179 | 13.64 |

More arrows makes the board freer, roughly double, because a short arrow's ray leaves the
mask more often and every arrow is one more way forward. The count is not the number that
carries difficulty upward; moving it moves the game the wrong way.

## What it does to the heart

The silhouette is untouched by construction - the cells are the same cells. What changes is
the grain: at cells/2 the mean arrow length is 2 cells, against 3.7 to 4.5 today. The heart
would survive as a shape and stop reading as interlocking arrows; it would be a field of
ticks. That is exactly the change measured to double the freedom, so the one direction that
preserves the identity is the one that cannot pay for itself.

## Limitation

The opposite direction, fewer and longer arrows, could not be isolated. At 0.75x and 0.5x
the re-cut boards either failed to partition or failed to clear, and where the repair pass
rescued them it pushed the count back up (L42 asked for 89 arrows, came back at 185). So
there is no clean number for that side; what is measured is that the upward direction is
worse by a factor of about two.
