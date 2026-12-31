// Exercise the same compiled module and bridge that production loads.
const assert=require('node:assert/strict');
const test=require('node:test');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const bytes=fs.readFileSync(path.join(__dirname,'out/edealina-game.wasm'));
const script=fs.readFileSync(path.join(__dirname,'../src/blood_bridge.js'),'utf8');
const make=(b=bytes)=>{
 const win={document:{documentElement:{setAttribute(){}}}};
 vm.runInNewContext(script.replace('__BLOOD_GAME_WASM__',b.toString('base64')),{window:win,atob,WebAssembly,Float64Array,Uint8Array,console:{warn(){}}});
 return win;
};
let seed=33;
const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
const clamp=(n,l,h)=>Math.min(h,Math.max(l,n));
const compare=(a,b)=>{assert.equal(a.length,b.length);for(let i=0;i<a.length;i++)assert.ok(Math.abs(a[i]-b[i])<1e-8,`field ${i}: ${a[i]} != ${b[i]}`)};
test('all WASM exports load, ground movement matches reference for 12,000 steps per mode',()=>{
 const w=make();
 for(let mode=1;mode<=4;mode++){
  let a=[0,0,.14,0,0,0,0,0],b=[...a];
  for(let i=0;i<12000;i++){
   let dt=rand()*.06,g=Math.floor(rand()*3)-1,t=Math.floor(rand()*3)-1,space=i%7===0?1:0;
   let target=mode===1&&space?0:g*(g>=0?[0,6,2.4,4.3,5.2][mode]:[0,3,1,1.8,2.2][mode]);
   let r=1-Math.exp(-(Math.abs(target)<.01?7:2.5)*dt);
   a[3]+=(target-a[3])*r;a[2]+=t*(Math.abs(a[3])>.15?Math.sign(a[3]):1)*(.8+1.7*clamp(Math.abs(a[3])/6,0,1))*dt;
   a[4]=-Math.sin(a[2])*a[3];a[5]=-Math.cos(a[2])*a[3];a[0]=clamp(a[0]+a[4]*dt,-254,254);a[1]=clamp(a[1]+a[5]*dt,-222,222);
   b=Array.from(w.bloodGroundStep(b,mode,dt,g,t,space));compare(a,b);
  }
 }
 assert.equal(w.edealinaBlood.diagnostics().engine,'blood');
});
test('jump and cat state preserve hold/release, landing and repeated jump',()=>{
 const w=make();
 for(const mode of [2,3]){
  let a=[0,0,0],b=[...a],duration=mode===2?.8:.55,peak=mode===2?.65:.43;
  for(let i=0;i<5000;i++){let dt=rand()*.06,space=i%30<15?1:0;
   if(space&&!a[1]&&a[0]<=0)a[0]=duration;
   a[1]=space;a[0]=Math.max(0,a[0]-dt);let p=a[0]/duration;a[2]=.105+4*peak*p*(1-p);
   b=Array.from(w.bloodJumpStep(b,mode,dt,space));compare(a,b);
  }
 }
 let a=[.105,0,1,0],b=[...a];
 for(let i=0;i<5000;i++){
  let dt=rand()*.06,space=i%50<15?1:0,support=i%100<50?.105:1.3,old=a[0];
  a[0]=Math.max(old,.105);
  if(space&&!a[3]&&a[2]){a[2]=0;a[1]=8.2}a[3]=space;
  if(!a[2]){a[1]-=11*dt;a[0]+=a[1]*dt;if(a[1]<=0&&a[0]<=support&&old>=support-.02){a[0]=support;a[2]=1;a[1]=0}else if(a[0]<.105){a[0]=.105;a[2]=1;a[1]=0}}
  b=Array.from(w.bloodCatStep(b,dt,space,support));compare(a,b);
 }
});
test('polygon exact concave and hole parity including nearest tangent',()=>{
 const w=make(),cases=[[[[0,0],[4,0],[4,1],[1,1],[1,4],[0,4]]],[[[0,0],[6,0],[6,6],[0,6]],[[2,2],[4,2],[4,4],[2,4]]],[[[0,-2],[2,0],[0,2],[-2,0]]]];
 function inside(r,x,z){let h=false;for(let i=0;i<r.length;i++){const a=r[i],b=r[(i+1)%r.length];if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])h=!h}return h;}
 for(const rings of cases){
  const packed=rings.flatMap(r=>[r.length,...r.flat()]);
  for(let i=0;i<12000;i++){
   let x=rand()*10-3,z=rand()*10-3,rad=.085+rand()*1.1;
   const solid=inside(rings[0],x,z)&&!rings.slice(1).some(r=>inside(r,x,z));
   assert.equal(w.bloodPolygonSolid(packed,x,z),solid?1:0);
   let best=null;for(const r of rings)for(let j=0;j<r.length;j++){const a=r[j],b=r[(j+1)%r.length],dx=b[0]-a[0],dz=b[1]-a[1],l2=dx*dx+dz*dz;if(l2<1e-12)continue;const t=clamp(((x-a[0])*dx+(z-a[1])*dz)/l2,0,1),ex=x-(a[0]+t*dx),ez=z-(a[1]+t*dz),d=ex*ex+ez*ez;if(!best||d<best[0])best=[d,dx/Math.sqrt(l2),dz/Math.sqrt(l2)]}
   const got=w.bloodPolygonContact(packed,x,z,rad),hit=!!best&&(solid||best[0]<rad*rad-1e-10);
   assert.equal(got[0],hit?1:0);if(hit)compare(Array.from(got.slice(1)),best);
  }
 }
});
test('weather, time, HUD key groups and GPS use the same production rules',()=>{
 const w=make(),r=w.edealinaBlood;
 for(let code=0;code<=100;code++)for(const wind of [0,27,28,50]){
  const exp=[45,48].includes(code)?3:[71,73,75,77,85,86].includes(code)?4:(code>=51&&code<=67)||(code>=80&&code<=82)||(code>=95&&code<=99)?2:wind>=28?5:[1,2,3].includes(code)?1:0;
  assert.equal(r.weather(code,wind),exp);
 }
 for(let m=0;m<1440;m++){const exp=m>=311&&m<381?3:m>=1090&&m<1170?1:m>=381&&m<1090?0:2;assert.equal(r.period(m,346,1135),exp);}
 for(let mode=0;mode<=4;mode++)for(let key=0;key<=10;key++)assert.equal(r.axis(key,mode), (mode===0?[0,1,2,3,4,5,6,7,4,5,255]:[0,1,2,3,2,3,0,1,2,3,255])[key]);
 for(let i=0;i<10000;i++){
  const lat=-17.42315+(rand()-.5)*.03,lon=-49.66484+(rand()-.5)*.03;
  const x=(lon+49.66484)*27830*Math.cos(-17.42315*Math.PI/180),z=(-17.42315-lat)*27830;const hit=Math.abs(x)<=254.000001&&Math.abs(z)<=222.000001;
  const res=r.project(lat,lon);assert.equal(res.valid,hit);if(hit)compare([res.x,res.z],[clamp(x,-254,254),clamp(z,-222,222)]);
 }
});
test('invalid binary fails safely back to reference rules',()=>{
 const w=make(Buffer.from('bad wasm'));assert.equal(w.edealinaBlood.diagnostics().engine,'rust-js-fallback');assert.equal(w.bloodGroundStep([0,0,0,0,0,0,0,0],1,.05,1,0,0).length,0);assert.equal(w.edealinaBlood.weather(61,10),null);assert.equal(w.bloodPolygonSolid([],0,0),-1);
});
test('camera and traffic pure calculations preserve all tested positions',()=>{
 const w=make(),r=w.edealinaBlood;
 for(let i=0;i<10000;i++){
  const yaw=(rand()-.5)*6,pitch=(rand()-.5)*5.4,dx=(rand()-.5)*1000,dy=(rand()-.5)*1000;
  const a=yaw-dx*.006;const got=r.camera(yaw,pitch,dx,dy);
  compare([got.yaw,got.pitch],[Math.atan2(Math.sin(a),Math.cos(a)),clamp(pitch-dy*.006,-2.7,2.7)]);
  const ax=rand()*10,az=rand()*10,x=rand()*10,z=rand()*10,angle=rand()*6.28,vx=Math.cos(angle),vz=Math.sin(angle),rx=x-ax,rz=z-az;
  assert.equal(r.ahead(ax,az,vx,vz,x,z,3.3,1.05),rx*vx+rz*vz>-.55&&rx*vx+rz*vz<3.3&&Math.abs(rx*vz-rz*vx)<1.05);
 }
});
test('production drone rules preserve release, reversal, bounds and horizontal inertia',()=>{
 const w=make();let a=[7,70,14,.14,0,0,0,0],b=[...a];
 for(let i=0;i<12008;i++){
  const dt=rand()*.08,turn=Math.floor(rand()*3)-1,forward=Math.floor(rand()*3)-1,side=Math.floor(rand()*3)-1,vertical=Math.floor(rand()*3)-1;
  const step=clamp(dt,0,.06),f=1-Math.exp(-4*step);
  a[7]+=(turn*1.7-a[7])*f;a[3]+=a[7]*step;
  const s=Math.sin(a[3]),c=Math.cos(a[3]),targets=[(side*c-forward*s)*24,vertical*9,(-forward*c-side*s)*24];
  if(targets[1]===0||a[5]*targets[1]<0)a[5]=0;
  for(let j=0;j<3;j++)a[4+j]+=(targets[j]-a[4+j])*f;
  a[0]=clamp(a[0]+a[4]*step,-254,254);a[1]=clamp(a[1]+a[5]*step,.65,125);a[2]=clamp(a[2]+a[6]*step,-222,222);
  b=Array.from(w.experimentalDroneStep(b,dt,turn,forward,side,vertical));compare(a,b);
 }
});
test('Blood world handles roads, solid roofs, vertical barriers, sliding and dynamic escape',()=>{
 const w=make(),rect=(x,z,u,v,top,roof=0)=>[9,x,z,u,v,.1,top,roof,(x+u)/2,(z+v)/2,v-z,0,top-.3,.3,4,x,z,u,z,u,v,x,v];
 assert.equal(w.bloodWorldSetup([...rect(0,0,2,2,1.5,1)],[-10,0,10,0,3]),true);
 assert.equal(w.bloodWorldDynamic([]),true);
 compare(Array.from(w.bloodWorldQuery(0,[1,1])),[1.531]);
 let road=Array.from(w.bloodWorldQuery(1,[3,4]));compare(road,[1,4,3,0,-Math.PI/2,1.5]);
 assert.equal(w.bloodWorldQuery(2,[2,0,1,.105,0,0,0,0,0])[0],1);
 assert.equal(w.bloodWorldQuery(2,[2,0,1,2,0,0,0,0,0])[0],0);
 let swept=w.bloodWorldQuery(5,[2,-1,1,1,1,.105,.105]);
 assert.ok(swept[0]<-.15 && swept[0]>-.18);
 let slide=w.bloodWorldQuery(5,[2,-.17,.5,.1,1.3,.105,.105]);assert.ok(slide[0]<-.15&&slide[1]>1.2);
 let airborne=w.bloodWorldQuery(6,[-2,2.1,1,3,2.1,1]);compare(Array.from(airborne),[3,2.1,1]);
 assert.equal(w.bloodWorldDynamic(rect(4,4,5,5,1)),true);
 assert.equal(w.bloodWorldQuery(3,[2,4.5,4.5,.105,0,0,0,0,0])[0],1);
 assert.equal(w.bloodWorldQuery(3,[2,4.8,4.5,.105,1,4.5,.105,4.5,0])[0],0);
 assert.equal(w.bloodWorldDynamic([]),true);
 assert.equal(w.bloodWorldQuery(3,[2,4.5,4.5,.105,0,0,0,0,0])[0],0);
});
test('compiled Blood world matches native Rust on 7200 real-map reference queries',()=>{
 const data=JSON.parse(fs.readFileSync(path.join(__dirname,'out/world-fixtures.json'),'utf8')),w=make();
 assert.equal(w.bloodWorldSetup(data.world,data.roads),true);
 assert.equal(w.bloodWorldDynamic(data.dynamic),true);
 for(const [op,args,ref] of data.cases){
  const got=Array.from(w.bloodWorldQuery(op,args)).slice(0,ref.length);
  try{compare(got,ref)}catch(e){
   // Angles at exactly +/-PI describe the same road direction.
   if(op===1&&ref.length===6&&got.length===6&&Math.abs(Math.abs(got[4]-ref[4])-2*Math.PI)<1e-8){got[4]=ref[4];compare(got,ref)}
   else throw Error('op '+op+' args '+JSON.stringify(args)+': '+e.message);
  }
 }
 assert.equal(w.edealinaBlood.diagnostics().engine,'blood');
});
test('Blood Flight atomic state transition toggles mode, teleports, and restores safely',()=>{
 const w=make(),state=Array(16).fill(0);state[10]=1;
 assert.equal(w.bloodWorldSetup([],[-10,0,10,0,3]),true);
 const next=(op,args,s=state)=>Array.from(w.bloodFlight(op,s,args));
 let a=next(2,[0]);assert.equal(a.length,28);assert.equal(a[0],1);compare(a.slice(1,5),[7,7,14,.14]);
 a=next(1,[1],a.slice(1,17));assert.equal(a[9],1);assert.equal(a[2],.105);assert.equal(a[3],0);
 a=next(0,[.05,1,0,0,0,0,0,0,0,0,0,0],a.slice(1,17));assert.equal(a[0],1);assert.ok(a[12]>0);
 a=next(3,[999,0,1,0,0],a.slice(1,17));assert.equal(a[0],2);compare(a.slice(1,5),[7,7,14,.14]);
});
test('compiled Flight matches native transitions for all modes, destinations, buttons and restores',()=>{
 const data=JSON.parse(fs.readFileSync(path.join(__dirname,'out/flight-fixtures.json'),'utf8')),w=make();
 assert.equal(w.bloodWorldSetup(data.world,data.roads),true);assert.equal(w.bloodWorldDynamic(data.dynamic),true);
 for(const [i,[op,args,before,code,after,frame]] of data.cases.entries()){
  const q=Array.from(w.bloodFlight(op,before,args));
  try{
   assert.equal(q[0],code);compare(q.slice(1,17),after);
   if(op===0)compare(q.slice(17,28),frame);
  }catch(e){throw Error('case '+i+' op '+op+' args '+JSON.stringify(args)+' before '+JSON.stringify(before)+': '+e.message)}
 }
 assert.equal(w.edealinaBlood.diagnostics().engine,'blood');
});
test('Blood Flight chains consecutive operations, without resynchronizing from Rust',()=>{
 const d=JSON.parse(fs.readFileSync(path.join(__dirname,'out/flight-fixtures.json'),'utf8')),w=make();
 assert.equal(w.bloodWorldSetup(d.world,d.roads),true);assert.equal(w.bloodWorldDynamic(d.dynamic),true);
 let state=d.cases[0][2];
 for(const [op,args,,code,after,frame] of d.cases){
  const q=Array.from(w.bloodFlight(op,state,args));assert.equal(q[0],code);
  state=q.slice(1,17);compare(state,after);
  if(op===0)compare(q.slice(17,28),frame);
 }
});
test('Blood city builds the graph, spawns actors, and matches reference step/event sequence',()=>{
 const {CityLifeSim}=require('../src/life.js'),map=require('../mapa.json');
 const roads=map.roads,centers=[[2,0],[5,65],[-36,9],[87,16],[58,161],[0,0],[-40,-70],[100,100],[0,-105],[-110,45]],opts={cars:32,walkers:42};
 const ref=new CityLifeSim(roads,centers,opts),w=make();
 global.window=w;
 try {
  const got=new CityLifeSim(roads,centers,opts);
  function check(){
   compare([got.clock,got.seed],[ref.clock,ref.seed]);assert.equal(got.edges.length,ref.edges.length);
   assert.equal(got.cars.length,ref.cars.length);assert.equal(got.walkers.length,ref.walkers.length);
   for(const kind of ['cars','walkers'])for(let i=0;i<ref[kind].length;i++){
    const a=got[kind][i],b=ref[kind][i];
    compare([a.x,a.z,a.dx,a.dz,a.t,a.speed,a.desired,a.blocked,a.honkAt,a.greetAt,+a.near,a.pauseUntil||0,a.phase,a.phrase],[b.x,b.z,b.dx,b.dz,b.t,b.speed,b.desired,b.blocked,b.honkAt,b.greetAt,+b.near,b.pauseUntil||0,b.phase,b.phrase]);
    assert.equal(got.edges.indexOf(a.edge),ref.edges.indexOf(b.edge));
   }
  }
  check();assert.equal(w.edealinaBlood.diagnostics().calls.city_graph,1);assert.equal(w.edealinaBlood.diagnostics().calls.city_init,1);
  for(let i=0;i<1600;i++){
   const target=i%180<90?ref.cars[(i/180|0)%ref.cars.length]:ref.walkers[(i/180|0)%ref.walkers.length];
   const p={x:target.x+target.dx*1.3,y:i%200<190?.1:20,z:target.z+target.dz*1.3,mode:i%200<190?2:0},dt=.05;
   delete global.window;const a=ref.step(dt,p);global.window=w;const b=got.step(dt,p);
   assert.deepEqual(b.map(e=>[e.type,e.text]),a.map(e=>[e.type,e.text]));try{check()}catch(e){console.error("step",i,p,"clock",got.clock,"seed",got.seed);for(const kind of ["cars","walkers"])for(let j=0;j<got[kind].length;j++){const c=got[kind][j],d=ref[kind][j];if(Math.hypot(c.x-d.x,c.z-d.z)>1e-8)console.error(kind,j,c,d)}throw e;}
  }
  assert.equal(w.edealinaBlood.diagnostics().calls.city_tick,1600);
 } finally{delete global.window}
});
test('Blood ambient pet and bird trajectories match the renderer reference',()=>{
 const w=make();
 for(let i=0;i<2000;i++){
  const clock=i*.053,phase=rand()*6.28,x=rand()*300-150,z=rand()*200-100,r=4+rand()*5,h=3+rand()*3;
  const t=clock*.4+phase,p=w.edealinaBlood.ambient(0,clock,phase,x,z,1.1,0);
  compare(Array.from(p),[x+Math.cos(t)*1.1,z+Math.sin(t)*1.1,0,0]);
  const b=clock*.65+phase,q=w.edealinaBlood.ambient(1,clock,phase,x,z,r,h);
  compare(Array.from(q),[x+Math.cos(b)*r,z+Math.sin(b)*r,h+Math.sin(b*3)*.5,Math.atan2(Math.sin(b),-Math.cos(b))]);
 }
});
test('Blood city preserves actor identity and falls back safely if the compiled step is unavailable',()=>{
 const {CityLifeSim}=require('../src/life.js');
 const roads=[[0,0,0,-20,'Rua','residential'],[0,-20,20,-20,'Rua B','residential']];
 const w=make();global.window=w;
 try{
  const sim=new CityLifeSim(roads,[],{cars:1,walkers:1}),car=sim.cars[0];
  const p={x:car.x+car.dx*2.2,z:car.z+car.dz*2.2,y:.1,mode:1};
  let honks=[];for(let i=0;i<40;i++)honks.push(...sim.step(.05,p).filter(e=>e.type==='honk'));
  assert.equal(honks.length,1);assert.equal(honks[0].actor,car);assert.equal(car.speed,0);
  w.bloodCityTick=()=>null;
  const before=sim.clock;sim.step(.05,{x:200,z:200,y:1,mode:2});
  assert.equal(sim.cars[0],car);assert.equal(sim.bloodEdges,null);assert.ok(sim.clock>before);assert.ok(car.speed>0);
 }finally{delete global.window}
});
test('compiled Blood session rules match virtual spawn and timing across 5000 room states',()=>{
 const k=new WebAssembly.Instance(new WebAssembly.Module(bytes),{}).exports;k.__wasm_call_ctors?.();
 const ptr=k.blood_alloc(64*8,16),pads=Array.from({length:16},(_,i)=>[7+(i%4)*3.1,7,14+Math.floor(i/4)*3.1]);
 for(let i=0;i<5000;i++){
  const n=i%17,poses=Array.from({length:n},(_,j)=>[pads[j][0]+rand()*2-.5,7+rand()*3-1.5,pads[j][2]+rand()*2-.5]);
  const flat=poses.flat();new Float64Array(k.memory.buffer,ptr,flat.length).set(flat);
  const free=pads.findIndex(p=>poses.every(q=>Math.hypot(q[0]-p[0],q[2]-p[2])>2.7||Math.abs(q[1]-p[1])>1.1));
  assert.equal(k.session_spawn(ptr,flat.length),free<0?n%16:free);
  const now=1e12+i*100,a=now-Math.floor(rand()*30000),b=now-Math.floor(rand()*1000),c=now-Math.floor(rand()*5000);
  assert.equal(k.session_timing(now,a,b,c),+(now-a>=25000)+2*(now-b>=750)+4*(now-c>=3000));
 }
 for(const dt of [749,750,751,2999,3000,3001,24999,25000,25001])assert.equal(k.session_timing(1e6,1e6-dt,1e6-dt,1e6-dt),+(dt>=25000)+2*(dt>=750)+4*(dt>=3000));
});
test('compiled pose normalization preserves browser precision and server limits',()=>{
 const w=make(),k=new WebAssembly.Instance(new WebAssembly.Module(bytes),{}).exports;k.__wasm_call_ctors?.();const ptr=k.blood_alloc(5*8,16);
 for(let i=0;i<5000;i++){
  const x=rand()*508-254,y=rand()*125,z=rand()*444-222,yaw=rand()*1000-500,mode=i%5;
  for(const frontend of [0,1]){
   const f=frontend?100:1000,round=n=>Math.round(n*f)/f;
   assert.equal(k.session_pose(ptr,5,x,y,z,yaw,mode,frontend),1);
   compare(Array.from(new Float64Array(k.memory.buffer,ptr,5)),[round(x),round(y),round(z),round(Math.atan2(Math.sin(yaw),Math.cos(yaw))),mode]);
  }
  assert.equal(w.edealinaBlood.sessionPose(x,y,z,yaw,mode).mode,mode);
 }
 assert.equal(k.session_pose(ptr,5,254.0005,1,0,0,0,0),0);
 assert.equal(k.session_pose(ptr,5,254.0005,1,0,0,0,1),1);
 assert.equal(k.session_pose(ptr,5,255,1,0,0,0,1),0);
});
