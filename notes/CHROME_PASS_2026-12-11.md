# Chrome and legibility pass, 2026-12-11

Live build 07ce74a (index.html unchanged since 3ac2beb). Harness: tests/chrome-audit.mjs,
phone viewports 390x844 @2 and 412x915 @2.625, idle canvas floor 0 changed pixels.
Measured before -> after, same harness, same viewports:

- Instruction line (#tip): 4.89:1 -> 7.56:1 against paper (body ink). It was the only grey
  text on a screen of brown ink and it is the whole onboarding.
- Hint badge: white on rust 5.05:1 -> white on #2F6F9B 5.43:1, so the error red is no
  longer carrying two meanings (blocked arrow red, hint count red).
- Footer controls: no labels -> "grid" and "hints" inside the 56px circles. Footer height
  unchanged at 66px, board unchanged at 362px (390 viewport) / 384px (412), document height
  equals viewport, so nothing reflowed or grew.
- Grid toggle: dots at 16% ink -> 38% ink with a 1.2px floor radius. Canvas delta with the
  overlay on: L1 2,756 px (0.53%) -> 2,226 px (0.43%) but at 2.4x the ink, L30 4,982 px
  (0.50%) -> 8,788 px (0.88%). Idle floor 0 px, so any delta is the overlay alone. The
  control now visibly answers the tap; before, at phone cell sizes the dots were under a
  pixel and the toggle read as dead.
- Glyph contrast was never the problem (8.31:1); the 1.7px stroke at 56px is what read
  faint, which is why the fix is the word, not the colour.

Also: the style block is CSP-hashed as well as the script. Editing CSS without recomputing
it silently disables the whole stylesheet - the audit caught exactly that (board 151px,
document height 2,097px, all computed colours transparent). tests/csp-hash.mjs now covers
both blocks and exits non-zero when either is stale.

Unchanged: mechanic, level design, board size, layout, script behaviour (race harness
re-run after the change).
