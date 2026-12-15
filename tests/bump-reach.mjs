// A free arrow must not wear the blocked cue, even if the player already tried it.
//
// The board has two independent things to say about an arrow: whether its path is clear now
// (the dash) and whether the player has already tried it (the weight, the darker ink, the
// tail disc). This probe takes an arrow that is blocked by exactly one other arrow, taps it
// so it becomes bumped, then clears its blocker with a legal tap. The arrow is free now, so
// the dash must go and the history marks must stay.
// usage: node tests/bump-reach.mjs [out.json] [level]
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const ROOT = process.cwd(), PORT = +(process.env.PORT || 19081), DBG = PORT + 340;
const OUT = process.argv[2] || '/tmp/bump-reach.json';
const LEVEL = +(process.argv[3] || 8);
const TAG = process.env.TAG || 'bump-reach';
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

async function tapCell(idx) {
  const [x, y] = await c.ev(`__outward.cellCenter(${idx})`);
  await c.send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: [{x, y, id: 1, radiusX: 6, radiusY: 6, force: 1}]});
  await sleep(25);
  await c.send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []});
  await sleep(20);
}
async function shot(name) {
  const r = await c.send('Page.captureScreenshot', {format: 'png'});
  const p = `/downloads/outward-${TAG}-${name}.png`;
  fs.writeFileSync(p, Buffer.from(r.data, 'base64')); return p;
}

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
   gaps:off.length,offMax:off.length?+Math.max.apply(null,off).toFixed(2):null};
 }
 function disc(img,W,H,cx,cy,R){
  let hit=0,tot=0;
  for(let y=Math.round(cy-R);y<=cy+R;y++)for(let x=Math.round(cx-R);x<=cx+R;x++){
   if(Math.hypot(x-cx,y-cy)>R)continue;tot++;
   const q=px(img,W,H,x,y);if(q&&q[3]>=8&&dst(q[0],q[1],q[2])>60)hit++;}
  return tot?+(hit/tot).toFixed(3):0;
 }
 return {feat,disc};
})();'ok'`;

const MEASURE = i => `(()=>{
 const G=__outward.G, s=G.sn[${i}], cv=document.getElementById('cv'), ctx=cv.getContext('2d');
 const dpr=cv.width/cv.getBoundingClientRect().width, cell=cv.width/G.C;
 const img=ctx.getImageData(0,0,cv.width,cv.height).data, W=cv.width, H=cv.height;
 const cxp=k=>((k%G.C)+.5)*cell, cyp=k=>(((k/G.C)|0)+.5)*cell;
 const segIn=[];
 for(let j=0;j<s.cells.length-1;j++){ if(j>=1&&j<=s.cells.length-3) segIn.push([cxp(s.cells[j]),cyp(s.cells[j]),cxp(s.cells[j+1]),cyp(s.cells[j+1])]); }
 const all=[];for(let j=0;j<s.cells.length-1;j++)all.push([cxp(s.cells[j]),cyp(s.cells[j]),cxp(s.cells[j+1]),cyp(s.cells[j+1])]);
 const fIn=segIn.length?__rdr.feat(img,W,H,segIn):__rdr.feat(img,W,H,all);
 const tail=__rdr.disc(img,W,H,cxp(s.cells[0]),cyp(s.cells[0]),Math.max(3,cell*.17));
 return {i:${i},red:!!s.red,alive:!!s.alive,
  blocked:(()=>{const h=s.cells[s.cells.length-1],d=s.dir,DX=[0,1,0,-1],DY=[-1,0,1,0];
   let x=h%G.C+DX[d],y=((h/G.C)|0)+DY[d];while(x>=0&&y>=0&&x<G.C&&y<G.R){const o=G.own[y*G.C+x];if(o>=0&&o!==${i})return true;x+=DX[d];y+=DY[d]}return false})(),
  dash:fIn, tailDisc:tail, cellCss:+(cell/dpr).toFixed(2)};
})()`;

// An arrow that is blocked by exactly ONE other arrow, and that blocker can leave now.
const PICK = `(()=>{const G=__outward.G,C=G.C,R=G.R,DX=[0,1,0,-1],DY=[-1,0,1,0];
 const own=new Int16Array(C*R).fill(-1);G.sn.forEach((s,i)=>{if(s.alive)for(const x of s.cells)own[x]=i});
 const ok=i=>{const s=G.sn[i],h=s.cells[s.cells.length-1],d=s.dir;let x=h%C+DX[d],y=((h/C)|0)+DY[d];
  while(x>=0&&y>=0&&x<C&&y<R){const o=own[y*C+x];if(o>=0&&o!==i)return false;x+=DX[d];y+=DY[d]}return true};
 const blockers=i=>{const s=G.sn[i],h=s.cells[s.cells.length-1],d=s.dir;let x=h%C+DX[d],y=((h/C)|0)+DY[d];const out=[];
  while(x>=0&&y>=0&&x<C&&y<R){const o=own[y*C+x];if(o>=0&&o!==i)out.push(o);x+=DX[d];y+=DY[d]}return out};
 for(let i=0;i<G.sn.length;i++){const s=G.sn[i];
  if(!s.alive||s.moving||s.frozen||s.shackle||s.red||s.cells.length<4)continue;
  const bl=blockers(i); if(bl.length!==1)continue;
  const a=bl[0], A=G.sn[a];
  if(!A.alive||A.moving||A.frozen||A.shackle||A.red||A.cells.length<2)continue;
  if(!ok(a))continue;
  return {b:i, bCell:s.cells[s.cells.length-1], a, aCell:A.cells[A.cells.length-1]}}
 return null})()`;
const STATE = `({misses:__outward.misses,hearts:__outward.hearts,moves:__outward.moves,gone:__outward.gone,done:__outward.done})`;

await c.send('Page.navigate', {url: `${BASE}?level=${LEVEL}&skip`});
await waitFor(async () => await c.ev('!!(window.__outward && __outward.G && __outward.G.sn && __outward.G.sn.length)'));
await sleep(600);
await c.ev(`(()=>{for(const id of ['title','twist','win','lose']){const el=document.getElementById(id);if(el&&el.classList.contains('on'))el.classList.remove('on')}return 1})()`);
await sleep(200);
await c.ev(INSTALL);
const ink = await c.ev(`(()=>{const cv=document.getElementById('cv'),x=cv.getContext('2d');
 const d=x.getImageData(0,0,cv.width,cv.height).data;let n=0;for(let i=3;i<d.length;i+=4)if(d[i]>8)n++;return n})()`);
if (!(ink > 10000)) { console.error('canvas is blank: ' + ink); chrome.kill(); server.close(); process.exit(1); }
const pick = await c.ev(PICK);
if (!pick) { console.error('no arrow blocked by exactly one clearable arrow on level ' + LEVEL); chrome.kill(); server.close(); process.exit(1); }
const boardShot = await shot(`L${LEVEL}-01-board`);

// 1. bump it
const m0 = await c.ev('__outward.misses');
await tapCell(pick.bCell);
await waitFor(async () => await c.ev(`(()=>!__outward.G.sn[${pick.b}].bump)()`), 100, 100);
await sleep(900);
const bumpedBlocked = await c.ev(MEASURE(pick.b));
const bumpShot = await shot(`L${LEVEL}-02-bumped-blocked`);

// 2. clear its blocker with a legal tap
await tapCell(pick.aCell);
await waitFor(async () => await c.ev(`(()=>!__outward.G.sn[${pick.a}].alive)()`), 60, 50);
await sleep(1600);
const bumpedFree = await c.ev(MEASURE(pick.b));
const st = await c.ev(STATE);
const freeShot = await shot(`L${LEVEL}-03-bumped-now-free`);

const checks = {
  'setup: the tapped arrow was blocked before the bump': {got: bumpedBlocked.blocked, pass: bumpedBlocked.blocked === true},
  'setup: the bump charged exactly one drop': {got: {misses: [m0, st.misses]}, pass: st.misses === m0 + 1},
  'setup: the tapped arrow is free after its blocker leaves': {got: {blocked: bumpedFree.blocked, alive: bumpedFree.alive}, pass: bumpedFree.blocked === false && bumpedFree.alive === true},
  'a bumped arrow that is still blocked is drawn dashed': {got: {coverage: bumpedBlocked.dash.coverage, gaps: bumpedBlocked.dash.gaps}, pass: bumpedBlocked.dash.coverage < 0.90 && bumpedBlocked.dash.gaps >= 2},
  'a bumped arrow that has become free is NOT drawn dashed': {got: {coverage: bumpedFree.dash.coverage, gaps: bumpedFree.dash.gaps, offMax: bumpedFree.dash.offMax}, pass: bumpedFree.dash.coverage >= 0.90},
  'the history mark stays after it becomes free (tail disc)': {got: {tailDisc: bumpedFree.tailDisc, before: bumpedBlocked.tailDisc}, pass: bumpedFree.tailDisc >= 0.60}
};
const failed = Object.entries(checks).filter(([, v]) => !v.pass).map(([k]) => k);
const res = {tag: TAG, level: LEVEL, viewport: `${VW}x${VH}@${VDPR}`, ink, pick,
  bumpedBlocked: {dash: bumpedBlocked.dash, tailDisc: bumpedBlocked.tailDisc, blocked: bumpedBlocked.blocked},
  bumpedFree: {dash: bumpedFree.dash, tailDisc: bumpedFree.tailDisc, blocked: bumpedFree.blocked},
  state: st, checks, failed,
  shots: {board: boardShot, bump: bumpShot, free: freeShot}, logs: c.logs};
fs.writeFileSync(OUT, JSON.stringify(res, null, 1));
console.log(JSON.stringify({level: LEVEL, pick: res.pick, bumpedBlocked: res.bumpedBlocked, bumpedFree: res.bumpedFree,
  checks: Object.fromEntries(Object.entries(checks).map(([k, v]) => [k, v.pass])), failed, shots: res.shots}, null, 1));
chrome.kill(); server.close();
process.exit(failed.length ? 1 : 0);
