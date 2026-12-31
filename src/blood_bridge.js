/* Browser host for the production Blood rules. Pure WASM, with a tested Rust/JS
 * fail-safe when compilation/instantiation or an operation traps. */
(function(root){
'use strict';
let e=null,buf=0,out=0,counts=Object.create(null),status='blood';
function mark(value){status=value;root.document?.documentElement?.setAttribute('data-game-engine',value);}
function failed(err){if(e||status==='blood')console.warn('Blood unavailable; using reference rules',err);e=null;mark('rust-js-fallback');}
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
