// Cut, copy and paste on the fine grid: the selection box is made of half-tile cells (sideways and in height) and its
// corner is the cell under the cursor, a paste of parts that may sit on half steps (TM.fineOk) moves in half steps and up
// by half steps, one holding a stock part too, stock parts and gates are placed on half steps, a cut removes what is drawn in its box, and the small
// and large grids keep their whole boxes. The block is a corner wall drawn only in the far corner of its one cell (+x, +z),
// and a box takes what is drawn (TM.partInBox), so the boxes reach there. Cursor spots are inside cells, never on a line.
// node tools/test/server.js 8123 & node tools/test/fine_copy.mjs   (TMPORT: the site's port, CDPPORT: Chrome's)
import { openEditor, T } from './lib.mjs';
// The editor camera and scene for projecting tiles to the screen (tm_tools.js gets them when the editor opens).
const hook = `(()=>{const iv=setInterval(()=>{const t=self.TM&&self.TM.tools;if(t&&t.open&&!t.__beTest){t.__beTest=1;const o=t.open;t.open=function(ctx,three,cam,look){self.__beT={ctx,three,cam};return o.apply(this,arguments)};clearInterval(iv)}},20)})()`;
const c = await openEditor(+(process.env.CDPPORT || 9391), 1280, 800, hook);
await c.waitFor(`!!self.__beCupEditor && !!self.__beT`, 60000);
await c.sleep(1500);
await c.evaluate(`(()=>{window.webpackChunk.push([[Symbol()],{},r=>window.__req=r]);return 1})()`);
const fails = [];
const check = (name, ok, info) => { console.log((ok ? 'ok   ' : 'FAIL ') + name + (info === undefined ? '' : ' ' + JSON.stringify(info))); if (!ok) fails.push(name); };

// Two small blocks of ours on half steps, one on whole steps, and a stock road piece.
const setup = await c.evaluate(`(()=>{const ed=self.__beCupEditor,types=ed.types(),req=__req,P=req(494).A;
  const one=[];for(const [n,id] of Object.entries(P)){if(typeof id!='number'||!self.TM.fineOk(id))continue;let p;try{p=types.getPart(id)}catch{continue}
    if(p&&p.configuration.tiles.length==1&&!p.configuration.startOffset)one.push([n,id]);}
  one.sort((a,b)=>a[1]-b[1]);
  const TD=req(9117).A,Sun=req(7929).A,t=new TD(0,new Sun(0)),id=one[0][1];
  t.addPart(0.5,0,0.5,id,0,0,0,null,null);t.addPart(2,0,0,id,0,0,0,null,null);t.addPart(0.5,0.5,2.5,id,0,0,0,null,null);
  t.addPart(10,0,0,P.Straight,0,0,0,null,null);
  return {one:one[0],code:t.toExportString({name:'FineCopy',author:'tester',lastModified:null})};})()`);
console.log('block', setup.one);
await c.clickText('Load'); await c.sleep(1200); await c.clickText('Import'); await c.sleep(1000);
await c.evaluate(`(()=>{const a=[...document.querySelectorAll('textarea')].find(x=>x.offsetParent);const s=Object.getOwnPropertyDescriptor(a.constructor.prototype,'value').set;s.call(a,${JSON.stringify(setup.code)});a.dispatchEvent(new Event('input',{bubbles:true}));return 1})()`);
await c.sleep(400); await c.clickText('Import'); await c.sleep(5000);

const parts = () => c.evaluate(`(()=>{const o=[];self.__beCupEditor.scene().getTrackData().forEachPart((x,y,z,id)=>o.push([id,x,y,z]));return o.sort((a,b)=>a[1]-b[1]||a[3]-b[3]||a[2]-b[2])})()`);
check('imported 4 parts', (await parts()).length == 4, await parts());
// Look straight down at the parts.
await c.evaluate(`self.__beCupView([30, 140, 0.01, 30, 0, 0])`); await c.sleep(800);
// Screen point of a spot on the editing plane, in tiles.
const at = (x, y, z) => c.evaluate(`(()=>{const {three,cam}=self.__beT,v=new three.Pq0(${x}*5,${y}*5,${z}*5).project(cam()),r=self.__beT.ctx.canvas?.getBoundingClientRect?.()||document.querySelector('canvas').getBoundingClientRect();return [r.left+(v.x+1)/2*r.width,r.top+(1-v.y)/2*r.height]})()`);
const move = async (x, y, z) => { const [px, py] = await at(x, y, z); await c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: px, y: py, button: 'none', buttons: 0 }); await c.sleep(250); return [px, py]; };
const click = async (x, y, z) => {
  const [px, py] = await move(x, y, z);
  await c.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: px, y: py, button: 'left', buttons: 1, clickCount: 1 });
  await c.sleep(60);
  await c.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: px, y: py, button: 'left', buttons: 0, clickCount: 1 });
  await c.sleep(300);
};
const key = async (code, k, ctrl) => {
  const m = ctrl ? 2 : 0;
  await c.send('Input.dispatchKeyEvent', { type: 'keyDown', code, key: k, modifiers: m, windowsVirtualKeyCode: k.toUpperCase().charCodeAt(0) });
  await c.send('Input.dispatchKeyEvent', { type: 'keyUp', code, key: k, modifiers: m, windowsVirtualKeyCode: k.toUpperCase().charCodeAt(0) });
  await c.sleep(250);
};
// The copy/cut box drawn in the scene: its centre and size in tiles.
const box = () => c.evaluate(`(()=>{let b=null;self.__beT.ctx.scene.traverse(o=>{if(o.isMesh&&o.visible&&o.material&&o.material.opacity==0.25&&o.material.transparent&&o.geometry?.type=='BoxGeometry')b=o});return b&&[b.position.x/5,b.position.y/5,b.position.z/5,b.scale.x/5,b.scale.y/5,b.scale.z/5]})()`);
const gridImg = () => c.evaluate(`[...document.querySelectorAll('img')].find(i=>/grid_(large|small|fine)/.test(i.src))?.src.match(/grid_\\w+/)[0]`);
const grid = async (want) => { for (let i = 0; i < 3 && (await gridImg()) != want; i++) { await c.evaluate(`[...document.querySelectorAll('img')].find(i=>/grid_(large|small|fine)/.test(i.src)).closest('button').click()`); await c.sleep(300); } return gridImg(); };

check('fine grid on', (await grid('grid_fine')) == 'grid_fine');
// Copy: the box is the half-tile cell under the cursor, half a tile tall.
await key('KeyC', 'c', true);
// (The block at (0.5, y, 0.5) is drawn at x and z 2.3 to 2.5, the raised one at z 4.3 to 4.5.)
await move(2.25, 0, 2.25);
const b0 = await box();
check('copy box is the half cell under the cursor', b0 && b0.join() == '2.25,0.25,2.25,0.5,0.5,0.5', b0);
await move(2.1, 0, 2.4);
check('same cell anywhere inside it', (await box())?.join() == b0?.join(), await box());
await click(2.25, 0, 2.25);
// the second corner half a tile up (C raises the editing height by half a tile on the fine grid)
await key('KeyC', 'c');
await move(2.25, 0.5, 4.25);
const b1 = await box();
check('copy box from cell to cell, two half cells tall', b1 && b1.join() == '2.25,0.5,3.25,0.5,1,2.5', b1);
await click(2.4, 0.5, 4.4);
await key('KeyZ', 'z');
const clip = await c.evaluate(`self.__beAssetEditor.clipboard()?.parts.map(p=>[p.id,p.offset.x,p.offset.y,p.offset.z])`);
check('copied the two half-step blocks in the box', clip && clip.length == 2, clip);
// Paste at a half step, raised by half a step.
await key('KeyC', 'c');
await move(20.5, 0.5, 0.5); await c.sleep(300);
const before = await parts();
await click(20.5, 0.5, 0.5);
const after = await parts();
const added = after.filter((p) => !before.some((q) => q.join() == p.join()));
const want = clip.map(([id, x, y, z]) => [id, 20.5 + x, 0.5 + y, 0.5 + z]);
check('paste lands on half steps', added.length == 2 && want.every((w) => added.some((a) => a.join() == w.join())), { added, want });
await key('Escape', 'Escape');
await key('KeyZ', 'z');
// A copy holding a stock part pastes on half steps too.
await key('KeyC', 'c', true);
await click(1.6, 0, -0.9); await click(10.6, 0, 1.1);
const clip2 = await c.evaluate(`self.__beAssetEditor.clipboard()?.parts.map(p=>[p.id,p.offset.x,p.offset.y,p.offset.z])`);
check('copied stock part with ours', clip2 && clip2.some((p) => p[0] < 1000), clip2);
const before2 = await parts();
await click(30.5, 0, 10.5);
const added2 = (await parts()).filter((p) => !before2.some((q) => q.join() == p.join()));
const stock = added2.find((p) => p[0] < 1000);
const src = clip2.find((p) => p[0] < 1000);
check('stock paste lands on half steps', stock && src && stock[1] == 30.5 + src[1] && stock[3] == 10.5 + src[3], added2);
await key('Escape', 'Escape');
// Stock parts and gates from the menu, placed by clicks in the middle of the view.
await c.evaluate(`self.__beCupView([75, 140, 90.01, 75, 0, 90])`); await c.sleep(800);
for (const [k, n] of ['Straight', 'Start', 'Checkpoint', 'Finish', 'PlasticCheckpointPlat', 'PlasticRoadStraight', 'StadiumCheckpointBump'].entries()) {
  const picked = await c.evaluate(`(()=>{const id=__req(494).A.${n},b=[...document.querySelectorAll('button')].find(b=>b.__tm?.part?.i==id||b.__tm?.part?.id==id);if(!b)return Object.keys([...document.querySelectorAll('button')].find(b=>b.__tm)?.__tm?.part??{}).join();b.click();return id})()`);
  await c.sleep(500);
  const x = 6.5 + 6 * (k % 4), z = 14.5 + 6 * Math.floor(k / 4), was = await parts();
  await click(x, 0, z);
  const got = (await parts()).filter((p) => !was.some((q) => q.join() == p.join()));
  check(n + ' placed on half steps', got.length == 1 && got[0][0] == picked && got[0][1] == x && got[0][3] == z, { picked, got, x, z });
}
const back = await c.evaluate(`(()=>{const t=self.__beCupEditor.scene().getTrackData(),r=(q)=>{const o=[];q.forEachPart((...a)=>o.push(a.join()));return o.sort().join('|')};return r(t)==r(__req(9117).A.fromExportString(t.toExportString({name:'F',author:'t',lastModified:null})).trackData)})()`);
check('exported and read back the same', back);
await c.evaluate(`(self.__beCupEditor.hand?.cancel(), self.__beCupView([30, 140, 0.01, 30, 0, 0]))`); await c.sleep(300);
// Cut a box around the raised block at (0.5, 0.5, 2.5) only, at its height.
const before3 = await parts();
await key('KeyC', 'c');
// the half cell beside its wall: nothing
await key("KeyX", "x", true);
await click(1.6, 0.5, 4.1); await click(1.9, 0.5, 4.4);
check('cut beside the wall takes nothing', (await parts()).length == before3.length, await parts());
await key("KeyX", "x", true);
// Two different pixels: a second click on the same pixel is taken as a double click.
await click(2.1, 0.5, 4.1); await click(2.4, 0.5, 4.4);
await key('KeyZ', 'z');
const after3 = await parts();
const cut = before3.filter((p) => !after3.some((q) => q.join() == p.join()));
check('cut takes the raised half-step block only', cut.length == 1 && cut[0][1] == 0.5 && cut[0][2] == 0.5 && cut[0][3] == 2.5, cut);
await key('Escape', 'Escape');
// Small grid: corners on whole steps again.
check('small grid', (await grid('grid_small')) == 'grid_small');
await key('KeyC', 'c', true);
await move(0.6, 0, 0.6);
const b2 = await box();
check('small grid box whole', b2 && Number.isInteger(b2[0] - 0.5) && Number.isInteger(b2[2] - 0.5) && b2.slice(3).join() == '1,1,1', b2);
await key('Escape', 'Escape');
check('large grid', (await grid('grid_large')) == 'grid_large');
await key('KeyC', 'c', true);
await move(0.6, 0, 0.6);
const b3 = await box();
check('large grid box four tiles wide', b3 && b3.slice(3).join() == '4,1,4', b3);
await key('Escape', 'Escape');
await c.shot(T + 'fine_copy.png');
const errs = c.logs.filter((l) => /EXC|error/i.test(l) && !/Failed to connect|NETFAIL|favicon/.test(l)).slice(0, 8);
check('no errors', errs.length == 0, errs);
console.log(fails.length ? fails.length + ' failed' : 'all passed', ' shot:', T + 'fine_copy.png');
await c.close();
process.exit(fails.length ? 1 : 0);
