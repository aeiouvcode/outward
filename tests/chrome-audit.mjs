// Chrome/legibility audit for the OUTWARD live build, phone viewports.
// Measures contrast against real backgrounds, whether the grid toggle changes
// canvas pixels (with an idle floor), board width, and captures frames.
// usage: node tests/chrome-audit.mjs <out.json> <tag> [url]
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const ROOT = process.cwd();
const PORT = 18997, DBG = 19337;
const OUT = process.argv[2] || '/tmp/chrome-audit.json';
const TAG = process.argv[3] || 'run';
const BASE = process.argv[4] || `http://127.0.0.1:${PORT}/index.html`;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const MIME = {'.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png'};
const server = http.createServer((req, res) => {
  const p = decodeURIComponent(req.url.split('?')[0]);
  const f = path.join(ROOT, p === '/' ? 'index.html' : p);
  if (!f.startsWith(ROOT)) { res.writeHead(403).end(); return; }
  fs.readFile(f, (e, b) => {
    if (e) { res.writeHead(404).end('nf'); return; }
    res.writeHead(200, {'content-type': MIME[path.extname(f)] || 'application/octet-stream'}); res.end(b);
  });
});
if (!process.argv[4]) await new Promise(r => server.listen(PORT, r));
const chrome = spawn('/usr/bin/google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu',
  `--remote-debugging-port=${DBG}`, '--user-data-dir=/tmp/outward-audit-profile', '--no-first-run',
  '--no-default-browser-check', '--disable-extensions', '--hide-scrollbars', 'about:blank'], {stdio: ['ignore', 'ignore', 'pipe']});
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
await c.send('Emulation.setTouchEmulationEnabled', {enabled: true, maxTouchPoints: 5});

const lum = ([r, g, b]) => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
const parse = s => (s.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
const ratio = (fg, bg) => { const a = lum(parse(fg)), b = lum(parse(bg)); const [hi, lo] = a > b ? [a, b] : [b, a]; return +((hi + 0.05) / (lo + 0.05)).toFixed(2); };
async function tapEl(sel) {
  const [x, y] = await c.ev(`(()=>{const b=document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect();return [b.left+b.width/2,b.top+b.height/2]})()`);
  await c.send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: [{x, y, id: 1, radiusX: 6, radiusY: 6, force: 1}]});
  await sleep(20);
  await c.send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []});
}
async function shot(name) {
  const r = await c.send('Page.captureScreenshot', {format: 'png'});
  const p = `/downloads/outward-${TAG}-${name}.png`; fs.writeFileSync(p, Buffer.from(r.data, 'base64')); return p;
}

const res = {tag: TAG, base: BASE, viewports: {}};
for (const vp of [{w: 390, h: 844, dpr: 2, name: '390x844'}, {w: 412, h: 915, dpr: 2.625, name: '412x915'}]) {
  await c.send('Emulation.setDeviceMetricsOverride', {width: vp.w, height: vp.h, deviceScaleFactor: vp.dpr, mobile: true});
  const out = {};
  for (const level of [1, 30]) {
    await c.send('Page.navigate', {url: `${BASE}?level=${level}&skip`});
    await waitFor(async () => await c.ev('!!(window.__outward && __outward.G && __outward.G.sn.length)'));
    await sleep(350);
    const s = await c.ev(`(()=>{const cs=el=>getComputedStyle(el),body=document.body,
      tip=document.getElementById('tip'),hint=document.getElementById('hintBtn'),grid=document.getElementById('gridBtn'),
      badge=document.getElementById('hintN'),cv=document.getElementById('cv');
      return {tipColor:cs(tip).color,tipSize:cs(tip).fontSize,paper:cs(body).backgroundColor,
        bodyColor:cs(body).color,lvlColor:cs(document.getElementById('lvl')).color,
        hintGlyph:cs(hint.querySelector('svg')).stroke,hintBg:cs(hint).backgroundColor,
        gridGlyph:cs(grid.querySelector('svg')).stroke,gridBg:cs(grid).backgroundColor,
        badgeBg:cs(badge).backgroundColor,badgeColor:cs(badge).color,
        heartFill:cs(document.querySelector('.hearts path')).fill,
        boardCss:[cv.style.width,cv.style.height],boardPx:[cv.width,cv.height],
        footerH:Math.round(document.querySelector('footer').getBoundingClientRect().height),
        labels:[...document.querySelectorAll('footer .lbl')].map(e=>e.textContent),
        overflow:{docW:document.documentElement.scrollWidth,winW:innerWidth,docH:document.documentElement.scrollHeight,winH:innerHeight}}})()`);
    await c.ev(`(()=>{const cv=document.getElementById('cv'),x=cv.getContext('2d');window.__a=x.getImageData(0,0,cv.width,cv.height).data.slice();return 1})()`);
    await sleep(300);
    const floor = await c.ev(`(()=>{const cv=document.getElementById('cv'),b=cv.getContext('2d').getImageData(0,0,cv.width,cv.height).data;let n=0;for(let i=0;i<b.length;i+=4){if(b[i]!==window.__a[i]||b[i+1]!==window.__a[i+1]||b[i+2]!==window.__a[i+2])n++}return n})()`);
    const boardShot = await shot(`${vp.name}-L${level}-board`);
    await tapEl('#gridBtn');
    await sleep(300);
    const gridState = await c.ev('__outward.grid');
    const gridDelta = await c.ev(`(()=>{const cv=document.getElementById('cv'),b=cv.getContext('2d').getImageData(0,0,cv.width,cv.height).data;let n=0;for(let i=0;i<b.length;i+=4){if(b[i]!==window.__a[i]||b[i+1]!==window.__a[i+1]||b[i+2]!==window.__a[i+2])n++}return n})()`);
    const gridShot = await shot(`${vp.name}-L${level}-grid`);
    await tapEl('#gridBtn');
    await sleep(200);
    let hintShot = null;
    if (level === 1) { await tapEl('#hintBtn'); await sleep(500); hintShot = await shot(`${vp.name}-L1-hint`); }
    out['L' + level] = {
      styles: s,
      contrast: {tip: ratio(s.tipColor, s.paper), body: ratio(s.bodyColor, s.paper), lvl: ratio(s.lvlColor, s.paper),
        hintGlyph: ratio(s.hintGlyph, s.hintBg), gridGlyph: ratio(s.gridGlyph, s.gridBg), badgeText: ratio(s.badgeColor, s.badgeBg), hearts: ratio(s.heartFill, s.paper)},
      canvas: {pixels: s.boardPx[0] * s.boardPx[1], idleChanged: floor, gridChanged: gridDelta, gridOn: gridState,
        gridSharePct: +(100 * gridDelta / (s.boardPx[0] * s.boardPx[1])).toFixed(3)},
      screenshots: {board: boardShot, gridOn: gridShot, hint: hintShot}
    };
  }
  res.viewports[vp.name] = out;
}
res.logs = c.logs.slice(0, 10);
fs.writeFileSync(OUT, JSON.stringify(res, null, 2) + '\n');
console.log(JSON.stringify(res, null, 2));
c.ws.close(); chrome.kill('SIGKILL'); server.close(); process.exit(0);
