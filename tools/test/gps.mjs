// GPS triggers (tm_gps.js, tm_gps_editor.js): a Test run is recorded, made a GPS and given a trigger with a real click;
// then Test runs drive into it with each option. Then the clips through save, export and import.
// node tools/test/gps.mjs edit, then back, options, state and menu, which use its track (at most three at once).
// Screenshots: bept-gps_*.png in the temp folder.
import { openEditor, T } from './lib.mjs';
import fs from 'node:fs';
const PART = process.argv[2] ?? 'edit';
const PORT = { edit: 9360, back: 9361, options: 9362, state: 9363, menu: 9364 }[PART];
const c = await openEditor(PORT, 1000, 670);
let bad = 0;
const ok = (name, pass, info = '') => (pass || bad++, console.log(pass ? 'ok  ' : 'BAD ', name, info));
const J = async (s) => JSON.parse(await c.evaluate(`JSON.stringify(${s})`));
await c.evaluate(`(()=>{window.webpackChunk.push([[Symbol()],{},r=>window.__req=r]);return 1})()`);
const code = await c.evaluate(`(()=>{const req=__req,TD=req(9117).A,Sun=req(7929).A,P=req(494).A,H=req(2600).Hw;
  const t=new TD(0,new Sun(0));
  const add=(n,x,y,z,r=0)=>{const id=P[n];if(id==null)throw new Error(n);const d=H(id);t.addPart(x,y,z,id,r,0,0,d.detector&&d.detector.type==0?0:null,d.startOffset?0:null);};
  add('WoodStartRoad',0,0,0);
  for(let i=1;i<4;i++)add('WoodRoadStraight',0,0,-4*i);
  add('WoodCheckpointRoad',0,0,-16);
  for(let i=5;i<24;i++)add('WoodRoadStraight',0,0,-4*i);
  add('WoodFinishRoad',0,0,-96);
  return t.toExportString({name:'Gps'+Date.now(),author:'tester',lastModified:null});})()`);
const setText = (s) => c.evaluate(`(()=>{const a=[...document.querySelectorAll('textarea')].find(x=>x.offsetParent);const s=Object.getOwnPropertyDescriptor(a.constructor.prototype,'value').set;s.call(a,${JSON.stringify(s)});a.dispatchEvent(new Event('input',{bubbles:true}));})()`);
await c.clickText('Load'); await c.sleep(1200); await c.clickText('Import'); await c.sleep(1000);
await setText(PART == 'edit' ? code : fs.readFileSync(T + 'gps_code.txt', 'utf8')); await c.sleep(400); await c.clickText('Import'); await c.sleep(4000);

const key = (type, k, vk) => c.send('Input.dispatchKeyEvent', { type, key: k, code: k.length == 1 ? 'Key' + k.toUpperCase() : k, windowsVirtualKeyCode: vk });
const press = async (k, vk) => (await key('keyDown', k, vk), await c.sleep(60), await key('keyUp', k, vk));
const enter = (n) => n.p && n.p[2] < (box[2] + box[5]) * 5;
const inEditor = () => c.evaluate('!!document.querySelector(".be-runs")?.offsetParent');
const now = () => J('(()=>{const n=TM.gps.now();const p=n.car?.getPosition(),q=n.player?.getPosition(),s=n.player?.getCarState();return {playing:n.playing,t:n.t,own:n.own,g:p&&[p.x,p.y,p.z],p:q&&[q.x,q.y,q.z],f:s?.frames,fin:s?.finishFrames,hud:document.querySelector(".be-gps-hud")?.innerText??null,cars:n.playing}})()');
async function toEditor() {
  await key('keyUp', 'ArrowUp', 38);
  if (await inEditor()) return;
  await press('Escape', 27); await c.sleep(900);
  for (const b of ['Back to editor', 'Edit', 'Back']) if (await c.clickText(b)) break;
  await c.waitFor('!!document.querySelector(".be-runs")?.offsetParent', 15000);
  await c.sleep(600);
}
// Drives a Test and returns a line per sample till fn(sample) says stop or ms is over.
async function drive(ms, fn = () => 0) {
  await c.clickText('Test');
  await c.waitFor('!document.querySelector(".be-runs")?.offsetParent && !!TM.gps.now().player', 20000);
  await c.sleep(800);
  await key('keyDown', 'ArrowUp', 38);
  const log = [], t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (await inEditor()) break;
    const n = await now(); log.push(n);
    if (await fn(n, log)) break;
    await c.sleep(40);
  }
  return log;
}
const st = () => J('(()=>{const s=TM.gpsEditor.state();return {...s,clips:s.clips.map(k=>({...k,run:k.run.raw.length}))}})()');
const E = (s) => c.evaluate(`document.querySelector('.be-gps ${s}').click()`);
let s, box, on;
if (PART == 'edit') {
const first = await drive(16000);
await toEditor();
ok('nothing plays without a GPS', !first.some((n) => n.playing));
const rec = await J('TM.tools.runs().map(r=>({fin:r.finish,n:r.rec?.T.length??0,recfin:r.rec?.finish}))');
ok('the run has a recording', rec.length == 1 && rec[0].fin > 0 && rec[0].n > 50, JSON.stringify(rec));

await E('.be-runs-tab > .button'); await c.sleep(500);
await c.shot(T + 'gps_empty.png');
await c.clickText('Add GPS'); await c.sleep(600);
s = await st();
ok('Add GPS makes one from the run', s.clips.length == 1 && s.placing && s.clips[0].run > 0, JSON.stringify(s));
console.log('     run size', s.clips[0]?.run, 'bytes');

// The packed run against the raw recording: how far off it is anywhere.
const err = await J(`(()=>{const r=TM.tools.runs()[0].rec,d=TM.gps.data(TM.gpsEditor.state().clips[0].run);let m=0,a=0;for(let i=0;i<r.T.length;i++){const p=TM.gps.place(d,r.T[i]);m=Math.max(m,Math.hypot(p.p[0]-r.P[3*i],p.p[1]-r.P[3*i+1],p.p[2]-r.P[3*i+2]));let k=0;for(let j=0;j<4;j++)k+=p.q[j]*r.Q[4*i+j];a=Math.max(a,2*Math.acos(Math.min(1,Math.abs(k)))*57.3);}return {m,a,knots:d.T.length}})()`);
ok('the clip follows the run', err.m < 0.04 && err.a < 1, JSON.stringify(err));

// A real click on the road.
const mouse = (type, x, y, more = {}) => c.send('Input.dispatchMouseEvent', { type, x, y, button: 'none', ...more });
const click = async (x, y) => { await mouse('mouseMoved', x, y); await c.sleep(250); await mouse('mousePressed', x, y, { button: 'left', clickCount: 1 }); await c.sleep(40); await mouse('mouseReleased', x, y, { button: 'left', clickCount: 1 }); await c.sleep(300); };
await mouse('mousePressed', 800, 540, { button: 'right', buttons: 2, clickCount: 1 });
for (let i = 1; i <= 10; i++) await mouse('mouseMoved', 800 - 50 * i, 540 - 34 * i, { button: 'right', buttons: 2 }), await c.sleep(20);
await mouse('mouseReleased', 300, 200, { button: 'right', clickCount: 1 });
await c.sleep(600);
// The first spot past the checkpoint that the panel doesn't cover.
const at = await J("(()=>{for(let z=-112;z>-200;z-=2){const q=TM.select.screen(2.5,0.3,z);if([[0,0],[40,0],[-40,0],[0,30]].every(d=>document.elementFromPoint(q[0]+d[0],q[1]+d[1])?.id=='screen'))return q}return null})()");
if (!at) { await c.shot(T + 'gps_look.png'); console.log('BAD  no free spot'); await c.close(); process.exit(1); }
console.log('     click at', JSON.stringify(at));
if (process.env.LOOK) { await c.shot(T + 'gps_look.png'); await c.close(); process.exit(0); }
const [px, py] = Array.isArray(at) ? at : [at.x, at.y];
const parts0 = await J('(()=>{let n=0;__beCupEditor.scene().getTrackData().forEachPart(()=>n++);return n})()');
await mouse('mouseMoved', px, py); await c.sleep(400);
await c.shot(T + 'gps_hover.png');
await click(px, py);
s = await st();
ok('a click adds a trigger', s.clips[0].boxes.length == 1, JSON.stringify(s.clips[0].boxes));
await c.shot(T + 'gps_placed.png');
await click(px, py);
ok('a click on it removes it', (await st()).clips[0].boxes.length == 0);
await click(px, py);
ok('no block was placed or removed', parts0 == (await J('(()=>{let n=0;__beCupEditor.scene().getTrackData().forEachPart(()=>n++);return n})()')));
s = await st();
box = s.clips[0].boxes[0];
ok('the box covers the road piece', !!box && box[0] == -2 && box[1] == 0 && box[3] == 4, JSON.stringify(box));

// Drives into it.
let shot = 0, d1 = await drive(15000, async (n) => { if (n.playing && n.t > 1500 && !shot++) await c.shot(T + 'gps_play.png'); });
on = d1.filter((n) => n.playing);
ok('it plays in the trigger, not before', on.length > 5 && !d1.some((n) => n.playing && n.p[2] > (box[2] + box[5]) * 5 + 2) && on.every((n) => !n.own), 'samples ' + on.length);
ok('the ghost runs the route', on.length && on.at(-1).g[2] < on[0].g[2] - 20, JSON.stringify([on[0], on.at(-1)]));
ok('the clock and the car carry on', on.length && on.at(-1).f > on[0].f + 1000 && on.at(-1).p[2] < on[0].p[2] - 20);
const after = d1.slice(d1.findLastIndex((n) => n.playing) + 1);
ok('the view is back at the finish', !after.some((n) => n.playing) && after.every((n) => n.own), JSON.stringify(after[0] ?? null));
await toEditor();
ok('a GPS over a Test leaves nothing behind', !(await now()).playing && !(await c.evaluate('!!document.querySelector(".be-gps-hud")')));

// Through the codes.
const trip = await J(`(()=>{const TD=__req(9117).A,sc=__beCupEditor.scene(),t=sc.getTrackData();const out={};
  const strip=(k)=>TM.gps.of(k).map(x=>({...x,run:x.run.raw.length}));
  const m={name:'x',author:'y',lastModified:null};
  out.track=!!t;out.src=strip(t);
  const e=t.toExportString(m),v=t.toSaveString();out.head=e.slice(0,12);out.len=[e.length,v.length];
  const re=TD.fromExportString(e),rs=TD.fromSaveString(v);
  const g=(r)=>r?.trackData??r;
  out.exp=strip(g(re));out.sav=strip(g(rs));out.ids=[t.getId(),g(re).getId(),g(rs).getId()];
  TM.gps.set(t,[]);out.bare=t.toExportString(m).length;
  window.__exp=e;return out})()`).catch((e) => ({ err: String(e) }));
ok('codes keep the GPS', !trip.err && JSON.stringify(trip.exp) == JSON.stringify(trip.src) && JSON.stringify(trip.sav) == JSON.stringify(trip.src) && trip.src.length == 1, JSON.stringify(trip));
ok('same track id', !trip.err && new Set(trip.ids).size == 1);
fs.writeFileSync(T + 'gps_code.txt', (await c.evaluate('window.__exp')) ?? '');

// The panel: delete and undo.
if (!(await c.evaluate('TM.gpsEditor.state().open'))) await E('.be-runs-tab > .button');
await c.sleep(400);
await E('.be-del'); await c.sleep(300);
ok('delete', (await st()).clips.length == 0 && (await st()).drawn == 0);
await c.shot(T + 'gps_deleted.png');
await c.clickText('Undo delete'); await c.sleep(400);
ok('undo delete', (await st()).clips.length == 1 && (await st()).drawn == 2);
await c.shot(T + 'gps_panel.png');
await c.evaluate(`document.querySelector('.be-runs:not(.be-gps) .be-runs-tab > .button').click()`); await c.sleep(400);
ok('one panel at a time', !(await st()).open && (await st()).drawn == 0 && !(await c.evaluate(`document.querySelector('.be-runs:not(.be-gps) > .be-runs-panel').hidden`)));
} else if (PART == 'state') {
// Each state of a swerving run next to the one the GPS makes of it.
await c.evaluate(`(()=>{const o=TM.gps.state;window.__st=[];TM.gps.state=(car,s)=>{if(TM.gps.recordingOf(car)&&s.hasStarted&&s.finishFrames==null&&s.frames%97==0)__st.push(JSON.parse(JSON.stringify(s)));return o(car,s)};return 1})()`);
await c.clickText('Test'); await c.waitFor('!!TM.gps.now().player', 20000); await c.sleep(900);
await key('keyDown', 'ArrowUp', 38); await c.sleep(1800);
for (const [k, vk] of [['ArrowLeft', 37], ['ArrowRight', 39], ['ArrowRight', 39], ['ArrowLeft', 37]]) { await key('keyDown', k, vk); await c.sleep(260); await key('keyUp', k, vk); await c.sleep(120); }
await key('keyUp', 'ArrowUp', 38); await key('keyDown', 'ArrowDown', 40); await c.sleep(1600); await key('keyUp', 'ArrowDown', 40);
await toEditor();
const cmp = await J(`(()=>{const r=TM.tools.runs().at(-1).rec,run=TM.gps.pack(r),d=TM.gps.data(run),o={n:0,size:run.raw.length,ms:d.end-d.t0,pos:0,speed:0,steer:0,susp:0,wheel:0,contact:0,normal:0,rot:0,skid:0,brake:0,keys:0,skids:0,left:0,signs:0,back:0};
  for(const s of __st){if(s.frames>d.end)continue;const g=TM.gps.stateAt(d,s.frames),m=(k,v)=>o[k]=Math.max(o[k],v),h=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);o.n++;
    m('pos',h(s.position,g.position));m('speed',Math.abs(s.speedKmh-g.speedKmh));m('steer',Math.abs(s.steering-g.steering));
    if(s.speedKmh<-1)o.back++;
    for(let k=0;k<4;k++){m('susp',Math.abs(s.wheelSuspensionLength[k]-g.wheelSuspensionLength[k]));m('rot',Math.abs(s.wheelDeltaRotation[k]-g.wheelDeltaRotation[k]));if(!s.wheelContact[k]!=!g.wheelContact[k])o.contact++;else if(s.wheelContact[k]){m('wheel',h(s.wheelContact[k].position,g.wheelContact[k].position));m('normal',h(s.wheelContact[k].normal,g.wheelContact[k].normal));}}
    const sk=(q)=>Math.min(...q.wheelSkidInfo)<0.5;if(sk(s))o.skids++;if(sk(s)!=sk(g))o.skid++;if(s.brakeLightEnabled!=g.brakeLightEnabled)o.brake++;if(s.controls.up!=g.controls.up||s.controls.down!=g.controls.down)o.keys++;if(Math.abs(s.steering)>.05){o.left++;if((s.steering>0)!=(g.controls.left))o.signs++;}
    if(s.controls.left!=s.controls.right&&Math.abs(s.steering)>.05)(o.ctl??=[]).push([s.controls.left,s.steering]);}
  o.ctl=o.ctl?.slice(0,8);o.sample=[__st[20],TM.gps.stateAt(d,__st[20].frames)];return o})()`);
console.log(JSON.stringify(cmp, null, 1).slice(0, 6000));
ok('the made states are like the real ones', cmp.n > 20 && cmp.pos < 0.05 && cmp.speed < 6 && cmp.wheel < 0.15 && cmp.brake <= 2 && cmp.keys <= 2);
} else if (PART == 'menu') {
// Saved (it asks to overwrite), then driven from the menu's custom tracks.
await c.clickText('Save'); await c.sleep(1000); await c.clickText('Confirm'); await c.sleep(1200);
await c.clickText('Exit'); await c.sleep(2500);
await c.clickText('Play'); await c.sleep(2000);
await c.clickText('Custom tracks'); await c.sleep(800);
await c.evaluate(`[...document.querySelectorAll('button')].find(b=>/^x\\b/.test(b.innerText)&&b.offsetParent).click()`); await c.sleep(2500);
await c.shot(T + 'gps_menu.png');
console.log(await c.evaluate(`JSON.stringify([...document.querySelectorAll('button')].filter(b=>b.offsetParent).map(b=>b.innerText.trim()).filter(Boolean))`));
await c.clickText('Play'); await c.waitFor('!!TM.gps.now().player', 20000); await c.sleep(1500);
await key('keyDown', 'ArrowUp', 38);
const log = []; for (let i = 0; i < 220 && !log.at(-1)?.fin; i++) { log.push(await now()); await c.sleep(40); }
await key('keyUp', 'ArrowUp', 38);
on = log.filter((n) => n.playing);
ok('it plays in a race', on.length > 5 && on.at(-1).g[2] < -20, JSON.stringify(on.at(-1) ?? log.at(-1)));
ok('and stops at the finish', !!log.at(-1).fin && !(await now()).playing);
await c.sleep(1500); await c.shot(T + 'gps_finish.png');
await press('t', 84); await c.sleep(1500);
await c.shot(T + 'gps_record.png');
} else {
s = await st();
box = s.clips[0]?.boxes[0];
ok('an imported code has the GPS', !!box);
// Respawn, restart, a camera change, the end of the clip.
const setClip = (o) => c.evaluate(`(()=>{const sc=__beCupEditor.scene(),k=TM.gps.of(sc);TM.gps.set(sc,[{...k[0],...${JSON.stringify(o)}}]);sc.__beEdits=(sc.__beEdits??0)+1;__beCupEditor.commit([],[]);return 1})()`);
const waitPlay = (n) => n.playing && n.t > 700;
if (PART == 'back') {
await drive(9000, waitPlay);
await key('keyUp', 'ArrowUp', 38);
await press('Enter', 13); await c.sleep(500);
let n = await now();
console.log('     after respawn', JSON.stringify(n));
ok('a respawn goes back to the car', !n.playing && n.own && !n.hud);
await key('keyDown', 'ArrowUp', 38);
let again = 0; for (let i = 0; i < 120 && !again; i++) { await c.sleep(50); again = (await now()).playing; }
ok('it plays again when driven into again', !!again);
await press('t', 84); await c.sleep(700);
n = await now(); ok('a restart goes back to the car', !n.playing && n.own && n.f < 3000, JSON.stringify(n));
await toEditor();

await drive(9000, waitPlay);
await press('c', 67); await c.sleep(400);
n = await now(); ok('a camera change goes back to the car', !n.playing && n.own, JSON.stringify(n));
await toEditor();

} else {
const from = s.clips[0].from;
await setClip({ to: from + 1500 });
let d2 = await drive(15000); on = d2.filter((x) => x.playing);
ok('it ends with the clip', on.length > 3 && Math.max(...on.map((x) => x.t)) <= from + 1500 && d2.at(-1).own && !d2.at(-1).playing, JSON.stringify({ n: on.length, last: on.at(-1)?.t }));
await toEditor();
await setClip({ to: s.clips[0].to, leave: true, cam: 1 });
let cs = 0; d2 = await drive(15000, async (x) => { if (x.playing && !cs++) await c.shot(T + 'gps_cockpit.png'); }); on = d2.filter((x) => x.playing);
ok('leaving the trigger stops it', on.length > 0 && on.every((x) => x.p[2] > box[2] * 5 - 6), JSON.stringify({ n: on.length, last: on.at(-1)?.p }));
await toEditor();
await setClip({ leave: false, once: true, respawn: true, cam: 0 });
await drive(9000, waitPlay);
await key('keyUp', 'ArrowUp', 38); await press('Enter', 13); await c.sleep(300); await key('keyDown', 'ArrowUp', 38);
d2 = []; for (let i = 0; i < 60; i++) { await c.sleep(50); d2.push(await now()); }
ok('once per run: not a second time', d2.some(enter) && !d2.some((x) => x.playing), JSON.stringify(d2.at(-1)));
await toEditor();
}

}
const errs = c.logs.filter((l) => /error|GPS/i.test(l) && !/Failed to connect|NETFAIL/.test(l));
ok('no errors', !errs.length, errs.slice(0, 5).join('\n'));
console.log(bad ? bad + ' FAILED' : 'ALL PASS');
await c.close();
process.exit(bad ? 1 : 0);
