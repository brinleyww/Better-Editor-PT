// The Select tool (tm_select.js) driven with real mouse clicks and keys: picking a block, the next block on a second
// click at the same spot (crossed roads, z-fighting plastic blocks, a block hidden inside another), clicking away,
// turn, move, height, the ground limit, colour, delete, undo back to the start, Escape, Pick, and leaving the tool.
// node tools/test/server.js 8123 & node tools/test/select.mjs   (TMPORT: the site's port, CDPPORT: Chrome's)
import { openEditor, T } from './lib.mjs';
const c = await openEditor(+(process.env.CDPPORT || 9392), 1280, 800);
await c.waitFor(`!!self.__beCupEditor && !!self.TM.select && !!document.querySelector('.be-select-tool')`, 60000);
await c.sleep(1500);
await c.evaluate(`(()=>{window.webpackChunk.push([[Symbol()],{},r=>window.__req=r]);return 1})()`);
const fails = [];
const check = (name, ok, info) => { console.log((ok ? 'ok   ' : 'FAIL ') + name + (info === undefined ? '' : ' ' + JSON.stringify(info))); if (!ok) fails.push(name); };

// Start, two straights crossed on one spot, a lone straight, a plastic straight with a plastic speed bump on the same
// spot (they z-fight), and a small plastic block inside the plastic straight.
const setup = await c.evaluate(`(()=>{const req=__req,P=req(494).A,TD=req(9117).A,Sun=req(7929).A,t=new TD(0,new Sun(0)),types=self.__beCupEditor.types();
  const tiles=[];types.getPart(1000).configuration.tiles.rotated(0,0).forEach((x,y,z)=>tiles.push([x,y,z]));
  const inner=tiles.find(([x,y,z])=>y==0&&(x!=0||z!=0))??tiles[0];
  t.addPart(0,0,0,P.Start,0,0,0,null,0);
  t.addPart(0,0,8,P.Straight,0,0,0,null,null);t.addPart(0,0,8,P.Straight,1,0,0,null,null);
  t.addPart(8,0,8,P.Straight,0,0,0,null,null);
  t.addPart(20,0,0,1000,0,0,0,null,null);t.addPart(20,0,0,1007,0,0,0,null,null);
  // 4586 is a one-tile block whose tile is not at its origin: placed so that its tile is one of the straight's.
  const off=[];types.getPart(4586).configuration.tiles.rotated(0,0).forEach((x,y,z)=>off.push(x,z));
  t.addPart(20+inner[0]-off[0],0,inner[2]-off[1],4586,0,0,0,null,null);
  return {inner,code:t.toExportString({name:'Select',author:'tester',lastModified:null})};})()`);
await c.clickText('Load'); await c.sleep(1200); await c.clickText('Import'); await c.sleep(1000);
await c.evaluate(`(()=>{const a=[...document.querySelectorAll('textarea')].find(x=>x.offsetParent);const s=Object.getOwnPropertyDescriptor(a.constructor.prototype,'value').set;s.call(a,${JSON.stringify(setup.code)});a.dispatchEvent(new Event('input',{bubbles:true}));return 1})()`);
await c.sleep(400); await c.clickText('Import'); await c.sleep(5000);

const parts = () => c.evaluate(`self.__beCupEditor.scene().__bePlaced().map(p=>[p.trackPartData.configuration.id,p.x,p.y,p.z,p.rotation,p.color].join()).sort()`);
const start = await parts();
check('imported 7 parts', start.length == 7, start);
const st = () => c.evaluate(`self.TM.select.state()`);
const undos = () => c.evaluate(`self.__beCupEditor.history()[0].length`);
// Looks straight down at a spot (world units), from high enough to see the plastic blocks whole.
const look = async (x, z, h = 90) => { await c.evaluate(`self.__beCupView([${x}, ${h}, ${z} + 0.01, ${x}, 0, ${z}])`); await c.sleep(500); };
const press = async (x, y) => {
  await c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none', buttons: 0 });
  await c.sleep(80);
  await c.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
  await c.sleep(60);
  await c.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
  await c.sleep(350);
};
// A click on a world point; dx moves it a few px so repeated clicks are not taken as a double click.
const clickAt = async (x, y, z, dx = 0) => { const [px, py] = await c.evaluate(`self.TM.select.screen(${x}, ${y}, ${z})`); await press(px + dx, py); };
const KEYS = { Delete: 46, PageUp: 33, PageDown: 34, ArrowRight: 39, ArrowLeft: 37, Escape: 27, KeyR: 82, KeyG: 71, KeyZ: 90, KeyC: 67 };
const key = async (code, mods = 0) => {
  const k = { type: 'keyDown', code, key: code.replace(/^Key/, '').toLowerCase(), modifiers: mods, windowsVirtualKeyCode: KEYS[code] };
  await c.send('Input.dispatchKeyEvent', k);
  await c.send('Input.dispatchKeyEvent', { ...k, type: 'keyUp' });
  await c.sleep(300);
};
const SHIFT = 8, CTRL = 2;

// The tool button.
const btn = await c.evaluate(`(()=>{const r=document.querySelector('.be-select-tool').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()`);
await press(...btn);
check('Select tool on, nothing in hand', (await st()).on && null === (await c.evaluate(`self.__beCupHand()`)));

// Crossed straights: one, then the other, then the first again.
await look(0, 40);
await clickAt(0, 0.5, 40);
const a1 = await st();
check('click picks a block of the crossing', a1.sel?.id == 0 && a1.sel.z == 8 && a1.cands.length == 2, a1.cands);
await clickAt(0, 0.5, 40, 2);
const a2 = await st();
check('same spot again picks the other one', a2.sel && a2.sel.rotation != a1.sel.rotation, [a1.sel?.rotation, a2.sel?.rotation]);
await clickAt(0, 0.5, 40, 4);
check('and a third click goes back to the first', (await st()).sel?.rotation == a1.sel.rotation);
check('panel says 1 of 2', /1 of 2 here/.test(await c.evaluate(`document.querySelector('.be-sel-head span').textContent`)));

// Lone straight: a second click keeps it.
await look(40, 40);
await clickAt(40, 0.5, 40);
const b1 = await st();
check('lone block picked', b1.sel?.x == 8 && b1.cands.length == 1, b1.cands);
await clickAt(40, 0.5, 40, 3);
check('second click keeps the lone block', (await st()).sel?.x == 8);
await clickAt(40, 0, 75);
check('click on the ground clears the selection', null == (await st()).sel && (await c.evaluate(`document.querySelector('.be-sel').hidden`)));

// Plastic straight and speed bump z-fighting, with a small block inside the straight's tile.
const ix = (20 + setup.inner[0]) * 5 + 2.5, iz = setup.inner[2] * 5 + 2.5; // the middle of its tile
await look(ix, iz, 60);
await clickAt(ix, 2, iz);
const p1 = await st();
const ids = p1.cands.map((o) => o.id).sort();
check('z-fighting blocks and the hidden one are all candidates', ids.join() == '1000,1007,4586', p1.cands);
const seen = new Set([p1.sel?.id]);
for (let i = 1; i <= 3; i++) { await clickAt(ix, 2, iz, i * 2); seen.add((await st()).sel?.id); }
check('clicking on reaches every block there', seen.size == 3, [...seen]);

// Edits on the lone straight.
await look(40, 40);
await clickAt(40, 0.5, 40);
const u0 = await undos();
await key('KeyR');
let s = (await st()).sel;
check('R turns it', s?.rotation == 1 && (await undos()) == u0 + 1, s);
await key('ArrowRight', SHIFT);
s = (await st()).sel;
check('Shift+Right moves it one grid step', s && Math.abs(s.x - 8) + Math.abs(s.z - 8) == 4 && s.rotation == 1, s);
await key('PageUp', SHIFT);
check('Shift+PageUp lifts it', (await st()).sel?.y == 1);
await key('PageDown', SHIFT);
await key('PageDown', SHIFT);
check('it stops at the ground', (await st()).sel?.y == 0 && /below the ground/.test(await c.evaluate(`document.querySelector('.be-sel-msg').textContent`)));
const sw = await c.evaluate(`(()=>{const b=[...document.querySelectorAll('.be-sel-colors .button')][2];if(!b)return null;const r=b.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()`);
check('colour choices shown', !!sw);
sw && (await press(...sw));
s = (await st()).sel;
check('colour button recolours it', s && s.color != 0, s);
const n = (await parts()).length;
await key('Delete');
check('Delete removes it and clears the selection', (await parts()).length == n - 1 && null == (await st()).sel);
const edits = (await undos()) - u0;
check('each edit is one undo step, the refused one none', edits == 6, edits);
for (let i = 0; i < edits; i++) await key('KeyZ', CTRL);
check('undo brings the track back as it was', (await parts()).join('|') == start.join('|'));

// Escape clears a selection without the exit prompt.
await clickAt(40, 0.5, 40);
await key('Escape');
const dialog = await c.evaluate(`[...document.querySelectorAll('button')].some(b=>b.offsetParent&&/^(Confirm|Cancel)$/.test(b.innerText.trim()))`);
check('Escape clears the selection only', null == (await st()).sel && (await st()).on && !dialog);

// Pick: the same block in hand with its turn and colour, and the tool off.
await clickAt(0, 0.5, 40);
const pk = (await st()).sel;
await key('KeyG');
await c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 640, y: 420, button: 'none', buttons: 0 }); await c.sleep(300);
const hand = await c.evaluate(`self.__beCupHand()`);
check('G takes it in hand and leaves Select', !(await st()).on && hand?.[0] == pk.id && hand[4] == pk.rotation, hand);
check('Select button no longer lit', !(await c.evaluate(`document.querySelector('.be-select-tool').classList.contains('selected')`)));

// Copy mode takes over from Select.
await press(...btn);
await key('KeyC', CTRL);
await c.sleep(200);
check('Ctrl+C leaves Select', !(await st()).on);
await key('Escape');

await c.shot(T + 'select.png');
const errs = c.logs.filter((l) => /EXC|error/i.test(l) && !/Failed to connect|NETFAIL|favicon/.test(l)).slice(0, 8);
check('no errors', errs.length == 0, errs);
console.log(fails.length ? fails.length + ' failed' : 'all passed', ' shot:', T + 'select.png');
await c.close();
process.exit(fails.length ? 1 : 0);
