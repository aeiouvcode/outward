# The blocked cue exists now, and the dial fades it to nothing

> **Superseded in part, 2026-12-15.** The dial no longer fades the blocked cue to nothing:
> it runs the whole curve and holds a 4 device px gap floor, so the cue degrades in salience
> but never in existence. See `BUMPED_DASH_2026-12-15.md`.

> **Corrected 2026-12-15.** The bumped row in the table below said "solid". A bumped
> arrow is now drawn dashed like a blocked one, and carries the weight, the darker ink and
> the disc on top of that. See `BUMPED_DASH_2026-12-15.md`.

Decided by main 2026-12-11 22:37: option 2. Blocked arrows are drawn as blocked, and the
camouflage dial fades that cue across the curve instead of moving a dash that was never the
cue. The instruction on level 1 ("Tap an arrow with a clear path") is now true: the board
draws which arrows have a clear path.

## Three states, and what each one looks like

| state | drawn as | fades? |
|---|---|---|
| free | solid ink #5B4535 | no |
| blocked | dashed rust, rust walking to ink and the gap closing to zero as camo rises | yes, to nothing at camo 1 |
| bumped (tapped while blocked) | solid, 1.6x heavier stroke, darker #3B2E22, filled disc at the tail | no |

The dial now ends the cue completely: at camo 1 the dash gap is zero and the colour is the
free arrow's own ink, so a blocked arrow is drawn exactly like a free one. That is the
"unaided read" end of the curve, and it is verified rather than assumed (see the table). The
one help that survives is the long-press guide ray, which still answers one arrow at a time.

## The reader

New instrument, `tests/cue-reader.mjs`. It reads only the canvas: no game state, no cue flag.
Per arrow it samples the centreline at half a device pixel and measures
- coverage: the fraction of the arrow's own length that is inked (a dash leaves gaps)
- width: the mean perpendicular core-ink width in device px (a heavier stroke is wider)

Truth is geometry: an arrow is blocked if another arrow sits on its exit ray. The rules are
fixed and blind to the build: coverage below 0.90 is blocked, otherwise wider than 1.30x the
frame median is bumped, otherwise free.

Self-test with known answers, run before anything is measured (all four cases pass, and the
run aborts if they do not):

| drawn | read as | coverage | width device px | mean ink rgb |
|---|---|---|---|---|
| free | free | 0.999 | 8 | (91, 69, 53) |
| blocked | blocked | 0.603 | 8 | (193, 72, 49) |
| bumped | bumped | 0.999 | 14.01 | (59, 46, 34) |
| free | free | 0.999 | 8 | (91, 69, 53) |

The fourth case is the one that matters as much as the other three: an arrow drawn solid in
ink while its geometry says blocked must read as *free*. A reader that finds a cue that was
never drawn is the failure mode that produced the two confident 1.000s in
`DASH_READER_2026-12-11.md`.

## Result, at 390x844 at device scale 3

Balanced accuracy is the mean of free-recall and blocked-recall, because the board is about
90% blocked and plain accuracy flatters a reader that always says blocked. Majority chance is
listed next to it.

| level | camo | cell css | arrows | free/blocked | coverage free | coverage blocked | dash on/off css | duty | blocked vs free contrast | balanced acc | majority chance |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 8 | 0 | 57 | 54 | 9/45 | 0.999 | 0.667 | 5.33/3.1 | 0.632 | 1.77 | 1 | 0.833 |
| 20 | 0.23 | 43.2 | 93 | 10/81 | 0.998 | 0.701 | 3.93/2.05 | 0.657 | 1.54 | 1 | 0.89 |
| 34 | 0.5 | 40.19 | 65 | 10/55 | 0.996 | 0.79 | 3.67/1.11 | 0.768 | 1.31 | 1 | 0.846 |
| 45 | 0.71 | 40.19 | 54 | 5/47 | 0.997 | 0.875 | 3.4/0.54 | 0.862 | 1.15 | 1 | 0.904 |
| 60 | 1 | 40.19 | 112 | 11/99 | 0.998 | 0.998 | 36.8/0.19 | 0.995 | 1 | 0.5 | 0.9 |
| 100 | 1 | 40.19 | 96 | 11/83 | 0.999 | 0.999 | 34.28/0.17 | 0.995 | 1 | 0.5 | 0.883 |

Reading the shape, which is the acceptance main asked for:

- camo 0: the cue is plainly there. Balanced accuracy 1.000 against a 0.833 majority baseline.
- the middle of the curve: still 1.000 at camo 0.23, 0.50 and 0.71, with the dash getting
  finer (duty 0.632 to 0.862) and the rust converging on the ink (1.77:1 to 1.15:1). The cue
  thins, it does not switch off.
- camo 1 (levels 60 and 100): balanced accuracy 0.500, exactly chance. Coverage 0.998 against
  0.998 and contrast 1.00: the blocked arrow is drawn identically to a free one. The fade
  reaches the end of its range and the read is unaided.

Duty is measured from the pixels, so it is conservative at the far end: antialiasing at the
dash ends counts as lit, which is why L45 measures a 0.54 px gap while the drawn gap is wider
and still visible in the frame.

## Three states, read by the same reader

| level | blocked | camo | three-class correct | bumped read as bumped | bumped width vs free width device px |
|---|---|---|---|---|---|
| 8 | 45 | 0 | 54/54 | free 9 / blocked 44 / bumped 1 | 13.27 vs 9.54 |
| 20 | 81 | 0.23 | 91/91 | free 10 / blocked 80 / bumped 1 | 11.93 vs 7.35 |
| 34 | 55 | 0.5 | 65/65 | free 10 / blocked 54 / bumped 1 | 10.27 vs 7.25 |
| 45 | 47 | 0.71 | 52/52 | free 5 / blocked 46 / bumped 1 | 11.03 vs 7.03 |
| 60 | 99 | 1 | 12/110 | free 11 / blocked 0 / bumped 1 | 10.53 vs 7.01 |
| 100 | 83 | 1 | 12/94 | free 11 / blocked 0 / bumped 1 | 10.55 vs 7.13 |

The bumped arrow is identified correctly at every level, including camo 1 where free and
blocked have merged. Its separation is the stroke: at L100 the bumped arrow measures 10.55
device px wide against 7.13 for a free arrow. Every other arrow in the confusion matrix is
classified by its true state except at camo 1, where 98 of 99 blocked arrows are read as free
and that is the design, not a miss.

At the 13.4 px cell the bumped tail disc is about 4.6 px across and the stroke is 2.5 css px
against 1.57 for a free arrow. Checked at 1x on the phone frames as well as at 2.5x: it reads
as heavier and darker with a dot, and it is the only arrow carrying either.

## Gates after the change

- csp-hash: script and style both match (the script hash changed, style did not).
- core-loop at 390x844@3: level 1 cleared in 7 taps, win sheet, next level, blocked tap
  (misses 1, drops 3 to 2), hint, restart inside the win window. No console errors.
- blocked-cue at L10 and L60, 390x844@3: the blocked tap registers (misses 1), the mark
  outlasts the flash and two more taps (stillRed 1 at both), and the canvas is not blank
  (64,353 inked pixels at L10, 108,628 at L60).
- the reader itself refuses to report on a blank canvas (under 10,000 inked pixels aborts the
  run) and refuses to report a clean camo-0 result if balanced accuracy is under 0.900.

## Not done here

- No deploy. Live stays at sha256 51a000ae, 37,205 B, commit 55c5b0b.
- Design items 4 (columns past 27) and 5 (palette: hearts #6E5A8C, NEW TWIST #2F6B73) are
  untouched.
- The level 1 tip gained one sentence naming the cue ("A dashed arrow has something in its
  way"). It is a per-level tip, so it is only shown where the cue is drawn at full strength.
