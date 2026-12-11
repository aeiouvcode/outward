// Tap-feel measurement for the live OUTWARD build.
// Answers one question with numbers: with your eyes shut, is a blocked tap
// distinguishable from a clean slide?
//  - audio: re-instantiates the exact Snd node graphs from index.html into an
//    OfflineAudioContext and measures duration, peak, RMS, spectral centroid and
//    onset of each cue. This is a faithful re-instantiation of the shipped graph,
//    not a capture of the live context - stated plainly because it matters.
//  - visual: time from touch to the first changed canvas pixel, per case.
// usage: node tests/tap-feel.mjs <out.json> [url]
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const ROOT = process.cwd();
const PORT = 18995, DBG = 19335;
const OUT = process.argv[2] || '/tmp/tap-feel.json';
const BASE = process.argv[3] || `http://127.0.0.1:${PORT}/index.html`;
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
if (!process.argv[3]) await new Promise(r => server.listen(PORT, r));
const chrome = spawn('/usr/bin/google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu',
  `--remote-debugging-port=${DBG}`, '--user-data-dir=/tmp/outward-feel-profile', '--no-first-run',
  '--no-default-browser-check', '--disable-extensions', '--hide-scrollbars', '--autoplay-policy=no-user-gesture-required',
  'about:blank'], {stdio: ['ignore', 'ignore', 'pipe']});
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
await c.send('Emulation.setDeviceMetricsOverride', {width: 390, height: 844, deviceScaleFactor: 2, mobile: true});
await c.send('Emulation.setTouchEmulationEnabled', {enabled: true, maxTouchPoints: 5});
await c.send('Page.navigate', {url: `${BASE}?level=1&skip`});
await waitFor(async () => await c.ev('!!(window.__outward && __outward.G && __outward.G.sn.length)'));
await sleep(400);

async function shot(name) {
  const r = await c.send('Page.captureScreenshot', {format: 'png'});
  const p = `/downloads/outward-feel-${name}.png`; fs.writeFileSync(p, Buffer.from(r.data, 'base64')); return p;
}

// ---- audio: re-instantiate the shipped graphs offline and measure them
const audio = await c.ev(`(async()=>{
 const SR=44100,DUR=1.4;
 function noiseBuf(ctx){const n=ctx.sampleRate*.8,b=ctx.createBuffer(1,n,ctx.sampleRate),d=b.getChannelData(0);let l=0;for(let i=0;i<n;i++){l=(l+.04*(Math.random()*2-1))/1.04;d[i]=l*3.2}return b}
 async function render(kind,len,hp){
  const ctx=new OfflineAudioContext(1,Math.round(SR*DUR),SR);
  const lp=ctx.createBiquadFilter();lp.type='lowpass';lp.frequency.value=5000;
  const comp=ctx.createDynamicsCompressor();comp.threshold.value=-22;comp.ratio.value=4;
  const out=ctx.createGain();out.gain.value=.5;
  let tail=out;
  if(hp){const h=ctx.createBiquadFilter();h.type='highpass';h.frequency.value=400;h.Q.value=0.7;out.connect(h);tail=h}
  tail.connect(lp);lp.connect(comp);comp.connect(ctx.destination);
  const tone=(f,dur,vol,type,at)=>{const t=at||ctx.currentTime,o=ctx.createOscillator(),g=ctx.createGain();o.type=type||'sine';o.frequency.setValueAtTime(f,t);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(vol,t+.012);g.gain.exponentialRampToValueAtTime(.0008,t+dur);o.connect(g);g.connect(out);o.start(t);o.stop(t+dur+.05)};
  if(kind==='whoosh'){const t=ctx.currentTime,s=ctx.createBufferSource();s.buffer=noiseBuf(ctx);const f=ctx.createBiquadFilter();f.type='bandpass';f.Q.value=1;
   const dur=.28+Math.min(len,14)*.02;f.frequency.setValueAtTime(380,t);f.frequency.exponentialRampToValueAtTime(2000,t+dur*.6);f.frequency.exponentialRampToValueAtTime(800,t+dur);
   const g=ctx.createGain();g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.3,t+.05);g.gain.exponentialRampToValueAtTime(.001,t+dur);
   s.connect(f);f.connect(g);g.connect(out);s.start(t);s.stop(t+dur+.05);tone(250+Math.random()*40,.08,.03,'sine',t)}
  else {const t=ctx.currentTime,o=ctx.createOscillator(),g=ctx.createGain();o.frequency.setValueAtTime(150,t);o.frequency.exponentialRampToValueAtTime(60,t+.2);
   g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.3,t+.01);g.gain.exponentialRampToValueAtTime(.001,t+.26);o.connect(g);g.connect(out);o.start(t);o.stop(t+.3);
   const k=ctx.createOscillator(),kg=ctx.createGain();k.type='triangle';k.frequency.setValueAtTime(430,t);k.frequency.exponentialRampToValueAtTime(300,t+.12);
   kg.gain.setValueAtTime(0,t);kg.gain.linearRampToValueAtTime(.2,t+.008);kg.gain.exponentialRampToValueAtTime(.001,t+.17);k.connect(kg);kg.connect(out);k.start(t);k.stop(t+.19)}
  const buf=await ctx.startRendering();const d=buf.getChannelData(0);
  let peak=0,rms=0,onset=-1,last=-1;const thr=Math.pow(10,-40/20);
  for(let i=0;i<d.length;i++){const a=Math.abs(d[i]);if(a>peak)peak=a;rms+=d[i]*d[i];if(a>thr){if(onset<0)onset=i;last=i}}
  rms=Math.sqrt(rms/d.length);
  // A-weighted level from one 4096-point DFT of the loudest window
  let best=onset<0?0:onset,bestE=-1;for(let s2=Math.max(0,onset);s2+4096<d.length;s2+=1024){let e=0;for(let i=0;i<4096;i++)e+=d[s2+i]*d[s2+i];if(e>bestE){bestE=e;best=s2}}
  const N=4096,win=new Float32Array(N);for(let i=0;i<N;i++)win[i]=d[best+i]*(0.5-0.5*Math.cos(2*Math.PI*i/(N-1)));
  const Aw=f=>{const f2=f*f;const num=12194*12194*f2*f2;const den=(f2+20.6*20.6)*Math.sqrt((f2+107.7*107.7)*(f2+737.9*737.9))*(f2+12194*12194);return 20*Math.log10(num/den)+2.0};
  let aEnergy=0,centroidNum=0,centroidDen=0,peakF=0,peakM=0;
  for(let k=1;k<N/2;k++){let re=0,im=0;for(let i=0;i<N;i++){const a=-2*Math.PI*k*i/N;re+=win[i]*Math.cos(a);im+=win[i]*Math.sin(a)}
   const mag=Math.hypot(re,im)/N,f=k*SR/N;centroidNum+=f*mag;centroidDen+=mag;if(mag>peakM){peakM=mag;peakF=f}
   const w=Math.pow(10,Aw(f)/20);aEnergy+=mag*mag*w*w}
  const aRms=Math.sqrt(aEnergy/2);
  return {kind,hp:!!hp,onsetMs:+(onset/SR*1000).toFixed(1),durationMs:+((last-onset)/SR*1000).toFixed(1),
   peak:+peak.toFixed(4),rms:+rms.toFixed(4),centroidHz:Math.round(centroidNum/centroidDen),peakHz:Math.round(peakF),
   aWeightedRmsDb:+ (20*Math.log10(aRms+1e-12)).toFixed(1)}
 }
 const full={},hp={};
 for(const k of ['whoosh','bump']){full[k]=await render(k,k==='whoosh'?8:0,false);hp[k]=await render(k,k==='whoosh'?8:0,true)}
 return {full,hp400:hp,sampleRate:SR,
  note:'full = shipped chain; hp400 = same chain with a 400 Hz high-pass, a stand-in for a phone speaker that cannot reproduce the 150-60 Hz thud'}
})()`);

// ---- visual onset, measured in-page (CDP polling would measure the harness, not the game):
// pointerdown timestamp -> first animation frame where the board state has committed.
await c.ev(`(()=>{const cv=document.getElementById('cv');
 window.__feel={t0:0,t1:0,m0:__outward.moves,bumps:__outward.G.sn.filter(s=>s.bump).length};
 cv.addEventListener('pointerdown',()=>{window.__feel.t0=performance.now();window.__feel.m0=__outward.moves;
   window.__feel.bumps=__outward.G.sn.filter(s=>s.bump).length;window.__feel.t1=0;},{capture:true});
 const tick=()=>{const f=window.__feel;
   if(f.t0&&!f.t1&&(__outward.moves>f.m0||__outward.G.sn.filter(s=>s.bump).length>f.bumps))f.t1=performance.now();
   requestAnimationFrame(tick)};requestAnimationFrame(tick);return 1})()`);

async function visualOnset(kind) {
  const rem = await c.ev('__outward.removable()');
  let idx;
  if (kind === 'clear') idx = rem[0];
  else { const alive = await c.ev('__outward.G.sn.map((s,i)=>i).filter(i=>__outward.G.sn[i].alive)'); idx = alive.find(i => !rem.includes(i)); }
  const cell = await c.ev(`__outward.G.sn[${idx}].cells[0]`);
  const [x, y] = await c.ev(`__outward.cellCenter(${cell})`);
  await c.send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: [{x, y, id: 1, radiusX: 6, radiusY: 6, force: 1}]});
  await c.send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []});
  await sleep(kind === 'clear' ? 90 : 130);
  const frame = await shot(`${kind}-response`);
  const ms = await c.ev(`(()=>{const f=window.__feel;return {onsetMs:f.t0&&f.t1?+(f.t1-f.t0).toFixed(1):null,touchToNowMs:+(performance.now()-f.t0).toFixed(1)}})()`);
  await sleep(1200);
  return {kind, arrow: idx, ...ms, frame};
}
const clearVis = await visualOnset('clear');
const blockedVis = await visualOnset('blocked');

// ---- idle control: no touch, does the canvas change on its own? (polling floor)
await c.ev(`(()=>{const cv=document.getElementById('cv'),c=cv.getContext('2d');window.__b=c.getImageData(0,0,cv.width,cv.height).data.slice();return 1})()`);
const idleChanged = await c.ev(`(()=>{const cv=document.getElementById('cv'),b=cv.getContext('2d').getImageData(0,0,cv.width,cv.height).data;for(let i=0;i<b.length;i+=4){if(b[i]!==window.__b[i]||b[i+1]!==window.__b[i+1]||b[i+2]!==window.__b[i+2])return 1}return 0})()`);

const res = {base: BASE, viewport: '390x844 @ DPR 2', audio, visual: {clear: clearVis, blocked: blockedVis, idleCanvasChanged: idleChanged},
  soundSource: 'Snd.whoosh / Snd.bump re-instantiated from index.html into OfflineAudioContext; not a capture of the live context',
  logs: c.logs.slice(0, 10)};
fs.writeFileSync(OUT, JSON.stringify(res, null, 2) + '\n');
console.log(JSON.stringify(res, null, 2));
c.ws.close(); chrome.kill('SIGKILL'); server.close(); process.exit(0);
