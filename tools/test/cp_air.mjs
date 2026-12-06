// Floating checkpoints in the editor: joined expandable pieces show one number label, Taller puts a row of the same
// piece on top, Shorter takes it off down to one row, and the fixed one stays on its own.
// node tools/test/server.js 8141 & node tools/test/cp_air.mjs   (TMPORT: the site's port, CDPPORT: Chrome's)
import { openEditor, T } from './lib.mjs';
const c = await openEditor(+(process.env.CDPPORT || 9394), 1280, 800);
await c.waitFor(`!!self.__beCupEditor && !!self.TM.select && !!document.querySelector('.be-select-tool')`, 60000);
await c.sleep(1500);
await c.evaluate(`(()=>{window.webpackChunk.push([[Symbol()],{},r=>window.__req=r]);return 1})()`);
const fails = [];
const check = (name, ok, info) => { console.log((ok ? 'ok   ' : 'FAIL ') + name + (info === undefined ? '' : ' ' + JSON.stringify(info))); if (!ok) fails.push(name); };
const code = await c.evaluate(`(()=>{const req=__req,P=req(494).A,TD=req(9117).A,Sun=req(7929).A,t=new TD(0,new Sun(0));
  t.addPart(0,0,0,P.PlasticStartRoad,0,0,0,null,0);
  t.addPart(0,2,-8,P.PlasticCheckpointJoinAir,0,0,0,2,null);
  t.addPart(4,2,-8,P.PlasticCheckpointJoinAir,2,0,0,2,null);
  t.addPart(-12,2,-8,P.PlasticCheckpointAir,0,0,0,0,null);
  return t.toExportString({name:'cp air',author:'tester',lastModified:null});})()`);
await c.clickText('Load'); await c.sleep(1200); await c.clickText('Import'); await c.sleep(1000);
await c.evaluate(`(()=>{const a=[...document.querySelectorAll('textarea')].find(x=>x.offsetParent);const s=Object.getOwnPropertyDescriptor(a.constructor.prototype,'value').set;s.call(a,${JSON.stringify(code)});a.dispatchEvent(new Event('input',{bubbles:true}));})()`);
await c.sleep(400); await c.clickText('Import'); await c.sleep(5000);
const P = await c.evaluate(`(()=>{const A=__req(494).A;return {air:A.PlasticCheckpointJoinAir,fixed:A.PlasticCheckpointAir}})()`);
const parts = () => c.evaluate(`self.__beCupEditor.scene().__bePlaced().map(p=>({id:p.trackPartData.configuration.id,x:p.x,y:p.y,z:p.z,r:p.rotation,o:p.checkpointOrder}))`);
const labels = () => c.evaluate(`self.TM.joinLabels(self.__beCupEditor.scene().getCheckpoints()).map(l=>[l.x,l.y,l.z,l.checkpointOrder])`);
check('one label for the joined pair, one for the fixed one', JSON.stringify((await labels()).sort()) == JSON.stringify([[-12, 2, -8, 0], [2, 2, -8, 2]]), await labels());
const press = async (x, y) => {
  await c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none', buttons: 0 });
  await c.sleep(120);
  await c.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
  await c.sleep(60);
  await c.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
  await c.sleep(400);
};
await c.evaluate(`self.__beCupView([5, 16, 15, 5, 16, -40])`); await c.sleep(700);
const btn = await c.evaluate(`(()=>{const r=document.querySelector('.be-select-tool').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()`);
await press(...btn);
await press(...(await c.evaluate(`self.TM.select.screen(0, 14.5, -40)`))); // the left piece's banner
const st = () => c.evaluate(`self.TM.select.state()`);
check('selected the left floating piece', (await st()).sel?.id == P.air && (await st()).sel?.x == 0, (await st()).sel);
check('Taller and Shorter shown', await c.evaluate(`!document.querySelector('.be-sel-join').hidden && document.querySelector('.be-sel-join').offsetParent != null`));
const tap = (t) => c.evaluate(`[...document.querySelectorAll('.be-sel .button')].find(b=>b.textContent.trim()==${JSON.stringify(t)}).click()`);
await tap('Taller'); await c.sleep(500);
let ps = await parts();
const row = (y) => ps.filter((p) => p.id == P.air && p.y == y).map((p) => [p.x, p.z, p.r, p.o]).sort();
check('Taller: a floating piece on each column, same number and turn', JSON.stringify(row(3)) == JSON.stringify([[0, -8, 0, 2], [4, -8, 2, 2]]), row(3));
check('one label still for the four', (await labels()).length == 2, await labels());
await c.shot(T + 'cpair_tall.png');
await tap('Shorter'); await c.sleep(500);
ps = await parts();
check('Shorter: the top row goes', row(3).length == 0 && row(2).length == 2);
await tap('Shorter'); await c.sleep(500);
ps = await parts();
check('Shorter stops at one row', row(2).length == 2 && /short/.test(await c.evaluate(`document.querySelector('.be-sel-msg').textContent`)));
check('the fixed one is untouched', ps.filter((p) => p.id == P.fixed).length == 1 && ps.length == 4, ps.length);
console.log(fails.length ? 'FAILED ' + fails.join('; ') : 'all passed');
await c.close();
process.exit(fails.length ? 1 : 0);
