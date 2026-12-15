# The bumped arrow keeps its dash now

**The cue in one paragraph.** The board's cue now makes one claim at every level: whether an arrow
can be tapped is carried by the dash, and whether it has been tried is carried by the weight, the
ink and the tail disc. Neither channel is ever turned off. As the camouflage dial rises the dash
shortens and its gaps narrow and the ink walks toward the free ink, so the cue loses salience across
the hundred levels - but it never loses existence: a 4 device px gap floor holds at the top of the
curve and the history marks do not fade at all. What was wrong before was not the dial but the
model: one string per arrow made "tried" and "stuck" the same axis, so a bumped arrow lost its dash
and read as free, and a bumped arrow that later came free kept the dash and read as stuck. Two axes
fix both directions. The four units below got there, each with the probe that measured it.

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

**The hierarchy, decided 2026-12-15 (main): the dash is the state cue and the disc and the ink are
the memory marks. The dial degrades the cue's salience, never its existence.** What you tried is
memory and never fades; what is blocked is information the dial is allowed to make you work for,
but it is never withheld outright.

That decision replaced an earlier one. Until 2026-12-15 the dial was capped at 0.85 so that "the
hardest level still has about 1.4 device px of gap", and `blockedDash()` returned null below a
third of a css pixel of gap, so the cue could end completely. Measured on the rendered page at
412x915 dpr 2.625 (`tests/dash-gap.mjs`), the cap did not deliver its own floor: the rendered gap
was 1.17 device px by level 53, the dial had stopped moving there, and 48 of the 100 levels shared
one cue state. At that gap a coverage reader is at chance (blocked recall 13%, balanced accuracy
0.53) and the eye sees a dotted texture rather than a dash.

## The dial keeps moving and the gap keeps a floor

- `camo()` runs the whole curve, `(S.L-8)/92`, so it reaches 1.00 at level 100 instead of
  saturating at 0.85 by level 53. The dash shortens and the ink walks toward free ink across the
  full game, so levels 53-100 are no longer one cue state.
- `MIN_GAP` is 4 device px instead of 2, so the gap floor survives anti-aliasing at the top of the
  dial. `blockedDash()` no longer returns null: the cue's existence is not on the dial.
- `freeLift()` divides by the dial's full range instead of the old 0.85 cap.

Measured after, same viewport and instrument:

| level | camo | rendered gap, before | rendered gap, after | blocked coverage, before -> after | blocked read as blocked, before -> after |
|---|---|---|---|---|---|
| 8 | 0.00 | 7.04 px | 7.04 px | 0.656 -> 0.656 | 100% -> 100% |
| 34 | 0.28 | 3.06 px | 4.93 px | 0.798 -> 0.796 | 100% -> 100% |
| 45 | 0.40 | 1.50 px | 3.69 px | 0.873 -> 0.842 | 93% -> 100% |
| 53 | 0.49 | 1.17 px | 3.00 px | 0.911 -> 0.806 | 13% -> 100% |
| 60 | 0.57 | 1.17 px | 3.00 px | 0.909 -> 0.809 | 11% -> 100% |
| 100 | 1.00 | 1.22 px | 3.01 px | 0.910 -> 0.785 | 11% -> 100% |

Balanced accuracy of the coverage read across the curve: 1.00 / 1.00 / 0.84 / 0.53 / 0.56 / 0.46
before, and 1.00 / 1.00 / 0.97 / 0.97 / 1.00 / 0.93 after. The 3-class score moves from 25/92,
16/55 and 25/122 to 90/92, 54/55 and 119/122, because a tried and stuck arrow now reads as blocked
by coverage and a tried and free arrow reads as free.

One instrument note, because it cost a wrong number first: the coverage reader under-reports narrow
gaps. It marks ink by distance from paper with a fixed threshold, and the anti-aliased fringe of a
narrow gap counts as ink, so at the old cap it read 0.38 device px where the paper-relative reader
in `tests/dash-gap.mjs` reads 1.17. Neither is the geometric gap (2.0 device px there). Use
`tests/dash-gap.mjs` to argue about floors and `tests/cue-reader.mjs` to argue about reads.

## The colour keeps walking too: MIX_MAX 0.60 -> 1.00, and what falsifies it

The ink walks from #C0462F toward the free ink #5B4535 as camo rises, capped at MIX_MAX. With the
dial now running the whole curve, the old cap at 0.60 meant the colour stopped moving at camo 0.60
(level 63) and levels 63-100 shared one colour while the dash kept shortening.

Two hypotheses were stated before measuring, because "did the ink move" is the null test and
separates neither:

- **H1** the colour can walk the whole curve and the cue stays readable, because the dash carries
  the distinction once the colour has nothing left to say;
- **H2** the cap is doing real work by keeping the ink above a legibility floor, and walking it
  all the way makes a blocked arrow indistinguishable from a free one.

`tests/ink-walk.mjs` measures, per level: the build's own blocked ink (`window.__ink`), its WCAG
contrast against free ink and against paper, the rendered core ink of blocked and free arrows, and
whether the dash alone still separates blocked from free.

| level | camo | ink, MIX 0.60 | vs free | vs paper | ink, MIX 1.00 | vs free | vs paper | dash separates |
|---|---|---|---|---|---|---|---|---|
| 8 | 0.00 | #c0462f | 1.77 | 4.27 | #c0462f | 1.77 | 4.27 | 100% |
| 34 | 0.28 | #a34631 | 1.48 | 5.10 | #a34631 | 1.48 | 5.10 | 100% |
| 53 | 0.49 | #8f4632 | 1.32 | 5.74 | #8f4632 | 1.32 | 5.74 | 100% |
| 63 | 0.60 | #844533 | 1.23 | 6.16 | #844533 | 1.23 | 6.16 | 100% |
| 80 | 0.78 | #834533 | 1.22 | 6.19 | #714534 | 1.11 | 6.81 | 100% |
| 100 | 1.00 | #834533 | 1.22 | 6.19 | #5b4535 | 1.00 | 7.56 | 100% |

**H2 is falsified in its stated form.** There is no legibility floor at risk: as the ink walks it
gets *more* legible against the paper, 4.27:1 to 7.56:1, and the dash separates blocked from free
at 100% at every level in both builds. **H1 holds.** At the top of the curve the blocked ink is
exactly the free ink and the only signal left is the dash - which is what "degrade the cue's
salience, never its existence" asks for.

What the cap was actually doing, and what is lost with it: colour *redundancy*. At MIX 0.60 a
blocked arrow says "blocked" twice, in colour and in dash; at MIX 1.00 it says it once, in dash.
That is a real trade and it is recorded here rather than argued away. It is not a legibility
floor, so it did not survive as the reason to keep the cap.

Read at the top with the colour converged: balanced accuracy 0.93 at level 100, blocked arrows read
as blocked 106 of 106, 3-class 119 of 122 - unchanged from the capped build. The frames in
`/downloads/outward-zoom-L100-mix100.png` (all one ink, dash carrying the difference) and
`/downloads/outward-zoom-L100-blocked.png` (capped, colour carrying part of it) are the same crop
of the same arrow.
