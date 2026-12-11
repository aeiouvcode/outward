// Reads the built level order straight out of the page: for every level, the board that
// actually loads, its arrow count, its geometry and the camouflage value the build's own
// dial reports. Nothing here is modelled - it is what a player gets.
// usage: node tests/level-order.mjs [out.json]
import {spawn} from 'node:child_process'; import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path';
const ROOT=process.cwd(),PORT=19011,DBG=19351;
const OUT=process.argv[2]||'/tmp/level-order.json';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const server=http.createServer((q,s)=>{const p=decodeURIComponent(q.url.split('?')[0]);const f=path.join(ROOT,p==='/'?'index.html':p);
 fs.readFile(f,(e,b)=>{if(e){s.writeHead(404).end();return}s.writeHead(200,{'content-type':'text/html','cache-control':'no-store'});s.end(b)})});
await new Promise(r=>server.listen(PORT,r));
const ch=spawn('/usr/bin/google-chrome',['--headless=new','--no-sandbox','--disable-gpu',`--remote-debugging-port=${DBG}`,'--user-data-dir=/tmp/outward-order-profile','--no-first-run','--hide-scrollbars','about:blank'],{stdio:['ignore','ignore','pipe']});
async function wf(fn,t=120){for(let i=0;i<t;i++){try{const v=await fn();if(v)return v}catch{}await sleep(100)}throw new Error('timeout')}
class CDP{constructor(u){this.ws=new WebSocket(u);this.id=0;this.p=new Map();this.logs=[];this.ready=new Promise((r,j)=>{this.ws.addEventListener('open',()=>r());this.ws.addEventListener('error',()=>j(new Error('ws')))});
 this.ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.method==='Log.entryAdded'&&m.params.entry.level==='error')this.logs.push(m.params.entry.text);
  if(m.id&&this.p.has(m.id)){const{res,rej}=this.p.get(m.id);this.p.delete(m.id);m.error?rej(new Error(JSON.stringify(m.error))):res(m.result)}})}
 async send(m,p){await this.ready;const id=++this.id;this.ws.send(JSON.stringify({id,method:m,params:p||{}}));return new Promise((res,rej)=>this.p.set(id,{res,rej}))}
 async ev(x){const r=await this.send('Runtime.evaluate',{expression:x,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw new Error('eval');return r.result.value}}
const pg=await wf(async()=>(await(await fetch(`http://127.0.0.1:${DBG}/json`)).json()).find(x=>x.type==='page'));
const c=new CDP(pg.webSocketDebuggerUrl);await c.send('Page.enable');await c.send('Runtime.enable');await c.send('Log.enable');
const VW=+(process.env.VW||390),VH=+(process.env.VH||844),VDPR=+(process.env.VDPR||3);
await c.send('Emulation.setDeviceMetricsOverride',{width:VW,height:VH,deviceScaleFactor:VDPR,mobile:true});
const rows=[];
for(let L=1;L<=100;L++){
 await c.send('Page.navigate',{url:`http://127.0.0.1:${PORT}/index.html?level=${L}&skip`});
 await wf(async()=>await c.ev('!!(window.__outward&&__outward.G&&__outward.G.sn&&__outward.G.sn.length)'));
 const r=await c.ev(`(()=>{const cv=document.getElementById('cv'),G=__outward.G;
  return {L:__outward.L,arrows:G.sn.length,cols:G.C,rows:G.R,cell:+(cv.getBoundingClientRect().width/G.C).toFixed(2),
   camo:+(window.__camo?window.__camo():0).toFixed(3),tw:G.tw||''}})()`);
 rows.push(r);
}
const arrows=rows.map(r=>r.arrows);
const jumps=arrows.slice(1).map((v,i)=>Math.abs(v-arrows[i]));
const mx=Math.max(...jumps);
const res={viewport:`${VW}x${VH}@${VDPR}`,rows,arrows,jumps,maxJump:mx,
 maxJumpAt:[jumps.indexOf(mx)+1,jumps.indexOf(mx)+2],meanJump:+(jumps.reduce((a,b)=>a+b,0)/jumps.length).toFixed(2),logs:c.logs};
fs.writeFileSync(OUT,JSON.stringify(res,null,1));
console.log(`max jump ${mx} at L${jumps.indexOf(mx)+1}->L${jumps.indexOf(mx)+2}, mean ${res.meanJump}, console errors ${c.logs.length}`);
console.log('series: ' + rows.map(r => r.L + ':' + r.arrows).join(' '));
console.log('jumps: ' + jumps.join(' '));
ch.kill();server.close();process.exit(0);
