// Pixel-only reader for the three arrow states. Reads the canvas, never the game state,
// and classifies each arrow as free / blocked / bumped from what is actually drawn:
//   coverage  - fraction of the arrow's own centreline that is inked (a dash leaves gaps)
//   width     - mean perpendicular core-ink width in device px (a heavier stroke is wider)
// Truth comes from geometry (another arrow sits on the ray), not from the cue flag.
// Blind rules, no fitting to the build:
//   not solid (coverage < 0.90)                -> blocked
//   solid and wider than 1.30x the frame median -> bumped
//   otherwise                                   -> free
// A self-test with known answers runs first and aborts the run if the reader is wrong.
// usage: node tests/cue-reader.mjs [out.json]
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const ROOT = process.cwd(), PORT = 19003, DBG = 19343;
const OUT = process.argv[2] || '/tmp/cue-reader.json';
const TAG = 'cue';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const MIME = {'.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png'};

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
  `--remote-debugging-port=${DBG}`, '--user-data-dir=/tmp/outward-cue-profile', '--no-first-run',
  '--no-default-browser-check', '--disable-extensions', '--hide-scrollbars',
  '--autoplay-policy=no-user-gesture-required', 'about:blank'], {stdio: ['ignore', 'ignore', 'pipe']});
async function waitFor(fn, tries = 150, ms = 100) { for (let i = 0; i < tries; i++) { try { const v = await fn(); if (v) return v; } catch {} await sleep(ms); } throw new Error('timeout'); }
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
const VW = +(process.env.VW || 390), VH = +(process.env.VH || 844), VDPR = +(process.env.VDPR || 3);
await c.send('Emulation.setDeviceMetricsOverride', {width: VW, height: VH, deviceScaleFactor: VDPR, mobile: true});
await c.send('Emulation.setTouchEmulationEnabled', {enabled: true, maxTouchPoints: 5});

async function tapXY(x, y) {
  await c.send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: [{x, y, id: 1, radiusX: 6, radiusY: 6, force: 1}]});
  await sleep(25);
  await c.send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []});
  await sleep(20);
}
async function tapCell(idx) { const [x, y] = await c.ev(`__outward.cellCenter(${idx})`); await tapXY(x, y); }
async function zoomShot(name) {
  const r = await c.ev(`(()=>{const b=document.getElementById('cv').getBoundingClientRect();return {x:b.left,y:b.top,width:b.width,height:b.height}})()`);
  const s = await c.send('Page.captureScreenshot', {format: 'png', clip: {x: r.x, y: r.y, width: r.width, height: r.height, scale: 2.5}});
  const p = `/downloads/outward-${TAG}-${name}.png`;
  fs.writeFileSync(p, Buffer.from(s.data, 'base64')); return p;
}

// The reader, installed in the page. Sampling step is half a device pixel.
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
 function classify(rows){
  const w=rows.map(r=>r.width).filter(x=>x>0).sort((a,b)=>a-b);
  const med=w.length?w[Math.floor((w.length-1)/2)]:0;
  return rows.map(r=>{
   const bumped=med&&r.width>1.30*med;
   return {...r,medWidth:med,
    say:(r.coverage<.90?'blocked':(bumped?'bumped':'free')),
    sayGap:((r.offMax!==null&&r.offMax>=.5)||r.coverage<.90?'blocked':(bumped?'bumped':'free'))};});
 }
 return {feat,classify,dst};
})();'ok'`;

const SAMPLE = `(()=>{
 const G=__outward.G, cv=document.getElementById('cv'), ctx=cv.getContext('2d');
 const dpr=cv.width/cv.getBoundingClientRect().width;
 const img=ctx.getImageData(0,0,cv.width,cv.height).data, W=cv.width, H=cv.height;
 const cell=cv.width/G.C;
 const cxp=i=>((i%G.C)+.5)*cell, cyp=i=>(((i/G.C)|0)+.5)*cell;
 const DX=[0,1,0,-1], DY=[-1,0,1,0], out=[];
 for(let k=0;k<G.sn.length;k++){const s=G.sn[k];if(!s.alive||s.moving)continue;
  if(s.cells.length<2){out.push({i:k,skip:true});continue}
  const segs=[];for(let j=0;j<s.cells.length-1;j++)segs.push([cxp(s.cells[j]),cyp(s.cells[j]),cxp(s.cells[j+1]),cyp(s.cells[j+1])]);
  const f=__rdr.feat(img,W,H,segs);
  const h=s.cells[s.cells.length-1],d=s.dir;let x=h%G.C+DX[d],y=((h/G.C)|0)+DY[d],blocked=false;
  while(x>=0&&y>=0&&x<G.C&&y<G.R){const o=G.own[y*G.C+x];if(o>=0&&o!==k){blocked=true;break}x+=DX[d];y+=DY[d]}
  out.push({i:k,red:!!s.red,frozen:!!s.frozen,shackle:!!s.shackle,blocked,
   truth:s.red?'bumped':blocked?'blocked':'free',...f});
 }
 return {L:__outward.L,cell:+cell.toFixed(2),dpr:+dpr.toFixed(2),cols:G.C,rows:G.R,
  arrows:G.sn.length,measured:out.filter(r=>!r.skip).length,skipped:out.filter(r=>r.skip).length,
  misses:__outward.misses,hearts:__outward.hearts,list:out.filter(r=>!r.skip)};
})()`;

const NEXT_BLOCKED = `(()=>{const G=__outward.G,C=G.C,R=G.R,DX=[0,1,0,-1],DY=[-1,0,1,0];
 const own=new Int16Array(C*R).fill(-1);G.sn.forEach((s,i)=>{if(s.alive)for(const x of s.cells)own[x]=i});
 const ok=i=>{const s=G.sn[i],h=s.cells[s.cells.length-1],d=s.dir;let x=h%C+DX[d],y=((h/C)|0)+DY[d];
  while(x>=0&&y>=0&&x<C&&y<R){const o=own[y*C+x];if(o>=0&&o!==i)return false;x+=DX[d];y+=DY[d]}return true};
 for(let i=0;i<G.sn.length;i++){const s=G.sn[i];if(!s.alive||s.moving||s.frozen||s.shackle||s.red||s.cells.length<2)continue;if(!ok(i))return s.cells[s.cells.length-1]}
 return -1})()`;

await c.send('Page.navigate', {url: `${BASE}?level=8&skip`});
await waitFor(async () => await c.ev('!!(window.__outward && __outward.G && __outward.G.sn && __outward.G.sn.length)'));
await sleep(500);
await c.ev(INSTALL);

// ---- self-test with known answers: the reader must read what is drawn, and must NOT
// invent a difference that is not drawn.
const self = await c.ev(`(()=>{
 const cv=document.getElementById('cv'), G=__outward.G;
 const cell=cv.width/G.C, W=cv.width, H=cv.height;
 const dpr=cv.width/cv.getBoundingClientRect().width;
 const t=document.createElement('canvas');t.width=W;t.height=H;const g=t.getContext('2d');
 g.fillStyle='#F3EBDD';g.fillRect(0,0,W,H);g.lineJoin='miter';g.lineCap='butt';
 // the page sizes the stroke in css px and the canvas scales by dpr: same in device px
 const lw=Math.min(4.2,Math.max(1.5,(cell/dpr)*.14))*dpr;
 const y0=H*.25, x0=W*.1, x1=W*.9;
 const line=(col,w,dash)=>{g.setLineDash(dash||[]);g.strokeStyle=col;g.lineWidth=w;g.beginPath();g.moveTo(x0,y0);g.lineTo(x1,y0);g.stroke();g.setLineDash([])};
 const seg=[[x0,y0,x1,y0]];
 // 1 free: solid ink at the drawn stroke width
 line('#5B4535',lw);const free=__rdr.feat(g.getImageData(0,0,W,H).data,W,H,seg);
 // 2 blocked: dashed rust, the camo-0 dash geometry
 g.clearRect(0,0,W,H);g.fillStyle='#F3EBDD';g.fillRect(0,0,W,H);
 line('#C0462F',lw,[cell*.30,cell*.22]);const blocked=__rdr.feat(g.getImageData(0,0,W,H).data,W,H,seg);
 // 3 bumped: solid, 1.6x heavier, darker, with the tail disc
 g.clearRect(0,0,W,H);g.fillStyle='#F3EBDD';g.fillRect(0,0,W,H);
 line('#3B2E22',lw*1.6);g.fillStyle='#3B2E22';g.beginPath();g.arc(x0,y0,Math.max(2.2,cell*.17),0,7);g.fill();
 const bumped=__rdr.feat(g.getImageData(0,0,W,H).data,W,H,seg);
 // 4 a blocked arrow drawn solid in ink (the camo-1 end state): must read as free
 g.clearRect(0,0,W,H);g.fillStyle='#F3EBDD';g.fillRect(0,0,W,H);
 line('#5B4535',lw);const solidBlocked=__rdr.feat(g.getImageData(0,0,W,H).data,W,H,seg);
 const rows=[{...free,tag:'free'},{...blocked,tag:'blocked'},{...bumped,tag:'bumped'},{...solidBlocked,tag:'free'}];
 const cl=__rdr.classify(rows);
 return {lw:+lw.toFixed(2),cell:+cell.toFixed(2),dpr:+dpr.toFixed(2),
  got:cl.map(r=>({drawn:r.tag,say:r.say,coverage:r.coverage,width:r.width,rgb:r.rgb,on:r.on,off:r.off})),
  pass:cl.every(r=>r.say===r.tag)};
})()`);
if (!self.pass) {
  console.error('READER SELF-TEST FAILED - not measuring anything', JSON.stringify(self, null, 1));
  chrome.kill(); server.close(); process.exit(2);
}

const LEVELS = (process.env.LEVELS || '8,20,34,45,60,100').split(',').map(Number);
const res = {tag: 'cue-reader', viewport: `${VW}x${VH}@${VDPR}`, selftest: self, levels: {}};
const conf = () => ({free: {free: 0, blocked: 0, bumped: 0}, blocked: {free: 0, blocked: 0, bumped: 0}, bumped: {free: 0, blocked: 0, bumped: 0}});

for (const L of LEVELS) {
  console.error('level ' + L);
  await c.send('Page.navigate', {url: `${BASE}?level=${L}&skip`});
  await waitFor(async () => await c.ev('!!(window.__outward && __outward.G && __outward.G.sn && __outward.G.sn.length)'));
  await sleep(600);
  // the twist sheet (levels %20) and any other overlay swallow taps: close them first
  const closed = await c.ev(`(()=>{const shut=[];for(const id of ['title','twist','win','lose']){const el=document.getElementById(id);if(el&&el.classList.contains('on')){el.classList.remove('on');shut.push(id)}}return shut})()`);
  await sleep(150);
  await c.ev(INSTALL);
  // a board that draws nothing would read as "all blocked" and pass a broken gate
  const ink = await c.ev(`(()=>{const cv=document.getElementById('cv'),x=cv.getContext('2d');
   const d=x.getImageData(0,0,cv.width,cv.height).data;let n=0;for(let i=3;i<d.length;i+=4)if(d[i]>8)n++;return n})()`);
  if (!(ink > 10000)) { console.error('canvas is blank at L' + L + ': ' + ink + ' inked pixels'); chrome.kill(); server.close(); process.exit(4); }
  const atRest = await c.ev(SAMPLE);
  const restRows = await c.ev(`(()=>{const r=__rdr.classify(${JSON.stringify(atRest.list)});return r})()`);

  // make a real bumped arrow through the real input path, then wait out bump + flash
  const blockedCell = await c.ev(NEXT_BLOCKED);
  let after = null, rowsAfter = null;
  if (blockedCell >= 0) {
    const m0 = await c.ev('__outward.misses');
    await tapCell(blockedCell);
    await sleep(2600);
    const m1 = await c.ev('__outward.misses');
    if (m1 !== m0 + 1) { console.error('tap did not register as a blocked tap at L' + L + ': misses ' + m0 + ' -> ' + m1); chrome.kill(); server.close(); process.exit(3); }
    after = await c.ev(SAMPLE);
    rowsAfter = await c.ev(`(()=>__rdr.classify(${JSON.stringify(after.list)}))()`);
  }
  const shot = await zoomShot(`L${L}-zoom`);

  // ---- 2-class free vs blocked, plain arrows only (frozen/shackled arrows wear a halo)
  const plain = restRows.filter(r => !r.frozen && !r.shackle && !r.red);
  let tp = 0, tn = 0, fp = 0, fn = 0;
  for (const r of plain) {
    const sayFree = r.say === 'free';
    if (r.truth === 'free') { sayFree ? tp++ : fn++; } else if (r.truth === 'blocked') { sayFree ? fp++ : tn++; }
  }
  let gt = 0, gtn = 0, gfp = 0, gfn = 0;
  for (const r of plain) { const sayFree = r.sayGap === 'free';
    if (r.truth === 'free') { sayFree ? gt++ : gfn++; } else if (r.truth === 'blocked') { sayFree ? gfp++ : gtn++; } }
  const nFree = tp + fn, nBlocked = fp + tn;
  const sens = nFree ? tp / nFree : null, spec = nBlocked ? tn / nBlocked : null;
  const bal = sens !== null && spec !== null ? (sens + spec) / 2 : null;
  const covF = plain.filter(r => r.truth === 'free').map(r => r.coverage);
  const covB = plain.filter(r => r.truth === 'blocked').map(r => r.coverage);
  const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
  const bOn = plain.filter(r => r.truth === 'blocked' && r.on), bOff = plain.filter(r => r.truth === 'blocked' && r.off);
  const colF = plain.find(r => r.truth === 'free'), colB = plain.find(r => r.truth === 'blocked');
  const lum = rgb => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; return .2126 * f(rgb[0]) + .7152 * f(rgb[1]) + .0722 * f(rgb[2]); };
  const contrast = (a, b) => { const A = lum(a), B = lum(b); return +(((Math.max(A, B) + .05) / (Math.min(A, B) + .05))).toFixed(2); };

  // ---- 3-class, all plain arrows including the bumped one
  const rows3 = rowsAfter || restRows;
  const all3 = rows3.filter(r => !r.frozen && !r.shackle);
  const cm = conf();
  for (const r of all3) if (cm[r.truth] && cm[r.truth][r.say] !== undefined) cm[r.truth][r.say]++;
  const correct = all3.filter(r => r.say === r.truth).length;
  const bumpedRow = rows3.find(r => r.truth === 'bumped');

  res.levels[L] = {
    camo: +Math.max(0, Math.min(1, (L - 8) / 52)).toFixed(2),
    cell: atRest.cell, cols: atRest.cols, rows: atRest.rows, arrows: atRest.arrows,
    measured: atRest.measured, skipped1Cell: atRest.skipped, plain: plain.length,
    free: nFree, blocked: nBlocked,
    coverageFree: covF.length ? +mean(covF).toFixed(3) : null,
    coverageBlocked: covB.length ? +mean(covB).toFixed(3) : null,
    dashOnPx: bOn.length ? +(mean(bOn.map(r => r.on)) / atRest.dpr).toFixed(2) : null,
    dashOffPx: bOff.length ? +(mean(bOff.map(r => r.off)) / atRest.dpr).toFixed(2) : null,
    duty: bOn.length && bOff.length ? +(mean(bOn.map(r => r.on)) / (mean(bOn.map(r => r.on)) + mean(bOff.map(r => r.off)))).toFixed(3) : null,
    rgbFree: colF ? colF.rgb : null, rgbBlocked: colB ? colB.rgb : null,
    contrastVsFree: colF && colB ? contrast(colF.rgb, colB.rgb) : null,
    sensitivity: sens === null ? null : +sens.toFixed(3),
    specificity: spec === null ? null : +spec.toFixed(3),
    balancedAccuracy: bal === null ? null : +bal.toFixed(3),
    balancedAccuracyGap: (nFree && nBlocked) ? +(((gt / nFree) + (gtn / nBlocked)) / 2).toFixed(3) : null,
    gapSensitivity: nFree ? +(gt / nFree).toFixed(3) : null,
    gapSpecificity: nBlocked ? +(gtn / nBlocked).toFixed(3) : null,
    gapsMean: plain.length ? +(plain.reduce((n, r) => n + (r.gaps || 0), 0) / plain.length).toFixed(1) : null,
    accuracy: plain.length ? +((tp + tn) / plain.length).toFixed(3) : null,
    majorityChance: plain.length ? +(Math.max(nFree, nBlocked) / plain.length).toFixed(3) : null,
    threeClass: {correct, of: all3.length, accuracy: all3.length ? +(correct / all3.length).toFixed(3) : null, confusion: cm,
      bumpedCoverage: bumpedRow ? bumpedRow.coverage : null, bumpedWidth: bumpedRow ? bumpedRow.width : null,
      freeWidth: plain.filter(r => r.truth === 'free' && r.width > 0).length ? +mean(plain.filter(r => r.truth === 'free').map(r => r.width)).toFixed(2) : null},
    ink, closed, shot
  };
}
// the cue must be there where it is supposed to be plainly visible
const first = Object.entries(res.levels).find(([, r]) => r.camo < .1);
if (first && first[1].balancedAccuracy < .9) {
  console.error('no cue at camo 0: balanced accuracy ' + first[1].balancedAccuracy + ' at L' + first[0]);
  fs.writeFileSync(OUT, JSON.stringify(res, null, 1)); chrome.kill(); server.close(); process.exit(5);
}
fs.writeFileSync(OUT, JSON.stringify(res, null, 1));
console.log(JSON.stringify({viewport: res.viewport, selftest: res.selftest.got, levels: res.levels}, null, 1));
console.log('\n--- table ---');
for (const [L, r] of Object.entries(res.levels)) {
  console.log(`L${L} camo ${r.camo} lift ${r.freeLift} cell ${r.cell} arrows ${r.arrows} plain ${r.plain} free ${r.free} blocked ${r.blocked} | cov free ${r.coverageFree} blocked ${r.coverageBlocked} duty ${r.duty} on ${r.dashOnPx} off ${r.dashOffPx} gaps/arrow ${r.gapsMean} | contrast ${r.contrastVsFree} | balAcc(cov) ${r.balancedAccuracy} balAcc(gap) ${r.balancedAccuracyGap} majority ${r.majorityChance} | 3class ${r.threeClass.correct}/${r.threeClass.of}`);
  console.log('    confusion truth->say ' + JSON.stringify(r.threeClass.confusion));
}
chrome.kill(); server.close(); process.exit(0);
