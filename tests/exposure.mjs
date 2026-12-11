// Exposure structure: for every level, what tapping each free arrow actually buys.
//
// exposure(i) = how many arrows become free if i leaves now (each arrow's nearest blocker on
// its exit ray). The game's skill is one step of lookahead, so the question a decoy has to
// answer is whether the arrow that LOOKS most available is the one that frees the fewest.
//
// "Looks most available" is measured three ways, because the critic named three:
//   longest  - the free arrow with the most cells
//   central  - the free arrow whose head is closest to the middle of the board
//   largest  - the free arrow with the largest clear run to the edge
//
// Reported per level: free count, exposure max/min/mean/spread, and whether a decoy exists
// (the obvious arrow's exposure is below the best available by a real margin).
// usage: node tests/exposure.mjs [out.json]
import fs from 'node:fs';
const OUT = process.argv[2] || '/tmp/exposure.json';
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const a = html.indexOf('const DX=[0,1,0,-1]');
const b = html.indexOf('// ---------- state + rendering');
if (a < 0 || b < 0) throw new Error('could not locate the pure level code');
const src = html.slice(a, b);
const {generate, applyTwist, spec, SH, DX, DY, PL} = new Function(src + '\nreturn {generate,applyTwist,spec,SH,DX,DY,PL};')();

// self-test, answers known by construction.
// Two arrows in a row pointing east: the first is blocked by the second, so tapping the
// second frees exactly one arrow and tapping the first frees none. Expected [0, 1].
const T = {C: 6, R: 1, mask: new Uint8Array(6).fill(1), own: new Int16Array(6).fill(-1),
  sn: [{cells: [0], dir: 1, alive: true}, {cells: [1], dir: 1, alive: true}]};
T.sn.forEach((s, i) => s.cells.forEach(c => T.own[c] = i));
// Three in a row: only the last frees anything, and it frees one. Expected [0, 0, 1].
const T3 = {C: 6, R: 1, mask: new Uint8Array(6).fill(1), own: new Int16Array(6).fill(-1),
  sn: [{cells: [0], dir: 1, alive: true}, {cells: [1], dir: 1, alive: true}, {cells: [2], dir: 1, alive: true}]};
T3.sn.forEach((s, i) => s.cells.forEach(c => T3.own[c] = i));
// What tapping i buys: the arrows whose nearest blocker on their exit ray IS i. Counting
// arrows that are merely free after the removal would count ones that were already free.
function exposure(G, i) {
  let n = 0;
  for (let j = 0; j < G.sn.length; j++) {
    if (j === i || !G.sn[j].alive) continue;
    const q = G.sn[j], h = q.cells[q.cells.length - 1], d = q.dir;
    let x = h % G.C + DX[d], y = ((h / G.C) | 0) + DY[d];
    while (x >= 0 && y >= 0 && x < G.C && y < G.R) {
      const o = G.own[y * G.C + x];
      if (o >= 0 && o !== j) { if (o === i) n++; break; }
      x += DX[d]; y += DY[d];
    }
  }
  return n;
}
{
  const got = [exposure(T, 0), exposure(T, 1)];
  if (got[0] !== 0 || got[1] !== 1) throw new Error(`self-test failed: two-arrow exposures ${got} expected 0,1`);
  const got3 = [exposure(T3, 0), exposure(T3, 1), exposure(T3, 2)];
  if (got3[0] !== 0 || got3[1] !== 1 || got3[2] !== 1) throw new Error(`self-test failed: three-arrow exposures ${got3} expected 0,1,1`);
}
const rows = [];
for (let L = 1; L <= 100; L++) {
  const G = generate(PL[L - 1] || L); applyTwist(G, L);
  const free = [];
  for (let i = 0; i < G.sn.length; i++) {
    const s = G.sn[i]; if (s.frozen || s.shackle) continue;
    const h = s.cells[s.cells.length - 1], d = s.dir;
    let x = h % G.C + DX[d], y = ((h / G.C) | 0) + DY[d], run = 0, clear = true;
    while (x >= 0 && y >= 0 && x < G.C && y < G.R) { const o = G.own[y * G.C + x]; if (o >= 0 && o !== i) { clear = false; break; } x += DX[d]; y += DY[d]; run++; }
    if (!clear) continue;
    free.push({i, cells: s.cells.length, run, dist: Math.hypot((h % G.C) + .5 - G.C / 2, ((h / G.C) | 0) + .5 - G.R / 2), exp: exposure(G, i)});
  }
  if (!free.length) { rows.push({L, arrows: G.sn.length, free: 0}); continue; }
  const exps = free.map(f => f.exp);
  const mx = Math.max(...exps), mn = Math.min(...exps);
  const pick = k => free.slice().sort((p, q) => q[k] - p[k])[0];
  const longest = pick('cells'), central = free.slice().sort((p, q) => p.dist - q.dist)[0], largest = pick('run');
  rows.push({L, arrows: G.sn.length, free: free.length, expMax: mx, expMin: mn, expMean: +(exps.reduce((x, y) => x + y, 0) / exps.length).toFixed(2), spread: mx - mn,
    longestExp: longest.exp, centralExp: central.exp, largestExp: largest.exp,
    decoyLongest: mx > 0 && longest.exp < mx, decoyCentral: mx > 0 && central.exp < mx, decoyLargest: mx > 0 && largest.exp < mx});
}
const t = (lo, hi) => { const s = rows.filter(r => r.L >= lo && r.L <= hi && r.free); const m = k => s.reduce((n, r) => n + r[k], 0) / Math.max(1, s.length);
  return {levels: s.length, free: +m('free').toFixed(1), expMean: +m('expMean').toFixed(2), spread: +m('spread').toFixed(2),
    decoyLongest: +(s.filter(r => r.decoyLongest).length / Math.max(1, s.length)).toFixed(2),
    decoyCentral: +(s.filter(r => r.decoyCentral).length / Math.max(1, s.length)).toFixed(2),
    decoyLargest: +(s.filter(r => r.decoyLargest).length / Math.max(1, s.length)).toFixed(2)}; };
const tenths = []; for (let k = 0; k < 10; k++) tenths.push({tenth: `${k * 10 + 1}-${(k + 1) * 10}`, ...t(k * 10 + 1, (k + 1) * 10)});
const res = {rows, tenths};
fs.writeFileSync(OUT, JSON.stringify(res, null, 1));
console.log('tenth    levels  free  expMean  spread  decoy(longest)  decoy(central)  decoy(largest)');
for (const x of tenths) console.log(`${x.tenth.padEnd(8)} ${String(x.levels).padStart(6)} ${String(x.free).padStart(5)} ${String(x.expMean).padStart(8)} ${String(x.spread).padStart(7)} ${String(x.decoyLongest).padStart(15)} ${String(x.decoyCentral).padStart(15)} ${String(x.decoyLargest).padStart(14)}`);
const anyDecoy = rows.filter(r => r.free && (r.decoyLongest || r.decoyCentral || r.decoyLargest)).length;
console.log(`levels with a decoy under at least one definition: ${anyDecoy} of 100`);
