// Measured race harness for the live OUTWARD build (single index.html).
// Real touch input through CDP at Pixel 6 portrait metrics (412x915 css @ DPR 2.625).
// Cases:
//   race     - clear all but the last arrow, tap it, restart during the win delay
//   control  - normal clear: last-tap -> win-sheet delay, stars recorded correctly
//   hint     - restart level 1 just before its 1.5s auto-hint; onset time after restart
//   window   - scheduled win-sheet delay (exposure window) per level, from the shipped formula
//   blocked  - blocked tap still costs a heart and gives feedback
// usage: node tests/stale-callback-race.mjs <out.json> <tag> [case,case,...]
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const ROOT = process.cwd();
const PORT = 18991, DBG = 19331;
const OUT = process.argv[2] || '/tmp/race-out.json';
const TAG = process.argv[3] || 'run';
const ONLY = (process.argv[4] || 'race,control,hint,window,blocked').split(',');
// optional 5th arg: run the same cases against a deployed URL instead of the local file
const BASE = process.argv[5] || `http://127.0.0.1:${PORT}/index.html`;
const sleep = ms => new Promise(r => setTimeout(r, ms));

const MIME = {'.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.json': 'application/json'};
const server = http.createServer((req, res) => {
  const p = decodeURIComponent(req.url.split('?')[0]);
  const f = path.join(ROOT, p === '/' ? 'index.html' : p);
  if (!f.startsWith(ROOT)) { res.writeHead(403).end(); return; }
  fs.readFile(f, (e, b) => {
    if (e) { res.writeHead(404).end('nf'); return; }
    res.writeHead(200, {'content-type': MIME[path.extname(f)] || 'application/octet-stream'});
    res.end(b);
  });
});
if (!process.argv[5]) await new Promise(r => server.listen(PORT, r));

const chrome = spawn('/usr/bin/google-chrome', [
  '--headless=new', '--no-sandbox', '--disable-gpu', `--remote-debugging-port=${DBG}`,
  '--user-data-dir=/tmp/outward-race-profile', '--no-first-run', '--no-default-browser-check',
  '--disable-extensions', '--disable-background-networking', '--hide-scrollbars', 'about:blank'
], {stdio: ['ignore', 'ignore', 'pipe']});

async function waitFor(fn, tries = 120, ms = 100) {
  for (let i = 0; i < tries; i++) { try { const v = await fn(); if (v) return v; } catch {} await sleep(ms); }
  throw new Error('waitFor timeout');
}

class CDP {
  constructor(url) {
    this.ws = new WebSocket(url); this.id = 0; this.p = new Map(); this.logs = [];
    this.ready = new Promise((res, rej) => {
      this.ws.addEventListener('open', () => res());
      this.ws.addEventListener('error', () => rej(new Error('ws error')));
    });
    this.ws.addEventListener('message', ev => {
      const m = JSON.parse(ev.data);
      if (m.method === 'Log.entryAdded') this.logs.push({src: m.params.entry.source, level: m.params.entry.level, text: m.params.entry.text});
      if (m.method === 'Runtime.consoleAPICalled') this.logs.push({src: 'console', level: m.params.type, text: (m.params.args || []).map(a => a.value || a.description || '').join(' ')});
      if (m.method === 'Runtime.exceptionThrown') this.logs.push({src: 'exception', level: 'error', text: JSON.stringify(m.params.exceptionDetails.text || '')});
      if (m.id && this.p.has(m.id)) {
        const {res, rej} = this.p.get(m.id); this.p.delete(m.id);
        m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result);
      }
    });
  }
  async send(method, params) {
    await this.ready; const id = ++this.id;
    this.ws.send(JSON.stringify({id, method, params: params || {}}));
    return new Promise((res, rej) => this.p.set(id, {res, rej}));
  }
  async ev(expr) {
    const r = await this.send('Runtime.evaluate', {expression: expr, returnByValue: true, awaitPromise: true});
    if (r.exceptionDetails) throw new Error('eval: ' + (r.exceptionDetails.exception && r.exceptionDetails.exception.description || r.exceptionDetails.text));
    return r.result.value;
  }
}

const page = await waitFor(async () => {
  const a = await (await fetch(`http://127.0.0.1:${DBG}/json`)).json();
  return a.find(x => x.type === 'page') || null;
});
const c = new CDP(page.webSocketDebuggerUrl);
await c.send('Page.enable');
await c.send('Runtime.enable');
await c.send('Log.enable');
await c.send('Emulation.setDeviceMetricsOverride', {width: 412, height: 915, deviceScaleFactor: 2.625, mobile: true});
await c.send('Emulation.setTouchEmulationEnabled', {enabled: true, maxTouchPoints: 5});

async function openLevel(L, clearStorage) {
  if (clearStorage) { try { await c.ev('localStorage.clear()'); } catch {} }
  await c.send('Page.navigate', {url: `${BASE}?level=${L}&skip`});
  await waitFor(async () => await c.ev('!!(window.__outward && __outward.G && __outward.G.sn && __outward.G.sn.length)'));
  await sleep(300);
}
async function tapXY(x, y) {
  await c.send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: [{x, y, id: 1, radiusX: 6, radiusY: 6, force: 1}]});
  await sleep(25);
  await c.send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []});
  await sleep(20);
}
async function tapCell(idx) {
  const [x, y] = await c.ev(`__outward.cellCenter(${idx})`);
  await tapXY(x, y);
}
async function tapEl(sel) {
  const [x, y] = await c.ev(`(()=>{const b=document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect();return [b.left+b.width/2,b.top+b.height/2]})()`);
  await tapXY(x, y);
}
async function shot(name) {
  const r = await c.send('Page.captureScreenshot', {format: 'png'});
  const p = `/downloads/outward-${TAG}-${name}.png`;
  fs.writeFileSync(p, Buffer.from(r.data, 'base64'));
  return p;
}
async function settle(maxMs = 3000) {
  const t = Date.now();
  for (;;) {
    if (!(await c.ev('__outward.G.sn.some(s=>s.moving)'))) return Date.now() - t;
    if (Date.now() - t > maxMs) return -1;
    await sleep(25);
  }
}
// Clear down to the last alive arrow, letting each release animation finish
// (moving arrows are excluded from removable()).
async function clearAllButLast() {
  let guard = 0;
  for (;;) {
    await settle();
    const alive = await c.ev('__outward.G.sn.filter(s=>s.alive).length');
    if (alive <= 1) return {alive, rem: await c.ev('__outward.removable()')};
    const rem = await c.ev('__outward.removable()');
    if (!rem.length) throw new Error('no removable arrow with ' + alive + ' alive');
    const cell = await c.ev(`__outward.G.sn[${rem[0]}].cells[0]`);
    await tapCell(cell);
    if (++guard > 400) throw new Error('clear loop stuck');
  }
}
const stateExpr = `(()=>{const S=__outward;const ls={};for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);ls[k]=localStorage.getItem(k)}
 return {level:S.L,done:S.done,moves:S.moves,misses:S.misses,hint:S.hint,hearts:S.hearts,maxH:S.maxH,
 alive:S.G.sn.filter(s=>s.alive).length,lines:S.G.sn.length,
 winOn:document.getElementById('win').classList.contains('on'),winH:document.getElementById('winH').textContent,winP:document.getElementById('winP').textContent,
 loseOn:document.getElementById('lose').classList.contains('on'),tip:document.getElementById('tip').textContent,storage:ls}})()`;

const res = {tag: TAG, base: BASE, metrics: '412x915 css @ DPR 2.625 (Pixel 6 portrait)', cases: {}};

if (ONLY.includes('race')) {
  await openLevel(1, true);
  const cleared = await clearAllButLast();
  const lastIdx = cleared.rem[0];
  const lines = await c.ev('__outward.G.sn.length');
  const lastCell = await c.ev(`__outward.G.sn[${lastIdx}].cells[0]`);
  const t0 = Date.now();
  await tapCell(lastCell);
  const afterTap = await c.ev(`({done:__outward.done,moves:__outward.moves,winOn:document.getElementById('win').classList.contains('on')})`);
  await sleep(60);
  await tapEl('#menu');
  const restartMs = Date.now() - t0;
  const fresh = await c.ev(`({level:__outward.L,alive:__outward.G.sn.filter(s=>s.alive).length,moves:__outward.moves,winOn:document.getElementById('win').classList.contains('on')})`);
  await sleep(2200);
  res.cases.race = {
    level: 1, lines, rightAfterLastTap: afterTap, restartAtMs: restartMs, freshBoard: fresh,
    after2200ms: await c.ev(stateExpr), screenshot: await shot('race-after2200')
  };
}

if (ONLY.includes('control')) {
  await openLevel(1, true);
  const cleared2 = await clearAllButLast();
  const lastIdx2 = cleared2.rem[0];
  const lines2 = await c.ev('__outward.G.sn.length');
  const lastCell2 = await c.ev(`__outward.G.sn[${lastIdx2}].cells[0]`);
  const tCtrl = Date.now();
  await tapCell(lastCell2);
  let winDelay = -1;
  for (let i = 0; i < 500; i++) {
    if (await c.ev(`document.getElementById('win').classList.contains('on')`)) { winDelay = Date.now() - tCtrl; break; }
    await sleep(10);
  }
  await sleep(200);
  res.cases.control = {level: 1, lines: lines2, winDelayMs: winDelay, after: await c.ev(stateExpr), screenshot: await shot('control-win')};
}

if (ONLY.includes('hint')) {
  // restart just before the 1500ms auto-hint, then time the hint onset after restart
  await openLevel(1, true);      // openLevel already waits 300ms after the board appears
  await sleep(1000);             // ~1300ms after load
  const tR = Date.now();
  await tapEl('#menu');
  const restartAt = Date.now() - tR;
  let onset = -1;
  for (let i = 0; i < 400; i++) {
    if ((await c.ev('__outward.hint')) >= 0) { onset = Date.now() - tR; break; }
    await sleep(15);
  }
  const earlyShot = await shot('hint-onset');
  res.cases.hint = {restartAtMs: restartAt, hintOnsetAfterRestartMs: onset, screenshot: earlyShot,
    state: await c.ev(stateExpr)};
  // control: untouched level 1 gets its hint about 1500ms after load
  await openLevel(1, true);
  const tL = Date.now();
  let onset2 = -1;
  for (let i = 0; i < 400; i++) {
    if ((await c.ev('__outward.hint')) >= 0) { onset2 = Date.now() - tL; break; }
    await sleep(15);
  }
  res.cases.hint.controlNoRestartOnsetMs = onset2 + 300;
}

if (ONLY.includes('window')) {
  const rows = [];
  for (const L of [1, 10, 30, 60, 100]) {
    await openLevel(L, false);
    rows.push(await c.ev(`(()=>{const S=__outward,G=S.G;
      const totals=G.sn.map(s=>{const h=s.cells[s.cells.length-1],x=h%G.C,y=(h/G.C)|0;
        const toEdge=s.dir===1?G.C-x:s.dir===3?x+1:s.dir===2?G.R-y:y+1;return toEdge+s.cells.length+1});
      const maxT=Math.max(...totals);
      return {level:S.L,arrows:G.sn.length,grid:[G.C,G.R],maxTotal:maxT,
        winSheetDelayMs:300+maxT*26+250, shortestArrowDelayMs:300+Math.min(...totals)*26+250}})()`));
  }
  res.cases.window = {note: 'scheduled delay from the final tap to the win sheet (300+total*26, plus win() 250ms)', rows};
}

if (ONLY.includes('blocked')) {
  await openLevel(1, true);
  await settle();
  const blocked = await c.ev(`(()=>{const S=__outward,rem=new Set(S.removable());
    const idx=S.G.sn.map((s,i)=>i).filter(i=>S.G.sn[i].alive&&!rem.has(i));return idx[0]})()`);
  const cell = await c.ev(`__outward.G.sn[${blocked}].cells[0]`);
  const before = await c.ev(`({hearts:__outward.hearts,misses:__outward.misses})`);
  await tapCell(cell);
  await sleep(120);
  const mid = await c.ev(`({hearts:__outward.hearts,misses:__outward.misses,tip:document.getElementById('tip').textContent,
    red:__outward.G.sn[${blocked}].red,bump:!!__outward.G.sn[${blocked}].bump,
    heartsDom:document.getElementById('hearts').children.length,
    lostHearts:document.querySelectorAll('#hearts .lost').length})`);
  const blockedShot = await shot('blocked-tap');
  await sleep(900);
  const after = await c.ev(`({hearts:__outward.hearts,red:__outward.G.sn[${blocked}].red,bump:!!__outward.G.sn[${blocked}].bump,
    lostHearts:document.querySelectorAll('#hearts .lost').length,winOn:document.getElementById('win').classList.contains('on'),
    loseOn:document.getElementById('lose').classList.contains('on')})`);
  res.cases.blocked = {blockedArrow: blocked, before, at120ms: mid, at1020ms: after, screenshot: blockedShot};
}

res.logs = c.logs.slice(0, 40);
res.logCount = c.logs.length;

// expectations: the suite fails loudly instead of printing numbers for a human to read
const failures = [];
const chk = (cond, msg) => { if (!cond) failures.push(msg); };
if (res.cases.race) {
  const a = res.cases.race.after2200ms;
  chk(a.winOn === false, 'race: win sheet shown on the restarted board');
  chk(a.done === false, 'race: restarted board marked done');
  chk(Object.keys(a.storage).length === 0, 'race: stars written for an unplayed board');
  chk(a.moves === 0 && a.alive > 0, 'race: restarted board state changed');
}
if (res.cases.control) {
  chk(res.cases.control.after.winOn === true, 'control: win sheet missing');
  chk(res.cases.control.winDelayMs > 300 && res.cases.control.winDelayMs < 2500, 'control: win delay out of range');
  chk(/arrows, /.test(res.cases.control.after.winP), 'control: win text wrong');
  chk(res.cases.control.after.storage['outward2.stars'] === '{"1":3}', 'control: stars not recorded');
}
if (res.cases.hint) {
  chk(res.cases.hint.hintOnsetAfterRestartMs >= 1200, 'hint: stale hint leaked into the restarted board');
  chk(res.cases.hint.controlNoRestartOnsetMs > 1200 && res.cases.hint.controlNoRestartOnsetMs < 2200, 'hint: untouched control onset wrong');
}
if (res.cases.blocked) {
  chk(res.cases.blocked.at120ms.hearts === res.cases.blocked.before.hearts - 1, 'blocked: heart not lost');
  chk(res.cases.blocked.at1020ms.lostHearts >= 1, 'blocked: lost heart not drawn');
  chk(res.cases.blocked.at1020ms.winOn === false && res.cases.blocked.at1020ms.loseOn === false, 'blocked: sheet appeared');
}
chk(!res.logs.some(l => l.level === 'error'), 'console/page errors: ' + JSON.stringify(res.logs.filter(l => l.level === 'error')));
res.failures = failures;
res.pass = failures.length === 0;

fs.writeFileSync(OUT, JSON.stringify(res, null, 2) + '\n');
console.log(JSON.stringify({tag: res.tag, pass: res.pass, failures: res.failures, cases: Object.keys(res.cases)}, null, 2));
c.ws.close();
chrome.kill('SIGKILL');
server.close();
process.exit(res.pass ? 0 : 1);
