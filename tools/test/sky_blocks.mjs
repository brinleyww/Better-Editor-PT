// The Sky tab of Scenery: the clouds, the balloon and the airship. How they look in each colour slot asked for, then the
// menu (tab, sections, pictures, search, a real click to pick each block and one to place it), a save, a page reload,
// the track read back from Custom tracks, and its export code.
// node tools/test/sky_blocks.mjs [slot ...]   (slots: 1 summer, 2 winter, 3 desert, 32-40 customs; GPU=1; TMPORT)
// Screenshots: bept-sky_<slot>_<n>.png, bept-sky_menu.png and bept-sky_placed.png in the temp folder.
import { openEditor, T } from './lib.mjs';

const slots = process.argv.slice(2).map(Number);
if (!slots.length) slots.push(1);
const c = await openEditor(+(process.env.CDPPORT || 9397), 1500, 900);
const hook = () => c.evaluate(`(()=>{window.webpackChunk.push([[Symbol()],{},r=>window.__req=r]);return 1})()`);
await hook();
await c.waitFor(`!!self.__beCupEditor && !!self.TM.select && !!self.TM.ui.setEditor`, 60000);
await c.sleep(1500);
const fails = [];
const check = (name, ok, info) => { console.log((ok ? 'ok   ' : 'FAIL ') + name + (info === undefined ? '' : ' ' + JSON.stringify(info))); if (!ok) fails.push(name); };
const press = async (x, y) => {
  await c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none', buttons: 0 });
  await c.sleep(150);
  await c.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
  await c.sleep(80);
  await c.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
  await c.sleep(400);
};
const panel = `[...document.querySelectorAll('.part-panel.tm')].find(p=>!p.classList.contains('hidden'))`;
const clickEl = async (expr) => {
  const r = await c.evaluate(`(()=>{const e=${expr};if(!e)return null;e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()`);
  if (!r) return false;
  await press(...r);
  return true;
};
const placed = () => c.evaluate(`(()=>{const o=[];self.__beCupEditor.scene().getTrackData().forEachPart((x,y,z,id,rot,axis,color)=>o.push([id,x,y,z,rot,axis,color].join()));return o.sort()})()`);
const load = async (code) => {
  await c.clickText('Load');
  await c.sleep(1200);
  if (await c.clickText('Confirm')) await c.sleep(1000); // the track on screen has changes
  await c.clickText('Import');
  await c.sleep(1000);
  await c.evaluate(`(()=>{const a=[...document.querySelectorAll('textarea')].find(x=>x.offsetParent);const s=Object.getOwnPropertyDescriptor(a.constructor.prototype,'value').set;s.call(a,${JSON.stringify(code)});a.dispatchEvent(new Event('input',{bubbles:true}));return 1})()`);
  await c.sleep(400);
  await c.clickText('Import');
  await c.sleep(1500);
  await c.clickText('Overwrite');
  await c.sleep(4000);
};
const parts = await c.evaluate(`self.TM.data.parts.filter(p=>p.t=='Sky').map(p=>({n:p.n,i:p.i,l:p.l,s:p.s,solid:!!p.ph,tiles:p.c.length,b:p.b}))`);
check('blocks in the table', parts.length == 7, parts.map((p) => p.i + ' ' + p.n));
check('clouds are drawn only, the balloon and the airship are solid', parts.every((p) => p.solid == (p.s == 'Aircraft')));

// ---- how they look ----------------------------------------------------------------------------------------------
const make = (list) => c.evaluate(`(()=>{const req=__req,TD=req(9117).A,Sun=req(7929).A,P=req(494).A,t=new TD(0,new Sun(0));
  t.addPart(-60,0,60,P.Start,0,0,0,null,0);${JSON.stringify(list)}.forEach(([id,x,y,z,r,k])=>t.addPart(x,y,z,id,r,0,k,null,null));
  return t.toExportString({name:'Sky blocks',author:'tester',lastModified:null})})()`);
for (const slot of slots) {
  await load(await make(parts.map((p, i) => [p.i, i * 40, p.s == 'Clouds' ? 6 : 2, 0, 0, slot])));
  for (const [i, p] of parts.entries()) {
    const w = Math.max(p.b[1][0] - p.b[0][0], p.b[1][2] - p.b[0][2], p.b[1][1] * 1.4),
      x = i * 200,
      y = (p.s == 'Clouds' ? 30 : 10) + p.b[1][1] / 2;
    await c.evaluate(`self.__beCupView(${JSON.stringify([x + w * 0.35, y + w * 0.12, w * 0.95, x, y, 0])})`);
    await c.sleep(1300);
    await c.shot(T + 'sky_' + slot + '_' + i + '.png');
  }
}

// ---- the menu ---------------------------------------------------------------------------------------------------
await load(await make([]));
const before = await placed();
check('Scenery category', await clickEl(`[...document.querySelectorAll('.category-panel > button')].find(b=>b.querySelector('.tm-cat-label')?.textContent=='Scenery')`));
await c.sleep(800);
check('Sky tab', await clickEl(`[...${panel}.querySelectorAll('.tm-tabs button')].find(b=>b.textContent=='Sky')`));
await c.sleep(3000);
const menu = await c.evaluate(`(()=>{const p=${panel},b=[...p.querySelectorAll('.tm-grid button')].filter(b=>b.offsetParent&&b.__tm&&!b.__tm.dice);
  return {ids:b.map(b=>+b.dataset.tm),titles:b.map(b=>b.title),pictures:b.filter(b=>b.querySelector('img')?.naturalWidth>0).length,headings:[...p.querySelectorAll('.tm-heading')].filter(h=>h.offsetParent).map(h=>h.textContent)}})()`);
check('every block is in the tab', parts.every((p) => menu.ids.includes(p.i)) && menu.ids.length == parts.length, menu.titles);
check('each with its picture', menu.pictures == parts.length, menu.pictures);
check('sections', ['Clouds', 'Aircraft'].every((h) => menu.headings.includes(h)), menu.headings);
await c.shot(T + 'sky_menu.png');
for (const [i, p] of parts.entries()) {
  const z = i * 200;
  await clickEl(`${panel}.querySelector('.tm-grid button[data-tm="${p.i}"]')`);
  await c.evaluate(`self.__beCupView(${JSON.stringify([60, 170, z + 260, 0, 0, z])})`);
  await c.sleep(900);
  await press(...(await c.evaluate(`self.TM.select.screen(0, 0, ${z})`)));
}
const after = await placed(),
  own = after.filter((k) => !before.includes(k));
check('each picked and placed by hand', parts.every((p) => own.filter((k) => k.startsWith(p.i + ',')).length == 1) && own.length == parts.length, own);
await c.evaluate(`self.__beCupView([-900, 520, 1500, 0, 40, 560])`);
await c.sleep(1500);
await c.shot(T + 'sky_placed.png');
await c.evaluate(`(()=>{const s=${panel}.querySelector('.tm-search');s.value='cloud';s.dispatchEvent(new Event('input',{bubbles:true}));return 1})()`);
await c.sleep(600);
const found = await c.evaluate(`[...${panel}.querySelectorAll('.tm-grid button')].filter(b=>b.offsetParent&&b.__tm&&!b.__tm.dice).map(b=>+b.dataset.tm)`);
check('search "cloud"', parts.filter((p) => p.s == 'Clouds').every((p) => found.includes(p.i)), found);

// ---- export code, save, reload ------------------------------------------------------------------------------------
const code = await c.evaluate(`self.__beCupEditor.scene().getTrackData().toExportString({name:'Sky blocks',author:'tester',lastModified:null})`);
await load(await make([]));
await load(code);
check('the export code brings them back', JSON.stringify(await placed()) == JSON.stringify(after), code.length + ' characters');
await c.clickText('Save'); // the track has its name already
await c.sleep(1500);
await c.clickText('Confirm');
await c.sleep(1500);
await c.send('Page.navigate', { url: 'http://127.0.0.1:' + (process.env.TMPORT || 8123) + '/Better-Editor-PT/' });
await c.sleep(3000);
await c.waitFor(`[...document.querySelectorAll('button')].some(b=>b.innerText.trim()=='Editor'&&b.offsetParent)`, 90000);
await c.sleep(1000);
await c.clickText('Editor');
await c.waitFor(`[...document.querySelectorAll('button')].some(b=>b.innerText.trim()=='Load'&&b.offsetParent)`, 60000);
await c.sleep(3000);
await c.clickText('Load');
await c.sleep(1200);
await c.clickText('Custom tracks');
await c.sleep(1200);
const opened = await c.evaluate(`(()=>{const b=[...document.querySelectorAll('button')].find(b=>b.offsetParent&&b.innerText.trim().startsWith('Sky blocks'));if(b)b.click();return !!b})()`);
await c.sleep(1500);
await c.clickText('Load');
await c.sleep(600);
await c.clickText('Edit');
await c.sleep(4000);
check('saved, and there after a reload', opened && JSON.stringify(await placed()) == JSON.stringify(after), opened);

console.log('errors', c.logs.filter((l) => !/Failed to connect|NETFAIL/.test(l)).slice(0, 10));
console.log(fails.length ? 'FAILED: ' + fails.join(', ') : 'all ok', '- screenshots in', T + 'sky_*');
await c.close();
process.exit(fails.length ? 1 : 0);
