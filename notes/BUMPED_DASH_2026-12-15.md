# The bumped arrow keeps its dash now

The board defines three arrow states. The caption teaches two: solid means the path is clear,
dashed means something is in the way. The third state, bumped (tapped while blocked), was drawn
solid, so the first blocked tap deleted the only on-screen cue that the arrow was still blocked.
It read as a free arrow in heavier ink, and the player could not tell "clear" from "you already
tried this and it is still stuck".

## What changed

One token, in `drawSnake`:

```js
const dsh=st==="free"?null:blockedDash();   // was: st==="blocked"?blockedDash():null
```

Blocked and bumped now share the blocked dash; bumped adds what it always had - 1.8x stroke,
`#3B2E22` ink, the filled tail disc - so it is a third state that reads as a third state. The
comment above the cue was corrected to match, and `tests/csp-hash.mjs --write` rewrote the
inline-script hash (a hand edit there blanks the page silently).

The bumped state still never fades, and it still does not clear when its blocker leaves: a
bumped arrow stays marked for the rest of the level. That is the design, not a defect.

## Measured, level 8 (camo 0), 412x915 at dpr 2.625, real touch input

`tests/bump-dash.mjs` taps a real blocked arrow, taps it twice more, and reads the canvas.
Interior segments only, so the tail disc and the head triangle stay out of the dash numbers.

| | before | after |
|---|---|---|
| interior ink coverage | 1.000 | 0.639 |
| gaps in the stroke | 0 | 9 (widest 9.54 device px) |
| stroke width vs board median (7.00) | 13.07 = 1.87x | 12.97 = 1.85x |
| core ink rgb | (59,46,34) | (59,46,34) |
| tail ink density (free tail 0.303) | 0.984 | 0.984 |
| drops charged, tap 1 / 2 / 3 | 1 / 0 / 1 | 1 / 0 / 1 |

The probe fails on the two dash checks before the fix and passes all eight after it. The
charging rule was already right and stays right: one blocked tap costs one drop, a second tap
inside the cooldown costs nothing, a tap after the cooldown costs one more.

Screenshots: `/downloads/outward-zoom-before.png` and `/downloads/outward-zoom-after.png` are the
same arrow, same crop, after the first blocked tap. Before, it is a solid dark line with a plain
disc. After, it is a dashed dark line with a disc.

## Consequence for the cue reader

`tests/cue-reader.mjs` classifies by coverage first, so at level 8 its 3-class matrix moves from
35/35 to 34/35: the bumped arrow now reads as *blocked* (coverage 0.639), where before it read as
*bumped* by weight alone. That is the player-facing read the caption teaches - dashed means do not
tap - and it is the intended result of the fix. The reader's rules were left alone: they are
fixed and blind to the build, and bending them to a rendering change is how the two confident
1.000s in `DASH_READER_2026-12-11.md` happened. The third state is carried by weight, ink and the
disc, and `tests/bump-dash.mjs` measures those directly.

**Do not "fix" the 34/35 by editing the reader.** An instrument adjusted to agree with the build
is no longer an instrument. 34/35 with the reason written down is the correct reading of this
build; a reader bent to score 35/35 would be measuring its own rules instead of the pixels. If a
future change genuinely wants a three-state read, the rule to add is "heavier than the board
median wins over coverage", and it needs its own known-answer case in the self-test before it is
used on a board - not an edit made to move a number up.

## Gates

- `node tests/csp-hash.mjs` - script and style hashes match
- `node tests/stale-callback-race.mjs` - 5/5 cases pass (race, control, hint, window, blocked)
- `node tests/core-loop.mjs` - full loop passes, no console errors
- `node tests/bump-dash.mjs` - 8/8 checks pass (was 6/8)

## The other half: a bumped arrow that becomes free

Gating the dash on reachability fixed one direction of the mistake and exposed the other. The
old code derived one string per arrow, `s.red ? "bumped" : blocked ? "blocked" : "free"`, so
"tried" and "stuck" were the same axis: the bumped arrow wore whatever the bumped state said and
nothing about whether its path was clear. With the dash gated on not-free, a bumped arrow whose
blocker later left kept the blocked dash and read as stuck while it was tappable.

Reachability and history are two axes. The dash says whether the path is clear right now; the
weight, the ink and the disc say the player already tried it. `drawSnake` takes `tried` as its own
flag, `draw()` computes `st` from `blockerOf` alone, and colour, weight and disc come from `s.red`:

| arrow | drawn as | reads as |
|---|---|---|
| free | solid ink | clear |
| blocked | dashed rust, faded by the camo dial | stuck |
| tried and still blocked | dashed, #3B2E22, 1.8x, tail disc | stuck, and you already tried it |
| tried and now free | solid, #3B2E22, 1.8x, tail disc | clear, and you already tried it |

`tests/bump-reach.mjs` is the probe: it finds an arrow blocked by exactly one arrow that can
leave, taps the blocked one, then clears its blocker with a legal tap, and reads both states.

| | before | after |
|---|---|---|
| tried, still blocked: coverage / gaps | 0.630 / 3 | 0.630 / 3 |
| tried, now free: coverage / gaps | 0.630 / 3 (still dashed) | 1.000 / 0 |
| tried, now free: stroke width | 12.00 | 12.42 (board median 7) |
| tried, now free: core ink | (59,46,34) | (59,46,34) |
| tried, now free: tail disc | 0.984 | 0.984 |
| drops charged | 1 | 1 |

The probe fails its "a bumped arrow that has become free is NOT drawn dashed" check before the
change and passes 6/6 after it. `tests/bump-dash.mjs` still passes 8/8, so the still-blocked case
is unchanged. `tests/cue-reader.mjs` stays at 3-class 34/35 for the reason above: a tried and
stuck arrow reads as blocked by coverage, which is what the player should see.

At the top of the dial `blockedDash()` returns null, so a stuck arrow is drawn solid - the
unaided-read end of the curve - and tried-and-stuck and tried-and-free differ only by the disc and
the ink.

**This is deliberate, decided 2026-12-15 (main), and it is not a defect to be rediscovered.** The
camo dial exists so that high camo withholds information; a bumped arrow keeping its dash there
would be the dial failing at the one thing it does. The hierarchy is: the dash is the state cue and
it is allowed to fade, the disc and the ink are the memory marks and they never do - what you tried
is memory, what is blocked is information the board is allowed to withhold.
