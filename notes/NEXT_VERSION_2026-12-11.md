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
