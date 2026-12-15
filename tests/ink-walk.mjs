// Does the blocked ink still separate from the free ink once the dial has walked it?
//
// The dial mixes the blocked ink toward the free ink as camo rises, capped at MIX_MAX. Two
// competing hypotheses, stated before anything is measured:
//
//   H1  the colour can keep walking the whole curve and the cue stays readable, because the
//       dash carries the distinction once the colour has nothing left to say;
//   H2  the cap at 0.6 is doing real work: walking the ink all the way makes a blocked arrow
//       indistinguishable from a free one, and a tried-and-blocked arrow drifts toward the very
//       colour the two-axis split exists to separate it from.
//
// The null test - "did the ink move" - separates neither, so it is not the test. What separates
// them is separation itself: per level, the build's own blocked ink, its contrast against free
// ink and against paper, the rendered core ink of blocked and free arrows, and whether the dash
// alone still separates blocked from free once the colour has converged.
// usage: node tests/ink-walk.mjs [out.json] [levels]
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const ROOT = process.cwd(), PORT = +(process.env.PORT || 19221), DBG = PORT + 340;
const OUT = process.argv[2] || '/tmp/ink-walk.json';
const LEVELS = (process.argv[3] || process.env.LEVELS || '8,34,53,63,80,100').split(',').map(Number);
const TAG = process.env.TAG || 'ink-walk';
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

const INSTALL = `window.__rdr=(()=>{
 const P=[243,235,221];
 const dst=(r,g,b)=>Math.abs(r-P[0])+Math.abs(g-P[1])+Math.abs(b-P[2]);
 function px(img,W,H,x,y){x=Math.round(x);y=Math.round(y);if(x<0||y<0||x>=W||y>=H)return null;const i=(y*W+x)*4;return [img[i],img[i+1],img[i+2],img[i+3]];}
 function feat(img,W,H,segs){
  const step=.5;let tot=0,ink=0,cr=0,cg=0,cb=0,cn=0;
  const isInk=(x,y)=>{const q=px(img,W,H,x,y);return !!q&&q[3]>=8&&dst(q[0],q[1],q[2])>60};
  const isCore=(x,y)=>{const q=px(img,W,H,x,y);return !!q&&q[3]>=8&&dst(q[0],q[1],q[2])>200};
  for(const [x0,y0,x1,y1] of segs){
   const len=Math.hypot(x1-x0,y1-y0),n=Math.max(1,Math.round(len/step));
   for(let t=0;t<=n;t++){const x=x0+(x1-x0)*t/n,y=y0+(y1-y0)*t/n;tot++;
    if(isInk(x,y))ink++;
    if(isCore(x,y)){const q=px(img,W,H,x,y);cr+=q[0];cg+=q[1];cb+=q[2];cn++}}}
  return {coverage:tot?+(ink/tot).toFixed(3):0,rgb:cn?[Math.round(cr/cn),Math.round(cg/cn),Math.round(cb/cn)]:[0,0,0],core:cn};
 }
 return {feat};
})();'ok'`;

const SAMPLE = `(()=>{
 const G=__outward.G, cv=document.getElementById('cv'), ctx=cv.getContext('2d');
 const dpr=cv.width/cv.getBoundingClientRect().width, cell=cv.width/G.C;
 const img=ctx.getImageData(0,0,cv.width,cv.height).data, W=cv.width, H=cv.height;
 const cxp=k=>((k%G.C)+.5)*cell, cyp=k=>(((k/G.C)|0)+.5)*cell;
 const out=[];
 for(let k=0;k<G.sn.length;k++){const s=G.sn[k];
  if(!s.alive||s.moving||s.frozen||s.shackle||s.red||s.cells.length<4)continue;
  const h=s.cells[s.cells.length-1],d=s.dir,DX=[0,1,0,-1],DY=[-1,0,1,0];
  let x=h%G.C+DX[d],y=((h/G.C)|0)+DY[d],blocked=false;
  while(x>=0&&y>=0&&x<G.C&&y<G.R){const o=G.own[y*G.C+x];if(o>=0&&o!==k){blocked=true;break}x+=DX[d];y+=DY[d]}
  const segs=[];for(let j=1;j<=s.cells.length-3;j++)segs.push([cxp(s.cells[j]),cyp(s.cells[j]),cxp(s.cells[j+1]),cyp(s.cells[j+1])]);
  if(!segs.length)continue;
  const f=__rdr.feat(img,W,H,segs);
  out.push({i:k,blocked,coverage:f.coverage,rgb:f.rgb});
 }
 const mean=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:0;
 const B=out.filter(o=>o.blocked), F=out.filter(o=>!o.blocked);
 const bRGB=B.length?[0,1,2].map(j=>Math.round(mean(B.map(o=>o.rgb[j])))):null;
 const fRGB=F.length?[0,1,2].map(j=>Math.round(mean(F.map(o=>o.rgb[j])))):null;
 const sep=B.filter(o=>o.coverage<.90).length;
 return {L:__outward.L, camo:+__camo().toFixed(3), dpr:+dpr.toFixed(2),
  inkHex:__ink(), freeHex:'#5B4535',
  blockedArrows:B.length, freeArrows:F.length,
  covBlocked:B.length?+mean(B.map(o=>o.coverage)).toFixed(3):null,
  covFree:F.length?+mean(F.map(o=>o.coverage)).toFixed(3):null,
  rgbBlocked:bRGB, rgbFree:fRGB,
  dashSeparated:sep, dashSensitivity:B.length?+(sep/B.length).toFixed(3):null};
})()`;

const res = {tag: TAG, viewport: '412x915@2.625', mixMax: process.env.MIXMAX || null, levels: {}};
for (const L of LEVELS) {
  await c.send('Page.navigate', {url: `${BASE}?level=${L}&skip`});
  await waitFor(async () => await c.ev('!!(window.__outward && __outward.G && __outward.G.sn && __outward.G.sn.length)'));
  await sleep(600);
  await c.ev(`(()=>{for(const id of ['title','twist','win','lose']){const el=document.getElementById(id);if(el&&el.classList.contains('on'))el.classList.remove('on')}return 1})()`);
  await sleep(150);
  await c.ev(INSTALL);
  res.levels[L] = await c.ev(SAMPLE);
}
fs.writeFileSync(OUT, JSON.stringify(res, null, 1));
// contrast helpers: WCAG relative luminance
const lum = ([r, g, b]) => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; return .2126 * f(r) + .7152 * f(g) + .0722 * f(b); };
const contrast = (a, b) => { const A = lum(a), B = lum(b); return +(((Math.max(A, B) + .05) / (Math.min(A, B) + .05))).toFixed(2); };
const hex = h => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16));
for (const [L, v] of Object.entries(res.levels)) {
  const bi = hex(v.inkHex), fi = hex('#5B4535');
  v.inkVsFree = contrast(bi, fi); v.inkVsPaper = contrast(bi, [243, 235, 221]);
  v.renderedVsFree = v.rgbBlocked && v.rgbFree ? contrast(v.rgbBlocked, v.rgbFree) : null;
  console.log(`L${L}\tcamo ${v.camo}\tink ${v.inkHex} vs free #5B4535: ${v.inkVsFree}:1, vs paper ${v.inkVsPaper}:1\trendered blocked ${JSON.stringify(v.rgbBlocked)} vs free ${JSON.stringify(v.rgbFree)}: ${v.renderedVsFree}:1\tcoverage ${v.covBlocked}/${v.covFree}\tblocked read as blocked ${(v.dashSensitivity * 100).toFixed(0)}%`);
}
fs.writeFileSync(OUT, JSON.stringify(res, null, 1));
chrome.kill(); server.close(); process.exit(0);
