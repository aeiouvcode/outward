// Placement first: the comb goes in before the repair loop, so the loop that already exists
// makes the board clearable around it instead of fighting a board that is already solved.
//
// This does not touch index.html. The pure level source is sliced out of the page and the plant
// is injected at one point: after the initial partition, before "repair until the greedy solver
// clears everything". Everything after that - the repair loop, the free-set pass, the cell-moving
// pass - runs unchanged, so the acceptance measurement is on the board that comes out the far
// end, which is the only one that matters.
//
// usage: node tests/decoy-gen2.mjs
import fs from 'node:fs';
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const a = html.indexOf('const DX=[0,1,0,-1]'), b = html.indexOf('// ---------- state + rendering');
if (a < 0 || b < 0) throw new Error('could not locate the pure level code');
let src = html.slice(a, b);
const MARK = '// repair until the greedy solver clears everything';
if (!src.includes(MARK)) throw new Error('repair loop marker missing');
src = src.replace(MARK, 'if (typeof __plant === "function") globalThis.__plantInfo = __plant(G, r);\n ' + MARK);

const PLANT = `
function __rayFirst(G,i){const s=G.sn[i],h=s.cells[s.cells.length-1],d=s.dir;let x=h%G.C+DX[d],y=((h/G.C)|0)+DY[d];
 while(x>=0&&y>=0&&x<G.C&&y<G.R){const o=G.own[y*G.C+x];if(o>=0&&o!==i)return o;x+=DX[d];y+=DY[d];}return -1;}
function __exposure(G,i){let n=0;for(let j=0;j<G.sn.length;j++)if(j!==i&&__rayFirst(G,j)===i)n++;return n;}
function __dirOf(G,cells){const d=cells[cells.length-1]-cells[cells.length-2];return d===1?1:d===-1?3:d===G.C?2:0;}
function __reindex(G){G.own.fill(-1);G.sn.forEach((s,i)=>s.cells.forEach(c=>G.own[c]=i));}
function __selfCross(G,cells,dir){const h=cells[cells.length-1],set=new Set(cells);let x=h%G.C+DX[dir],y=((h/G.C)|0)+DY[dir];
 while(x>=0&&y>=0&&x<G.C&&y<G.R){if(set.has(y*G.C+x))return true;x+=DX[dir];y+=DY[dir];}return false;}
function __perim(G,i){const s=G.sn[i];let n=0;for(const c of s.cells){const cx=c%G.C,cy=(c/G.C)|0;
 for(let d=0;d<4;d++){const nx=cx+DX[d],ny=cy+DY[d];if(nx<0||ny<0||nx>=G.C||ny>=G.R)continue;const o=G.own[ny*G.C+nx];if(o>=0&&o!==i)n++;}}return n;}
function __grow(G,pool,seed,maxLen,rnd){const path=[seed];pool.delete(seed);let cur=seed;
 while(path.length<maxLen){const x=cur%G.C,y=(cur/G.C)|0,opts=[];
  for(let d=0;d<4;d++){const nx=x+DX[d],ny=y+DY[d];if(nx<0||ny<0||nx>=G.C||ny>=G.R)continue;const n=ny*G.C+nx;if(pool.has(n))opts.push(n);}
  if(!opts.length)break;cur=opts[Math.floor(rnd()*opts.length)];pool.delete(cur);path.push(cur);}
 return path;}
function __plant(G,rnd){
 const cands=[];
 for(let i=0;i<G.sn.length;i++){const s=G.sn[i];if(s.cells.length<2||s.cells.length>6)continue;
  if(__rayFirst(G,i)>=0)continue;
  const h=s.cells[s.cells.length-1],x=h%G.C,y=(h/G.C)|0;
  const dist=Math.hypot(x+.5-G.C/2,y+.5-G.R/2)/Math.min(G.C,G.R);
  const per=__perim(G,i);
  if(per<5)continue;
  cands.push({i,per,dist});}
 cands.sort((p,q)=>(q.per-p.per)||(q.dist-p.dist));
 if(!cands.length)return null;
 const H=cands[0].i, hcells=G.sn[H].cells.slice();
 const adj=new Map();
 for(const c of hcells){const cx=c%G.C,cy=(c/G.C)|0;
  for(let d=0;d<4;d++){const mx=cx-DX[d],my=cy-DY[d];if(mx<0||my<0||mx>=G.C||my>=G.R)continue;
   const m=my*G.C+mx,o=G.own[m];if(o<0||o===H)continue;if(!adj.has(m))adj.set(m,d);}}
 const owners=new Set([...adj.keys()].map(m=>G.own[m]));
 for(const [m,d] of adj){const qx=(m%G.C)-DX[d],qy=((m/G.C)|0)-DY[d];
  if(qx<0||qy<0||qx>=G.C||qy>=G.R)continue;const o=G.own[qy*G.C+qx];if(o>=0&&o!==H)owners.add(o);}
 const own=[...owners];
 if(own.length<2||own.length>10)return null;
 const patch=new Set();for(const o of own)for(const q of G.sn[o].cells)patch.add(q);
 const used=new Set(),chains=[];
 for(const [m,d] of adj){if(chains.length>=Math.min(6,own.length))break;
  const qx=(m%G.C)-DX[d],qy=((m/G.C)|0)-DY[d];if(qx<0||qy<0||qx>=G.C||qy>=G.R)continue;
  const q=qy*G.C+qx;if(!patch.has(q)||used.has(q)||used.has(m))continue;
  used.add(q);used.add(m);chains.push([q,m]);}
 // one side per line: opposing attackers deadlock across the heavy arrow's own cells
 {const side=new Map();
  for(let k=chains.length-1;k>=0;k--){const [q,m]=chains[k];const d=__dirOf(G,[q,m]);
   const horiz=(d===1||d===3),line=horiz?((m/G.C)|0):(m%G.C);
   const s=horiz?(d===1?'W':'E'):(d===2?'N':'S'),key=(horiz?'h':'v')+line;
   if(!side.has(key))side.set(key,s);else if(side.get(key)!==s)chains.splice(k,1);}}
 if(chains.length<2)return null;
 for(const o of own)G.sn[o].cells=[];
 const pool=new Set([...patch].filter(c=>!used.has(c)));
 const freeSlots=own.length-chains.length, parts=[];
 for(let k=0;k<freeSlots&&pool.size;k++){const p=__grow(G,pool,[...pool][0],99,rnd);if(p.length>=2)parts.push(p);else pool.add(p[0]);}
 let guard=0;
 while(pool.size&&guard++<400){let placed=false;
  for(const c of [...pool]){for(const tgt of chains.concat(parts)){if(!tgt.length)continue;
   const t=tgt[0],tx=t%G.C,ty=(t/G.C)|0,cx=c%G.C,cy=(c/G.C)|0;
   if(Math.abs(tx-cx)+Math.abs(ty-cy)===1){tgt.unshift(c);pool.delete(c);placed=true;break;}}
   if(placed)break;}
  if(!placed)break;}
 const all=chains.concat(parts);
 if(pool.size||all.length!==own.length)return null;
 all.forEach((cells,k)=>{G.sn[own[k]].cells=cells.slice();G.sn[own[k]].dir=__dirOf(G,cells);});
 __reindex(G);
 return {H, heads:chains.map(ch=>({m:ch[1], d:__dirOf(G,ch)})), cells:hcells.length, per:cands[0].per, chains:chains.length, hcells:hcells.slice()};
}
`;
const M = new Function(PLANT + src + '\nreturn {generate,applyTwist,PL,DX,DY,__exposure,__rayFirst,__perim};')();
const {generate, applyTwist, PL, DX, DY, __exposure, __rayFirst} = M;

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
    free.push({i, cells: s.cells.length, run, dist: Math.hypot((h % G.C) + .5 - G.C / 2, ((h / G.C) | 0) + .5 - G.R / 2), e: __exposure(G, i)});
  }
  if (free.length < 3) return null;
  const mx = Math.max(...free.map(f => f.e)), mn = Math.min(...free.map(f => f.e));
  const pick = {longest: free.slice().sort((p, q) => q.cells - p.cells)[0], central: free.slice().sort((p, q) => p.dist - q.dist)[0], largest: free.slice().sort((p, q) => q.run - p.run)[0]};
  const pen = {}; for (const k of K) pen[k] = mx - pick[k].e;
  return {n: free.length, mx, mn, spread: mx - mn, pen};
}

const rows = [];
for (let L = 1; L <= 100; L++) {
  const seed = L * 104729 + 7;
  let planted = null;
  globalThis.__plantInfo = null;
  const G = generate(PL[L - 1] || L);
  const info = globalThis.__plantInfo;
  applyTwist(G, L);
  const m = measure(G);
  let survived = 0;
  if (info) for (const hd of info.heads) {
    for (const sn of G.sn) {
      const h = sn.cells[sn.cells.length - 1];
      if (h === hd.m && sn.dir === hd.d) { survived++; break; }
    }
  }
  const heavyStill = info ? G.sn.findIndex(sn => sn.cells[sn.cells.length - 1] === info.hcells[info.hcells.length - 1] && info.hcells.every(c => sn.cells.includes(c))) : -1;
  rows.push({L, arrows: G.sn.length, m, info, survived, heavyStill});
}
// survival: a planted chain head that still owns its head cell pointing into the heavy arrow
const withInfo = rows.filter(r => r.info);
console.log('levels where the plant fired: ' + withInfo.length + ' of 100');
console.log('comb arrows planted: ' + withInfo.reduce((a, r) => a + r.info.chains, 0) +
  '; still the same head and direction after the repair loop: ' + withInfo.reduce((a, r) => a + r.survived, 0));
console.log('heavy arrow still intact after the repair loop: ' + withInfo.filter(r => r.heavyStill >= 0).length + ' of ' + withInfo.length);
console.log('heavy arrow cells: mean ' + (withInfo.reduce((a, r) => a + r.info.cells, 0) / Math.max(1, withInfo.length)).toFixed(2) +
  ', perimeter at plant time: mean ' + (withInfo.reduce((a, r) => a + r.info.per, 0) / Math.max(1, withInfo.length)).toFixed(2));
const agg = sub => { const v = rows.filter(r => r.m).map(r => sub(r.m)); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : NaN; };
console.log('levels with 3+ free arrows: ' + rows.filter(r => r.m).length);
console.log('max exposure on any arrow: ' + agg(m => m.mx).toFixed(2) + '; mean spread ' + agg(m => m.spread).toFixed(2));
for (const k of K) {
  console.log(`penalty by ${k}: mean ${agg(m => m.pen[k]).toFixed(2)}; decoy decisions (pen>=5 and spread>=5): ${rows.filter(r => r.m && r.m.pen[k] >= 5 && r.m.spread >= 5).length} of 100`);
}
console.log('levels with spread>=2.6 and every penalty<=1.0: ' + rows.filter(r => r.m && r.m.spread >= 2.6 && Math.max(...K.map(k => r.m.pen[k])) <= 1.0).length);
const hist = {};
for (const r of rows) if (r.m) { const k = r.m.mx; hist[k] = (hist[k] || 0) + 1; }
console.log('per-level max exposure histogram: ' + JSON.stringify(hist));
