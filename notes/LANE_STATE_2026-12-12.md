# Arrows web track: state at 2026-12-12

## What is live

`https://aeiouvcode.github.io/outward/` serves commit `4abcc72`, verified byte for byte from the
served URL rather than from the deploy lane's report:

| file | bytes | sha256 |
|---|---|---|
| index.html | 40,680 | caa8ae6d024c84ce87d3cfe1f849c6952d9dbfff5e871f02088824831c477242 |
| sw.js | 1,627 | 0cd1af327547ba5ba26a36a87e81e5ebd538f249a35b57d2c71e791a7843b9eb |
| pwa.js | 472 | c1284e8dea4ff5d3f1bd856eb3791bf8e1746d58bbf27579147bf74756315429 |
| manifest.webmanifest | 681 | 709d3d225b41720748158570d1ea21dd000c8722b02205ae6c0e5b9d06d68b4e |
| icon-192.png | 3,564 | 1d1e335141aa231ac5a9b8ad098afa445d79b1aaf1e40192c76537b488396887 |
| icon-512.png | 7,606 | 6cc95755e75384683730f566c9c4744bf4a864f2ba734300646be333e6acd11e |
| icon-512-maskable.png | 6,292 | 44eb824162a49426971179b91f89b5bae2b7051bc1e4fc0fb3f74ca1e9e67d96 |
| icon-180.png | 3,336 | 1b8631f87677d376d666d21e342141ad678462e61cd4606d2191798331308ccd |

The game is installable and works offline. The service worker is NETWORK FIRST for the page, so a
new build always lands on the next load; icons and manifest are cache-first; the cache is
versioned and old caches are deleted on activate. `index.html` is precached at install, so the
first visit leaves a usable offline copy - before that fix a first-time visitor who installed the
app and went offline got nothing. The worker takes control from the next navigation, which is
invisible to the player.

The gate is `tests/pwa-gate.mjs`: eight named assertions in one session on a fresh profile,
including that the cached copy is the last build loaded and never an older one.

## The Godot directory is a fossil

`/outward/godot/` serves an export only: `index.wasm` 43.7 MB, `index.pck` 228 KB, `index.js`.
Inside the pack the scripts are compiled bytecode (`board_logic.gdc`, `main.gdc`); there is no
readable source.

**The source does not exist anywhere on this machine, and by the repository's own record it never
did.** Checked: every branch and the full history (`git log --all --diff-filter=AD`) contain no
`.gd`, `.tscn`, `project.godot` or `export_presets.cfg` ever added or deleted; `godot/` has been
touched by four commits and every one of them adds or updates export artifacts only; no bundle in
the workspace carries a project; there is no `.gd` file under the home directory.

It is also orphaned: nothing on the served site and nothing in the repository links to it (zero
occurrences of "godot" in `index.html` and on the served page).

And it is a different level series, not an older copy of this one: at Pixel 6 portrait its Level 2
is about nineteen columns wide with twenty-odd arrows, where the web's Level 2 is eight columns
and thirteen arrows. Same visual language - cream ground, ink, rust blocked arrow, the same HUD
wording, three drops - different progression.

Conclusion: `/outward/godot/` is unrecoverable from here. It should be removed rather than left
serving code nobody can read, change or rebuild, but removal is a change to a live artifact in the
user's hands and waits for him. Nothing was deleted.

## The fail-state thread: closed

The question was whether this game can express a mistake. It cannot, and the measurements say why.

- A tap budget of minimum (arrows plus shackles) plus any margin never binds: every strategy -
  longest, most-central, largest-run and highest-exposure - spends exactly the minimum on 100 of
  100 levels, 79.45 mean. A free tap removes exactly one arrow and every arrow must leave, so the
  only taps above the minimum are blocked ones, which the drop counter already charges.
- A wasted-tap rule (charge for a free tap that frees nothing) charges the board rather than the
  mistake: there are 8.30 turns per level on which every free arrow frees nothing, on 100 of 100
  levels, rising from 5.50 in L1-10 to 10.00 in L91-100. Under the forgiving tuning (first wasted
  tap free) a player who always takes the highest-exposure free arrow still takes 7.30 charged
  drops and loses on 90 of 100 levels.
- 29.1 percent of the free arrows available at the start of a level free nothing (3.25 of 11.18).

Both rule variants are built and unshipped on branches `decoy-rule` (sharp) and
`decoy-rule-forgiving`. The critic rejected the rule and closed the thread.

### The one fix that works: charge the mistake, not the board

A free tap that frees nothing is charged ONLY when some other free arrow would have freed something
at that moment. On the turns where every free arrow frees nothing, no choice avoids it, so the tap
is free. Built on branch `waste-fair`, unshipped, measured with `tests/waste-rule.mjs`.

**Levels a perfect player loses: 95 of 100 before, 0 of 100 after.** (The earlier figure of 90 of
100 came from a different accounting - it counted five or more wasted taps as a loss where this
instrument counts four - so the two agree in direction and differ only in the threshold.)

Three players, one instrument, 100 levels, charges per level and levels lost:

| player | charge the board | charge the mistake |
|---|---|---|
| perfect (always the arrow that frees most) | 3.93 / 95 lost | 0.00 / 0 lost |
| good (errs on a quarter of taps) | 3.97 / 98 lost | 3.82 / 91 lost |
| sloppy (always the longest free arrow) | 3.98 / 99 lost | 3.96 / 99 lost |

Under the new rule the loss rate tracks how often the player errs rather than how often the board
forces a dead tap. Levels lost out of 100, by how often the player takes the obvious move instead
of the one that frees most, at three allowances:

| errs on | 3 drops flat | 5 drops flat | the game's own ramp |
|---|---|---|---|
| 0% | 0 | 0 | 0 |
| 1% | 0 | 0 | 0 |
| 2% | 2 | 0 | 0 |
| 5% | 31 | 7 | 4 |
| 10% | 57 | 26 | 34 |
| 25% | 89 | 73 | 83 |
| 100% | 99 | 97 | 99 |

The game had been ramping the allowance 3 / 4 / 5 by level. It is now five everywhere, two on the
thin twist, so the one-in-twenty player loses 7 of 100 rather than 31.

**Named defect, worth more than the rule it was found under: a profile name that asserts a property
the profile does not have.** The three test players were called perfect, good and sloppy; the one
called "good" erred on a quarter of its taps and lost 91 of 100 levels. The name did the reasoning
- it read as "a good player" and the numbers stopped being looked at. They are now errs_0,
errs_25, errs_100, named for what they measurably do. Same class as a fixture whose labels claim
three distinct states and measure one: the label has to be a measurement, not an intention.

**The one direction with upside**, recorded as a design question and not a generator one: a
different game needs a mechanic that can put an obstacle back, or a move that changes the board
rather than only clearing it. Nothing in this ruleset can, so depth has to be bought by changing
the game, not by retuning the boards.

## The decoy criterion: retired

The critic retired the registered decoy criterion (penalty >= 5 and spread >= 5 at a decision,
level mean penalty >= 1.5, and the spread-2.6-with-penalty-1.0 rejection). The retirement does not
change the 8.4.

What stands as the characterisation of this board set: mean obvious-choice penalty 0.90 by longest
arrow, 1.32 by most central, 0.98 by reading order; best-vs-worst spread mean 1.86; p50 of one
blocked arrow out of about forty in every definition. Half the time the wrong answer costs one
arrow, which is the precise form of the finding: not a puzzle with an easy answer, a puzzle whose
answer is barely distinguishable from a wrong one.

Five cuts of generator work are recorded in `notes/` and in the git log. The architectural one -
seeding the heavy arrow and its attackers into the mask before the partition instead of planting
them on a finished board - moved the registered number for the first time, 0/1/2 to 4/3/5 of 100.
That is the evidence that the post-pass shape was wrong, and it is the useful residue.

## The CSP trust boundary

The page's policy was hash-only: `script-src 'sha256-...'`, no `'self'`. A service worker cannot be
registered under that, so the PWA required `'self'` in `script-src` and `img-src`, plus
`manifest-src 'self'` and `worker-src 'self'`. The inline script and style are untouched and their
hashes still match.

**What that means, in the words the record should keep: the trust boundary moved from the hash
list to the origin.** With hash-only, only the exact scripts that were hashed could run, so a
modified file on the origin still would not execute. With `'self'` added, any same-origin script
executes. In this case that is acceptable, because the origin is the project's own GitHub Pages
repository and controlling it already means controlling the game - the hash list was never
protecting against that. But it is a real reduction in defence, and it was deliberate rather than
discovered later.

## Standing rule for any future rule change

If a rule ever ships that changes scoring, leave `outward2` untouched on disk, write new-rule
scores to a new key, and let the UI label the old ones as a legacy set. Silently wiping a player's
record is worse than showing it as an older set.

## Branches

- `main` - live, `4abcc72`
- `pwa` - merged to main via the deploy lane
- `decoy-rule`, `decoy-rule-forgiving` - rule prototypes, unshipped, kept for the record
- `fix/stale-sheet-race-dec10` - older, unrelated
