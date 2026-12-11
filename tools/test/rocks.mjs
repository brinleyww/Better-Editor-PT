// Scenery rocks in the editor, with real mouse clicks: the dice first in each Scenery section (a new random block after
// each one placed, one per tile while the mouse is held), the grass toggle (bare twins placed, thumbnails redrawn, the
// block in hand follows), the Select tool's Grass button, and the bare rocks through an export and import.
// node tools/test/server.js 8123 & node tools/test/rocks.mjs   (TMPORT: the site's port, CDPPORT: Chrome's)
// Screenshots: bept-rocks_*.png in the temp folder.
import { openEditor, T } from './lib.mjs';
const c = await openEditor(+(process.env.CDPPORT || 9393), 1280, 800);
await c.waitFor(`!!self.__beCupEditor && !!self.TM.select && !!self.TM.ui.setEditor`, 60000);
await c.sleep(1500);
const fails = [];
const check = (name, ok, info) => { console.log((ok ? 'ok   ' : 'FAIL ') + name + (info === undefined ? '' : ' ' + JSON.stringify(info))); if (!ok) fails.push(name); };
const move = (x, y, buttons = 0) => c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: buttons ? 'left' : 'none', buttons });
const press = async (x, y) => {
  await move(x, y);
  await c.sleep(120);
  await c.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
  await c.sleep(80);
  await c.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
  await c.sleep(350);
};
const screen = async (x, y, z) => {
  const r = await c.evaluate(`self.TM.select.screen(${x}, ${y}, ${z})`);
  if (!r || r[0] < 110 || r[0] > 730 || r[1] < 120 || r[1] > 690) throw new Error('world point off the free screen: ' + [x, y, z] + ' -> ' + r);
  return r;
};
const placed = () => c.evaluate(`self.__beCupEditor.scene().__bePlaced().map(p=>({id:p.trackPartData.configuration.id,x:p.x,y:p.y,z:p.z,color:p.color}))`);
// The block in hand, read with the cursor over the ground.
const hand = async () => {
  const [px, py] = await screen(0, 0, 70);
  await move(px, py);
  await c.sleep(300);
  return (await c.evaluate(`self.__beCupHand()`))?.[0] ?? null;
};
const panel = `[...document.querySelectorAll('.part-panel.tm')].find(p=>!p.classList.contains('hidden'))`;
const clickEl = async (expr) => {
  const r = await c.evaluate(`(()=>{const e=${expr};if(!e)return null;e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()`);
  if (!r) return false;
  await press(...r);
  return true;
};

// The Scenery browser, Rocks tab.
check('Scenery category', await clickEl(`[...document.querySelectorAll('.category-panel > button')].find(b=>b.querySelector('.tm-cat-label')?.textContent=='Scenery')`));
await c.sleep(800);
await clickEl(`[...${panel}.querySelectorAll('.tm-tabs button')].find(b=>b.textContent=='Rocks')`);
await c.sleep(1500);
const sections = await c.evaluate(`[...${panel}.querySelectorAll('.tm-group:not(.off) .tm-heading')].map(h=>({s:h.textContent,dice:h.nextSibling.firstChild.__tm?.dice===true,ids:[...h.nextSibling.children].filter(b=>!b.__tm.dice).map(b=>b.__tm.part.i)}))`);
check('Rocks tab sections', sections.map((s) => s.s).join() == 'Rocks,Boulders,Formations,Crystals', sections.map((s) => s.s + ' ' + s.ids.length));
check('dice first in every section', sections.every((s) => s.dice));
const ids = Object.fromEntries(sections.map((s) => [s.s, s.ids]));
check('grass toggle there and on', await c.evaluate(`${panel}.querySelector('.tm-grass')?.classList.contains('on')===true`));
const bare = await c.evaluate(`self.TM.data.parts.filter(p=>p.bo!=null).length`);
check('bare twins in the table', bare > 50, bare);
await c.shot(T + 'rocks_menu.png');

// Top-down over empty ground, x = 0 in the middle of what the side panels leave free.
await c.evaluate(`self.__beCupView([76, 230, 0.01, 76, 0, 0])`);
await c.sleep(800);

// The Rocks dice: a random rock after each one placed.
await clickEl(`${panel}.querySelector('.tm-group:not(.off) .tm-grid').firstChild`);
await c.sleep(300);
check('dice selected', await c.evaluate(`${panel}.querySelector('.tm-group:not(.off) .tm-grid').firstChild.classList.contains('selected')`));
const h0 = await hand();
check('dice puts a rock in hand', ids.Rocks.includes(h0), h0);
const spots = [];
for (const z of [-40, 0]) for (const x of [-80, -40, 0, 40, 80]) spots.push([x, z]);
for (const [x, z] of spots) await press(...(await screen(x, 0, z)));
let got = (await placed()).map((p) => p.id);
check('one rock per click', got.length == spots.length, got.length);
check('all from the Rocks section', got.every((id) => ids.Rocks.includes(id)), got);
check('a new rock each time', got.every((id, i) => i == 0 || id != got[i - 1]) && new Set(got).size > 2, got);

// Held mouse: one block per tile, not a new one for each pick on the same tile.
const before = got.length;
let [px, py] = await screen(-80, 0, 50);
await move(px, py);
await c.sleep(150);
await c.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: px, y: py, button: 'left', buttons: 1, clickCount: 1 });
for (let k = 0; k < 8; k++) (await move(px + (k % 2), py, 1), await c.sleep(120));
for (const x of [-40, 0, 40]) {
  [px, py] = await screen(x, 0, 50);
  await move(px, py, 1);
  await c.sleep(500);
}
await c.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: px, y: py, button: 'left', buttons: 0, clickCount: 1 });
await c.sleep(400);
got = (await placed()).map((p) => p.id);
check('drag: one rock per tile', got.length - before == 4, got.length - before);

// Grass off: bare twins in hand and placed, thumbnails redrawn.
const thumbBefore = await c.evaluate(`[...${panel}.querySelectorAll('.tm-group:not(.off) .tm-grid button')].find(b=>!b.__tm.dice).querySelector('img').src`);
await clickEl(`${panel}.querySelector('.tm-grass')`);
await c.sleep(2500);
check('toggle off', await c.evaluate(`!${panel}.querySelector('.tm-grass').classList.contains('on')`));
const h1 = await hand();
check('hand follows: bare twin, still random', (await c.evaluate(`self.TM.ui.isBare(${h1})`)) && ids.Rocks.includes(await c.evaluate(`self.TM.ui.grassTwin(${h1})`)) && (await c.evaluate(`${panel}.querySelector('.tm-group:not(.off) .tm-grid').firstChild.classList.contains('selected')`)), h1);
const thumbAfter = await c.evaluate(`[...${panel}.querySelectorAll('.tm-group:not(.off) .tm-grid button')].find(b=>!b.__tm.dice).querySelector('img').src`);
check('thumbnails redrawn bare', thumbAfter && thumbAfter != thumbBefore);
await c.shot(T + 'rocks_menu_bare.png');
for (const x of [-80, -40, 0, 40, 80]) await press(...(await screen(x, 0, 90)));
const lastFive = (await placed()).slice(-5).map((p) => p.id);
// Standing stone has no grass and no twin: it stays itself.
check('placed bare', lastFive.length == 5 && (await c.evaluate(`${JSON.stringify(lastFive)}.every(id=>self.TM.ui.isBare(id)||self.TM.ui.grassTwin(id)==null) && ${JSON.stringify(lastFive)}.some(id=>self.TM.ui.isBare(id))`)), lastFive);

// A menu click while bare: that rock's twin, and the dice lets go.
const roundId = await c.evaluate(`self.TM.data.parts.find(p=>p.n=='SceneryBoulderRound')?.i`);
await clickEl(`${panel}.querySelector('[data-tm="${roundId}"]')`);
await c.sleep(300);
const h2 = await hand();
check('menu click while bare: its twin', h2 == (await c.evaluate(`self.TM.ui.grassTwin(${roundId})`)), [roundId, h2]);
check('dice let go, block square selected', await c.evaluate(`!${panel}.querySelector('.tm-group:not(.off) .tm-grid').firstChild.classList.contains('selected') && ${panel}.querySelector('[data-tm="${roundId}"]').classList.contains('selected')`));
const n0 = (await placed()).length;
await press(...(await screen(-80, 0, 130)));
await press(...(await screen(-40, 0, 130)));
const two = (await placed()).slice(n0).map((p) => p.id);
check('no dice: the same block again', two.length == 2 && two.every((id) => id == h2), two);

// Grass back on: the hand goes grassy.
await clickEl(`${panel}.querySelector('.tm-grass')`);
await c.sleep(500);
check('toggle on: hand grassy again', (await hand()) == roundId);

// Another section's dice (Crystals: no grass, no twins) and a block from another tab ends it.
const diceOf = (s) => `[...${panel}.querySelectorAll('.tm-group:not(.off) .tm-heading')].find(h=>h.textContent=='${s}').nextSibling.firstChild`;
await clickEl(diceOf('Crystals'));
check('Crystals dice', ids.Crystals.includes(await hand()));
await clickEl(diceOf('Formations'));
check('Formations dice', ids.Formations.includes(await hand()));
check('one dice selected', (await c.evaluate(`${panel}.querySelectorAll('.tm-grid > button.selected').length`)) == 1);

// The Select tool: Grass on a placed bare rock.
await c.shot(T + 'rocks_scene.png');
const all = await placed();
const tool = `document.querySelector('.be-select-tool')`;
await clickEl(tool);
await c.sleep(300);
check('Select tool on', (await c.evaluate(`self.TM.select.state()`)).on);
// A placed bare rock, clicked near its middle.
const bareOnes = [];
for (const p of all) if (await c.evaluate(`self.TM.ui.isBare(${p.id})`)) bareOnes.push(p);
let picked = null;
pick: for (const p of bareOnes)
  for (const [dx, dz] of [[10, 10], [2.5, 2.5], [0, 0], [7.5, 7.5]]) {
    [px, py] = await screen(p.x * 5 + dx, 1, p.z * 5 + dz);
    await press(px, py);
    picked = await c.evaluate(`self.TM.select.state()`);
    if (picked?.sel && (await c.evaluate(`self.TM.ui.isBare(${picked.sel.id})`))) break pick;
    await c.evaluate(`self.TM.select.state().sel && document.dispatchEvent(new KeyboardEvent('keydown',{code:'Escape',bubbles:true}))`);
  }
const selId = await c.evaluate(`self.TM.select.state()?.sel?.id ?? null`);
const showsGrass = await c.evaluate(`(()=>{const b=[...document.querySelectorAll('.be-sel .button')].find(b=>b.textContent.trim()=='Grass');return b?{shown:!b.parentElement.hidden,on:b.classList.contains('selected')}:null})()`);
check('Select: Grass button for a bare rock', selId != null && showsGrass?.shown && !showsGrass.on, { selId, showsGrass, picked });
await clickEl(`[...document.querySelectorAll('.be-sel .button')].find(b=>b.textContent.trim()=='Grass')`);
await c.sleep(400);
const selId2 = await c.evaluate(`self.TM.select.state()?.sel?.id ?? null`);
check('Select: Grass swaps to the grassy twin', selId2 != null && selId2 == (await c.evaluate(`self.TM.ui.grassTwin(${selId})`)), [selId, selId2]);
const onNow = await c.evaluate(`(()=>{const b=[...document.querySelectorAll('.be-sel .button')].find(b=>b.textContent.trim()=='Grass');return b.classList.contains('selected')})()`);
check('Select: Grass button lit for the grassy one', onNow);
await c.shot(T + 'rocks_select.png');
await clickEl(tool);
await c.sleep(300);

// Export and import: the bare rocks come back as they were.
await c.evaluate(`(()=>{window.webpackChunk.push([[Symbol()],{},r=>window.__req=r]);return 1})()`);
const sig = (l) => l.map((p) => [p.id, p.x, p.y, p.z, p.color].join()).sort().join(';');
const before2 = sig(await placed());
const code = await c.evaluate(`self.__beEditorCurrent().code`);
const back = await c.evaluate(`(()=>{const r=__req(9117).A.fromExportString(${JSON.stringify(code)});const o=[];r.trackData.forEachPart((x,y,z,id,rot,ax,color)=>o.push({id,x,y,z,color}));return o})()`);
check('export and import keep the bare rocks', sig(back) == before2 && back.some((p) => p.id >= 5628), back.length);

console.log('errors', c.logs.filter((l) => !/Failed to connect|NETFAIL/.test(l)).slice(0, 10));
console.log(fails.length ? fails.length + ' FAILED' : 'all ok', ' screenshots in', T + 'rocks_*');
await c.close();
process.exit(fails.length ? 1 : 0);
