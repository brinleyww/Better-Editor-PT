// The tall scenery blocks side by side, next to the lighthouse for scale, in each colour slot asked for.
// node tools/test/scenery_tall.mjs [slot ...]   (slots: 1 summer, 2 winter, 3 desert, 32-40 customs; GPU=1; TMPORT)
// Screenshots: bept-tall_<slot>_<n>.png in the temp folder.
import { openEditor, T } from './lib.mjs';

const slots = process.argv.slice(2).map(Number);
if (!slots.length) slots.push(1);
const rows = [
  ['Lighthouse', 'WaterTower', 'Church', 'ClockTower', 'Watchtower', 'Keep', 'Silos'],
  ['Windmill', 'RadioMast', 'WindTurbine', 'Obelisk', 'RockPinnacle', 'IceSpire', 'TreeGiant', 'PineGiant', 'PineTall'],
];
const c = await openEditor(9366, 1500, 900);
await c.evaluate(`(()=>{window.webpackChunk.push([[Symbol()],{},r=>window.__req=r]);return 1})()`);
for (const slot of slots) {
  const code = await c.evaluate(`(()=>{const req=__req,TD=req(9117).A,Sun=req(7929).A,P=req(494).A;
    const t=new TD(0,new Sun(0));
    const add=(n,x,y,z,r,col)=>{const id=P[n];if(id==null)throw new Error(n);t.addPart(x,y,z,id,r,0,col,null,n=='Start'?0:null);};
    add('Start',-20,0,30,0,0);
    ${JSON.stringify(rows)}.forEach((row,j)=>row.forEach((n,i)=>add('Scenery'+n,i*14,0,-j*18,0,${slot})));
    return t.toExportString({name:'Tall scenery',author:'tester',lastModified:null});})()`);
  await c.clickText('Load');
  await c.sleep(1200);
  await c.clickText('Import');
  await c.sleep(1000);
  await c.evaluate(`(()=>{const a=[...document.querySelectorAll('textarea')].find(x=>x.offsetParent);const s=Object.getOwnPropertyDescriptor(a.constructor.prototype,'value').set;s.call(a,${JSON.stringify(code)});a.dispatchEvent(new Event('input',{bubbles:true}));return 1})()`);
  await c.sleep(400);
  await c.clickText('Import');
  await c.sleep(1500);
  await c.clickText('Overwrite');
  await c.sleep(5000);
  // Two blocks a shot, from the front and a little to one side (the view is in world units: 5 a part unit).
  const views = [];
  rows.forEach((row, j) => {
    for (let i = 0; i < row.length; i += 2) {
      const x = (i + (i + 1 < row.length ? 0.5 : 0)) * 70,
        z = -j * 90;
      views.push([x + 30, 30, z + 105, x, 24, z]);
    }
  });
  for (const [i, v] of views.entries()) {
    await c.evaluate(`self.__beCupView(${JSON.stringify(v)})`);
    await c.sleep(1800);
    await c.shot(T + 'tall_' + slot + '_' + i + '.png');
  }
}
console.log('errors', c.logs.filter((l) => !/Failed to connect|NETFAIL/.test(l)).slice(0, 10));
console.log('screenshots in', T + 'tall_*');
await c.close();
process.exit(0);
