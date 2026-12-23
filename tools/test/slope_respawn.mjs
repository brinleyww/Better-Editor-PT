// Respawns at checkpoints whose road is not flat, and stock parts and gates on half steps, in the game's own physics worker.
// node tools/test/slope_respawn.mjs [part name pattern]   (SRPORT: its own server's port, TMCDP: Chrome's, REPO: another copy)
// OLD=<file>: the worker drives with that tm_runtime.js instead, to see what an older version did.
// Every upright checkpoint of ours (whole, 45 degree and half-step places): dropped in just before the gate, driven
// through it, then the respawn key. The car must come back on the road: near the spot, still upright on it, not thrown.
import { launch } from './cdp.mjs';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const root = process.env.REPO ?? path.join(import.meta.dirname, '..', '..'),
  port = +(process.env.SRPORT || 8129),
  TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm', '.svg': 'image/svg+xml' };
// The game's files; its physics worker asked for with ?place=1 also puts a replayed car where beSpawn says (the game only
// does that for a driven one).
http.createServer((q, a) => {
  const u = new URL(q.url, 'http://x'), f = path.join(root, decodeURIComponent(u.pathname).replace('/Better-Editor-PT/', '/').replace(/\/$/, '/index.html'));
  if (u.searchParams.has('old')) return a.writeHead(200, { 'Content-Type': TYPES['.js'] }), fs.createReadStream(process.env.OLD).pipe(a);
  if (!f.startsWith(path.resolve(root)) || !fs.existsSync(f)) return a.writeHead(404).end();
  a.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] ?? 'application/octet-stream' });
  if (!u.searchParams.has('place')) return fs.createReadStream(f).pipe(a);
  const s = fs.readFileSync(f, 'utf8'), t = s.replace('beSpawn: null != n ? (t.beSpawn ?? null) : null', 'beSpawn: t.beSpawn ?? null');
  if (s == t) throw new Error('beSpawn not found in the worker');
  a.end(process.env.OLD ? t.replace('"tm_runtime.js"', '"tm_runtime.js?old=1"') : t);
}).listen(port, '127.0.0.1');
const hook = `(()=>{const o=Worker.prototype.postMessage;Worker.prototype.postMessage=function(m,...r){if(m&&m.trackParts&&!window.__init)window.__init=m;return o.call(this,m,...r)}})()`;
const c = await launch({ port: +(process.env.TMCDP || 9372), width: 800, height: 600 });
await c.send('Page.addScriptToEvaluateOnNewDocument', { source: hook });
await c.send('Page.navigate', { url: 'http://127.0.0.1:' + port + '/Better-Editor-PT/' });
await c.waitFor(`[...document.querySelectorAll('button')].some(b=>['Exit','Editor'].includes(b.innerText.trim())&&b.offsetParent)`, 300000);
await c.waitFor('!!window.__init');
await c.evaluate("window.requestAnimationFrame=()=>0;true");
await c.evaluate(`(()=>{
  window.webpackChunk.push([[Symbol()],{},r=>window.__req=r]);
  const req=window.__req, TD=req(9117).A, Sun=req(7929).A, Mount=req(6421).A, VO=req(3899).VO, P=req(494).A, Rec=req(1754).A;
  window.__mk=(parts)=>{const t=new TD(1,new Sun(0));
    for(const p of parts){const id=P[p.n]; if(id==null)throw new Error('no part '+p.n);const def=req(2600).Hw(id);
      t.addPart(p.x,p.y,p.z,id,p.r||0,p.a||0,0,def.detector&&def.detector.type==0?(p.cp??0):null,def.startOffset?0:null);}
    return t;};
  // spec: parts, spawn ({pos, quat, speed}), rec, frames
  window.__run=(spec)=>new Promise((res,rej)=>{
    const t=__mk(spec.parts), M=Mount.createMountainVertices(t.getBounds()), w=new Worker('simulation_worker.bundle.js?place=1'), out=[];
    const end=(e)=>{w.terminate();e?rej(new Error(e)):res(out)};
    w.addEventListener('error',e=>end('worker: '+e.message));
    w.addEventListener('message',e=>{const m=e.data;if(m.messageType!=10)return;
      for(const b of m.carStateBuffers){const s=VO(new Uint8Array(b).subarray(4)).carState,p=s.position,q=s.quaternion;
        out.push([p.x,p.y,p.z,q.x,q.y,q.z,q.w,s.nextCheckpointIndex,s.speedKmh,s.finishFrames??-1]);if(out.length==spec.frames)return end();}});
    w.postMessage({...window.__init,isRealtime:false});
    const sp=spec.spawn;
    w.postMessage({messageType:3,mountainVertices:M.vertices,mountainOffset:{x:M.offset.x,y:M.offset.y,z:M.offset.z},trackData:t.toSaveString(),carId:1,carRecording:new Rec({up:[],right:[],down:[],left:[],reset:[],...spec.rec}).serialize(),beSpawn:sp?{pos:sp.pos,quat:sp.quat,speed:sp.speed,frames:0,next:0,cp:0,hold:0,respawn:null,fx:null}:undefined});
    w.postMessage({messageType:5,carId:1,targetSimulationTimeFrames:spec.frames});
    setTimeout(()=>end('timed out '+out.length),60000);
  });return true})()`);
const ev = async (x) => JSON.parse(await c.evaluate(`Promise.resolve(${x}).then(r=>JSON.stringify(r))`));
const run = (spec) => ev(`__run(${JSON.stringify(spec)})`);
let fails = 0;
const check = (name, ok, info = '') => { console.log((ok ? 'ok   ' : 'FAIL ') + name + '  ' + info); if (!ok) fails++; };
const up = (s) => [2 * (s[3] * s[4] - s[6] * s[5]), 1 - 2 * (s[3] ** 2 + s[5] ** 2), 2 * (s[4] * s[5] + s[6] * s[3])];
const fwd = (s) => [2 * (s[3] * s[5] + s[6] * s[4]), 2 * (s[4] * s[5] - s[6] * s[3]), 1 - 2 * (s[3] ** 2 + s[4] ** 2)];
const only = process.argv[2] && new RegExp(process.argv[2]);
const names = (await ev(`self.TM.parts.filter(p=>p.d&&p.d.type===0).map(p=>p.n)`)).filter((n) => !/(Wall|Up)$/.test(n) && (!only || only.test(n)));
const AIR = /CheckpointAir$|CheckpointJoinAir$|BoxCheckpoint/;
async function gate(name, r, x, y, z, extra = [], label = '') {
  const g = { n: name, x, y, z, r };
  // Far off: a start, so the track is one the game would drive.
  const parts = [{ n: 'Start', x: 60, y: 0, z: 60 }, g, ...extra];
  const spots = await ev(`self.TM.floorSpots&&self.TM.floorSpots(__mk(${JSON.stringify(parts)}),(id)=>window.__init.trackParts.find(p=>p.id==id)?.vertices)`);
  const M = await ev(`self.TM.rotM(0,${r})`);
  for (const s of [-1, 1]) {
    const dir = [M[2] * s, M[8] * s],
      flat = [x * 5 - dir[0] * 1.35, y * 5 + 0.35, z * 5 - dir[1] * 1.35],
      spot = spots.find((q) => Math.hypot(...q.at.map((v, k) => v - flat[k])) < 0.05),
      yaw = Math.atan2(dir[0], dir[1]),
      quat = spot?.quat ?? [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)],
      want = spot?.pos ?? flat,
      f = fwd([0, 0, 0, ...quat]);
    // Start 4 behind the spot along the road, rolling through at 15 units/s; then the respawn key.
    const l = await run({ parts, spawn: { pos: want.map((v, k) => v - f[k] * 4 + (k == 1 ? 0.15 : 0)), quat, speed: 15 }, rec: { up: [0, 690], reset: [700, 701] }, frames: 1100 });
    const cp = l.findIndex((q) => q[7] >= 1), a = l[703], b = l[1000];
    const n = `${name}${label} r${r} ${s < 0 ? 'forward' : 'backward'}`;
    if (cp < 0 || cp > 690) { check(n, false, `never crossed the gate: ${[0, 100, 300, 690].map((k) => l[k].slice(0, 3).map((v) => v.toFixed(1))).join(' / ')} want ${want.map((v) => v.toFixed(1))}`); continue; }
    const d0 = Math.hypot(a[0] - want[0], a[1] - want[1], a[2] - want[2]),
      nose = fwd(a), dot = nose[0] * dir[0] + nose[2] * dir[1], wantUp = up([0, 0, 0, ...quat]), tilt = up(b).reduce((t, v, k) => t + v * wantUp[k], 0),
      // Up from the road's plane: rolling back down a slope is fine, sinking or flying is not.
      off = b.slice(0, 3).reduce((t, v, k) => t + (v - want[k]) * wantUp[k], 0);
    let fast = 0; for (const q of l.slice(703, 1000)) fast = Math.max(fast, q[8]);
    check(n, d0 < (/Diag$/.test(name) ? 1.1 : 0.3) /* tm_runtime.js puts those on the diagonal */ && dot > 0.6 && tilt > 0.97 && Math.abs(off) < 0.5 && fast < 30, `${spot ? 'moved' : 'flat '} at ${d0.toFixed(2)} off, upright ${tilt.toFixed(3)}, height ${off.toFixed(2)}, up to ${fast.toFixed(0)} km/h`);
  }
}
for (const n of names) {
  if (AIR.test(n)) continue;
  await gate(n, 0, 0, 2, 0);
  if (/gentle|medium|steep|Tilt|Bump/.test(n) && /Plastic|Bump/.test(n)) { await gate(n, 1, 0, 2, 0); await gate(n, 0.5, 0, 2, 0); await gate(n, 2, 0.5, 2.5, 0.5, [], ' half step'); }
}
if (!only || only.test('Air')) {
  await gate('PlasticCheckpointAir', 0, 0, 2, 0, [{ n: 'StadiumBumpStraight', x: 0, y: 2, z: 0 }], ' over bump road');
  await gate('PlasticCheckpointAir', 0, 0, 3, 0, [{ n: 'PlasticRoadMediumStraight', x: 0, y: 2, z: 0 }], ' over a slope');
  await gate('PlasticCheckpointAir', 0, 0, 2, 0, [{ n: 'Straight', x: 0, y: 2, z: 0 }], ' over stock road');
}
// Stock road, checkpoint and finish on half steps: driven from the start to the finish, and a respawn on the way.
if (!only || only.test('halfstock')) {
  for (const o of [0, 0.5]) {
    const parts = [{ n: 'Start', x: o, y: 2 + o, z: o }];
    for (let k = 1; k <= 9; k++) parts.push({ n: k == 3 ? 'Checkpoint' : k == 8 ? 'Finish' : 'Straight', x: o, y: 2 + o, z: o - 4 * k });
    const l = await run({ parts, rec: { up: [0] }, frames: 7000 }), cp = l.findIndex((q) => q[7] >= 1), fin = l.findIndex((q) => q[9] >= 0);
    check(`stock track on ${o ? 'half' : 'whole'} steps`, cp > 0 && fin > cp, `checkpoint ${cp}, finish ${fin}, y ${l[cp]?.[1].toFixed(2)}`);
    const m = await run({ parts, rec: { up: [0, cp + 200], reset: [cp + 300, cp + 301] }, frames: cp + 700 }), e = m.at(-1);
    check(`respawn there`, Math.abs(e[2] - (o - 12) * 5 - 1.35) < 0.5 && Math.abs(e[1] - (2 + o) * 5) < 1 && e[7] == 1, `z ${(e[2] - (o - 12) * 5).toFixed(2)} y ${(e[1] - (2 + o) * 5).toFixed(2)}`);
  }
  const code = await ev(`(()=>{const t=__mk([{n:'Start',x:0.5,y:0,z:0},{n:'Checkpoint',x:0.5,y:0.5,z:-4},{n:'Straight',x:3,y:0,z:0.5}]);const s=t.toExportString({name:'H',author:'t',lastModified:null}),b=__req(9117).A.fromExportString(s),o=[];b.trackData.forEachPart((x,y,z,id)=>o.push([id,x,y,z].join()));const w=[];t.forEachPart((x,y,z,id)=>w.push([id,x,y,z].join()));return {s:s.slice(0,12),same:o.sort().join('|')==w.sort().join('|')}})()`);
  check('stock-only half-step code round trip', code.s == 'PolyTrackBE1' && code.same, JSON.stringify(code));
}
console.log(fails ? fails + ' failed' : 'all passed');
await c.close();
process.exit(fails ? 1 : 0);
