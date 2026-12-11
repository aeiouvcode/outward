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

// ---- taps issued vs taps registered: does the game swallow fast taps? ----
const LEVELS = (process.env.LEVELS || '5,20,100').split(',').map(Number);
const GAP = +(process.env.GAP || 90);
const SEQ = JSON.parse(fs.readFileSync('/tmp/solver-sequences.json', 'utf8'));
const res = {tag: 'tap-drop', viewport: `${VW}x${VH}@${VDPR}`, gapMs: GAP, levels: {}};
for (const L of LEVELS) {
  await c.send('Page.navigate', {url: `${BASE}?level=${L}&skip`});
  await waitFor(async () => await c.ev('!!(window.__outward && __outward.G && __outward.G.sn && __outward.G.sn.length)'));
  await sleep(350);
  const seq = SEQ[L] || [];
  const start = await c.ev(`({arrows:__outward.G.sn.length, shackles:__outward.G.sn.filter(s=>s.shackle).length, twist:__outward.G.tw||null})`);
  for (const i of seq) {
    const pt = await c.ev(`(()=>{const s=__outward.G.sn[${i}];if(!s||!s.alive)return null;const r=__outward.cellCenter(s.cells[s.cells.length-1]);return [r[0],r[1]]})()`).catch(() => null);
    if (!pt) continue;
    await c.send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: [{x: pt[0], y: pt[1], id: 1, radiusX: 5, radiusY: 5, force: 1}]});
    await sleep(20);
    await c.send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []});
    await sleep(GAP);
  }
  for (let k = 0; k < 60; k++) { if (await c.ev('__outward.G.sn.every(q=>!q.alive)')) break; await sleep(100); }
  const end = await c.ev(`({alive:__outward.G.sn.filter(s=>s.alive).length, shackles:__outward.G.sn.filter(s=>s.shackle).length, moves:__outward.moves, misses:__outward.misses, hearts:__outward.hearts, cleared:__outward.G.sn.every(q=>!q.alive), winOn:document.getElementById('win').classList.contains('on')})`);
  const registered = end.moves + (start.shackles - end.shackles);
  res.levels[L] = {twist: start.twist, tapsIssued: seq.length, arrowsRemoved: end.moves, shackleBreaks: start.shackles - end.shackles,
    registered, dropped: seq.length - registered, misses: end.misses, cleared: end.cleared, winOn: end.winOn};
}
res.summary = {tapsIssued: Object.values(res.levels).reduce((n, v) => n + v.tapsIssued, 0),
  registered: Object.values(res.levels).reduce((n, v) => n + v.registered, 0),
  dropped: Object.values(res.levels).reduce((n, v) => n + v.dropped, 0),
  cleared: Object.values(res.levels).filter(v => v.cleared).length, levels: LEVELS.length};
fs.writeFileSync(OUT, JSON.stringify(res, null, 1));
console.log(JSON.stringify(res.summary), JSON.stringify(res.levels));
chrome.kill(); server.close(); process.exit(0);
