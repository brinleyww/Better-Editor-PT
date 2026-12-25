// Test from checkpoint on a 45 degree checkpoint, in the editor: a standing start there before any Test (the tag's
// spawn comes from tm_tools.js gatesOf), then one after a Test went through it (the respawn record gateStep wrote).
// Each must start on the gate facing along it and drive straight on to the 45 degree finish.
// node tools/test/rot45_fromcp.mjs   (TMPORT: the site's port)
import { launch } from './cdp.mjs';
import { T } from './lib.mjs';
const c = await launch({ port: +(process.env.TMCDP || 9384), width: 1280, height: 800 });
await c.send('Page.navigate', { url: 'http://127.0.0.1:' + (process.env.TMPORT || 8123) + '/Better-Editor-PT/' });
c.clickText = (t) => c.evaluate(`(()=>{const b=[...document.querySelectorAll('button')].find(b=>b.innerText.trim()==${JSON.stringify(t)}&&b.offsetParent);if(b){b.click();return true}return false})()`);
const seen = (t) => c.evaluate(`[...document.querySelectorAll('button')].some(b=>b.innerText.trim()==${JSON.stringify(t)}&&b.offsetParent)`);
await c.waitFor(`[...document.querySelectorAll('button')].some(b=>['Exit','Editor'].includes(b.innerText.trim())&&b.offsetParent)`, 240000);
await c.sleep(1500);
if (await seen('Exit')) { await c.clickText('Exit'); await c.sleep(2500); }
if (await seen('Back')) { await c.clickText('Back'); await c.sleep(2000); }
await c.clickText('Editor');
await c.waitFor(`!!document.querySelector('.editor-side-toolbar-ui button.be-step')`, 120000);
await c.sleep(2000);
// Every car state the page draws: where each car first was, and when it finished.
await c.evaluate(`(()=>{window.webpackChunk.push([[Symbol()],{},r=>window.__req=r]);
  const h=self.TM.hud,o=h.state;window.__runs=[];
  h.state=function(car,s){if(s&&car&&car.__beSpawned!=null){let r=__runs.find(r=>r.car===car);
    if(!r){const q=s.quaternion;r={car,spawned:car.__beSpawned,pos:[s.position.x,s.position.y,s.position.z],yaw:Math.atan2(2*(q.w*q.y+q.x*q.z),1-2*(q.y*q.y+q.z*q.z))*180/Math.PI,frames0:s.frames?.numberOfFrames??s.frames,fin:null};__runs.push(r)}
    if(s.finishFrames!=null&&r.fin==null)r.fin=s.finishFrames?.numberOfFrames??s.finishFrames;}
    return o.apply(this,arguments)};return 1})()`);
const code = await c.evaluate(`(()=>{const req=__req,TD=req(9117).A,Sun=req(7929).A,P=req(494).A,H=req(2600).Hw;
  const t=new TD(0,new Sun(0));
  const add=(n,x,y,z,r=0,a=0)=>{const id=P[n];if(id==null)throw new Error(n);const d=H(id);t.addPart(x,y,z,id,r,a,0,d.detector&&d.detector.type==0?0:null,d.startOffset?0:null);};
  for(let i=-5;i<=1;i++)for(let j=-5;j<=1;j++)add('PlasticPlatBase',i*4,0,j*4);
  add('PlasticStartPlat',0,0,0,0.5);add('PlasticCheckpointPlat',-7,0,-7,0.5);add('Finish',-14,0,-14,0.5);
  return t.toExportString({name:'Rot45cp',author:'tester',lastModified:null});})()`);
await c.clickText('Load'); await c.sleep(1200); await c.clickText('Import'); await c.sleep(1000);
await c.evaluate(`(()=>{const a=[...document.querySelectorAll('textarea')].find(x=>x.offsetParent);const s=Object.getOwnPropertyDescriptor(a.constructor.prototype,'value').set;s.call(a,${JSON.stringify(code)});a.dispatchEvent(new Event('input',{bubbles:true}));})()`);
await c.sleep(400); await c.clickText('Import'); await c.sleep(5000);

const up = (type) => c.send('Input.dispatchKeyEvent', { type, code: 'ArrowUp', key: 'ArrowUp', windowsVirtualKeyCode: 38 });
const drive = async (ms) => { await up('keyDown'); await c.sleep(ms); await up('keyUp'); };
const leave = async () => {
  await c.send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'Escape', key: 'Escape', windowsVirtualKeyCode: 27 });
  await c.send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'Escape', key: 'Escape', windowsVirtualKeyCode: 27 });
  await c.sleep(1200);
  // Escape in a Test goes back to the editor; only if it didn't, its pause menu's way back.
  if (!(await seen('From checkpoint'))) for (const t of ['Editor', 'Back to editor']) if (await seen(t)) { await c.clickText(t); break; }
  await c.waitFor(`[...document.querySelectorAll('button')].some(b=>b.innerText.trim()=='From checkpoint'&&b.offsetParent)`, 20000);
  await c.sleep(1000);
};
const tags = () => c.evaluate(`JSON.stringify([...document.querySelectorAll('.be-cp-tag')].map(t=>({text:t.innerText.replace(/\\s+/g,' ').trim(),cold:t.classList.contains('cold')})))`);
const out = {};

// 1. Before any Test: a standing start on the gate.
await c.clickText('From checkpoint'); await c.sleep(800);
out.coldTags = JSON.parse(await tags());
await c.shot(T + 'rot45_cp_tags.png');
await c.evaluate(`document.querySelector('.be-cp-tag').click()`); await c.sleep(3000);
await drive(3500);
await c.shot(T + 'rot45_cp_cold.png');
await leave();
// 2. A whole Test, through the checkpoint to the finish.
await c.clickText('Test'); await c.sleep(3000);
await drive(4000);
await leave();
// 3. From the checkpoint again: the speed and time from that Test.
await c.clickText('From checkpoint'); await c.sleep(800);
out.warmTags = JSON.parse(await tags());
if (!out.warmTags.length) {
  out.btns = await c.evaluate(`[...document.querySelectorAll('button')].filter(b=>b.offsetParent).map(b=>b.innerText.trim()).slice(0,30).join(' | ')`);
  out.runs = JSON.parse(await c.evaluate(`JSON.stringify(__runs.map(({car,...r})=>r))`));
  out.logs = c.logs.slice(-15);
  console.log(JSON.stringify(out, null, 1));
  await c.shot(T + 'rot45_cp_fail.png');
  process.exit(1);
}
await c.evaluate(`document.querySelector('.be-cp-tag').click()`); await c.sleep(1500);
await drive(2500);
await c.shot(T + 'rot45_cp_warm.png');
out.runs = JSON.parse(await c.evaluate(`JSON.stringify(__runs.map(({car,...r})=>r))`));
out.errors = c.logs.filter((l) => /error|Error|exception/.test(l) && !/Failed to connect|NETFAIL|favicon/.test(l)).slice(0, 10);
console.log(JSON.stringify(out, null, 1));
// The gate is at (-35, 0, -35) turned 45 degrees: a respawn is 1.35 back along it and 0.35 up, facing -135 degrees.
const [cold, whole, warm] = out.runs,
  // From checkpoint starts where the run's car was as the checkpoint counted (version 35.27), up to a unit further on, not
  // on the respawn spot, and its finish comes a little later than the run's.
  onGate = (r, go = 0.01) =>
    r && r.spawned && Math.abs(r.pos[0] + 34.0454) < go && Math.abs(r.pos[0] - r.pos[2]) < 1e-3 && Math.abs(r.pos[1] - 0.35) < 0.01 && Math.abs(r.yaw + 135) < 0.01,
  checks = [
    ['standing start tag', out.coldTags.length == 1 && out.coldTags[0].cold],
    ['standing start on the gate, facing along it', onGate(cold) && cold.frames0 <= 1],
    ['standing start finishes', cold?.fin != null],
    ['whole Test finishes', whole && !whole.spawned && whole.fin != null],
    ['tag has the Test speed and time', out.warmTags.length == 1 && !out.warmTags[0].cold],
    ['From checkpoint starts on the gate on the Test time', onGate(warm, 1) && warm.frames0 > 100],
    ['From checkpoint finishes on about the Test time', warm?.fin != null && Math.abs(warm.fin - whole.fin) < 200],
    ['no errors', !out.errors.length],
  ];
for (const [n, ok] of checks) console.log((ok ? 'ok   ' : 'FAIL ') + n);
console.log(checks.every((c) => c[1]) ? 'all passed' : 'FAILED');
console.log('shots:', T + 'rot45_cp_tags.png', T + 'rot45_cp_cold.png', T + 'rot45_cp_warm.png');
await c.close();
process.exit(0);
