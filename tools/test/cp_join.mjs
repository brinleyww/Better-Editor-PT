// Expandable checkpoints in the editor: a piece placed against a numbered one takes its number, joined pieces show one
// number label, and the Select tool's Taller and Shorter add and take off a row of extensions (one undo step each).
// node tools/test/server.js 8141 & node tools/test/cp_join.mjs   (TMPORT: the site's port, CDPPORT: Chrome's)
import { openEditor, T } from './lib.mjs';
const c = await openEditor(+(process.env.CDPPORT || 9393), 1280, 800);
await c.waitFor(`!!self.__beCupEditor && !!self.TM.select && !!document.querySelector('.be-select-tool')`, 60000);
await c.sleep(1500);
await c.evaluate(`(()=>{window.webpackChunk.push([[Symbol()],{},r=>window.__req=r]);return 1})()`);
const fails = [];
const check = (name, ok, info) => { console.log((ok ? 'ok   ' : 'FAIL ') + name + (info === undefined ? '' : ' ' + JSON.stringify(info))); if (!ok) fails.push(name); };

// Two platform pieces side by side with number 3 (shown as 3), a road piece apart with number 0.
const code = await c.evaluate(`(()=>{const req=__req,P=req(494).A,TD=req(9117).A,Sun=req(7929).A,t=new TD(0,new Sun(0));
  t.addPart(0,0,0,P.PlasticStartRoad,0,0,0,null,0);
  t.addPart(0,0,-8,P.PlasticCheckpointJoin,0,0,0,2,null);
  t.addPart(4,0,-8,P.PlasticCheckpointJoin,2,0,0,2,null);
  t.addPart(-16,0,-8,P.PlasticCheckpointJoinRoad,0,0,0,0,null);
  return t.toExportString({name:'cp join',author:'tester',lastModified:null});})()`);
await c.clickText('Load'); await c.sleep(1200); await c.clickText('Import'); await c.sleep(1000);
await c.evaluate(`(()=>{const a=[...document.querySelectorAll('textarea')].find(x=>x.offsetParent);const s=Object.getOwnPropertyDescriptor(a.constructor.prototype,'value').set;s.call(a,${JSON.stringify(code)});a.dispatchEvent(new Event('input',{bubbles:true}));})()`);
await c.sleep(400); await c.clickText('Import'); await c.sleep(5000);

const P = await c.evaluate(`(()=>{const A=__req(494).A;return {join:A.PlasticCheckpointJoin,up:A.PlasticCheckpointJoinUp,road:A.PlasticCheckpointJoinRoad,roadUp:A.PlasticCheckpointJoinRoadUp}})()`);
const parts = () => c.evaluate(`self.__beCupEditor.scene().__bePlaced().map(p=>({id:p.trackPartData.configuration.id,x:p.x,y:p.y,z:p.z,r:p.rotation,o:p.checkpointOrder}))`);
const undos = () => c.evaluate(`self.__beCupEditor.history()[0].length`);
const labels = () => c.evaluate(`self.TM.joinLabels(self.__beCupEditor.scene().getCheckpoints()).map(l=>[l.x,l.y,l.z,l.checkpointOrder])`);
check('one label for the joined pair, one for the road piece', JSON.stringify(await labels()) == JSON.stringify([[2, 0, -8, 2], [-16, 0, -8, 0]]), await labels());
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
await look(10, -40);
await c.shot(T + 'cpjoin_start.png');

// Select the left piece, then Taller twice and Shorter once.
const btn = await c.evaluate(`(()=>{const r=document.querySelector('.be-select-tool').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()`);
await press(...btn);
await clickAt(0, 0.3, -36);
const st = () => c.evaluate(`self.TM.select.state()`);
check('selected the left piece', (await st()).sel?.id == P.join && (await st()).sel?.x == 0, (await st()).sel);
check('Taller and Shorter shown', await c.evaluate(`!document.querySelector('.be-sel-join').hidden && document.querySelector('.be-sel-join').offsetParent != null`));
const tap = (t) => c.evaluate(`[...document.querySelectorAll('.be-sel .button')].find(b=>b.textContent.trim()==${JSON.stringify(t)}).click()`);
const u0 = await undos();
await tap('Taller'); await c.sleep(500);
let ps = await parts();
const ups = (y) => ps.filter((p) => p.id == P.up && p.y == y).map((p) => [p.x, p.z, p.r, p.o]).sort();
check('Taller: an extension on each column, number 3, same turn', JSON.stringify(ups(1)) == JSON.stringify([[0, -8, 0, 2], [4, -8, 2, 2]]), ups(1));
check('the road piece apart has none', !ps.some((p) => p.id == P.roadUp));
await tap('Taller'); await c.sleep(500);
ps = await parts();
check('Taller again: a second row', ups(2).length == 2 && ups(1).length == 2, ups(2));
check('one label still', (await labels()).length == 2, await labels());
await look(10, -40, 60);
await c.shot(T + 'cpjoin_tall.png');
await tap('Shorter'); await c.sleep(500);
ps = await parts();
check('Shorter: the top row goes', ups(2).length == 0 && ups(1).length == 2, ps.length);
check('three undo steps', (await undos()) - u0 == 3, (await undos()) - u0);
await tap('Shorter'); await c.sleep(500);
await tap('Shorter'); await c.sleep(500);
ps = await parts();
check('Shorter stops at the floor pieces', ps.filter((p) => p.id == P.up).length == 0 && ps.filter((p) => p.id == P.join).length == 2, ps.length);
check('says so', /short/.test(await c.evaluate(`document.querySelector('.be-sel-msg').textContent`)), await c.evaluate(`document.querySelector('.be-sel-msg').textContent`));
// Shift + T on the keyboard.
await c.send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'KeyT', key: 'T', modifiers: 8, windowsVirtualKeyCode: 84 });
await c.send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'KeyT', key: 'T', modifiers: 8, windowsVirtualKeyCode: 84 });
await c.sleep(500);
ps = await parts();
check('Shift + T: taller', ups(1).length == 2, ups(1));

// Placing: a platform piece in hand, put down one block right of the pair, takes number 3; one placed away takes the
// order selector's (1).
await c.evaluate(`self.TM.select.state()`);
await c.evaluate(`self.__beCupEditor.select.take({id:${P.join},x:0,y:0,z:0,rotation:0,rotationAxis:0,color:0,checkpointOrder:null,startOrder:null})`);
await c.sleep(500);
const place = async (x, z) => {
  await look(x, z);
  await clickAt(x, 0, z);
  await c.sleep(400);
};
const before = (await parts()).length;
await place(40, -40);
ps = await parts();
const added = ps.slice(before);
check('placed one piece', added.length == 1, added);
check('it joins and takes number 3', added[0]?.o == 2 && added[0]?.x == 8 && added[0]?.z == -8, added[0]);
await place(40, -100);
ps = await parts();
const apart = ps.slice(before + 1);
check('one placed apart keeps the selector number', apart.length == 1 && apart[0].o != 2, apart);
await look(20, -40, 70);
await c.shot(T + 'cpjoin_placed.png');
console.log(c.logs.filter((l) => !/Failed to connect|NETFAIL/.test(l)).slice(0, 10));
console.log(fails.length ? 'FAILED: ' + fails.join(', ') : 'all passed');
await c.close();
process.exit(fails.length ? 1 : 0);
