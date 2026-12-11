import fs from 'node:fs';
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const a = html.indexOf('const DX=[0,1,0,-1]'), b = html.indexOf('// ---------- state + rendering');
const {generate, PL, DX, DY} = new Function(html.slice(a, b) + '\nreturn {generate,PL,DX,DY};')();

function attackSlots(G, H) {
  const cells = new Set(G.sn[H].cells);
  const found = [];
  for (const c of cells) {
    const cx = c % G.C, cy = (c / G.C) | 0;
    for (let d = 0; d < 4; d++) {
      const mx = cx - DX[d], my = cy - DY[d];
      if (mx < 0 || my < 0 || mx >= G.C || my >= G.R) continue;
      const m = my * G.C + mx, o = G.own[m];
      if (o < 0 || o === H) continue;
      const qx = mx - DX[d], qy = my - DY[d];
      if (qx < 0 || qy < 0 || qx >= G.C || qy >= G.R) continue;
      const q = qy * G.C + qx;
      if (G.own[q] < 0 || G.own[q] === H) continue;
      found.push({m, d});
    }
  }
  const seen = new Set(), uniq = [];
  for (const f of found) if (!seen.has(f.m)) { seen.add(f.m); uniq.push(f); }
  const side = new Map();
  for (const f of uniq) {
    const horiz = (f.d === 1 || f.d === 3);
    const line = horiz ? ((f.m / G.C) | 0) : (f.m % G.C);
    const s = horiz ? (f.d === 1 ? 'W' : 'E') : (f.d === 2 ? 'N' : 'S');
    const key = (horiz ? 'h' : 'v') + line;
    if (!side.has(key)) side.set(key, s);
    else if (side.get(key) !== s) f.kill = true;
  }
  return {raw: uniq.length, sided: uniq.filter(f => !f.kill).length};
}

{
  const G = {C: 5, R: 5, own: new Int16Array(25).fill(-1), sn: [
    {cells: [2 * 5 + 1, 2 * 5 + 2, 2 * 5 + 3], dir: 1},
    {cells: [0 * 5 + 2, 1 * 5 + 2], dir: 2},
    {cells: [4 * 5 + 2, 3 * 5 + 2], dir: 0}]};
  G.sn.forEach((s, i) => s.cells.forEach(c => G.own[c] = i));
  const s = attackSlots(G, 0);
  if (s.raw !== 2 || s.sided !== 1) throw new Error(`self-test failed: ${JSON.stringify(s)} expected raw 2 sided 1`);
  console.log('self-test: two opposing attackers count 2 raw, 1 after the one-side-per-line rule');
}

const buckets = new Map();
let best = {sided: 0};
for (let L = 1; L <= 100; L++) {
  const G = generate(PL[L - 1] || L);
  for (let i = 0; i < G.sn.length; i++) {
    const n = G.sn[i].cells.length;
    if (n < 2 || n > 12) continue;
    const s = attackSlots(G, i);
    if (!buckets.has(n)) buckets.set(n, {arrows: 0, raw: 0, sided: 0, maxSided: 0});
    const B = buckets.get(n);
    B.arrows++; B.raw += s.raw; B.sided += s.sided;
    if (s.sided > B.maxSided) B.maxSided = s.sided;
    if (s.sided > best.sided) best = {sided: s.sided, cells: n, L};
  }
}
console.log('cells  arrows   mean raw   mean sided   max sided');
for (const n of [...buckets.keys()].sort((x, y) => x - y)) {
  const B = buckets.get(n);
  console.log(`${String(n).padStart(5)}  ${String(B.arrows).padStart(6)}   ${(B.raw / B.arrows).toFixed(2).padStart(8)}   ${(B.sided / B.arrows).toFixed(2).padStart(10)}   ${String(B.maxSided).padStart(9)}`);
}
console.log(`best single arrow over all 100 boards: ${best.sided} attack slots on a ${best.cells}-cell arrow (L${best.L})`);
