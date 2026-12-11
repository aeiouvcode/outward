# The swallowed tap

Found while validating the solver against the real game: `tapArrow` returned early while an
arrow was moving or bumping, so a tap during that window was dropped with no feedback. On a
shackled arrow - whose first clear tap sets a 300 ms bump - a quick second tap was lost, and
on a phone that reads as an unresponsive control.

## Fix

One buffered input, applied when the arrow settles: `S.pending` holds a single arrow index
and its timestamp; the render loop re-issues it as soon as the arrow is neither moving nor
bumping, and discards it after 700 ms or if the arrow is gone. One tap is buffered, not a
queue, because a second tap during the same animation is a double-tap the player did not
mean.

## Measurement, taps issued against taps registered

Same harness, same level set (5 shackled, 20 mix, 100 mix), same 90 ms cadence between taps,
counting registered = arrows removed + shackles broken.

| | taps issued | registered | dropped | cleared |
|---|---|---|---|---|
| before | 247 | 90 | 157 (63.6%) | 0 of 3 |
| after | 247 | 245 | 2 (0.8%) | 2 of 3 |

Per level after: L5 56/56 registered, cleared, no misses. L20 94/94, cleared, no misses.
L100 95/97, 2 dropped, 2 misses, not cleared - the single buffer slot is occupied by an
earlier tap at that cadence, so a third tap inside one animation still falls through. That
is the remaining 0.8%.

## What it validates

With the buffer in, the solver's sequence clears L5 and L20 in the real game with zero
misses, which is the validation the shackle levels were missing. L100 still needs a cadence
the buffer can keep up with, or a deeper buffer.
