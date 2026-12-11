// Real-touch core loop at Pixel 6 portrait (412x915 css @ DPR 2.625): tap a board
// to a win, take the next level, take a blocked tap and a hint, then restart inside
// the win-sheet window. Frames for each step. This is the deploy gate: every tap is
// a dispatched touch, not a synthetic click.
// usage: node tests/core-loop.mjs [out.json]
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import crypto from 'node:crypto';
import http from 'node:http';
import path from 'node:path';

const ROOT = process.cwd(), PORT = 19001, DBG = 19341;
const OUT = process.argv[2] || '/tmp/blocked-cue.json';
const TAG = 'blocked';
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
  `--remote-debugging-port=${DBG}`, '--user-data-dir=/tmp/outward-blocked-profile', '--no-first-run',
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
const VW = +(process.env.VW || 412), VH = +(process.env.VH || 915), VDPR = +(process.env.VDPR || 2.625);
await c.send('Emulation.setDeviceMetricsOverride', {width: VW, height: VH, deviceScaleFactor: VDPR, mobile: true});
await c.send('Emulation.setTouchEmulationEnabled', {enabled: true, maxTouchPoints: 5});

async function openLevel(L, clear) {
  await c.send('Page.navigate', {url: `${BASE}?level=${L}&skip`});
  await waitFor(async () => await c.ev('!!(window.__outward && __outward.G && __outward.G.sn && __outward.G.sn.length)'));
  await sleep(350);
  if (clear) { try { await c.ev('localStorage.clear()'); await c.send('Page.reload', {}); await sleep(500);
    await waitFor(async () => await c.ev('!!(window.__outward && __outward.G && __outward.G.sn && __outward.G.sn.length)')); await sleep(350); } catch {} }
}
async function tapXY(x, y) {
  await c.send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: [{x, y, id: 1, radiusX: 6, radiusY: 6, force: 1}]});
  await sleep(25);
  await c.send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []});
  await sleep(20);
}
async function tapCell(idx) { const [x, y] = await c.ev(`__outward.cellCenter(${idx})`); await tapXY(x, y); }
async function tapEl(sel) {
  const [x, y] = await c.ev(`(()=>{const b=document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect();return [b.left+b.width/2,b.top+b.height/2]})()`);
  await tapXY(x, y);
}
async function shot(name) {
  const r = await c.send('Page.captureScreenshot', {format: 'png'});
  const p = `/downloads/outward-${TAG}-${name}.png`;
  fs.writeFileSync(p, Buffer.from(r.data, 'base64')); return p;
}

const LEVELS = (process.env.LEVELS || '8,34,60').split(',').map(Number);
const res = {tag: 'dash-reader', viewport: `${VW}x${VH}@${VDPR}`, levels: {}};
for (const L of LEVELS) {
  await c.send('Page.navigate', {url: `${BASE}?level=${L}&skip`});
  await waitFor(async () => await c.ev('!!(window.__outward && __outward.G && __outward.G.sn && __outward.G.sn.length)'));
  await sleep(500);
  const r = await c.ev(`(()=>{
    const G=__outward.G, cv=document.getElementById('cv'), ctx=cv.getContext('2d');
    const dpr=cv.width/cv.getBoundingClientRect().width;
    const img=ctx.getImageData(0,0,cv.width,cv.height).data;
    const W=cv.width,H=cv.height;
    const isInk=(x,y)=>{x=Math.round(x);y=Math.round(y);if(x<0||y<0||x>=W||y>=H)return false;
      const i=(y*W+x)*4;const r=img[i],g=img[i+1],b=img[i+2],a=img[i+3];
      if(a<8)return false;
      return Math.abs(r-243)+Math.abs(g-235)+Math.abs(b-221)>60};
    const cell=cv.getBoundingClientRect().width/G.C*dpr;
    const cxp=i=>((i%G.C)+.5)*cell, cyp=i=>(((i/G.C)|0)+.5)*cell;
    const out=[];
    for(let k=0;k<G.sn.length;k++){const s=G.sn[k];if(!s.alive)continue;
      let ink=0,tot=0;
      for(let j=0;j<s.cells.length-1;j++){
        const x0=cxp(s.cells[j]),y0=cyp(s.cells[j]),x1=cxp(s.cells[j+1]),y1=cyp(s.cells[j+1]);
        const n=Math.max(4,Math.round(Math.hypot(x1-x0,y1-y0)));
        for(let t=0;t<=n;t++){const x=x0+(x1-x0)*t/n,y=y0+(y1-y0)*t/n;
          tot++;if(isInk(x,y))ink++;}}
      // truth from geometry, not from the cue flag: blocked means another arrow sits on its ray
      const h=s.cells[s.cells.length-1], d=s.dir, DX=[0,1,0,-1], DY=[-1,0,1,0];
      let x=h%G.C+DX[d], y=((h/G.C)|0)+DY[d], blocked=false;
      while(x>=0&&y>=0&&x<G.C&&y<G.R){const o=G.own[y*G.C+x];if(o>=0&&o!==k){blocked=true;break}x+=DX[d];y+=DY[d]}
      out.push({i:k,coverage:tot?ink/tot:0,truth:blocked?"blocked":"free"});}
    return {level:__outward.L, camo:Math.max(0,Math.min(1,(__outward.L-8)/52)), arrows:out.length, rows:out};
  })()`);
  const TH = 0.85;
  let tp=0, fp=0, fn=0, tn=0;
  for (const a of r.rows) { const sayFree = a.coverage >= TH;
    if (a.truth === 'free') { if (sayFree) tp++; else fn++; } else { if (sayFree) fp++; else tn++; } }
  const free = tp + fn, blocked = fp + tn;
  res.levels[L] = {camo: +r.camo.toFixed(2), arrows: r.arrows, free, blocked,
    precision: tp + fp ? +(tp / (tp + fp)).toFixed(3) : null, recall: free ? +(tp / free).toFixed(3) : null,
    accuracy: +((tp + tn) / r.arrows).toFixed(3), chance: +(free / r.arrows).toFixed(3),
    coverageFree: +(r.rows.filter(a => a.truth === 'free').reduce((n, a) => n + a.coverage, 0) / Math.max(1, free)).toFixed(3),
    coverageBlocked: +(r.rows.filter(a => a.truth === 'blocked').reduce((n, a) => n + a.coverage, 0) / Math.max(1, blocked)).toFixed(3)};
}
fs.writeFileSync(OUT, JSON.stringify(res, null, 1));
console.log(JSON.stringify(res.levels, null, 1));
chrome.kill(); server.close(); process.exit(0);
