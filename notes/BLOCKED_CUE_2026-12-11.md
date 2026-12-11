# The blocked arrow carries a shape cue - 2026-12-11

The critic's finding: a blocked arrow was signalled by hue alone. Red against a
normal arrow's brown is 1.77:1, and under deuteranopia it collapses to 1.15:1, so a
red-green colour-blind player could not see a blocked arrow at all.

## The cue

A blocked arrow is drawn with a dashed stroke and a stop bar at its head. Red stays,
as reinforcement. The shape is the signal.

Measured at the size it ships at, not at level 1: level 42, 34 columns, cell 11.2 CSS
px, 178 arrows, board 380.8 px wide, real touch on a blocked arrow. Dash 3.3 px, gap
2.6 px.

Accepted on the same frame in three renders - colour, greyscale, deuteranopia
approximation (Vienot matrix on gamma-encoded values, so approximate):
`/downloads/cue-three-panels.png`. In all three the blocked arrow is the only dashed
arrow on the board. At 11.2 px the gap is what makes it legible; a thinner dash would
have failed here, which is why the cell size was the test.

## It outlasts the flash

`S.red` is set on the blocked tap and cleared only when the board reloads, so the mark
persists while the player keeps working. Verified after two further successful taps:
`stillRed: 1`, and the arrow is still dashed in the frame
(`/downloads/cue-persist-check.png`). The flash and the bump stay transient; the shape
does not.

When `prefers-reduced-motion` lands, the dash is the cue that survives it: the setting
should remove the bump and the flash and keep the shape, not the other way round.

Because the mark already holds for the whole level, that is not a degraded mode. It is
the same game with less movement: every state a player needs to read - blocked, shackled,
frozen, hinted, lives lost - is still on the board, and nothing that matters is carried
by an animation. Reduced motion should be stated and shipped in those terms.

## One related finding, lower severity

Under the deuteranopia approximation the plum hearts read as dark blue - the same
family as the hint badge. Lives and hints stop being separable by hue for that player,
but a drop and a numbered badge still differ in shape and in the presence of a digit,
which is not true of two identical arrows told apart only by colour. Recorded as its
own, lesser case rather than folded into the blocked-arrow failure.
