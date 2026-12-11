# Decisions, with the numbers that settled them

## Cell size is not the progression variable

Decided 2026-12-11, after the normaliser landed.

At 390px portrait the board is 361.8 px wide. Cell size is board width divided by column
count, so the column count decides it, and the column count is capped. The usable band is
about 11 to 14 px: below 11 the arrows stop reading and the blocked-arrow dash stops
surviving at 11.2 px cells, and above 14 the board cannot hold the level's content.

That band is 3 px wide for a hundred levels. Levels 30 to 100 are all 13.4 px. So cell size
cannot tell a player they are deeper into the game, and making the column count a function
of level would spend legibility on a cue the player already gets from the shape.

What does carry progression above level 30, measured: board height in rows runs 23 to 34,
arrow count runs 57 to 138, and the silhouette changes every level. Those are a spread a
player can see and feel; three pixels of grain are not.

So: progression is silhouette, board height and arrow count. Cell size stays where it is,
13.4 px at 390 for every level from 30 up. If a future pass notices that the late levels
are all the same grain, this is the answer - it was decided, not overlooked.

## The normaliser numbers behind it

Column cap 34 to 27 (10.6 to 13.4 px at L42), arrow length cap from `min(26, 10 + level/2)`
to `round(columns * 0.35)` so arrows scale with the board. Freedom held: 5.55 to 5.48 mean
legal moves per step. Cells at 390 by level, after: L1 72.4, L10 18.1, L20 14.4, L30 13.4,
L42 13.4, L60 13.4, L75 13.4, L85 13.4, L100 13.4.
