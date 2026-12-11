# Next version: the order, then the decoys

State at handoff: live and head are 48c27c2, index.html 39,261 B sha256 2cd24784, served at
https://aeiouvcode.github.io/outward/ and gated against the served bytes (hash confirmed at
23:03:07 before any gate ran; core-loop, blocked-cue at L60 and cue-reader at L8/L45/L60 all
agree with the local run on the same commit). Critic re-grade of that build: 8.2 headline,
read legibility 8.8, level curve 7.8, binding axis the level curve.

## 1. Sort the levels, do not regenerate

Within each tenth, order the existing levels by arrow count. Measured on the shipped set:
mean step-to-step arrow jump falls 34.7 to 14.9, and each tenth becomes a ramp (L21-30 goes
from 55 70 70 119 123 75 49 87 64 118 to 49 55 64 70 70 75 87 118 119 123).

It creates a sawtooth at every tenth boundary - L50 is 150 arrows, L51 is 48 - and the largest
step jump rises from 92 to 108. Proposed fix, awaiting main's word: a tent rather than ten
ramps, ascending to the cap at L52 and descending after it, so the longest boards are played
while the cue is strong and the boards shorten as the cue disappears. Still a permutation, so
no regeneration and no solver run invalidated.

The permutation is computed; regenerating it is one pass over the measured arrow counts.

## 2. Decoys at depth one only

A free arrow that looks most available - nearest, longest run, or most central - is the one
that frees the fewest. Depth one. NO two-step traps: one step of lookahead is worth 9.1 to
12.8 percent of blocked arrows per step and two steps is 0.1 to 0.7 worse, so a two-step trap
punishes thinking that does not pay.

## 3. One table, one grade

Per tenth and per level: arrows, cell css, branch, critical path, per-level exposure spread as
its own column, solver, cue reader (coverage rule and gap rule). The critic grades two
questions separately: does a level contain a free arrow whose greedy choice costs exposure,
and does exposure spread widen with level number rather than arrow count rising.

## Facts an instrument reader needs

- The cue: blocked arrows dashed, gap closing to zero and rust walking to ink as camo rises,
  camo capped at 0.85 (level 53). Free arrows carry a 1.20x stroke at camo 0 fading to 1.00x
  at the cap. Bumped arrows are solid, 1.80x, #3B2E22, with a filled tail disc and never fade.
- The bump mark is carried by weight (measured 10.55 vs 7.13 device px at L100), colour and the
  disc. The reader measures weight; colour and disc are unmeasured but redundant.
- The cue reader's two rules bracket the cue and never disagree about direction: specificity
  1.000 at every level, so neither rule ever calls a blocked arrow free. Coverage is right where
  the gap is wide (1.000 through camo 0.71) and blind at the cap (0.500); the gap rule is right
  at the cap (0.917, 0.909, 0.773) and noisier in the middle. The gap rule's misses are thin
  gaps whose every pixel clears the ink threshold of 60 - the fix is a stricter threshold for
  gap detection only, which is an instrument change with no build change.
- Generation is untouched by any of the rendering work, so every solver run stays valid until
  the decoys land.

## Built: the level order is a permutation, not a regeneration

Applied in index.html as `PL`, a 100-entry table mapping level number to the board that level
now loads. `generate`, `applyTwist` and `spec` are byte-identical to the live build, so every
board keeps its cells, its arrows and its solver result; only the number that reaches it
changed. Twists stay on the level number, so the twist schedule is where the player expects it.

Read out of the page for all 100 levels at 390x844@3 (`tests/level-order.mjs`, which loads each
level and reports what actually renders):

| measure | value |
|---|---|
| largest step-to-step change | 15 arrows, L2->L3 (13 to 28) |
| mean step-to-step change | 3.11 arrows |
| peak | L45, 161 arrows, camo 0.712 |
| band floor | L58, 59 and 60 all 48 arrows |
| back half | 48 to 89, rising |
| L100 | 89 arrows at camo 0.850 |
| console errors | 0 |

The 15 at L2->L3 is the floor, not a compromise: 13 and 28 are consecutive counts in the set,
so any ordering that puts 13 anywhere but last costs 15. Every other step in the game is 14 or
under, and the descent lands on the ramp's first value so L58 and L59 are the same board size.

Tenth means: 29.5 / 60.3 / 98.5 / 120.7 / 137.6 / 75.8 / 51.8 / 63.6 / 72.7 / 82.5.

## Gates on the built order

- csp-hash: script and style both match.
- core-loop at 390x844@3: level 1 cleared in 7 taps, win sheet, next level, blocked tap, hint,
  restart inside the win window. No console errors.
- blocked-cue at L10 (41 arrows) and L60 (48 arrows, the band floor): blocked tap registers, the
  mark outlives the flash and two more taps, no console errors.
- cue-reader at L8, L45 and L60: self-test passes; coverage balanced accuracy 1.000 at L8,
  0.963 at L45 (the 161-arrow peak, misses all on the blocked side, the known sensitivity limit
  at thin gaps) and 0.500 at the cap where the gap rule reads 0.917. Three-state separation
  holds: 35/35 at L8, 148/159 at L45.

## Final shape: trough 55, ending 124, max jump 16

The 70-110 band is not reachable from these counts. Every point of trough height is paid for
with a mid-game step, because the ascent, the descent and the back half all need the same
mid-range boards. Measured, band floor against the largest step in the game:

| band floor | band | back half mean | L100 | max jump | where |
|---|---|---|---|---|---|
| 48 | 48-118 | 76.6 | 118 | 15 | L2->L3 (13 to 28) |
| 52 | 52-122 | 81.4 | 121 | 15 | L2->L3 |
| 55 | 55-125 | 84.8 | 124 | 16 | L36->L37 (96 to 112) |
| 58 | 58-128 | 87.6 | 128 | 23 | L37->L38 (83 to 106) |
| 60 | 60-130 | 89.2 | 129 | 23 | L38->L39 |
| 62 | 62-132 | 90.3 | 132 | 31 | L40->L41 |
| 65 | 65-135 | 91.3 | 132 | 32 | L40->L41 |
| 70 | 70-140 | 96.7 | 140 | 72 | L43->L44 (78 to 150) |

Shipped: floor 55, band 55-125, back half mean 84.8 rising to 124 at L100, largest step 16.
One arrow above the floor of 15 buys 19 more arrows at the trough and 35 more at the end.
A floor of 70 would put a 72-arrow wall at L43->L44, which is the defect the sort existed to
remove. A back-half mean of two-thirds of the peak (107) is not reachable either: the highest
mean at any tolerable step is 91, at floor 65, and that costs a 32-arrow step.

Read out of the page for all 100 levels (`tests/level-order.mjs`): peak L45 161 at camo 0.712,
trough L58 and L59 both 55 at camo 0.850, L100 124, no console errors. Tenth means 29.5 / 48.3 /
58.5 / 96.4 / 138.7 / 76.5 / 65.2 / 74.9 / 90.2 / 114.8.
