// What a Test draws (tm_cull.js class Drive): fewer triangles and draws than the editor's own meshes, the editor's meshes
// back as they were after it, a second Test, and the highest shadow setting. node tools/test/drive_draw.mjs
import { openEditor, T } from './lib.mjs';
let bad = 0;
const check = (name, ok, info = '') => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', name, info); };
const c = await openEditor(+(process.env.TMCDP || 9391), 1280, 800, `(()=>{
  const s=self.__gl={calls:0,tris:0},p=WebGL2RenderingContext.prototype;
  for(const [n,f] of [['drawArrays',a=>a[2]],['drawElements',a=>a[1]],['drawArraysInstanced',a=>a[2]*a[3]],['drawElementsInstanced',a=>a[1]*a[4]]]){const g=p[n];p[n]=function(...a){s.calls++;s.tris+=f(a)/3;return g.apply(this,a)}}
  const r=requestAnimationFrame;let last=0;self.__f=0;self.requestAnimationFrame=cb=>r(t=>{if(t!=last){last=t;self.__f++}cb(t)});
})()`);
const code = await c.evaluate(`(()=>{window.webpackChunk.push([[Symbol()],{},r=>window.__req=r]);const req=__req,TD=req(9117).A,Sun=req(7929).A,P=req(494).A,H=req(2600).Hw;
  const add0=self.TM.cull.add;self.TM.cull.add=function(s,m){self.__scene=s;return add0.apply(this,arguments)};
  const t=new TD(0,new Sun(0));const add=(n,x,y,z,r=0)=>{const id=P[n];if(id==null)throw new Error(n);const d=H(id);t.addPart(x,y,z,id,r,0,0,d.detector&&d.detector.type==0?0:null,d.startOffset?0:null);};
  add('WoodStartRoad',0,0,0);for(let i=1;i<60;i++)add('WoodRoadStraight',0,0,-4*i);
  for(let i=0;i<60;i++)for(const x of [-24,-16,-8,8,16,24])add(['SceneryTree','SceneryLamp','StadiumShallowWater','SceneryLog'][(i+x/8+3)&3],x,0,-4*i);
  return t.toExportString({name:'Draw',author:'t',lastModified:null})})()`);
await c.clickText('Load'); await c.sleep(1200); await c.clickText('Import'); await c.sleep(1000);
await c.evaluate(`(()=>{const a=[...document.querySelectorAll('textarea')].find(x=>x.offsetParent);const s=Object.getOwnPropertyDescriptor(a.constructor.prototype,'value').set;s.call(a,${JSON.stringify(code)});a.dispatchEvent(new Event('input',{bubbles:true}))})()`);
await c.sleep(400); await c.clickText('Import'); await c.sleep(5000);
const key = async (k, code, vk, up = true) => { await c.send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, windowsVirtualKeyCode: vk }); if (up) await c.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: vk }); };
const scene = () => c.evaluate(`JSON.stringify((()=>{const m=self.__scene.children.filter(o=>o.isInstancedMesh);return {n:m.length,off:m.filter(o=>!o.layers.mask).length,hidden:m.filter(o=>!o.visible).length}})())`).then(JSON.parse);
const draws = async () => { await c.evaluate('(__gl.calls=__gl.tris=0,__f=0,1)'); await c.sleep(1500); return JSON.parse(await c.evaluate('JSON.stringify({calls:Math.round(__gl.calls/__f),tris:Math.round(__gl.tris/__f)})')); };
const leave = async () => { await key('Escape', 'Escape', 27); await c.sleep(1200); for (const b of ['Back to editor', 'Edit', 'Back']) if (await c.clickText(b)) break; await c.sleep(3000); };
const before = await scene();
check('editor draws its own meshes', before.n > 0 && before.off === 0, JSON.stringify(before));
for (const [name, shadows] of [['first Test', null], ['second Test, ultra shadows', '5']]) {
  if (shadows) await c.evaluate(`self.__beSettings?.manager.updateSettings([[self.__beSettings.names.ShadowQuality,'${shadows}']])`);
  await c.clickText('Test'); await c.sleep(4000);
  await c.evaluate('self.TM.cull.lock(0)');
  await key('ArrowUp', 'ArrowUp', 38, false); await c.sleep(2500);
  const on = await scene();
  check(name + ': simplified copies made', on.off > 0 && (await c.evaluate('self.TM.cull.made.length')) === 1, JSON.stringify(on));
  const best = await draws();
  await c.shot(T + 'drive_' + (shadows ?? 'std') + '.png');
  await c.evaluate('self.TM.cull.lock(4)'); await c.sleep(500);
  const low = await draws();
  check(name + ': the lowest level draws less', low.tris < best.tris, JSON.stringify({ best, low }));
  await c.evaluate('self.TM.cull.lock(null)');
  await c.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowUp', code: 'ArrowUp', windowsVirtualKeyCode: 38 });
  await leave();
  const after = await scene();
  check(name + ': the editor has its meshes back', after.n === (shadows ? before.n / 2 : before.n) /* ultra has no flat shadow meshes */ && after.off === 0 && after.hidden === before.hidden && (await c.evaluate('self.TM.cull.made.length')) === 0, JSON.stringify(after));
}
// The block menu's thumbnails aren't watched during a Test: they still draw after it.
await c.evaluate(`[...document.querySelectorAll('.category-panel button')].find(b=>b.innerText.trim()=='Stadium')?.click()`); await c.sleep(2500);
let thumbs = 0; // drawn a few at a time: slower with ultra shadows on
for (let i = 0; i < 25 && thumbs <= 5; i++, await c.sleep(500)) thumbs = await c.evaluate(`[...document.querySelectorAll('.tm-grid button')].filter(b=>b.offsetParent&&b.querySelector('img')?.hasAttribute('src')).length`);
check('thumbnails draw after a Test', thumbs > 5, thumbs);
await c.shot(T + 'drive_editor.png');
const errors = c.logs.filter((l) => /EXC|error/i.test(l) && !/Failed to|NETFAIL|favicon/.test(l));
check('no errors', !errors.length, errors.slice(0, 4).join(' | '));
await c.close();
process.exit(bad ? 1 : 0);
