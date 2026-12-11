// The newer rocks, boulders, formations and crystals in the editor, a grassy row and its bare row, in each colour
// slot asked for. node tools/test/rocks_look.mjs [slot ...]   (slots: 1 summer, 2 winter, 3 desert, 32-40 customs)
// Screenshots: bept-rocklook_<slot>_<n>.png in the temp folder.
import { openEditor, T } from './lib.mjs';

const slots = process.argv.slice(2).map(Number);
if (!slots.length) slots.push(1);
const c = await openEditor(+(process.env.CDPPORT || 9394), 1500, 900);
await c.evaluate(`(()=>{window.webpackChunk.push([[Symbol()],{},r=>window.__req=r]);return 1})()`);
const names = await c.evaluate(`self.TM.data.parts.filter(p=>p.t=='Rocks'&&!p.h&&p.i>=5588).map(p=>p.n)`);
const per = 4;
for (const slot of slots) {
  const code = await c.evaluate(`(()=>{const req=__req,TD=req(9117).A,Sun=req(7929).A,P=req(494).A,by=new Map(self.TM.data.parts.map(p=>[p.n,p.i]));
    const t=new TD(0,new Sun(0));
    t.addPart(-20,0,30,P.Start,0,0,0,null,0);
    ${JSON.stringify(names)}.forEach((n,i)=>{const x=(i%${per})*12+Math.floor(i/${per})*60;t.addPart(x,0,0,by.get(n),0,0,${slot},null,null);t.addPart(x,0,-14,by.get(n+'Bare')??by.get(n),0,0,${slot},null,null);});
    return t.toExportString({name:'Rocks',author:'tester',lastModified:null});})()`);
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
  for (let g = 0; g * per < names.length; g++) {
    const cx = (g * 60 + 18) * 5 + 10, cz = -30;
    await c.evaluate(`self.__beCupView([${cx + 40}, 90, ${cz + 170}, ${cx}, 6, ${cz}])`);
    await c.sleep(1500);
    await c.shot(T + 'rocklook_' + slot + '_' + g + '.png');
  }
}
console.log('errors', c.logs.filter((l) => !/Failed to connect|NETFAIL/.test(l)).slice(0, 10));
await c.close();
process.exit(0);
