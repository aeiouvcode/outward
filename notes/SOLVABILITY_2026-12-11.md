# Is "no dead ends" a measurement or a theorem?

Both corrections, in one place.

## The live build

The deploy note of 13:18 records aef4fac, 37,190 B, sha256 b268d9b5. That was true when it
was written. The site now serves 37,205 B, sha256 51a000ae - the normaliser build, 55c5b0b.
So the normaliser was deployed after that note and the note is stale, not wrong. Read the
served bytes, not the note, when the two disagree.

## Re-blocking happens, so the rule set does not forbid dead ends

The claim made against this lane was that freedom is monotone non-decreasing - every tap
removes an arrow and frees its cells, so a dead end cannot exist at any size. Checked
against the generator: it is false. Removing an arrow frees its cells, and a ray that
stopped at that arrow now extends further and can hit a different arrow. Arrows go from
clear to blocked. Measured over 40 random play-throughs per level, counting arrows that
were clear and became blocked after a removal: L5 1,960, L10 1,080, L20 3,400, L42 3,840,
L100 3,480. Dead ends in the same runs: 0.

So the 20,000-play-through result stands as a measurement - 100 of 100 levels cleared, 200
random orders each, random share 1.000 - and it is not a restatement of the rules. What is
true is the weaker statement: re-blocking is constant, dead ends never occurred in 20,000
orders, and a dead end remains possible in principle because the rule set does not exclude
it.

## What that does to the stakes argument

Nothing about the ruling changes: total taps are fixed at arrows plus shackles, order
changes neither the count nor the risk, and the only variable is how many blocked taps a
player makes. But the sentence "a dead end is impossible" should not go in the record,
because the code says otherwise.
