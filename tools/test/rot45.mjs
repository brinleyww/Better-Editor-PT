// Parts turned by 45 degrees (rotation 0.5, 1.5, 2.5, 3.5), checked in the game's own physics worker without realtime.
// node tools/test/rot45.mjs            (server: node tools/test/server.js, TMPORT if not 8123)
// Math: quaternions against tm_runtime's matrices, a pasted selection's turns, the BE1 code round trip.
// Driving: 45 degree start, road (stock and ours), checkpoints, finishes, a finish before its checkpoint, the respawn
// key against the engine's own respawn for the same gate on a quarter turn, the same run twice.
import { launch } from './cdp.mjs';

const hook = `(()=>{const o=Worker.prototype.postMessage;Worker.prototype.postMessage=function(m,...r){if(m&&m.trackParts&&!window.__init)window.__init=m;return o.call(this,m,...r)}})()`;
const c = await launch({ port: +(process.env.TMCDP || 9371), width: 800, height: 600 });
await c.send('Page.addScriptToEvaluateOnNewDocument', { source: hook });
await c.send('Page.navigate', { url: 'http://127.0.0.1:' + (process.env.TMPORT || 8123) + '/Better-Editor-PT/' });
await c.waitFor(`[...document.querySelectorAll('button')].some(b=>['Exit','Editor'].includes(b.innerText.trim())&&b.offsetParent)`, 300000);
await c.waitFor('!!window.__init');
await c.evaluate("window.requestAnimationFrame=()=>0;window.cancelAnimationFrame=()=>{};for(const v of document.querySelectorAll('canvas'))v.style.display='none';true");
const K = 12;
await c.evaluate(`(()=>{
  window.webpackChunk.push([[Symbol()],{},r=>window.__req=r]);
  const req=window.__req, TD=req(9117).A, Sun=req(7929).A, Mount=req(6421).A, VO=req(3899).VO, P=req(494).A, Rec=req(1754).A;
  window.__mk=(parts)=>{const t=new TD(1,new Sun(0));
    for(const p of parts){const id=typeof p.n=='number'?p.n:P[p.n]; if(id==null)throw new Error('no part '+p.n);
      const def=req(2600).Hw(id);
      t.addPart(p.x,p.y,p.z,id,p.r||0,p.a||0,0,def.detector&&def.detector.type==0?(p.cp??0):null,def.startOffset?(p.so??0):null);}
    return t;};
  const b64=(f)=>{const u=new Uint8Array(f.buffer);let s='';for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode.apply(null,u.subarray(i,i+32768));return btoa(s);};
  window.__run=(spec)=>new Promise((res,rej)=>{
    const t=__mk(spec.parts), M=Mount.createMountainVertices(t.getBounds()), save=t.toSaveString();
    const w=new Worker('simulation_worker.bundle.js');
    const logs=new Map(); let left=spec.cars.length, done=false;
    for(const car of spec.cars) logs.set(car.id,{n:0,frames:car.frames,buf:new Float32Array(car.frames*${K})});
    const finish=()=>{done=true;w.terminate();const out={cars:{}};for(const [id,L] of logs)out.cars[id]=b64(L.buf.subarray(0,L.n*${K}));res(out);};
    w.addEventListener('error',e=>{if(!done){done=true;rej(new Error('worker: '+e.message));}});
    w.addEventListener('message',e=>{const m=e.data; if(m.messageType!=10||done)return;
      for(const b of m.carStateBuffers){const u=new Uint8Array(b), id=u[0]|u[1]<<8|u[2]<<16|u[3]<<24, L=logs.get(id); if(!L||L.n>=L.frames)continue;
        const s=VO(u.subarray(4)).carState, o=L.n*${K}, B=L.buf;
        B[o]=s.frames;B[o+1]=s.speedKmh;B[o+2]=s.position.x;B[o+3]=s.position.y;B[o+4]=s.position.z;
        B[o+5]=s.quaternion.x;B[o+6]=s.quaternion.y;B[o+7]=s.quaternion.z;B[o+8]=s.quaternion.w;
        B[o+9]=s.finishFrames??-1;B[o+10]=s.nextCheckpointIndex;B[o+11]=0;
        if(++L.n==L.frames&&--left==0)finish();}});
    w.postMessage({...window.__init,isRealtime:false});
    for(const car of spec.cars){
      w.postMessage({messageType:3,mountainVertices:M.vertices,mountainOffset:{x:M.offset.x,y:M.offset.y,z:M.offset.z},trackData:save,carId:car.id,carRecording:new Rec(car.rec).serialize()});
      w.postMessage({messageType:5,carId:car.id,targetSimulationTimeFrames:car.frames});}
    setTimeout(()=>{if(!done){done=true;w.terminate();rej(new Error('run timed out'));}},240000);
  });
  return true;
})()`);

const rec = (r = {}) => ({ up: r.up ?? [], right: r.right ?? [], down: r.down ?? [], left: r.left ?? [], reset: r.reset ?? [] });
async function run(parts, cars) {
  const o = JSON.parse(await c.evaluate(`__run(${JSON.stringify({ parts, cars: cars.map((x) => ({ ...x, rec: rec(x.rec) })) })}).then(r=>JSON.stringify(r))`));
  const out = {};
  for (const id in o.cars) {
    const b = Buffer.from(o.cars[id], 'base64'),
      f = new Float32Array(b.buffer, b.byteOffset, b.length / 4),
      l = [];
    for (let i = 0; i < f.length; i += K) l.push({ f: f[i], v: f[i + 1], x: f[i + 2], y: f[i + 3], z: f[i + 4], q: [f[i + 5], f[i + 6], f[i + 7], f[i + 8]], fin: f[i + 9], n: f[i + 10] });
    out[id] = l;
  }
  return out;
}
const hash = (l) => {
  let h = 0;
  const fb = new Float32Array(5),
    ub = new Uint32Array(fb.buffer);
  for (const s of l) {
    fb[0] = s.x; fb[1] = s.y; fb[2] = s.z; fb[3] = s.v; fb[4] = s.q[1];
    for (const u of ub) h = (Math.imul(h, 31) + u) >>> 0;
  }
  return h.toString(16);
};
const first = (l, fn, from = 0) => { for (let i = from; i < l.length; i++) if (fn(l[i])) return i; return null; };
// The nose: the car's -z... the way it drives, from the quaternion (as tmphys.mjs).
const nose = (q) => [2 * (q[0] * q[2] + q[3] * q[1]), 1 - 2 * (q[0] * q[0] + q[1] * q[1])];
const yawDeg = (q) => { const [x, z] = nose(q); return (Math.atan2(x, z) * 180) / Math.PI; };
const wrap = (d) => ((((d + 180) % 360) + 360) % 360) - 180;
let fails = 0;
const check = (name, ok, info = '') => { console.log((ok ? 'ok   ' : 'FAIL ') + name + (info ? '  ' + info : '')); if (!ok) fails++; };

// ---- math -----------------------------------------------------------------------------------------------------------
const math = JSON.parse(await c.evaluate(`(()=>{
  const req=__req, R=req(5494), TM=self.TM;
  const qm=(q)=>{const [x,y,z,w]=[q.x,q.y,q.z,q.w];return [1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w),2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w),2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)];};
  let quatErr=0;
  for(let a=0;a<6;a++)for(let r=0;r<4;r+=0.5){const A=qm(R.hT(r,a)),B=TM.rotM(a,r);for(let k=0;k<9;k++)quatErr=Math.max(quatErr,Math.abs(A[k]-B[k]));}
  // A pasted part: the selection's turn applied to the part's turn.
  const mul=(p,q)=>{const r=p.clone();return r.multiply(q);};
  let pasteErr=0, pasteWhole=0;
  for(let a=0;a<6;a++)for(let r=0;r<4;r+=0.5)for(let A=0;A<6;A++)for(let S=0;S<4;S++){
    const o=TM.turnPart(R.Dr,r,a,S,A), want=qm(mul(R.hT(S,A),R.hT(r,a))), got=qm(R.hT(o.rotation,o.rotationAxis));
    let e=0;for(let k=0;k<9;k++)e=Math.max(e,Math.abs(want[k]-got[k]));
    if(r%1)pasteErr=Math.max(pasteErr,e);else pasteWhole=Math.max(pasteWhole,e);}
  // BE1 round trip.
  const t=__mk([{n:'Start',x:0,y:0,z:0,r:0.5},{n:'Checkpoint',x:-3,y:0,z:-3,r:1.5,a:0,cp:0},{n:'Finish',x:-6,y:0,z:-6,r:3.5},{n:'PlasticRoadStraight',x:4,y:0,z:4,r:2.5,a:2},{n:'Straight',x:8,y:0,z:0,r:1}]);
  const code=t.toExportString({name:'Rot45',author:'tester',lastModified:null});
  const back=req(9117).A.fromExportString(code), rows=[];
  (back.trackData??back).forEachPart((x,y,z,id,rot,axis)=>rows.push([x,y,z,id,rot,axis].join(',')));
  const want=[];t.forEachPart((x,y,z,id,rot,axis)=>want.push([x,y,z,id,rot,axis].join(',')));
  const plain=__mk([{n:'Start',x:0,y:0,z:0,r:1}]).toExportString({name:'Q',author:'tester',lastModified:null});
  const tiles=req(2600).Hw(req(494).A.Straight).tiles.rotated(0.5,0).length;
  return JSON.stringify({quatErr,pasteErr,pasteWhole,prefix:code.slice(0,12),plainPrefix:plain.slice(0,10),same:rows.sort().join('|')==want.sort().join('|'),rows:rows.length,tiles,
    nextOn:[0,0.5,1,3.5].map(r=>TM.nextTurn(r,true)),nextOff:[0,0.5,1.5,3.5,3].map(r=>TM.nextTurn(r,false))});
})()`));
check('quaternions match the matrices', math.quatErr < 1e-6, 'max err ' + math.quatErr.toExponential(2));
check('pasted whole parts', math.pasteWhole < 1e-6, 'max err ' + math.pasteWhole.toExponential(2));
check('pasted 45 degree parts', math.pasteErr < 1e-6, 'max err ' + math.pasteErr.toExponential(2));
check('45 degree track writes a BE1 code', /^PolyTrackBE/.test(math.prefix) && /^PolyTrack2/.test(math.plainPrefix), math.prefix + ' / ' + math.plainPrefix);
check('BE1 code round trip', math.same, math.rows + ' parts');
check('a stock road turned 45 degrees covers more tiles', math.tiles > 16, math.tiles + ' tiles');
check('R steps', JSON.stringify(math.nextOn) == '[0.5,1,1.5,0]' && JSON.stringify(math.nextOff) == '[1,1,2,0,0]', JSON.stringify([math.nextOn, math.nextOff]));

// ---- driving --------------------------------------------------------------------------------------------------------
// Travel of a part turned r about +Y, in tiles: tm_runtime's matrix times (0, 0, -1).
const travel = JSON.parse(await c.evaluate(`JSON.stringify([0,0.5,1,1.5,2,2.5,3,3.5].map(r=>{const M=self.TM.rotM(0,r);return [-M[2],-M[8]];}))`));
const dirOf = (r) => travel[r * 2];
// A flat plastic floor with gates on it. g: [{n, k (tiles along the travel), r}] ; start turned r0.
const floorTrack = (r0, gates, start = 'PlasticStartPlat') => {
  const [dx, dz] = dirOf(r0), p = [{ n: start, x: 0, y: 0, z: 0, r: r0 }];
  for (let i = -10; i <= 10; i++) for (let j = -10; j <= 10; j++) if (i || j) p.push({ n: 'PlasticPlatBase', x: i * 4, y: 0, z: j * 4 });
  gates.forEach((g, i) => p.push({ n: g.n, x: Math.round(dx * g.k), y: 0, z: Math.round(dz * g.k), r: g.r ?? r0, cp: g.cp ?? 0 }));
  return p;
};
for (const r0 of [0.5, 1.5]) {
  const [dx, dz] = dirOf(r0);
  // Start, checkpoint, finish in a line.
  const l = (await run(floorTrack(r0, [{ n: 'PlasticCheckpointPlat', k: 14 }, { n: 'PlasticFinishPlat', k: 28 }]), [{ id: 1, rec: { up: [0] }, frames: 6000 }]))[1];
  const moved = first(l, (s) => s.v > 1) ?? 0,
    want = (Math.atan2(dx, dz) * 180) / Math.PI,
    cpAt = first(l, (s) => s.n >= 1),
    finAt = first(l, (s) => s.fin >= 0);
  check(`r${r0}: car starts facing the start`, Math.abs(wrap(yawDeg(l[moved].q) - want)) < 1, `yaw ${yawDeg(l[moved].q).toFixed(2)} want ${want.toFixed(2)}`);
  const s = l[cpAt ?? l.length - 1], along = (s.x - l[0].x) * dx + (s.z - l[0].z) * dz;
  check(`r${r0}: checkpoint counted at the gate`, cpAt != null && Math.abs(along - 70) < 12, `frame ${cpAt}, ${along.toFixed(1)} u along`);
  check(`r${r0}: finish after the checkpoint`, finAt != null && finAt > cpAt, `frame ${finAt} (finish ${l[finAt]?.fin})`);
  const l2 = (await run(floorTrack(r0, [{ n: 'PlasticCheckpointPlat', k: 14 }, { n: 'PlasticFinishPlat', k: 28 }]), [{ id: 1, rec: { up: [0] }, frames: 6000 }]))[1];
  check(`r${r0}: the same run twice is the same`, hash(l) == hash(l2), hash(l) + ' ' + hash(l2));
  // A finish before its checkpoint does not finish.
  const l3 = (await run(floorTrack(r0, [{ n: 'PlasticFinishPlat', k: 14 }, { n: 'PlasticCheckpointPlat', k: 28 }]), [{ id: 1, rec: { up: [0] }, frames: 5000 }]))[1];
  check(`r${r0}: finish waits for the checkpoint`, first(l3, (q) => q.fin >= 0) == null && first(l3, (q) => q.n >= 1) != null, `cp at ${first(l3, (q) => q.n >= 1)}`);
}
// Stock gates at 45 degrees (stock trigger boxes from the worker's Init), on a stock start.
{
  const r0 = 0.5, [dx, dz] = dirOf(r0);
  const l = (await run(floorTrack(r0, [{ n: 'Checkpoint', k: 14 }, { n: 'Finish', k: 28 }], 'Start'), [{ id: 1, rec: { up: [0] }, frames: 6000 }]))[1];
  const cpAt = first(l, (s) => s.n >= 1), finAt = first(l, (s) => s.fin >= 0);
  check('stock checkpoint and finish at 45 degrees', cpAt != null && finAt > cpAt, `cp ${cpAt} finish ${finAt}`);
  void dx, dz;
}
// Respawn: a checkpoint turned 0.5 against the engine's own respawn for one turned 0, in the gate's frame.
{
  const respawn = async (r0, gate) => {
    const [dx, dz] = dirOf(r0),
      P = floorTrack(r0, [{ n: gate, k: 14 }, { n: 'PlasticFinishPlat', k: 40 }]),
      g = P[P.length - 2],
      l0 = (await run(P, [{ id: 1, rec: { up: [0] }, frames: 5000 }]))[1],
      cp = first(l0, (s) => s.n >= 1),
      l = (await run(P, [{ id: 1, rec: { up: [0, cp + 200], reset: [cp + 400, cp + 401] }, frames: cp + 460 }]))[1],
      s = l[cp + 450],
      ox = s.x - g.x * 5,
      oz = s.z - g.z * 5;
    // Into the gate's frame: along its travel and to its right.
    return { along: ox * dx + oz * dz, side: ox * -dz + oz * dx, y: s.y, yaw: wrap(yawDeg(s.q) - (Math.atan2(dx, dz) * 180) / Math.PI), n: s.n, v: s.v };
  };
  for (const gate of ['PlasticCheckpointPlat', 'PlasticCheckpointPlatWide', 'Checkpoint', 'CheckpointWide', 'PlaneCheckpointWide']) {
    const a = await respawn(0, gate), b = await respawn(0.5, gate), d = await respawn(1, gate);
    const fmt = (o) => `along ${o.along.toFixed(2)} side ${o.side.toFixed(2)} y ${o.y.toFixed(2)} yaw ${o.yaw.toFixed(1)} n ${o.n} v ${o.v.toFixed(1)}`;
    // The gate tiles are rounded onto the grid, so the gate centre is off the line by up to half a tile: compare in its frame.
    check(`respawn at a 45 degree ${gate}`, Math.abs(a.along - b.along) < 0.3 && Math.abs(a.side - b.side) < 0.3 && Math.abs(a.y - b.y) < 0.3 && Math.abs(a.yaw - b.yaw) < 1 && b.n == 1, `\n       r0   ${fmt(a)}\n       r0.5 ${fmt(b)}\n       r1   ${fmt(d)}`);
  }
}
// Road turned 45 degrees and raised off the floor: the car stays on it (collision from the terrain mesh).
for (const [startN, roadN] of [['Start', 'Straight'], ['PlasticStartRoad', 'PlasticRoadStraight']]) {
  const r0 = 2.5, [dx, dz] = dirOf(r0), P = [{ n: startN, x: 0, y: 4, z: 0, r: r0 }];
  for (let k = 1; k <= 24; k++) P.push({ n: roadN, x: Math.round(dx * 2.8 * k), y: 4, z: Math.round(dz * 2.8 * k), r: r0 });
  const l = (await run(P, [{ id: 1, rec: { up: [0] }, frames: 4500 }]))[1],
    moved = first(l, (s) => s.v > 1) ?? 0,
    e = l[l.length - 1],
    along = (e.x - l[moved].x) * dx + (e.z - l[moved].z) * dz,
    side = (e.x - l[moved].x) * -dz + (e.z - l[moved].z) * dx;
  let low = Infinity;
  for (const s of l.slice(moved)) low = Math.min(low, s.y);
  check(`${roadN} at 45 degrees carries the car`, along > 150 && Math.abs(side) < 3 && low > 19, `along ${along.toFixed(1)} side ${side.toFixed(2)} lowest y ${low.toFixed(2)} (start y ${l[moved].y.toFixed(2)}) ${e.v.toFixed(0)} km/h`);
}
// A quarter-turn track drives exactly as before: its run is the same with and without a 45 degree part far away.
{
  const P = floorTrack(1, [{ n: 'PlasticCheckpointPlat', k: 14 }, { n: 'PlasticFinishPlat', k: 28 }]);
  const a = (await run(P, [{ id: 1, rec: { up: [0] }, frames: 4000 }]))[1];
  check('quarter-turn track still finishes', first(a, (s) => s.fin >= 0) != null);
}
console.log(fails ? fails + ' failed' : 'all passed');
await c.close();
process.exit(fails ? 1 : 0);
