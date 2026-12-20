// The Festive (limited) scenery blocks: every block three a shot in each colour slot asked for, and at night with
// `night`, then the menu's Festive tab with its LIMITED tags (real clicks: pick one, place it).
// node tools/test/festive.mjs [slot | night ...]   (slots: 1 summer, 2 winter, 3 desert, 32-40 customs; GPU=1; TMPORT)
// Screenshots: bept-festive_menu.png and bept-festive_<slot|night>_<n>.png in the temp folder.
import { openEditor, T } from './lib.mjs';

const runs = process.argv.slice(2);
if (!runs.length) runs.push('1');
const c = await openEditor(+(process.env.CDPPORT || 9398), 1500, 900);
await c.evaluate(`(()=>{window.webpackChunk.push([[Symbol()],{},r=>window.__req=r]);return 1})()`);
await c.waitFor(`!!self.__beCupEditor && !!self.TM.select && !!self.TM.ui.setEditor`, 60000);
await c.sleep(1500);
const fails = [];
const check = (name, ok, info) => { console.log((ok ? 'ok   ' : 'FAIL ') + name + (info === undefined ? '' : ' ' + JSON.stringify(info))); if (!ok) fails.push(name); };
const move = (x, y) => c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none', buttons: 0 });
const press = async (x, y) => {
  await move(x, y);
  await c.sleep(120);
  await c.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
  await c.sleep(80);
  await c.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
  await c.sleep(350);
};
const panel = `[...document.querySelectorAll('.part-panel.tm')].find(p=>!p.classList.contains('hidden'))`;
const clickEl = async (expr) => {
  const r = await c.evaluate(`(()=>{const e=${expr};if(!e)return null;e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()`);
  if (!r) return false;
  await press(...r);
  return true;
};
const parts = await c.evaluate(`self.TM.data.parts.filter(p=>p.lt).map(p=>({n:p.n,i:p.i,l:p.l,h:p.b[1][1],w:Math.max(p.b[1][0]-p.b[0][0],p.b[1][2]-p.b[0][2])}))`);
check('limited blocks in the table', parts.length >= 30, parts.length);

// ---- how they look ----------------------------------------------------------------------------------------------
const per = 3,
  gap = 9,
  step = 44; // tiles between blocks, and between groups
for (const run of runs) {
  const night = run == 'night',
    slot = night ? 1 : +run;
  const code = await c.evaluate(`(()=>{const req=__req,TD=req(9117).A,Sun=req(7929).A,P=req(494).A;
    const sun=${night ? 'Sun.fromDegrees(200)' : 'new Sun(0)'};${night ? 'sun.night=true;' : ''}
    const t=new TD(0,sun);
    t.addPart(-20,0,30,P.Start,0,0,0,null,0);
    ${JSON.stringify(parts.map((p) => p.i))}.forEach((id,i)=>t.addPart((i%${per})*${gap}+Math.floor(i/${per})*${step},0,0,id,0,0,${slot},null,null));
    return t.toExportString({name:'Festive',author:'tester',lastModified:null});})()`);
  if (process.env.CODE_OUT) (await import('node:fs')).writeFileSync(process.env.CODE_OUT + run + '.txt', code);
  await c.clickText('Load');
  await c.sleep(1200);
  await c.clickText('Import');
  await c.sleep(1000);
  await c.evaluate(`(()=>{const a=[...document.querySelectorAll('textarea')].find(x=>x.offsetParent);const s=Object.getOwnPropertyDescriptor(a.constructor.prototype,'value').set;s.call(a,${JSON.stringify(code)});a.dispatchEvent(new Event('input',{bubbles:true}));return 1})()`);
  await c.sleep(400);
  await c.clickText('Import');
  await c.sleep(1500);
  await c.clickText('Overwrite');
  await c.sleep(6000);
  for (let g = 0; g * per < parts.length; g++) {
    const group = parts.slice(g * per, g * per + per),
      H = Math.max(...group.map((p) => p.h)),
      cx = (g * step + ((group.length - 1) * gap) / 2) * 5 + 2.5,
      d = Math.max(62, H * 1.9, (group.length - 1) * gap * 5 * 0.95);
    // from the front (the blocks face -z), a little to one side and above
    await c.evaluate(`self.__beCupView(${JSON.stringify([cx + d * 0.3, H * 0.5 + d * 0.22, -d, cx, H * 0.45, 2])})`);
    await c.sleep(night ? 2200 : 1500);
    await c.shot(T + 'festive_' + run + '_' + g + '.png');
    // The trees: two lamps each (two of the lowest lights). The star and the other lights glow without being lamps.
    if (night && g == 0) check('a tree has two lamps', (await c.evaluate(`NightLights.count`)) == 2 * group.length, await c.evaluate(`NightLights.count`));
  }
  if (night) console.log('night', await c.evaluate(`JSON.stringify({glow:NightLights.glow,count:NightLights.count,drawn:NightLights.uniforms.nlCount.value})`));
}
// ---- the menu ---------------------------------------------------------------------------------------------------
check('Scenery category', await clickEl(`[...document.querySelectorAll('.category-panel > button')].find(b=>b.querySelector('.tm-cat-label')?.textContent=='Scenery')`));
await c.sleep(800);
const tab = `[...${panel}.querySelectorAll('.tm-tabs button')].find(b=>b.textContent=='Festive')`;
check('Festive tab', await clickEl(tab));
await c.sleep(2500);
const menu = await c.evaluate(`(()=>{const p=${panel},t=${tab};
  const shown=[...p.querySelectorAll('.tm-grid button')].filter(b=>b.offsetParent&&b.__tm&&!b.__tm.dice);
  const after=(e)=>getComputedStyle(e,'::after').content;
  return {tabTag:t.classList.contains('tm-limited')&&after(t),shown:shown.length,tagged:shown.filter(b=>b.dataset.tmLimited&&after(b)=='"LIMITED"').length,
    others:[...p.querySelectorAll('.tm-tabs button')].filter(b=>b!=t&&b.classList.contains('tm-limited')).length,
    headings:[...p.querySelectorAll('.tm-heading')].filter(h=>h.offsetParent).map(h=>h.textContent),title:shown[0]?.title}})()`);
check('the tab carries the tag', menu.tabTag == '"LIMITED"', menu.tabTag);
check('every Festive block is shown and tagged', menu.shown == parts.length && menu.tagged == parts.length, [menu.shown, menu.tagged]);
check('no other tab is tagged', menu.others == 0, menu.others);
check('sections', ['Christmas', 'Lights', 'Snow', 'New Year'].every((h) => menu.headings.includes(h)), menu.headings);
check('the name says limited', /, limited$/.test(menu.title ?? ''), menu.title);
await c.sleep(1500);
await c.shot(T + 'festive_menu.png');
// Pick the snowman and place it on the ground.
check('pick', await clickEl(`${panel}.querySelector('.tm-grid button[data-tm="${parts.find((p) => p.n == 'ScenerySnowman').i}"]')`));
await c.evaluate(`self.__beCupView([60, 70, 190, 0, 0, 70])`); // back from the last picture, the spot on the free screen
await c.sleep(1200);
const at = await c.evaluate(`self.TM.select.screen(0, 0, 70)`);
await press(at[0], at[1]);
const placed = await c.evaluate(`self.__beCupEditor.scene().__bePlaced().map(p=>p.trackPartData.configuration.id)`);
check('placed', placed.filter((id) => id == parts.find((p) => p.n == 'ScenerySnowman').i).length == 2, placed.length); // the one in the row and this one
// Search finds them by the tag.
await c.evaluate(`(()=>{const s=${panel}.querySelector('.tm-search');s.value='limited';s.dispatchEvent(new Event('input',{bubbles:true}));return 1})()`);
await c.sleep(600);
const found = await c.evaluate(`[...${panel}.querySelectorAll('.tm-grid button')].filter(b=>b.offsetParent&&b.__tm&&!b.__tm.dice).length`);
check('search "limited"', found == parts.length, found);

console.log('errors', c.logs.filter((l) => !/Failed to connect|NETFAIL/.test(l)).slice(0, 10));
console.log(fails.length ? 'FAILED: ' + fails.join(', ') : 'all ok', '- screenshots in', T + 'festive_*');
await c.close();
process.exit(fails.length ? 1 : 0);
