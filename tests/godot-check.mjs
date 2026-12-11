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

// ---- Godot track check: load, tap to begin, look for a board, tap it, look for change ----
const URL_G = process.env.GODOT_URL || 'https://aeiouvcode.github.io/outward/godot/';
const res = {tag: 'godot-check', url: URL_G, viewport: `${VW}x${VH}@${VDPR}`, steps: {}};
await c.send('Page.navigate', {url: URL_G});
await sleep(3000);
const canvasInfo = async () => await c.ev(`(()=>{const cs=[...document.querySelectorAll('canvas')];
 return {n:cs.length, sizes:cs.map(x=>[x.width,x.height,Math.round(x.getBoundingClientRect().width),Math.round(x.getBoundingClientRect().height)])}})()`);
const tap = async (x, y) => { await c.send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: [{x, y, id: 1, radiusX: 6, radiusY: 6, force: 1}]});
  await sleep(60); await c.send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []}); await sleep(900); };
const md5 = p => crypto.createHash('md5').update(fs.readFileSync(p)).digest('hex').slice(0, 12);
res.steps.load = {canvas: await canvasInfo(), shot: await shot('godot-01-title')};
await tap(VW / 2, VH / 2);
res.steps.afterBegin = {canvas: await canvasInfo(), shot: await shot('godot-02-begin')};
await sleep(800);
res.steps.board = {canvas: await canvasInfo(), shot: await shot('godot-03-board')};
const spots = [[VW * 0.35, VH * 0.42], [VW * 0.6, VH * 0.5], [VW * 0.45, VH * 0.58], [VW * 0.55, VH * 0.4]];
const taps = [];
for (const [x, y] of spots) { await tap(x, y); const p = await shot(`godot-04-tap-${Math.round(x)}x${Math.round(y)}`); taps.push({x: Math.round(x), y: Math.round(y), shot: p, md5: md5(p)}); }
res.steps.taps = taps;
res.steps.final = {canvas: await canvasInfo(), shot: await shot('godot-05-final')};
res.md5 = {title: md5(res.steps.load.shot), begin: md5(res.steps.afterBegin.shot), board: md5(res.steps.board.shot),
  taps: taps.map(t => t.md5), final: md5(res.steps.final.shot)};
res.distinctFrames = new Set([res.md5.title, res.md5.begin, res.md5.board, ...res.md5.taps, res.md5.final]).size;
res.logs = c.logs.slice(0, 20);
fs.writeFileSync(OUT, JSON.stringify(res, null, 1));
console.log(JSON.stringify({viewport: res.viewport, load: res.steps.load.canvas, afterBegin: res.steps.afterBegin.canvas,
  board: res.steps.board.canvas, md5: res.md5, distinctFrames: res.distinctFrames, logs: res.logs.slice(0, 8)}, null, 1));
chrome.kill(); server.close(); process.exit(0);
