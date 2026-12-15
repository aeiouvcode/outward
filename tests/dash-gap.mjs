// How wide is the dash gap, really?
//
// The cue reader classifies by ink coverage with a fixed threshold, and a fixed threshold eats
// the anti-aliased fringe on both sides of a narrow gap, so it under-reports narrow gaps. This
// instrument measures the gap itself: it samples each blocked arrow's centreline at a tenth of a
// device pixel and marks a sample as paper when it is close to the paper colour, so a gap is a
// run of paper samples. It reports the geometric dash array the build sets, and the measured gap
// in device px and in css px, per level, so a floor can be argued about with numbers.
// usage: node tests/dash-gap.mjs [out.json] [levels]
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const ROOT = process.cwd(), PORT = +(process.env.PORT || 19131), DBG = PORT + 340;
const OUT = process.argv[2] || '/tmp/dash-gap.json';
const LEVELS = (process.argv[3] || process.env.LEVELS || '8,34,45,53,60,100').split(',').map(Number);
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
  `--remote-debugging-port=${DBG}`, '--user-data-dir=/tmp/outward-dashgap-profile', '--no-first-run',
  '--no-default-browser-check', '--hide-scrollbars', 'about:blank'], {stdio: ['ignore', 'ignore', 'pipe']});
async function waitFor(fn, tries = 200, ms = 100) { for (let i = 0; i < tries; i++) { try { const v = await fn(); if (v) return v; } catch {} await sleep(ms); } throw new Error('timeout'); }
class CDP {
  constructor(url) { this.ws = new WebSocket(url); this.id = 0; this.p = new Map();
    this.ready = new Promise((res, rej) => { this.ws.addEventListener('open', () => res()); this.ws.addEventListener('error', () => rej(new Error('ws'))); });
    this.ws.addEventListener('message', ev => { const m = JSON.parse(ev.data);
      if (m.id && this.p.has(m.id)) { const {res, rej} = this.p.get(m.id); this.p.delete(m.id); m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result); } }); }
  async send(method, params) { await this.ready; const id = ++this.id; this.ws.send(JSON.stringify({id, method, params: params || {}})); return new Promise((res, rej) => this.p.set(id, {res, rej})); }
  async ev(expr) { const r = await this.send('Runtime.evaluate', {expression: expr, returnByValue: true, awaitPromise: true}); if (r.exceptionDetails) throw new Error('eval: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text)); return r.result.value; }
}
const page = await waitFor(async () => { const a = await (await fetch(`http://127.0.0.1:${DBG}/json`)).json(); return a.find(x => x.type === 'page') || null; });
const c = new CDP(page.webSocketDebuggerUrl);
await c.send('Page.enable'); await c.send('Runtime.enable');
await c.send('Emulation.setDeviceMetricsOverride', {width: 412, height: 915, deviceScaleFactor: 2.625, mobile: true});
await c.send('Emulation.setTouchEmulationEnabled', {enabled: true, maxTouchPoints: 5});

// Paper-relative gap reader: a sample is paper when it is within 40 of #F3EBDD on the sum of
// channel differences. Runs of paper along the centreline are gaps. Sampling is 0.1 device px.
const MEASURE = `(()=>{
 const G=__outward.G, cv=document.getElementById('cv'), ctx=cv.getContext('2d');
 const dpr=cv.width/cv.getBoundingClientRect().width, cell=cv.width/G.C;
 const img=ctx.getImageData(0,0,cv.width,cv.height).data, W=cv.width, H=cv.height;
 const P=[243,235,221];
 const paper=(x,y)=>{x=Math.round(x);y=Math.round(y);if(x<0||y<0||x>=W||y>=H)return false;
  const i=(y*W+x)*4;if(img[i+3]<8)return true;
  return Math.abs(img[i]-P[0])+Math.abs(img[i+1]-P[1])+Math.abs(img[i+2]-P[2])<40};
 const cxp=k=>((k%G.C)+.5)*cell, cyp=k=>(((k/G.C)|0)+.5)*cell;
 const out=[];
 for(let k=0;k<G.sn.length;k++){const s=G.sn[k];
  if(!s.alive||s.moving||s.frozen||s.shackle||s.red||s.cells.length<4)continue;
  const h=s.cells[s.cells.length-1],d=s.dir,DX=[0,1,0,-1],DY=[-1,0,1,0];
  let x=h%G.C+DX[d],y=((h/G.C)|0)+DY[d],blocked=false;
  while(x>=0&&y>=0&&x<G.C&&y<G.R){const o=G.own[y*G.C+x];if(o>=0&&o!==k){blocked=true;break}x+=DX[d];y+=DY[d]}
  if(!blocked)continue;
  // interior segments only: the head triangle and the tail disc would read as ink
  const runs=[];let cur=0;
  for(let j=1;j<=s.cells.length-3;j++){
   const x0=cxp(s.cells[j]),y0=cyp(s.cells[j]),x1=cxp(s.cells[j+1]),y1=cyp(s.cells[j+1]);
   const len=Math.hypot(x1-x0,y1-y0),n=Math.max(1,Math.round(len/.1));
   for(let t=0;t<=n;t++){const px=x0+(x1-x0)*t/n, py=y0+(y1-y0)*t/n;
    if(paper(px,py)){cur+=len/n}else{if(cur>0)runs.push(+cur.toFixed(2));cur=0}}
  }
  if(cur>0)runs.push(+cur.toFixed(2));
  out.push({i:k,cells:s.cells.length,runs:runs.length,
   gapMean:runs.length?+(runs.reduce((a,b)=>a+b,0)/runs.length).toFixed(2):0,
   gapMax:runs.length?+Math.max.apply(null,runs).toFixed(2):0});
 }
 const med=a=>{if(!a.length)return null;const s=a.slice().sort((x,y)=>x-y);return s[(s.length-1)>>1]};
 const gaps=out.map(o=>o.gapMean);
 return {L:__outward.L, cellCss:+(cell/dpr).toFixed(2), dpr:+dpr.toFixed(2), camo:__camo(),
  dash:__dash(), dashDevice:__dash()?__dash().map(v=>+(v*dpr).toFixed(2)):null,
  blockedArrows:out.length, gapMeanMedian:med(gaps), gapMaxMedian:med(out.map(o=>o.gapMax)),
  sample:out.slice(0,4)};
})()`;

const res = {viewport: '412x915@2.625', levels: {}};
for (const L of LEVELS) {
  await c.send('Page.navigate', {url: `${BASE}?level=${L}&skip`});
  await waitFor(async () => await c.ev('!!(window.__outward && __outward.G && __outward.G.sn && __outward.G.sn.length)'));
  await sleep(600);
  await c.ev(`(()=>{for(const id of ['title','twist','win','lose']){const el=document.getElementById(id);if(el&&el.classList.contains('on'))el.classList.remove('on')}return 1})()`);
  await sleep(150);
  res.levels[L] = await c.ev(MEASURE);
}
fs.writeFileSync(OUT, JSON.stringify(res, null, 1));
for (const [L, v] of Object.entries(res.levels)) {
  console.log(`L${L}\tcamo ${v.camo.toFixed(3)}\tcell ${v.cellCss}\tdash ${JSON.stringify(v.dash)}\t= ${JSON.stringify(v.dashDevice)} device\ttop-of-dial gap mean ${v.gapMeanMedian} device px (max ${v.gapMaxMedian})\tblocked arrows ${v.blockedArrows}`);
}
chrome.kill(); server.close(); process.exit(0);
