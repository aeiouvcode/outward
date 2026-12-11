// Can the existing generator put 4 to 6 blocked arrows at stake on one decision?
// For every arrow in every level: exposure = arrows whose nearest blocker on their exit ray
// is that arrow, i.e. how many arrows tapping it would free. Reports the ceiling that already
// exists in the boards (any arrow) against what a player can reach (free arrows only).
// usage: node tests/decoy-capacity.mjs
import fs from 'node:fs';
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const a = html.indexOf('const DX=[0,1,0,-1]'), b = html.indexOf('// ---------- state + rendering');
const {generate, applyTwist, PL, DX, DY} = new Function(html.slice(a, b) + '\nreturn {generate,applyTwist,PL,DX,DY};')();
function exposureAll(G) {
  const n = new Array(G.sn.length).fill(0);
  for (let j = 0; j < G.sn.length; j++) {
    const q = G.sn[j], h = q.cells[q.cells.length - 1], d = q.dir;
    let x = h % G.C + DX[d], y = ((h / G.C) | 0) + DY[d];
    while (x >= 0 && y >= 0 && x < G.C && y < G.R) {
      const o = G.own[y * G.C + x];
      if (o >= 0 && o !== j) { n[o]++; break; }
      x += DX[d]; y += DY[d];
    }
  }
  return n;
}
function isFree(G, i) {
  const s = G.sn[i], h = s.cells[s.cells.length - 1], d = s.dir;
  let x = h % G.C + DX[d], y = ((h / G.C) | 0) + DY[d];
  while (x >= 0 && y >= 0 && x < G.C && y < G.R) { const o = G.own[y * G.C + x]; if (o >= 0 && o !== i) return false; x += DX[d]; y += DY[d]; }
  return true;
}
const rows = [];
for (let L = 1; L <= 100; L++) {
  const G = generate(PL[L - 1] || L); applyTwist(G, L);
  const e = exposureAll(G);
  const freeIdx = []; for (let i = 0; i < G.sn.length; i++) if (!G.sn[i].frozen && !G.sn[i].shackle && isFree(G, i)) freeIdx.push(i);
  const allMax = Math.max(...e);
  const freeExp = freeIdx.map(i => e[i]);
  rows.push({L, arrows: G.sn.length, free: freeIdx.length, allMax, freeMax: Math.max(...freeExp, 0),
    ge4: e.filter(v => v >= 4).length, ge6: e.filter(v => v >= 6).length, freeSpread: Math.max(...freeExp, 0) - Math.min(...freeExp, 0)});
}
const tenth = (lo, hi) => { const s = rows.filter(r => r.L >= lo && r.L <= hi); const m = k => s.reduce((n, r) => n + r[k], 0) / s.length;
  return {levels: s.length, arrows: +m('arrows').toFixed(1), allMax: +m('allMax').toFixed(2), freeMax: +m('freeMax').toFixed(2), ge4: +m('ge4').toFixed(2), ge6: +m('ge6').toFixed(2), freeSpread: +m('freeSpread').toFixed(2)}; };
console.log('tenth     arrows  max exposure any arrow  max among free  arrows with exp>=4  >=6  free spread');
for (let k = 0; k < 10; k++) { const t = tenth(k * 10 + 1, (k + 1) * 10);
  console.log(`${(k * 10 + 1) + '-' + (k + 1) * 10}`.padEnd(9) + String(t.arrows).padStart(7) + String(t.allMax).padStart(24) + String(t.freeMax).padStart(16) + String(t.ge4).padStart(19) + String(t.ge6).padStart(5) + String(t.freeSpread).padStart(13)); }
console.log('highest exposure on any arrow in the whole set:', Math.max(...rows.map(r => r.allMax)));
console.log('highest exposure on a FREE arrow in the whole set:', Math.max(...rows.map(r => r.freeMax)));
fs.writeFileSync('/tmp/decoy-capacity.json', JSON.stringify(rows, null, 1));
