// Checkpoint colours and checkpoint numbers while driving. Each pair of ground and banner has one id, is written in a BE1
// code, reads back the same and is drawn with that ground and banner in every environment; the ids from before (0 to 3,
// 48 to 55) mean what they did. The block menu and the Select tool have a Ground and a Banner row, and neither changes the
// other; a block placed with a pair picked keeps it; the Select tool recolours a whole joined checkpoint in one undo step;
// plain mode offers no banner colours; a Test loads the track (the physics worker knows the colours), counts a checkpoint
// with a pair driven through, and shows a number in every checkpoint while the setting is on.
// node tools/test/server.js 8141 & node tools/test/cp_colors.mjs   (TMPORT: the site's port, CDPPORT: Chrome's)
// NSWS=<Not So Weekly Shorts' folder>: also checks that its table (mod/nsws_checkpoints.js) is the same.
import fs from 'node:fs';
import vm from 'node:vm';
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

// ---- The ids ----
const NEW = Array.from({ length: 24 }, (_, i) => 56 + i),
  ALL = [0, 1, 2, 3, ...Array.from({ length: 32 }, (_, i) => 48 + i)];
const ids = await c.evaluate(`(()=>{const T=self.TM,out=[];for(const g of [0,1,2,3])for(const b of [0,...T.CP_COLORS.map(c=>c.id)]){const id=T.cpPair(g,b);out.push([g,b,id,T.cpGround(id),T.cpBanner(id),T.isCpColor(id)]);}return out})()`);
check('36 pairs, one id each, and back', ids.length == 36 && ids.map((r) => r[2]).sort((a, b) => a - b).join() == ALL.join() && ids.every(([g, b, id, g2, b2, is]) => g == g2 && b == b2 && is == !!b));
check('the ids are 56 + (g - 1) * 8 + k', ids.every(([g, b, id]) => id == (!b ? g : !g ? b : 56 + (g - 1) * 8 + (b - 48))));
check('no colour of the game among them', !(await c.evaluate(`Object.values(__req(2498).A).some(v=>v>=48)`)) && !(await c.evaluate(`self.TM.isCpColor(47)||self.TM.isCpColor(80)`)));
if (process.env.NSWS) {
  const ctx = {};
  ctx.self = ctx;
  vm.runInNewContext(fs.readFileSync(process.env.NSWS + '/mod/nsws_checkpoints.js', 'utf8'), ctx);
  const N = ctx.__nswsCp,
    table = (fn) => JSON.stringify(Array.from({ length: 256 }, (_, i) => [1, 2, 3].map((e) => fn(i, e)))),
    be = await c.evaluate(`JSON.stringify([self.TM.CP_COLORS,Array.from({length:256},(_,i)=>[1,2,3].map(e=>[self.TM.isCpColor(i),self.TM.cpBanner(i),self.TM.cpGround(i),self.TM.cpSlot(i,e)])),self.TM.cpSlots([1,2,3].map(id=>({id,colors:{Deck:'#'+id}})),true)])`);
  check('Not So Weekly Shorts has the same table', table((i) => i) && JSON.stringify([N.CP_COLORS, Array.from({ length: 256 }, (_, i) => [1, 2, 3].map((e) => [N.isCpColor(i), N.cpBanner(i), N.cpGround(i), N.cpSlot(i, e)])), N.cpSlots([1, 2, 3].map((id) => ({ id, colors: { Deck: '#' + id } })), true)]) == be);
}
// Every pair on two kinds of checkpoint, in each environment: written, read back, put in the editor's scene, and the
// colours of the mesh it is drawn with are those of its ground (of the environment, if it follows that) and its banner.
const every = await c.evaluate(`(()=>{const req=__req,P=req(494).A,TD=req(9117).A,Sun=req(7929).A,T=self.TM,out=[];
  const ids=${JSON.stringify(ALL)},kinds=[P.Checkpoint,P.PlasticCheckpointRoad],scene=self.__beCupEditor.scene(),was=scene.getTrackData();
  const looks=(p,c)=>{const g=p.colors.get(c).geometry.attributes.color,s=new Set();for(let i=0;i<g.count;i++)s.add([g.getX(i),g.getY(i),g.getZ(i)].map(v=>v.toFixed(3)).join());return s};
  for(const env of [0,1,2]){
    const t=new TD(env,new Sun(0));t.addPart(0,0,0,P.Start,0,0,0,null,0);
    const want=[];ids.forEach((c,i)=>kinds.forEach((k,j)=>{t.addPart(8+i*8,0,-8-j*8,k,0,0,c,i,null);want.push([8+i*8,-8-j*8,k,c].join())}));
    const code=t.toExportString({name:'pairs',author:'tester',lastModified:null}),r=req(9117).A.fromExportString(code),got=[];
    r.trackData.forEachPart((x,y,z,id,rot,ax,col,cp)=>cp!=null&&got.push([x,z,id,col].join()));
    scene.loadTrackData(r.trackData);scene.refreshMeshes();
    const placed=scene.__bePlaced().filter(p=>p.checkpointOrder!=null),e=scene.environment+1;
    // How many of the parts are drawn (their flat shadows left out), and with which colours.
    let bad=[];
    for(const p of placed){const c=p.color,s=T.cpSlot(c||e,e),g=T.cpGround(c)||e,l=looks(p.trackPartData,s),plain=looks(p.trackPartData,g);
      const fresh=[...l].filter(v=>!plain.has(v)).length,kept=[...plain].filter(v=>l.has(v)).length;
      // A coloured banner brings its own colour in and takes the yellow away; all else is the ground's.
      if(T.cpBanner(c)?!(fresh==1&&kept==plain.size-1||fresh==1&&kept==plain.size):fresh||kept!=plain.size)bad.push([c,fresh,kept,plain.size]);}
    let drawn=0;const ms=new Set();scene.__beCpKit().scene.traverse(o=>{if(o.isInstancedMesh&&o.visible)for(const p of kinds)for(const c of ids){const m=self.__beCupEditor.types().getPart(p).colors.get(T.cpSlot(c||e,e));if(m&&o.geometry===m.geometry&&o.material===m.material&&!ms.has(o)){ms.add(o);drawn+=o.count}}});
    out.push({env:scene.environment,be1:code.startsWith('PolyTrackBE1'),same:got.sort().join('|')==want.sort().join('|'),placed:placed.length,drawn,bad:bad.slice(0,4)});
  }
  scene.loadTrackData(was);scene.refreshMeshes();return out;})()`);
for (const r of every) check('all 36 pairs on 2 checkpoints, environment ' + r.env + ': BE1, read back, drawn right', r.be1 && r.same && r.placed == 72 && r.drawn == 72 && !r.bad.length, r);
const alone = await c.evaluate(`(()=>{const req=__req,P=req(494).A,TD=req(9117).A,Sun=req(7929).A;return ${JSON.stringify(ALL)}.map(c=>{const t=new TD(0,new Sun(0));t.addPart(0,0,0,P.Start,0,0,0,null,0);t.addPart(0,0,-8,P.Checkpoint,0,0,c,0,null);return t.toExportString({name:'x',author:null,lastModified:null}).slice(0,12)})})()`);
check('each pair alone makes a BE1 code, the four yellow ones do not', alone.every((s, i) => (i < 4 ? s.startsWith('PolyTrack2') : s == 'PolyTrackBE1')));

await c.clickText('Load'); await c.sleep(1200); await c.clickText('Import'); await c.sleep(1000);
await c.evaluate(`(()=>{const a=[...document.querySelectorAll('textarea')].find(x=>x.offsetParent);const s=Object.getOwnPropertyDescriptor(a.constructor.prototype,'value').set;s.call(a,${JSON.stringify(code)});a.dispatchEvent(new Event('input',{bubbles:true}));})()`);
await c.sleep(400); await c.clickText('Import'); await c.sleep(1500); await c.clickText('Overwrite'); await c.sleep(4000);

const parts = () => c.evaluate(`self.__beCupEditor.scene().__bePlaced().map(p=>({id:p.trackPartData.configuration.id,x:p.x,y:p.y,z:p.z,c:p.color,o:p.checkpointOrder}))`);
let ps = await parts();
check('the editor has the colours', ps.filter((p) => p.c == 48).length == 2 && ps.some((p) => p.c == 50 && p.x == 16) && ps.some((p) => p.c == 55), ps);

// The block menu's rows for the stock checkpoint: Default and the three environments, yellow and the eight colours.
const panel = await c.evaluate(`(()=>{const P=__req(494).A;const e=self.__beCupEditor;
  const b=[...document.querySelectorAll('button')].find(b=>b.getAttribute('aria-label')=='Road: Checkpoint'||b.title=='Road: Checkpoint');
  const cat=[...document.querySelectorAll('button')].find(b=>b.offsetParent&&b.innerText.trim()=='Road');
  return [!!b,!!cat];})()`);
await c.evaluate(`[...document.querySelectorAll('button')].find(b=>b.offsetParent&&b.innerText.trim()=='Road')?.click()`);
await c.sleep(800);
await c.evaluate(`[...document.querySelectorAll('button')].find(b=>b.getAttribute('aria-label')=='Road: Checkpoint'||b.title=='Road: Checkpoint')?.click()`);
await c.sleep(1200);
const GROUND = 'Default,Summer,Winter,Desert', BANNER = 'Yellow,Blue,Cyan,Green,Lime,Orange,Purple,Pink,White';
const MENU = `[...document.querySelectorAll('.color-panel')].find(p=>!p.classList.contains('hidden'))`, SELECT = `document.querySelector('.be-sel-colors')`;
const rows = (box) => c.evaluate(`(()=>{const p=${box};return p?[...p.querySelectorAll('.be-cp-row')].filter(r=>r.offsetParent).map(r=>{const b=[...r.querySelectorAll('button')].filter(b=>b.offsetParent);return {name:r.firstChild.textContent,all:b.map(b=>b.title).join(),on:b.filter(b=>b.classList.contains('selected')).map(b=>b.title).join(),off:b.filter(b=>b.disabled).length}}):null})()`);
const tap = (box, row, title) => c.evaluate(`(()=>{const r=[...${box}.querySelectorAll('.be-cp-row')].find(r=>r.firstChild.textContent==${JSON.stringify(row)});r.querySelector('button[title=${JSON.stringify(title)}]').click()})()`);
let rw = await rows(MENU);
check('block menu: a Ground and a Banner row', rw?.length == 2 && rw[0].name == 'Ground' && rw[0].all == GROUND && rw[1].name == 'Banner' && rw[1].all == BANNER && rw[0].on == 'Default' && rw[1].on == 'Yellow', { panel, rw });
// Every button shows the block itself: nine different banners, and Default as the ground of the map, also after it changes.
const pics = () => c.evaluate(`(()=>{const p=${MENU};return [...p.querySelectorAll('.be-cp-row')].map(r=>[...r.querySelectorAll('img')].map(i=>i.naturalWidth>9?i.src:''))})()`);
const look1 = async (g) => { await c.sleep(1500); const [a, b] = await pics(); return a.every(Boolean) && b.every(Boolean) && new Set(b).size == 9 && a[0] == a[g] && new Set(a).size == 3 && b[0] == a[0]; };
const toEnv = async (n) => { await c.clickText('cp colours'); await c.sleep(400); await c.clickText(n); await c.sleep(300); await c.clickText('Close'); };
let real = [await look1(1)];
for (const [n, g] of [['Winter', 2], ['Desert', 3], ['Summer', 1]]) { await toEnv(n); real.push(await look1(g)); }
check('its buttons show the block, on the ground of the map', real.every(Boolean), real);
// Each row on its own: every banner on Winter, then every ground under the last banner.
let apart = true;
await tap(MENU, 'Ground', 'Winter');
for (const b of BANNER.split(',')) { await tap(MENU, 'Banner', b); rw = await rows(MENU); apart &&= rw[0].on == 'Winter' && rw[1].on == b; }
for (const g of GROUND.split(',')) { await tap(MENU, 'Ground', g); rw = await rows(MENU); apart &&= rw[0].on == g && rw[1].on == 'White'; }
check('block menu: neither row changes the other', apart, rw);
await c.shot(T + 'cpcolors_menu.png');
// A block that also has the Block colours: a third row, which goes with the yellow banner only.
const plastic = await c.evaluate(`__req(494).A.PlasticCheckpointRoad`);
await c.evaluate(`self.__beCupEditor.choose(${plastic})`); await c.sleep(600);
rw = await rows(MENU);
check('plastic: the pair comes along, no Block colour under a white banner', rw.length == 3 && rw[0].on == 'Desert' && rw[1].on == 'White' && rw[2].name == 'Block color' && rw[2].off == 9, rw);
await tap(MENU, 'Banner', 'Yellow'); await tap(MENU, 'Block color', 'Red');
rw = await rows(MENU);
check('plastic in red: only the yellow banner', rw[0].on == '' && rw[1].on == 'Yellow' && rw[1].off == 8 && rw[2].on == 'Red', rw);
await tap(MENU, 'Ground', 'Default');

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
await c.evaluate(`self.__beCupEditor.select.take({id:${stock},x:0,y:0,z:0,rotation:0,rotationAxis:0,color:73,checkpointOrder:null,startOrder:null})`);
await c.sleep(500);
rw = await rows(MENU);
check('a block picked up brings its pair', rw[0].on == 'Desert' && rw[1].on == 'Cyan', rw);
// (A clone shares its geometry: the see-through block is drawn with the pair's own mesh, in its colours.)
const ghost = await c.evaluate(`(()=>{const g=self.__beCupEditor.types().getPart(${stock}).colors.get(self.TM.cpSlot(73,1)).geometry;let n=0;self.__beCupEditor.scene().__beCpKit().scene.traverse(o=>{o.geometry===g&&o.material.transparent&&o.material.vertexColors&&n++});return n})()`);
check('the see-through block in hand shows the pair', ghost == 1, ghost);
const before = (await parts()).length;
await look(100, -120);
await clickAt(100, 0, -120);
await c.sleep(400);
ps = await parts();
const added = ps.slice(before);
check('placed a cyan checkpoint on desert ground', added.length == 1 && added[0].c == 73, added);

// The Select tool: picking a colour on one piece of the joined pair recolours both, one undo step.
const undos = () => c.evaluate(`self.__beCupEditor.history()[0].length`);
const btn = await c.evaluate(`(()=>{const r=document.querySelector('.be-select-tool').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()`);
await press(...btn);
await look(10, -40);
await clickAt(0, 0.3, -36);
const st = await c.evaluate(`self.TM.select.state()`);
check('selected a piece of the pair', st.sel?.x == 0 && st.sel?.z == -8, st.sel);
rw = await rows(SELECT);
check('Select tool: the same rows, blue on the map\'s ground', rw[0].all == GROUND && rw[0].on == 'Default' && rw[1].all == BANNER && rw[1].on == 'Blue', rw);
const u0 = await undos();
await tap(SELECT, 'Banner', 'Pink');
await c.sleep(600);
ps = await parts();
check('both pieces pink', ps.filter((p) => p.c == 54 && p.o == 1).length == 2 && !ps.some((p) => p.c == 48), ps.filter((p) => p.o == 1));
check('one undo step', (await undos()) - u0 == 1, (await undos()) - u0);
check('still selected', (await c.evaluate(`self.TM.select.state()`)).sel?.x == 0);
await tap(SELECT, 'Ground', 'Winter'); await c.sleep(600);
ps = await parts();
rw = await rows(SELECT);
check('new ground: both pieces pink on winter ground, one more undo step', ps.filter((p) => p.c == 70 && p.o == 1).length == 2 && rw[0].on == 'Winter' && rw[1].on == 'Pink' && (await undos()) - u0 == 2, { rw, two: ps.filter((p) => p.o == 1) });
await c.shot(T + 'cpcolors_select.png');
await tap(SELECT, 'Banner', 'Yellow'); await c.sleep(600);
ps = await parts();
check('yellow again: the ground stays', ps.filter((p) => p.c == 2 && p.o == 1).length == 2);
const key = async (code, k, mod = 2) => { for (const type of ['keyDown', 'keyUp']) await c.send('Input.dispatchKeyEvent', { type, code, key: k, modifiers: mod, windowsVirtualKeyCode: k.toUpperCase().charCodeAt(0) }); await c.sleep(600); };
await key('KeyZ', 'z');
ps = await parts();
check('undo: both pink on winter ground', ps.filter((p) => p.c == 70 && p.o == 1).length == 2, ps.filter((p) => p.o == 1));
await key('KeyZ', 'z');
ps = await parts();
check('undo: both pink on the map\'s ground', ps.filter((p) => p.c == 54 && p.o == 1).length == 2, ps.filter((p) => p.o == 1));
await c.evaluate(`self.TM.select.state()`);
await clickAt(0, 0.3, -36); await tap(SELECT, 'Ground', 'Summer'); await c.sleep(600);
await c.evaluate(`[...document.querySelectorAll('.be-sel .button')].find(b=>b.textContent.trim()=='Taller').click()`); await c.sleep(600);
ps = await parts();
check('Taller: the new pieces have the pair', ps.filter((p) => p.c == 62 && p.o == 1).length == 4, ps.filter((p) => p.o == 1));
await key('KeyZ', 'z');
// Plain mode: no banner colours, but a block that has one keeps it.
await look(80, -40); await clickAt(82, 0.3, -36);
rw = await rows(SELECT);
check('selected the green one', rw[1]?.on == 'Green', rw);
await c.evaluate(`self.TM.ui.setPlain(true)`); await c.sleep(500);
// (Plain mode puts the stock straight in hand if a new block was there: the tool again.)
await press(...btn); await look(80, -40); await clickAt(82, 0.3, -36);
rw = await rows(SELECT);
check('plain mode, Select tool: only its own banner and yellow', rw[0]?.all == GROUND && rw[1]?.all == 'Yellow,Green', rw);
await c.evaluate(`self.__beCupEditor.select.take({id:${stock},x:0,y:0,z:0,rotation:0,rotationAxis:0,color:0,checkpointOrder:null,startOrder:null})`); await c.sleep(500);
rw = await rows(MENU);
check('plain mode, block menu: the ground only', rw.length == 1 && rw[0].all == GROUND, rw);
await c.evaluate(`self.TM.ui.setPlain(false)`); await c.sleep(400);
check('plain mode off: the banners are back', (await rows(MENU)).length == 2);
await c.evaluate(`self.__beCupEditor.select.take({id:${stock},x:0,y:0,z:0,rotation:0,rotationAxis:0,color:66,checkpointOrder:null,startOrder:null})`);
await c.evaluate(`self.TM.ui.setPlain(true)`); await c.sleep(400);
await c.evaluate(`self.TM.ui.setPlain(false)`); await c.sleep(400);
rw = await rows(MENU);
check('plain mode takes the banner out of the hand, not the ground', rw[0].on == 'Winter' && rw[1].on == 'Yellow', rw);
await look(40, -40, 40);
await c.shot(T + 'cpcolors_editor.png');
// Cut and paste of the cyan one on desert ground, with the keys.
await look(100, -120);
const near = async (x, y, z) => { const [px, py] = await c.evaluate(`self.TM.select.screen(${x}, ${y}, ${z})`); return [px, py]; };
await c.evaluate(`document.activeElement?.blur()`);
await key('KeyX', 'x');
for (const p of [[88, -132], [112, -108]]) await press(...(await near(p[0], 0, p[1])));
await c.sleep(500);
const gone = (await parts()).filter((p) => p.c == 73).length;
await key('KeyV', 'v');
await press(...(await near(130, 0, -120)));
await c.sleep(500);
const pasted = (await parts()).filter((p) => p.c == 73);
check('cut and paste keep the pair', gone == 0 && pasted.length == 1 && pasted[0].x != 20, { gone, pasted });
await key('Escape', 'Escape', 0);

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

// A Test drives through a purple banner on winter ground and an orange one on desert ground: both count, and the finish.
await c.evaluate(`(()=>{const h=self.TM.hud,o=h.state;self.__cpRun={cp:0,fin:null};h.state=function(car,s){if(s){__cpRun.cp=Math.max(__cpRun.cp,s.nextCheckpointIndex??0);__cpRun.fin??=s.finishFrames?.numberOfFrames??s.finishFrames??null}return o.apply(this,arguments)};
  const req=__req,P=req(494).A,TD=req(9117).A,Sun=req(7929).A,t=new TD(0,new Sun(0));
  t.addPart(0,0,0,P.Start,0,0,0,null,0);t.addPart(0,0,-4,P.Straight,0,0,0,null,null);t.addPart(0,0,-8,P.Checkpoint,0,0,69,0,null);
  t.addPart(0,0,-12,P.Straight,0,0,0,null,null);t.addPart(0,0,-16,P.PlasticCheckpointRoad,0,0,76,1,null);t.addPart(0,0,-20,P.Straight,0,0,0,null,null);t.addPart(0,0,-24,P.Finish,0,0,0,null,null);
  const sc=self.__beCupEditor.scene();sc.loadTrackData(t);sc.refreshMeshes();return 1})()`);
await c.sleep(1000);
await c.clickText('Test'); await c.sleep(3500);
const up = (type) => c.send('Input.dispatchKeyEvent', { type, code: 'ArrowUp', key: 'ArrowUp', windowsVirtualKeyCode: 38 });
await up('keyDown'); await c.sleep(700);
await c.shot(T + 'cpcolors_drive.png');
await c.sleep(6000); await up('keyUp');
const run = await c.evaluate(`__cpRun`);
check('a Test drives through two pairs: both count, and the finish', run.cp >= 2 && run.fin != null, run);

console.log(c.logs.filter((l) => !/Failed to connect|NETFAIL/.test(l)).slice(0, 10));
console.log(fails.length ? 'FAILED: ' + fails.join(', ') : 'all passed');
await c.close();
process.exit(fails.length ? 1 : 0);
