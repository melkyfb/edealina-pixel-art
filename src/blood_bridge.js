/* Browser host for the production Blood rules. Pure WASM, with a tested Rust/JS
 * fail-safe when compilation/instantiation or an operation traps. */
(function(root){
'use strict';
let e=null,buf=0,out=0,counts=Object.create(null),status='blood';
function mark(value){status=value;root.document?.documentElement?.setAttribute('data-game-engine',value);}
function failed(err){if(e||status==='blood')console.warn('Blood unavailable; using reference rules',err);e=null;mark('rust-js-fallback');root.document?.documentElement?.setAttribute('data-flight-engine','rust-js-fallback');}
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
root.experimentalDroneStep=(s,dt,t,f,b,v)=>state('drone_step',s,[dt,t,f,b,v]);
root.bloodGroundStep=(s,m,dt,g,t,space)=>state('ground_step',s,[m,dt,g,t,space]);
root.bloodJumpStep=(s,m,dt,space)=>state('jump_step',s,[m,dt,space]);
root.bloodCatStep=(s,dt,space,support)=>state('cat_step',s,[dt,space,support]);
root.bloodPolygonSolid=(r,x,z)=>geometry('polygon_solid',r,x,z);
root.bloodPolygonContact=(r,x,z,rad)=>geometry('polygon_contact',r,x,z,rad);
root.edealinaBlood={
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
