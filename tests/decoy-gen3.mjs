// The architectural cut: the decoy is laid out as part of the board, not planted on a finished one.
// The heavy arrow and its attackers are seeded into the mask BEFORE the partition runs, so every
// later pass - partition, repair, free-set, cell-moving - is working around structure that is
// already there instead of being asked to leave it alone.
// usage: node tests/decoy-gen3.mjs
// Measured, all 100 levels: seeded in 97, 8.00-cell heavy arrow, 7.03 attackers seeded, 1.03 still
// aimed at the heavy arrow after every pass, heavy exposure mean 1.24, boards that clear 97 of 100.
// Registered decoy decisions 4 / 3 / 5 of 100 (longest / central / largest) against 0 / 1 / 2 for
// the untouched generator. With the cell-moving pass disabled: survivors 1.47, exposure 1.74,
// decoy decisions 7 / 5 / 11 - so that pass accounts for about 0.4 attackers, not for the 5.5 that
// are lost between the seed and the end.
import fs from 'node:fs';
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const a = html.indexOf('const DX=[0,1,0,-1]'), b = html.indexOf('// ---------- state + rendering');
let src = html.slice(a, b);
const SEEDMARK = 'const order=[];for(let i=0;i<C*R;i++)if(mask[i])order.push(i);';
if (!src.includes(SEEDMARK)) throw new Error('partition marker missing');
src = src.replace(SEEDMARK, 'if(typeof __seed==="function") globalThis.__seedInfo=__seed({C,R,mask,own,sn},r);\n ' + SEEDMARK);
const ST = 'const stuck=stuckSet(G);if(!stuck.length)break;';
if (!src.includes(ST)) throw new Error('stuck call missing');
src = src.replace(ST, 'const __a=stuckSet(G);if(!__a.length)break;const stuck=__a.filter(i=>!G.sn[i].lock);if(!stuck.length)break;');
const FS = 'for(let i=0;i<G.sn.length;i++){const s=G.sn[i];if(!ray(G.own,s.cells,s.dir,i))continue;';
if (!src.includes(FS)) throw new Error('free-set loop missing');
src = src.replace(FS, 'for(let i=0;i<G.sn.length;i++){const s=G.sn[i];if(s.lock)continue;if(!ray(G.own,s.cells,s.dir,i))continue;');
const CM = 'for(let i=0;i<G.sn.length&&!changed;i++){const s=G.sn[i];if(!s.cells.length||!ray(G.own,s.cells,s.dir,i))continue;';
if (!src.includes(CM)) throw new Error('cell-moving loop missing');
const SNAPC = 'const snap=G.sn.map(q=>[q.cells.slice(),q.dir]);';
if (!src.includes(SNAPC)) throw new Error('snapshot construction missing');
src = src.replace(SNAPC, 'const snap=G.sn.map(q=>[q.cells.slice(),q.dir,q.lock]);');
const RB = 'snap.map(([cells,dir])=>({cells:cells.slice(),dir,alive:true,red:false}))';
src = src.split(RB).join('snap.map(([cells,dir,lock])=>({cells:cells.slice(),dir,lock,alive:true,red:false}))');
src = src.replace(CM, 'for(let i=0;i<G.sn.length&&!changed;i++){const s=G.sn[i];if(s.lock)continue;if(!s.cells.length||!ray(G.own,s.cells,s.dir,i))continue;');

const SEED = `
function __seed(G,rnd){
 const {C,R,mask,own,sn}=G;
 let best=null;
 for(let y=0;y<R;y++){let x=0;
  while(x<C){ if(!mask[y*C+x]){x++;continue;} const s=x; while(x<C&&mask[y*C+x])x++; const len=x-s;
   if(!best||len>best.len) best={y,s,len};}}
 if(!best||best.len<9) return null;
 const len=Math.min(8,best.len-1), s0=best.s+best.len-len, y=best.y;
 const cells=[]; for(let k=0;k<len;k++) cells.push(y*C+s0+k);
 const H=sn.length; sn.push({cells:cells.slice(),dir:1,lock:true}); cells.forEach(c=>own[c]=H);
 const atk=[];
 for(let k=0;k<len;k++){
  const c=cells[k], x=c%C;
  for(const dd of [[-1,2],[1,0]]){
   const ya=y+dd[0], yb=y+2*dd[0];
   if(ya<0||yb<0||ya>=R||yb>=R) continue;
   const ca=ya*C+x, cb=yb*C+x;
   if(!mask[ca]||!mask[cb]||own[ca]>=0||own[cb]>=0) continue;
   const id=sn.length; sn.push({cells:[cb,ca],dir:dd[1],lock:true}); own[ca]=id; own[cb]=id; atk.push(id); break;}}
 return {H, atk, cells:len, attackers:atk.length, hcells:cells.slice(), atkHeads:atk.map(id=>({m:sn[id].cells[sn[id].cells.length-1], d:sn[id].dir}))};
}
`;
const M = new Function(SEED + src + '\nreturn {generate,applyTwist,PL,DX,DY};')();
const {generate, applyTwist, PL, DX, DY} = M;

const rayFirst = (G, i) => { const s = G.sn[i], h = s.cells[s.cells.length - 1], d = s.dir;
  let x = h % G.C + DX[d], y = ((h / G.C) | 0) + DY[d];
  while (x >= 0 && y >= 0 && x < G.C && y < G.R) { const o = G.own[y * G.C + x]; if (o >= 0 && o !== i) return o; x += DX[d]; y += DY[d]; }
  return -1; };
function clearsG(G){const own=Int16Array.from(G.own),alive=G.sn.map(()=>true);
 const ray=i=>{const s=G.sn[i],h=s.cells[s.cells.length-1],d=s.dir;let x=h%G.C+DX[d],y=((h/G.C)|0)+DY[d];
  while(x>=0&&y>=0&&x<G.C&&y<G.R){const o=own[y*G.C+x];if(o>=0&&o!==i)return false;x+=DX[d];y+=DY[d];}return true;};
 let left=G.sn.length,prog=true;
 while(prog&&left){prog=false;for(let i=0;i<G.sn.length;i++){if(!alive[i]||!ray(i))continue;alive[i]=false;left--;prog=true;for(const c of G.sn[i].cells)own[c]=-1;}}
 return left===0;}
const exposure = (G, i) => { let n = 0; for (let j = 0; j < G.sn.length; j++) if (j !== i && rayFirst(G, j) === i) n++; return n; };
const K = ['longest', 'central', 'largest'];
function measure(G) {
  const free = [];
  for (let i = 0; i < G.sn.length; i++) {
    const s = G.sn[i]; if (s.frozen || s.shackle || s.cells.length < 2) continue;
    const h = s.cells[s.cells.length - 1], d = s.dir;
    let x = h % G.C + DX[d], y = ((h / G.C) | 0) + DY[d], run = 0, clear = true;
    while (x >= 0 && y >= 0 && x < G.C && y < G.R) { const o = G.own[y * G.C + x]; if (o >= 0 && o !== i) { clear = false; break; } x += DX[d]; y += DY[d]; run++; }
    if (!clear) continue;
    free.push({i, cells: s.cells.length, run, dist: Math.hypot((h % G.C) + .5 - G.C / 2, ((h / G.C) | 0) + .5 - G.R / 2), e: exposure(G, i)});
  }
  if (free.length < 3) return null;
  const mx = Math.max(...free.map(f => f.e)), mn = Math.min(...free.map(f => f.e));
  const pick = {longest: free.slice().sort((p, q) => q.cells - p.cells)[0], central: free.slice().sort((p, q) => p.dist - q.dist)[0], largest: free.slice().sort((p, q) => q.run - p.run)[0]};
  const pen = {}; for (const k of K) pen[k] = mx - pick[k].e;
  return {n: free.length, mx, mn, spread: mx - mn, pen};
}
const rows = [];
for (let L = 1; L <= 100; L++) {
  globalThis.__seedInfo = null;
  const G = generate(PL[L - 1] || L);
  const info = globalThis.__seedInfo;
  let heavyE = -1, heavyCells = 0, survivors = 0, clears = false;
  if (info) {
    const hc = info.hcells[info.hcells.length - 1];
    const hi = G.sn.findIndex(s => s.cells[s.cells.length - 1] === hc && info.hcells.every(c => s.cells.includes(c)));
    if (hi >= 0) { heavyE = exposure(G, hi); heavyCells = G.sn[hi].cells.length; }
    for (const hd of info.atkHeads) {
      const ai = G.sn.findIndex(s => s.cells[s.cells.length - 1] === hd.m && s.dir === hd.d);
      if (ai >= 0 && hi >= 0 && rayFirst(G, ai) === hi) survivors++;
    }
    clears = clearsG(G);
  }
  applyTwist(G, L);
  rows.push({L, m: measure(G), info, heavyE, heavyCells, survivors, clears});
}
const seeded = rows.filter(r => r.info);
console.log('seeded in ' + seeded.length + ' of 100 levels');
console.log('heavy arrow cells at seed: mean ' + (seeded.reduce((a, r) => a + r.info.cells, 0) / Math.max(1, seeded.length)).toFixed(2) +
  ', attackers seeded: mean ' + (seeded.reduce((a, r) => a + r.info.attackers, 0) / Math.max(1, seeded.length)).toFixed(2));
console.log('after every pass: attackers still pointing into the heavy arrow: mean ' +
  (seeded.reduce((a, r) => a + r.survivors, 0) / Math.max(1, seeded.length)).toFixed(2) +
  '; heavy arrow exposure mean ' + (seeded.reduce((a, r) => a + Math.max(0, r.heavyE), 0) / Math.max(1, seeded.length)).toFixed(2) +
  ' max ' + Math.max(...rows.map(r => r.heavyE)));
const agg = sub => { const v = rows.filter(r => r.m).map(r => sub(r.m)); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : NaN; };
console.log('boards that still clear greedily: ' + rows.filter(r => r.clears).length + ' of 100');
console.log('levels with 3+ free arrows: ' + rows.filter(r => r.m).length + '; max exposure ' + agg(m => m.mx).toFixed(2) + '; mean spread ' + agg(m => m.spread).toFixed(2));
for (const k of K) console.log(`penalty by ${k}: mean ${agg(m => m.pen[k]).toFixed(2)}; decoy decisions (pen>=5 and spread>=5): ${rows.filter(r => r.m && r.m.pen[k] >= 5 && r.m.spread >= 5).length} of 100`);
const hist = {}; for (const r of rows) if (r.m) hist[r.m.mx] = (hist[r.m.mx] || 0) + 1;
console.log('per-level max exposure histogram: ' + JSON.stringify(hist));
