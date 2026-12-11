// Solvability of the generated puzzles, measured rather than assumed.
//
// The bar, declared before the run: all 100 shipped levels must clear under at least one
// legal order of taps, and each must also clear under the naive order (first legal move
// available), because that is what the generator's own repair loop guarantees. Any level
// that fails both is an unsolvable puzzle - a generator defect - and the number that fails
// is the size of the defect.
//
// Rules modelled from the game, not from a summary of it: an arrow is tappable when its
// exit ray hits nothing; a frozen arrow ignores taps until three arrows have left; a
// shackled arrow's first clear tap only breaks the shackle. A blocked tap is never part of
// a solution and is not modelled.
//
// usage: node tests/solver.mjs [out.json] [trials]
import fs from 'node:fs';
const OUT = process.argv[2] || '/tmp/solver.json';
const TRIALS = +(process.argv[3] || 200);
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const a = html.indexOf('const DX=[0,1,0,-1]');
const b = html.indexOf('// ---------- state + rendering');
const {generate, applyTwist, DX, DY} = new Function(html.slice(a, b) + '\nreturn {generate,applyTwist,DX,DY};')();

function mk(G) { return {own: Int16Array.from(G.own), alive: G.sn.map(() => true), shackle: G.sn.map(s => !!s.shackle),
  frozen: G.sn.map(s => !!s.frozen), gone: 0, left: G.sn.length, taps: 0}; }
function rayClear(G, st, i) { const s = G.sn[i], h = s.cells[s.cells.length - 1], d = s.dir, C = G.C, R = G.R;
  let x = h % C + DX[d], y = ((h / C) | 0) + DY[d];
  while (x >= 0 && y >= 0 && x < C && y < R) { const o = st.own[y * C + x]; if (o >= 0 && o !== i) return false; x += DX[d]; y += DY[d]; }
  return true; }
function legal(G, st) { const out = [];
  for (let i = 0; i < G.sn.length; i++) { if (!st.alive[i]) continue; if (st.frozen[i] && st.gone < 3) continue; if (rayClear(G, st, i)) out.push(i); }
  return out; }
function tap(G, st, i) { st.taps++;
  if (st.shackle[i]) { st.shackle[i] = false; return; }
  st.alive[i] = false; st.left--; st.gone++; for (const c of G.sn[i].cells) st.own[c] = -1; }
function play(G, pick) { const st = mk(G); let guard = 0;
  while (st.left > 0 && guard++ < 20000) { const mv = legal(G, st); if (!mv.length) return {cleared: false, st}; tap(G, st, pick(mv)); }
  return {cleared: st.left === 0, st}; }
const rng = s => { let a = s >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };

const rows = [], sequences = {};
for (let L = 1; L <= 100; L++) {
  const G = generate(L); applyTwist(G, L);
  const shackles = G.sn.filter(s => s.shackle).length, frozen = G.sn.filter(s => s.frozen).length;
  const g = play(G, mv => mv[0]);
  const r = rng(L * 7919 + 13);
  let wins = 0, firstSeq = null;
  for (let t = 0; t < TRIALS; t++) {
    const seq = [];
    const st = mk(G); let guard = 0, ok = false;
    while (st.left > 0 && guard++ < 20000) {
      const mv = legal(G, st); if (!mv.length) break;
      const i = mv[Math.floor(r() * mv.length)]; seq.push(i); tap(G, st, i);
    }
    ok = st.left === 0;
    if (ok) { wins++; if (!firstSeq) firstSeq = seq; }
  }
  if (!firstSeq && g.cleared) { const seq = []; const st = mk(G); let guard = 0;
    while (st.left > 0 && guard++ < 20000) { const mv = legal(G, st); if (!mv.length) break; seq.push(mv[0]); tap(G, st, mv[0]); }
    firstSeq = seq; }
  if (firstSeq) sequences[L] = firstSeq;
  rows.push({L, arrows: G.sn.length, shackles, frozen, twist: G.tw || null,
    tapsToClear: G.sn.length + shackles, greedyClears: g.cleared,
    randomWins: wins, trials: TRIALS, randomShare: +(wins / TRIALS).toFixed(3),
    solved: g.cleared || wins > 0});
}
const solved = rows.filter(r => r.solved).length;
const greedy = rows.filter(r => r.greedyClears).length;
const taps = rows.map(r => r.tapsToClear);
const shares = rows.map(r => r.randomShare);
const q = (arr, p) => { const s = [...arr].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const out = {tag: 'solver', levels: rows.length, trials: TRIALS,
  bar: 'all 100 levels clear under at least one legal order, and under the naive order',
  solved: `${solved} of ${rows.length}`, greedySolved: `${greedy} of ${rows.length}`,
  unsolved: rows.filter(r => !r.solved).map(r => r.L),
  greedyFailed: rows.filter(r => !r.greedyClears).map(r => r.L),
  tapsToClear: {min: Math.min(...taps), max: Math.max(...taps), p50: q(taps, .5), p90: q(taps, .9), mean: +(taps.reduce((x, y) => x + y, 0) / taps.length).toFixed(1)},
  randomShare: {min: Math.min(...shares), p10: q(shares, .1), p50: q(shares, .5), p90: q(shares, .9), max: Math.max(...shares), mean: +(shares.reduce((x, y) => x + y, 0) / shares.length).toFixed(3)},
  rows};
fs.writeFileSync(OUT, JSON.stringify(out, null, 1));
fs.writeFileSync('/tmp/solver-sequences.json', JSON.stringify(sequences));
console.log(JSON.stringify({solved: out.solved, greedySolved: out.greedySolved, unsolved: out.unsolved, greedyFailed: out.greedyFailed,
  tapsToClear: out.tapsToClear, randomShare: out.randomShare}, null, 1));
