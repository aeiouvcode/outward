// Level-structure measurement for OUTWARD: does the generated curve build, or
// does it flatten? Runs the shipped generate()/applyTwist() straight out of
// index.html (the inline script is an IIFE, so the functions are lifted from its
// text rather than reached through window). Per level 1..100:
//   arrows   - how many arrows the board has
//   minTaps  - arrows + shackles (one tap each, one more per shackle)
//   branch   - mean number of legal moves at each step of one greedy solve
//   shape    - which silhouette the level draws, and its board size
// usage: node tests/level-shape.mjs [out.json]
import fs from 'node:fs';

const OUT = process.argv[2] || '/tmp/level-shape.json';
const html = fs.readFileSync('index.html', 'utf8');
const a = html.indexOf('const DX=[0,1,0,-1]');
const b = html.indexOf('// ---------- state + rendering');
if (a < 0 || b < 0 || b < a) throw new Error('could not locate the pure level code in index.html');
const {generate, applyTwist, spec, SH, DX, DY} = new Function(html.slice(a, b) + '\nreturn {generate,applyTwist,spec,SH,DX,DY};')();

const rows = [];
for (let L = 1; L <= 100; L++) {
  const G = generate(L); applyTwist(G, L);
  const C = G.C, R = G.R, own = Int16Array.from(G.own), alive = G.sn.map(() => true);
  const clear = i => {
    const s = G.sn[i], h = s.cells[s.cells.length - 1], d = s.dir;
    let x = h % C + DX[d], y = ((h / C) | 0) + DY[d];
    while (x >= 0 && y >= 0 && x < C && y < R) { const o = own[y * C + x]; if (o >= 0 && o !== i) return false; x += DX[d]; y += DY[d]; }
    return true;
  };
  let left = G.sn.length, gone = 0, branchSum = 0, steps = 0, maxBranch = 0, stuck = false;
  while (left > 0) {
    const movable = [];
    for (let i = 0; i < G.sn.length; i++) { if (!alive[i]) continue; if (gone < 3 && G.sn[i].frozen) continue; if (clear(i)) movable.push(i); }
    if (!movable.length) { stuck = true; break; }
    branchSum += movable.length; maxBranch = Math.max(maxBranch, movable.length); steps++;
    const i = movable[0]; alive[i] = false; left--; gone++; for (const cc of G.sn[i].cells) own[cc] = -1;
  }
  const shackles = G.sn.filter(s => s.shackle).length, frozen = G.sn.filter(s => s.frozen).length;
  rows.push({L, arrows: G.sn.length, minTaps: G.sn.length + shackles, shackles, frozen,
    branch: steps ? +(branchSum / steps).toFixed(2) : 0, maxBranch, stuck,
    shape: SH[spec(L).sh][0], cols: C, rows: R,
    lens: G.sn.map(s => s.cells.length).sort((x, y) => x - y).join(',')});
}

const arrows = rows.map(r => r.arrows), taps = rows.map(r => r.minTaps), branch = rows.map(r => r.branch);
const q = (arr, p) => { const s = [...arr].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const avg = (arr, i) => +(arr.slice(i, i + 10).reduce((x, y) => x + y, 0) / 10).toFixed(2);
const out = {
  tag: 'level-shape', levels: rows.length, stuck: rows.filter(r => r.stuck).map(r => r.L),
  arrows: {min: Math.min(...arrows), max: Math.max(...arrows), byTenth: Array.from({length: 10}, (_, i) => avg(arrows, i * 10))},
  minTaps: {min: Math.min(...taps), max: Math.max(...taps), byTenth: Array.from({length: 10}, (_, i) => avg(taps, i * 10))},
  branch: {mean: +(branch.reduce((x, y) => x + y, 0) / branch.length).toFixed(2), min: Math.min(...branch), max: Math.max(...branch),
    p50: q(branch, .5), p90: q(branch, .9), byTenth: Array.from({length: 10}, (_, i) => avg(branch, i * 10))},
  distinct: {shapes: [...new Set(rows.map(r => r.shape))], boardDims: [...new Set(rows.map(r => r.cols + 'x' + r.rows))],
    arrowLengthSignatures: [...new Set(rows.map(r => r.arrows + '|' + r.lens))].length},
  rows
};
fs.writeFileSync(OUT, JSON.stringify(out, null, 1));
console.log(JSON.stringify({arrows: out.arrows, minTaps: out.minTaps, branch: out.branch, distinct: out.distinct, stuck: out.stuck, L1: rows[0]}, null, 1));
