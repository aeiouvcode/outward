// Can the wasted-tap rule charge the MISTAKE and not the board?
//
// The board sometimes forces a wasted tap: there are 8.30 turns per level on which every free
// arrow frees nothing, so no choice avoids one. Charging those is charging the board.
//
// The fix: a free tap that frees nothing is only charged when some OTHER free arrow would have
// freed something at that moment - i.e. when the player had a choice and made the wrong one.
//
// The test is three players:
//   perfect - always takes the free arrow that frees the most
//   good    - reads three times in four, takes the obvious move the fourth
//   sloppy  - takes the longest free arrow, the obvious move, every time
// and the requirements: a perfect player is never charged and never loses; the three separate.
// usage: node tests/waste-rule.mjs
import fs from 'node:fs';
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const a = html.indexOf('const DX=[0,1,0,-1]'), b = html.indexOf('// ---------- state + rendering');
const {generate, applyTwist, PL, DX, DY} = new Function(html.slice(a, b) + '\nreturn {generate,applyTwist,PL,DX,DY};')();

let seed = 12345;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

function play(G, choose, rule, allowance) {
  const sn = G.sn.map(s => ({cells: s.cells.slice(), dir: s.dir, shackle: !!s.shackle, frozen: !!s.frozen, alive: true}));
  const own = Int16Array.from(G.own);
  const blocked = i => { const s = sn[i], h = s.cells[s.cells.length - 1], d = s.dir;
    let x = h % G.C + DX[d], y = ((h / G.C) | 0) + DY[d];
    while (x >= 0 && y >= 0 && x < G.C && y < G.R) { const o = own[y * G.C + x]; if (o >= 0 && o !== i) return true; x += DX[d]; y += DY[d]; }
    return false; };
  const exposure = i => { let n = 0;
    for (let j = 0; j < sn.length; j++) { if (j === i || !sn[j].alive) continue;
      const s = sn[j], h = s.cells[s.cells.length - 1], d = s.dir;
      let x = h % G.C + DX[d], y = ((h / G.C) | 0) + DY[d];
      while (x >= 0 && y >= 0 && x < G.C && y < G.R) { const o = own[y * G.C + x]; if (o >= 0 && o !== j) { if (o === i) n++; break; } x += DX[d]; y += DY[d]; } }
    return n; };
  let charges = 0, gone = 0, taps = 0, guard = 0;
  while (sn.some(s => s.alive) && guard++ < 4000) {
    const free = [];
    for (let i = 0; i < sn.length; i++) { if (!sn[i].alive || sn[i].frozen) continue; if (blocked(i)) continue;
      const s = sn[i], h = s.cells[s.cells.length - 1], d = s.dir;
      let x = h % G.C + DX[d], y = ((h / G.C) | 0) + DY[d], run = 0;
      while (x >= 0 && y >= 0 && x < G.C && y < G.R) { const o = own[y * G.C + x]; if (o >= 0 && o !== i) break; x += DX[d]; y += DY[d]; run++; }
      free.push({i, cells: s.cells.length, run, e: exposure(i)}); }
    if (!free.length) { if (sn.some(s => s.alive && s.frozen)) { sn.forEach(s => { if (s.frozen) s.frozen = false; }); continue; } break; }
    const pick = choose(free);
    // the rule
    if (pick.e === 0) {
      const alternativeExists = free.some(f => f.i !== pick.i && f.e > 0);
      if (rule === 'charge-board') charges++;
      else if (rule === 'charge-mistake' && alternativeExists) charges++;
    }
    if (charges > allowance) return {charges, lost: true, taps};
    const s = sn[pick.i]; taps++;
    if (s.shackle) { s.shackle = false; continue; }
    s.alive = false; gone++;
    for (const c of s.cells) own[c] = -1;
    if (gone >= 3) sn.forEach(q => { if (q.frozen) q.frozen = false; });
  }
  return {charges, lost: false, taps};
}

// Profiles are named by what they measurably do, not by how they feel: the old names ("good",
// "sloppy") asserted a property the profile did not have and then did the reasoning for the
// reader. errs-N means N taps in a hundred take the longest free arrow instead of the one that
// frees most.
const errs = n => f => (rnd() >= n / 100 ? f.slice().sort((p, q) => q.e - p.e || q.cells - p.cells)[0]
                                         : f.slice().sort((p, q) => q.cells - p.cells)[0]);
const players = {errs_0: errs(0), errs_25: errs(25), errs_100: errs(100)};
const realAllowance = L => (L % 20 === 15 ? 2 : L < 10 ? 3 : L < 30 ? 4 : 5);
console.log('charge-mistake, swept by how often the player takes the obvious move instead of the best:');
for (const [label, allow] of [['3 drops flat', () => 3], ['5 drops flat', () => 5], ['the game\'s own ramp', realAllowance]]) {
  const out = [];
  for (const p of [0, 1, 2, 5, 10, 25, 100]) {
    const fn = errs(p);
    let lost = 0;
    for (let L = 1; L <= 100; L++) {
      const G = generate(PL[L - 1] || L); applyTwist(G, L);
      if (play(G, fn, 'charge-mistake', allow(L)).lost) lost++;
    }
    out.push(`errs ${p}%: ${lost}`);
  }
  console.log(`  ${label.padEnd(20)} ${out.join('  ')}`);
}
console.log('');
for (const rule of ['charge-board', 'charge-mistake']) {
  console.log(`rule: ${rule}`);
  for (const [name, fn] of Object.entries(players)) {
    let charges = 0, lost = 0;
    for (let L = 1; L <= 100; L++) {
      const G = generate(PL[L - 1] || L); applyTwist(G, L);
      const r = play(G, fn, rule, 3);
      charges += r.charges; if (r.lost) lost++;
    }
    console.log(`  ${name.padEnd(8)} charges per level ${(charges / 100).toFixed(2)}   levels lost ${lost} of 100`);
  }
}
