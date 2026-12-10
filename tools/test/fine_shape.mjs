// Cut and copy by shape on the fine grid (tm_runtime.js partInBox with half-tile cells), against every part's triangles,
// how far each reaches into a box worked out exactly (a small linear programme, not the separating axes partInBox uses):
// 1. Every part, turned 0, 1 and an eighth, on whole steps; ours that may sit on half steps also on a half step; every
//    ninth part on its other axes too. Half-tile boxes in and round what is drawn (up to BOXES a placement, spread out)
//    and whole-tile boxes the same way: a box something reaches well into must take the part (out of the part's own
//    cells, by more than OUT = tm_runtime.js SEL_OUT), and a box that takes it must have something reaching in or lying
//    flat on one of its faces in a way the rules allow (on the part's own cell edge, or facing out of the box where the
//    box cuts the cell).
// 2. Drawing out of a part's own cells is taken (slope fills, pillars, finish boxes); the air over a flat face halfway up a
//    cell and beside a face halfway across one takes nothing; a road's deck goes with the half cell over it, not under it.
// node tools/test/server.js 8123 & node tools/test/fine_shape.mjs   (TMPORT, CDPPORT; BOXES: boxes a placement, 48;
// PARTS=k/n: only the k-th of n slices of the parts, to run several at once on their own CDPPORTs)
import { openEditor } from './lib.mjs';
const c = await openEditor(+(process.env.CDPPORT || 9391), 1280, 800);
await c.waitFor(`!!self.__beCupEditor`, 60000);
await c.sleep(1500);
await c.evaluate(`(()=>{window.webpackChunk.push([[Symbol()],{},r=>window.__req=r]);return 1})()`);
const fails = [];
const check = (name, ok, info) => { console.log((ok ? 'ok   ' : 'FAIL ') + name + (info === undefined ? '' : ' ' + JSON.stringify(info))); if (!ok) fails.push(name); };

await c.evaluate(`(()=>{
  const ed=self.__beCupEditor,jt=ed.scene(),OUT=0.1,m=0.03;
  const names=Object.fromEntries(Object.entries(__req(494).A).map(([n,v])=>[v,n]));
  const place=(id,x,y,z,rot,ax)=>{const e=ed.types().getPart(id),cfg=e.configuration,col=[...e.colors.keys()][0];
    const cp=cfg.detector&&cfg.detector.type!=null&&!cfg.startOffset?0:null;
    for(const o of [cp,null,0]){try{jt.setPart(x,y,z,id,rot,ax,col,o,cfg.startOffset?0:null);return jt.__bePlaced().at(-1)}catch(err){}}
    return null};
  const cells=(q)=>{const o=[];q.trackPartData.configuration.tiles.rotated(q.rotation,q.rotationAxis).forEach((i,j,k)=>o.push([q.x+i,q.y+j,q.z+k]));return o};
  const tris=(q)=>{const S=self.TM.shapeTris(q.trackPartData);if(!S)return null;const M=q.matrix.elements,o=[];
    for(let t=0;t+9<=S.length;t+=9){const T=new Float64Array(9);for(let v=0;v<9;v+=3)for(let d=0;d<3;d++)T[v+d]=M[d]*S[t+v]+M[4+d]*S[t+v+1]+M[8+d]*S[t+v+2]+M[12+d];o.push(T)}
    return o};
  const det=(q)=>{const M=q.matrix.elements;return M[0]*(M[5]*M[10]-M[6]*M[9])-M[4]*(M[1]*M[10]-M[2]*M[9])+M[8]*(M[1]*M[6]-M[2]*M[5])};
  // How far triangle T reaches inside the box [lo, hi]: the most, over its points, of the least distance to a face
  // (negative: it stays outside). A linear programme in the point's two weights and that distance, solved exactly by
  // trying every corner of it (three of its nine limits at once).
  function depth(T,lo,hi){
    const e0=[T[0]-T[6],T[1]-T[7],T[2]-T[8]],e1=[T[3]-T[6],T[4]-T[7],T[5]-T[8]],C=[[-1,0,0,0],[0,-1,0,0],[1,1,0,1]];
    for(let d=0;d<3;d++){C.push([-e0[d],-e1[d],1,T[6+d]-lo[d]]);C.push([e0[d],e1[d],1,hi[d]-T[6+d]])}
    let best=-Infinity;
    for(let i=0;i<9;i++)for(let j=i+1;j<9;j++)for(let k=j+1;k<9;k++){const A=C[i],B=C[j],D=C[k];
      const det=A[0]*(B[1]*D[2]-B[2]*D[1])-A[1]*(B[0]*D[2]-B[2]*D[0])+A[2]*(B[0]*D[1]-B[1]*D[0]);if(Math.abs(det)<1e-12)continue;
      const t=(A[0]*(B[1]*D[3]-B[3]*D[1])-A[1]*(B[0]*D[3]-B[3]*D[0])+A[3]*(B[0]*D[1]-B[1]*D[0]))/det;if(t<=best)continue;
      const x=(A[3]*(B[1]*D[2]-B[2]*D[1])-A[1]*(B[3]*D[2]-B[2]*D[3])+A[2]*(B[3]*D[1]-B[1]*D[3]))/det,
        y=(A[0]*(B[3]*D[2]-B[2]*D[3])-A[3]*(B[0]*D[2]-B[2]*D[0])+A[2]*(B[0]*D[3]-B[3]*D[0]))/det;
      if(C.every(c=>c[0]*x+c[1]*y+c[2]*t<=c[3]+1e-9))best=t}
    return best}
  // P: the part's world triangles; their bounds are kept on P (P.lo, P.hi: 3 numbers a triangle).
  function bounds(P){const lo=new Float64Array(P.length*3),hi=new Float64Array(P.length*3);
    P.forEach((T,i)=>{for(let d=0;d<3;d++){lo[i*3+d]=Math.min(T[d],T[3+d],T[6+d]);hi[i*3+d]=Math.max(T[d],T[3+d],T[6+d])}});P.lo=lo;P.hi=hi;return P}
  // Is box [lo, hi] (world) owed the part? 'must': something drawn well inside (in a share of the box one of its own cells
  // has, or anywhere by more than OUT); 'may': inside at all by the rules' margins, or flat on a face of a share as the
  // rules allow (the cell's own edge, or facing out where the box cuts the cell); 'no': neither.
  const EPS=0.01;
  function truth(P,cs,lo,hi,sg,why){
    if(!P.lo)bounds(P);
    const near=[];
    for(let i=0;i<P.length;i++){let far=false;for(let d=0;d<3;d++)if(P.hi[i*3+d]<lo[d]-m||P.lo[i*3+d]>hi[d]+m){far=true;break}if(!far)near.push(P[i])}
    const regs=[];
    for(const c of cs){const rl=[0,1,2].map(d=>Math.max(c[d]*5,lo[d])),rh=[0,1,2].map(d=>Math.min(c[d]*5+5,hi[d]));if([0,1,2].every(d=>rh[d]-rl[d]>1e-9))regs.push([rl,rh,c])}
    let may=false;
    for(const T of near){const db=depth(T,lo,hi);if(db>OUT+m)return 'must';if(db>=OUT-1e-6)may=true;
      for(const [rl,rh] of regs){const dr=depth(T,rl,rh);if(dr>m)return 'must';if(dr>=EPS-1e-6)may=true}}
    if(!may)for(const T of near)for(const [rl,rh,c] of regs)for(let d=0;d<3;d++)for(let s=0;s<2;s++){const at=s?rh[d]:rl[d];
      if([0,3,6].some(v=>Math.abs(T[v+d]-at)>=EPS))continue;
      const own=s?rh[d]==c[d]*5+5:rl[d]==c[d]*5;
      if(!own){const a2=(d+1)%3,b2=(d+2)%3,n=sg*((T[3+a2]-T[a2])*(T[6+b2]-T[b2])-(T[3+b2]-T[b2])*(T[6+a2]-T[a2]));if(s?n<=0:n>=0)continue}
      const fl=rl.slice(),fh=rh.slice();fl[d]=at-1;fh[d]=at+1;
      if(depth(T,fl,fh)>=EPS-1e-6){may=true;if(why)why.push(own?'edge':'out')}}
    return may?'may':'no'}
  self.__fs={place,cells,tris,det,truth,names,jt,ed};
  return 1})()`);

// 1. Every part.
const BOXES = +(process.env.BOXES || 48);
const [sk, sn] = (process.env.PARTS || '1/1').split('/').map(Number);
const ids = (await c.evaluate(`self.__beCupEditor.types().getAllParts().map(e=>e.configuration.id)`)).filter((_, i) => i % sn == sk - 1);
const tot = { placements: 0, half: 0, whole: 0, taken: 0, outside: 0, flatOut: 0, skipped: [], bad: [], pibMs: 0, truthMs: 0 };
const t0 = Date.now();
const CH = +(process.env.CHUNK || 40);
for (let i = 0; i < ids.length; i += CH) {
  const r = await c.evaluate(`(()=>{const {place,cells,tris,det,truth,names,jt}=self.__fs,B=${BOXES},res={placements:0,half:0,whole:0,taken:0,outside:0,flatOut:0,skipped:[],bad:[],pibMs:0,truthMs:0};
    const ids=${JSON.stringify(ids.slice(i, i + CH))};
    for(const id of ids){const fine=self.TM.fineOk(id),k=ids.indexOf(id)+${i};
      const plans=[[0,20,0,0,0],[0,20,0,1,0],[0,20,0,0.5,0]];
      if(fine)plans.push([0.5,20.5,0.5,0,0],[0.5,20.5,-0.5,1,0]);
      if(k%9==0)for(const ax of [1,2,3,4,5])plans.push([0,20,0,0,ax]);
      for(const [x,y,z,rot,ax] of plans){jt.clear();const q=place(id,x,y,z,rot,ax);if(!q){if(!ax)res.skipped.push([id,rot]);continue}
        const P=tris(q);if(!P){res.skipped.push([id,rot,'no shape']);continue}
        res.placements++;const cs=cells(q),sg=det(q)<0?-1:1;
        // drawn bounds and cells, in half tiles, one more each way
        const lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9];
        for(const T of P)for(let v=0;v<9;v+=3)for(let d=0;d<3;d++){lo[d]=Math.min(lo[d],T[v+d]);hi[d]=Math.max(hi[d],T[v+d])}
        for(const c of cs)for(let d=0;d<3;d++){lo[d]=Math.min(lo[d],c[d]*5);hi[d]=Math.max(hi[d],c[d]*5+5)}
        for(const [cell,key] of [[0.5,'half'],[1,'whole']]){const w=cell*5,a=lo.map(v=>Math.floor(v/w)-1),b=hi.map(v=>Math.ceil(v/w));
          const n=[0,1,2].map(d=>b[d]-a[d]),N=n[0]*n[1]*n[2],step=Math.max(1,Math.floor(N/B)),off=(k*7+Math.round(rot*6)+ax)%step;
          for(let f=off;f<N;f+=step){const ix=a[0]+f%n[0],iy=a[1]+Math.floor(f/n[0])%n[1],iz=a[2]+Math.floor(f/n[0]/n[1]);
            const bx=ix*cell,by=iy*cell,bz=iz*cell,t0=performance.now(),got=self.TM.partInBox(q,bx,by,bz,bx,by,bz,cell),t1=performance.now(),blo=[bx*5,by*5,bz*5],bhi=[bx*5+w,by*5+w,bz*5+w];
            const why=[],t=truth(P,cs,blo,bhi,sg,why);res.pibMs+=t1-t0;res.truthMs+=performance.now()-t1;res[key]++;if(got)res.taken++;
            const outside=!cs.some(c=>[0,1,2].every(d=>c[d]*5<bhi[d]&&c[d]*5+5>blo[d]));
            if(got&&outside)res.outside++;if(got&&t=='may'&&why.includes('out'))res.flatOut++;
            if((t=='must'&&!got)||(got&&t=='no'))res.bad.push({id,name:names[id],at:[x,y,z],rot,ax,cell,box:[bx,by,bz],got,t})}}}}
    jt.clear();return res})()`);
  for (const k of ['placements', 'half', 'whole', 'taken', 'outside', 'flatOut', 'pibMs', 'truthMs']) tot[k] += r[k];
  tot.skipped.push(...r.skipped); tot.bad.push(...r.bad);
  process.stdout.write(`\r${Math.min(i + CH, ids.length)}/${ids.length} parts, ${tot.placements} placements, ${tot.bad.length} bad, ${Math.round((Date.now() - t0) / 1000)} s   `);
}
console.log('');
console.log('placements', tot.placements, 'half-tile boxes', tot.half, 'whole-tile boxes', tot.whole, 'taken', tot.taken, 'taken out of own cells', tot.outside, 'flat faces facing out', tot.flatOut, 'ms in partInBox', Math.round(tot.pibMs), 'in the check', Math.round(tot.truthMs));
check('every part placed (all turns)', tot.skipped.length == 0, tot.skipped.slice(0, 20));
check('boxes agree with the drawn shape', tot.bad.length == 0, [tot.bad.length, tot.bad.slice(0, 25)]);
check('drawing out of a part\'s own cells is taken', tot.outside > 1000 / sn, tot.outside);

// 2. Particular cases.
const sc = await c.evaluate(`(()=>{const {place,cells,tris,jt}=self.__fs,P=__req(494).A,o={};
  const pib=(q,x,y,z,cell=0.5)=>self.TM.partInBox(q,x,y,z,x,y,z,cell);
  // a road: the half cell on its deck takes it, the one under its deck doesn't
  jt.clear();const r=place(P.Straight,0,0,0,0,0);
  o.roadOn=pib(r,0,0,0);o.roadUnder=pib(r,0,-0.5,0);o.roadOver=pib(r,0,0.5,0);
  // flat faces halfway up or across one of a part's cells, with the part on one side only within the cell: the box on the
  // other side, against the face, must stay empty, and the one behind it must take the part
  const cases=[];
  for(const e of self.__fs.ed.types().getAllParts()){if(cases.length>=400)break;const pid=e.configuration.id;jt.clear();const q=place(pid,0,0,0,0,0);if(!q)continue;
    const T=tris(q);if(!T)continue;const cs=cells(q),sg=self.__fs.det(q)<0?-1:1;
    for(const t of T)for(let d=0;d<3;d++){const v=t[d];if(Math.abs(t[3+d]-v)>1e-4||Math.abs(t[6+d]-v)>1e-4)continue;
      const f=v/5,h=Math.round(f*2)/2;if(Math.abs(f-h)>1e-4||Number.isInteger(h))continue;
      // the box cell the face's middle is over, either side
      const mid=[0,1,2].map(e=>(t[e]+t[3+e]+t[6+e])/3/5),a2=(d+1)%3,b2=(d+2)%3,n=sg*((t[3+a2]-t[a2])*(t[6+b2]-t[b2])-(t[3+b2]-t[b2])*(t[6+a2]-t[a2]));
      if(Math.abs(n)<0.5)continue;
      const box=mid.map(x=>Math.floor(x*2)/2),front=box.slice(),back=box.slice();front[d]=n>0?h:h-0.5;back[d]=n>0?h-0.5:h;
      if(!cs.some(c=>[0,1,2].every(e=>front[e]>=c[e]&&front[e]<c[e]+1)))continue;
      cases.push({id:pid,d,n:Math.sign(n),front,back,gf:pib(q,...front),gb:pib(q,...back),fr:self.__fs.truth(T,cs,front.map(x=>x*5),front.map(x=>x*5+2.5),sg,[])})}}
  o.cases=cases.length;
  // the front box may still hold something else of the part: only count it wrong when nothing else is drawn in it
  o.frontWrong=cases.filter(k=>k.gf&&k.fr=='no').slice(0,10);o.frontEmpty=cases.filter(k=>k.fr=='no').length;
  o.backMissing=cases.filter(k=>!k.gb).slice(0,10);
  // speed: 64 of the heaviest part in a row, a half-tile box over the near half of each
  jt.clear();let big=null,bn=0;for(const e of self.__fs.ed.types().getAllParts()){const S=self.TM.shapeTris(e);if(S&&S.length>bn){bn=S.length;big=e.configuration.id}}
  const q0=place(big,0,0,0,0,0),cs0=cells(q0),b=[0,1,2].map(d=>Math.min(...cs0.map(v=>v[d]))),B=[0,1,2].map(d=>Math.max(...cs0.map(v=>v[d]))),sz=B[2]-b[2]+1;jt.clear();
  for(let k=0;k<64;k++)place(big,0,0,k*sz,0,0);
  const x1=Math.max(b[0],Math.floor(((b[0]+B[0]+1)/2-0.5)*2)/2);
  const t0=performance.now();o.bigTaken=jt.getPartsWithin(b[0],b[1],b[2],x1,B[1]+0.5,B[2]+63*sz+0.5,0.5).length;o.bigMs=Math.round(performance.now()-t0);o.big=[big,bn/9];
  const t1=performance.now();o.emptyTaken=jt.getPartsWithin(40,0,0,40,0,0,0.5).length;o.emptyMs=Math.round(performance.now()-t1);
  jt.clear();return o})()`);
check('a road goes with the half cell on its deck', sc.roadOn && !sc.roadUnder, sc);
check('flat faces halfway through a cell were found', sc.cases > 50 && sc.frontEmpty > 10, [sc.cases, sc.frontEmpty]);
check('the air against a face halfway through a cell takes nothing', sc.frontWrong.length == 0, sc.frontWrong);
check('the half cell behind such a face takes the part', sc.backMissing.length == 0, sc.backMissing);
check('a half-tile box through 64 of the heaviest part is quick', sc.bigTaken == 64 && sc.bigMs < 1500 && sc.emptyMs < 50, [sc.bigTaken, sc.bigMs, sc.emptyTaken, sc.emptyMs]);
const errs = c.logs.filter((l) => /EXC|error/i.test(l) && !/Failed to connect|NETFAIL|favicon/.test(l)).slice(0, 8);
check('no errors', errs.length == 0, errs);
console.log(fails.length ? fails.length + ' failed' : 'all passed');
await c.close();
process.exit(fails.length ? 1 : 0);
