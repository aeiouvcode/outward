// The generator rewrite: place the blocking structure first.
//
// The old generator partitions the mask into arrows and then orients each arrow to reduce the
// free set - "block something", whoever happens to be there. That is why a heavy arrow is rare
// (4-12 of 99 levels) and why, when one appears, it is as likely to be the obvious move as not.
//
// This pass keeps the silhouette, the cells and the arrow count exactly as generated, and adds
// one thing: a designated heavy arrow H, chosen short, free and off-centre, whose in-rays are
// recruited by re-orienting the arrows that can already see it. A ray is recruited only if H
// stays free and the board still clears greedily, which is also the no-opposing-attackers test:
// two arrows facing each other across a cell deadlock, and the board then does not clear.
//
// usage: node tests/decoy-gen.mjs [--apply]
import fs from 'node:fs';
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const a = html.indexOf('const DX=[0,1,0,-1]'), b = html.indexOf('// ---------- state + rendering');
if (a < 0 || b < 0) throw new Error('could not locate the pure level code');
const M = new Function(html.slice(a, b) + '\nreturn {generate,applyTwist,spec,SH,DX,DY,PL,rng};')();
const {DX, DY, PL, generate, applyTwist} = M;

const dirOfCells = (G, cells) => { const d = cells[cells.length - 1] - cells[cells.length - 2]; return d === 1 ? 1 : d === -1 ? 3 : d === G.C ? 2 : 0; };
const reindex = G => { G.own.fill(-1); G.sn.forEach((s, i) => s.cells.forEach(c => G.own[c] = i)); };

function rayFirst(G, i) {
  const s = G.sn[i], h = s.cells[s.cells.length - 1], d = s.dir;
  let x = h % G.C + DX[d], y = ((h / G.C) | 0) + DY[d];
  while (x >= 0 && y >= 0 && x < G.C && y < G.R) {
    const o = G.own[y * G.C + x];
    if (o >= 0 && o !== i) return o;
    x += DX[d]; y += DY[d];
  }
  return -1;
}
function exposureOf(G, i) { let n = 0; for (let j = 0; j < G.sn.length; j++) if (j !== i && rayFirst(G, j) === i) n++; return n; }
function clears(G, wantStuck) {
  const own = Int16Array.from(G.own), alive = G.sn.map(() => true);
  let left = G.sn.length, prog = true;
  const ray = i => { const s = G.sn[i], h = s.cells[s.cells.length - 1], d = s.dir; let x = h % G.C + DX[d], y = ((h / G.C) | 0) + DY[d];
    while (x >= 0 && y >= 0 && x < G.C && y < G.R) { const o = own[y * G.C + x]; if (o >= 0 && o !== i) return false; x += DX[d]; y += DY[d]; } return true; };
  while (prog && left) { prog = false;
    for (let i = 0; i < G.sn.length; i++) { if (!alive[i] || !ray(i)) continue; alive[i] = false; left--; prog = true; for (const c of G.sn[i].cells) own[c] = -1; } }
  if (wantStuck) return G.sn.map((x, i) => alive[i] ? i : -1).filter(i => i >= 0);
  return left === 0;
}

// self-test on the probe fixture: X (five cells, six in-rays) reads 6, Y reads 0, board clears.
{
  const G = {C: 9, R: 9, own: new Int16Array(81).fill(-1), sn: [
    {cells: [2 * 9 + 6, 2 * 9 + 5, 2 * 9 + 4, 2 * 9 + 3, 2 * 9 + 2], dir: 3},
    {cells: [0 * 9 + 2, 1 * 9 + 2], dir: 2}, {cells: [0 * 9 + 3, 1 * 9 + 3], dir: 2},
    {cells: [0 * 9 + 4, 1 * 9 + 4], dir: 2}, {cells: [0 * 9 + 5, 1 * 9 + 5], dir: 2},
    {cells: [0 * 9 + 6, 1 * 9 + 6], dir: 2}, {cells: [2 * 9 + 8, 2 * 9 + 7], dir: 3},
    {cells: [0 * 9 + 0, 0 * 9 + 1, 0 * 9 + 2, 0 * 9 + 3, 0 * 9 + 4, 0 * 9 + 5], dir: 1}]};
  G.sn.forEach((s, i) => s.cells.forEach(c => G.own[c] = i));
  const ex = [exposureOf(G, 0), exposureOf(G, 7)];
  if (ex[0] !== 6 || ex[1] !== 0) throw new Error(`self-test failed: probe exposures ${ex} expected 6,0`);
  if (!clears(G)) throw new Error('self-test failed: probe board should clear');
  console.log('self-test: probe fixture reads 6 and 0, board clears');
}

function pickHeavy(G, free) {
  const out = [];
  for (const f of free) {
    const s = G.sn[f.i];
    if (s.cells.length < 2 || s.cells.length > 4) continue;
    const h = s.cells[s.cells.length - 1], x = h % G.C, y = (h / G.C) | 0;
    const dist = Math.hypot(x + .5 - G.C / 2, y + .5 - G.R / 2) / Math.min(G.C, G.R);
    let adj = 0;
    for (const c of s.cells) {
      const cx = c % G.C, cy = (c / G.C) | 0;
      for (let d = 0; d < 4; d++) {
        const nx = cx + DX[d], ny = cy + DY[d];
        if (nx < 0 || ny < 0 || nx >= G.C || ny >= G.R) continue;
        const o = G.own[ny * G.C + nx];
        if (o >= 0 && o !== f.i) adj++;
      }
    }
    if (adj < 4) continue;
    out.push({i: f.i, dist, adj});
  }
  return out.sort((p, q) => (q.adj - p.adj) || (q.dist - p.dist));
}

const snap = G => G.sn.map(s => ({cells: s.cells.slice(), dir: s.dir}));
const load = (G, st) => { G.sn.forEach((s, i) => { s.cells = st[i].cells.slice(); s.dir = st[i].dir; }); reindex(G); };
function selfCrossCells(G, cells, dir) {
  const h = cells[cells.length - 1], set = new Set(cells);
  let x = h % G.C + DX[dir], y = ((h / G.C) | 0) + DY[dir];
  while (x >= 0 && y >= 0 && x < G.C && y < G.R) { if (set.has(y * G.C + x)) return true; x += DX[dir]; y += DY[dir]; }
  return false;
}

function orientPass(G, H) {
  for (let round = 0; round < 4; round++) {
    const st = snap(G), flips = [];
    for (let A = 0; A < G.sn.length; A++) {
      if (A === H) continue;
      const s = G.sn[A]; if (s.cells.length < 2) continue;
      const oc = s.cells.slice(), od = s.dir;
      const e0 = exposureOf(G, H);
      s.cells = oc.slice().reverse(); s.dir = dirOfCells(G, s.cells); reindex(G);
      if (exposureOf(G, H) > e0 && rayFirst(G, H) < 0) flips.push({A, oc, od});
      else { s.cells = oc; s.dir = od; reindex(G); }
    }
    if (!flips.length) return;
    const replay = k => { load(G, st); for (let q = 0; q < k; q++) { const f = flips[q]; G.sn[f.A].cells = f.oc.slice().reverse(); G.sn[f.A].dir = dirOfCells(G, G.sn[f.A].cells); } reindex(G); };
    let keep = flips.length;
    while (keep > 0) { replay(keep); if (clears(G)) break; keep--; }
    replay(keep);
    if (keep === 0) return;
  }
}

function cutPass(G, H, target) {
  const hCells = G.sn[H].cells.slice();
  for (const c of hCells) {
    if (exposureOf(G, H) >= target) return;
    const cx = c % G.C, cy = (c / G.C) | 0;
    for (let d = 0; d < 4; d++) {
      if (exposureOf(G, H) >= target) return;
      const mx = cx - DX[d], my = cy - DY[d];
      if (mx < 0 || my < 0 || mx >= G.C || my >= G.R) continue;
      const m = my * G.C + mx, A = G.own[m];
      if (A < 0 || A === H) continue;
      const S = [m];
      let x = mx - DX[d], y = my - DY[d];
      while (x >= 0 && y >= 0 && x < G.C && y < G.R && S.length < 4) {
        const o = G.own[y * G.C + x];
        if (o !== A) break;
        S.push(y * G.C + x); x -= DX[d]; y -= DY[d];
      }
      if (S.length < 2) continue;
      const st = snap(G), inS = new Set(S);
      const leftover = G.sn[A].cells.filter(q => !inS.has(q));
      if (!leftover.length) continue;
      G.sn[A].cells = [];
      let ok = true;
      for (const q of leftover) {
        const qx = q % G.C, qy = (q / G.C) | 0; let placed = false;
        for (let dd = 0; dd < 4 && !placed; dd++) {
          const nx = qx + DX[dd], ny = qy + DY[dd];
          if (nx < 0 || ny < 0 || nx >= G.C || ny >= G.R) continue;
          const o = G.own[ny * G.C + nx];
          if (o < 0 || o === H || o === A || !G.sn[o].cells.length) continue;
          const t = G.sn[o].cells;
          if (t[0] === ny * G.C + nx) { const nc = [q].concat(t), nd = dirOfCells(G, nc); if (!selfCrossCells(G, nc, nd)) { G.sn[o].cells = nc; G.sn[o].dir = nd; placed = true; } }
          else if (t[t.length - 1] === ny * G.C + nx) { const nc = t.concat([q]), nd = dirOfCells(G, nc); if (!selfCrossCells(G, nc, nd)) { G.sn[o].cells = nc; G.sn[o].dir = nd; placed = true; } }
        }
        if (!placed) { ok = false; break; }
      }
      if (!ok) { load(G, st); continue; }
      G.sn[A].cells = S.slice().reverse(); G.sn[A].dir = d; reindex(G);
      const before = exposureOf(G, H);
      if (rayFirst(G, H) >= 0 || before <= 0 || !clears(G)) { load(G, st); continue; }
    }
  }
}


// move 3: plant the comb directly. In a fully packed board an attacker's ray hits the first
// occupied cell, so an arrow can only block H if its HEAD is adjacent to a cell of H and points
// into it. in-degree(H) is therefore bounded by H's perimeter: at most 10 for a four-cell arrow.
// Planting builds the attackers instead of hoping for them: take the arrows touching H, free
// their slots, cut the patch into two-cell chains whose heads sit beside H pointing in, and
// repartition what is left of the patch into the same number of arrows.
function growPath(G, pool, seed, maxLen, rnd) {
  const path = [seed]; pool.delete(seed);
  let cur = seed;
  while (path.length < maxLen) {
    const x = cur % G.C, y = (cur / G.C) | 0, opts = [];
    for (let d = 0; d < 4; d++) { const nx = x + DX[d], ny = y + DY[d]; if (nx < 0 || ny < 0 || nx >= G.C || ny >= G.R) continue; const n = ny * G.C + nx; if (pool.has(n)) opts.push(n); }
    if (!opts.length) break;
    cur = opts[Math.floor(rnd() * opts.length)]; pool.delete(cur); path.push(cur);
  }
  return path;
}
function plantPass(G, H, rnd, target) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const adj = new Map();
    for (const c of G.sn[H].cells) {
      const cx = c % G.C, cy = (c / G.C) | 0;
      for (let d = 0; d < 4; d++) {
        const mx = cx - DX[d], my = cy - DY[d];
        if (mx < 0 || my < 0 || mx >= G.C || my >= G.R) continue;
        const m = my * G.C + mx, o = G.own[m];
        if (o < 0 || o === H) continue;
        if (!adj.has(m)) adj.set(m, d);
      }
    }
    const owners = new Set([...adj.keys()].map(m => G.own[m]));
    for (const [m, d] of adj) {
      const qx = (m % G.C) - DX[d], qy = ((m / G.C) | 0) - DY[d];
      if (qx < 0 || qy < 0 || qx >= G.C || qy >= G.R) continue;
      const o = G.own[qy * G.C + qx];
      if (o >= 0 && o !== H) owners.add(o);
    }
    const own = [...owners];
    if (own.length < 2 || own.length > 9) return false;
    const st = snap(G), patch = new Set();
    for (const o of own) for (const q of G.sn[o].cells) patch.add(q);
    const used = new Set(), chains = [];
    for (const [m, d] of adj) {
      if (chains.length >= Math.min(6, own.length)) break;
      const qx = (m % G.C) - DX[d], qy = ((m / G.C) | 0) - DY[d];
      if (qx < 0 || qy < 0 || qx >= G.C || qy >= G.R) continue;
      const q = qy * G.C + qx;
      if (!patch.has(q) || used.has(q) || used.has(m)) continue;
      used.add(q); used.add(m); chains.push([q, m]);
    }
    if (process.env.DBG) console.log(`  att${attempt}: adj=${adj.size} own=${own.length} patch=${patch.size} chains=${chains.length}`);
    // two attackers on the same row (or column) from opposite sides deadlock: once H leaves
    // they see each other across H's own cells. Keep one side per line.
    {
      const sideOf = new Map();
      for (let k = chains.length - 1; k >= 0; k--) {
        const [q, m] = chains[k];
        const d = dirOfCells(G, [q, m]);
        const horiz = (d === 1 || d === 3);
        const line = horiz ? ((m / G.C) | 0) : (m % G.C);
        const side = horiz ? (d === 1 ? 'W' : 'E') : (d === 2 ? 'N' : 'S');
        const key = (horiz ? 'h' : 'v') + line;
        if (!sideOf.has(key)) sideOf.set(key, side);
        else if (sideOf.get(key) !== side) chains.splice(k, 1);
      }
    }
    if (process.env.DBG) console.log(`    after side filter: chains=${chains.length}`);
    if (chains.length < 2) { load(G, st); continue; }
    for (const o of own) G.sn[o].cells = [];
    const pool = new Set([...patch].filter(c => !used.has(c)));
    const freeSlots = own.length - chains.length;
    const parts = [];
    for (let k = 0; k < freeSlots && pool.size; k++) {
      const p = growPath(G, pool, [...pool][0], 99, rnd);
      if (p.length >= 2) parts.push(p); else pool.add(p[0]);
    }
    let guard = 0;
    while (pool.size && guard++ < 400) {
      let placed = false;
      for (const c of [...pool]) {
        for (const tgt of chains.concat(parts)) {
          if (!tgt.length) continue;
          const t = tgt[0], tx = t % G.C, ty = (t / G.C) | 0, cx = c % G.C, cy = (c / G.C) | 0;
          if (Math.abs(tx - cx) + Math.abs(ty - cy) === 1) { tgt.unshift(c); pool.delete(c); placed = true; break; }
        }
        if (placed) break;
      }
      if (!placed) break;
    }
    if (pool.size) { load(G, st); continue; }
    const all = chains.concat(parts);
    if (all.length !== own.length) { load(G, st); continue; }
    all.forEach((cells, k) => { G.sn[own[k]].cells = cells.slice(); G.sn[own[k]].dir = dirOfCells(G, cells); });
    reindex(G);
    const e = exposureOf(G, H), fr = rayFirst(G, H) < 0, cl = clears(G);
    if (process.env.DBG && !cl) {
      const stuck = clears(G, true);
      console.log('      stuck ' + stuck.length + ': ' + stuck.slice(0, 10).map(i => `#${i}(${G.sn[i].cells.length}c)head${G.sn[i].cells[G.sn[i].cells.length - 1]}d${G.sn[i].dir}->#${rayFirst(G, i)}`).join(' '));
      console.log('      H=' + H + ' stuck? ' + stuck.includes(H) + ' chains: ' + chains.map(ch => ch.join('+')).join(' '));
    }
    if (e >= target && fr && cl) return true;
    load(G, st);
  }
  return false;
}

function concentrate(G) {
  const free = [];
  for (let i = 0; i < G.sn.length; i++) if (rayFirst(G, i) < 0) free.push({i});
  const cands = pickHeavy(G, free);
  const base = snap(G);
  let bestE = -1, bestH = -1, bestSt = null;
  for (const c of cands.slice(0, 4)) {
    load(G, base);
    orientPass(G, c.i);
    const e = exposureOf(G, c.i);
    if (e > bestE) { bestE = e; bestH = c.i; bestSt = snap(G); }
  }
  if (bestE <= 0) { load(G, base); return {e: 0}; }
  load(G, bestSt);
  cutPass(G, bestH, 6);
  if (exposureOf(G, bestH) < 6) {
    const st2 = snap(G), before = exposureOf(G, bestH);
    const rnd = M.rng(bestH * 7919 + 13);
    if (plantPass(G, bestH, rnd, 6)) { /* kept */ }
    else if (exposureOf(G, bestH) <= before) load(G, st2);
  }
  if (exposureOf(G, bestH) < 6) {
    for (const c of cands.slice(0, 3)) {
      if (c.i === bestH) continue;
      const st3 = snap(G), e0 = exposureOf(G, bestH);
      const rnd2 = M.rng(c.i * 104729 + 7);
      if (plantPass(G, c.i, rnd2, 6)) { bestH = c.i; break; }
      load(G, st3);
      if (exposureOf(G, bestH) < e0) load(G, st3);
    }
  }
  return {i: bestH, e: exposureOf(G, bestH)};
}

const med = arr => { const s = arr.slice().sort((x, y) => x - y), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
const K = ['longest', 'central', 'largest'];

function measure(G) {
  const free = [];
  for (let i = 0; i < G.sn.length; i++) {
    const s = G.sn[i]; if (s.frozen || s.shackle) continue;
    const h = s.cells[s.cells.length - 1], d = s.dir;
    let x = h % G.C + DX[d], y = ((h / G.C) | 0) + DY[d], run = 0, clear = true;
    while (x >= 0 && y >= 0 && x < G.C && y < G.R) { const o = G.own[y * G.C + x]; if (o >= 0 && o !== i) { clear = false; break; } x += DX[d]; y += DY[d]; run++; }
    if (!clear) continue;
    free.push({i, cells: s.cells.length, run, dist: Math.hypot((h % G.C) + .5 - G.C / 2, ((h / G.C) | 0) + .5 - G.R / 2), e: exposureOf(G, i)});
  }
  if (free.length < 3) return null;
  const mx = Math.max(...free.map(f => f.e)), mn = Math.min(...free.map(f => f.e));
  const pick = {
    longest: free.slice().sort((p, q) => q.cells - p.cells)[0],
    central: free.slice().sort((p, q) => p.dist - q.dist)[0],
    largest: free.slice().sort((p, q) => q.run - p.run)[0],
  };
  const pen = {}, obv = {};
  for (const k of K) { pen[k] = mx - pick[k].e; obv[k] = pick[k].e; }
  return {n: free.length, mx, mn, spread: mx - mn, pen, obv, med: med(free.map(f => f.e))};
}

const ONLY = process.env.ONLY ? +process.env.ONLY : 0;
const rows = [];
for (let L = 1; L <= 100; L++) {
  if (ONLY && L !== ONLY) continue;
  const G = generate(PL[L - 1] || L);
  const base = measure(G);
  const h = concentrate(G);
  applyTwist(G, L);
  const after = measure(G);
  rows.push({L, arrows: G.sn.length, base, after, heavy: h});
}
const agg = (key, sub) => { const v = rows.map(r => r[key]).filter(Boolean).map(sub); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : NaN; };
console.log('arrows per level: ' + (rows.reduce((a, r) => a + r.arrows, 0) / 100).toFixed(1) + ' mean, ' + Math.max(...rows.map(r => r.arrows)) + ' max');
console.log('levels with 3+ free arrows: before ' + rows.filter(r => r.base).length + ', after ' + rows.filter(r => r.after).length);
console.log('levels where a heavy arrow was found: ' + rows.filter(r => r.heavy && r.heavy.e > 0).length +
  '; heavy exposure mean ' + agg('heavy', h => h.e).toFixed(2) + ', max ' + Math.max(...rows.map(r => r.heavy ? r.heavy.e : 0)));
console.log('max exposure on any arrow: before ' + agg('base', b => b.mx).toFixed(2) + ', after ' + agg('after', b => b.mx).toFixed(2));
console.log('levels with an arrow at exposure 4+: before ' + rows.filter(r => r.base && r.base.mx >= 4).length + ', after ' + rows.filter(r => r.after && r.after.mx >= 4).length);
console.log('mean spread: before ' + agg('base', b => b.spread).toFixed(2) + ', after ' + agg('after', b => b.spread).toFixed(2));
for (const k of K) {
  const pass = rows.filter(r => r.after && r.after.pen[k] >= 5 && r.after.spread >= 5).length;
  const passB = rows.filter(r => r.base && r.base.pen[k] >= 5 && r.base.spread >= 5).length;
  console.log(`penalty by ${k}: mean before ${agg('base', b => b.pen[k]).toFixed(2)} after ${agg('after', b => b.pen[k]).toFixed(2)};` +
    ` decoy decisions (pen>=5 and spread>=5): before ${passB}, after ${pass}`);
}
console.log('levels with spread>=2.6 but every penalty<=1.0: ' + rows.filter(r => r.after && r.after.spread >= 2.6 && Math.max(...K.map(k => r.after.pen[k])) <= 1.0).length);
fs.writeFileSync('/tmp/decoy-gen.json', JSON.stringify(rows, null, 1));
