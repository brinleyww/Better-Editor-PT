// Auto deco: the calm island. One broad land, one main building behind the finish, a gate, a few houses, trees of one kind.
// tm_autodeco.js asks make() first; it answers only for roads and maps it is good at (the last part of this file), else the
// ordinary land is made. Loaded after tm_autodeco_estate_kit.js. Made by a script from several sources, not written by hand.
(function () {
const ROOT = typeof self != 'undefined' ? self : globalThis;
ROOT.TM = ROOT.TM || {};
const OWN = ROOT.TM.autodecoEstate.OWN;
// ---- land.js ----
(function (self, module, require) {
// The land under and round a road, for the clean design: one calm island with a finished rim, broad terraces, one pond, a rock mesa under long high
// stretches, a viaduct under short ones. Offers building plots, view lines and gate places (INTERFACE.md).
//   land({T, S, env, seed, ask}) -> plain data      T: engine.readTrack(road), S: engine.analyseLine(..).S, env: 0 summer, 1 winter, 2 desert
//   tools(L, {T, S}) -> functions that read it
(function(){'use strict';const root=typeof self!='undefined'?self:globalThis;const {max,min,floor,ceil,round,hypot,abs,sqrt,PI,sin,cos}=Math;
const COL=[{land:36,side:36,shore:3,water:37,rock:1,trim:3,pier:2},{land:2,side:2,shore:2,water:37,rock:1,trim:1,pier:1},{land:3,side:3,shore:3,water:37,rock:34,trim:3,pier:34}];
const BLOCK=29,HALF=53,DIRS=[[0,1],[1,0],[0,-1],[-1,0]],N4=[[1,0],[-1,0],[0,1],[0,-1]];
const FULL=5; // shapes of a square: 0 none, 1..4 half block turned 0..3, 5 whole
// which sides a half block closes: +x, -x, +z, -z
let LEGS=null;
const ys0=F=>{let n=0,a=0;for(const q of F)if(!q.air&&!q.loop){a++;if(q.y<1)n++}return n>a*.22};
const sizeOf=(w,d,k)=>k%2?[d,w]:[w,d];

// a very long or high road gets a leaner mountain, so that there are parts left for what stands on it
function land(o){const m=o.ask?.parts??13000;let y=0;for(const q of o.S)y=max(y,q.y);if(o.S.at(-1).s*y>9e4)return once(o,3);let r=once(o,0);if(r.parts.length>m)r=once(o,r.parts.length>m*1.7?3:r.parts.length>m*1.1?2:1);return r}
function once({T,S,env=0,seed=1,ask={}},lean){
 const TM=root.TM,E=TM.autodeco.engine,Z=TM.autodecoScenes,B=TM.autodecoBuilds,A=root.TM_AUTODECO,g=Z.shapes(),rnd=E.rng(seed*7919+13),P=COL[env]??COL[0];
 const road=new Z.Road({T,S}),F=road.f,free=new Z.Lay.Free(road,{T}),end=F.at(-1).s,stats={},nameAt=(x,y,z)=>g.nameOf(T.parts[T.road.get(E.K(x,y,z))].id);
 LEGS??=(()=>{const o=[null];for(let r=0;r<4;r++){const l=g.local({id:HALF,rot:r,axis:0,x:0,y:0,z:0}).v,s=[0,0,0,0];for(let i=0;i<l.length;i+=9){const c=a=>(l[i+a]+l[i+a+3]+l[i+a+6])/3,x=c(0),z=c(2);if(x>1.99)s[0]=1;if(x<-1.99)s[1]=1;if(z>1.99)s[2]=1;if(z<-1.99)s[3]=1}o.push(s)}o.push([1,1,1,1]);return o})();
 // ---- the squares: 4 by 4 tiles on the road's own grid; the fields lie on knots 2 tiles apart
 const mode=a=>{const n=[0,0,0,0];for(const p of T.parts)if(p.id<1000)n[((p[a]%4)+4)%4]++;return n.indexOf(max(...n))},mx=mode('x'),mz=mode('z');
 let bx0=1e9,bx1=-1e9,bz0=1e9,bz1=-1e9;for(const q of F)bx0=min(bx0,q.x-8),bx1=max(bx1,q.x+8),bz0=min(bz0,q.z-8),bz1=max(bz1,q.z+8);
 const PAD=104,x0=floor((bx0-PAD-mx)/8)*8+mx-2,z0=floor((bz0-PAD-mz)/8)*8+mz-2,nx=2*ceil((bx1+PAD-x0)/8),nz=2*ceil((bz1+PAD-z0)/8),N=nx*nz,GX=2*nx+1,GZ=2*nz+1,M=GX*GZ;
 const cell=(x,z)=>{const i=floor((x-x0)/4),j=floor((z-z0)/4);return i<0||j<0||i>=nx||j>=nz?-1:i*nz+j},CX=c=>x0+4*floor(c/nz)+2,CZ=c=>z0+4*(c%nz)+2;
 const TX=nx*4,TZ=nz*4,tile=(x,z)=>{const i=floor(x)-x0,j=floor(z)-z0;return i<0||j<0||i>=TX||j>=TZ?-1:i*TZ+j};
 const knot=(x,z)=>{const i=round((x-x0)/2),j=round((z-z0)/2);return i<0||j<0||i>=GX||j>=GZ?-1:i*GZ+j},KX=k=>x0+2*floor(k/GZ),KZ=k=>z0+2*(k%GZ);
 // ---- distances (in tiles) from the knots marked in m
 const edt=(()=>{const L=max(GX,GZ),f=new Float64Array(L),v=new Int32Array(L),z=new Float64Array(L+1);
  const one=(d,o,st,n)=>{for(let q=0;q<n;q++)f[q]=d[o+q*st];let k=-1;for(let q=0;q<n;q++){if(f[q]>=1e9)continue;let s=-1e20;while(k>=0){const r=v[k];s=((f[q]+q*q)-(f[r]+r*r))/(2*q-2*r);if(s<=z[k])k--;else break}k++;v[k]=q;z[k]=k?s:-1e20;z[k+1]=1e20}if(k<0)return;for(let q=0,i=0;q<n;q++){while(z[i+1]<q)i++;const r=v[i];d[o+q*st]=(q-r)*(q-r)+f[r]}};
  return m=>{const d=new Float32Array(M);let any=false;for(let i=0;i<M;i++)m[i]?(d[i]=0,any=true):d[i]=1e9;if(!any)return d.fill(999);for(let i=0;i<GX;i++)one(d,i*GZ,1,GZ);for(let j=0;j<GZ;j++)one(d,j,GZ,GX);for(let i=0;i<M;i++)d[i]=2*sqrt(d[i]);return d}})();
 const dist=pts=>{const m=new Uint8Array(M);for(let i=0;i<pts.length;i+=2){const k=knot(pts[i],pts[i+1]);if(k>=0)m[k]=1}return edt(m)};
 const close=(v,c)=>{const m=new Uint8Array(M);for(let i=0;i<M;i++)m[i]=v[i]>0;const d=edt(m);for(let i=0;i<M;i++)m[i]=d[i]>=c;const o=edt(m);for(let i=0;i<M;i++)o[i]=d[i]>=c?-d[i]:o[i]-c;return o};
 const open=(v,c)=>{const m=new Uint8Array(M);for(let i=0;i<M;i++)m[i]=v[i]<=0;const d=edt(m);for(let i=0;i<M;i++)m[i]=d[i]>=c;const o=edt(m);for(let i=0;i<M;i++)o[i]=min(v[i],c-o[i]);return o};
 const blur=(v,r=2,n=2)=>{let a=v;const w=2*r+1;for(let t=0;t<n;t++){const o=new Float32Array(M),q=new Float32Array(M);for(let i=0;i<GX;i++){let s=0;const at=j=>a[i*GZ+max(0,min(GZ-1,j))];for(let j=-r;j<=r;j++)s+=at(j);for(let j=0;j<GZ;j++){o[i*GZ+j]=s/w;s+=at(j+r+1)-at(j-r)}}for(let j=0;j<GZ;j++){let s=0;const at=i=>o[max(0,min(GX-1,i))*GZ+j];for(let i=-r;i<=r;i++)s+=at(i);for(let i=0;i<GX;i++){q[i*GZ+j]=s/w;s+=at(i+r+1)-at(i-r)}}a=q}return a};
 const join=(v,o,a=0)=>{for(let i=0;i<M;i++)if(o[i]+a>v[i])v[i]=o[i]+a},cut=(v,d,a)=>{for(let i=0;i<M;i++)if(d[i]-a<v[i])v[i]=d[i]-a};
 const ph=[rnd()*9,rnd()*9,rnd()*9,rnd()*9],wave=(x,z,a)=>a*(sin(x/23+ph[0])*cos(z/27+ph[1])+.6*sin(z/16+ph[2]+x/37)*cos(x/21+ph[3]));
 // ---- which road tiles are driven; the rest is art: it is left as it is, but nothing carries it
 const drv=new Set();for(const q of F){if(q.air){for(let e=-6.5;e<=6.5;e+=.7){const x=floor(q.x-q.hz*e),z=floor(q.z+q.hx*e);for(let y=floor(q.y)+1;y>q.y-14;y--)if(T.road.has(E.K(x,y,z))){drv.add(E.K(x,y,z));break}}continue}for(const sg of [1,-1]){const [ux,uz]=road.normal(q,sg),w=min(14,sg>0?q.R:q.L)+.5;for(let e=0;e<=w;e+=.7)for(const a of [-.6,.1,.8]){const x=floor(q.x+ux*e+q.hx*a),z=floor(q.z+uz*e+q.hz*a);for(let y=floor(q.y)-2;y<=floor(q.y)+1;y++){const k=E.K(x,y,z);if(T.road.has(k))drv.add(k)}}}}
 // ---- how high the land may come: under and beside every road, and out of the way of the car
 const cap=new Float32Array(TX*TZ).fill(99),deckLo=new Float32Array(N).fill(99),deckHi=new Float32Array(N).fill(-1),cover=new Uint16Array(N),tiles=[],art=[];
 for(const [x,y,z] of T.roadTiles){const n=nameAt(x,y,z),d=drv.has(E.K(x,y,z));if(/^Pillar/.test(n)||(/Pillar/.test(n)&&T.road.has(E.K(x,y+1,z))))continue;const c=cell(x,z);if(c<0)continue;
  for(let a=-1;a<=1;a++)for(let e=-1;e<=1;e++){const t=tile(x+a,z+e);if(t>=0)cap[t]=min(cap[t],y)}
  if(d){deckLo[c]=min(deckLo[c],y);deckHi[c]=max(deckHi[c],y);cover[c]|=1<<((x-CX(c)+2)*4+z-CZ(c)+2);tiles.push(x+.5,y,z+.5)}else art.push(x+.5,y,z+.5)}
 // a square wholly under one flat deck that no way runs beneath: earth there is out of everybody's way, whatever the wide berth round steep faces says
 const lids=new Map();for(const [x,y,z] of T.roadTiles){const c=cell(x,z);if(c<0)continue;let m=lids.get(c);if(!m)lids.set(c,m=new Map());m.set(y,(m.get(y)??0)|1<<((x-CX(c)+2)*4+z-CZ(c)+2))}
 const lid=new Float32Array(N).fill(-1),roofed=new Float32Array(N);for(const [c,m] of lids){const y=min(...m.keys());let n=0;for(let v=m.get(y);v;v>>=1)n+=v&1;if(n==16)lid[c]=y,roofed[c]=y+1;else if(n>=8)lid[c]=y-1} // under a half covered square a layer stays open
 for(const q of F){const c=cell(q.x,q.z),i=floor(c/nz),j=c%nz;for(let a=-3;a<=3;a++)for(let e=-3;e<=3;e++){const d=(i+a)*nz+j+e;if(lid[d]>q.y+.02&&hypot(CX(d)-q.x,CZ(d)-q.z)<(q.air?6:lid[d]>q.y+.9?3.5:min(9,max(q.L,q.R))+2))lid[d]=-1}}
 const un=k=>[floor(k/8192)-4096,(k%8192)-4096];
 for(const [k,l] of free.c){const t=tile(...un(k));if(t<0)continue;for(let i=0;i<l.length;i+=2)cap[t]=min(cap[t],floor(l[i]+.05))}
 for(const [k,l] of free.edge){const t=tile(...un(k));if(t>=0)for(const h of l)cap[t]=min(cap[t],floor(h+.07))}
 for(let i=0;i<cap.length;i++)cap[i]=max(0,cap[i]);
 const under=lam=>{const m=new Uint8Array(M);let n=0;for(let t=0;t<cap.length;t++)if(cap[t]<lam){const k=knot(floor(t/TZ)+x0+.5,(t%TZ)+z0+.5);m[k]=1;n++}return n?edt(m):null};
 // the same without small single spots (a few low pieces in a field of decks): those get no wide berth, so the floor round them stays whole
 const wideUnder=lam=>{const seen=new Uint8Array(cap.length),m=new Uint8Array(M);let n=0;for(let t0=0;t0<cap.length;t0++){if(seen[t0]||cap[t0]>=lam)continue;const b=[t0];seen[t0]=1;for(let i=0;i<b.length;i++){const t=b[i],z=t%TZ;for(const d of [z?t-1:-1,z<TZ-1?t+1:-1,t-TZ,t+TZ])if(d>=0&&d<cap.length&&!seen[d]&&cap[d]<lam)seen[d]=1,b.push(d)}if(b.length<90)continue;n++;for(const t of b)m[knot(floor(t/TZ)+x0+.5,(t%TZ)+z0+.5)]=1}return n?edt(m):null};
 // ---- the levels. Broad terraces first: few of them, each as near under as much road as can be; then narrow shoulders that take the road down from one to the next
 const carried=q=>!q.air&&!q.loop&&abs(q.slope)<.75,OFF=[12,9,8,6][lean],BROAD=[23,22,18,8][lean],NEAR=[17,14,11,9][lean],ys=F.filter(carried).map(q=>max(0,floor(q.y+.1))),base=(()=>{ // where flights and rides would cut the turf open in many places the island lies on the floor itself: no trench, no slot, one calm sheet
   const p=[],w=[];for(let i=0;i<tiles.length;i+=3){p.push(tiles[i],tiles[i+2]);if(tiles[i+1]<1)w.push(tiles[i],tiles[i+2])}const a=dist(p),l=dist(w);let n=0,c=0,e=0;for(let t=0;t<cap.length;t++){const k=knot(floor(t/TZ)+x0+.5,(t%TZ)+z0+.5);if(a[k]>14)continue;n++;if(cap[t]<1){e++;if(l[k]>3)c++}}
   return c>n*.012?0:e>n*.03||ys0(F)?1:2})(),topY=max(...ys),nS=F.length;
 // beside a road on the floor the land is one layer high, so that the driver looks over it
 const main=[base];if(topY>=5){const hist=new Float64Array(topY+2);for(const y of ys)hist[y]++;const H=topY-base,want=max(7,min(22,H/3.2)),lam=nS*want*want/(2*max(8,H))*.7;
  const cost=(a,b)=>{let s=0;for(let y=a;y<b&&y<=topY;y++)s+=hist[y]*min(30,y-a);return s},best=new Float64Array(topY+3).fill(1e18),prev=new Int32Array(topY+3).fill(-1);best[base]=0;let fin=null;
  for(let a=base;a<=topY;a++){if(best[a]>1e17)continue;const e=best[a]+cost(a,topY+1);if(!fin||e<fin.e)fin={e,a};for(let b=a+4;b<=topY;b++){const v=best[a]+cost(a,b)+lam;if(v<best[b])best[b]=v,prev[b]=a}}
  const l=[];for(let a=fin.a;a>base;a=prev[a])l.unshift(a);main.push(...l)}
 for(let k=1;k<=main.length;k++){const a=main[k-1],b=main[k]??topY+1,n=ceil((b-a-(main[k]?6:10))/[20,24,30,38][lean]);if(b-a>[26,30,36,44][lean])for(let i=1;i<n+(main[k]?0:1);i++)main.splice(k++,0,round(a+(b-a)*i/(main[k]!=null&&b!=topY+1?n:n+1)))}
 // where the author's own pieces hang in the air a terrace stays under them
 const near0=(()=>{const p=[];for(let i=0;i<tiles.length;i+=3)p.push(tiles[i],tiles[i+2]);return dist(p)})();
 for(let k=1;k<main.length;k++){const hit=y=>{const s=new Set();for(let i=0;i<art.length;i+=3)if(art[i+1]<y){const n=knot(art[i],art[i+2]);if(n>=0&&near0[n]<24)s.add(n)}return s.size};const all=near0.reduce((s,d)=>s+(d<24?1:0),0);while(main[k]>base&&hit(main[k])>all*.03)main[k]--}
 for(let k=main.length-1;k>0;k--)if(main[k]-main[k-1]<4)main.splice(main[k-1]==base&&k==1?1:k-1,1);
 let dy=0,ds=0;for(let i=1;i<F.length;i++)if(carried(F[i])&&F[i].y>8)dy+=abs(F[i].y-F[i-1].y),ds+=F[i].s-F[i-1].s;const STEP=max([6,7,8,9][lean],min(9,round(20*dy/max(1,ds)))),levels=[];main.forEach((a,k)=>{levels.push({y:a,main:k+1});const b=main[k+1]??topY+1;const n=max(1,round((b-a)/STEP));for(let i=1;i<n||(!main[k+1]&&i<=n);i++){const y=main[k+1]?a+round((b-a)*i/n):a+i*STEP;if(y<=topY&&y-a>=5)levels.push({y,main:0})}});
 stats.main=main.join();
 const quant=y=>{let r=0;levels.forEach((l,i)=>{if(l.y<=y+.2)r=i});return r};
 // ---- where the road stands on the land, and where it is too short a hop for that: there a viaduct carries it
 const over=F.map(q=>{let b=base;for(const m of main)if(m<=q.y+.2)b=m;return carried(q)?floor(q.y+.1)-b:-1}),hop=new Uint8Array(F.length);
 for(let i=0;i<F.length;i++){if(over[i]<6)continue;let j=i;while(j+1<F.length&&(over[j+1]>=6))j++;if(F[j].s-F[i].s<64&&max(...over.slice(i,j+1))>=10)for(let k=i;k<=j;k++)hop[k]=1;i=j}
 // a deck over another road cannot stand on earth either
 for(let i=0;i<F.length;i++)if(over[i]>=6&&!hop[i]){const t=tile(F[i].x,F[i].z);if(t>=0&&cap[t]<F[i].y-4){for(let k=i-6;k<=i+6;k++)if(k>=0&&k<F.length&&over[k]>=6)hop[k]=1}}
 stats.hop=hop.reduce((a,b)=>a+b,0);
 const hopTile=new Set();F.forEach((q,i)=>{if(hop[i])for(const sg of [1,-1]){const [ux,uz]=road.normal(q,sg),w=(sg>0?q.R:q.L)+.5;for(let e=0;e<=w;e+=.7)hopTile.add(floor(q.x+ux*e)+','+floor(q.z+uz*e))}});
 const deckOver=lam=>{const p=[];for(let i=0;i<tiles.length;i+=3)if(tiles[i+1]>=lam-.2&&!hopTile.has(floor(tiles[i])+','+floor(tiles[i+2])))p.push(tiles[i],tiles[i+2]);return p};
 const flyPts=[];for(const q of F)if(q.air)flyPts.push(q.x,q.z);
 const roadPts=[];for(let i=0;i<tiles.length;i+=3)roadPts.push(tiles[i],tiles[i+2]);const dRoad=dist([...roadPts,...flyPts]),dDeck=dist(roadPts),artPts=[];for(let i=0;i<art.length;i+=3)artPts.push(art[i],art[i+2]);const dArt=dist(artPts);
 const dAll=dRoad.map((d,i)=>min(d,dArt[i]+3));
 // ---- where the driver looks: every 6 tiles; more to the point on long straights, before a crest and at the finish
 const look=[];{let s=-9;for(const q of F)if(q.s-s>=6&&!q.loop){s=q.s;let e=q.i;while(e<F.length-1&&F[e].hx*q.hx+F[e].hz*q.hz>.97)e++;const run=F[e].s-q.s;look.push({x:q.x,z:q.z,y:q.y,hx:q.hx,hz:q.hz,s:q.s,seen:0,wt:1+min(1,run/80)+(q.s>end-70?1.6:0)+(q.air?.4:0)})}}
 const view=(l,x,z,y,k,near,fr,wide)=>{const dx=x-l.x,dz=z-l.z,d=hypot(dx,dz);if(d<near||d>fr)return 0;const c=(dx*l.hx+dz*l.hz)/d;if(c<cos(wide))return 0;const f=-(dx*DIRS[k][0]+dz*DIRS[k][1])/d;return l.wt*c*c*(f>.25?1:.5)*(1-.6*(d-near)/(fr-near))/(1+abs(y-l.y)/22)};
  {const seen=new Set(),big=[];const has=new Map();for(let i=0;i<art.length;i+=3){const k=floor(art[i]/6)+','+floor(art[i+2]/6);has.set(k,(has.get(k)??0)+1)}for(const k0 of has.keys()){if(seen.has(k0))continue;const b=[k0];seen.add(k0);let n=0;for(let i=0;i<b.length;i++){n+=has.get(b[i]);const [x,z]=b[i].split(',').map(Number);for(let a=-1;a<2;a++)for(let e=-1;e<2;e++){const k=(x+a)+','+(z+e);if(has.has(k)&&!seen.has(k))seen.add(k),b.push(k)}}if(n>=90)for(const k of b){const [x,z]=k.split(',').map(Number);big.push(x*6+3,z*6+3)}}
  if(big.length){const d=dist(big);for(let i=0;i<M;i++)dAll[i]=min(dAll[i],max(0,d[i]-9));stats.heaps=big.length/2}}
 const roomy=(x,z,w,d,gap)=>{let m=1e9;const c=knot(x,z);if(c<0||dAll[c]<gap)return -1;for(let a=x-w/2;a<=x+w/2;a+=4)for(let e=z-d/2;e<=z+d/2;e+=4){const k=knot(a,e);if(k<0||dAll[k]<gap)return -1;if(dAll[k]<m)m=dAll[k]}return m};
 const nearY=(()=>{const c=new Float32Array(N).fill(-1);return(x,z)=>{const i=cell(x,z);if(c[i]>=0)return c[i];let m=1e9,y=0;for(let j=0;j<F.length;j+=2){const q=F[j];if(!carried(q))continue;const d=(q.x-x)**2+(q.z-z)**2;if(d<m)m=d,y=q.y}return c[i]=max(0,y)}})();
 const plotY=(x,z)=>{const y=nearY(x,z);return y<main[0]+4?0:quant(y)};
 // the lines the driver looks along at the finish and on straights: what stands in one stands exactly in its middle, or clearly beside it
 const axes=[];{let i=0;while(i<F.length){const q=F[i];if(!q.on||q.air||q.r||q.loop){i++;continue}let n=i;while(n+1<F.length&&F[n+1].on&&F[n+1].k==q.k&&!F[n+1].r&&!F[n+1].air&&!F[n+1].loop)n++;const e=F[n];if(e.s-q.s>=28||n>F.length-4)axes.push({x:e.x,z:e.z,hx:round(e.hx),hz:round(e.hz),finish:n>F.length-4?1:0});i=n+1}}
 // the middle of the finish b across the road; parts side by side are one finish
 const finMid=(b,hx)=>{if(b.axis)return hx?b.z:b.x;const q=g.box(b),v=hx?[b.z+q[2],b.z+q[5]]:[b.x+q[0],b.x+q[3]];for(let n=1;n;){n=0;for(const p of T.parts){if(p==b||p.id>=1000||p.axis||p.y!=b.y||!/Finish/.test(g.nameOf(p.id))||abs(hx?p.x-b.x:p.z-b.z)>1)continue;const u=g.box(p),lo=hx?p.z+u[2]:p.x+u[0],hi=hx?p.z+u[5]:p.x+u[3];if(lo<v[1]+1.6&&hi>v[0]-1.6&&(lo<v[0]-.1||hi>v[1]+.1)&&hi-lo+v[1]-v[0]<40)v[0]=min(v[0],lo),v[1]=max(v[1],hi),n=1}}return(v[0]+v[1])/2};
 {const e=F.at(-1);let m=60,b=null;for(const p of T.parts)if(p.id<1000&&/Finish/.test(g.nameOf(p.id))){const d=hypot(p.x-e.x,p.z-e.z)+abs(p.y-e.y);if(d<m)m=d,b=p}const a=axes.find(a=>a.finish);if(b&&a){if(a.hx)a.z=finMid(b,a.hx);else a.x=finMid(b,a.hx);stats.finish=[+a.x.toFixed(3),+a.z.toFixed(3),a.hx,a.hz].join()}}
 const axisOf=(x,z,k)=>{let r=null;for(const a of axes){const u=(x-a.x)*a.hx+(z-a.z)*a.hz,v=(x-a.x)*-a.hz+(z-a.z)*a.hx;if(u<8||u>130||abs(v)>=12)continue;if(abs(v)>2.01||DIRS[k][0]*a.hx+DIRS[k][1]*a.hz>-.9){return{on:-1}}const m=a.hx?a.z:a.x;if(!a.finish&&abs(m-round(m))>.25)return{on:-1};if(!r||a.finish)r={on:1,finish:a.finish,cx:+(a.hx?x:a.x).toFixed(3),cz:+(a.hz?z:a.z).toFixed(3)}}return r??{on:0}};
 const plots=[],apart=(x,z,w,d,gap)=>plots.every(p=>abs(p.x-x)>=(p.W+w)/2+gap||abs(p.z-z)>=(p.D+d)/2+gap);
 const GAP=7,cen=[(bx0+bx1)/2,(bz0+bz1)/2],ext=max(bx1-bx0,bz1-bz0),toEye=(x,z)=>max(0,min(1,((x-cen[0])+(z-cen[1]))/ext+.1)); // the editor looks from +x +z: nothing tall before its eye
 // ask.vary: the seed takes one of the few best places that lie apart, not always the first. ask.story: the main building is seen from several stretches, nearer each time, and stands near the end of the drive
 const tail=F.filter((q,i)=>i%6==0&&q.s>end*.62),story=(x,z,y,k)=>{let runs=0,last=-99,d0=0,d1=0,n=1e9;for(const l of look){if(view(l,x,z,y+4,k,24,180,.5)<.15)continue;const d=hypot(x-l.x,z-l.z);if(l.s-last>36)runs++;if(!d0)d0=d;d1=d;last=l.s}for(const q of tail)n=min(n,hypot(q.x-x,q.z-z));return(1+.2*min(4,max(0,runs-1)))*(n<48?1.3:n<80?1:.35)*(d1<d0?1.15:1)};
 const search=(w,d,o)=>{const all=[];const bp0=search1(w,d,o,all);if(!ask.vary||!bp0)return bp0;all.sort((a,b)=>b.score-a.score);const l=[];for(const c of all){if(c.score<bp0.score*(o.keep??.7))break;if(l.every(p=>hypot(p.x-c.x,p.z-c.z)>=30))l.push(c);if(l.length>3)break}return l[floor(rnd()*l.length)]};
 const search1=(w,d,o,all)=>{let bestS=o.least,bp=null;for(let k=0;k<4;k++){const [W,D]=sizeOf(w,d,k);for(let x=x0+40+W/2%4;x<x0+TX-40;x+=4)for(let z=z0+40+D/2%4;z<z0+TZ-40;z+=4){const m=roomy(x,z,W,D,GAP);if(m<0||m>o.reach||!apart(x,z,W,D,o.gap))continue;const lv=plotY(x,z),y=levels[lv].y;if(y>20&&m>12)continue;const aim=axisOf(x,z,k);if(aim.on<0)continue;let s=0;for(const l of look)s+=view(l,x,z,y+4,k,o.near,o.far,o.wide)*(l.seen?o.again:1);if(o.y)s*=o.y(y);s*=(1-.25*(m-GAP)/o.reach)*(1-o.eye*toEye(x,z));if(DIRS[k][0]+DIRS[k][1]>0)s*=1.12;if(aim.on)s*=aim.finish?1.3:1.1;s/=1+max(0,y-24)/24;if(o.story&&ask.story&&s>bestS*.3)s*=story(x,z,y,k);if(ask.vary&&s>bestS*.7)all.push({x,z,k,w,d,W,D,lv,score:s,on:aim.on,cx:aim.cx??x,cz:aim.cz??z});if(s>bestS)bestS=s,bp={x,z,k,w,d,W,D,lv,score:s,on:aim.on,cx:aim.cx??x,cz:aim.cz??z}}}return bp};
 const mark=(p,far_,wide)=>{let b=0;p.seen=0;for(const l of look){const v=view(l,p.x,p.z,levels[p.lv].y+4,p.k,14,far_,wide);if(v>.15){p.seen+=6;l.seen++}if(v>b)b=v,p.eye={x:+l.x.toFixed(2),y:+l.y.toFixed(2),z:+l.z.toFixed(2),s:round(l.s)}}};
 // the end of the drive has a goal: the main building stands behind the finish, on its line, its front to the driver; how far behind is the seed's choice
 let fin=axes.find(a=>a.finish);let finY=F.at(-1).y;if(!fin){let e=null;for(const q of F)if(!q.loop&&end-q.s<40&&max(abs(q.hx),abs(q.hz))>.97)e=q;if(e){fin={x:e.x,z:e.z,hx:round(e.hx),hz:round(e.hz)};finY=min(finY,e.y);let m=30,b=null;for(const p of T.parts)if(p.id<1000&&/Finish/.test(g.nameOf(p.id))){const f=F.at(-1),d=hypot(p.x-f.x,p.z-f.z)+abs(p.y-f.y);if(d<m)m=d,b=p}if(b){if(fin.hx)fin.z=finMid(b,1);else fin.x=finMid(b,0)}}}
 const goal=(w,d)=>{if(!fin||!ask.goal)return null;const k=DIRS.findIndex(o=>o[0]==-fin.hx&&o[1]==-fin.hz),[W,D]=sizeOf(w,d,k),l=[],e=F.at(-1);let near=0;for(let u=d/2+6;u<d/2+76;u++){const x=fin.x+fin.hx*u,z=fin.z+fin.hz*u,sx=fin.hx?x:x0+W/2%4+4*round((x-x0-W/2%4)/4),sz=fin.hz?z:z0+D/2%4+4*round((z-z0-D/2%4)/4);if(fin.hx?abs((x-x0-W/2)%4)>.5&&abs((x-x0-W/2)%4)<3.5:abs((z-z0-D/2)%4)>.5&&abs((z-z0-D/2)%4)<3.5)continue;
   const X=x0+W/2%4+4*round((sx-x0-W/2%4)/4),Zz=z0+D/2%4+4*round((sz-z0-D/2%4)/4);if(roomy(X,Zz,W,D,GAP)<0)continue;if(near&&u>near+24)break;near||=u;let lv=finY<main[0]+4?0:quant(max(0,finY));l.push({x:X,z:Zz,k,w,d,W,D,lv,score:3,on:1,cx:+(fin.hx?X:fin.x).toFixed(3),cz:+(fin.hz?Zz:fin.z).toFixed(3)});if(l.length>3)break}return l.length?l[floor(rnd()*l.length)]:null};
 for(const [w,d] of ask.mains??[ask.main??[44,36],[32,28],[24,20]]){const p=goal(w,d);if(p){p.role='main';plots.push(p);mark(p,140,.5);stats.goal=1;break}}
 if(!plots.length)for(const [w,d] of ask.mains??[ask.main??[44,36],[32,28],[24,20]]){const p=search(w,d,{story:1,keep:.45,least:.5,reach:26,gap:0,near:24,far:180,wide:.55,again:1,eye:.4});if(p){p.role='main';plots.push(p);mark(p,140,.5);break}}
 // a street: both sides of one straight stretch are kept for a row of house fronts each, right outside the car's space
 if(ask.street){let best=null;const mp=plots.find(p=>p.role=='main');let i=0;while(i<F.length){const q=F[i],ok=o=>o.on&&!o.air&&!o.r&&!o.loop&&o.k==q.k&&abs(o.slope)<.2&&max(o.L,o.R)<=16;if(!ok(q)){i++;continue}let n=i;while(n+1<F.length&&ok(F[n+1])&&abs(F[n+1].y-q.y)<3)n++;const a=i;i=n+1;if(F[n].s-q.s<20||F[n].s<30)continue;
   for(let u=a;u<n;u+=4){let e=u;while(e<n&&F[e].s-F[u].s<52)e++;const len=4*floor((F[e].s-F[u].s)/4);if(len<20)break;const m=F[(u+e)>>1],l=[];for(const sg of [1,-1]){const [ux,uz]=road.normal(m,sg),k=DIRS.findIndex(o=>o[0]==-round(ux)&&o[1]==-round(uz));if(k<0)continue;let w=0;for(let t=u;t<=e;t++)w=max(w,sg>0?F[t].R:F[t].L);let hit=null;for(let W_=len;W_>=20&&!hit;W_-=4)for(let g0=4;g0<=11&&!hit;g0++){const [W,D]=sizeOf(W_,20,k),al=(v,o,S)=>o+S/2%4+4*round((v-o-S/2%4)/4),X=al(m.x+ux*(w+g0+10),x0,W),Z_=al(m.z+uz*(w+g0+10),z0,D);
      if(abs((X-m.x)*ux+(Z_-m.z)*uz)-10<w+3.5)continue;let r=true;for(let x=X-W/2+2;x<X+W/2&&r;x+=4)for(let z=Z_-D/2+2;z<Z_+D/2;z+=4){const kn=knot(x,z);if(kn<0||dAll[kn]<4.5){r=false;break}}if(!r||!apart(X,Z_,W,D,3))continue;const lv=plotY(m.x,m.z);if(m.y-levels[lv].y>7)continue;let full=true;for(let x=X-W/2+.5;x<X+W/2&&full;x++)for(let z=Z_-D/2+.5;z<Z_+D/2;z++)if(cap[tile(x,z)]<levels[lv].y){full=false;break}if(!full)continue;
      if(mp&&look.filter(q=>{const dx=mp.x-q.x,dz=mp.z-q.z,t=((X-q.x)*dx+(Z_-q.z)*dz)/(dx*dx+dz*dz);return view(q,mp.x,mp.z,mp.y,mp.k,20,180,.6)>.15&&t>0&&t<1&&hypot(q.x+dx*t-X,q.z+dz*t-Z_)<11}).length>4)continue;hit={x:X,z:Z_,k,w:W_,d:20,W,D,lv,score:1,on:0,cx:X,cz:Z_,role:'street',eye:{x:+m.x.toFixed(2),y:+m.y.toFixed(2),z:+m.z.toFixed(2),s:round(m.s)},seen:6}}if(hit)l.push(hit)}
    if(!l.length)continue;const v=(l.reduce((s,p)=>s+p.w,0)+(l.length>1?30:0))*(m.s>end*.15&&m.s<end*.8?1.2:1)*(.85+.3*rnd());if(!best||v>best.v)best={v,l}}}
  if(best){plots.push(...best.l);stats.street=best.l.map(p=>p.w).join('+')+'@'+best.l[0].eye.s}}
 // one pond where the drive sees it, as large as there is room for; a bay of it may lie under a jump
 let pond=null;for(const [w,d] of [[64,44],[52,36],[40,28],[32,22]]){let bestS=.8;for(let k=0;k<2;k++){const [W,D]=sizeOf(w,d,k);for(let x=x0+44;x<x0+TX-44;x+=4)for(let z=z0+44;z<z0+TZ-44;z+=4){const m=roomy(x,z,W,D,9);if(m<0||m>16||!apart(x,z,W,D,8))continue;let s=0;for(const l of look)s+=view(l,x,z,0,0,8,90,.95)*(l.y>2?1.4:1);s*=1-.3*toEye(x,z);if(nearY(x,z)>12)s*=.4;if(s>bestS)bestS=s,pond={x,z,W,D}}}if(pond)break}
 const dRect=(p,gap)=>{const o=new Float32Array(M);for(let i=0;i<M;i++){const a=max(0,abs(KX(i)-p.x)-p.W/2),e=max(0,abs(KZ(i)-p.z)-p.D/2);o[i]=gap-(a||e?hypot(a,e):0)}return o};
 if(pond)plots.push({...pond,pond:1});
 const most=(ask.groups??max(2,min(5,round(end/130))));for(let n=0;n<most;n++){if(ask.groups==null&&plots.filter(p=>!p.pond&&levels[p.lv].y>20).length>2)break;let p=null;for(const q of ask.smalls??[ask.small??[40,16]]){p=search(...q,{least:1.6,reach:16,gap:20,near:14,far:95,wide:.6,again:.25,eye:.6});if(p)break}if(!p)break;p.role='group';plots.push(p);mark(p,85,.55)}
 if(pond)plots.splice(plots.findIndex(p=>p.pond),1);
 plots.forEach((p,i)=>{p.id=i;p.y=levels[p.lv].y});
 const pondF=pond&&(()=>{const v=new Float32Array(M);for(let i=0;i<M;i++){const x=KX(i),z=KZ(i),u=(x-pond.x)/(pond.W/2),w=(z-pond.z)/(pond.D/2);v[i]=min(20,(1-Math.pow(u**4+w**4,.25))*min(pond.W,pond.D)/2+wave(x*1.7,z*1.7,2.4))}return v})();
 // ---- gate places: straight level road with free ground on both sides
 const gates=[];{for(const q of F){if(!q.on||q.air||q.r||q.s<24||end-q.s<12||q.i<9||q.i>F.length-10)continue;if(gates.some(o=>abs(o.s-q.s)<110||hypot(o.x-q.x,o.z-q.z)<64)||gates.length>=5)continue;let ok=true;for(let e=-8;e<=8&&ok;e++){const o=F[q.i+e];if(!o.on||o.k!=q.k||abs(o.y-q.y)>.6||o.air||o.r||max(o.L,o.R)>9||hop[o.i])ok=false}if(!ok)continue;
   const ns=q.k%2==0,c0=cell(q.x,q.z),i0=floor(c0/nz),j0=c0%nz,u=ns?j0:i0,v=ns?i0:j0,lat=(ns?q.x:q.z)-(ns?x0:z0),lo=floor((lat-max(q.L,q.R)-2)/4)-1,hi=ceil((lat+max(q.L,q.R)+2)/4);const cells=[];for(const b of [lo-1,hi])for(let a=0;a<2;a++)for(let t=0;t<2;t++)cells.push(ns?(b+a)*nz+u+t:(u+t)*nz+b+a);
   const dy=floor(q.y+.1),lv=dy>=base?quant(dy):-1,y=lv<0?0:levels[lv].y;if(dy-y>5||cells.some(c=>{for(let a=0;a<4;a++)for(let e=0;e<4;e++)if(cap[tile(CX(c)-2+a+.1,CZ(c)-2+e+.1)]<y)return true;return dAll[knot(CX(c),CZ(c))]<2||plots.some(p=>abs(p.x-CX(c))<p.W/2+4&&abs(p.z-CZ(c))<p.D/2+4)||pondF&&pondF[knot(CX(c),CZ(c))]>-6}))continue;
   for(const c of cells)for(let a=0;a<4;a++)for(let e=0;e<4;e++){const t=tile(CX(c)-2+a+.1,CZ(c)-2+e+.1);cap[t]=min(cap[t],y)}
   const at=b=>({x:ns?x0+4*b+4:x0+4*u+4,z:ns?z0+4*u+4:z0+4*b+4,W:8,D:8,y});const o0=ns?x0:z0;gates.push({s:round(q.s),x:+q.x.toFixed(3),y:dy,z:+q.z.toFixed(3),k:q.k,along:ns?'z':'x',open:[o0+4*(lo+1),o0+4*hi],clear:7,feet:[at(lo-1),at(hi)],lv,cells})}}
 // ---- the land comes up to the road: long shoulders of rock with turf on top on the outside of its bends, open country on the other side
 const ridge=[],shoulders=[];{const pt=(q,sg,o)=>{const [ux,uz]=road.normal(q,sg),w=(sg>0?q.R:q.L)+o;return[q.x+ux*w,q.z+uz*w]},mainP=plots.find(p=>p.role=='main'),eyes=mainP?look.filter(l=>view(l,mainP.x,mainP.z,mainP.y+4,mainP.k,20,180,.6)>.1):[];
  const okAt=(q,sg)=>okOff(q,sg,14)?14:okOff(q,sg,11)?11:0,okOff=(q,sg,o)=>{if(q.air||q.loop||q.r&&(q.r.kind=='climb'||q.r.side==sg)||(sg>0?q.R:q.L)>20||hop[q.i]||q.s<14||end-q.s<20)return false;const [x,z]=pt(q,sg,o),k=knot(x,z);if(k<0||dAll[k]<o-5)return false;if(plots.some(p=>abs(p.x-x)<p.W/2+o-1&&abs(p.z-z)<p.D/2+o-1)||pondF&&pondF[k]>-14||gates.some(g=>hypot(g.x-x,g.z-z)<24))return false;
   return!eyes.some(l=>{const dx=mainP.x-l.x,dz=mainP.z-l.z,u=((x-l.x)*dx+(z-l.z)*dz)/(dx*dx+dz*dz);return u>0&&u<1&&hypot(l.x+dx*u-x,l.z+dz*u-z)<13})};
  let i=0,last=0;while(i<F.length){let best=null;for(const sg of [1,-1]){let j=i,gapN=0,l=[],turn=0;while(j<F.length&&F[j].s-F[i].s<84){if(okAt(F[j],sg)){l.push(j);gapN=0}else if(++gapN>3)break;if(j)turn+=(F[j].hx*F[j-1].hz-F[j].hz*F[j-1].hx);j++}if(!l.length)continue;const len=F[l.at(-1)].s-F[l[0]].s,[ux,uz]=road.normal(F[i],sg),out=(ux*F[i].hz-uz*F[i].hx)*turn<0?1:0;const v=len*(abs(turn)>.5?(out?1.5:.7):sg==last?.9:1);if(len>=26&&(!best||v>best.v))best={v,l,sg,len}}
   if(!best||(stats.shoulder??0)>end*[.6,.3,.12,.05][lean]){i+=4;continue}const lay=(l,sg)=>{for(const j of l){const o=okAt(F[j],sg),[x,z]=pt(F[j],sg,o),y=F[j].r?min(F[j].y,F[j].r.foot??F[j].y):F[j].y;ridge.push([x,z,y,-1,o-4])}shoulders.push([round(F[l[0]].s),round(F[l.at(-1)].s),sg]);stats.ridges=(stats.ridges??0)+1};lay(best.l,best.sg);last=best.sg;
   // some stretches run between two banks
   if(rnd()<.45){const l=[];let g_=0;for(let j=best.l[0];j<=best.l.at(-1);j++){if(okAt(F[j],-best.sg)){l.push(j);g_=0}else if(++g_>3){if(l.length&&F[l.at(-1)].s-F[l[0]].s>=26)break;l.length=0;g_=0}}if(l.length&&F[l.at(-1)].s-F[l[0]].s>=26)lay(l,-best.sg)}
   const e=F[best.l.at(-1)].s+16;stats.shoulder=(stats.shoulder??0)+best.len;while(i<F.length&&F[i].s<e)i++}
  if(ridge.length){const need=max(...ridge.map(q=>q[2]))+7;while(levels.at(-1).y<need-1)levels.push({y:min(round(need),levels.at(-1).y+8),main:0});ridge.forEach(q=>{let b=null;for(const l of levels)if(l.y>=q[2]+4&&l.y<=q[2]+11)b=l.y;q[3]=b??-1})}}
 // ---- the land as smooth fields, one for each level: positive inside. O: the outline, Q: what the road and the water cut out of it
 const nm=levels.length,G=[],O=[],Q=[];const wv=new Float32Array(M);for(let i=0;i<M;i++)wv[i]=wave(KX(i),KZ(i),2.5);
 // a high side has a broad shelf every 22 layers or so, never one sheer face
 const shelf=new Float32Array(nm);{let a=0;for(let k=nm-2;k>0;k--){if(levels[k].main){a=0;continue}a+=levels[k+1].y-levels[k].y;if(a>=22&&levels[k].y>=10)shelf[k]=[21,20,18,0][lean],a=0}}
 // but none in the view from the last of the drive to the main building
 const sight=new Uint8Array(M);{const m=plots.find(p=>p.role=='main');if(m){const l=[];for(const q of F)if(end-q.s<70)for(let t=0;t<=1;t+=.05)l.push([q.x+(m.x-q.x)*t,q.z+(m.z-q.z)*t]);const d=dist(l.flat());for(let i=0;i<M;i++)if(d[i]<26)sight[i]=1}}
 for(let k=nm-1;k>=0;k--){const l=levels[k],lam=l.y;let v;
  if(k==0){v=dRoad.map(d=>NEAR+9-d);for(const p of plots)join(v,dRect(p,14));if(pond)join(v,pondF,4);for(let j=1;j<nm;j++)if(levels[j].main){join(v,O[j],OFF+2);break}if(nm>1)join(v,O[1],OFF);v=close(v,30);for(let i=0;i<M;i++)v[i]+=wv[i]}
  else{const pts=deckOver(lam),R=l.main?NEAR:7;v=pts.length?dist(pts).map(d=>R-d):new Float32Array(M).fill(-99);for(const p of plots)if(p.lv>=k)join(v,dRect(p,p.lv==k||l.main?8:6));for(const q of gates)if(q.lv>=k)for(const f of q.feet)join(v,dRect(f,4));
   for(const R_ of [10,7]){const p=ridge.filter(q=>q[3]>=lam&&q[4]==R_).flatMap(q=>[q[0],q[1]]);if(p.length)join(v,dist(p).map(d=>R_-d))}if(O[k+1]){join(v,O[k+1],0);if(shelf[k])for(let i=0;i<M;i++)if(!sight[i]&&O[k+1][i]+shelf[k]>v[i])v[i]=O[k+1][i]+shelf[k]}if(l.main)for(let j=k+1;j<nm;j++)if(levels[j].main){join(v,O[j],BROAD);break}v=close(v,l.main?20:9)}
  v=blur(v,k?l.main?3:1:6,2);O[k]=v;
  let q=new Float32Array(M).fill(30);if(pond&&(l.main||!k))cut(q,pondF.map(d=>-d),k?10:5);const u=under(lam);if(u)cut(q,u,l.main?(k?1:3):5);if(l.main&&k){const w=wideUnder(lam);if(w)cut(q,w,10)};
  // a trench a car never drives in opens to a broad dip: no narrow cut under a flight
  if(k){const reg=new Uint8Array(M),cut_=[];for(let i=0;i<M;i++){if(min(v[i],q[i])>0)reg[i]=1;else if(v[i]>0)cut_.push(i)}if(cut_.length){const d=edt(reg),big=new Uint8Array(M);let any=0;for(let i=0;i<M;i++)if(!reg[i]&&d[i]>=11)big[i]=any=1;const b=any?edt(big):null,nar=new Uint8Array(M);let n=0;for(const i of cut_)if((!b||b[i]>13)&&dDeck[i]>7)nar[i]=1,n++;if(n>6){const e=edt(nar);for(let i=0;i<M;i++)if(dDeck[i]>5&&e[i]<9)q[i]=min(q[i],e[i]-9)}}}
  if(l.main){const w=v.map((d,i)=>min(d+14,q[i]));const o=open(w,k?7:5);for(let i=0;i<M;i++)if(w[i]>0)q[i]=min(q[i],o[i])}
  Q[k]=q;G[k]=v.map((d,i)=>min(d,q[i]))}
 // ---- from the fields to squares: the outline turns only every 16 tiles, broad terraces every 8, shoulders and cuttings every 4
 const HAS=[0,1,2,3].map(r=>{const s=LEGS[r+1];return[[0,0],[0,1],[1,0],[1,1]].map(([a,e])=>+(s[a?0:1]||s[e?2:3]))}); // which corners a half block holds
 const bad=(c,sh,lam)=>{const x=CX(c)-2,z=CZ(c)-2;for(let a=0;a<4;a++)for(let e=0;e<4;e++){if(sh!=FULL){const s=LEGS[sh],u=s[0]?a:3-a,w=s[2]?e:3-e;if(u+w<3)continue}if(cap[tile(x+a+.1,z+e+.1)]<lam)return true}return false};
 const fits=(c,sh,lam)=>{if(!sh)return 0;if(!bad(c,sh,lam))return sh;if(sh!=FULL)return 0;for(let r=1;r<=4;r++)if(!bad(c,r,lam))return r;return 0};
 const shape=(v,lam,q)=>{const o=new Uint8Array(N),st=q*2;if(q==4){v=v.slice();const I=floor((GX-1)/st),J=floor((GZ-1)/st),at=(i,j)=>i<0||j<0||i>I||j>J?0:v[i*st*GZ+j*st]>0?1:0;for(let t=0;t<6;t++){const ch=[];for(let i=0;i<=I;i++)for(let j=0;j<=J;j++){let n=0,m=0;for(let a=-1;a<2;a++)for(let e=-1;e<2;e++)if(a||e){n+=at(i+a,j+e);if(!a||!e)m+=at(i+a,j+e)}const on=at(i,j);if(!on&&(n>=5||at(i-1,j)&&at(i+1,j)||at(i,j-1)&&at(i,j+1)))ch.push([i,j,1]);else if(on&&n<=2)ch.push([i,j,-1])}if(!ch.length)break;for(const [i,j,x] of ch)v[i*st*GZ+j*st]=x}
  {const ch=[];for(let i=0;i<=I;i++)for(let j=0;j<=J;j++)if(at(i,j)&&v[i*st*GZ+j*st]<14){let n=0;for(let a=-1;a<2;a++)for(let e=-1;e<2;e++)if(a||e)n+=at(i+a,j+e);if(n<=3)ch.push(i*st*GZ+j*st)}for(const k of ch)v[k]=-1}}
 for(let i=0;i+q<=nx;i+=q)for(let j=0;j+q<=nz;j+=q){const at=(a,e)=>v[(2*i+a*st)*GZ+2*j+e*st]>0?1:0,k=[at(0,0),at(0,1),at(1,0),at(1,1)],n=k[0]+k[1]+k[2]+k[3];if(n<3)continue;
   let r=-1;if(n==3)r=HAS.findIndex(h=>h.every((b,t)=>b==k[t]));
   for(let a=0;a<q;a++)for(let e=0;e<q;e++){let s=FULL;if(r>=0){const L=LEGS[r+1],u=q==1?0:(L[0]?a:q-1-a)+(L[2]?e:q-1-e);s=u<q-1?0:u==q-1?r+1:FULL}const c=(i+a)*nz+j+e;o[c]=lam<0?s:fits(c,s,lam)}}return o};
 const both=(a,b,lam)=>a.map((s,c)=>{const t=b[c],m=s==FULL?t:t==FULL||s==t?s:0;return fits(c,m,lam)});
 const comps=(is)=>{const seen=new Uint8Array(N),l=[];for(let c=0;c<N;c++){if(seen[c]||!is(c))continue;const b=[c];seen[c]=1;for(let n=0;n<b.length;n++){const i=floor(b[n]/nz),j=b[n]%nz;for(const [a,e] of N4){const I=i+a,J=j+e;if(I<0||J<0||I>=nx||J>=nz)continue;const d=I*nz+J;if(!seen[d]&&is(d))seen[d]=1,b.push(d)}}l.push(b)}return l};
 const tidy=(o,lam,few,hole)=>{for(const b of comps(c=>o[c]>0))if(b.length<few&&!b.some(c=>plots.some(p=>abs(p.x-CX(c))<p.W/2&&abs(p.z-CZ(c))<p.D/2)))for(const c of b)o[c]=0;for(const b of comps(c=>o[c]!=FULL)){if(b.length>hole)continue;if(b.some(c=>bad(c,FULL,lam)))continue;for(const c of b)o[c]=FULL}return o};
 // the knots a shape covers, and a shape of the same outline d tiles further out
 const knots=o=>{const m=new Uint8Array(M);for(let c=0;c<N;c++){const s=o[c];if(!s)continue;const i=floor(c/nz)*2,j=(c%nz)*2,L=LEGS[s];for(let a=0;a<3;a++)for(let e=0;e<3;e++)if(s==FULL||(L[0]?a:2-a)+(L[2]?e:2-e)>=2)m[(i+a)*GZ+j+e]=1}return m};
 // water: one smooth sheet, its shore a ring of the same width all round
 let WA=new Uint8Array(N),dWater=null;if(pond){WA=shape(blur(pondF,2,2),1,2);const b=comps(c=>WA[c]>0).sort((a,b)=>b.length-a.length);for(const l of b.slice(1))for(const c of l)WA[c]=0;if((b[0]?.length??0)<12)pond=null,WA.fill(0);else dWater=edt(knots(WA))}
 const LV=[{y:1,main:1,shore:1},...levels],SH=[null];
 for(let k=0;k<nm;k++){const l=levels[k],lam=l.y;let q=Q[k];if(dWater&&!k)q=q.map((d,i)=>min(d,dWater[i]-5));SH.push(tidy(both(shape(O[k].map(d=>d+(k?l.main?3:1.5:6)),-1,k?l.main?2:1:4),shape(l.main?blur(q,2,1).map((d,i)=>min(d,q[i]+2)+3):q.map(d=>d+1),-1,l.main?2:1),lam),lam,l.main?12:3,l.main?30:12))}
 // plots stand on whole squares
 const plotC=new Int8Array(N).fill(-1);for(const p of plots)for(let x=p.x-p.W/2+2;x<p.x+p.W/2;x+=4)for(let z=p.z-p.D/2+2;z<p.z+p.D/2;z+=4){const c=cell(x,z);plotC[c]=p.lv;for(let k=1;k<=nm;k++)if(k>p.lv+1)SH[k][c]=0;else if(!bad(c,FULL,LV[k].y))SH[k][c]=FULL}
 // no narrow ledges: what a level leaves of the one below it is three squares wide or it goes
 const sound=(o,lam)=>{for(let c=0;c<N;c++){const s=o[c];if(!s||s==FULL)continue;const L=LEGS[s],i=c-(c%nz);if(!((L[0]?o[c+nz]:o[c-nz])==FULL&&(L[2]?o[c+1]:o[c-1])==FULL))o[c]=0}return o};
 const bank=ridge.length?(()=>{const d=dist(ridge.flatMap(q=>[q[0],q[1]])),m=new Uint8Array(N);for(let c=0;c<N;c++)m[c]=d[knot(CX(c),CZ(c))]<=11?1:0;return m})():null;
 const nearBank=c=>ridge.some(q=>q[3]>0&&abs(H[c]-q[3])<=1&&hypot(q[0]-CX(c),q[1]-CZ(c))<=13);
 for(let k=nm;k>1;k--){const o=SH[k],up=SH[k+1]??new Uint8Array(N),w=lean>1?3:LV[k].main?5:4,led=new Uint8Array(N),keep=new Uint8Array(N);for(let c=0;c<N;c++)led[c]=o[c]==FULL&&up[c]!=FULL||plotC[c]>=0&&plotC[c]+1>=k?1:0;
  for(let i=0;i+w<=nx;i++)for(let j=0;j+w<=nz;j++){let a=1;for(let u=0;u<w&&a;u++)for(let e=0;e<w;e++)if(!led[(i+u)*nz+j+e]){a=0;break}if(a)for(let u=0;u<w;u++)for(let e=0;e<w;e++)keep[(i+u)*nz+j+e]=1}
  if(bank)for(let i=0;i+3<=nx;i++)for(let j=0;j+3<=nz;j++){let a=1;for(let u=0;u<3&&a;u++)for(let e=0;e<3;e++){const c=(i+u)*nz+j+e;if(!led[c]||!bank[c]){a=0;break}}if(a)for(let u=0;u<3;u++)for(let e=0;e<3;e++)keep[(i+u)*nz+j+e]=1}
  for(let c=0;c<N;c++)if(o[c]&&!keep[c])o[c]=up[c];
  for(const b of comps(c=>o[c]&&!up[c]))if(b.length<(bank&&b.some(c=>bank[c])?15:LV[k].main?36:20)&&!b.some(c=>plotC[c]>=0))for(const c of b)o[c]=0;sound(o)}
 // a level never stands out over the one below it
 for(let k=LV.length-1;k>1;k--)for(let c=0;c<N;c++){const a=SH[k][c],b=SH[k-1][c];if(!a||b==FULL||a==b)continue;const s=a==FULL||b?FULL:a;SH[k-1][c]=fits(c,s,LV[k-1].y)==s?s:a}
 // no lone pillar: a small piece of land that would stand more than ten layers over all that is round it stays a low mound, the road over it hangs free
 {const at=(c,k)=>{let y=0;for(let q=1;q<k;q++)if(SH[q][c]==FULL)y=LV[q].y;return y};for(let k=2;k<=nm;k++)for(const b of comps(c=>SH[k][c]>0)){if(b.length>=44||b.some(c=>plotC[c]>=0))continue;const own=new Set(b);let y=0;for(const c of b)for(const d of [c-1,c+1,c-nz,c+nz])if(!own.has(d)&&d>=0&&d<N)y=max(y,at(d,k));if(LV[k].y-y>10){for(const c of b)for(let q=k;q<=nm;q++)SH[q][c]=0;stats.pillars=(stats.pillars??0)+1}}}
 // where two sides of a square stand higher a half block cuts the corner, so that edges run straight or at 45 degrees; high rock stays square
 for(let k=2;k<=nm;k++){const o=SH[k],f=(c)=>o[c]==FULL,lam=LV[k].y;for(let c=nz+1;c<N-nz-1;c++){if(o[c]&&!(o[c]!=FULL))continue;let y=0;for(let q=1;q<k;q++)if(SH[q][c]==FULL)y=LV[q].y;o[c]=0;if(lam-y>13||WA[c]||plotC[c]>=0)continue;const n=[f(c+nz),f(c-nz),f(c+1),f(c-1)];if(n[0]==n[1]||n[2]==n[3])continue;for(let r=1;r<5;r++)if(!!LEGS[r][0]==n[0]&&!!LEGS[r][2]==n[2]&&!bad(c,r,lam)){let ok=SH[k-1][c]==FULL||SH[k-1][c]==r;if(ok)o[c]=r}}}
 {const m=knots(SH[1]);if(dWater){const w=knots(WA);for(let i=0;i<M;i++)m[i]|=w[i]}const d=edt(m),v=d.map(q=>7-q),u=under(1);SH[0]=shape(v,-1,1);if(u)SH[0]=both(SH[0],shape(u.map(q=>q-2),-1,1),1);for(let c=0;c<N;c++){const w=WA[c];if(w==FULL)SH[0][c]=0;else if(w)SH[0][c]=bad(c,FULL,1)?0:(w-1+2)%4+1;else if(SH[1][c]==FULL)SH[0][c]=base?FULL:0;else if(!base&&SH[1][c]&&SH[0][c]==FULL)SH[0][c]=(SH[1][c]+1)%4+1}
  tidy(SH[0],1,6,0);const was=SH[0].slice();for(let c=0;c<N;c++)if(WA[c])SH[0][c]=FULL;tidy(SH[0],1,0,12);for(let c=0;c<N;c++)if(WA[c])SH[0][c]=was[c]}
 // ---- squares to parts
 const out=[],put=(id,x,y,z,rot,axis,color,w)=>out.push({id,x,y,z,rot,axis,color,w}),H=new Float32Array(N),kind=new Uint8Array(N),K1=LV.length;
 const wallOf=B.solid('Block',[1,4,4]),wallAl=B.solid('Block',[4,4,1]),pc=(p,x,y,z,color,w)=>({id:p.id,x:round(x-p.lo[0]),y:round(y-p.lo[1]),z:round(z-p.lo[2]),rot:p.rot,axis:p.axis,color,w});
 for(let c=0;c<N;c++){for(let k=0;k<K1;k++)if(SH[k][c]==FULL)H[c]=LV[k].y;kind[c]=H[c]>0||SH[1][c]==FULL?1:0}
 // no slot one square wide between two higher ones
 const capC=c=>{let m=99;const x=CX(c)-2,z=CZ(c)-2;for(let a=0;a<4;a++)for(let e=0;e<4;e++)m=min(m,cap[tile(x+a+.1,z+e+.1)]);return m};
 for(let n=0;n<3;n++)for(let c=nz+1;c<N-nz-1;c++){if(WA[c]||plotC[c]>=0||deckLo[c]<90&&deckLo[c]-H[c]<3)continue;const e=d=>max(H[d],deckHi[d]),y=max(min(e(c-1),e(c+1)),min(e(c-nz),e(c+nz)));if(y<=H[c]||y-H[c]>14)continue;let h=min(y,capC(c));while(h>H[c]&&free.hit({id:BLOCK,x:CX(c),y:h-1,z:CZ(c),rot:0,axis:0,w:'land:top'}))h--;if(h>H[c]&&(base||H[c]>0)){H[c]=h;kind[c]=1}}
 // how far down a side of a square is open: the neighbour's land that closes it
 const shut=(c,d)=>{const i=floor(c/nz)+N4[d][0],j=c%nz+N4[d][1];if(i<0||j<0||i>=nx||j>=nz)return 0;const n=i*nz+j;let y=H[n];for(let k=0;k<K1;k++)if(LV[k].y>y&&SH[k][n]&&LEGS[SH[k][n]][d^1])y=LV[k].y;return y};
 // sand lies only at the outer rim and round the water
 const sand=new Uint8Array(N);{const m=new Uint8Array(M);for(const b of comps(c=>!SH[0][c]&&!SH[1][c]&&!WA[c]))if(b.length>400)for(const c of b)m[knot(CX(c),CZ(c))]=1;const d=edt(m);for(let c=0;c<N;c++)if(d[knot(CX(c),CZ(c))]<=13||dWater&&dWater[knot(CX(c),CZ(c))]<=9||!base)sand[c]=1}
 // rock begins under the turf where a face is high
 const colAt=(y,top,lo,k)=>LV[0].y>y&&top<=1?P.shore:y<1&&top<=base?P.shore==P.land?P.land:P.side:top-lo>=5&&y<top-2?P.rock:P.land;
 let faces=0;for(let c=0;c<N;c++){const X=CX(c),Zc=CZ(c),h=H[c];
  if(h>0){const lows=[0,1,2,3].map(d=>shut(c,d)),lo=min(h-1,...lows);if(h<=1){const b=base==1?SH[1][c]:0,col=sand[c]?P.shore:P.land;if(b==FULL||col==P.land)put(BLOCK,X,0,Zc,0,0,P.land,'land:top');else if(b)put(HALF,X,0,Zc,b-1,0,P.land,'land:top'),put(HALF,X,0,Zc,(b+1)%4,0,col,'land:shore');else put(BLOCK,X,0,Zc,0,0,col,'land:shore')}else{
    const high=h-lo>=5,t0=high?h-2:min(lo,h-1);for(let y=t0;y<h;y++)if(y==h-1||lows.some(l=>l<=y))put(BLOCK,X,y,Zc,0,0,P.land,'land:top');
    const low=new Set();if(high)for(let d=0;d<4;d++){let a=lows[d];const b=h-2;if(a>=b)continue;faces++;if(b<4){continue}const foot=max(0,a-1);if(b-foot<4){for(let y=foot;y<b;y++)low.add(y);continue}for(let y=b-4;;y-=4){const Y=max(foot,y);put(...(p=>[p.id,p.x,p.y,p.z,p.rot,p.axis,p.color,p.w])(d<2?pc(wallOf,X+(d==0?1:-2),Y,Zc-2,P.rock,'land:rock'):pc(wallAl,X-2,Y,Zc+(d==2?1:-2),P.rock,'land:rock')));if(Y<=foot)break}}
    for(const y of low)put(BLOCK,X,y,Zc,0,0,P.rock,'land:rock');if(high&&h-2<4)for(let y=lo;y<h-2;y++)put(BLOCK,X,y,Zc,0,0,P.rock,'land:rock')}}
  // the cut corners over it
  let top=h,r=0;const st=[];for(let k=base==1&&SH[1][c]?1:0;k<K1;k++)if(LV[k].y>h&&SH[k][c]&&SH[k][c]!=FULL){st.push([top,LV[k].y,SH[k][c],k]);top=LV[k].y}
  if(st.length){if(!kind[c]||top>h)kind[c]=6;for(const [a,b,s,k] of st)for(let y=a;y<b;y++)put(HALF,X,y,Zc,s-1,0,k==0?(sand[c]?P.shore:P.land):top-h>=5&&y<top-2?P.rock:P.land,top<=1?'land:shore':top-h>=5&&y<top-2?'land:rock':'land:top')}}
 // the water fills what its shore leaves
 if(pond){let n=0;for(let c=0;c<N;c++){const w=WA[c];if(!w||bad(c,w,1))continue;put(w==FULL?BLOCK:HALF,CX(c),0,CZ(c),w==FULL?0:w-1,0,P.water,'land:water');H[c]=1;kind[c]=2;n++}stats.water=n;pond={...pond,squares:n,y:1}}
 const ctx={E,Z,B,A,g,T,F,road,free,P,N,nx,nz,x0,z0,cell,CX,CZ,H,kind,deckLo,deckHi,cover,lid,roofed,drv,cap,tile,TZ,out,put,pc,hop,over,stats,dAll,knot,LV,SH,K1,nameAt};
 stats.foot=main.length>1?P.rock:ask.foot;carry(ctx);delete stats.foot;const edges=rim(ctx);
 // ---- what the others read
 const Lr=data(ctx,{plots,gates,levels,main,edges,pond,look,G,GZ,end,dAll,seed,env});
 // ---- nothing in the way, nothing in the air, one colour in a plane
 {const full=new Set();for(const p of out)if(p.w=='land:edge'&&p.id==BLOCK)full.add(p.x+','+p.y+','+p.z);for(let i=out.length;i--;)if(out[i].id==HALF&&full.has(out[i].x+','+out[i].y+','+out[i].z))out.splice(i,1)}
 let parts=out.filter(p=>p.y>=0&&(p.lid||!free.hit(p)));stats.lid=0;for(const p of parts)if(p.lid){delete p.lid;stats.lid++}const hitBy={};for(const p of out)if(!p.lid&&free.hit(p)&&!parts.includes(p))hitBy[p.w]=(hitBy[p.w]??0)+1;stats.hit=JSON.stringify(hitBy);
 const L=Object.assign(Object.create(Z.Lay.prototype),{g,c:{T},road,F,out:parts,opt:{}});for(let n=0;n<4;n++){const fl=new Set(L.floating(parts));if(!fl.size)break;stats.floating=(stats.floating??0)+fl.size;parts=parts.filter(p=>!fl.has(p));L.out=parts}
 const by={};for(const p of parts)by[p.w]=(by[p.w]??0)+1;stats.by=JSON.stringify(by);stats.parts=parts.length;stats.lean=lean;stats.levels=levels.map(l=>(l.main?'':'.')+l.y).join(' ');
 const banks=[];if(bank)for(let c=0;c<N;c++)if(bank[c]&&kind[c]==1&&nearBank(c))banks.push(c);return{...Lr,shoulders,bank:banks,parts,stats}}

// ---- what carries the road where it lies over the land: a bank when low, a viaduct when high
function carry({E,B,A,g,T,F,road,free,P,N,nz,cell,CX,CZ,H,kind,deckLo,cover,lid,roofed,out,pc,stats}){
 const MASK=LEGS.map((L,r)=>{let m=0;if(r)for(let a=0;a<4;a++)for(let e=0;e<4;e++)if(r==FULL||(L[0]?a:3-a)+(L[2]?e:3-e)>=3)m|=1<<(a*4+e);return m}),bits=v=>{let n=0;while(v)n+=v&1,v>>=1;return n};
 const ax=new Int8Array(N).fill(-1),flat=new Uint8Array(N);for(const q of F){if(q.air||q.loop||abs(q.slope)>.75)continue;const w=max(q.L,q.R);for(let e=-min(14,w)+.3;e<min(14,w);e+=.8){const [ux,uz]=road.normal(q,1),c=cell(q.x+ux*e,q.z+uz*e);if(c<0||deckLo[c]>90||ax[c]>=0&&!q.on)continue;ax[c]=q.on?q.k%2:2;flat[c]=abs(q.slope)<.02?1:0}}
 for(const q of F)if(q.air)for(let e=-6.5;e<=6.5;e+=.8){const c=cell(q.x-q.hz*e,q.z+q.hx*e);if(c>=0&&ax[c]<0&&deckLo[c]<=q.y+1&&deckLo[c]>q.y-14)ax[c]=2}
 const gap=new Float32Array(N);for(let c=0;c<N;c++)if(ax[c]>=0&&deckLo[c]<99){gap[c]=deckLo[c]-H[c];kind[c]=gap[c]<=1?3:4}
 const ok=(p,c)=>!free.hit(p)||lid[c]>=0&&p.id==BLOCK&&p.x==CX(c)&&p.z==CZ(c)&&p.y+1<=lid[c]&&!F.some(q=>p.y+1>q.y-.1&&p.y<q.y+3&&hypot(max(0,abs(q.x-p.x)-2),max(0,abs(q.z-p.z)-2))<1.8)&&(p.lid=1); // earth under a deck, never where the car itself comes
 // the foot of a wall ride or a deck beside the way: low hollows under it are closed too
 for(let c=nz;c<N-nz;c++)if(ax[c]<0&&lid[c]>H[c]&&lid[c]-H[c]<6&&kind[c]!=2&&[1,-1,nz,-nz].some(d=>ax[c+d]>=0)){if(!kind[c])kind[c]=3;for(let y=H[c];y<lid[c];y++){const p={id:BLOCK,x:CX(c),y,z:CZ(c),rot:0,axis:0,color:P.land,w:'land:edge'};if(ok(p,c))out.push(p)}}
 const FOOT=stats.foot??P.pier,Bl=n=>B.solid('Block',n);let n=0;const wide=c=>{const s=ax[c]==0?nz:1;let k=1;for(const t of [s,-s])for(let e=1;e<8&&ax[c+t*e]>=0&&abs(deckLo[c+t*e]-deckLo[c])<=1;e++)k++;return k};
 const idx=c=>{const a=ax[c]==0?c%nz:floor(c/nz);return((a%3)+3)%3},st=c=>ax[c]==0?1:nz;
 const span=c=>ax[c]>=0&&ax[c]<2&&flat[c]&&gap[c]>=6;
 const okSpan=c=>{const s=st(c),p=c-idx(c)*s;for(let q=0;q<=3;q++){const e=p+q*s;if(!(ax[e]==ax[c]&&deckLo[e]==deckLo[c]&&flat[e]))return false}return true};
 const full=c=>!(span(c)&&idx(c)&&okSpan(c));
 // a raised foot is masonry under a layer of turf; on a map that lies on the floor it is masonry whole, or turf where it is one layer high all round. A square the deck only grazes stays open
 const tone=new Map(),low=c=>ax[c]>=0&&gap[c]>=1&&gap[c]<6&&cover[c]&&!(gap[c]>=2&&bits(cover[c])<6);for(let c0=0;c0<N;c0++){if(tone.has(c0)||!low(c0))continue;const b=[c0];tone.set(c0,0);let m=0;for(let i=0;i<b.length;i++){m=max(m,gap[b[i]]);for(const e of [1,-1,nz,-nz])if(!tone.has(b[i]+e)&&low(b[i]+e))tone.set(b[i]+e,0),b.push(b[i]+e)}const col=m>=(stats.main[0]=='0'?2:4)?FOOT:P.land;for(const c of b)tone.set(c,col)}
 const by=new Map();for(let c=0;c<N;c++){if(ax[c]<0||gap[c]<1)continue;const X=CX(c)-2,Zc=CZ(c)-2,d=deckLo[c],m=H[c],l=[],col=m>=10?P.rock:P.pier;
  if(d-m<6){if(!low(c))continue;for(let y=m;y<d;y++)l.push({id:BLOCK,x:CX(c),y,z:CZ(c),rot:0,axis:0,color:stats.main[0]=='0'?tone.get(c):y<d-1?tone.get(c):P.land,w:'land:edge'})}
  else if(full(c)){kind[c]=8;if(bits(cover[c])<16)l.push({id:BLOCK,x:CX(c),y:d-1,z:CZ(c),rot:0,axis:0,color:P.land,w:'land:edge'});for(const [e,s] of [[c-nz,0],[c+nz,1],[c-1,2],[c+1,3]]){if(ax[e]>=0&&full(e)&&deckLo[e]>=d&&H[e]<=m)continue;for(let y=d-(bits(cover[c])<16?5:4);;y-=4){const Y=max(m,y);l.push(s<2?pc(Bl([1,4,4]),X+(s?3:0),Y,Zc,col,'land:pier'):pc(Bl([4,4,1]),X,Y,Zc+(s==3?3:0),col,'land:pier'));if(Y<=m)break}}}
  else{kind[c]=8;n++;const side=idx(c)==1,ns=ax[c]==0;for(let t=0;t<4;t++){const D=ns?[1,4,4]:[4,4,1],at=(u,h)=>ns?[0,h,u]:[u,h,0];const p=B.solid('BlockInnerCorner',D,[at(side?0:1,1)],[at(side?1:0,0)]);l.push(pc(p,ns?X+t:X,d-4,ns?Zc:Zc+t,col,'land:pier'))}}
  by.set(c,l)}
 // a viaduct stands whole or not at all: where it cannot, the road hangs free as its author left it
 {const seen=new Set();for(const c0 of by.keys()){if(seen.has(c0))continue;const b=[c0];seen.add(c0);for(let i=0;i<b.length;i++)for(const e of [1,-1,nz,-nz]){const d=b[i]+e;if(by.has(d)&&!seen.has(d))seen.add(d),b.push(d)}const tall=b.filter(c=>gap[c]>=6);const no=new Set(tall.filter(c=>by.get(c).some(p=>!ok(p,c)))),miss=no.size;const deep=tall.reduce((s,c)=>max(s,gap[c]),0);
   if(tall.length&&(miss>tall.length*.2||deep>24)){for(const c of b){if(gap[c]<6)out.push(...by.get(c).filter(p=>ok(p,c)));else kind[c]=4}continue}for(const c of b)if(no.has(c))kind[c]=4;else out.push(...by.get(c).filter(p=>ok(p,c)))}}
 stats.arches=n;
 for(const p of T.parts){if(p.axis||p.id>=1000||!/Slope/.test(g.nameOf(p.id))||/Vertical|Wall|Tilt/.test(g.nameOf(p.id)))continue;const tw=A.twins?.[p.id];if(!tw)continue;for(const [I,dx,dy,dz,dr] of tw){const q=E.turnPart({id:I,x:p.x+dx,y:p.y+dy,z:p.z+dz,rot:dr||0,axis:0},p.rot||0,p.x,p.z),c=cell(q.x,q.z);if(c<0||ax[c]<0||deckLo[c]<1)continue;q.color=P.pier;q.w='land:under';if(ok(q,c)&&!F.some(o=>!o.air&&o.y<q.y+.6&&o.y>q.y-1&&hypot(max(0,abs(o.x-q.x)-2),max(0,abs(o.z-q.z)-2))<1.8))out.push(q)}}
 stats.ax=undefined}

// ---- a low kerb on the rim of a high shoulder, in long runs
function rim({B,F,road,free,P,N,nx,nz,cell,CX,CZ,H,kind,out,put,stats,SH,K1,LV}){
 const need=new Set(),edges=[];let run={1:null,'-1':null};for(const sg of [1,-1]){let r=null;const flush=()=>{if(r&&r.b.s-r.a.s>=24){edges.push({s0:round(r.a.s),s1:round(r.b.s),side:sg,kind:'kerb'});for(const c of r.c)need.add(c)}r=null};
  for(const q of F){let hit=null;if(!q.air&&!q.r&&!q.loop){const [ux,uz]=road.normal(q,sg),w=sg>0?q.R:q.L;let last=-1;for(let e=2;e<=13;e+=1){const c=cell(q.x+ux*(w+e),q.z+uz*(w+e));if(c<0)break;if(H[c]>q.y+1.5||H[c]<q.y-4){if(last>=0&&H[c]<H[last]-5)hit=last;break}if(kind[c]==1)last=c}}
   if(hit!=null){r??={a:q,b:q,c:new Set()};r.b=q;r.c.add(hit)}else if(r&&q.s-r.b.s>6)flush()}flush()}
 {const seen=new Set();for(const c0 of [...need]){if(seen.has(c0))continue;const b=[c0];seen.add(c0);for(let i=0;i<b.length;i++)for(const a of [-1,0,1])for(const e of [-1,0,1]){const d=b[i]+a*nz+e;if(need.has(d)&&!seen.has(d))seen.add(d),b.push(d)}if(b.length<10)for(const c of b)need.delete(c)}}
 // a kerb wall one layer high, a tile in from every open side
 let n=0;for(const c of need)N4.forEach(([a,e],d)=>{const o=c+a*nz+e;if(H[c]-(H[o]??0)<4||kind[o]==3||kind[o]==4||kind[o]==8)return;const p={id:B.solid('BlockBridge',[1,.392,4]).id,x:CX(c)+a,y:H[c],z:CZ(c)+e,rot:d<2?0:1,axis:0,color:P.trim,w:'land:kerb'};if(free.hit(p))return;out.push(p);n++});
 stats.kerb=n;return edges}

function data({F,road,x0,z0,nx,nz,N,H,kind,CX,CZ,cell,knot,stats,over,P,free,SH},{plots,gates,levels,main,edges,pond,G,GZ,end,dAll,seed,env}){
 const r2=v=>+v.toFixed(2),far=[],rimD=[];for(let c=0;c<N;c++){const k=knot(CX(c),CZ(c));far.push(round(dAll[k]*10)/10);rimD.push(max(0,round(G[0][k])))}
 const samples=[];let s=-9;for(const q of F)if(q.s-s>=2){s=q.s;const c=cell(q.x,q.z);samples.push({s:r2(q.s),x:r2(q.x),y:r2(q.y),z:r2(q.z),hx:r2(q.hx),hz:r2(q.hz),L:q.L,R:q.R,air:q.air?1:0,ride:q.r||q.loop?1:0,slope:r2(q.slope||0),flat:q.on?1:0,over:c<0?0:r2(q.y-H[c])})}
 for(let c=0;c<N;c++)if(kind[c]<=2&&free.c.size){const x=CX(c),z=CZ(c);if(F.some(q=>q.air&&abs(q.x-x)<5&&abs(q.z-z)<5)&&kind[c]!=2)kind[c]=5}
 // the ground ahead of the driver: how far he sees over it
 const sight=(q,h=1.2)=>{let e=4;for(;e<200;e+=4){const c=cell(q.x+q.hx*e,q.z+q.hz*e);if(c<0||H[c]>q.y+h)break}return e};
 const inLine=(q)=>{let b=-1,m=.93;for(const p of plots){const dx=p.x-q.x,dz=p.z-q.z,d=hypot(dx,dz);if(d<16||d>190)continue;const c=(dx*q.hx+dz*q.hz)/d;if(c>m)m=c,b=p.id}return b};
 const views=[],addV=(kindV,q)=>{if(views.some(v=>abs(v.s-q.s)<20))return;const v={kind:kindV,s:round(q.s),x:r2(q.x),y:r2(q.y),z:r2(q.z),hx:r2(q.hx),hz:r2(q.hz),len:sight(q),plot:inLine(q)};views.push(v)};
 {const l=F[F.length-1],e=F[max(0,F.length-30)];addV('finish',e.r||e.loop?l:e)}
 for(let i=3;i<F.length;i++)if(F[i].air&&!F[i-1].air&&!F[i-1].loop)addV('air',F[i-1]);
 for(let i=8;i<F.length-8;i++){const q=F[i];if(q.air||q.r||q.loop)continue;if((F[i-6].y<q.y-1)&&F[i+6].y<=q.y+.2&&abs(F[i+4].y-q.y)<.6&&F[i-1].y<q.y-.05)addV('crest',q)}
 {let i=0;while(i<F.length){const q=F[i];if(!q.on||q.air||q.r){i++;continue}let n=i;while(n+1<F.length&&F[n+1].on&&F[n+1].k==q.k&&!F[n+1].r)n++;if(F[n].s-q.s>=28)addV('straight',q);i=n+1}}
 const ord={finish:0,crest:1,air:2,straight:3};views.sort((a,b)=>(b.plot>=0)-(a.plot>=0)||ord[a.kind]-ord[b.kind]||b.len-a.len);
 // the outline as closed lines along the outer squares
 const isl=c=>c>=0&&(SH[0][c]||SH[1][c]||kind[c]==2),ed=new Map();for(let i=0;i<nx;i++)for(let j=0;j<nz;j++){if(!isl(i*nz+j))continue;const X=x0+4*i,Z_=z0+4*j,o=(a,e)=>i+a<0||j+e<0||i+a>=nx||j+e>=nz||!isl((i+a)*nz+j+e),add=(a,b)=>ed.set(a.join(),[...(ed.get(a.join())??[]),b]);if(o(0,-1))add([X,Z_],[X+4,Z_]);if(o(1,0))add([X+4,Z_],[X+4,Z_+4]);if(o(0,1))add([X+4,Z_+4],[X,Z_+4]);if(o(-1,0))add([X,Z_+4],[X,Z_])}
 const outline=[];while(ed.size){const [k0]=ed.keys();let p=k0.split(',').map(Number);const l=[];for(;;){const n=ed.get(p.join());if(!n)break;const q=n.shift();if(!n.length)ed.delete(p.join());l.push(p);p=q}const t=l.filter((q,i)=>{const a=l.at(i-1),b=l[(i+1)%l.length];return!((a[0]==q[0]&&q[0]==b[0])||(a[1]==q[1]&&q[1]==b[1]))});const area=abs(t.reduce((s,q,i)=>{const b=t[(i+1)%t.length];return s+q[0]*b[1]-q[1]*b[0]},0)/2);if(area>200)outline.push({t,area})}
 outline.sort((a,b)=>b.area-a.area);stats.islands=outline.length;
 return{env,seed,grid:{x0,z0,nx,nz},H:[...H],kind:[...kind],far,rim:rimD,road:samples,length:r2(end),levels:levels.map(l=>l.y),mains:main,colours:{...P},
  plots:plots.map(p=>({id:p.id,role:p.role,x:p.x,z:p.z,y:p.y,w:p.w,d:p.d,W:p.W,D:p.D,k:p.k,on:p.on,cx:p.cx,cz:p.cz,front:DIRS[p.k],eye:p.eye??null,seen:p.seen??0,score:r2(p.score),s:p.eye?.s??0,dist:p.eye?round(hypot(p.eye.x-p.x,p.eye.z-p.z)):0,high:p.y>=6?1:0})),
  views,gates:gates.map(({cells,lv,...q})=>({...q,on:1,cx:q.x,cz:q.z})),outline:outline.map(o=>o.t),pond:pond??null,edges}}

function tools(L,{T,S}){const Z=root.TM.autodecoScenes,road=new Z.Road({T,S}),free=new Z.Lay.Free(road,{T}),{x0,z0,nx,nz}=L.grid;
 const cell=(x,z)=>{const i=floor((x-x0)/4),j=floor((z-z0)/4);return i<0||j<0||i>=nx||j>=nz?-1:i*nz+j},ground=(x,z)=>{const c=cell(x,z);return c<0?0:L.H[c]};
 return{road,free,cell,ground,at:c=>[x0+4*floor(c/nz)+2,z0+4*(c%nz)+2],hit:p=>free.hit(p),
  flat(x,z,W,D){let h=null;for(let a=x-W/2+.5;;a=min(a+3,x+W/2-.5)){for(let e=z-D/2+.5;;e=min(e+3,z+D/2-.5)){const c=cell(a,e);if(c<0||L.kind[c]!=1)return -1;if(h==null)h=L.H[c];else if(h!=L.H[c])return -1;if(e>=z+D/2-.5)break}if(a>=x+W/2-.5)break}return h},
  sees(q,x,y,z){const dx=x-q.x,dy=y-q.y-1,dz=z-q.z,n=ceil(hypot(dx,dz)/3);for(let i=1;i<n;i++){const t=i/n;if(ground(q.x+dx*t,q.z+dz*t)>q.y+1+dy*t+.2)return false}return true}}}
root.TM&&(root.TM.cleanLand={land,tools});if(typeof module!='undefined')module.exports={land,tools}})();
})(OWN);
// ---- design.js ----
(function (self, module, require) {
// The clean map: one calm island (land.js), one main building on the best view line, one gate, a few house groups round a square, one large thing at
// the road where the drive would be empty for long, trees of one kind in rows and groves. All buildings are of one idea (arch_*.js).
//   plan({T, S, env, theme, seed, precision, stock, wish}) -> {parts, stats: {story, ...}, placed}
//   T: engine.readTrack(road), S: engine.analyseLine(..).S, env 0 summer, 1 winter, 2 desert, theme 'autumn' for red woods. Plain data, no functions.
(function(){'use strict';const root=typeof self!='undefined'?self:globalThis;const {max,min,floor,ceil,round,hypot,abs,sign,PI,cos,sin}=Math;
if(typeof require!='undefined'){if(!root.TM.cleanLand)require('./land.js');if(!root.TM.cleanArchSummer)require('./arch_summer.js');if(!root.TM.cleanDW)require('./arch_desert_winter.js')}
const DIRS=[[0,1],[1,0],[0,-1],[-1,0]],BLOCK=29,HALF=53,MOST=20000,TRIS=400000;
// the ideas of each season, the size a main building may have at most, and its trees
const IDEAS=[['church','castle','town'],['keep','stave','ice'],['palace','temple','fort']],LARGEST={church:2,castle:1,town:2,keep:0,stave:2,ice:0,palace:1,temple:1,fort:2};
const TREES={church:'SceneryTreeGiant',castle:'SceneryPineGiant',town:'SceneryTreeGiant',keep:'SceneryPineGiant',stave:'SceneryPineGiant',ice:'SceneryPineGiant',palace:'SceneryPalm',temple:'SceneryPalm',fort:'SceneryPalm'};
// other colours of the same idea: [from, to] for all its buildings
const COATS={church:[[],[[33,38],[38,40]],[[33,40],[1,3],[38,37]]],castle:[[],[[38,33],[33,38]],[[1,2],[2,1]]],town:[[],[[37,36]],[[3,2],[2,3],[37,38]]],keep:[[],[[38,33]],[[38,37]]],stave:[[],[[33,37]],[[33,38]]],ice:[[],[[37,38],[38,37]]],palace:[[],[[37,38]],[[34,2],[37,34]]],temple:[[],[[37,38]]],fort:[[],[[34,37]],[[34,38]]]};
const LEAF=[34,33,35];
const NAMES={church:'a church village',castle:'a castle and its farms',town:'a hill town with a clock tower',keep:'a grey keep in the snow',stave:'a wooden church and its lodges',ice:'an ice palace',palace:'a palace with onion domes',temple:'a temple in the rock',fort:'a white desert fort'};
function plan({T,S,env=0,theme,seed=1,precision=2,stock=false,wish,debug}){
 const TM=root.TM,E=TM.autodeco.engine,Z=TM.autodecoScenes,B=TM.autodecoBuilds,A=root.TM_AUTODECO,g=Z.shapes();if(theme)env={winter:1,desert:2}[theme]??0;
 const rnd=E.rng(seed*6151+29),any=l=>l[floor(rnd()*l.length)],b=T.bounds,ext=max(b.x1-b.x0,b.z1-b.z0),autumn=theme=='autumn',stats={};
 const list=IDEAS[env]??IDEAS[0],id=wish?.idea&&LARGEST[wish.idea]!=null?wish.idea:list[(seed+T.parts.length)%list.length],AR=env||LARGEST[id]!=null&&!IDEAS[0].includes(id)?TM.cleanDW:TM.cleanArchSummer;
 const coat=new Map(autumn?[]:any(COATS[id])),made=new Map(),known=new Map(root.TM_DATA.parts.map(p=>[p.i,p]));
 // a building at the origin, in the colours of this map
 const build=(what,size=1,o={})=>{const k=what+size+JSON.stringify(o);if(made.has(k))return made.get(k);const m=AR.build(o.seed??seed,size,{...o,what,idea:id,autumn}),n={...m,parts:m.parts.filter(p=>!stock||p.id<1000).map(p=>coat.has(p.color)?{...p,color:coat.get(p.color)}:p)};made.set(k,n);return n};
 const out=[],placed=[],boxes=[];
 // ---- the land, with room for the buildings this seed wants
 const top=min(LARGEST[id],ext>170?2:ext>100?1:0),mains=[];for(let s=top;s>=0;s--){const m=build('main',s);mains.push([m.w,m.d+12],[m.w,m.d])}mains.push([24,24]);
 const HOUSES=[0,1,2].map(v=>build('house',v)),sq=build('square',1),smalls=[[60,44],[52,40],[44,36],[52,20]];
 const end0=S.at(-1).s,PC=AR.colours(id,autumn),L=TM.cleanLand.land({T,S,env,seed,ask:{vary:1,story:1,mains:mains.filter(([w,d],i)=>mains.findIndex(q=>q[0]==w&&q[1]==d)==i),smalls,goal:1,street:1,groups:end0>560?3:2,foot:coat.get(PC.wall)??PC.wall,parts:wish?.landParts??10500}}),t=TM.cleanLand.tools(L,{T,S}),{road,free}=t,F=road.f,end=F.at(-1).s,C=L.colours;out.push(...L.parts);out.push(...close({T,L,t,free,stats}));
 const P=AR.colours(id,autumn),col=c=>coat.get(c)??c,wall=col(P.wall),trim=col(P.trim),path=[3,1,34][env];
 // ---- putting: a thing stands whole, in free space, or not at all
 const apart=(x,z,W,D,gap)=>boxes.every(q=>abs(q.x-x)>=(q.W+W)/2+gap||abs(q.z-z)>=(q.D+D)/2+gap);
 const take=(x,z,W,D,k)=>boxes.push({x,z,W,D,k});
 const stand=(m,k,x,z,y,w)=>E.turnAll(m.parts,k).map(p=>({...p,x:p.x+x,y:p.y+y,z:p.z+z,w}));
 const put=(ps,w)=>{if(out.length+ps.length>MOST-500){stats.full=(stats.full??0)+1;return false}const bad=ps.reduce((n,p)=>n+(free.hit(p)?1:0),0);if(bad){stats.lost=(stats.lost??'')+w+' ';return false}for(const p of ps)out.push(p);return true};
 // a paved place a layer high, or a thin way of slabs
 const pave=(x0,z0,x1,z1,y,c,w)=>{const l=[];for(let x=x0;x<x1;x+=4)for(let z=z0;z<z1;z+=4)l.push({id:BLOCK,x:x+2,y,z:z+2,rot:0,axis:0,color:c,w});return l};
 // the way that leads from a house or square to the road: slabs a step high, eight tiles wide, straight ahead till the road is near
 const lanes=[];const lane=(p)=>{const [fx,fz]=DIRS[p.k],l=[];for(let u=p.d/2;u<p.d/2+52;u+=4){let ok=true,near=false;const s=[];for(const v of [-2,2]){const x=p.x+fx*(u+2)+fz*v,z=p.z+fz*(u+2)-fx*v,c=t.cell(x,z);if(c<0||L.kind[c]!=1||L.H[c]!=p.y||boxes.some(q=>!(q.x==(p.bx??p.x)&&q.z==(p.bz??p.z))&&abs(q.x-x)<q.W/2+2&&abs(q.z-z)<q.D/2+2)){ok=false;break}if(L.far[c]<6)near=true;const [a,b]=t.at(c),o={id:BLOCK,x:round(x),y:p.y,z:round(z),rot:0,axis:0,color:path,w:'court'};if(free.hit(o)){ok=false;break}s.push(o)}if(!ok)return false;if(near)break;l.push(...s);if(u>p.d/2+46)return false}
  if(l.length<4)return false;out.push(...l);for(const q of l)boxes.push({x:q.x,z:q.z,W:4,D:4,k:0,lane:1});lanes.push(p);return true};
 // ---- the main building: its middle and door on the exact line of the road it closes
 let main=null;{const p=L.plots.find(p=>p.role=='main');if(p){for(let s=top;s>=0&&!main;s--){const m=build('main',s),[W,D]=p.k%2?[m.d,m.w]:[m.w,m.d];if(m.w>p.w||m.d>p.d||s&&m.parts.length>(MOST-L.parts.length)*.24)continue;
   const [fx,fz]=DIRS[p.k],back=(p.d-m.d)/2,x=round(p.cx-fx*back),z=round(p.cz-fz*back);if(put(stand(m,p.k,x,z,p.y,'main'),'main')){main={...p,X:x,Z:z,size:s,h:m.h,m};take(p.x,p.z,p.W,p.D,p.k);placed.push({what:'main',idea:id,size:s,x,z,y:p.y,k:p.k,h:m.h,s:p.s,on:p.on,off:+abs(fx?z-p.cz:x-p.cx).toFixed(3)});
   }}
   if(!main){const m=build('house',2);if(m.w<=p.w&&m.d<=p.d&&put(stand(m,p.k,round(p.cx),round(p.cz),p.y,'main'),'main')){main={...p,X:round(p.cx),Z:round(p.cz),size:-1,h:m.h,m};take(p.x,p.z,p.W,p.D,p.k);placed.push({what:'main',idea:id,size:-1,x:p.x,z:p.z,y:p.y,k:p.k,h:m.h,s:p.s,on:p.on,off:0})}}}}
 for(const q of L.gates)for(const f of q.feet)f.g=1;
 // the drive's looks at the main building: nothing tall comes between
 const looks=[];if(main){let s=-99;for(const q of F){if(q.s-s<10||q.loop)continue;const dx=main.X-q.x,dz=main.Z-q.z,d=hypot(dx,dz);if(d<26||d>190||(dx*q.hx+dz*q.hz)/d<.8||!t.sees(q,main.X,main.y+main.h*.6,main.Z))continue;s=q.s;looks.push(q)}}stats.looks=looks.length;
 const hides=(x,z,W,D)=>{let n=0;const r=min(W,D)/2+2;for(const q of looks){const dx=main.X-q.x,dz=main.Z-q.z,u=((x-q.x)*dx+(z-q.z)*dz)/(dx*dx+dz*dz);if(u<=0||u>=.93)continue;if(hypot(q.x+dx*u-x,q.z+dz*u-z)<r)n++}return n/max(6,looks.length)};
 // ---- one gate over the road: where the main building shows through it if there is such a place
 const beats=[];const meet=(s,what)=>beats.push({s,what});
 if(main)for(const q of F)if(hypot(q.x-main.X,q.z-main.Z)<main.w/2+26&&!beats.some(b=>abs(b.s-q.s)<30))meet(q.s,'main');
 {const l=L.gates.filter(q=>apart(q.x,q.z,24,24,4)&&abs((q.open[0]+q.open[1])/2-(q.along=='z'?q.cx:q.cz))<.26).map(q=>{const f=F[road.i(q.s)];let v=rnd()*.5;if(main){const dx=main.X-q.x,dz=main.Z-q.z,d=hypot(dx,dz);if(d>30&&d<200&&(dx*f.hx+dz*f.hz)/d>.9)v+=1}v-=.6*beats.filter(b=>abs(b.s-q.s)<40).length;return{q,f,v}}).sort((a,c)=>c.v-a.v);
  for(const {q,f} of l){const k=DIRS.findIndex(d=>d[0]==-round(f.hx)&&d[1]==-round(f.hz));if(k<0)continue;const a=q.along=='z',o=q.open[1]-q.open[0],m=build('gate',0,{open:o,clear:q.clear,drop:q.y-q.feet[0].y}),x=a?round(q.cx):q.feet[0].x,z=a?q.feet[0].z:round(q.cz);
   if(put(stand(m,k,x,z,q.feet[0].y,'gate'),'gate')){placed.push({what:'gate',s:q.s,x,z,y:q.y,k,off:+abs(a?x-q.cx:z-q.cz).toFixed(3)});for(const e of q.feet)take(e.x,e.z,e.W+4,e.D+4);take(x,z,a?o:12,a?12:o);meet(q.s,'gate');stats.gate=q.s;break}}}
 // ---- a street: the drive passes between two rows of house fronts, on a pavement a step high; one a map, on the longest free straight away from the main building
 for(const [a,b,sg] of L.shoulders??[])for(let s=a+8;s<b;s+=34)meet(s,'land');
 {let n=0,at=0;for(const p of L.plots.filter(p=>p.role=='street')){const [fx,fz]=DIRS[p.k],pos=(a,e)=>[p.x+fz*a+fx*e,p.z-fx*a+fz*e];let u=-p.w/2,last=-1;const l=[];
   while(u<p.w/2-9){let q=null;const st=floor(rnd()*3);for(let t=0;t<3&&!q;t++){const v=(st+t)%3,m=HOUSES[v];if(v==last&&t<2&&p.w/2-u>30||u+m.w>p.w/2+.1||m.d>p.d)continue;q={v,m}}if(!q)break;l.push([q.m,u]);last=q.v;u+=q.m.w+1}
   if(!l.length)continue;const gap=(p.w/2-u+1)/l.length;let k=0;for(const [m,a] of l){const [x,z]=pos(round(a+gap*(k+.5)+m.w/2),p.d/2-4-m.d/2);k++;const ps=stand(m,p.k,round(x),round(z),p.y,'house');if(put(ps,'street')){n++;placed.push({what:'house',street:1,x:round(x),z:round(z),y:p.y,k:p.k,s:p.s})}}
   {const [xa,za]=pos(-p.w/2,p.d/2-4),[xb,zb]=pos(p.w/2,p.d/2),pv=pave(min(xa,xb),min(za,zb),max(xa,xb),max(za,zb),p.y,path,'court').filter(q=>!free.hit(q));out.push(...pv)}
   take(p.x,p.z,p.W,p.D,p.k);at=p.s;for(let s=p.s-p.w/2;s<=p.s+p.w/2;s+=24)meet(s,'street')}
  if(n){stats.street=n+'@'+at;stats.houses=(stats.houses??0)+n}}
 // ---- a group of houses round three sides of a paved square, its open side to the driver. Local frame: front +z
 const reserve=min(2200,200*round(end/110)); // what the things along the road will need
 const group=(p)=>{let court=null;const w=p.w,d=p.d,l=[],n0=rnd(),flip=rnd()<.5?1:-1,yard=w>=40&&d>=28,h=0;let count=0;
  // a row along the back, widths filled from the middle
  let row=[],sum=0;const side=[];{const l=[],go=(r,m)=>{if(r.length)l.push([r.length+.4*new Set(r).size+rnd()*.3,r,m]);if(r.length<4)for(const q of HOUSES)if(q.d<=d&&m+(r.length?2:0)+q.w<=w)go([...r,q],m+(r.length?2:0)+q.w)};go([],0);l.sort((p,q)=>q[0]-p[0]);if(!l.length)return false;[,row,sum]=l[0]}
  const slack=(w-sum)/(row.length+1);let u=-w/2+slack;for(const q of row){l.push([q,flip*(u+q.w/2),-d/2+q.d/2,0]);u+=q.w+2+slack;count++}
  if(yard){for(const e of [-1,1]){let v=-d/2+max(...row.map(q=>q.d));const c=HOUSES.map((q,i)=>[q,i]).filter(([q])=>v+q.w<=d/2+.1&&q.d<=w/2-sq.w/2-1);if(!c.length)continue;const [q]=c[floor(rnd()*c.length)];l.push([q,e*(w/2-q.d/2),v+q.w/2,e<0?1:3]);count++}
   const z0=-d/2+4*ceil(max(...row.map(q=>q.d))/4),e=min(max(8,4*floor((w/2-max(0,...l.filter(q=>q[3]).map(q=>q[0].d)))/4)),4*ceil(sq.w/8+.9));court=[-e,z0,e,d/2];if(d/2-z0>=sq.d)l.push([sq,0,(z0+d/2)/2,0,1])}
  if(count<3)return false;const ps=[],[fx,fz]=DIRS[p.k],at=(a,e)=>[p.x+fz*a+fx*e,p.z-fx*a+fz*e];
  for(const [q,a,e,k,h=0] of l){const [x,z]=at(round(a),round(e));ps.push(...stand(q,(p.k+k)%4,round(x),round(z),p.y+h,'house'))}
  if(court){const q=[at(court[0],court[1]),at(court[2],court[3])];ps.push(...pave(min(q[0][0],q[1][0]),min(q[0][1],q[1][1]),max(q[0][0],q[1][0]),max(q[0][1],q[1][1]),p.y,path,'court'))}
  if(out.length+ps.length>MOST-500-reserve||!put(ps,'group'))return false;take(p.x,p.z,p.W,p.D,p.k);placed.push({what:'group',houses:count,x:p.x,z:p.z,y:p.y,k:p.k,w,d,s:p.s});meet(p.s+p.dist*.6,'group');stats.houses=(stats.houses??0)+count;return true};
 const most=max(1,min(3,round(end/220))-(stats.street?1:0));for(const p of L.plots.filter(p=>p.role=='group').slice(0,most)){if(hides(p.x,p.z,p.W,p.D)>.3)continue;group(p)}
 for(const p of L.plots)if(p.role=='group'&&boxes.some(q=>q.x==p.x&&q.z==p.z&&q.W==p.W))lane(p);if(main)lane({x:main.X,z:main.Z,y:main.y,k:main.k,d:2*ceil(main.m.d/2),bx:main.x,bz:main.z});stats.lanes=lanes.length;
 // ---- the backs of the road's own big walls: a wing of the same architecture stands behind them
 dress({TM,T,L,t,E,g,free,out,boxes,P:{wall,trim,dark:env?32:col(P.glass),roof:col(P.roof)},id,stats,known});
 // ---- the long shoulders beside the road end in a wall of the town: arches between strips under a coping, the earth behind it
 {const W=new Map();const near=(x,z,y)=>F.some(q=>!q.air&&abs(q.y-y)<14&&abs(q.x-x)<30&&abs(q.z-z)<30&&hypot(q.x-x,q.z-z)<max(q.L,q.R)+13);const {nx,nz}=L.grid,N=nx*nz;for(let c=nz;c<N-nz;c++){if(L.kind[c]!=1||L.H[c]<5)continue;const [x,z]=t.at(c);let low=0;for(const n of [c-1,c+1,c-nz,c+nz])if((L.kind[n]==1||L.kind[n]==3||L.kind[n]==0)&&L.H[c]-L.H[n]>=5&&L.H[c]-L.H[n]<=15){const [a,b]=t.at(n);if(near(a,b,L.H[n]))low=1}if(low&&!boxes.some(q=>!q.lane&&abs(q.x-x)<q.W/2+2&&abs(q.z-z)<q.D/2+2))W.set(c,L.H[c])}
  if(W.size&&out.length<MOST-1800)dress({TM,T,L,t,E,g,free,out,boxes,P:{wall,trim,dark:env?32:col(P.glass),roof:col(P.roof)},id,stats,known,earth:W})}
 // ---- every other bank near the road is a terrace wall of the same architecture: its colour, a string course under the turf, a buttress every twelve tiles
 if(out.length<MOST-1500)terrace({TM,L,t,g,free,out,P:{wall,trim},stats});
 // ---- where the drive is empty for more than 80 tiles one large thing stands right at the road: a run of arches, a tall house on its own, a monument
 for(const q of F)if(q.air&&!beats.some(b=>abs(b.s-q.s)<20))meet(q.s,'air');for(const q of F)if(q.r&&q.r.top-q.r.foot>=6&&!beats.some(b=>abs(b.s-q.s)<20))meet(q.s,'ride');
 {const kinds=['arcade','house','square'];const used={};let turn=floor(rnd()*3);const order=[];for(const m of [32,16,8])for(let s=36;s<end-16;s+=m*(m>8?5:1))if(!order.includes(s))order.push(s); // far apart first, so that a tight limit leaves no end bare
  for(const s of order){if(beats.some(b=>abs(b.s-s)<(b.what=='air'?22:32)))continue;let done=false;
   for(let n=0;n<3&&!done;n++){const what=kinds[(turn+n)%3];if((used[what]??0)>=max(2,round(end/320)))continue;for(const [size,o] of what=='arcade'?[[1,{n:4,len:48}],[1,{n:3,len:36}],[1,{n:2,len:24}]]:what=='house'?[[2,{}],[1,{}]]:[[1,{}]]){const m=build(what,size,o);
     for(let i=road.i(s-14);i<=road.i(s+26)&&!done;i+=3){const q=F[i];if(q.air||q.r||q.loop)continue;for(const [sg,ex] of (o=>[[o,0],[-o,0],[o,5],[-o,5]])(rnd()<.5?1:-1)){if(done)break;const [nx,nz]=road.normal(q,sg),k=abs(nx)>abs(nz)?nx>0?3:1:nz>0?2:0,w=sg>0?q.R:q.L,[W,D]=k%2?[m.d,m.w]:[m.w,m.d],off=w+(what=='arcade'?6:8)+ex+(abs(nx)*W+abs(nz)*D)/2,x=2*round((q.x+nx*off)/2),z=2*round((q.z+nz*off)/2);if(what=='arcade'&&!q.on)continue;
       const y=t.flat(x,z,W,D);if(y<0||abs(y-q.y)>10||!apart(x,z,W,D,8)||hides(x,z,W,D)>.12)continue;const ps=stand(m,k,x,z,y,what);if(ps.some(p=>free.hit(p))||!put(ps,what))continue;take(x,z,W,D,k);placed.push({what,x,z,y,k,s:round(q.s)});meet(q.s,what);used[what]=(used[what]??0)+1;turn+=n+1;done=true;break}}
     if(done)break}}}}
 // ---- trees of one kind
 const TREE=autumn?'SceneryTreeGiant':TREES[id],treeId=A.stock[TREE]??[...known.values()].find(p=>p.n==TREE).i,leaf=autumn&&/Tree/.test(TREE)?LEAF[seed%3]:0,trees=[];
 const tb=g.box({id:treeId,rot:0,axis:0,x:0,y:0,z:0}),r0=max(tb[3],tb[5],-tb[0],-tb[2]),GAPT=round(max(5,r0*2+1));
 const plant=(x,z,gap=GAPT)=>{x=round(x);z=round(z);const c=t.cell(x,z);if(c<0||L.kind[c]!=1)return false;const y=L.H[c];for(const [a,e] of [[2,0],[-2,0],[0,2],[0,-2]]){const n=t.cell(x+a,z+e);if(L.H[n]!=y||L.kind[n]!=1&&L.kind[n]!=6)return false}if(L.far[c]<r0+3||boxes.some(q=>abs(q.x-x)<q.W/2+r0+1&&abs(q.z-z)<q.D/2+r0+1)||trees.some(q=>hypot(q.x-x,q.z-z)<gap))return false;
  const p={id:treeId,x,y,z,rot:floor(rnd()*4),axis:0,color:leaf,w:'tree'};if(free.hit(p))return false;trees.push(p);return true};
 if(!stock){
  // rows along the longest straights, both sides alike
  const runs=[];let a=-1;const calm=i=>{const q=F[i];return q.on&&!q.air&&!q.r&&!q.loop&&abs(q.slope)<.08};for(let i=0;i<=F.length;i++){const ok=i<F.length&&calm(i)&&(a<0||F[a].k==F[i].k);if(ok&&a<0)a=i;if(!ok&&a>=0){if(F[i-1].s-F[a].s>=24)runs.push([a,i-1]);a=-1}}
  runs.sort((p,q)=>(F[q[1]].s-F[q[0]].s)-(F[p[1]].s-F[p[0]].s));const nr=max(2,round(end/120));for(const [p,q] of runs.slice(0,nr)){let s=F[p].s+4;for(let i=p;i<=q;i++)if(F[i].s>=s){s+=GAPT+3;for(const sg of [1,-1]){const [ux,uz]=road.normal(F[i],sg),w=(sg>0?F[i].R:F[i].L)+r0+4;if(w<24)plant(F[i].x+ux*w,F[i].z+uz*w)}}}
  // an avenue where the side of the road is still bare: one row that follows its bends, the longest stretches first, up to a third of the drive
  {const bankAt=new Set(L.bank),near=(q,ux,uz,w)=>{for(let e=3;e<=22;e+=3){const x=q.x+ux*(w+e),z=q.z+uz*(w+e),c=t.cell(x,z);if(c<0)return true;if(bankAt.has(c)||boxes.some(b=>!b.lane&&abs(b.x-x)<b.W/2&&abs(b.z-z)<b.D/2)||trees.some(b=>hypot(b.x-x,b.z-z)<5))return true}return false},rows=[];
   for(const sg of [1,-1]){let l=[],miss=0;const flush=()=>{if(l.length&&F[l.at(-1)].s-F[l[0]].s>=30)rows.push([sg,l]);l=[];miss=0};for(let i=4;i<F.length;i+=2){const q=F[i],[ux,uz]=road.normal(q,sg),w=(sg>0?q.R:q.L),x=q.x+ux*(w+r0+4),z=q.z+uz*(w+r0+4),c=t.cell(x,z);const ok=!q.air&&!q.loop&&!(q.r&&(q.r.side==sg||q.r.kind=='climb'))&&w<22&&c>=0&&L.kind[c]==1&&abs(L.H[c]-q.y)<9&&L.far[c]>=r0+2&&!near(q,ux,uz,w);if(ok)l.push(i),miss=0;else if(++miss>4)flush()}flush()}
   rows.sort((p,q)=>q[1].length-p[1].length);let left=end*.35;for(const [sg,l] of rows){if(left<=0)break;if(F[l[0]].s>end-70)continue;let s=F[l[0]].s+3,n=0;for(const i of l){const q=F[i];if(q.s<s||q.s>end-60)continue;const [ux,uz]=road.normal(q,sg),w=(sg>0?q.R:q.L)+r0+4;if(hides(q.x+ux*w,q.z+uz*w,r0*2,r0*2)>.2)continue;if(plant(q.x+ux*w,q.z+uz*w))s=q.s+GAPT+3,n++}if(n>1){left-=n*(GAPT+3);stats.avenue=(stats.avenue??0)+n;for(let s=F[l[0]].s+12;s<F[l.at(-1)].s;s+=34)meet(s,'trees')}}}
  // groves: thick, few, away from the looks at the main building
  const want=max(3,round(end/100)),c=[];for(let i=0;i<L.kind.length;i++)if(L.kind[i]==1&&L.far[i]>=10&&L.far[i]<34&&L.rim[i]>=4)c.push(i);let n=0;const mid=[];for(let u=0;u<900&&n<want&&c.length;u++){const [x,z]=t.at(c[floor(rnd()*c.length)]);if(mid.some(q=>hypot(q[0]-x,q[1]-z)<34)||hides(x,z,18,18)>.1)continue;const r=9+rnd()*7;let k=0;for(let v=0;v<40;v++){const an=v*2.39996,d=r*Math.sqrt(v/40);if(plant(x+cos(an)*d,z+sin(an)*d,GAPT*.8))k++}if(k>=3){n++;mid.push([x,z])}}stats.groves=n;out.push(...trees)}
 // ---- last look: nothing in the way, nothing in the air, one colour in each plane
 const mine=p=>/^(land:|court)/.test(p.w); // the buildings were tested by their makers, trees only stand on level ground
 let parts=out.filter(p=>p.w.startsWith('land:')||!free.hit(p));stats.hit=out.length-parts.length;const Lay=Object.assign(Object.create(Z.Lay.prototype),{g,c:{T},road,F,out:parts,opt:{}});{const fl=new Set(Lay.floating(parts).filter(mine));stats.floating=fl.size;if(debug)stats.air=[...fl].slice(0,9).map(p=>p.w+' '+g.nameOf(p.id)+' '+[p.x,p.y,p.z].join('/'));parts=parts.filter(p=>!fl.has(p))}
 Lay.out=parts;Lay.pal=root.TM_SCENES?.worlds?.canyon?.palettes?.[0];const M=root.PMODE??3;if(M&1)Lay.planes();if(M&2)Lay.oneColour();parts=Lay.out;
 {const s=beats.map(b=>b.s).sort((p,q)=>p-q);let m=0,l=0;for(const v of [...s,end]){m=max(m,v-l);l=v}stats.empty=round(m)}
 stats.centre=max(0,...placed.filter(p=>p.on||p.what=='gate').map(p=>p.off??0));stats.idea=id;stats.trees=trees.length;stats.parts=parts.length;stats.land=L.parts.length;stats.ridges=(L.stats.ridges??0)+'/'+round(100*(L.stats.shoulder??0)/end)+'%';stats.levels=L.stats.levels;stats.goal=L.stats.goal??0;
 const n=w=>placed.filter(p=>p.what==w).length;stats.beats=beats.map(b=>round(b.s)+b.what[0]).join(' ');
 stats.story=`${NAMES[id][0].toUpperCase()+NAMES[id].slice(1)}: ${n('group')||'no'} house group${n('group')==1?'':'s'}${n('gate')?', a gate over the road':''}${n('arcade')?', arches beside it':''}${L.pond?', a pond':''}.`;
 return{parts,stats,placed,env}}
// Shafts and deep gaps between a deck and the land, or between two decks, that one looks into from the air: the ground there is raised as far as the
// car's space allows. Gaps up to two squares wide, and basins of up to 40 squares without a road in them.
function close({T,L,t,free,stats}){const {nx,nz}=L.grid,N=nx*nz,H=L.H;
 const B=(c,y)=>{const [x,z]=t.at(c);return{id:BLOCK,x,y,z,rot:0,axis:0,color:L.colours.land,w:'land:fill'}},out=[];
 // a square whose turf was left out because the car passes there shows the inside of the hill: it gets its ground deeper down, and its neighbours their sides
 {const top=new Set(),tall=new Map();for(const p of L.parts){const c=t.cell(p.x,p.z);if(p.id==BLOCK)top.add(c+','+p.y)}
  const low=new Map();for(let c=nz;c<N-nz;c++){if(!(H[c]>1)||L.kind[c]==2||L.kind[c]==6||top.has(c+','+(H[c]-1)))continue;let y=H[c]-1;while(y>0&&free.hit(B(c,y)))y--;low.set(c,y+1)}
  for(const [c,h] of low){out.push(B(c,h-1));for(const d of [c-1,c+1,c-nz,c+nz]){const m=low.get(d)??H[d];for(let y=h-1;y<m-(low.has(d)?1:0);y++)if(!top.has(d+','+y)){top.add(d+','+y);const p=B(d,y);if(!free.hit(p))out.push({...p,color:m-h>=5&&y<m-2?L.colours.rock:p.color})}}}
  for(const [c,h] of low)H[c]=h;stats.open=low.size}
 const lo=new Float32Array(N).fill(99),e=Float32Array.from(H);
 for(const [x,y,z] of T.roadTiles){const c=t.cell(x+.5,z+.5);if(c>=0&&y>=H[c]-1)lo[c]=min(lo[c],y)}for(let c=0;c<N;c++)if(lo[c]<99&&lo[c]-H[c]<=8)e[c]=max(H[c],lo[c]);
 const plot=new Uint8Array(N);for(const p of L.plots)for(let x=p.x-p.W/2-2;x<p.x+p.W/2+4;x+=4)for(let z=p.z-p.D/2-2;z<p.z+p.D/2+4;z+=4){const c=t.cell(x,z);if(c>=0)plot[c]=1}for(const q of L.gates)for(const p of q.feet)for(const a of [-2,2])for(const b of [-2,2])plot[t.cell(p.x+a,p.z+b)]=1;
 const can=c=>(L.levels[0]||H[c])&&lo[c]==99&&!plot[c]&&L.kind[c]!=2&&(H[c]>0||L.kind[c]);const want=new Map(),ask=(c,h)=>{if(h-H[c]>=2&&can(c))want.set(c,max(h,want.get(c)??0))};
 // narrow ones: higher on both sides, a road on one of them
 for(let c=3*nz;c<N-3*nz;c++){if(!can(c))continue;for(const s of [1,nz])for(const [a,b] of [[1,1],[1,2],[2,1]]){const p=c-a*s,q=c+b*s;const h=min(e[p],e[q]);if(h-H[c]>=2&&(lo[p]<99||lo[q]<99))ask(c,h)}}
 // basins: how high water would stand
 {const W=new Float32Array(N).fill(1e3),lv=[];const push=(c,h)=>{W[c]=h;(lv[h]??=[]).push(c)};for(let c=0;c<N;c++){const j=c%nz;if(c<nz||c>=N-nz||!j||j==nz-1)push(c,floor(e[c]))}
  for(let h=0;h<lv.length;h++){const l=lv[h];if(l)for(let i=0;i<l.length;i++){const c=l[i];if(W[c]<h)continue;const j=c%nz;for(const d of [j?c-1:-1,j<nz-1?c+1:-1,c-nz,c+nz])if(d>=0&&d<N&&W[d]==1e3)push(d,max(h,floor(e[d])))}}
  const seen=new Uint8Array(N);for(let c0=0;c0<N;c0++){if(seen[c0]||W[c0]-e[c0]<3)continue;const b=[c0];seen[c0]=1;let road=0;for(let i=0;i<b.length;i++)for(const d of [b[i]-1,b[i]+1,b[i]-nz,b[i]+nz])if(!seen[d]&&W[d]-e[d]>=3)seen[d]=1,b.push(d);for(const c of b)if(lo[c]<99)road++;if(b.length>40||road>b.length*.25)continue;for(const c of b)ask(c,W[c])}}
 const up=new Map();
 for(const [c,h] of want){let y=H[c];while(y<h&&!free.hit({...B(c,y),w:'fill'}))y++;if(y-H[c]>=2)up.set(c,y)}
 for(const [c,y] of up){const n=min(y-1,...[c-1,c+1,c-nz,c+nz].map(d=>up.get(d)??(lo[d]<99?H[c]:H[d])));for(let h=max(H[c],n);h<y;h++)out.push(B(c,h))}
 for(const [c,y] of up){H[c]=y;L.kind[c]=6}stats.closed=up.size;return out}
// Behind every steep face of the road (wall ride, vertical, its corner) stands a square of building, as high as the face; squares in a row get one
// height, blind arches between strips on the outside, a course under the edge and a flat top with teeth or a coping.
function dress({TM,T,L,t,E,g,free,out,boxes,P,id,stats,earth}){const D=root.TM_DATA,{nx,nz}=L.grid,N4=[[0,-1],[-1,0],[0,1],[1,0]],k4=v=>N4.findIndex(d=>v[0]*d[0]+v[2]*d[1]>.9);
 const rotv=(p,v)=>{const m=D.rotations[p.axis][p.rot%4|0];return[0,1,2].map(i=>m[i*3]*v[0]+m[i*3+1]*v[1]+m[i*3+2]*v[2])};
 const own=new Map();for(const [x,y,z] of T.roadTiles){const c=t.cell(x+.5,z+.5);if(c<0)continue;(own.get(c)??own.set(c,new Set()).get(c)).add(y)}
 const cs=new Map(),want=(c,h,low)=>{if(c<0)return;const ys=own.get(c);if(ys&&[...ys].some(y=>y>=low-6))return;if(L.kind[c]==5||L.kind[c]==2)return;const o=cs.get(c);if(!o||o<h)cs.set(c,h)};
 const foot=c=>earth?min(...[c-1,c+1,c-nz,c+nz].map(n=>L.H[n])):L.H[c];if(earth)for(const [c,h] of earth)cs.set(c,h);else for(const p of T.parts){const n=g.nameOf(p.id);if(/Pillar/.test(n))continue;const up=rotv(p,[0,1,0]),bk=[];if(/^WallTrack(Bottom|Middle|Top|SlopeToVertical|Ceiling)?$|^WallTrack(Bottom|Middle|Top)Corner$|^PlaneSlope(VerticalBottom|ToVertical)$/.test(n)&&up[1]>.9){bk.push(rotv(p,[0,0,-1]));if(/Corner/.test(n))bk.push(rotv(p,[-1,0,0]))}else if(abs(up[1])<.1&&/Plane/.test(n))bk.push(up.map(v=>-v));
  const low=abs(up[1])<.1?p.y-2:p.y,h=low+(/Middle/.test(n)?1:4);for(const v of bk){const k=k4(v);if(k>=0)want(t.cell(p.x+4*N4[k][0],p.z+4*N4[k][1]),h,low)}if(bk.length==2)want(t.cell(p.x+4*round(bk[0][0]+bk[1][0]),p.z+4*round(bk[0][2]+bk[1][2])),h,low)}
 const nb=c=>[c-1,c-nz,c+1,c+nz];
 // one height along a wall
 if(!earth)for(let n=0;n<14;n++){const l=[];for(const [c,h] of cs){let m=h;for(const e of nb(c)){const q=cs.get(e);if(q>m&&q-h<=6)m=q}if(m>h)l.push([c,m])}if(!l.length)break;for(const [c,m] of l)cs.set(c,m)}
 // out of the way of a car that rides to the lip, then even again: a row takes its lowest
 const block=(c,y)=>{const [x,z]=t.at(c);return{id:BLOCK,x,y,z,rot:0,axis:0,w:'wing'}};
 if(!earth)for(const [c,h] of cs){let y=L.H[c],m=y;while(m<h&&!free.hit(block(c,m)))m++;cs.set(c,m)}
 const seen=new Set(),keep=new Map();for(const c0 of cs.keys()){if(seen.has(c0))continue;const b=[c0];seen.add(c0);for(let i=0;i<b.length;i++)for(const e of nb(b[i]))if(cs.has(e)&&!seen.has(e)&&abs(cs.get(e)-cs.get(b[i]))<=(earth?0:3))seen.add(e),b.push(e);const hs=b.map(c=>cs.get(c)).sort((p,q)=>p-q),h=hs[floor(hs.length*.15)],l=b.filter(c=>cs.get(c)>=h&&h-foot(c)>=5);{const has=new Set(l),bend=l.filter(c=>(has.has(c-1)||has.has(c+1))&&(has.has(c-nz)||has.has(c+nz))).length;if(l.length>=4&&bend<=l.length*.34)for(const c of l)keep.set(c,h)}} // a short piece or a saw of corners along a bend is left out
 // a wing stands whole: squares whose parts are in the way go, and what is left is built anew
 let ps=[],n=0;const tops=new Set([...keep.values()].map(h=>h+2));for(let turn=0;turn<6;turn++){if(!keep.size)return;const k=TM.cleanArchSummer.Kit(),lines=new Map();n=0;
 for(const [c,h] of keep){const [x,z]=t.at(c),i=floor(c/nz),j=c%nz;k.box(x-2,h-1,z-2,x+2,h,z+2,earth?L.colours.land:P.trim);N4.forEach(([a,e],d)=>{const n=(i+a)*nz+j+e,nh=max(L.H[n]??0,keep.get(n)??0);if(nh>=h)return;const ys=own.get(n),blind=ys&&[...ys].some(y=>y>=foot(c)-1&&y<h)?1:0;const l=a?2:0,o=a||e,pl=a?x+2*o:z+2*o,u=a?z:x,y0=min(nh,foot(c)),key=[l,o,pl,max(0,h-y0<4?h-4:y0),h,blind].join();(lines.get(key)??lines.set(key,[]).get(key)).push(u)})}
 for(const [key,us] of lines){const [l,o,pl,y0,h,blind]=key.split(',').map(Number);us.sort((a,b)=>a-b);let i=0;while(i<us.length){let e=i;while(e+1<us.length&&us[e+1]==us[e]+4)e++;const a=us[i]-2,b=us[e]+2,S=k.side(l,o,pl),holes=[],hh=h-1,tall=hh-y0;
   if(tall>=7&&!blind){const m=floor((b-a-4)/8),q=a+floor((b-a-(8*m-4))/2);// one row of arches, or a storey for every 13 layers of a high wall
    const st=max(1,floor(tall/13)),sh=tall/st;for(let e=0;e<st;e++)for(let v=0;v<m;v++)holes.push({u:q+8*v,y:y0+floor(e*sh)+(tall<8?1:3),w:4,h:max(5,min(9,floor(sh)-5)),top:'arch',pane:P.dark})}
   if(hh-y0>=4){S.wall(a,b,y0,hh,P.wall,holes);if(holes.length)for(let v=0;v<=holes.filter(q=>q.y==holes[0].y).length;v++){const u=holes[0].u-3+8*v+0;if(u>a&&u+1<b)S.up(u,y0,hh-y0,P.trim)}else if(!blind)for(let u=a+2;u+2<b;u+=8)S.up(u,y0,hh-y0,P.trim)}else S.wall(a,b,hh-4,hh,P.wall);if(earth&&hh-y0>=4)S.slab(a,b,h-1,P.trim);if(/castle|keep|fort|palace/.test(id)&&!blind)for(let u=a+2;u+4<=b;u+=8)S.box(u,-1,h-2,u+4,0,h+2,P.wall);n+=b-a;i=e+1}}
 ps=k.parts.map(p=>({...p,w:'wing'})).filter(p=>{const q=g.box(p);return !(tops.has(q[4]+p.y)&&q[4]-q[1]>3.9&&free.hit(p))});const bad=ps.filter(p=>free.hit(p));if(!bad.length)break;for(const p of bad){const q=g.box(p),x=p.x+(q[0]+q[3])/2,z=p.z+(q[2]+q[5])/2;for(const c of [...keep.keys()]){const [a,e]=t.at(c);if(abs(a-x)<=2.6&&abs(e-z)<=2.6)keep.delete(c)}}
  const had=new Set();for(const c0 of [...keep.keys()]){if(had.has(c0))continue;const b=[c0];had.add(c0);for(let i=0;i<b.length;i++)for(const e of nb(b[i]))if(keep.has(e)&&!had.has(e))had.add(e),b.push(e);if(b.length<4)for(const c of b)keep.delete(c)}ps=[]}
 if(!ps.length)return;if(earth){for(let i=out.length;i--;)if(/^land:(top|rock)/.test(out[i].w)&&keep.has(t.cell(out[i].x,out[i].z)))out.splice(i,1)}out.push(...ps);for(const c of keep.keys()){const [x,z]=t.at(c);boxes.push({x,z,W:4,D:4,k:0})}stats[earth?'walls':'wings']=n}
// The faces of the land that the driver has beside him, 5 to 15 layers high: rock and turf edge become wall and coping, cut corners too.
function terrace({TM,L,t,g,free,out,P,stats}){const {nx,nz}=L.grid,N=nx*nz,D4=[[nz,2,1],[-nz,2,-1],[1,0,1],[-1,0,-1]],F=new Map(),turf=new Set(),bank=new Set(L.bank);
 const cellOf=p=>{const b=g.box(p);return t.cell(p.x+(b[0]+b[3])/2,p.z+(b[2]+b[5])/2)};for(const p of out)if(p.w=='land:top'&&p.id==BLOCK)turf.add(t.cell(p.x,p.z)+','+p.y);
 for(let c=nz;c<N-nz;c++){if(!(L.H[c]>=5)||L.kind[c]!=1&&L.kind[c]!=5||L.far[c]>40||!turf.has(c+','+(L.H[c]-1)))continue;const l=[];for(const d of D4){const n=c+d[0],k=L.H[c]-L.H[n];if(k>=5&&k<=(bank.has(c)?24:15))l.push([...d,L.H[n],L.kind[n]])}if(l.length)F.set(c,l)}
 const seen=new Set(),keep=new Set();for(const c0 of F.keys()){if(seen.has(c0))continue;const b=[c0];seen.add(c0);for(let i=0;i<b.length;i++)for(const a of [-nz,0,nz])for(const e of [-1,0,1]){const n=b[i]+a+e;if(F.has(n)&&!seen.has(n)&&L.H[n]==L.H[c0])seen.add(n),b.push(n)}const saw=b.filter(c=>{const l=F.get(c);return l.some(q=>q[1]==2)&&l.some(q=>q[1]==0)}).length;const bk=new Set(b.filter(c=>bank.has(c))),all=b.length>=4&&saw<=b.length*.34&&b.filter(c=>L.far[c]<=18).length>b.length*.25;if(all||bk.size>=4)for(const c of all?b:bk)keep.add(c)} // a saw of corners stays natural rock
 if(!keep.size)return;const corner=new Map();for(const p of out)if(p.id==HALF&&/^land:(top|rock)/.test(p.w)){const c=t.cell(p.x,p.z);corner.set(c,max(corner.get(c)??0,p.y+1))}
 const cut=new Map();for(const [c,h] of corner)if([1,-1,nz,-nz].some(d=>keep.has(c+d)&&L.H[c+d]==h))cut.set(c,h);
 for(const p of out){if(!/^land:(top|rock)/.test(p.w))continue;const c=cellOf(p),h=p.id==HALF?cut.get(c):keep.has(c)?L.H[c]:null;if(h==null)continue;if(p.y<h-1)p.color=P.wall}
 const k=TM.cleanArchSummer.Kit(),lines=new Map();for(const c of keep){const [x,z]=t.at(c),h=L.H[c];for(const [d,l,o,low] of F.get(c)){if(cut.get(c+d)==h)continue;const key=[l,o,l?x+2*o:z+2*o,h].join();(lines.get(key)??lines.set(key,[]).get(key)).push([l?z:x,low])}}
 let n=0;for(const [key,us] of lines){const [l,o,pl,h]=key.split(',').map(Number),S=k.side(l,o,pl);us.sort((a,b)=>a[0]-b[0]);for(let i=0;i<us.length;i++){let e=i;while(e+1<us.length&&us[e+1][0]==us[e][0]+4)e++;const a=us[i][0]-2,b=us[e][0]+2;S.slab(a,b,h-1,P.trim);for(let j=i+(floor((e-i)%3/2));j<=e;j+=3){const u=us[j][0]-2,y=us[j][1];if(h-1-y>=4)S.box(u,0,y,u+4,1,h-1,P.wall)}n+=b-a;i=e}}
 for(const p of k.parts){const q={...p,w:'wing'};if(!free.hit(q))out.push(q)}stats.terrace=n}
root.TM.cleanD={plan,IDEAS};if(typeof module!='undefined')module.exports={plan,IDEAS}})();
})(OWN);
// ---- join.js ----
(function (self, module, require) {
// The gate and the form of the result: is this a road and a finished map the calm island looks good on? Fitted to what judges said
// about 28 maps; whatever is doubtful gets the ordinary land.
'use strict';
const root = typeof self != 'undefined' ? self : globalThis;
const { max, min, abs, hypot, floor, round } = Math;
const share = (l, f) => (l.length ? l.filter(f).length / l.length : 0);

// ---- the road: numbers only, no building ----
function roadOf(T, S) {
  const E = root.TM.autodeco.engine, end = S.at(-1).s, ground = S.filter((p) => !p.air);
  const cells = new Map(), key = (x, z) => floor(x / 8) * 65536 + floor(z / 8);
  S.forEach((p) => { const k = key(p.x, p.z); cells.has(k) ? cells.get(k).push(p) : cells.set(k, [p]); });
  const near = (x, z, f) => { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const p of cells.get(key(x + 8 * a, z + 8 * b)) ?? []) if (f(p)) return true; return false; };
  // loose: road parts the drive never comes near, most often scenery built out of road
  let loose = 0, n = 0;
  for (const p of T.parts) { if (!E.isRoad(p.id)) continue; n++; if (!near(p.x, p.z, (q) => hypot(q.x - p.x, q.z - p.z) < 8 && q.y - p.y < 12 && p.y - q.y < 9)) loose++; }
  // flights, and how much of the drive passes close to another part of it
  let flights = 0, air = 0, cross = 0;
  S.forEach((p, i) => { if (p.air) { air++; if (!S[i - 1]?.air) flights++; } if (near(p.x, p.z, (q) => abs(q.s - p.s) > 40 && hypot(q.x - p.x, q.z - p.z) < 8)) cross++; });
  const ys = ground.map((p) => p.y).sort((a, b) => a - b), fin = T.finishes.map((i) => T.parts[i]), e = S.at(-1);
  return { end: round(end), parts: n, per: +(n / end).toFixed(2), loose: +(loose / max(1, n)).toFixed(3), flights, air: +(air / S.length).toFixed(3), cross: +(cross / S.length).toFixed(3), mid: +(ys[ys.length >> 1] ?? 0).toFixed(1), top: +(ys.at(-1) ?? 0).toFixed(1), high: +share(ground, (p) => p.y > 12).toFixed(3), finish: fin.length ? round(min(...fin.map((p) => hypot(p.x - e.x, p.y - e.y, p.z - e.z)))) : 999 };
}

// ---- the finished map ----
function mapOf(T, S, o) {
  const Z = root.TM.autodecoScenes, g = Z.shapes(), F = new Z.Road({ T, S }).f, end = F.at(-1).s, q9 = F.at(-1), main = o.placed.find((p) => p.what == 'main');
  const ps = [...o.parts, ...T.parts], own = o.parts.length, tr = Z.trisOf(ps), R = new Z.Rays(tr);
  // the height of our ground in squares of 4, as the parts make it
  const H = new Map(), K = (x, z) => floor(x / 4) * 65536 + floor(z / 4);
  for (const p of o.parts) if (/^(land:|court)/.test(p.w)) { const b = g.box(p); if (b[3] - b[0] < 3 || b[5] - b[2] < 3) continue; const k = K(p.x, p.z); H.set(k, max(H.get(k) ?? -9, b[4] + p.y)); }
  // steps: how often the ground changes height, along lines beside the drive
  let steps = 0, looks = 0;
  for (let i = 0; i < F.length; i += 4) { const q = F[i];
    for (const sg of [1, -1]) { let last = null; for (let w = 6; w <= 26; w += 4) { const h = H.get(K(q.x + q.hz * sg * w, q.z - q.hx * sg * w)) ?? 0; if (last != null) { looks++; if (abs(h - last) > 1.5) steps++; } last = h; } }
  }
  // the way the driver sees the end: rays to the upper half of the main building over the last 70 tiles
  let ask = 0, seen = 0;
  if (main) for (let i = 6; i < F.length; i += 3) { const q = F[i]; if (end - q.s > 70) continue; ask++; const e = [q.x - q.hx * 3, q.y + 1.8, q.z - q.hz * 3], dx = main.x - e[0], dz = main.z - e[2], d = hypot(dx, dz) || 1; if ((dx * q.hx + dz * q.hz) / d < 0.75) continue; let hit = 0; for (const f of [0.4, 0.65, 0.85]) for (const s of [-6, 0, 6]) { const v = [dx - (dz / d) * s, main.y + main.h * f - e[1], dz + (dx / d) * s], l = hypot(...v), r = R.cast(e, v.map((a) => a / l || 1e-9), l + 20); if (r && tr.part[r.i] < own && o.parts[tr.part[r.i]].w == 'main') hit++; } if (hit > 1) seen++; }
  // slots: small deep places beside the drive, closed in from two sides by land or deck, that one looks into from the air
  const D = new Map(); for (const [x, y, z] of T.roadTiles) { const k = K(x, z); D.set(k, max(D.get(k) ?? -9, y)); }
  const beside = new Set(), up4 = (x, z) => max(H.get(K(x, z)) ?? 0, D.get(K(x, z)) ?? 0); let slots = 0, deep = 0;
  for (let i = 0; i < F.length; i += 3) { const q = F[i]; for (let a = -20; a <= 20; a += 4) for (let b = -20; b <= 20; b += 4) { const x = q.x + a, z = q.z + b, k = K(x, z); if (beside.has(k)) continue; beside.add(k); if (D.has(k)) continue; const h = H.get(k) ?? 0; let low = 0;
    for (const [c, d] of [[4, 0], [0, 4]]) { const l = max(up4(x - c, z - d), up4(x - 2 * c, z - 2 * d)), r = max(up4(x + c, z + d), up4(x + 2 * c, z + 2 * d)); low = max(low, min(l, r) - h); } if (low >= 3) slots++; if (low >= 6) deep++; } }
  // the longest stretch with nothing of ours that stands up within 30 tiles, houses, walls and trees alike
  const up = new Set(); for (const p of o.parts) if (!/^(land:|court)/.test(p.w)) up.add(floor(p.x / 10) * 65536 + floor(p.z / 10)); let bare = 0, from = 0;
  for (const q of F) { let any = false; for (let a = -2; a <= 2 && !any; a++) for (let b = -2; b <= 2; b++) if (up.has((floor(q.x / 10) + a) * 65536 + floor(q.z / 10) + b)) { any = true; break; } if (any) from = q.s; else bare = max(bare, q.s - from); }
  return { main: main ? main.size : -9, on: main?.on ?? 0, dist: main ? round(hypot(main.x - q9.x, main.z - q9.z)) : 999, sees: +(seen / max(1, ask)).toFixed(2), empty: o.stats.empty, bare: round(bare), steps: +(steps / max(1, looks)).toFixed(3), cliff: +(o.parts.filter((p) => p.w == 'land:rock').length / end).toFixed(2), slots: +(slots / max(1, beside.size)).toFixed(4), deep: +(deep / max(1, beside.size)).toFixed(4), centre: o.stats.centre, parts: own, levels: (o.stats.levels ?? []).length, houses: o.stats.houses ?? 0 };
}


// ---- the gate ----
// Why this road does not suit, or null. The judges liked low, mostly flat roads (7.2 to 8 of 10) and disliked high ones, those with many jumps,
// tangled ones and those with scenery built out of road (3.9 to 6.9).
const ROAD = [['finish', 0, 5, 'the drive does not reach the finish'], ['end', 150, 620, 'too short or too long'], ['loose', 0, 0.28, 'loose road parts'], ['per', 0, 3.5, 'far more road than drive'], ['flights', 0, 1, 'several jumps'], ['air', 0, 0.045, 'a long jump'], ['mid', -1, 9, 'high road'], ['top', -1, 25, 'very high road'], ['high', 0, 0.25, 'much high road'], ['cross', 0, 0.25, 'tangled road']];
// The same for the finished map.
const MAP = [['main', 0, 9, 'no main building'], ['on', 1, 1, 'main building beside the line'], ['dist', 0, 65, 'main building far from the finish'], ['sees', 0.5, 1, 'main building hidden from the last stretch'], ['empty', 0, 100, 'a long empty stretch'], ['steps', 0, 0.16, 'ground full of steps'], ['slots', 0, 0.045, 'ground full of gaps'], ['cliff', 0, 1.15, 'high bare cliffs'], ['centre', 0, 0.25, 'off the centre line'], ['parts', 500, 20000, 'parts']];
const no = (rules, m) => { for (const [k, lo, hi, why] of rules) if (!(m[k] >= lo && m[k] <= hi)) return why + ' (' + k + ' ' + m[k] + ')'; return null; };

const ENV = { meadow: 0, autumn: 0, winter: 1, desert: 2 };
const NAMES = { castle: 'castle', church: 'church', town: 'clock tower', keep: 'castle', stave: 'church', ice: 'ice palace', palace: 'palace', temple: 'temple', fort: 'fort' };
// What the player typed: null when this design cannot do it, else {idea, village, built}. Only a season or autumn, a castle, a church, a village.
const PLAIN = new Set(['want', 'heard', 'missed', 'must', 'colours', 'paints', 'language', 'reading', 'theme', 'title', 'leafy']);
const full = (v) => (v == null || v === false || v === '' ? false : v instanceof Set || v instanceof Map ? v.size > 0 : Array.isArray(v) ? v.length > 0 : typeof v == 'object' ? Object.values(v).some(full) : true);
function asked(wish, theme) {
  if (!wish) return {};
  for (const k in wish) if (!PLAIN.has(k) && full(wish[k])) return null;
  if (full(wish.colours) || full(wish.paints) || (wish.title && wish.title.toLowerCase() != wish.theme)) return null;
  const keys = new Set([...(wish.want?.keys() ?? []), ...(wish.must ?? []).map((m) => m.key)]);
  for (const m of wish.must ?? []) if (m.n || m.size || m.colour || m.where || m.tint || m.big || m.not || m.side || m.part || m.share) return null;
  for (const v of wish.want?.values() ?? []) if (v.n || v.size || v.colour) return null;
  for (const k of keys) if (!['castle', 'church', 'village'].includes(k)) return null;
  const env = ENV[theme], idea = keys.has('castle') ? (keys.has('church') ? null : ['castle', 'keep', null][env]) : keys.has('church') ? ['church', 'stave', null][env] : keys.has('village') ? ['town', 'stave', 'fort'][env] : undefined;
  return idea === null ? null : { idea, village: keys.has('village'), built: [...keys].join(', ') };
}

// c: {T, L, short, opts, wish, runLine, sets: {driven, corridor, tubeAir}, worldTiles, K, tell, paint(placed, story), box}. The result as tm_autodeco.js
// gives it, or null: then the ordinary land is made. Only its own dice, so that nothing changes for the ordinary land.
function make(c) {
  const X = root.TM.autodecoEstate, { T, opts } = c, E = root.TM.autodeco.engine, theme = opts.theme ?? 'meadow', env = ENV[theme], nay = (why) => ((X.last = { no: why, tries: X.last?.tries ?? 0 }), null);
  X.last = null;
  if (opts.area) return nay('an area');
  if (opts.keep?.length) return nay('something is kept');
  if (opts.city) return nay('a city');
  if (opts.blocks == 'stock') return nay('Better Editor blocks are off');
  if ((opts.scene ?? 'any') != 'any') return nay('a scene was picked');
  if ((opts.amount ?? 1) != 1) return nay('another amount');
  if (Math.round(opts.precision ?? 2) != 2) return nay('another precision');
  if (env == null || (opts.env ?? env) != env) return nay('a season that is not the map\'s own');
  const ask = asked(c.wish, theme);
  if (!ask) return nay('the prompt asks for more');
  if (T.ours || T.parts.some((p) => p.id >= 1000)) return nay('Better Editor road');
  if (T.parts.some((p) => !E.isRoad(p.id))) return nay('the track has scenery of its own');
  // The design follows the road, not the wheel marks of one run; the run only has to be the same way, and its space stays free.
  const S = c.runLine ? E.analyseLine(E.lineFromTrack(T)).S : c.L.S;
  if (S.length < 60) return nay('too short');
  if (c.runLine) { const far = (a, b) => share(a.filter((_, i) => i % 8 == 0), (p) => !b.some((q) => hypot(p.x - q.x, p.y - q.y, p.z - q.z) < 7)); if (far(c.L.S, S) > 0.06 || far(S, c.L.S) > 0.06) return nay('the run takes another way than the road shows'); }
  const road = roadOf(T, S), bad = no(ROAD, road);
  if (bad) return nay(bad);
  // Two more layouts are tried before it is given up.
  let o = null, why = null, m = null, tries = 0;
  for (const add of [0, 1000003, 2000003]) {
    tries++;
    c.tell(0.1 + 0.28 * (tries - 1), 'Laying out the land');
    let q = null;
    try { q = root.TM.cleanD.plan({ T, S, env, theme: theme == 'autumn' ? 'autumn' : undefined, seed: (((opts.seed ?? 1) >>> 0) + add) % 1e9, precision: 2, stock: false, wish: ask.idea ? { idea: ask.idea } : undefined }); m = mapOf(T, S, q); } catch (e) { why = 'it failed: ' + e.message; continue; }
    why = no(MAP, m) ?? (ask.village && m.houses < 3 ? 'no village' : null) ?? clash(c, q);
    if (!why) { o = q; break; }
  }
  X.last = { no: why, tries, road, map: m };
  if (!o) return null;
  c.tell(0.95, 'Finishing touches');
  const own = new Set(T.parts.map(key)), add = [], from = [];
  for (const p of o.parts) { const k = key(p); if (own.has(k)) continue; own.add(k); add.push({ id: p.id, x: p.x, y: p.y, z: p.z, rot: p.rot || 0, axis: p.axis || 0, color: p.color || 0 }); from.push(p.w); }
  // things: 0 the land, else the number of the house, gate or tree the part belongs to
  const kinds = { main: 'main', gate: 'gate', house: 'house', arcade: 'arcade', square: 'square' }, by = {}; let n = o.placed.length;
  o.placed.forEach((p, i) => (by[p.what == 'group' ? 'house' : p.what] ??= []).push([p, i + 1]));
  const things = add.map((p, i) => { if (from[i] == 'tree') return ++n; const l = by[kinds[from[i]]]; if (!l) return 0; let best = 0, d = 1e9; for (const [q, k] of l) { const e = hypot(q.x - p.x, q.z - p.z) - (q.w ? q.w / 2 : 0); if (e < d) (d = e), (best = k); } return best; });
  const WHY = { main: 'behind the finish', gate: 'over the road', group: 'round a square', house: 'beside the road', arcade: 'beside the road', square: 'beside the road' }, idea = o.stats.idea;
  const placed = o.placed.map((p) => ({ name: p.what == 'main' ? NAMES[idea] : p.what == 'group' ? 'village' : p.what, x: p.x, z: p.z, y: p.y, why: WHY[p.what] }));
  // The main building can be kept for the next map.
  const main = add.filter((_, i) => from[i] == 'main'), groups = main.length ? [{ kind: 'castle', label: 'The ' + NAMES[idea], ground: {}, parts: main, box: c.box(main) }] : [];
  // One colour for all of the road, as beside a town.
  const paint = c.paint(S.filter((_, i) => i % 15 == 0).map((p) => ({ name: 'castle', x: p.x, z: p.z })), { main: ['castle'], town: [] });
  const count = {}; for (const p of placed) count[p.name] = (count[p.name] ?? 0) + 1;
  const built = [`${idea == 'ice' ? 'an' : 'a'} ${NAMES[idea]} behind the finish`, count.gate && 'a gate', o.stats.houses && 'houses', o.placed.some((p) => p.what == 'pond') && 'a pond'].filter(Boolean).join(', ');
  const told = { ...(c.wish && c.told), builtText: built };
  return { add, things, placed, groups, ...(paint && { paint }), stats: { parts: add.length, line: c.runLine ? 'run' : 'road', story: STORY[idea], estate: { idea, tries, centre: o.stats.centre, empty: m.empty, sees: m.sees, steps: m.steps, slots: m.slots }, ...told, turns: c.L.turns.length, straights: c.L.straights.length, ours: T.ours } };
}
const STORY = { church: 'The church village', castle: 'The castle and its farms', town: 'The town with the clock tower', keep: 'The castle in the snow', stave: 'The wooden church', ice: 'The ice palace', palace: 'The desert palace', temple: 'The temple in the rock', fort: 'The desert fort' };
const key = (p) => [p.id, p.x, p.y, p.z, p.rot || 0, p.axis || 0].join();
// A part in the space the test run went through, or in the two layers over a level deck, or one the game does not take.
function clash(c, q) {
  const { T, K, worldTiles } = c, E = root.TM.autodeco.engine, over = new Set();
  for (const p of T.parts) if (!(p.axis | 0)) for (const [x, y, z] of worldTiles(p)) over.add(K(x, y + 1, z)), over.add(K(x, y + 2, z));
  for (const p of T.parts) for (const t of worldTiles(p)) over.delete(K(...t));
  // The driven tiles are the car's whole box, and that reaches through a deck or a wall it drives on. What has the road between itself
  // and the car at every moment is behind the road, not in the way.
  const pts = c.opts.run ?? [], cols = new Map(), kc = (x, z) => floor(x / 5) * 65536 + floor(z / 5);
  if (c.driven.size) for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[i + 1] ?? a, l = hypot(b.x - a.x, b.y - a.y, b.z - a.z), n = l > 100 ? 1 : max(1, Math.ceil(l / 1.6)); for (let j = 0; j < n; j++) { const f = j / n, q = [a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f, a.z + (b.z - a.z) * f], k = kc(q[0], q[2]); cols.has(k) ? cols.get(k).push(q) : cols.set(k, [q]); } }
  let R = null; const known = new Map(), Z = root.TM.autodecoScenes;
  const met = (x, y, z) => {
    const k = K(x, y, z); if (known.has(k)) return known.get(k);
    R ??= new Z.Rays(Z.trisOf(T.parts)); let hit = false;
    for (let a = -1; a <= 1 && !hit; a++) for (let b = -1; b <= 1 && !hit; b++) for (const q of cols.get((x + a) * 65536 + z + b) ?? []) {
      const near = [x, y, z].map((t, i) => min(max(q[i], t * 5 + 0.05), t * 5 + 4.95)), d = near.map((v, i) => v - q[i]);
      if (max(...d.map(abs)) > 1.65) continue;
      const l = hypot(...d); if (l < 1e-6) { hit = true; break; }
      if (!R.cast(q.map((v) => v / 5), d.map((v) => v / l || 1e-9), l / 5)) { hit = true; break; }
    }
    known.set(k, hit); return hit;
  };
  // the space of the jumps the road has
  const fly = new Set(); for (const q of c.L.S) if (q.air) for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) for (let y = 0; y < 3; y++) fly.add(K(floor(q.x) + x, floor(q.y) + y, floor(q.z) + z));
  let way = 0, run = 0, low = 0, jump = 0;
  for (const p of q.parts) for (const t of worldTiles(p)) { const k = K(...t); if (over.has(k)) way++; if (c.driven.has(k) && met(...t)) run++; if (fly.has(k)) jump++; if (t[1] < 0) low++; }
  return way ? 'parts over the road (' + way + ')' : run ? 'parts where the car drove (' + run + ')' : jump ? 'parts in a jump (' + jump + ')' : low ? 'parts under the floor' : null;
}
Object.assign(root.TM.autodecoEstate, { make, roadOf, mapOf, ROAD, MAP, no, last: null });
})(OWN);
})();
