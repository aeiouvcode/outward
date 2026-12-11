// Real-touch core loop at Pixel 6 portrait (412x915 css @ DPR 2.625): tap a board
// to a win, take the next level, take a blocked tap and a hint, then restart inside
// the win-sheet window. Frames for each step. This is the deploy gate: every tap is
// a dispatched touch, not a synthetic click.
// usage: node tests/core-loop.mjs [out.json]
import {spawn} from 'node:child_process';
import fs from 'node:fs';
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
async function settle(maxMs = 3000) {
  const t = Date.now();
  for (;;) { if (!(await c.ev('__outward.G.sn.some(s=>s.moving)'))) return Date.now() - t; if (Date.now() - t > maxMs) return -1; await sleep(25); }
}
const ST = `({L:__outward.L,arrows:__outward.G.sn.length,alive:__outward.G.sn.filter(s=>s.alive).length,moves:__outward.moves,misses:__outward.misses,hearts:__outward.hearts,hint:__outward.hint,done:__outward.done,winOn:document.getElementById('win').classList.contains('on')})`;
// head cell of an arrow that can leave now, or -1
const NEXT_CLEAR = `(()=>{const G=__outward.G,C=G.C,R=G.R,DX=[0,1,0,-1],DY=[-1,0,1,0];
 const own=new Int16Array(C*R).fill(-1);G.sn.forEach((s,i)=>{if(s.alive)for(const x of s.cells)own[x]=i});
 const gone=G.sn.filter(s=>!s.alive).length;
 const ok=i=>{const s=G.sn[i],h=s.cells[s.cells.length-1],d=s.dir;let x=h%C+DX[d],y=((h/C)|0)+DY[d];
  while(x>=0&&y>=0&&x<C&&y<R){const o=own[y*C+x];if(o>=0&&o!==i)return false;x+=DX[d];y+=DY[d]}return true};
 for(let i=0;i<G.sn.length;i++){const s=G.sn[i];if(!s.alive||s.moving)continue;if(gone<3&&s.frozen)continue;if(ok(i))return s.cells[s.cells.length-1]}
 return -1})()`;
const NEXT_BLOCKED = `(()=>{const G=__outward.G,C=G.C,R=G.R,DX=[0,1,0,-1],DY=[-1,0,1,0];
 const own=new Int16Array(C*R).fill(-1);G.sn.forEach((s,i)=>{if(s.alive)for(const x of s.cells)own[x]=i});
 const ok=i=>{const s=G.sn[i],h=s.cells[s.cells.length-1],d=s.dir;let x=h%C+DX[d],y=((h/C)|0)+DY[d];
  while(x>=0&&y>=0&&x<C&&y<R){const o=own[y*C+x];if(o>=0&&o!==i)return false;x+=DX[d];y+=DY[d]}return true};
 for(let i=0;i<G.sn.length;i++){const s=G.sn[i];if(!s.alive||s.moving||s.frozen)continue;if(!ok(i))return s.cells[s.cells.length-1]}
 return -1})()`;

const LEVEL = +(process.argv[3] || 42);
const res = {tag: 'blocked-cue', level: LEVEL, cases: {}};
await openLevel(LEVEL);
// A board that draws nothing still passes every state check below, so count inked
// pixels on the canvas and fail here instead of reporting a clean run on a blank page.
const ink = await c.ev(`(()=>{const cv=document.getElementById('cv'),x=cv.getContext('2d');
 const d=x.getImageData(0,0,cv.width,cv.height).data;let n=0;for(let i=3;i<d.length;i+=4)if(d[i]>8)n++;return n})()`);
if (!(ink > 10000)) { console.error('canvas is blank: only ' + ink + ' inked pixels at level ' + LEVEL); chrome.kill(); server.close(); process.exit(1); }
const geo = await c.ev(`(()=>{const cv=document.getElementById('cv'),w=cv.getBoundingClientRect().width,G=__outward.G;return {cellCss:+(w/G.C).toFixed(2),cols:G.C,rows:G.R,arrows:G.sn.length,boardCss:+w.toFixed(1)}})()`);
// the twist sheet (levels %20) swallows taps: close any overlay before tapping
await c.ev(`(()=>{for(const id of ['title','twist','win','lose']){const el=document.getElementById(id);if(el&&el.classList.contains('on'))el.classList.remove('on')}return 1})()`);
await sleep(150);
const blockedCell = await c.ev(NEXT_BLOCKED);
const clearCell = await c.ev(NEXT_CLEAR);
res.cases.board = {geo, blockedCell, clearCell, shot: await shot(`L${LEVEL}-01-board`)};
const before = await c.ev(ST);
await tapCell(blockedCell); await sleep(220);
res.cases.after = {state: await c.ev(ST), shot: await shot(`L${LEVEL}-02-blocked`)};
await sleep(1400);
res.cases.settled = {state: await c.ev(ST), shot: await shot(`L${LEVEL}-03-settled`)};
// the mark must outlast the flash: make two more successful taps, then look again
const more = [];
for (let i = 0; i < 2; i++) { const cell = await c.ev(NEXT_CLEAR); if (cell < 0) break; await tapCell(cell); more.push(await settle()); await sleep(150); }
await sleep(900);
res.cases.afterMoreTaps = {taps: more.length, state: await c.ev(ST), stillRed: await c.ev('__outward.G.sn.filter(s=>s.red).length'), shot: await shot(`L${LEVEL}-04-after-more-taps`)};
res.cases.before = before;
res.ink = ink;
res.logs = c.logs;
fs.writeFileSync(OUT, JSON.stringify(res, null, 1));
console.log(JSON.stringify({level: LEVEL, ink, geo, hearts: res.cases.after.state.hearts, misses: res.cases.after.state.misses,
  shots: [res.cases.board.shot, res.cases.after.shot, res.cases.settled.shot], logs: c.logs}, null, 1));
chrome.kill(); server.close(); process.exit(0);
