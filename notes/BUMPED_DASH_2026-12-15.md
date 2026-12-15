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
