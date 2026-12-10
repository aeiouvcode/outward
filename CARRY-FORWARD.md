# Carry-forward requirements

## Delayed UI callbacks must stay bound to the board generation

`fix/stale-sheet-race-dec10` (live line, on top of 43a5957) binds the win sheet, the lose
sheet, the heart pop and the level-1 auto-hint to a load generation (`S.gen`), and adds a
precondition in `win()`: it refuses to run unless the current board actually cleared
(`moves > 0` and every arrow gone), logging a console error instead.

Why it matters: before the fix a restart inside the 758-1850 ms win-sheet window showed
"Clean clear / 0 arrows, not one wasted tap" on a fresh board and wrote a 3-star record
for a level never played. Saved progress is the thing the owner is least willing to see
wrong.

**Required for the private V4 line (`candidate/v4`, branch `experiment/heldout-seed-stability-nov21`
at ef7fcf4 and anything built on it):** V4 already binds its delayed win/loss callbacks
(64f5682) and feedback timers (e58d3df) to `loadSeq`. That is the same mechanism, so V4
must keep it, must add the cleared-board precondition from `win()`, and must be checked
with the harness here before it ever replaces the live build. If V4 is rebased onto the
live line, do not drop either the generation guard or the precondition; if it is not
rebased, port both.

**Do not** re-introduce a bare `setTimeout(win, ...)` or `setTimeout(() => $("lose")...)`
anywhere: those are the exact shapes that caused this.

Regression check: `node tests/stale-callback-race.mjs /tmp/race.json <tag>` (see
tests/README.md). It must pass on every change to `index.html`.

## CSP script hash is derived from exact script text

`tests/csp-hash.mjs` computes and can rewrite the hash. A human pasting it by hand is a
silent-blank-page failure class; run the tool instead.
