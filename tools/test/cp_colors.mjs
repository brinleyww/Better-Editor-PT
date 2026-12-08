// Checkpoint colours and checkpoint numbers while driving. A track with coloured checkpoints is written as a BE1 code and
// reads back the same; the block menu offers the colours (no hidden Winter/Desert ids); a block placed with a colour
// picked keeps it; the Select tool recolours a whole joined checkpoint in one undo step; a Test loads the track (the
// physics worker knows the colours) and shows a number in every checkpoint while the setting is on.
// node tools/test/server.js 8141 & node tools/test/cp_colors.mjs   (TMPORT: the site's port, CDPPORT: Chrome's)
import { openEditor, T } from './lib.mjs';
const c = await openEditor(+(process.env.CDPPORT || 9394), 1280, 800);
await c.waitFor(`!!self.__beCupEditor && !!self.TM.select && !!document.querySelector('.be-select-tool')`, 60000);
await c.sleep(1500);
await c.evaluate(`(()=>{window.webpackChunk.push([[Symbol()],{},r=>window.__req=r]);localStorage.setItem('be_cp_numbers','0');return 1})()`);
const fails = [];
const check = (name, ok, info) => { console.log((ok ? 'ok   ' : 'FAIL ') + name + (info === undefined ? '' : ' ' + JSON.stringify(info))); if (!ok) fails.push(name); };

// A blue joined pair (number 2), a green stock checkpoint (3), a plain stock one (4) and a white wide one (5).
const code = await c.evaluate(`(()=>{const req=__req,P=req(494).A,TD=req(9117).A,Sun=req(7929).A,t=new TD(0,new Sun(0));
  t.addPart(0,0,0,P.PlasticStartRoad,0,0,0,null,0);
  t.addPart(0,0,-8,P.PlasticCheckpointJoin,0,0,48,1,null);
  t.addPart(4,0,-8,P.PlasticCheckpointJoin,2,0,48,1,null);
  t.addPart(16,0,-8,P.Checkpoint,0,0,50,2,null);
  t.addPart(28,0,-8,P.Checkpoint,0,0,0,3,null);
  t.addPart(40,0,-8,P.CheckpointWide,0,0,55,4,null);
  return t.toExportString({name:'cp colours',author:'tester',lastModified:null});})()`);
check('written as a BE1 code', code.startsWith('PolyTrackBE1'), code.slice(0, 14));
const plain = await c.evaluate(`(()=>{const req=__req,P=req(494).A,TD=req(9117).A,Sun=req(7929).A,t=new TD(0,new Sun(0));
  t.addPart(0,0,0,P.Start,0,0,0,null,0); t.addPart(0,0,-8,P.Checkpoint,0,0,0,0,null);
  return t.toExportString({name:'plain',author:null,lastModified:null});})()`);
check('a track without them stays PolyTrack2', plain.startsWith('PolyTrack2'), plain.slice(0, 12));
const back = await c.evaluate(`(()=>{const r=__req(9117).A.fromExportString(${JSON.stringify(code)});const out=[];r.trackData.forEachPart((x,y,z,id,rot,ax,col,cp)=>out.push([x,z,col,cp]));return out.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);})()`);
check('reads back with its colours', JSON.stringify(back) == JSON.stringify([[0, -8, 48, 1], [0, 0, 0, null], [4, -8, 48, 1], [16, -8, 50, 2], [28, -8, 0, 3], [40, -8, 55, 4]]), back);

await c.clickText('Load'); await c.sleep(1200); await c.clickText('Import'); await c.sleep(1000);
await c.evaluate(`(()=>{const a=[...document.querySelectorAll('textarea')].find(x=>x.offsetParent);const s=Object.getOwnPropertyDescriptor(a.constructor.prototype,'value').set;s.call(a,${JSON.stringify(code)});a.dispatchEvent(new Event('input',{bubbles:true}));})()`);
await c.sleep(400); await c.clickText('Import'); await c.sleep(1500); await c.clickText('Overwrite'); await c.sleep(4000);

const parts = () => c.evaluate(`self.__beCupEditor.scene().__bePlaced().map(p=>({id:p.trackPartData.configuration.id,x:p.x,y:p.y,z:p.z,c:p.color,o:p.checkpointOrder}))`);
let ps = await parts();
check('the editor has the colours', ps.filter((p) => p.c == 48).length == 2 && ps.some((p) => p.c == 50 && p.x == 16) && ps.some((p) => p.c == 55), ps);

// The block menu's colour buttons for the stock checkpoint: Default, the three environments, then the eight colours.
const panel = await c.evaluate(`(()=>{const P=__req(494).A;const e=self.__beCupEditor;
  const b=[...document.querySelectorAll('button')].find(b=>b.getAttribute('aria-label')=='Road: Checkpoint'||b.title=='Road: Checkpoint');
  const cat=[...document.querySelectorAll('button')].find(b=>b.offsetParent&&b.innerText.trim()=='Road');
  return [!!b,!!cat];})()`);
await c.evaluate(`[...document.querySelectorAll('button')].find(b=>b.offsetParent&&b.innerText.trim()=='Road')?.click()`);
await c.sleep(800);
await c.evaluate(`[...document.querySelectorAll('button')].find(b=>b.getAttribute('aria-label')=='Road: Checkpoint'||b.title=='Road: Checkpoint')?.click()`);
await c.sleep(1200);
const buttons = await c.evaluate(`(()=>{const p=[...document.querySelectorAll('.color-panel')].find(p=>!p.classList.contains('hidden'));return p?[...p.children].map(b=>b.title):null})()`);
check('colour panel: 4 + 8 buttons, colours named', buttons?.length == 12 && buttons.slice(4).join() == 'Blue,Cyan,Green,Lime,Orange,Purple,Pink,White', { panel, buttons });

// Placing with a colour picked: the Select tool's Pick puts a cyan stock checkpoint in hand.
const look = async (x, z, h = 70) => { await c.evaluate(`self.__beCupView([${x}, ${h}, ${z} + 25, ${x}, 0, ${z}])`); await c.sleep(600); };
const press = async (x, y) => {
  await c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none', buttons: 0 });
  await c.sleep(120);
  await c.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
  await c.sleep(60);
  await c.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
  await c.sleep(400);
};
const clickAt = async (x, y, z) => { const [px, py] = await c.evaluate(`self.TM.select.screen(${x}, ${y}, ${z})`); await press(px, py); };
const stock = await c.evaluate(`__req(494).A.Checkpoint`);
await c.evaluate(`self.__beCupEditor.select.take({id:${stock},x:0,y:0,z:0,rotation:0,rotationAxis:0,color:49,checkpointOrder:null,startOrder:null})`);
await c.sleep(500);
const before = (await parts()).length;
await look(100, -120);
await clickAt(100, 0, -120);
await c.sleep(400);
ps = await parts();
const added = ps.slice(before);
check('placed a cyan checkpoint', added.length == 1 && added[0].c == 49, added);

// The Select tool: picking a colour on one piece of the joined pair recolours both, one undo step.
const undos = () => c.evaluate(`self.__beCupEditor.history()[0].length`);
const btn = await c.evaluate(`(()=>{const r=document.querySelector('.be-select-tool').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()`);
await press(...btn);
await look(10, -40);
await clickAt(0, 0.3, -36);
const st = await c.evaluate(`self.TM.select.state()`);
check('selected a piece of the pair', st.sel?.x == 0 && st.sel?.z == -8, st.sel);
const colours = await c.evaluate(`[...document.querySelectorAll('.be-sel-colors .button')].map(b=>b.title)`);
check('Select tool colours: no hidden ids', colours.length > 8 && colours.includes('Pink') && !colours.some((t) => /^\d+$/.test(t)), colours);
const u0 = await undos();
await c.evaluate(`[...document.querySelectorAll('.be-sel-colors .button')].find(b=>b.title=='Pink').click()`);
await c.sleep(600);
ps = await parts();
check('both pieces pink', ps.filter((p) => p.c == 54 && p.o == 1).length == 2 && !ps.some((p) => p.c == 48), ps.filter((p) => p.o == 1));
check('one undo step', (await undos()) - u0 == 1, (await undos()) - u0);
check('still selected', (await c.evaluate(`self.TM.select.state()`)).sel?.x == 0);
await look(40, -40, 40);
await c.shot(T + 'cpcolors_editor.png');

// Numbers while driving: off, then on with the toggle; a Test puts them up (the worker reads the colours).
check('toggle starts off', !(await c.evaluate(`self.TM.cpNums.on()`)) && !(await c.evaluate(`document.querySelector('.be-cpnums').classList.contains('selected')`)));
await c.evaluate(`document.querySelector('.be-cpnums').click()`);
check('toggle on', (await c.evaluate(`self.TM.cpNums.on() && localStorage.getItem('be_cp_numbers')=='1' && document.querySelector('.be-cpnums').classList.contains('selected')`)));
const kitScene = `self.__beCupEditor.scene().__beCpKit().scene`;
const numbers = () => c.evaluate(`(()=>{const out=[];${kitScene}.traverse(o=>o.name=='be-cp-number'&&out.push(o.visible));return out})()`);
check('no numbers in the editor', (await numbers()).length == 0);
await c.evaluate(`document.activeElement?.blur()`);
await c.clickText('Test'); await c.sleep(6000);
const err = await c.evaluate(`document.body.innerText.includes('Failed')`);
check('the Test loads', !err);
let nums = await numbers();
// 2 + 3 + 4 + 5 + the cyan one = 5 labels (the joined pair has one), two faces each.
check('numbers up in the Test, all shown', nums.length == 10 && nums.every(Boolean), nums);
await c.evaluate(`self.TM.cpNums.set(false)`);
nums = await numbers();
check('turned off: all hidden', nums.length == 10 && nums.every((v) => !v), nums);
await c.evaluate(`self.TM.cpNums.set(true)`);
await c.shot(T + 'cpcolors_test.png');
await c.clickText('Exit'); await c.sleep(2500);
check('back in the editor: numbers gone', (await numbers()).length == 0);
await c.evaluate(`localStorage.setItem('be_cp_numbers','0')`);

console.log(c.logs.filter((l) => !/Failed to connect|NETFAIL/.test(l)).slice(0, 10));
console.log(fails.length ? 'FAILED: ' + fails.join(', ') : 'all passed');
await c.close();
process.exit(fails.length ? 1 : 0);
