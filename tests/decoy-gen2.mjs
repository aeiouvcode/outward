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
src = src.replace(MARK, 'if (typeof __plant === "function") { globalThis.__plantInfo=null; for(let __k=0;__k<5&&!globalThis.__plantInfo;__k++){globalThis.__plantInfo=__plant(G,r,__k);} globalThis.__stage0 = __snap(G); }\n ' + MARK);
const STUCK = 'const stuck=stuckSet(G);if(!stuck.length)break;';
if (!src.includes(STUCK)) throw new Error('stuck-set call missing');
src = src.replace(STUCK, 'const __all=stuckSet(G);if(!__all.length)break;const __lk=globalThis.__locked;const stuck=__lk?__all.filter(i=>!__lk.has(i)):__all;if(!stuck.length)break;');
const FREE = '// Free-set pass.', MOVE = '// Cell-moving pass.';
if (!src.includes(FREE) || !src.includes(MOVE)) throw new Error('pass markers missing');
src = src.replace(FREE, 'globalThis.__stage1 = __snap(G);\n ' + FREE);
src = src.replace(MOVE, 'globalThis.__stage2 = __snap(G);\n ' + MOVE);
src = src.replace('G.headDir=headDir;return G}', 'globalThis.__stage3 = __snap(G);G.headDir=headDir;return G}');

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
function __snap(G){return G.sn.map(s=>({h:s.cells[s.cells.length-1],d:s.dir}));}
function __plant(G,rnd,which){
 const __st=G.sn.map(s=>({cells:s.cells.slice(),dir:s.dir}));
 const __restore=()=>{G.sn.forEach((s,i)=>{s.cells=__st[i].cells.slice();s.dir=__st[i].dir;});__reindex(G);};
 const cands=[];
 for(let i=0;i<G.sn.length;i++){const s=G.sn[i];if(s.cells.length<6||s.cells.length>9)continue;
  if(__rayFirst(G,i)>=0)continue;
  const h=s.cells[s.cells.length-1],x=h%G.C,y=(h/G.C)|0;
  const dist=Math.hypot(x+.5-G.C/2,y+.5-G.R/2)/Math.min(G.C,G.R);
  const per=__perim(G,i);
  if(per<5)continue;
  if(dist<0.18)continue;
  cands.push({i,per,dist});}
 cands.sort((p,q)=>(q.per-p.per)||(q.dist-p.dist));
 if(!cands.length){__restore();return null;}
 if(which>=cands.length){__restore();return null;}
 const H=cands[which].i, hcells=G.sn[H].cells.slice();
 const adj=new Map();
 for(const c of hcells){const cx=c%G.C,cy=(c/G.C)|0;
  for(let d=0;d<4;d++){const mx=cx-DX[d],my=cy-DY[d];if(mx<0||my<0||mx>=G.C||my>=G.R)continue;
   const m=my*G.C+mx,o=G.own[m];if(o<0||o===H)continue;if(!adj.has(m))adj.set(m,d);}}
 const owners=new Set([...adj.keys()].map(m=>G.own[m]));
 for(const [m,d] of adj){const qx=(m%G.C)-DX[d],qy=((m/G.C)|0)-DY[d];
  if(qx<0||qy<0||qx>=G.C||qy>=G.R)continue;const o=G.own[qy*G.C+qx];if(o>=0&&o!==H)owners.add(o);}
 const own=[...owners];
 if(own.length<2||own.length>10){__restore();return null;}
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
 if(chains.length<2){__restore();return null;}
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
 if(pool.size||all.length!==own.length){__restore();{__restore();return null;}}
 all.forEach((cells,k)=>{G.sn[own[k]].cells=cells.slice();G.sn[own[k]].dir=__dirOf(G,cells);});
 __reindex(G);
 if(__rayFirst(G,H)>=0){__restore();{__restore();return null;}}
 globalThis.__locked=new Set([H,...own]);
 if(process.env.DBG){console.log('  PLACED H='+H+' chains='+chains.length+' parts='+parts.length);
  chains.forEach(ch=>{const sn=G.sn.find(s=>s.cells[s.cells.length-1]===ch[1]);console.log('    chain '+ch.join('+')+' -> head '+ch[1]+' dir '+__dirOf(G,ch)+' ; found head '+(sn?sn.cells[sn.cells.length-1]:'none')+' dir '+(sn?sn.dir:'-'));});}
 return {H, heads:chains.map(ch=>({m:ch[ch.length-1], d:__dirOf(G,ch)})), cells:hcells.length, per:cands[which].per, chains:chains.length, hcells:hcells.slice()};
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
  const obv = {}; for (const k of K) obv[k] = pick[k].e;
  return {n: free.length, mx, mn, spread: mx - mn, pen, obv};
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
  const surv = st => { let n = 0; if (info && st) for (const hd of info.heads) if (st.some(e => e.h === hd.m && e.d === hd.d)) n++; return n; };
  globalThis.__locked = null;
  const s0 = surv(globalThis.__stage0);
  const s1 = surv(globalThis.__stage1), s2 = surv(globalThis.__stage2), s3 = surv(globalThis.__stage3);
  globalThis.__stage1 = globalThis.__stage2 = globalThis.__stage3 = null;
  const survived = s3;
  const heavyStill = info ? G.sn.findIndex(sn => sn.cells[sn.cells.length - 1] === info.hcells[info.hcells.length - 1] && info.hcells.every(c => sn.cells.includes(c))) : -1;
  rows.push({L, arrows: G.sn.length, m, info, survived, heavyStill, s0, s1, s2, s3});
}
// survival: a planted chain head that still owns its head cell pointing into the heavy arrow
const withInfo = rows.filter(r => r.info);
console.log('levels where the plant fired: ' + withInfo.length + ' of 100');
console.log('comb arrows planted: ' + withInfo.reduce((a, r) => a + r.info.chains, 0));
console.log('  still present immediately after planting: ' + withInfo.reduce((a, r) => a + r.s0, 0) +
  ' of ' + withInfo.reduce((a, r) => a + r.info.chains, 0));
console.log('  surviving after the repair loop: ' + withInfo.reduce((a, r) => a + r.s1, 0) +
  '; after the free-set pass: ' + withInfo.reduce((a, r) => a + r.s2, 0) +
  '; after the cell-moving pass: ' + withInfo.reduce((a, r) => a + r.s3, 0));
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
for (const r of rows.filter(r => r.m && r.m.mx >= 5)) {
  console.log(`  L${r.L}: max ${r.m.mx} min ${r.m.mn} spread ${r.m.spread} free ${r.m.n} obvious-e longest ${r.m.obv.longest} central ${r.m.obv.central} largest ${r.m.obv.largest}`);
}
const hist = {};
for (const r of rows) if (r.m) { const k = r.m.mx; hist[k] = (hist[k] || 0) + 1; }
console.log('per-level max exposure histogram: ' + JSON.stringify(hist));
