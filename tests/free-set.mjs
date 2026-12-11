// Freedom instrument for OUTWARD: how many ways forward the board offers at each
// step of a solve, and how long the longest forced chain is.
//
// Per level, straight out of the shipped generate()/applyTwist() in index.html:
//   arrows       arrows on the board
//   branch       mean number of legal moves at each step of one greedy solve
//   maxBranch    the widest single step
//   forcedShare  share of steps with exactly one legal move
//   cp           longest blocker chain (each arrow blocked by the nearest arrow on
//                its exit ray, so depth(i) = 1 + depth(blocker(i)))
//   cycle        two arrows block each other (a loop, not a chain)
//   stuck        the greedy solve could not finish the board
//
// The three synthetic boards at the top are the self-test: a chain must read
// branch 1.0 and cp 3, three independent arrows must read branch 3.0 and cp 1, and
// a ring with no legal move must read stuck. If the instrument reports those wrong
// it exits non-zero before measuring anything, so a silent pass is not possible.
//
// usage: node tests/free-set.mjs [out.json] [maxLevel]
import fs from 'node:fs';

const OUT = process.argv[2] || '/tmp/free-set.json';
const MAX = +(process.argv[3] || 100);
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const a = html.indexOf('const DX=[0,1,0,-1]');
const b = html.indexOf('// ---------- state + rendering');
if (a < 0 || b < 0 || b < a) throw new Error('could not locate the pure level code in index.html');
const {generate, applyTwist, spec, SH, DX, DY} = new Function(html.slice(a, b) + '\nreturn {generate,applyTwist,spec,SH,DX,DY};')();

function measure(G) {
  const C = G.C, R = G.R, own = Int16Array.from(G.own), alive = G.sn.map(() => true);
  const clear = i => {
    const s = G.sn[i], h = s.cells[s.cells.length - 1], d = s.dir;
    let x = h % C + DX[d], y = ((h / C) | 0) + DY[d];
    while (x >= 0 && y >= 0 && x < C && y < R) { const o = own[y * C + x]; if (o >= 0 && o !== i) return false; x += DX[d]; y += DY[d]; }
    return true;
  };
  let left = G.sn.length, gone = 0, branchSum = 0, steps = 0, forced = 0, maxBranch = 0, stuck = false;
  while (left > 0) {
    const movable = [];
    for (let i = 0; i < G.sn.length; i++) { if (!alive[i]) continue; if (gone < 3 && G.sn[i].frozen) continue; if (clear(i)) movable.push(i); }
    if (!movable.length) { stuck = true; break; }
    branchSum += movable.length; maxBranch = Math.max(maxBranch, movable.length); steps++;
    if (movable.length === 1) forced++;
    const i = movable[0]; alive[i] = false; left--; gone++; for (const c of G.sn[i].cells) own[c] = -1;
  }
  const depth = new Array(G.sn.length).fill(0);
  const blocker = i => {
    const s = G.sn[i], h = s.cells[s.cells.length - 1], d = s.dir;
    let x = h % C + DX[d], y = ((h / C) | 0) + DY[d];
    while (x >= 0 && y >= 0 && x < C && y < R) { const o = G.own[y * C + x]; if (o >= 0 && o !== i) return o; x += DX[d]; y += DY[d]; }
    return -1;
  };
  // Walk each chain iteratively. Two arrows can block each other, which is a cycle,
  // not a chain: report it rather than recursing until the stack dies.
  let cp = 0, cycle = false;
  for (let i = 0; i < G.sn.length; i++) {
    if (depth[i]) continue;
    const path = []; let cur = i, closed = false;
    while (cur >= 0 && !depth[cur]) { if (path.includes(cur)) { closed = true; break; } path.push(cur); cur = blocker(cur); }
    if (closed) { cycle = true; for (const k of path) depth[k] = -1; continue; }
    let base = cur < 0 ? 0 : depth[cur];
    for (let k = path.length - 1; k >= 0; k--) { base += 1; depth[path[k]] = base; }
  }
  for (const d of depth) if (d > cp) cp = d;
  return {arrows: G.sn.length, branch: steps ? +(branchSum / steps).toFixed(2) : 0,
    maxBranch, forcedShare: steps ? +(forced / steps).toFixed(3) : 0, cp, cycle, stuck};
}

// ---- self-test: three boards whose answers are known by construction ----
function board(C, R, cellsList) {
  const own = new Int16Array(C * R).fill(-1);
  const sn = cellsList.map((cells, i) => { for (const c of cells) own[c] = i;
    const p = cells[cells.length - 2], h = cells[cells.length - 1], d = h - p;
    return {cells, dir: d === 1 ? 1 : d === -1 ? 3 : d === C ? 2 : 0, alive: true}; });
  return {C, R, own, sn, mask: new Uint8Array(C * R).fill(1)};
}
// A chain of three: 1,1,1 legal moves, so branch 1.0 and a 3-deep blocker chain.
const chain = board(6, 1, [[0, 1], [2, 3], [4, 5]]);
// Three arrows that block nothing: 3,2,1 legal moves, so branch 2.0 and forcedShare
// 0.333 - the mean falls and the last step is always forced, whatever the board, so
// 1/steps is the floor under forcedShare rather than 0.
const apart = board(6, 3, [[0, 1], [6, 7], [12, 13]]);
// Two arrows pointing into each other: neither can ever move.
const ring = board(4, 1, [[0, 1], [3, 2]]);
const checks = [
  ['chain', chain, {branch: 1, forcedShare: 1, cp: 3, stuck: false, cycle: false}],
  ['apart', apart, {branch: 2, forcedShare: 0.333, cp: 1, stuck: false, cycle: false}],
  ['ring', ring, {stuck: true, cycle: true}],
];
let bad = [];
for (const [name, G, want] of checks) {
  const got = measure(G);
  for (const k of Object.keys(want)) if (got[k] !== want[k]) bad.push(`${name}.${k}: want ${want[k]} got ${got[k]}`);
}
if (bad.length) { console.error('SELF-TEST FAILED\n' + bad.join('\n')); process.exit(2); }

// ---- the game ----
const rows = [];
for (let L = 1; L <= MAX; L++) { const G = generate(L); applyTwist(G, L); rows.push({L, ...measure(G), shape: SH[spec(L).sh][0], cols: G.C, rows: G.R}); }
const q = (arr, p) => { const s = [...arr].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const avg = (arr, i) => +(arr.slice(i, i + 10).reduce((x, y) => x + y, 0) / 10).toFixed(2);
const col = k => rows.map(r => r[k]);
const branch = col('branch'), cp = col('cp'), forced = col('forcedShare');
const out = {
  tag: 'free-set', levels: rows.length,
  branch: {mean: +(branch.reduce((x, y) => x + y, 0) / branch.length).toFixed(2), min: Math.min(...branch), max: Math.max(...branch),
    p50: q(branch, .5), p90: q(branch, .9), byTenth: Array.from({length: 10}, (_, i) => avg(branch, i * 10))},
  cp: {mean: +(cp.reduce((x, y) => x + y, 0) / cp.length).toFixed(2), min: Math.min(...cp), max: Math.max(...cp),
    byTenth: Array.from({length: 10}, (_, i) => avg(cp, i * 10))},
  forcedShare: {mean: +(forced.reduce((x, y) => x + y, 0) / forced.length).toFixed(3),
    byTenth: Array.from({length: 10}, (_, i) => avg(forced, i * 10))},
  arrows: {min: Math.min(...col('arrows')), max: Math.max(...col('arrows')), byTenth: Array.from({length: 10}, (_, i) => avg(col('arrows'), i * 10))},
  stuck: rows.filter(r => r.stuck).map(r => r.L), cycle: rows.filter(r => r.cycle).map(r => r.L),
  rows,
};
fs.writeFileSync(OUT, JSON.stringify(out, null, 1));
console.log(JSON.stringify({selfTest: 'pass', branch: out.branch, cp: out.cp, forcedShare: out.forcedShare, arrows: out.arrows, stuck: out.stuck}, null, 1));
