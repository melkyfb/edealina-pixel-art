/* Browser host for the production Blood rules. Pure WASM, with a tested Rust/JS
 * fail-safe when compilation/instantiation or an operation traps. */
(function(root){
'use strict';
let e=null,buf=0,out=0,counts=Object.create(null),status='blood';
function mark(value){status=value;root.document?.documentElement?.setAttribute('data-game-engine',value);}
function failed(err){if(e||status==='blood')console.warn('Blood unavailable; using reference rules',err);e=null;mark('rust-js-fallback');root.document?.documentElement?.setAttribute('data-flight-engine','rust-js-fallback');root.document?.documentElement?.setAttribute('data-city-engine','js-fallback');}
try{
 const bytes=Uint8Array.from(atob('__BLOOD_GAME_WASM__'),c=>c.charCodeAt(0));
 const m=new WebAssembly.Module(bytes);
 if(WebAssembly.Module.imports(m).length)throw Error('unexpected Blood host imports');
 e=new WebAssembly.Instance(m,{}).exports;e.__wasm_call_ctors?.();
 buf=e.blood_alloc(65536,16)>>>0;out=e.blood_alloc(128,16)>>>0;
 if(!buf||!out)throw Error('Blood allocation failed');
 mark('blood');
}catch(err){failed(err)}
function run(name,fn,fallback){
 if(!e)return fallback;
 try{const v=fn(e);counts[name]=(counts[name]||0)+1;return v}catch(err){failed(err);return fallback}
}
function state(name,values,args){
 if(values.length>16)return new Float64Array(0);
 return run(name,k=>{
  new Float64Array(k.memory.buffer,out,values.length).set(values);
  if(k[name](out,values.length,...args)!==1)throw Error(name+' rejected state');
  return new Float64Array(new Float64Array(k.memory.buffer,out,values.length));
 },new Float64Array(0));
}
function geometry(name,rings,x,z,radius){
 if(rings.length>8192)return name==='polygon_solid'?-1:new Float64Array(0);
 return run(name,k=>{
  new Float64Array(k.memory.buffer,buf,rings.length).set(rings);
  if(name==='polygon_solid')return k.polygon_solid(buf,rings.length,x,z);
  const hit=k.polygon_contact(out,3,buf,rings.length,x,z,radius);
  const result=new Float64Array(4);result[0]=hit;result.set(new Float64Array(k.memory.buffer,out,3),1);return result;
 },name==='polygon_solid'?-1:new Float64Array(0));
}
// One Flight instance owns this world. Bounded host buffers are reused for every frame.
let worldPtr=0,roadPtr=0,dynamicPtr=0,worldLen=0,roadLen=0,dynamicLen=0,worldReady=false;
root.bloodWorldSetup=(world,roads)=>{
 worldReady=false;
 if(world.length>262144||roads.length>32768||roads.length%5)return false;
 return run('world_setup',k=>{
  if(!worldPtr){worldPtr=k.blood_alloc(262144*8,16)>>>0;roadPtr=k.blood_alloc(32768*8,16)>>>0;dynamicPtr=k.blood_alloc(32768*8,16)>>>0;}
  if(!worldPtr||!roadPtr||!dynamicPtr)throw Error('Blood world allocation');
  new Float64Array(k.memory.buffer,worldPtr,world.length).set(world);
  new Float64Array(k.memory.buffer,roadPtr,roads.length).set(roads);
  worldLen=world.length;roadLen=roads.length;dynamicLen=0;worldReady=true;return true;
 },false);
};
root.bloodWorldDynamic=values=>{
 if(!worldReady||values.length>32768){worldReady=false;return false}
 return run('world_dynamic',k=>{
  new Float64Array(k.memory.buffer,dynamicPtr,values.length).set(values);
  dynamicLen=values.length;return true;
 },false);
};
root.bloodWorldQuery=(op,args)=>{
 if(!worldReady||args.length>16||!Array.from(args).every(Number.isFinite))return new Float64Array(0);
 return run('world_query_'+op,k=>{
  new Float64Array(k.memory.buffer,buf,args.length).set(args);
  const n=k.world_query(out,16,worldPtr,worldLen,dynamicPtr,dynamicLen,roadPtr,roadLen,op,buf,args.length);
  if(!n||n>16)throw Error('Blood world query rejected');
  return new Float64Array(new Float64Array(k.memory.buffer,out,n));
 },new Float64Array(0));
};
let flightPtr=0,flightActive=false;
root.bloodFlight=(op,values,args)=>{
 if(!worldReady||values.length!==16||args.length>16||!Array.from(values).every(Number.isFinite)||!Array.from(args).every(Number.isFinite))return new Float64Array(0);
 return run('flight_op_'+op,k=>{
  if(!flightPtr)flightPtr=k.blood_alloc(27*8,16)>>>0;
  if(!flightPtr)throw Error('Blood Flight allocation');
  const a=new Float64Array(k.memory.buffer,flightPtr,27);
  a.fill(0);a.set(values);
  new Float64Array(k.memory.buffer,buf,args.length).set(args);
  const code=k.flight_op(flightPtr,16,flightPtr+16*8,11,worldPtr,worldLen,dynamicPtr,dynamicLen,roadPtr,roadLen,op,buf,args.length);
  if(code<1||code>3)throw Error('Blood Flight rejected operation');
  const result=new Float64Array(28);result[0]=code;result.set(new Float64Array(k.memory.buffer,flightPtr,27),1);
  if(!result.every(Number.isFinite))throw Error('Blood Flight nonfinite result');
  if(op===0&&!flightActive){root.document?.documentElement?.setAttribute('data-flight-engine','blood');flightActive=true;}
  return result;
 },new Float64Array(0));
};
let cityEdgePtr=0,cityDataPtr=0,cityStatePtr=0,cityCachedEdges=null,cityActive=false;
function cityBuffers(k){
 if(!cityEdgePtr){cityEdgePtr=k.blood_alloc(32768*8,16)>>>0;cityDataPtr=k.blood_alloc(8192*8,16)>>>0;cityStatePtr=k.blood_alloc(8192*8,16)>>>0;}
 if(!cityEdgePtr||!cityDataPtr||!cityStatePtr)throw Error('Blood city allocation');
}
root.bloodCityInit=(roads,centers,cars,walkers)=>{
 if(roads.length%5||roads.length>8192||roads.length/5*16>32768||centers.length>8192||centers.length%2||cars<0||walkers<0||!Number.isInteger(cars)||!Number.isInteger(walkers)||cars+walkers>256||!roads.every(Number.isFinite)||!centers.every(Number.isFinite))return null;
 const packed=run('city_graph',k=>{
  cityBuffers(k);new Float64Array(k.memory.buffer,cityDataPtr,roads.length).set(roads);
  const n=k.city_graph(cityEdgePtr,roads.length/5*16,cityDataPtr,roads.length);
  if(n>roads.length/5*2)throw Error('Blood city graph rejected');
  const v=new Float64Array(new Float64Array(k.memory.buffer,cityEdgePtr,n*8));cityCachedEdges=v;return v;
 },null);
 if(!packed)return null;
 return run('city_init',k=>{
  new Float64Array(k.memory.buffer,cityDataPtr,centers.length).set(centers);
  const n=4+(cars+walkers)*16;
  if(k.city_init(cityStatePtr,n,cityEdgePtr,packed.length,cityDataPtr,centers.length,cars,walkers)!==1)throw Error('Blood city init rejected');
  const st=new Float64Array(k.memory.buffer,cityStatePtr,n),used=4+(st[2]+st[3])*16;
  if(used>n||!Number.isInteger(used))throw Error('Blood city state size');
  return {edges:packed,state:new Float64Array(st.slice(0,used))};
 },null);
};
root.bloodCityTick=(edges,state,dt,p)=>{
 if(!edges||edges.length>32768||state.length>8192||state.length<4||![dt,p.x,p.y,p.z,p.mode].every(Number.isFinite))return null;
 return run('city_tick',k=>{
  cityBuffers(k);if(cityCachedEdges!==edges){new Float64Array(k.memory.buffer,cityEdgePtr,edges.length).set(edges);cityCachedEdges=edges;}
  new Float64Array(k.memory.buffer,cityStatePtr,state.length).set(state);
  if(k.city_tick(cityStatePtr,state.length,cityEdgePtr,edges.length,dt,p.x,p.y,p.z,p.mode)!==1)throw Error('Blood city tick invalid');
  const v=new Float64Array(new Float64Array(k.memory.buffer,cityStatePtr,state.length));
  if(!v.every(Number.isFinite))throw Error('Blood city nonfinite output');
  if(!cityActive){root.document?.documentElement?.setAttribute('data-city-engine','blood');cityActive=true;}
  return v;
 },null);
};
root.experimentalDroneStep=(s,dt,t,f,b,v)=>state('drone_step',s,[dt,t,f,b,v]);
root.bloodGroundStep=(s,m,dt,g,t,space)=>state('ground_step',s,[m,dt,g,t,space]);
root.bloodJumpStep=(s,m,dt,space)=>state('jump_step',s,[m,dt,space]);
root.bloodCatStep=(s,dt,space,support)=>state('cat_step',s,[dt,space,support]);
root.bloodPolygonSolid=(r,x,z)=>geometry('polygon_solid',r,x,z);
root.bloodPolygonContact=(r,x,z,rad)=>geometry('polygon_contact',r,x,z,rad);
root.edealinaBlood={
 sessionPose:(x,y,z,yaw,mode)=>run('session_pose',k=>{
  if(k.session_pose(out,5,x,y,z,yaw,mode,1)!==1)return null;
  const [a,b,c,d,e]=new Float64Array(k.memory.buffer,out,5);return {x:a,y:b,z:c,yaw:d,mode:e};
 },null),
 ambient:(kind,clock,phase,x,z,r,h)=>run('ambient_pose',k=>{
  if(k.ambient_pose(out,4,kind,clock,phase,x,z,r,h)!==1)throw Error('Blood ambient pose invalid');
  return new Float64Array(new Float64Array(k.memory.buffer,out,4));
 },null),
 weather:(code,wind)=>run('weather_code',k=>k.weather_code(code,wind),null),
 period:(min,rise,set)=>run('period_code',k=>k.period_code(min,rise,set),null),
 axis:(key,mode)=>run('input_axis',k=>k.input_axis(key,mode),null),
 project:(lat,lon)=>run('project_local',k=>{
  if(!k.project_local(out,2,lat,lon))return {valid:false};
  const [x,z]=new Float64Array(k.memory.buffer,out,2);
  return {valid:true,x,z};
 },null),
 camera:(yaw,pitch,dx,dy)=>{const r=state("camera_drag",[yaw,pitch],[dx,dy]);return r.length===2?{yaw:r[0],pitch:r[1]}:null},
 ahead:(ax,az,dx,dz,x,z,range,lane)=>run("traffic_ahead",k=>!!k.traffic_ahead(ax,az,dx,dz,x,z,range,lane),null),
 diagnostics:()=>({engine:status,calls:{...counts}})
};
})(typeof window!=='undefined'?window:globalThis);
