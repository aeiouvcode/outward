# The level-curve normaliser, rebuilt from the property

Target given: 13 to 14 px cells at 390px portrait on L42, with the freedom measure held
where the shipped curve puts it (5.55 mean legal moves per step). Measured on the deployed
build, then on this one, same harnesses.

## What changed

Two numbers in `spec()`, which is where a level's board comes from:

- the column cap, 34 to 27. At 390px the board is 361.8 px wide, so 27 columns is 13.4 px
  a cell, where 34 columns was 10.6.
- the arrow length cap, from `min(26, 10 + level/2)` to `round(columns * 0.35)`. On a
  smaller board the arrows have to scale with it or the board fills with stubs; this keeps
  the mean arrow length at 3.8 cells, which is what it was on the 34-column board.

## Cells at 390px, before and after

| level | before: cols x rows | before px | after: cols x rows | after px |
|---|---|---|---|---|
| 1 | 5x5 | 72.4 | 5x5 | 72.4 |
| 10 | 20x22 | 18.1 | 20x22 | 18.1 |
| 20 | 25x26 | 14.4 | 25x26 | 14.4 |
| 30 | 31x31 | 11.6 | 27x27 | 13.4 |
| 42 | 34x34 | 10.6 | 27x27 | 13.4 |
| 60 | 34x32 | 10.6 | 27x26 | 13.4 |
| 75 | 34x29 | 10.6 | 27x23 | 13.4 |
| 85 | 34x34 | 10.6 | 27x27 | 13.4 |
| 100 | 34x43 | 10.6 | 27x34 | 13.4 |

## Freedom, held

Mean legal moves per step 5.55 before, 5.48 after, a difference of 0.07. By tenth, before
2.75 / 4.48 / 4.81 / 6.64 / 5.78 / 6.21 / 6.26 / 6.52 / 5.88 / 6.20, after 3.34 / 5.41 /
6.01 / 6.02 / 5.01 / 5.59 / 5.47 / 5.67 / 6.19 / 6.05. The profile still rises from the
first tenth to the last, 3.34 to 6.05. Longest blocker chain 10.35 to 10.27. Forced share
0.102 to 0.095. No unclearable boards, no blocking loops.

Arrow counts fall with the board: L42 178 to 111, L60 163 to 112, L100 119 to 96, at the
same mean length. Both harnesses agree on 5.48.

## The thing the table shows that the target did not ask for

Cell size is constant at 13.4 px from level 30 to level 100, because it is set by the
column count and the column count is capped. Raising the cap buys cells and costs
legibility; lowering it does the reverse. On a 390px phone the usable band is roughly 11 to
14 px, so cell size cannot be the thing that tells a player they are deeper into the game.

Above level 30 the progression that does exist is in board shape and arrow count: rows run
23 to 34 and arrows run 57 to 138 across the last seventy levels, which is a real spread,
but two levels with the same silhouette and the same row count are indistinguishable on
sight except for the number in the corner. If cell size is to become a progression
variable, the column count has to be a function of level and the board has to grow with it,
which at 390px means giving up the 13 px floor somewhere in the range. That is a design
decision, not a normaliser.
