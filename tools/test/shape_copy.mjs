// Cut and copy by shape (tm_runtime.js partInBox): a box takes a part only where what is drawn of it reaches in.
// 1. Every part, turned 0, 1 and an eighth: for its cells (up to 48 a placement), a one-cell box takes it exactly when
//    points spread over its triangles say it should (one well inside the cell: must take; none on or in it: must not).
// 2. Boxes on a small track: a block's flush neighbour stays out, a road's own layer takes it, the air over it doesn't,
//    a turn's empty inside cell takes nothing.
// 3. In the editor with mouse clicks: a cut over a turn's empty cell removes nothing, a copy over its road copies it.
// node tools/test/server.js 8123 & node tools/test/shape_copy.mjs   (TMPORT: the site's port, CDPPORT: Chrome's)
import { openEditor, T } from './lib.mjs';
const hook = `(()=>{const iv=setInterval(()=>{const t=self.TM&&self.TM.tools;if(t&&t.open&&!t.__beTest){t.__beTest=1;const o=t.open;t.open=function(ctx,three,cam,look){self.__beT={ctx,three,cam};return o.apply(this,arguments)};clearInterval(iv)}},20)})()`;
const c = await openEditor(+(process.env.CDPPORT || 9391), 1280, 800, hook);
await c.waitFor(`!!self.__beCupEditor && !!self.__beT`, 60000);
await c.sleep(1500);
await c.evaluate(`(()=>{window.webpackChunk.push([[Symbol()],{},r=>window.__req=r]);return 1})()`);
const fails = [];
const check = (name, ok, info) => { console.log((ok ? 'ok   ' : 'FAIL ') + name + (info === undefined ? '' : ' ' + JSON.stringify(info))); if (!ok) fails.push(name); };

// In the page: place one part alone on the editor's own track and hand back the placed record.
await c.evaluate(`(()=>{
  const ed=self.__beCupEditor;
  self.__sel={
    place(jt,id,x,y,z,rot){const e=ed.types().getPart(id),cfg=e.configuration,col=[...e.colors.keys()][0];
      const cp=cfg.detector&&cfg.detector.type!=null&&!cfg.startOffset?0:null;
      for(const o of [cp,null,0]){try{jt.setPart(x,y,z,id,rot,0,col,o,cfg.startOffset?0:null);return jt.__bePlaced().at(-1)}catch(err){}}
      return null},
    cells(q){const o=[];q.trackPartData.configuration.tiles.rotated(q.rotation,q.rotationAxis).forEach((i,j,k)=>o.push([q.x+i,q.y+j,q.z+k]));return o},
    // points over every triangle (world), a few per unit of edge; near [lo, hi] only, every 0.1 units
    points(q,lo,hi){const S=self.TM.shapeTris(q.trackPartData);if(!S)return null;const M=q.matrix.elements,out=[];
      for(let t=0;t+9<=S.length;t+=9){const v=[0,3,6].map(k=>{const x=S[t+k],y=S[t+k+1],z=S[t+k+2];return[M[0]*x+M[4]*y+M[8]*z+M[12],M[1]*x+M[5]*y+M[9]*z+M[13],M[2]*x+M[6]*y+M[10]*z+M[14]]});
        const L=Math.max(...[0,1,2].map(a=>Math.hypot(...[0,1,2].map(d=>v[a][d]-v[(a+1)%3][d])))),n=lo?Math.min(400,Math.max(1,Math.ceil(L/0.1))):Math.min(8,Math.max(1,Math.ceil(L)));
        if(lo&&[0,1,2].some(d=>Math.max(v[0][d],v[1][d],v[2][d])<lo[d]-0.1||Math.min(v[0][d],v[1][d],v[2][d])>hi[d]+0.1))continue;
        for(let a=0;a<=n;a++)for(let b=0;a+b<=n;b++){const w=[a/n,b/n,(n-a-b)/n];out.push([0,1,2].map(d=>w[0]*v[0][d]+w[1]*v[1][d]+w[2]*v[2][d]))}}
      return out}};
  return 1})()`);

// 1. Every part.
const all = await c.evaluate(`(()=>{const t0=performance.now(),ed=self.__beCupEditor,jt=ed.scene(),S=self.__sel,res={placements:0,cells:0,empty:0,taken:0,skipped:[],bad:[],stockEmpty:[]};
  const m=0.05;
  for(const e of ed.types().getAllParts()){const id=e.configuration.id;
    for(const rot of [0,1,0.5]){jt.clear();const q=S.place(jt,id,0,20,0,rot);if(!q){res.skipped.push([id,rot]);continue}
      const P=S.points(q);if(!P){res.skipped.push([id,rot,'no shape']);continue}
      res.placements++;let cells=S.cells(q);if(cells.length>48)cells=cells.filter((_,i)=>i%Math.ceil(cells.length/48)==0);
      for(const [x,y,z] of cells){res.cells++;
        const lo=[x*5,y*5,z*5],hi=[x*5+5,y*5+5,z*5+5],got=self.TM.partInBox(q,x,y,z,x,y,z);
        const look=(P)=>{let strict=false,closed=false;for(const p of P){let s=true,cl=true;for(let d=0;d<3;d++){if(!(p[d]>lo[d]+m&&p[d]<hi[d]-m))s=false;if(!(p[d]>=lo[d]-m&&p[d]<=hi[d]+m))cl=false}if(s)strict=true;if(cl)closed=true;if(strict)break}return [strict,closed]};
        let [strict,closed]=look(P);
        // sparse points can step over a cell's corner: look again closely
        if(got&&!closed)[strict,closed]=look(S.points(q,lo,hi));
        got?res.taken++:res.empty++;
        if(!got&&id<1000&&rot==0&&y==20&&res.stockEmpty.length<12)res.stockEmpty.push({id,name:Object.entries(__req(494).A).find(([n,v])=>v==id)?.[0],cell:[x,y-20,z]});
        if((strict&&!got)||(got&&!closed))res.bad.push({id,rot,cell:[x,y,z],got,strict,closed})}
      // the whole part's box takes it
      const cs=S.cells(q),b=[0,1,2].map(d=>Math.min(...cs.map(v=>v[d]))),B=[0,1,2].map(d=>Math.max(...cs.map(v=>v[d])));
      if(!self.TM.partInBox(q,...b,...B))res.bad.push({id,rot,whole:true})}}
  jt.clear();res.ms=Math.round(performance.now()-t0);res.badCount=res.bad.length;res.bad=res.bad.slice(0,20);res.skipped=res.skipped.slice(0,20);return res})()`);
console.log('placements', all.placements, 'cells', all.cells, 'taken', all.taken, 'empty', all.empty, 'ms', all.ms, 'skipped', all.skipped.length);
check('every part placed (all turns)', all.skipped.length == 0, all.skipped);
check('one-cell boxes agree with the drawn shape', all.bad.length == 0, [all.badCount, all.bad]);
console.log('stock parts with an empty bottom cell', JSON.stringify(all.stockEmpty));
check('some cells hold nothing drawn', all.empty > 0, all.empty);

// 2. Boxes on a small track.
const sc = await c.evaluate(`(()=>{const ed=self.__beCupEditor,jt=ed.scene(),S=self.__sel,P=__req(494).A,o={};
  const box=(q)=>{const cs=S.cells(q);return [0,1,2].map(d=>Math.min(...cs.map(v=>v[d]))).concat([0,1,2].map(d=>Math.max(...cs.map(v=>v[d]))))};
  jt.clear();
  const a=S.place(jt,P.Block,0,0,0,0),[x0,y0,z0,x1,y1,z1]=box(a),w=x1-x0+1;
  S.place(jt,P.Block,w,0,0,0);S.place(jt,P.Block,0,y1-y0+1,0,0);
  o.flushSide=jt.getPartsWithin(x0,y0,z0,x1,y1,z1).length;
  o.blockWide=jt.getPartsWithin(x0,y0,z0,x1+w,y1,z1).length;
  jt.clear();
  const r=S.place(jt,P.Straight,0,0,0,0),rb=box(r);
  o.roadOwn=jt.getPartsWithin(rb[0],rb[1],rb[2],rb[3],rb[1],rb[5]).length;
  o.roadAir=jt.getPartsWithin(rb[0],rb[4]+1,rb[2],rb[3],rb[4]+1,rb[5]).length;
  // a box on one road cell only, flat on its floor
  o.roadCell=jt.getPartsWithin(rb[0]+1,rb[1],rb[2]+1,rb[0]+1,rb[1],rb[2]+1).length;
  jt.clear();
  // speed: the part with the most triangles, 64 in a row, a box over half of each (none whole in it)
  let big=null,bn=0;for(const e of ed.types().getAllParts()){const S=self.TM.shapeTris(e);if(S&&S.length>bn){bn=S.length;big=e.configuration.id}}
  const q0=S.place(jt,big,0,0,0,0),bb=box(q0),sx=bb[3]-bb[0]+1,sz=bb[5]-bb[2]+1;jt.clear();
  for(let k=0;k<64;k++)S.place(jt,big,0,0,k*sz,0);
  const t0=performance.now();o.bigTaken=jt.getPartsWithin(bb[0],bb[1],bb[2],bb[0]+Math.floor(sx/2)-1,bb[4],bb[5]+63*sz).length;
  o.big={id:big,tris:bn/9,ms:Math.round(performance.now()-t0)};
  jt.clear();
  return o})()`);
check('a block next to the box stays out', sc.flushSide == 1, sc);
check('a box over two blocks takes both', sc.blockWide == 2, sc);
check('a road is taken from its own layer', sc.roadOwn == 1 && sc.roadCell == 1, sc);
check('the air over a road takes nothing', sc.roadAir == 0, sc);
check('a box through 64 of the heaviest part is quick', sc.big.ms < 1500, [sc.bigTaken, sc.big]);

// 3. In the editor, with clicks.
check('found a stock part with an empty cell on its bottom layer', all.stockEmpty.length > 0);
const turn = all.stockEmpty[0];
const code = await c.evaluate(`(()=>{const req=__req,TD=req(9117).A,Sun=req(7929).A,t=new TD(0,new Sun(0));t.addPart(0,0,0,${turn.id},0,0,0,null,null);return t.toExportString({name:'ShapeCopy',author:'tester',lastModified:null})})()`);
await c.clickText('Load'); await c.sleep(1200); await c.clickText('Import'); await c.sleep(1000);
await c.evaluate(`(()=>{const a=[...document.querySelectorAll('textarea')].find(x=>x.offsetParent);const s=Object.getOwnPropertyDescriptor(a.constructor.prototype,'value').set;s.call(a,${JSON.stringify(code)});a.dispatchEvent(new Event('input',{bubbles:true}));return 1})()`);
await c.sleep(400); await c.clickText('Import'); await c.sleep(5000);
const parts = () => c.evaluate(`(()=>{const o=[];self.__beCupEditor.scene().getTrackData().forEachPart((x,y,z,id)=>o.push([id,x,y,z]));return o})()`);
check('turn loaded', (await parts()).length == 1, await parts());
await c.evaluate(`self.__beCupView([0, 160, 0.01, 0, 0, 0])`); await c.sleep(800);
const at = (x, y, z) => c.evaluate(`(()=>{const {three,cam}=self.__beT,v=new three.Pq0(${x}*5,${y}*5,${z}*5).project(cam()),r=document.querySelector('canvas').getBoundingClientRect();return [r.left+(v.x+1)/2*r.width,r.top+(1-v.y)/2*r.height]})()`);
const move = async (x, y, z) => { const [px, py] = await at(x, y, z); await c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: px, y: py, button: 'none', buttons: 0 }); await c.sleep(250); return [px, py]; };
const click = async (x, y, z) => {
  const [px, py] = await move(x, y, z);
  await c.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: px, y: py, button: 'left', buttons: 1, clickCount: 1 });
  await c.sleep(60);
  await c.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: px, y: py, button: 'left', buttons: 0, clickCount: 1 });
  await c.sleep(300);
};
const key = async (code, k, ctrl) => {
  const m = ctrl ? 2 : 0;
  await c.send('Input.dispatchKeyEvent', { type: 'keyDown', code, key: k, modifiers: m, windowsVirtualKeyCode: k.toUpperCase().charCodeAt(0) });
  await c.send('Input.dispatchKeyEvent', { type: 'keyUp', code, key: k, modifiers: m, windowsVirtualKeyCode: k.toUpperCase().charCodeAt(0) });
  await c.sleep(250);
};
const box = () => c.evaluate(`(()=>{let b=null;self.__beT.ctx.scene.traverse(o=>{if(o.isMesh&&o.visible&&o.material&&o.material.opacity==0.25&&o.material.transparent&&o.geometry?.type=='BoxGeometry')b=o});return !!b})()`);
const gridImg = () => c.evaluate(`[...document.querySelectorAll('img')].find(i=>/grid_(large|small|fine)/.test(i.src))?.src.match(/grid_\\w+/)[0]`);
const grid = async (want) => { for (let i = 0; i < 3 && (await gridImg()) != want; i++) { await c.evaluate(`[...document.querySelectorAll('img')].find(i=>/grid_(large|small|fine)/.test(i.src)).closest('button').click()`); await c.sleep(300); } return gridImg(); };
check('small grid', (await grid('grid_small')) == 'grid_small');
// A one-cell box is the cell whose corner the cursor rounds to: aim at the cell's middle on the editing plane (layer 0).
const [ex, ey, ez] = turn.cell;
await key('KeyX', 'x', true);
await click(ex + 0.1, ey, ez + 0.1); await click(ex + 0.2, ey, ez + 0.15);
check('cut over the empty cell removes nothing', (await parts()).length == 1, await parts());
// and over a cell with its drawing in it, the same way, the part goes
const full = await c.evaluate(`(()=>{const jt=self.__beCupEditor.scene(),q=jt.__bePlaced()[0];return self.__sel.cells(q).find(([x,y,z])=>y==0&&self.TM.partInBox(q,x,y,z,x,y,z))})()`);
await move(full[0] + 0.1, full[1], full[2] + 0.1);
if (!(await box())) await key('KeyX', 'x', true);
await click(full[0] + 0.1, full[1], full[2] + 0.1); await click(full[0] + 0.2, full[1], full[2] + 0.15);
check('cut over a cell it is drawn in removes it', (await parts()).length == 0, [full, await parts()]);
await key('Escape', 'Escape');
await c.shot(T + 'shape_copy.png');
const errs = c.logs.filter((l) => /EXC|error/i.test(l) && !/Failed to connect|NETFAIL|favicon/.test(l)).slice(0, 8);
check('no errors', errs.length == 0, errs);
console.log(fails.length ? fails.length + ' failed' : 'all passed', ' shot:', T + 'shape_copy.png');
await c.close();
process.exit(fails.length ? 1 : 0);
