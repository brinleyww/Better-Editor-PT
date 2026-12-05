// Night lights (tm_lights.js): lamp posts, houses and landmarks at the sun directions asked for, to see the lit faces
// glow and light the ground as the track settings' time nears night (56 degrees is 12:00, 15 an hour: the lamps come on
// from 138 and it is night from 161 to 311).
// node tools/test/night_lights.mjs [degrees ...]   (default 56 150 170; GPU=1; TMPORT)
// Screenshots: bept-night_<degrees>_<n>.png in the temp folder.
import { openEditor, T } from './lib.mjs';

const degs = process.argv.slice(2).map(Number);
if (!degs.length) degs.push(56, 150, 170);
const c = await openEditor(9377, 1500, 900);
await c.evaluate(`(()=>{window.webpackChunk.push([[Symbol()],{},r=>window.__req=r]);return 1})()`);
for (const deg of degs) {
  const code = await c.evaluate(`(()=>{const req=__req,TD=req(9117).A,Sun=req(7929).A,P=req(494).A;
    const sun=Sun.fromDegrees(${deg});
    if(${deg}>=161&&${deg}<311)sun.night=true;
    const t=new TD(0,sun);
    const add=(n,x,y,z,r)=>{const id=P[n];if(id==null)throw new Error(n);t.addPart(x,y,z,id,r,0,1,null,n=='Start'?0:null);};
    add('Start',0,0,6,0);
    for(let i=0;i<6;i++){add('SceneryLamp',-3,0,-i*5,1);add('SceneryLamp',3,0,-i*5-2,3);}
    for(let i=-2;i<8;i++)add('Straight',0,0,-i*4+2,0);
    add('SceneryCabin',-9,0,-4,1);add('SceneryHouse',9,0,-8,3);add('SceneryChurch',-12,0,-18,1);
    add('SceneryLighthouse',12,0,-24,0);add('SceneryClockTower',0,0,-36,0);add('SceneryWindmill',-10,0,-30,0);
    return t.toExportString({name:'Night lights',author:'tester',lastModified:null});})()`);
  if (process.env.CODE_OUT) (await import('node:fs')).writeFileSync(process.env.CODE_OUT + deg + '.txt', code);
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
  // world units: 5 a part unit
  const views = [
    [0, 14, 70, 0, 6, -40],
    [-20, 9, -5, -45, 5, -20],
    [25, 30, -60, 55, 30, -120],
  ];
  for (const [i, v] of views.entries()) {
    await c.evaluate(`self.__beCupView(${JSON.stringify(v)})`);
    await c.sleep(1800);
    await c.shot(T + 'night_' + deg + '_' + i + '.png');
  }
  console.log(deg, await c.evaluate(`JSON.stringify({glow:NightLights.glow,count:NightLights.count,drawn:NightLights.uniforms.nlCount.value})`));
}
console.log('errors', c.logs.filter((l) => !/Failed to connect|NETFAIL/.test(l)).slice(0, 10));
console.log('screenshots in', T + 'night_*');
await c.close();
process.exit(0);
