# Godot parity: the four items, with the values to copy

Measured on the deployed web build (https://aeiouvcode.github.io/outward/, 2026-12-11).
The Godot build at /outward/godot/ is a September snapshot that plays the same boards - a
solve order taken from the web generator clears its level 1 cell for cell - but differs in
presentation. These are the four differences, with exact values.

## 1. Hearts off blue

Web: `.hearts path{fill:#6E5A8C}` - a muted plum. Empty hearts: `.hearts .lost path{fill:#E2D5C1}`.
Heart shape: viewBox 0 0 24 24, path `M12 2.5C9.2 6.6 5.5 10.6 5.5 14.6a6.5 6.5 0 0 0 13 0c0-4-3.7-8-6.5-12.1z`.
Godot today: blue drops (#4E9FE0 family). Contrast of the plum against the paper #F3EBDD
is 5.06:1, which is why it moved.

## 2. Stars

Web: 24x24 star, filled #5B4535 with a #5B4535 stroke when earned, and fill none with a
#D9C9B3 stroke at width 2 when not. Three stars for a clean clear, two for one heart lost,
one for two. The Godot build has no stars at all.

## 3. Blocked-arrow dash cue

Web: a blocked arrow is drawn dashed in #C0462F for the rest of the level - dash length
`max(3, cell*0.3)`, gap `max(2.6, cell*0.22)`. At 13.4 px cells that is a 4.0 px dash and a
2.9 px gap. It survives greyscale and a deuteranopia approximation, and it persists after
further successful taps, which is the point: a flash would not.

## 4. Instruction wording

Web, by level: L1 "Tap an arrow with a clear path. It slides out along its own line."
L2 "Blocked arrows cost a heart. Hold an arrow to see its path." L3 "Everything
interlocks. Find the ones that are free first." Twist levels use their own tip text.
The Godot build still says "tap a line with a clear path - a blocked tap costs a drop" and
"hold a line to see its way out", from before the wording pass.

## Why this is written here and not applied

The Godot project source is not in this repository. `godot/` holds the export only -
index.pck, index.wasm, index.html - and the pack contains a single compiled script,
res://main.gd, with no readable GDScript. The source lives with the Godot track's own
agent, and this lane's standing instruction is not to edit `godot/`.

So this is a handoff, not a change. Whoever holds the Godot project applies these four
values; the check is the same frames this lane shot at 390x844@3 - title, level 1 board,
a cleared arrow, level 2 - plus a star row on a clear and a dashed blocked arrow.
