# Audio hierarchy + hearts hue - 2026-12-11

Two changes, staged locally, not deployed.

## 1. Cues measured through a phone speaker (400 Hz high-pass)

Method: `tests/tap-feel.mjs` re-instantiates the shipped `Snd` node graphs into an
`OfflineAudioContext` and renders each cue twice - once through the shipped chain,
once with a 400 Hz high-pass inserted (a stand-in for a phone speaker that cannot
reproduce the 150 -> 60 Hz thud). Loudness is A-weighted RMS over the render, from a
4096-point DFT of the loudest window with the analytic A-weighting curve applied per
bin. Not a capture of the live context.

### Before (80 ms offset, no mid-band content in the bump)

| cue | band | peak (FS) | A-weighted (dBFS) | audible length |
|---|---|---|---|---|
| whoosh | full | 0.0249 | -54.9 | 119 ms |
| bump | full | 0.1337 | -52.3 | 132 ms |
| whoosh | 400 Hz HP | 0.0263 | -52.4 | 100.7 ms |
| bump | 400 Hz HP | 0.0216 | **-71.4** | 30.9 ms |

The bump is a 150 -> 60 Hz sweep. High-passed it loses 19 dB and all but 31 ms: on a
phone speaker the mistake was near-silent, while the reward survived untouched.

### After (offset 0, 430 -> 300 Hz knock added to the bump)

| cue | band | peak (FS) | A-weighted (dBFS) | audible length | onset |
|---|---|---|---|---|---|
| whoosh | full | ~0.026 | -54.8 / -55.8 / -56.8 (3 runs) | 115 ms | 47.3 ms |
| bump | full | 0.0654 | -53.1 | 134 ms | 8.6 ms |
| whoosh | 400 Hz HP | ~0.026 | -53.5 / -53.5 / -54.5 (3 runs) | 119 ms | 43.7 ms |
| bump | 400 Hz HP | 0.0310 | -54.9 | 65 ms | 10.5 ms |

Band-limited the two cues now sit within the whoosh's own run-to-run spread
(1.0 dB). Matched on A-weighted loudness, not peak: band-limited the peaks are 0.0310
against 0.0263, 1.4 dB apart, while the perceived levels are level. (An earlier
version of this note said 8 dB in the same breath as those two peaks; 8 dB is the
full-band peak difference, 0.0654 against ~0.026, and the two bands are not
interchangeable.)

At this point full-band the bump read 1.7-3.7 dB above the whoosh - the reverse of
the intended hierarchy - because the thud's body is what carries it there.

### Whoosh lifted 3.5 dB (gain 0.2 -> 0.3), bump's body untouched

| cue | band | A-weighted (dBFS), 3 runs | peak (FS) |
|---|---|---|---|
| whoosh | full | -50.8 / -51.3 / -52.3 | 0.033-0.051 |
| bump | full | -53.1 | 0.0654 |
| whoosh | 400 Hz HP | -50.9 / -49.8 / -52.4 | 0.032-0.034 |
| bump | 400 Hz HP | -54.9 | 0.0310 |

The reward is now above the mistake in both bands: 0.8-2.3 dB full-band, 2.5-5.1 dB
band-limited. The bump keeps its higher full-band peak, so the body that makes it a
thud is still there; the hierarchy moved by lifting the reward, not by trimming the
failure. The whoosh varies more run to run than the bump (1.5 dB spread against 0.0),
which is the noise buffer and the random 250 Hz component.

### The 80 ms offset

`Snd.bump()` scheduled at `currentTime + .08` while the board's bump animation starts
on the tap frame. The offset is now zero: bump onset 8.6 ms (was 87.5 ms), so the
cost lands on the same frame as the animation. The knock gives the cue a fast attack
that survives a small speaker.

## 2. Hearts off blue

Blue carried three meanings: lives (drops), the hint badge, the hint highlight.
Lives moved, hints stayed, because the badge must match the highlight.

`.hearts path` fill `#4E9FE0` -> `#6E5A8C` (plum).

- hearts vs paper: **5.06:1** measured in the audit against the live computed
  background (2.45:1 for the old fill, same formula, #F4EDE1)
- hint badge 5.43:1 and glyphs 8.31:1 unchanged
- visually confirmed on the hint frame (`/downloads/outward-run-390x844-L1-hint.png`):
  violet drops, and the badge and the highlight both blue and clearly apart from them

The two hint blues are the same hue family, not one value: badge `#2F6F9B` (white
11px count on it, 5.43:1), board highlight `#3F93D6` (thick stroke on cream). The
badge is the darker of the two because white text has to sit on it. An earlier
version of this note called both "teal"; the highlight is a mid blue, and the claim
that they match is a claim about hue family, not about identical hex.

## Verification

- `node tests/tap-feel.mjs` - tables above
- `node tests/chrome-audit.mjs` - hearts 5.06:1 at both viewports, grid delta and
  docH unchanged from the chrome pass
- `node tests/stale-callback-race.mjs` - pass, 5 cases, 0 console errors
- `node tests/csp-hash.mjs --write` after both edits (style and script)

## 3. Stars off the error red

Red was doing two jobs: a blocked arrow on the board and the three stars on the
win card - the reward a player most wants to see, in the colour that means you lost
something. The stars are now `#5B4535`, the sheet's own ink, the same brown as the
heading, the caption and the Next level button, so the card reads as one object and
no new hue is introduced.

Accepted on two frames side by side, same viewport, same session, both real touch
(`/downloads/outward-colour-audit-blocked-vs-win.png`): red appears on the blocked
arrow and nowhere on the win card.

What each colour is allowed to mean:

| colour | meaning |
|---|---|
| `#5B4535` ink | arrows, sheet text, CTA, stars - the material and the voice |
| `#C0462F` red | a blocked arrow, nothing else |
| `#A8742A` ochre | a shackled arrow |
| `#3F93D6` blue | the hint highlight; badge `#2F6F9B` is the same signal darker for white text |
| `#7FAECB` pale blue | a frozen arrow (a state, not a count) |
| `#6E5A8C` plum | lives |
| `#D9C9B3` / `#B9A68F` | empty star outline, lost heart - both mean "absent" |
