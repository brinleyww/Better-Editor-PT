// The editor side of 45 degree turns: the step button, R, a 45 degree track imported, drawn and test driven.
// node tools/test/rot45_editor.mjs   (TMPORT: the site's port)
import { launch } from './cdp.mjs';
import { T } from './lib.mjs';
const c = await launch({ port: +(process.env.TMCDP || 9383), width: 1280, height: 800 });
await c.send('Page.navigate', { url: 'http://127.0.0.1:' + (process.env.TMPORT || 8123) + '/Better-Editor-PT/' });
c.clickText = (t) => c.evaluate(`(()=>{const b=[...document.querySelectorAll('button')].find(b=>b.innerText.trim()==${JSON.stringify(t)}&&b.offsetParent);if(b){b.click();return true}return false})()`);
const seen = (t) => c.evaluate(`[...document.querySelectorAll('button')].some(b=>b.innerText.trim()==${JSON.stringify(t)}&&b.offsetParent)`);
await c.waitFor(`[...document.querySelectorAll('button')].some(b=>['Exit','Editor'].includes(b.innerText.trim())&&b.offsetParent)`, 240000);
await c.sleep(1500);
if (await seen('Exit')) { await c.clickText('Exit'); await c.sleep(2500); }
if (await seen('Back')) { await c.clickText('Back'); await c.sleep(2000); }
await c.clickText('Editor');
try {
  await c.waitFor(`!!document.querySelector('.editor-side-toolbar-ui button.be-step')`, 120000);
} catch (e) {
  console.log(await c.evaluate(`JSON.stringify({tb:(document.querySelector('.editor-side-toolbar-ui')||{}).outerHTML?.slice(0,1500),btns:[...document.querySelectorAll('button')].filter(b=>b.offsetParent).map(b=>b.innerText.trim()).slice(0,20)})`));
  console.log(c.logs.filter((l) => !/NETFAIL|Failed to connect/.test(l)).slice(0, 15).join(' || '));
  await c.shot(T + 'rot45_fail.png');
  throw e;
}
await c.sleep(2000);
await c.evaluate(`(()=>{window.webpackChunk.push([[Symbol()],{},r=>window.__req=r]);return 1})()`);
const label = () => c.evaluate(`[...document.querySelectorAll('.editor-side-toolbar-ui button.rotate')].map(b=>b.innerText.replace(/\\s+/g,' ').trim()).join(' | ')`);
const key = async (code, k) => {
  await c.send('Input.dispatchKeyEvent', { type: 'keyDown', code, key: k, windowsVirtualKeyCode: k.toUpperCase().charCodeAt(0) });
  await c.send('Input.dispatchKeyEvent', { type: 'keyUp', code, key: k, windowsVirtualKeyCode: k.toUpperCase().charCodeAt(0) });
  await c.sleep(150);
};
const out = { before: await label() };
await c.evaluate(`document.querySelector('.editor-side-toolbar-ui button.be-step').click()`);
out.stepOn = await label();
await key('KeyR', 'r');
out.r1 = await label();
await key('KeyR', 'r');
out.r2 = await label();
await key('KeyR', 'r');
out.r3 = await label();
await c.evaluate(`document.querySelector('.editor-side-toolbar-ui button.be-step').click()`);
await key('KeyR', 'r');
out.stepOffR = await label();
await c.shot(T + 'rot45_toolbar.png');
// A 45 degree track: start, road, a checkpoint and a finish turned 45 degrees on a plastic floor.
const code = await c.evaluate(`(()=>{const req=__req,TD=req(9117).A,Sun=req(7929).A,P=req(494).A,H=req(2600).Hw;
  const t=new TD(0,new Sun(0));
  const add=(n,x,y,z,r=0,a=0)=>{const id=P[n];if(id==null)throw new Error(n);const d=H(id);t.addPart(x,y,z,id,r,a,0,d.detector&&d.detector.type==0?0:null,d.startOffset?0:null);};
  for(let i=-3;i<=3;i++)for(let j=-6;j<=1;j++)add('PlasticPlatBase',i*4,0,j*4);
  add('PlasticStartPlat',0,0,0,0.5);add('PlasticCheckpointPlat',-7,0,-7,0.5);add('Finish',-14,0,-14,0.5);
  add('Straight',8,0,-8,1.5);add('PlasticRoadStraight',8,0,-16,3.5);add('Checkpoint',-8,0,-20,0.5,0);
  return t.toExportString({name:'Rot45',author:'tester',lastModified:null});})()`);
out.code = code.slice(0, 14);
await c.clickText('Load'); await c.sleep(1200); await c.clickText('Import'); await c.sleep(1000);
await c.evaluate(`(()=>{const a=[...document.querySelectorAll('textarea')].find(x=>x.offsetParent);const s=Object.getOwnPropertyDescriptor(a.constructor.prototype,'value').set;s.call(a,${JSON.stringify(code)});a.dispatchEvent(new Event('input',{bubbles:true}));})()`);
await c.sleep(400); await c.clickText('Import'); await c.sleep(6000);
await c.shot(T + 'rot45_editor.png');
await c.clickText('Test'); await c.sleep(4000);
await c.send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'ArrowUp', key: 'ArrowUp', windowsVirtualKeyCode: 38 });
await c.sleep(4500);
await c.shot(T + 'rot45_drive.png');
await c.send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'ArrowUp', key: 'ArrowUp', windowsVirtualKeyCode: 38 });
out.errors = c.logs.filter((l) => /error|Error|exception/.test(l) && !/Failed to connect|NETFAIL|favicon/.test(l)).slice(0, 10);
console.log(JSON.stringify(out, null, 1));
console.log('shots:', T + 'rot45_toolbar.png', T + 'rot45_editor.png', T + 'rot45_drive.png');
await c.close();
process.exit(0);
