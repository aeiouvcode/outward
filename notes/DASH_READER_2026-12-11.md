# The dash is not a blocked cue, and the reader proved it

> **Superseded in part, 2026-12-11 22:37.** Option 2 below was chosen: blocked arrows are now
> drawn dashed and the camouflage dial fades that cue to nothing by level 60, with a third
> treatment for bumped arrows. The measurement on this page stands as the record of the build
> it was taken on, where `s.red` was the only thing wearing a dash. Current state and numbers:
> `BLOCKED_CUE_2026-12-11.md`.

Asked to measure whether a pixel-only reader can still tell free from blocked arrows at
camo 0, 0.5 and 1.0. It cannot, at any setting, because it is not looking at what we thought.

## Result

Reader: samples the canvas along each arrow's polyline, one pixel at a time, no dilation,
no game state - ink coverage per arrow, classified free at coverage 0.85 or above. Truth
comes from geometry (another arrow on the ray), not from the cue flag.

| level | camo | arrows | free | blocked | coverage free | coverage blocked | accuracy | chance |
|---|---|---|---|---|---|---|---|---|
| 8 | 0.00 | 54 | 9 | 45 | 0.998 | 0.996 | 0.167 | 0.167 |
| 34 | 0.50 | 65 | 10 | 55 | 0.994 | 0.996 | 0.154 | 0.154 |
| 60 | 1.00 | 112 | 11 | 101 | 0.996 | 0.997 | 0.098 | 0.098 |

Coverage is identical for free and blocked arrows at every camouflage setting, and the
reader scores exactly chance. Two false starts before this one are worth recording: the
first used a 3x3 dilation that bridged the dashes, and the second read the transparent
canvas background as ink, which made every pixel "ink". Both produced a confident 1.000
that meant nothing. The third one measured the real rendering.

## Why

`s.red` is not the blocked state. It is set when the player taps a blocked arrow, and it
persists for the rest of the level. So the dashed stroke marks "you have bumped this",
not "this is blocked now". A board at rest draws every arrow solid in the same ink: there
is no on-screen distinction between a free arrow and a blocked one until the player has
already made the mistake.

## What that means for the camouflage dial

The dial as built changes the appearance of bumped arrows only, which are rare, so it is a
small effect on a cue that was never the read. The read the game actually asks for is
tracing rays by eye with no help at all - which is a harder and purer game than the one the
critic described. Two options, and they are a design decision rather than a bug fix:
1. Keep it as it is - no cue, pure mental tracing - and treat the dash as the mistake
   marker it already is. Then the camouflage dial is dead weight and should come out.
2. Draw blocked arrows as blocked, and use the camouflage dial to fade that cue out across
   the curve. Then the dial has something to dial.
