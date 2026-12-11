# Gates that could not fail

A gate is only worth its exit code if it has been shown to fail on the thing it is meant
to catch. Six times in one day, a check in this fleet passed on a broken artifact. The
pattern is worth naming, because every one of them looked green.

| # | the check | why it could not fail | what caught it |
|---|---|---|---|
| 1 | a gate that reads game state, not output | asserted on `__outward` state, never on the canvas | a board that rendered nothing passed `core-loop` and `blocked-cue` at 12:04 |
| 2 | a regex that lost its backslashes | the pattern still matched something plausible | the matched text was wrong on inspection |
| 3 | a test that waited for the happy path | only asserted after success, so a failure timed out as a pass | a second run with the failure forced |
| 4 | a metric box that straddled two surfaces | measured the boundary between them and reported it as one surface | the number moved when the box moved |
| 5 | a revert that ran before the commit | the tree was clean, so the revert had nothing to prove | the diff after the fact |
| 6 | a canvas nobody looked at | no pixel was ever read | four screenshots of four different states came back byte-identical |

Items 2 to 5 are recorded from the fleet's account, not from my own evidence; I have not
seen those artifacts. Item 1 and item 6 are the same failure seen twice from my side, and
I verified both.

## What the canvas case looked like

The free-set cell pass rebuilt patched arrows without their `alive` flag. `draw()` skips
arrows that are not alive, so the level rendered as an empty page under a correct title,
hearts and buttons. `tests/core-loop.mjs` exited 0. `tests/blocked-cue.mjs` exited 0. Both
read `__outward` state, which was entirely correct; nothing was wrong except the pixels.

What caught it was not a test. `blocked-cue` writes four screenshots for four states, and
all four came back with the same md5. Four different states cannot produce four identical
files, and that was the only signal in the run.

## The fix, and the rule

`blocked-cue.mjs` now counts inked pixels on the canvas before anything else and exits 1
below 10,000. It was proved both ways rather than asserted: the shipped build reads 87,603
inked pixels and passes, and a copy with the flag stripped reads 0 and exits 1 with
"canvas is blank: only 0 inked pixels at level 42".

The rule: for every gate, say what broken artifact it has been shown to reject. If there
is no such artifact, the gate is a green light with no bulb. A self-test on synthetic
input counts, because it exercises the instrument on cases whose right answers are known
in advance, which is how `tests/free-set.mjs` caught three wrong expectations of mine
before it measured a single level.
