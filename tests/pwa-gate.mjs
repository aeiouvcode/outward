// The PWA gate, in one run, both directions.
// 1. the worker installs and controls the page
// 2. a NEW build served from the same URL appears on reload (network-first: no stale-build trap)
// 3. with the server dead, the page still comes up from the cache (offline actually works)
// usage: node tests/pwa-gate.mjs   (run on the pwa branch)
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const ROOT = process.cwd(), PORT = 19007, DBG = 19347;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const MIME = {'.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.webmanifest': 'application/manifest+json'};

let PAGE = Buffer.from(fs.readFileSync(path.join(ROOT, 'index.html')).toString().replace('</title>', '</title><!-- build-A -->'));
let dead = false;
const server = http.createServer((req, res) => {
  if (dead) { res.destroy(); return; }
  const url = req.url.split('?')[0];
  if (url === '/' || url === '/index.html') { res.writeHead(200, {'content-type': 'text/html'}); res.end(PAGE); return; }
  const f = path.join(ROOT, url);
  if (!f.startsWith(ROOT)) { res.writeHead(403).end(); return; }
  fs.readFile(f, (e, b) => { if (e) { res.writeHead(404).end('nf'); return; }
    res.writeHead(200, {'content-type': MIME[path.extname(f)] || 'application/octet-stream'}); res.end(b); });
});
await new Promise(r => server.listen(PORT, r));

const chrome = spawn('/usr/bin/google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu',
  `--remote-debugging-port=${DBG}`, `--user-data-dir=/tmp/outward-pwa-profile-${Date.now()}`, '--no-first-run',
  '--no-default-browser-check', '--disable-extensions', '--hide-scrollbars', 'about:blank'], {stdio: ['ignore', 'ignore', 'pipe']});
const waitFor = async (fn, tries = 200, ms = 100) => { for (let i = 0; i < tries; i++) { try { const v = await fn(); if (v) return v; } catch {} await sleep(ms); } throw new Error('timeout'); };
class CDP {
  constructor(url) { this.ws = new WebSocket(url); this.id = 0; this.p = new Map(); this.logs = [];
    this.ready = new Promise((res, rej) => { this.ws.addEventListener('open', () => res()); this.ws.addEventListener('error', () => rej(new Error('ws'))); });
    this.ws.addEventListener('message', ev => { const m = JSON.parse(ev.data);
      if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') this.logs.push(m.params.entry.text);
      if (m.id && this.p.has(m.id)) { const {res, rej} = this.p.get(m.id); this.p.delete(m.id); m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result); } }); }
  async send(method, params) { await this.ready; const id = ++this.id; this.ws.send(JSON.stringify({id, method, params: params || {}})); return new Promise((res, rej) => this.p.set(id, {res, rej})); }
  async ev(expr) { const r = await this.send('Runtime.evaluate', {expression: expr, returnByValue: true, awaitPromise: true});
    if (r.exceptionDetails) throw new Error('eval: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text)); return r.result.value; }
}
const page = await waitFor(async () => { const a = await (await fetch(`http://127.0.0.1:${DBG}/json`)).json(); return a.find(x => x.type === 'page') || null; });
const c = new CDP(page.webSocketDebuggerUrl);
await c.send('Page.enable'); await c.send('Runtime.enable'); await c.send('Log.enable');
await c.send('Emulation.setDeviceMetricsOverride', {width: 412, height: 915, deviceScaleFactor: 2.625, mobile: true});
await c.send('Emulation.setTouchEmulationEnabled', {enabled: true, maxTouchPoints: 5});

const out = {steps: {}, logs: []};
const URL_ = `http://127.0.0.1:${PORT}/index.html`;

// 1. first load: the worker installs, claims, and controls this page
await c.send('Page.navigate', {url: URL_});
await waitFor(async () => await c.ev('!!(window.__outward && __outward.G)'));
out.steps.controlled = await waitFor(async () => await c.ev('!!navigator.serviceWorker.controller'), 100, 100).catch(() => false);
out.steps.swState = await c.ev('window.__swState || "none"');
out.steps.scriptTag = await c.ev("!!document.querySelector('script[src=\"pwa.js\"]')");
out.steps.swSupported = await c.ev('"serviceWorker" in navigator');
out.steps.regs = await c.ev('navigator.serviceWorker.getRegistrations().then(r => r.length)');
out.steps.caches = await c.ev('caches.keys()');
out.steps.shell = await c.ev(`caches.open('outward-v1').then(c => c.keys()).then(ks => ks.map(k => k.url.split('/').pop()))`);

// 2. a NEW build on the same URL must appear on reload, and must REPLACE the cached copy
const cached = () => c.ev(`caches.open('outward-v1').then(c => c.match('./index.html')).then(r => r ? r.text() : '')`);
out.steps.cachedAfterFirstLoad = (await cached()).includes('build-A');
PAGE = Buffer.from(PAGE.toString().replace('build-A', 'build-B'));
await c.send('Page.reload', {ignoreCache: false});
await waitFor(async () => await c.ev('!!(window.__outward && __outward.G)'));
out.steps.newBuildVisible = await c.ev(`document.documentElement.outerHTML.includes('build-B')`);
// THE ASSERTION: the fallback copy is the build the user last loaded, never an older one
const after = await cached();
out.steps.cacheHoldsNewBuild = after.includes('build-B');
out.steps.cacheHoldsNoOlderBuild = !after.includes('build-A');

// 3. server dead: the page must come up from cache as the LAST build, not the first
dead = true;
await c.send('Page.reload', {ignoreCache: false});
await sleep(1200);
out.steps.offlineBoots = await c.ev('!!(window.__outward && __outward.G)').catch(() => false);
out.steps.offlineIsNewBuild = await c.ev(`document.documentElement.outerHTML.includes('build-B')`).catch(() => false);
out.steps.offlineIsNotOldBuild = await c.ev(`!document.documentElement.outerHTML.includes('build-A')`).catch(() => false);
out.logs = c.logs;
const need = ['controlled','cachedAfterFirstLoad','newBuildVisible','cacheHoldsNewBuild','cacheHoldsNoOlderBuild','offlineBoots','offlineIsNewBuild','offlineIsNotOldBuild'];
out.assertions = need.map(k => ({name: k, ok: out.steps[k] === true}));
out.failed = out.assertions.filter(a => !a.ok).map(a => a.name);
out.pass = out.failed.length === 0;
console.log(JSON.stringify(out, null, 1));
try { chrome.kill('SIGKILL'); } catch {}
server.close();
process.exit(out.pass ? 0 : 1);
