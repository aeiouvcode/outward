// The accidental decoy rate: how often does the arrow that LOOKS most available sit below the
// median exposure of that level's free arrows, and how often does taking it cost 4+ blocked
// arrows against the best free arrow?
// Exposure(i) = arrows whose nearest blocker on their exit ray is i - what tapping it frees.
// usage: node tests/decoy-rate.mjs
import fs from 'node:fs';
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const a = html.indexOf('const DX=[0,1,0,-1]'), b = html.indexOf('// ---------- state + rendering');
const {generate, applyTwist, PL, DX, DY} = new Function(html.slice(a, b) + '\nreturn {generate,applyTwist,PL,DX,DY};')();
const med = arr => { const s = arr.slice().sort((x, y) => x - y), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };

const belowMed = {longest: 0, central: 0, largest: 0};
const cost4 = {longest: 0, central: 0, largest: 0};
const perTenth = [];
for (let t = 0; t < 10; t++) perTenth.push({levels: 0, longest: 0, central: 0, largest: 0});
let n = 0;

for (let L = 1; L <= 100; L++) {
  const G = generate(PL[L - 1] || L); applyTwist(G, L);
  const exp = i => {
    let c = 0;
    for (let j = 0; j < G.sn.length; j++) {
      if (j === i || !G.sn[j].alive) continue;
      const q = G.sn[j], h = q.cells[q.cells.length - 1], d = q.dir;
      let x = h % G.C + DX[d], y = ((h / G.C) | 0) + DY[d];
      while (x >= 0 && y >= 0 && x < G.C && y < G.R) {
        const o = G.own[y * G.C + x];
        if (o >= 0 && o !== j) { if (o === i) c++; break; }
        x += DX[d]; y += DY[d];
      }
    }
    return c;
  };
  const free = [];
  for (let i = 0; i < G.sn.length; i++) {
    const s = G.sn[i]; if (s.frozen || s.shackle) continue;
    const h = s.cells[s.cells.length - 1], d = s.dir;
    let x = h % G.C + DX[d], y = ((h / G.C) | 0) + DY[d], run = 0, clear = true;
    while (x >= 0 && y >= 0 && x < G.C && y < G.R) {
      const o = G.own[y * G.C + x];
      if (o >= 0 && o !== i) { clear = false; break; }
      x += DX[d]; y += DY[d]; run++;
    }
    if (!clear) continue;
    free.push({i, cells: s.cells.length, run, dist: Math.hypot((h % G.C) + .5 - G.C / 2, ((h / G.C) | 0) + .5 - G.R / 2), e: exp(i)});
  }
  if (free.length < 3) continue;
  n++;
  const m = med(free.map(f => f.e)), mx = Math.max(...free.map(f => f.e));
  const pick = {
    longest: free.slice().sort((p, q) => q.cells - p.cells)[0],
    central: free.slice().sort((p, q) => p.dist - q.dist)[0],
    largest: free.slice().sort((p, q) => q.run - p.run)[0],
  };
  const T = perTenth[Math.floor((L - 1) / 10)];
  T.levels++;
  for (const k of ['longest', 'central', 'largest']) {
    if (pick[k].e < m) { belowMed[k]++; T[k]++; }
    if (mx - pick[k].e >= 4) cost4[k]++;
  }
}
console.log(`levels with 3 or more free arrows: ${n} of 100`);
console.log('obvious arrow sits BELOW the median exposure of that level\'s free arrows:');
for (const k of ['longest', 'central', 'largest']) console.log(`  by ${k}: ${belowMed[k]} of ${n}`);
console.log('taking the obvious arrow costs 4 or more blocked arrows against the best free arrow:');
for (const k of ['longest', 'central', 'largest']) console.log(`  by ${k}: ${cost4[k]} of ${n}`);
console.log('below-median rate per tenth (longest / central / largest):');
perTenth.forEach((T, i) => console.log(`  L${i * 10 + 1}-${(i + 1) * 10}: ${(T.longest / Math.max(1, T.levels)).toFixed(2)} / ${(T.central / Math.max(1, T.levels)).toFixed(2)} / ${(T.largest / Math.max(1, T.levels)).toFixed(2)}`));
