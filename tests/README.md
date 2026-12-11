# Tests for the live build

`index.html` is a single file with no build step. Two checks must pass on every change
to it, and both are cheap:

1. `node tests/csp-hash.mjs` - the inline-script CSP hash must match the exact script
   text. A mismatch blanks the page with no visible error, so run
   `node tests/csp-hash.mjs --write` after any script edit and then re-check.
2. `node tests/stale-callback-race.mjs /tmp/race.json <tag>` - real touch input through
   Chrome DevTools at Pixel 6 portrait metrics (412x915 css @ DPR 2.625). Five cases:
   restart during the win delay, normal clear, level-1 auto-hint after a restart,
   the scheduled win-sheet window per level, and blocked-tap feedback. It exits
   non-zero when an expectation fails, so it can gate a deploy.

See notes/CANARY_STALE_SHEET_2026-12-10.md for the canary these cases came from, and
CARRY-FORWARD.md for the requirement that the private V4 line keeps the same guard.

`node tests/free-set.mjs /tmp/free-set.json` is the freedom instrument: per level it
reports the mean number of legal moves at each step of a solve, the share of steps with
exactly one legal move, the longest blocker chain, and any board whose solve stalls or
whose arrows block each other in a loop. It runs three synthetic boards first whose
answers are known by construction (a three-arrow chain must read 1.0, three free arrows
2.0, two arrows pointing into each other must read stuck), and exits non-zero if they
come back wrong, so a silent pass is not possible.
