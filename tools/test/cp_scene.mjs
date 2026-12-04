// Screenshots a scene of gates from the editor and from the car. PARTS: JSON [[name,x,y,z,rot],...] on top of a start road.
// node tools/test/cp_scene.mjs   (TMPORT: the site's port, OUT: screenshot name prefix, VIEW: editor camera [x,y,z,tx,ty,tz])
import { openEditor, T } from './lib.mjs';
const c = await openEditor(+(process.env.TMCDP || 9392), 1280, 800);
await c.evaluate(`(()=>{window.webpackChunk.push([[Symbol()],{},r=>window.__req=r]);return 1})()`);
const parts = JSON.parse(process.env.PARTS || '[]');
const out = process.env.OUT || 'cpscene';
const code = await c.evaluate(`(()=>{const req=__req,TD=req(9117).A,Sun=req(7929).A,P=req(494).A,H=req(2600).Hw;
  const t=new TD(0,new Sun(0));
  const add=(n,x,y,z,r=0)=>{const id=P[n];if(id==null)throw new Error(n);const d=H(id);t.addPart(x,y,z,id,r,0,0,d.detector&&d.detector.type==0?0:null,d.startOffset?0:null);};
  add('PlasticStartRoad',0,0,0);
  for(let i=1;i<6;i++)for(let j=-2;j<=2;j++)add('PlasticPlatBase',4*j,0,-4*i);
  for(const [n,x,y,z,r] of ${JSON.stringify(parts)}) add(n,x,y,z,r||0);
  return t.toExportString({name:'cp scene',author:'tester',lastModified:null});})()`);
await c.clickText('Load'); await c.sleep(1200); await c.clickText('Import'); await c.sleep(1000);
await c.evaluate(`(()=>{const a=[...document.querySelectorAll('textarea')].find(x=>x.offsetParent);const s=Object.getOwnPropertyDescriptor(a.constructor.prototype,'value').set;s.call(a,${JSON.stringify(code)});a.dispatchEvent(new Event('input',{bubbles:true}));})()`);
await c.sleep(400); await c.clickText('Import'); await c.sleep(5000);
if (process.env.VIEW) { await c.evaluate('self.__beCupView(' + process.env.VIEW + ')'); await c.sleep(800); }
await c.shot(T + out + '_editor.png');
await c.clickText('Test'); await c.sleep(5000);
await c.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowUp', code: 'ArrowUp', windowsVirtualKeyCode: 38 });
await c.sleep(+(process.env.DRIVE || 1600));
await c.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowUp', code: 'ArrowUp', windowsVirtualKeyCode: 38 });
await c.shot(T + out + '_drive.png');
await c.sleep(+(process.env.DRIVE2 || 2500));
await c.shot(T + out + '_drive2.png');
console.log('hud', (await c.evaluate('document.body.innerText')).replace(/\n+/g, ' | ').slice(0, 200));
console.log(c.logs.filter((l) => !/Failed to connect|NETFAIL/.test(l)).slice(0, 10));
await c.close();
process.exit(0);
