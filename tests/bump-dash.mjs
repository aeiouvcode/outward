// The bumped arrow is a third state, and it has to stay readable as one.
//
// A bumped arrow is one the player tapped while it was blocked. It never fades: it keeps
// the blocked dash and gains the heavier stroke, the darker ink and the tail disc, so it
// reads "you already tried this" instead of "this one is free now". This probe taps a real
// blocked arrow through the real touch path, then taps it again, and reads the canvas:
//
//   1. after the first blocked tap the arrow is STILL DASHED (coverage below 0.90 with real
//      gaps in it), heavier than the board median, darker than the free ink, and wearing the
//      tail disc;
//   2. one tap charges one drop: the first tap costs 1, a second tap inside the cooldown
//      costs 0, and a tap after the cooldown costs exactly 1 more.
//
// The dash is measured on the arrow's interior segments only, so the tail disc and the head
// triangle cannot inflate the coverage. Exits non-zero on any failed expectation.
// usage: node tests/bump-dash.mjs [out.json] [level]
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const ROOT = process.cwd(), PORT = +(process.env.PORT || 19011), DBG = PORT + 340;
const OUT = process.argv[2] || '/tmp/bump-dash.json';
const LEVEL = +(process.argv[3] || 8);
const TAG = process.env.TAG || 'bump-dash';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const MIME = {'.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.webmanifest': 'application/manifest+json'};

const server = http.createServer((req, res) => {
  const p = decodeURIComponent(req.url.split('?')[0]);
  const f = path.join(ROOT, p === '/' ? 'index.html' : p);
  if (!f.startsWith(ROOT)) { res.writeHead(403).end(); return; }
  fs.readFile(f, (e, b) => { if (e) { res.writeHead(404).end('nf'); return; }
    res.writeHead(200, {'content-type': MIME[path.extname(f)] || 'application/octet-stream'}); res.end(b); });
});
const BASE = process.env.LIVE_URL || `http://127.0.0.1:${PORT}/index.html`;
await new Promise(r => server.listen(PORT, r));
const chrome = spawn('/usr/bin/google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu',
  `--remote-debugging-port=${DBG}`, `--user-data-dir=/tmp/outward-${TAG}-profile`, '--no-first-run',
  '--no-default-browser-check', '--disable-extensions', '--hide-scrollbars',
  '--autoplay-policy=no-user-gesture-required', 'about:blank'], {stdio: ['ignore', 'ignore', 'pipe']});
async function waitFor(fn, tries = 200, ms = 100) { for (let i = 0; i < tries; i++) { try { const v = await fn(); if (v) return v; } catch {} await sleep(ms); } throw new Error('timeout'); }
class CDP {
  constructor(url) {
    this.ws = new WebSocket(url); this.id = 0; this.p = new Map(); this.logs = [];
    this.ready = new Promise((res, rej) => { this.ws.addEventListener('open', () => res()); this.ws.addEventListener('error', () => rej(new Error('ws'))); });
    this.ws.addEventListener('message', ev => { const m = JSON.parse(ev.data);
      if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') this.logs.push(m.params.entry.text);
      if (m.id && this.p.has(m.id)) { const {res, rej} = this.p.get(m.id); this.p.delete(m.id); m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result); } });
  }
  async send(method, params) { await this.ready; const id = ++this.id; this.ws.send(JSON.stringify({id, method, params: params || {}})); return new Promise((res, rej) => this.p.set(id, {res, rej})); }
  async ev(expr) { const r = await this.send('Runtime.evaluate', {expression: expr, returnByValue: true, awaitPromise: true}); if (r.exceptionDetails) throw new Error('eval: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text)); return r.result.value; }
}
const page = await waitFor(async () => { const a = await (await fetch(`http://127.0.0.1:${DBG}/json`)).json(); return a.find(x => x.type === 'page') || null; });
const c = new CDP(page.webSocketDebuggerUrl);
await c.send('Page.enable'); await c.send('Runtime.enable'); await c.send('Log.enable');
const VW = +(process.env.VW || 412), VH = +(process.env.VH || 915), VDPR = +(process.env.VDPR || 2.625);
await c.send('Emulation.setDeviceMetricsOverride', {width: VW, height: VH, deviceScaleFactor: VDPR, mobile: true});
await c.send('Emulation.setTouchEmulationEnabled', {enabled: true, maxTouchPoints: 5});

async function tapXY(x, y) {
  await c.send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: [{x, y, id: 1, radiusX: 6, radiusY: 6, force: 1}]});
  await sleep(25);
  await c.send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []});
  await sleep(20);
}
async function tapCell(idx) { const [x, y] = await c.ev(`__outward.cellCenter(${idx})`); await tapXY(x, y); }
async function shot(name) {
  const r = await c.send('Page.captureScreenshot', {format: 'png'});
  const p = `/downloads/outward-${TAG}-${name}.png`;
  fs.writeFileSync(p, Buffer.from(r.data, 'base64')); return p;
}

// Same reader the cue instrument uses: half-device-pixel sampling along a segment list,
// ink is anything far enough from the paper, core ink is the dark stroke centre.
const INSTALL = `window.__rdr=(()=>{
 const P=[243,235,221];
 const dst=(r,g,b)=>Math.abs(r-P[0])+Math.abs(g-P[1])+Math.abs(b-P[2]);
 function px(img,W,H,x,y){x=Math.round(x);y=Math.round(y);if(x<0||y<0||x>=W||y>=H)return null;const i=(y*W+x)*4;return [img[i],img[i+1],img[i+2],img[i+3]];}
 function feat(img,W,H,segs){
  const step=.5;let tot=0,ink=0,ws=0,wn=0,cr=0,cg=0,cb=0,cn=0;
  let on=[],off=[],con=0,coff=0,cur=null;
  const isInk=(x,y)=>{const q=px(img,W,H,x,y);return !!q&&q[3]>=8&&dst(q[0],q[1],q[2])>60};
  const isCore=(x,y)=>{const q=px(img,W,H,x,y);return !!q&&q[3]>=8&&dst(q[0],q[1],q[2])>200};
  for(const [x0,y0,x1,y1] of segs){
   const len=Math.hypot(x1-x0,y1-y0),n=Math.max(1,Math.round(len/step)),nx=(x1-x0)/len,ny=(y1-y0)/len;
   for(let t=0;t<=n;t++){const x=x0+(x1-x0)*t/n,y=y0+(y1-y0)*t/n;tot++;
    const on_=isInk(x,y);
    if(on_!==cur){if(cur===true)on.push(con),con=0;else if(cur===false)off.push(coff),coff=0;cur=on_}
    if(on_){ink++;con+=len/n}else coff+=len/n;
    if(isCore(x,y)){const q=px(img,W,H,x,y);cr+=q[0];cg+=q[1];cb+=q[2];cn++;
     let w=step;
     for(const sgn of [1,-1]){let k=step;while(k<=8&&isCore(x+(-ny)*sgn*k,y+nx*sgn*k)){w+=step;k+=step}}
     ws+=w;wn++}
   }}
  if(cur===true&&con>0)on.push(con);else if(cur===false&&coff>0)off.push(coff);
  const mean=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:0;
  return {coverage:tot?+(ink/tot).toFixed(3):0,width:wn?+(ws/wn).toFixed(2):0,
   rgb:cn?[Math.round(cr/cn),Math.round(cg/cn),Math.round(cb/cn)]:[0,0,0],
   on:on.length?+mean(on).toFixed(2):null,off:off.length?+mean(off).toFixed(2):null,
   gaps:off.length,offMin:off.length?+Math.min.apply(null,off).toFixed(2):null,
   offMax:off.length?+Math.max.apply(null,off).toFixed(2):null};
 }
 // ink density inside a disc: 1.0 is a filled disc, a bare stroke through the same area is low
 function disc(img,W,H,cx,cy,R){
  let hit=0,tot=0;
  for(let y=Math.round(cy-R);y<=cy+R;y++)for(let x=Math.round(cx-R);x<=cx+R;x++){
   if(Math.hypot(x-cx,y-cy)>R)continue;tot++;
   const q=px(img,W,H,x,y);if(q&&q[3]>=8&&dst(q[0],q[1],q[2])>60)hit++;}
  return tot?+(hit/tot).toFixed(3):0;
 }
 return {feat,disc};
})();'ok'`;

// One arrow's interior dash reading plus its tail disc and stroke width. Interior segments
// only (j=1..n-2) so the head triangle and the tail disc stay out of the dash numbers.
const MEASURE = i => `(()=>{
 const G=__outward.G, s=G.sn[${i}], cv=document.getElementById('cv'), ctx=cv.getContext('2d');
 const dpr=cv.width/cv.getBoundingClientRect().width, cell=cv.width/G.C;
 const img=ctx.getImageData(0,0,cv.width,cv.height).data, W=cv.width, H=cv.height;
 const cxp=k=>((k%G.C)+.5)*cell, cyp=k=>(((k/G.C)|0)+.5)*cell;
 const segAll=[],segIn=[];
 for(let j=0;j<s.cells.length-1;j++){
  const q=[cxp(s.cells[j]),cyp(s.cells[j]),cxp(s.cells[j+1]),cyp(s.cells[j+1])];
  segAll.push(q); if(j>=1&&j<=s.cells.length-3)segIn.push(q);}
 const fAll=__rdr.feat(img,W,H,segAll), fIn=segIn.length?__rdr.feat(img,W,H,segIn):null;
 const rr=Math.max(2.2,cell*.17)*1.0;
 const tail=__rdr.disc(img,W,H,cxp(s.cells[0]),cyp(s.cells[0]),Math.max(3,cell*.17));
 const body=__rdr.disc(img,W,H,cxp(s.cells[(s.cells.length/2)|0]),cyp(s.cells[(s.cells.length/2)|0]),Math.max(3,cell*.17));
 return {i:${i},red:!!s.red,alive:!!s.alive,blocked:(()=>{const h=s.cells[s.cells.length-1],d=s.dir,DX=[0,1,0,-1],DY=[-1,0,1,0];
   let x=h%G.C+DX[d],y=((h/G.C)|0)+DY[d];while(x>=0&&y>=0&&x<G.C&&y<G.R){const o=G.own[y*G.C+x];if(o>=0&&o!==${i})return true;x+=DX[d];y+=DY[d]}return false})(),
  cells:s.cells.length, interiorSegments:segIn.length,
  all:fAll, dash:fIn||fAll, tailDisc:tail, bodyDisc:body, cellCss:+(cell/dpr).toFixed(2), dpr:+dpr.toFixed(2)};
})()`;

const NEXT_BLOCKED = `(()=>{const G=__outward.G,C=G.C,R=G.R,DX=[0,1,0,-1],DY=[-1,0,1,0];
 const own=new Int16Array(C*R).fill(-1);G.sn.forEach((s,i)=>{if(s.alive)for(const x of s.cells)own[x]=i});
 const ok=i=>{const s=G.sn[i],h=s.cells[s.cells.length-1],d=s.dir;let x=h%C+DX[d],y=((h/C)|0)+DY[d];
  while(x>=0&&y>=0&&x<C&&y<R){const o=own[y*C+x];if(o>=0&&o!==i)return false;x+=DX[d];y+=DY[d]}return true};
 for(let i=0;i<G.sn.length;i++){const s=G.sn[i];
  if(!s.alive||s.moving||s.frozen||s.shackle||s.red||s.cells.length<4)continue;if(!ok(i))return {i,cell:s.cells[s.cells.length-1]}}
 return null})()`;
const NEXT_FREE = `(()=>{const G=__outward.G,C=G.C,R=G.R,DX=[0,1,0,-1],DY=[-1,0,1,0];
 const own=new Int16Array(C*R).fill(-1);G.sn.forEach((s,i)=>{if(s.alive)for(const x of s.cells)own[x]=i});
 const ok=i=>{const s=G.sn[i],h=s.cells[s.cells.length-1],d=s.dir;let x=h%C+DX[d],y=((h/C)|0)+DY[d];
  while(x>=0&&y>=0&&x<C&&y<R){const o=own[y*C+x];if(o>=0&&o!==i)return false;x+=DX[d];y+=DY[d]}return true};
 for(let i=0;i<G.sn.length;i++){const s=G.sn[i];
  if(!s.alive||s.moving||s.frozen||s.shackle||s.red||s.cells.length<4)continue;if(ok(i))return i}
 return -1})()`;
const STATE = `({misses:__outward.misses,hearts:__outward.hearts,maxH:__outward.maxH,moves:__outward.moves,done:__outward.done,L:__outward.L})`;

await c.send('Page.navigate', {url: `${BASE}?level=${LEVEL}&skip`});
await waitFor(async () => await c.ev('!!(window.__outward && __outward.G && __outward.G.sn && __outward.G.sn.length)'));
await sleep(600);
// the twist sheet (levels %20) swallows taps
await c.ev(`(()=>{for(const id of ['title','twist','win','lose']){const el=document.getElementById(id);if(el&&el.classList.contains('on'))el.classList.remove('on')}return 1})()`);
await sleep(200);
await c.ev(INSTALL);
const ink = await c.ev(`(()=>{const cv=document.getElementById('cv'),x=cv.getContext('2d');
 const d=x.getImageData(0,0,cv.width,cv.height).data;let n=0;for(let i=3;i<d.length;i+=4)if(d[i]>8)n++;return n})()`);
if (!(ink > 10000)) { console.error('canvas is blank: ' + ink + ' inked pixels'); chrome.kill(); server.close(); process.exit(1); }

const target = await c.ev(NEXT_BLOCKED);
if (!target) { console.error('no blocked arrow with 4+ cells on level ' + LEVEL); chrome.kill(); server.close(); process.exit(1); }
const freeRef = await c.ev(NEXT_FREE);
const boardShot = await shot(`L${LEVEL}-01-board`);
const atRest = await c.ev(MEASURE(target.i));
const freeAtRest = freeRef >= 0 ? await c.ev(MEASURE(freeRef)) : null;
const m0 = await c.ev('__outward.misses');
const h0 = await c.ev('__outward.hearts');

// ---- tap 1: the blocked tap that makes it bumped
await tapCell(target.cell);
await sleep(200);
const afterTap1 = await c.ev(STATE);
// ---- tap 2: immediately, inside the cooldown. The published rule charges one mistake per
// arrow per bump, so this one must cost nothing.
await tapCell(target.cell);
await sleep(200);
const afterTap2 = await c.ev(STATE);
const midShot = await shot(`L${LEVEL}-02-bumped-early`);

// ---- wait out the bump and the flash, then read the pixels
await waitFor(async () => await c.ev(`(()=>{const s=__outward.G.sn[${target.i}];return !s.bump})()`), 100, 100);
await sleep(900);
const bumped = await c.ev(MEASURE(target.i));
const freeNow = freeRef >= 0 ? await c.ev(MEASURE(freeRef)) : null;
const settledShot = await shot(`L${LEVEL}-03-bumped-settled`);

// ---- tap 3: after the cooldown. It is still blocked, so it costs exactly one more drop.
const coolLeft = await c.ev(`(()=>{const s=__outward.G.sn[${target.i}];return Math.max(0,Math.round((s.cool||0)-performance.now()))})()`);
if (coolLeft > 0) await sleep(coolLeft + 120);
await tapCell(target.cell);
await sleep(300);
const afterTap3 = await c.ev(STATE);
const finalShot = await shot(`L${LEVEL}-04-after-third-tap`);

// ---- median stroke width over the plain arrows, so "heavier" is measured, not assumed
const medWidth = await c.ev(`(()=>{const G=__outward.G, cv=document.getElementById('cv'), ctx=cv.getContext('2d');
 const dpr=cv.width/cv.getBoundingClientRect().width, cell=cv.width/G.C;
 const img=ctx.getImageData(0,0,cv.width,cv.height).data, W=cv.width, H=cv.height;
 const cxp=k=>((k%G.C)+.5)*cell, cyp=k=>(((k/G.C)|0)+.5)*cell;
 const w=[];
 for(let i=0;i<G.sn.length;i++){const s=G.sn[i];if(!s.alive||s.moving||s.frozen||s.shackle||s.red||s.cells.length<4)continue;
  const segs=[];for(let j=1;j<s.cells.length-2;j++)segs.push([cxp(s.cells[j]),cyp(s.cells[j]),cxp(s.cells[j+1]),cyp(s.cells[j+1])]);
  if(!segs.length)continue;w.push(__rdr.feat(img,W,H,segs).width)}
 w.sort((a,b)=>a-b);return w.length?+w[Math.floor((w.length-1)/2)].toFixed(2):null})()`);

const d = bumped.dash, f = freeNow ? freeNow.dash : null;
const darker = freeNow ? (d.rgb[0] + d.rgb[1] + d.rgb[2]) < (f.rgb[0] + f.rgb[1] + f.rgb[2]) : null;
const heavier = medWidth ? +(d.width / medWidth).toFixed(2) : null;
const discRatio = freeNow ? +(bumped.tailDisc / Math.max(.001, freeNow.tailDisc)).toFixed(2) : null;

const checks = {
  'bumped arrow is still dashed (interior coverage < 0.90)': {got: d.coverage, pass: d.coverage < 0.90},
  'the dash has real gaps (gap count >= 2, widest >= 0.5 device px)': {got: {gaps: d.gaps, offMax: d.offMax}, pass: d.gaps >= 2 && d.offMax !== null && d.offMax >= 0.5},
  'bumped stroke is heavier than the board median (> 1.30x)': {got: {width: d.width, median: medWidth, ratio: heavier}, pass: heavier !== null && heavier > 1.30},
  'bumped ink is darker than free ink': {got: {bumped: d.rgb, free: f && f.rgb}, pass: darker === true},
  'tail disc is present (>= 2.5x the ink density of a free tail)': {got: {bumped: bumped.tailDisc, free: freeNow && freeNow.tailDisc, ratio: discRatio}, pass: discRatio !== null && discRatio >= 2.5},
  'first blocked tap charges exactly one drop': {got: {misses: [m0, afterTap1.misses], hearts: [h0, afterTap1.hearts]}, pass: afterTap1.misses === m0 + 1 && afterTap1.hearts === h0 - 1},
  'a second tap inside the cooldown charges nothing': {got: {misses: [afterTap1.misses, afterTap2.misses]}, pass: afterTap2.misses === afterTap1.misses},
  'a tap after the cooldown charges exactly one more drop': {got: {misses: [afterTap2.misses, afterTap3.misses], hearts: [afterTap2.hearts, afterTap3.hearts]}, pass: afterTap3.misses === afterTap2.misses + 1 && afterTap3.hearts === afterTap2.hearts - 1}
};
const failed = Object.entries(checks).filter(([, v]) => !v.pass).map(([k]) => k);
const res = {tag: TAG, level: LEVEL, viewport: `${VW}x${VH}@${VDPR}`, ink,
  target: {arrow: target.i, cell: target.cell, cells: atRest.cells, interiorSegments: atRest.interiorSegments},
  freeRef: freeRef >= 0 ? {arrow: freeRef, cells: freeAtRest.cells} : null,
  atRest: {dash: atRest.dash, tailDisc: atRest.tailDisc},
  bumped: {dash: bumped.dash, all: bumped.all, tailDisc: bumped.tailDisc, bodyDisc: bumped.bodyDisc},
  free: freeNow ? {dash: freeNow.dash, tailDisc: freeNow.tailDisc} : null,
  medianWidth: medWidth,
  drops: {start: m0, afterFirstTap: afterTap1.misses, afterSecondTap: afterTap2.misses, afterThirdTap: afterTap3.misses,
    hearts: [h0, afterTap1.hearts, afterTap2.hearts, afterTap3.hearts], maxH: afterTap3.maxH},
  checks, failed,
  shots: {board: boardShot, early: midShot, settled: settledShot, final: finalShot},
  logs: c.logs};
fs.writeFileSync(OUT, JSON.stringify(res, null, 1));
console.log(JSON.stringify({level: LEVEL, target: res.target, bumped: res.bumped.dash, free: res.free && res.free.dash,
  medianWidth: medWidth, drops: res.drops, checks: Object.fromEntries(Object.entries(checks).map(([k, v]) => [k, v.pass])),
  failed, shots: res.shots}, null, 1));
chrome.kill(); server.close();
process.exit(failed.length ? 1 : 0);
