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
(1.0 dB): the reward is still the fuller of the two by 0.4-1.4 dB. Matched on
A-weighted loudness, not peak - the bump's peak is 8 dB above the whoosh's while its
perceived level is level with it.

Open, not decided here: full-band (good speakers, no high-pass) the bump now reads
1.7-3.7 dB above the whoosh, which is the reverse of the intended hierarchy. The
thud's body is what carries it. Lifting the reward to fix that is a gain change on
the cue every level plays, so it is not in this pass.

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
- visually confirmed on the hint frame: violet drops, teal badge, teal highlight on
  the board (`/downloads/outward-run-390x844-L1-hint.png`)

## Verification

- `node tests/tap-feel.mjs` - tables above
- `node tests/chrome-audit.mjs` - hearts 5.06:1 at both viewports, grid delta and
  docH unchanged from the chrome pass
- `node tests/stale-callback-race.mjs` - pass, 5 cases, 0 console errors
- `node tests/csp-hash.mjs --write` after both edits (style and script)
