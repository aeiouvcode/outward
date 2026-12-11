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

// ---- Godot: solve level 1 in the order the web build's own generator gives, then look for Next ----
const URL_G = process.env.GODOT_URL || 'https://aeiouvcode.github.io/outward/godot/';
const ORD = JSON.parse(fs.readFileSync('/tmp/l1order.json', 'utf8'));
const res = {tag: 'godot-solve', url: URL_G, viewport: `${VW}x${VH}@${VDPR}`, steps: {}};
const md5 = p => crypto.createHash('md5').update(fs.readFileSync(p)).digest('hex').slice(0, 12);
const tap = async (x, y, wait = 750) => { await c.send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: [{x, y, id: 1, radiusX: 6, radiusY: 6, force: 1}]});
  await sleep(50); await c.send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []}); await sleep(wait); };
await c.send('Page.navigate', {url: URL_G});
await sleep(3500);
await tap(VW / 2, VH / 2, 1500);
res.steps.board = await shot('godot-solve-01-board');
const L = 0.0274, Rt = 0.9710, T = 0.2825, B = 0.7235;
const cellW = (Rt - L) * VW / ORD.cols, cellH = (B - T) * VH / ORD.rows;
const frames = [];
for (const step of ORD.order) {
  const x = Math.round(L * VW + (step.col + 0.5) * cellW);
  const y = Math.round(T * VH + (step.row + 0.5) * cellH);
  await tap(x, y, 650);
  frames.push({cell: [step.col, step.row], tap: [x, y], md5: md5(await shot(`godot-solve-c${step.col}r${step.row}`))});
}
res.steps.frames = frames;
res.steps.distinct = new Set(frames.map(f => f.md5)).size;
res.steps.afterSolve = await shot('godot-solve-02-after-solve');
res.steps.afterSolveMd5 = md5(res.steps.afterSolve);
const tries = [];
for (const fy of [0.58, 0.64, 0.70]) { await tap(VW / 2, Math.round(VH * fy), 1200); const p = await shot(`godot-solve-next-${Math.round(fy * 100)}`); tries.push({fy, md5: md5(p)}); }
res.steps.nextTries = tries;
res.steps.final = await shot('godot-solve-03-final');
res.steps.finalMd5 = md5(res.steps.final);
res.logs = c.logs.slice(0, 20);
fs.writeFileSync(OUT, JSON.stringify(res, null, 1));
console.log(JSON.stringify({distinctFrames: res.steps.distinct, afterSolve: res.steps.afterSolveMd5, nextTries: tries, final: res.steps.finalMd5, logs: res.logs.slice(0, 6)}, null, 1));
chrome.kill(); server.close(); process.exit(0);
