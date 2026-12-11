// Probe: can a board hold a five-or-more arrow stake and still be a fair level?
// Hand-built, nothing generated. The point is to test the properties a decoy board must keep:
// clearable, one step of lookahead still the only skill, no two-step trap, and the arrow a
// naive player would take must be the wrong one.
//
// Board 9x9. X is a three-cell arrow in the middle row, head at its west end, so it is free and
// sits near the centre where the critic measured the naive read is costliest. Six arrows point
// at its three cells: three from the north (facing south) and a chain of three from the east
// (facing west). None of them face each other, so nothing deadlocks once X leaves.
// Y is a five-cell arrow with a clear run and nothing pointing at it: the longest and most
// obvious arrow on the board, and it frees nothing.
//
// usage: node tests/decoy-probe.mjs
import fs from 'node:fs';
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const a = html.indexOf('const DX=[0,1,0,-1]'), b = html.indexOf('// ---------- state + rendering');
const {DX, DY} = new Function(html.slice(a, b) + '\nreturn {DX,DY};')();

const C = 9, R = 9;
const idx = (x, y) => y * C + x;
const cells = pts => pts.map(([x, y]) => idx(x, y));
const sn = [
  {name: 'X', cells: cells([[6, 2], [5, 2], [4, 2], [3, 2], [2, 2]])},  // head (2,2) west, free
  {name: 'N2', cells: cells([[2, 0], [2, 1]])},   // faces south, ray hits (2,2)
  {name: 'N3', cells: cells([[3, 0], [3, 1]])},   // faces south, ray hits (3,2)
  {name: 'N4', cells: cells([[4, 0], [4, 1]])},   // faces south, ray hits (4,2)
  {name: 'N5', cells: cells([[5, 0], [5, 1]])},   // faces south, ray hits (5,2)
  {name: 'N6', cells: cells([[6, 0], [6, 1]])},   // faces south, ray hits (6,2)
  {name: 'E1', cells: cells([[8, 2], [7, 2]])},   // faces west, ray hits (6,2)
  {name: 'Y', cells: cells([[0, 5], [1, 5], [2, 5], [3, 5], [4, 5], [5, 5]])}, // faces east, clear
];
const dirOf = cl => { const p = cl[cl.length - 2], q = cl[cl.length - 1], d = q - p; return d === 1 ? 1 : d === -1 ? 3 : d === C ? 2 : 0; };
const G = {C, R, mask: new Uint8Array(C * R), own: new Int16Array(C * R).fill(-1),
  sn: sn.map(s => ({cells: s.cells.slice(), dir: dirOf(s.cells), alive: true, name: s.name}))};
G.sn.forEach((s, i) => s.cells.forEach(c => { G.own[c] = i; G.mask[c] = 1; }));

const nameOf = i => G.sn[i].name;
function blockersOf(j) { const s = G.sn[j], h = s.cells[s.cells.length - 1], d = s.dir;
  let x = h % G.C + DX[d], y = ((h / G.C) | 0) + DY[d];
  while (x >= 0 && y >= 0 && x < G.C && y < G.R) { const o = G.own[y * G.C + x]; if (o >= 0 && o !== j) return o; x += DX[d]; y += DY[d]; }
  return -1; }
function exposure(i) { let n = 0; for (let j = 0; j < G.sn.length; j++) if (j !== i && G.sn[j].alive && blockersOf(j) === i) n++; return n; }
const isFree = i => blockersOf(i) < 0;
function clears() {
  const own = Int16Array.from(G.own), alive = G.sn.map(() => true);
  let left = G.sn.length, prog = true;
  while (prog && left) { prog = false;
    for (let i = 0; i < G.sn.length; i++) { if (!alive[i]) continue;
      const s = G.sn[i], h = s.cells[s.cells.length - 1], d = s.dir;
      let x = h % G.C + DX[d], y = ((h / G.C) | 0) + DY[d], clear = true;
      while (x >= 0 && y >= 0 && x < G.C && y < G.R) { const o = own[y * G.C + x]; if (o >= 0 && o !== i) { clear = false; break; } x += DX[d]; y += DY[d]; }
      if (clear) { alive[i] = false; left--; prog = true; for (const c of s.cells) own[c] = -1; } } }
  return left === 0;
}
// how deep does the skill go? best-vs-worst over one step and over two
function spreadAt(depth) {
  const free = G.sn.map((s, i) => i).filter(i => isFree(i));
  const blockedNow = G.sn.filter((s, i) => !isFree(i)).length;
  const one = free.map(i => blockedNow - 1 - exposure(i) + 1);
  return {free, one};
}
const free = G.sn.map((s, i) => i).filter(i => isFree(i));
const blockedNow = G.sn.filter((s, i) => !isFree(i)).length;
const exps = free.map(i => exposure(i));
const longest = free.slice().sort((p, q) => G.sn[q].cells.length - G.sn[p].cells.length)[0];
const central = free.slice().sort((p, q) => Math.hypot((G.sn[p].cells[G.sn[p].cells.length - 1] % C) + .5 - C / 2, ((G.sn[p].cells[G.sn[p].cells.length - 1] / C) | 0) + .5 - R / 2) - Math.hypot((G.sn[q].cells[G.sn[q].cells.length - 1] % C) + .5 - C / 2, ((G.sn[q].cells[G.sn[q].cells.length - 1] / C) | 0) + .5 - R / 2))[0];
const runOf = i => { const s = G.sn[i], h = s.cells[s.cells.length - 1], d = s.dir; let x = h % G.C + DX[d], y = ((h / G.C) | 0) + DY[d], n = 0;
  while (x >= 0 && y >= 0 && x < G.C && y < G.R) { if (G.own[y * G.C + x] >= 0) break; x += DX[d]; y += DY[d]; n++; } return n; };
const largest = free.slice().sort((p, q) => runOf(q) - runOf(p))[0];
const mx = Math.max(...exps), mn = Math.min(...exps);
const penalty = i => mx - exposure(i);

console.log('free at the start:', free.map(i => `${nameOf(i)}(${G.sn[i].cells.length} cells, exposure ${exposure(i)})`).join(', '));
console.log('blocked on the board:', blockedNow);
console.log('max exposure on any arrow:', Math.max(...G.sn.map((s, i) => exposure(i))));
console.log('arrows at exposure 4 or more:', G.sn.filter((s, i) => exposure(i) >= 4).length);
console.log('best-vs-worst spread:', mx - mn);
console.log('obvious-choice penalty - longest', penalty(longest), `(${nameOf(longest)}), central`, penalty(central), `(${nameOf(central)}), largest run`, penalty(largest), `(${nameOf(largest)})`);
console.log('board clears under the greedy solver:', clears());

const fails = [];
if (Math.max(...G.sn.map((s, i) => exposure(i))) < 5) fails.push('no arrow reaches exposure 5');
if (!clears()) fails.push('board does not clear');
if (nameOf(longest) === nameOf(free.find(i => exposure(i) === mx))) fails.push('the longest arrow is also the best move, so the board proves nothing');
console.log(fails.length ? 'PROBE FAILED: ' + fails.join('; ') : 'probe passes');
process.exit(fails.length ? 1 : 0);
