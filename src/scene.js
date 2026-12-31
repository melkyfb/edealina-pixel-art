function startScene(advance, locate, setObstacles){
const [view,map,street,alt,pix,help]=['view','map','street','alt','pix','help'].map(id=>document.getElementById(id))

const lowpoly=__MODELS__,modelPlacements=new Map;
const T=THREE,scene=new T.Scene,cam=new T.PerspectiveCamera(58,1,.2,520),r=new T.WebGLRenderer({canvas:view,antialias:true}),{roads,homes,buildingFootprints=[]}=__MAPA__
let seed=55,rand=()=> (seed=seed*16807%2147483647)/2147483647
const cube=new T.BoxGeometry,leaf=new T.DodecahedronGeometry(.56),cone=new T.ConeGeometry(.7,1,4),round=new T.CylinderGeometry(.5,.5,1,12),batches=new Map,lit=new T.MeshLambertMaterial,glow=new T.MeshBasicMaterial,axis=new T.Object3D
const worldObstacles=[];const models={};let active=null;function box(x,y,z,w,h,d,c,g=cube,rz=0,ry=0,m=lit){
 axis.position.set(x,y,z);axis.scale.set(w,h,d);axis.rotation.set(0,ry,rz);axis.updateMatrix()
 if(active&&location.search.includes('export'))(models[active]??=[]).push([g,axis.matrix.clone(),c])
 let key=g.id+'-'+m.id;if(!batches.has(key))batches.set(key,{g,m,list:[]})
 batches.get(key).list.push([axis.matrix.clone(),new T.Color(c)])
}
let white=0xffefd0,wood=0x724738,dark=0x264157,red=0xc95038
function tree(x,z,h=5){
 worldObstacles.push([x,z,.45,.45,0,0,h*.55]);
 worldObstacles.push([x,z,h*.68,h*.65,0,h*.31,h*1.10]);
 box(x,h*.28,z,.45,h*.55,.45,wood)
 box(x,h*.71,z,h*.75,h*.82,h*.72,[0x579349,0x87b741,0x348364,0xb3bf40][Math.floor(rand()*4)],leaf,rand())
}
function roof(x,y,z,w,d,c){
 for(let s of [-1,1])box(x+s*w*.25,y+w*.119,z,w*.59,.38,d+.9,c,cube,-s*.45)
 for(let i=0;i<6;i++)box(x,y+i*w*.04,z,w*(1-i/6),w*.05,d,white)
}

box(0,-.55,0,1400,1,1400,0x99aa55)
for(let [x,z,u,v,name,type] of roads){
 let l=Math.hypot(u-x,v-z),a=Math.atan2(x-u,z-v),w=type=='primary'?4.4:3
 box((x+u)/2,0,(z+v)/2,w+1.25,.1,l+1,0xdec59e,cube,0,a)
 box((x+u)/2,.069,(z+v)/2,w,.06,l+.6,0x62666b,cube,0,a)
 if(w>4)for(let i=1;i<l;i+=3)box(x+(u-x)*i/l,.12,z+(v-z)*i/l,.1,.02,1.6,0xffcf6a,cube,0,a)
}
// Footprints derived from the open Microsoft Global ML Building Footprints dataset.
// Preserve hand-built landmarks; heights, facades and roof types are artistic estimates.
const protectedSites=[[2.5,0,11,11],[5,70,16,22],[1.6,55,4.5,4.5],[87,16,12,9],[-36,9,11,6],[58,161,18,24]]
const sites=(x,z)=>protectedSites.some(([cx,cz,wx,dz])=>Math.abs(x-cx)<wx&&Math.abs(z-cz)<dz)
const houseBounds=[]
function addModel(name,x,y,z,yaw,sx,sy,sz,overrides={}){
 if(!modelPlacements.has(name))modelPlacements.set(name,[])
 modelPlacements.get(name).push({x,y,z,yaw,sx,sy,sz,overrides})
}
function renderModels(){
 for(let [name,placement] of modelPlacements){
  const model=lowpoly[name];if(!model)continue
  for(let group of model.groups){
   let geo=new T.BufferGeometry()
   geo.setAttribute('position',new T.Float32BufferAttribute(group.positions,3))
   geo.setIndex(group.indices)
   geo=geo.toNonIndexed();geo.computeVertexNormals()
   const material=new T.MeshLambertMaterial({color:0xffffff,flatShading:true})
   let mesh=new T.InstancedMesh(geo,material,placement.length)
   placement.forEach((p,i)=>{
    axis.position.set(p.x,p.y,p.z);axis.rotation.set(0,p.yaw,0);axis.scale.set(p.sx,p.sy,p.sz);axis.updateMatrix();mesh.setMatrixAt(i,axis.matrix)
    const base=new T.Color().setRGB(...group.color)
    mesh.setColorAt(i,p.overrides[group.name]===undefined?base:new T.Color(p.overrides[group.name]))
   })
   mesh.castShadow=mesh.receiveShadow=true;scene.add(mesh)
  }
 }
}
let pts=[],cols=[]
function tri(a,b,c,col){
  let cc=new T.Color(col)
  for(let p of [a,b,c]){pts.push(...p);cols.push(cc.r,cc.g,cc.b)}
}
// A roof is a height field over the surveyed/clipped polygon, never a wider box.
function splitRoofPoly(points,side,signed){
 const result=[];
 for(let i=0;i<points.length;i++){
  const u=points[i],v=points[(i+1)%points.length],a=side*signed(u),b=side*signed(v);
  if(a>=-1e-8)result.push(u);
  if((a>1e-8&&b<-1e-8)||(a<-1e-8&&b>1e-8)){
   const t=a/(a-b);result.push([u[0]+t*(v[0]-u[0]),u[1]+t*(v[1]-u[1])]);
  }
 }
 return result;
}
function footprintMesh(rings,h,wall,roofColor,roof){
 const [outer,...holes]=rings, triang=T.ShapeUtils.triangulateShape(outer.map(p=>new T.Vector2(...p)),holes.map(r=>r.map(p=>new T.Vector2(...p))))
 const flat=rings.flat(),{x,z,d,a,pitched}=roof;
 const signed=p=>(p[0]-x)*Math.sin(a)+(p[1]-z)*Math.cos(a)
 const top=p=>h+.035+(pitched?Math.max(0,1-Math.abs(signed(p))/(d/2))*Math.min(.78,d*.19):0)
 const v=p=>[p[0],top(p),p[1]]
 for(let ring of rings)for(let i=0;i<ring.length;i++){
   const u=ring[i],w=ring[(i+1)%ring.length],a=signed(u),b=signed(w);
   const edge=[u];if(pitched&&a*b<0){const t=a/(a-b);edge.push([u[0]+t*(w[0]-u[0]),u[1]+t*(w[1]-u[1])])}edge.push(w)
   for(let j=0;j<edge.length-1;j++){
    const p=edge[j],q=edge[j+1]
    tri([p[0],.1,p[1]],v(q),[q[0],.1,q[1]],wall)
    tri([p[0],.1,p[1]],v(p),v(q),wall)
   }
 }
 for(const t of triang){
   const points=t.map(i=>flat[i]);
   const sides=pitched?[splitRoofPoly(points,-1,signed),splitRoofPoly(points,1,signed)]:[points];
   for(const poly of sides)for(let i=1;i+1<poly.length;i++)tri(v(poly[0]),v(poly[i]),v(poly[i+1]),roofColor)
 }
}
function closestRoad(x,z){
 let best=Infinity,point=[x,z]
 for(let [a,b,u,v] of roads){
  let dx=u-a,dz=v-b,l=dx*dx+dz*dz;if(l<.0001)continue
  let t=Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/l)),p=[a+dx*t,b+dz*t],d=Math.hypot(x-p[0],z-p[1])
  if(d<best){best=d;point=p}
 }return [best,...point]
}
const walls=[0xe9ddc4,0xe9e1ca,0xe9bc9f,0xd8ded6,0xe5c677,0xc7d5cf,0xf1ede4,0xc3b2a0]
const roofs=[0xca653e,0xa64a30,0xb95b42,0xda7952,0x9d8c80,0x99999a]
for(let [x,z,w,d,a,rings] of buildingFootprints) {
 if(!rings.length||w<.25||d<.25||sites(x,z))continue
 const k=Math.abs(Math.round(x*123+z*337)),wall=walls[k%walls.length],rc=roofs[k%roofs.length]
 const h=(w*d>38?1.85:k%17===0&&w*d>7?1.65:.76+(k%5)*.1)+.1
 const area=Math.abs(rings[0].reduce((sum,p,i)=>{let q=rings[0][(i+1)%rings[0].length];return sum+p[0]*q[1]-q[0]*p[1]},0))/2
 houseBounds.push([x,z,w,d])
 const rectangular=area/(w*d)>.87&&d>.8&&w<10&&rings.length===1,kflat=k%7===0
 // All wall and roof geometry now shares the exact mapped contours, including irregular corners.
 footprintMesh(rings,h,wall,rc,{x,z,d,a,pitched:rectangular&&!kflat});
 // Trim doors/windows onto actual, road-facing edges (no offset bounding rectangle).
 const outer=rings[0],edges=[];
 for(let j=0;j<outer.length;j++){
  const p=outer[j],q=outer[(j+1)%outer.length],dx=q[0]-p[0],dz=q[1]-p[1],length=Math.hypot(dx,dz);
  if(length<1.0)continue;
  const mx=(p[0]+q[0])/2,mz=(p[1]+q[1])/2,[dist,rx,rz]=closestRoad(mx,mz);
  edges.push({p,q,dx,dz,length,mx,mz,dist,rx,rz});
 }
 edges.sort((a,b)=>a.dist-b.dist);
 if(edges.length&&w>1.25&&d>.7){
  const {dx,dz,length,mx,mz,rx,rz}=edges[0],ux=dx/length,uz=dz/length;
  let nx=-uz,nz=ux;if((rx-mx)*nx+(rz-mz)*nz<0){nx=-nx;nz=-nz;}
  const angle=Math.atan2(-uz,ux);
  function panel(i,y,W,H,color,m=lit,depth=.006){
    box(mx+i*ux+nx*depth,y,mz+i*uz+nz*depth,W,H,.012,color,cube,0,angle,m)
  }
  panel(-length*.18,.34,Math.min(.29,length*.23),.47,wood);
  panel(length*.18,.55,Math.min(.48,length*.29),.31,dark);
  panel(length*.18,.55,Math.min(.37,length*.23),.24,white,glow,.015);
 }

}
if(pts.length){
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(pts,3))
 geo.setAttribute('color',new T.Float32BufferAttribute(cols,3))
 geo.computeVertexNormals()
 const city=new T.Mesh(geo,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,flatShading:true}))
 city.castShadow=city.receiveShadow=true;scene.add(city)
}
// Keep the original procedural trees only when there is no mapped building or road underneath.
for(let [x,z,k] of homes){
 if(k>=4||sites(x,z)||houseBounds.some(([cx,cz,w,d])=>Math.abs(x-cx)<Math.max(w,d)*.58+.35&&Math.abs(z-cz)<Math.max(w,d)*.58+.35)||closestRoad(x,z)[0]<2.2)continue
 tree(x,z,2.7+rand()*1.8)
}
// CC0 parked compact cars; position outside the playable lanes, avoid mapped buildings.
const parked=[]
for(let [x,z,u,v,,type] of roads){
 if(parked.length>=30)break
 const dx=u-x,dz=v-z,len=Math.hypot(dx,dz)
 if(len<12||type==='primary')continue
 let t=.45,px=x+t*dx-dz/len*2.1,pz=z+t*dz+dx/len*2.1
 if(Math.abs(px)>240||Math.abs(pz)>210||sites(px,pz)||houseBounds.some(([cx,cz,w,d])=>Math.abs(px-cx)<Math.max(w,d)*.58+.9&&Math.abs(pz-cz)<Math.max(w,d)*.58+.9)||parked.some(p=>Math.hypot(px-p[0],pz-p[1])<9))continue
 const [mw,mh,md]=lowpoly['quaternius-car1'].bounds
 addModel('quaternius-car1',px,.1,pz,Math.atan2(dx,dz),.65/mw,.49/mh,1.45/md,{Blue:[0xf5f1e7,0x6f9ec3,0xbb4c39,0xa8aba2][parked.length%4]})
 parked.push([px,pz]);worldObstacles.push([px,pz,.65,1.45,Math.atan2(dx,dz),.1,.59])
}
renderModels()
// Small stylized blades in open grassy lots; deterministic and instanced.
for(let i=0;i<5500;i++){
 const x=rand()*490-245,z=rand()*430-215
 if(sites(x,z)||closestRoad(x,z)[0]<3.2||houseBounds.some(([cx,cz,w,d])=>Math.abs(x-cx)<Math.max(w,d)*.6+.4&&Math.abs(z-cz)<Math.max(w,d)*.6+.4))continue
 const h=.14+rand()*.20,col=[0x728a39,0x809b44,0x5f873e,0xa3b858][i%4]
 box(x,h*.5,z,.09,h,.09,col,cone,0,rand()*6.28)
 box(x+.12,h*.4,z+.08,.075,h*.8,.075,col,cone,.25,rand()*6.28)
}
for(let i=0;i<150;i++){let a=rand()*6.28,l=365+rand()*100;box(Math.sin(a)*l,-8,Math.cos(a)*l,160,35+rand()*70,135,0x668250,leaf,0,a)}
for(let i=0;i<1600;i++){let x=rand()*680-340,z=rand()*680-340;if(Math.abs(x)>255||Math.abs(z)>230)tree(x,z,4)}
active='Praca'
// Praça entre as ruas 12 e 13
box(2.5,.09,.2,16,.22,16,0xe6c596,round)
box(2.5,.19,.2,14,.13,14,0x91ba54,round)
for(let a of [-.16,1.41])box(2.5,.27,.2,1.45,.1,15,0xffdaaa,cube,0,a)
for(let i=0;i<8;i++){let a=i*.785+.32,x=2.5+Math.sin(a)*6,z=.2+Math.cos(a)*6
 if(i%2==0)tree(x,z,i==0?2.1:4.7)
 else {box(x,2,z,.14,4,.14,dark);box(x,4,z,.53,.67,.53,0xffdd80,cube,0,0,glow)}
 if(i!=1&&i!=5)box(2.5+Math.sin(a)*4,.62,.2+Math.cos(a)*4,1.9,.45,.52,wood,cube,0,a)
}
for(let i=0;i<8;i++){
 if(i==1||i==5)continue;let a=i*Math.PI/4+.32,ax=Math.sin(a),az=Math.cos(a)
 for(let j of [-1,1]){
 box(2.5+ax*4+j*.66*az,.41,.2+az*4-j*.66*ax,.15,.36,.38,dark,cube,0,a)
 box(2.5+ax*4.27+j*.66*az,.87,.2+az*4.27-j*.66*ax,.1,.69,.1,dark,cube,0,a)}
 box(2.5+ax*4.27,1.1,.2+az*4.27,1.93,.29,.1,wood,cube,0,a)
 for(let k=0;k<6;k++)box(2.5+ax*5.3+az*(k-3)*.23,.53,.2+az*5.3-ax*(k-3)*.23,.38,.48,.38,k%2?0xE76F51:0xE9C46A,leaf)
}


// Duas construções com passagem em arco
for(let side of [-1,1]){
 let X=2.5+side*3.15
 box(X,1.87,.2,2.75,3.15,2.85,white)
 box(X,.53,.2,2.93,.45,2.98,0x228779)
 for(let face of [-1,1]){
  box(X,1.79,.2+face*1.45,1.12,2.2,.13,0x215463)
  box(X,2.98,.2+face*1.46,1.72,.16,.18,0xf4ac45)
  box(X+face*1.22,1.9,.2,.24,3.12,3,0xf4ac45)
 }
 box(X,3.5,.2,3.11,.25,3.2,0x228779)
 box(X,4.14,.2,3.32,1.13,3.35,red,cone,0,Math.PI/4)
}
for(let i=0;i<20;i++){
 let t=(i+.5)*Math.PI/20
 for(let [radius,width,color] of [[1.77,.37,white],[1.99,.13,0xf4ac45]])
 box(2.5+radius*Math.cos(t),2.39+radius*Math.sin(t),.2,width,.34,1.14,color,cube,t)
}
box(2.5,4.27,.2,.54,.67,1.28,0x228779)
active='Coreto'
const teal=0x228779,gold=0xf4ac45,oct=new T.CylinderGeometry(.5,.5,1,8),cap=new T.ConeGeometry(.5,1,8)
function pavilion(y,w,h,c,g=oct){box(6.53,y,61.13,w,h,w,c,g,0,.3927)}
pavilion(.36,5.7,.46,white);pavilion(.69,5.25,.3,teal);pavilion(.9,5.1,.18,white)
for(let i=0;i<8;i++){
 let a=i*Math.PI/4+.3927
 box(6.53+2.25*Math.sin(a),2.34,61.13+2.25*Math.cos(a),.2,2.8,.2,white,oct)
 a-=.3927
 if(i%2)for(let h of [1.14,1.75])box(6.53+2.08*Math.sin(a),h,61.13+2.08*Math.cos(a),1.76,.13,.15,teal,cube,0,a)
 else for(let k=0;k<3;k++)box(6.53+(2.83-.26*k)*Math.sin(a),.41+.18*k,61.13+(2.83-.26*k)*Math.cos(a),1.56,.2,.36,white,cube,0,a)
}
pavilion(3.68,6,.28,gold);pavilion(4.56,6.28,1.65,red,cap);pavilion(5.47,.44,.52,gold,leaf);pavilion(3.25,.64,.65,0xffdf85,leaf)
active='Igreja'
function site(i,j,y,w,h,d,c,g=cube,roll=0,m=lit){
 box(5+.986*i-.17*j,y,70+.17*i+.986*j,w,h,d,c,g,roll,-.171,m)
}
site(0,0,.04,20,.19,30,0xe7cda7)
for(let a of [-1,1]){
 for(let b of [-12,-7])site(5*a,b,.2,7.4,.19,3.9,0x79aa58)
 for(let b of [-12,-6,-1,6])tree(5+.986*8*a-.17*b,70+.17*8*a+.986*b,3.6)
 for(let b of [-12,-7])site(3.7*a,b,.56,.66,.6,2.65,wood)
 site(a*3,-3,2,.15,4,.15,dark);site(a*3,-3,4,.65,.8,.65,white,oct,0,glow)
}

site(1,5,2.45,8,4.8,12,white)
for(let a of [-1,1]){
 site(1+a*2.15,5,5.59,4.74,.35,12.9,red,cube,-a*.38)
 for(let b=0;b<6;b++)site(1+a*4.03,2*b,2.62,.2,2.55,.95,teal)
 site(1+a*2.9,-1.1,2.43,.44,4.85,.55,gold)
}
for(let i=0;i<9;i++)site(1,5,4.89+i*.18,8-i*.86,.22,12,white)
site(1,-1.25,1.64,2.6,3.2,.52,wood)
site(1,-1.35,4.52,1.52,1.52,.18,teal,cube,.785)
site(1,-1.49,4.52,1,1,.15,gold,cube,.785)
site(-4,1,4,2.5,8,2.6,white);site(-4,-.35,6.57,1.4,1.86,.15,dark)
site(-4,1,8,3,.35,3,gold);site(-4,1,9.2,3,2.2,3,teal,cone)
for(let [i,h] of [[-4,10.9],[1,7.22]]){site(i,-.1,h,.15,1.83,.16,wood);site(i,-.1,h+.22,1.18,.16,.16,wood)}
active='PitDog'
site(-6,-13,1.36,5,2.52,3.4,red);site(-6,-13,2.74,5.6,.32,4,gold)
site(-6,-14.76,1.95,4.56,1.18,.13,dark);site(-6,-15,1.28,5,.21,.88,white)
for(let i=0;i<11;i++)site(-8.5+i*.5,-15.44,2.58,.5,.2,1.55,i%2?white:red)
for(let i of [-9,-3]){site(i,-14,1,.98,.11,.98,gold,round);site(i,-14,.5,.14,1,.14,dark)
 for(let j of [-1,1])site(i,-14+j,.51,.67,.9,.67,red,round)}
site(-6,-14.63,3.48,6,.99,.18,dark)
active=null
const sign=document.createElement('canvas');sign.width=768;sign.height=128
let pen=sign.getContext('2d');pen.fillStyle='#142b3a';pen.fillRect(0,0,768,128);pen.fillStyle='#ffce76';pen.font='900 76px Arial';pen.textAlign='center';pen.fillText('PIT DOG DO ZEZÉ',384,93)
const tex=new T.CanvasTexture(sign);tex.colorSpace=T.SRGBColorSpace
let plaque=new T.Mesh(new T.PlaneGeometry(6,1),new T.MeshBasicMaterial({map:tex}));plaque.position.set(1.57,3.48,54.4);plaque.rotation.y=Math.PI-.171;scene.add(plaque)
for(let [x,z,w,d,a] of [[87,16,18,13,-.16],[-36,9,17,6,-.13]]){
 active=w==18?'Ginasio':'Colegio'
 function panel(i,j,y,W,H,D,col){box(x+i*Math.cos(a)+j*Math.sin(a),y,z-i*Math.sin(a)+j*Math.cos(a),W,H,D,col,cube,0,a)}
 for(let side of [-1,1]){
 for(let i=-8;i<=8;i+=2)panel(i,side*d/2,2.1,.24,4.2,.42,0x2A9D8F)
 panel(0,side*d/2,.5,w,1,.25,0x264653)
 panel(0,side*(d/2+.2),1.3,3,2.6,.22,0x264653)
 panel(0,side*(d/2+1),2.8,5,.22,2,0xE9C46A)
 for(let i of [-2,2])panel(i,side*(d/2+1.8),1.4,.18,2.8,.18,0x2A9D8F)
 }
 if(w==18)for(let i=-6;i<=6;i++){let j=Math.sqrt(49-i*i)*.38;panel(0,i,4.3+j,18.9,.44,1.16,0x2A9D8F)}
 box(x,2,z,w,4,d,white,cube,0,a);box(x,4.2,z,w+.6,.5,d+.6,0x437998,cube,0,a)
 for(let i=-6;i<=6;i+=2)box(x+i*Math.cos(a)+d/2*Math.sin(a),2,z-i*Math.sin(a)+d/2*Math.cos(a),1,2,.18,dark,cube,0,a)
}
active="Estadio";function pitch(i,j,y,w,h,d,c){box(58+(i-j)*.707,y,161+(i+j)*.707,w,h,d,c,cube,0,-.785)}
pitch(0,0,.1,17,.3,24,0x328451)
for(let t of [-1,1]){pitch(7*t,0,.28,.15,.05,21,white);pitch(0,t*10.5,.28,14,.05,.15,white);pitch(0,t*10.6,.95,4,1.4,.22,white);pitch(t*8,0,1,1.6,2,19,0x6997ac)}
pitch(0,0,.28,14,.05,.15,white)
for(let side of [-1,1]){
 for(let i=0;i<4;i++)pitch(side*(8+i*.65),0,1.95+i*.4,.74,.5,18,i%2?0x2A9D8F:white)
 for(let j of [-9,9]){
 pitch(side*9.2,j,4,.22,8,.22,dark);pitch(side*9.2,j,8,1,.9,2.6,0xE9C46A)
 }
 for(let j of [-7,0,7])pitch(side*10,j,3.7,.16,6,.16,dark)
 pitch(side*9.7,0,6.7,4,.23,17,0x2A9D8F)
 pitch(0,side*7.5,.29,7,.05,.13,white)
 for(let j of [-3.5,3.5])pitch(j,side*9,.29,.13,.05,3,white)
}
for(let i=0;i<24;i++){let a=i*Math.PI/12;box(58+2.3*Math.sin(a),.3,161+2.3*Math.cos(a),.64,.05,.12,white,cube,0,a)}
active=null
for(let {g,m,list} of batches.values()){
 let mesh=new T.InstancedMesh(g,m,list.length)
 list.forEach(([mat,c],i)=>{mesh.setMatrixAt(i,mat);mesh.setColorAt(i,c)})
 mesh.castShadow=mesh.receiveShadow=m===lit;scene.add(mesh)
}
const sun=new T.DirectionalLight,ambient=new T.HemisphereLight(0xffeeef,0xe4bdb1,1.7)
scene.add(sun,ambient);lit.flatShading=true;r.shadowMap.enabled=true;r.shadowMap.autoUpdate=false;sun.castShadow=true
Object.assign(sun.shadow.camera,{left:-300,right:300,top:300,bottom:-300,far:900});sun.shadow.camera.updateProjectionMatrix();sun.shadow.mapSize.set(2048,2048);sun.shadow.bias=-.00035
scene.fog=new T.FogExp2(0xffbf98,.005)
let sky=new T.Mesh(new T.SphereGeometry(425,32,24),new T.ShaderMaterial({side:T.BackSide,uniforms:{topC:{value:new T.Color},low:{value:scene.fog.color},sunAmt:{value:1},aurora:{value:0},skyTime:{value:0},sunDir:{value:new T.Vector3(-.29,.13,-1)}},vertexShader:'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`varying vec3 p;uniform vec3 topC,low,sunDir;uniform float sunAmt,aurora,skyTime;
float curtain(float a,float e,float base,float phase){
 float wave=base+.065*sin(a*3.+phase)+.034*sin(a*7.-phase)+.012*sin(a*15.+phase);
 float h=e-wave;
 float fold=.58+.42*sin(a*21.+sin(a*9.+phase)*2.7);
 float rays=.68+.32*sin(a*99.+sin(a*38.+phase)*3.);
 return smoothstep(-.025,0.,h)*exp(-max(0.,h)*8.)*(1.-smoothstep(.07,.32,h))*fold*rays;
}
void main(){
 vec3 v=normalize(p);float d=distance(v,normalize(sunDir));
 vec3 col=mix(low,topC,smoothstep(-.04,.52,v.y))+vec3(1.,.76,.37)*sunAmt*(1.-smoothstep(.068,.07,d)+.34*exp(-7.*d));
 if(aurora>.5){
  float a=atan(v.z,v.x),e=asin(clamp(v.y,-1.,1.)),t=skyTime*.10;
  vec3 dark=mix(vec3(.014,.027,.065),vec3(.002,.007,.026),smoothstep(0.,.6,e));
  col=mix(col,dark,smoothstep(-.045,.18,e));
  float light=curtain(a,e,.19,t),high=curtain(a+.7,e,.42,t+.8),back=curtain(a-.3,e,.29,-t+2.);
  col+=light*vec3(.025,.98,.33)*.75+high*vec3(.36,.12,.92)*.48+back*vec3(.025,.44,.68)*.50;
  col+=vec3(.01,.045,.035)*exp(-pow((e-.27)*4.,2.));
 }
 gl_FragColor=vec4(col,1.);
#include <colorspace_fragment>
}`}))
scene.add(sky);let lamp=new T.PointLight(0xffb044,0,23);lamp.position.set(0,6,5);scene.add(lamp)
function time(i){sky.material.uniforms.sunAmt.value=i===2?.14:1;sky.material.uniforms.sunDir.value.set(i===3?.29:-.29,i===0?.40:.13,-1);lamp.intensity=[0,35,135,20][i];
 
 sky.material.uniforms.topC.value.set([0x429bea,0x916bad,0x071336,0x91b4dc][i]);scene.fog.color.set([0xc9f4ff,0xffb282,0x243668,0xf9c6bd][i])
 sun.position.set(i===3?275:-275,[440,210,315,95][i],-230);sun.color.set([0xfff6d8,0xffb469,0x839bff,0xffc894][i]);sun.intensity=[2,2.8,1.15,1.8][i];ambient.intensity=[1.75,1.57,.84,1.2][i];ambient.color.set([0xffffff,0xffe3e1,0xb7caff,0xf2d7ef][i]);glow.color.set([0x557487,0xffce88,0xffbf52,0xffdda9][i]);r.shadowMap.needsUpdate=true
}
time(1)
const weather=createEdealinaWeather({T,scene,cam,renderer:r,setLight:time,sky,sun,ambient});
const updateLook=installEdealinaLook(view,T,cam);
let drone=new T.Group,props=[]
scene.add(drone)
function part(x,y,z,w,h,d,c,g=cube){
 let obj=new T.Mesh(g,new T.MeshStandardMaterial({color:c,emissive:c===0x00ffba?c:0}));obj.position.set(x,y,z);obj.scale.set(w,h,d);drone.add(obj);return obj
}
part(0,0,0,1.25,.46,.98,0x192335);part(0,.23,0,1.18,.21,.97,0xffb726);part(0,0,.505,.62,.08,.06,0x00ffba)
for(let s of [-1,1]){
 part(s*.47,-.34,0,.09,.35,.65,dark)
 for(let t of [-1,1]){
 part(.78*s,0,.5*t,1.24,.13,.19,dark).rotation.y=-s*t*.57
 part(1.26*s,.13,.8*t,.34,.36,.34,0xffba29,round)
 props.push(part(1.26*s,.36,.8*t,1.43,.045,.12,0x142135))
 }}
// Compact white Gol-inspired 3D hatchback. A separate group keeps drone and car independent.
const gol=new T.Group, wheels=[]
scene.add(gol);gol.visible=false
const paint=0xf8f8f2,glass=0x274b61,trim=0x19232e,tire=0x18191c
function carPart(x,y,z,w,h,d,color,g=cube,rotation=0,parent=gol){
 let obj=new T.Mesh(g,new T.MeshStandardMaterial({color,roughness:.72,metalness:.08,emissive:color===0xff5b42?0x661008:0}))
 obj.position.set(x,y,z);obj.scale.set(w,h,d);obj.rotation.x=rotation
 obj.castShadow=true;obj.receiveShadow=true;parent.add(obj);return obj
}
carPart(0,.34,0,.9,.36,1.86,paint)
carPart(0,.48,-.52,.86,.13,.72,paint)
carPart(0,.67,.05,.78,.41,1.05,paint)
carPart(0,.91,.03,.76,.09,.93,paint)
carPart(0,.7,-.50,.72,.32,.045,glass,cube,-.31)
carPart(0,.7,.56,.72,.32,.04,glass,cube,.25)
for(let side of [-1,1]){
 carPart(side*.4,.72,-.14,.035,.25,.44,glass)
 carPart(side*.4,.72,.29,.035,.25,.36,glass)
 carPart(side*.45,.52,.02,.045,.045,1.38,trim)
 carPart(side*.49,.66,-.43,.17,.13,.19,trim)
 carPart(side*.46,.56,.03,.04,.035,.16,trim)
 carPart(side*.31,.39,-.94,.28,.14,.08,0xfff4cd)
 carPart(side*.31,.39,.94,.25,.15,.08,0xff5b42)
 for(let sign of [-1,1]){
  const pivot=new T.Group;pivot.position.set(side*.45,.2,sign*.59);gol.add(pivot)
  const wheel=new T.Group;pivot.add(wheel)
  const tyre=carPart(0,0,0,.40,.16,.40,tire,round,0,wheel);tyre.rotation.z=Math.PI/2
  const hub=carPart(side*.09,0,0,.25,.05,.25,0xa4a7a5,round,0,wheel);hub.rotation.z=Math.PI/2
  wheels.push({pivot,wheel,front:sign<0})
 }
}
carPart(0,.26,-.94,.92,.14,.10,trim)
carPart(0,.26,.94,.92,.14,.10,trim)
carPart(0,.39,-.943,.33,.12,.04,trim)
carPart(0,.38,.985,.26,.1,.03,0xe4e9ec)
// Quaternius' actual rigged low-poly horse, embedded in the offline HTML.
const horse=new T.Group;horse.visible=false;scene.add(horse)
let horseMixer=null,horseActions={},horseCurrent=null
const horseBytes=Uint8Array.from(atob("__HORSE__"), c=>c.charCodeAt(0))
new EdealinaGLTFLoader().parse(horseBytes.buffer,'',data=>{
 const model=data.scene
 model.rotation.y=Math.PI
 model.scale.setScalar(.19);model.updateMatrixWorld(true)
 const bounds=new T.Box3().setFromObject(model,true),center=bounds.getCenter(new T.Vector3())
 model.position.set(-center.x,-bounds.min.y,-center.z)
 model.traverse(o=>{if(o.isMesh){o.castShadow=o.receiveShadow=true;o.frustumCulled=false}})
 horse.add(model);horseMixer=new T.AnimationMixer(model)
 for(let name of ['Idle','Walk','Gallop','Gallop_Jump']){
  const clip=T.AnimationClip.findByName(data.animations,name)
  if(clip){const a=horseMixer.clipAction(clip);horseActions[name]=a;if(name==='Gallop_Jump'){a.setLoop(T.LoopOnce,1);a.clampWhenFinished=true}}
 }
 horseCurrent=horseActions.Idle;horseCurrent?.play()
},error=>console.error('Modelo do cavalo:',error))
const cityLife=createCityLife({T,scene,cam,roads,lowpoly,houseBounds,closestRoad,protectedSites,surfaceHeight:terrainHeightAt});
const playerProgress=installEdealinaLocation(locate);
const pets=createEdealinaPets({T,scene});
const multiplayer=createEdealinaMultiplayer({T,scene,locate,setOnline:online=>playerProgress.setOnline(online)});
function remoteObstacle(p){
 const dims=[[2.5,1.9,.48],[.9,1.86,.96],[.42,1.05,.98],[.4,.78,.43],[.25,.67,.35]][p.mode];
 if(!dims)return null;
 return [p.x,p.z,dims[0],dims[1],p.yaw,p.mode===0?p.y-dims[2]:p.y,p.y+dims[2]];
}
function obstacleRows(){
 // Only upload nearby physical shapes to WASM, not the player's own avatar.
 const rows=[...worldObstacles,...cityLife.obstacles(),...multiplayer.remotePoses().map(remoteObstacle).filter(Boolean)];
 return new Float64Array(rows.filter(a=>!Number.isFinite(x)||Math.hypot(x-a[0],z-a[1])<25).flat());
}
let modeGround=false,wheelSpin=0,carSpeed=0;
let x,y,z,yaw,last=0
function resize(){let f=(1+pix.value**1.45/105)*Math.max(1,innerWidth/1920);r.setSize(Math.round(innerWidth/f),Math.round(innerHeight/f),false);cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix()}
window.onresize=resize;resize()
let ctx=map.getContext('2d')

const base=document.createElement('canvas');base.width=base.height=308
let g=base.getContext('2d');g.fillStyle='#344f44';g.fillRect(0,0,308,308);g.translate(154,154);g.scale(.55,.55)
for(let [x,z,u,v,name,type] of roads){g.strokeStyle=type=='primary'?'#ffcc72':'#d3d9ce';g.lineWidth=type=='primary'?6:3;g.beginPath();g.moveTo(x,z);g.lineTo(u,v);g.stroke()}
for(let [x,z] of [[2,0],[6.53,61.13],[1,55],[58,161],[87,16],[-36,9]]){g.fillStyle='#ff9252';g.fillRect(x-6,z-6,12,12)}
let tick=0
function mini(){
 if(++tick%3!==1)return
 let best=Infinity,title='Edealina'
 for(let [a,b,u,v,n] of roads){if(!n)continue;let dx=u-a,dz=v-b,k=clamp(((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz),0,1),d=Math.hypot(x-a-k*dx,z-b-k*dz);if(d<best){best=d;title=n}}
 street.textContent=Math.hypot(x-1.6,z-55)<9.5?'Pit Dog do Zezé · aprox.':Math.hypot(x-6.53,z-61.13)<7?'Coreto · Praça da Igreja':Math.hypot(x-5,z-66)<21?'Praça da Igreja':Math.hypot(x-2.5,z)<13?'Arco · Praça central':best<18?title:'Edealina · GO'
 let c=ctx;c.drawImage(base,0,0);c.save();c.translate(154+x*.55,154+z*.55);c.rotate(-yaw);c.fillStyle='#61ffe4';c.strokeStyle='#0c2434';c.lineWidth=4;c.beginPath();c.moveTo(0,-19);c.lineTo(13,12);c.lineTo(0,7);c.lineTo(-13,12);c.closePath();c.fill();c.stroke();c.restore();alt.textContent=modeGround?Math.round(Math.abs(carSpeed)*14.4)+' km/h':Math.round(y*4)+' m'
}
// Curbs and raised park pads are walkable, not invisible collision walls.
function terrainHeightAt(x,z){
 let top=-.05;
 for(const [ax,az,bx,bz,,kind] of roads){
  const dx=bx-ax,dz=bz-az,len=Math.hypot(dx,dz);if(len<.001)continue;
  const along=((x-ax)*dx+(z-az)*dz)/len,across=Math.abs((x-ax)*dz-(z-az)*dx)/len,w=kind==='primary'?4.4:3;
  if(along>=-.5&&along<=len+.5&&across<=(w+1.25)/2)top=Math.max(top,.05);
  if(along>=-.3&&along<=len+.3&&across<=w/2)top=Math.max(top,.099);
 }
 const plaza=Math.hypot(x-2.5,z-.2);
 if(plaza<8)top=Math.max(top,.20);
 if(plaza<7)top=Math.max(top,.255);
 for(const angle of [-.16,1.41]){
  const dx=x-2.5,dz=z-.2,localX=dx*Math.cos(angle)-dz*Math.sin(angle),localZ=dx*Math.sin(angle)+dz*Math.cos(angle);
  if(Math.abs(localX)<.725&&Math.abs(localZ)<7.5)top=Math.max(top,.32);
 }
 const cx=x-5,cz=z-70,u=cx*.986+cz*.17,v=-cx*.17+cz*.986;
 if(Math.abs(u)<10&&Math.abs(v)<15)top=Math.max(top,.135);
 const sx=(x-58+z-161)*.707,sz=(z-161-(x-58))*.707;
 if(Math.abs(sx)<8.5&&Math.abs(sz)<12)top=Math.max(top,.25);
 return top;
}
const clamp=(n,l,h)=>Math.min(h,Math.max(n,l))
window.setLight=(i)=>weather.setManualTime(i)
window.resizeScene=resize
function frame(now){
 const dt=help.open?0:Math.min(.06,(now-last)/1000);last=now
 setObstacles(obstacleRows());const state=advance(dt);playerProgress.update(state,now)
 ;[x,y,z,yaw]=state
 const vx=state[4],vz=state[5],s=Math.sin(yaw),c=Math.cos(yaw)
 const mode=state[6];modeGround=mode!==0;carSpeed=state[7]||0
 drone.visible=mode===0;gol.visible=mode===1;horse.visible=mode===2;
 if(mode<3)pets.update(dt,now,state)
 if(mode===2){
  const ground=terrainHeightAt(x,z);horse.position.set(x,ground+y-.105,z);horse.rotation.y=yaw
  const speed=Math.abs(carSpeed),jumping=y>.11,action=horseActions[jumping?'Gallop_Jump':speed<.13?'Idle':speed<1.7?'Walk':'Gallop']
  if(action&&action!==horseCurrent){horseCurrent?.fadeOut(.16);action.reset().fadeIn(.16).play();horseCurrent=action}
  if(horseCurrent){horseCurrent.timeScale=jumping?horseCurrent.getClip().duration/.8:speed<.13?1:clamp(speed/(speed<1.7?1.1:2.3),.45,1.35);horseMixer.update(dt)}
  const dist=Math.max(3.3,2.55/cam.aspect)
  cam.position.set(x+s*dist+c*.95,1.95+ground,z+c*dist-s*.95);cam.lookAt(x-s*1.1,.72+ground+(y-.105)*.3,z-c*1.1)
 }else if(mode===3||mode===4){
  const support=state[10]??.105,base=terrainHeightAt(x,z),vy=support<=.106?y+base-.105:y
  const visual=Array.from(state);visual[1]=vy;pets.update(dt,now,visual);
  const dist=Math.max(mode===3?2.45:2.2,1.85/cam.aspect)
  cam.position.set(x+s*dist+c*.46,vy+1.12,z+c*dist-s*.46);cam.lookAt(x-s*.85,vy+.32,z-c*.85)
 }else if(mode===1){
  gol.position.set(x,y,z);gol.rotation.y=yaw
  wheelSpin+=carSpeed*dt/.2
  for(let {pivot,wheel,front} of wheels){pivot.rotation.y=front?(state[8]||0)*.4:0;wheel.rotation.x=-wheelSpin}
  const dist=Math.max(4.6,3.5/cam.aspect)
  cam.position.set(x+s*dist,y+2.2,z+c*dist);cam.lookAt(x-s*2.0,y+.66,z-c*2.0)
 }else{
  let dist=Math.max(y<3?4.6:9,(y<3?3.4:6.5)/cam.aspect);drone.position.set(x,y-Math.max(0,y-25)*.004*dist*2.25+.065*Math.sin(now*.003),z);drone.rotation.set((vz*c+vx*s)*.008,yaw,-(vx*c-vz*s)*.009,'YXZ');props.forEach(p=>p.rotation.y=now*.035)
  cam.position.set(x+s*dist,y+dist*.69,z+c*dist);cam.rotation.set(-.367-Math.max(0,y-25)*.004,yaw,0,'YXZ')
 }
 updateLook();
 sky.position.copy(cam.position)
 cityLife.update(dt,now,{x,y,z,mode});multiplayer.update(dt,now,state);weather.update(dt,now);
 mini();r.render(scene,cam);requestAnimationFrame(frame)
}
requestAnimationFrame(frame)

}