/* Blood game rules are shared by browser and server. Token hashing, authentication,
 * Redis atomicity, input shape checks and rate limits remain native Node code. */
import encoded from "./blood-kernel.mjs";
let kernel=null;
try{
 const m=new WebAssembly.Module(Buffer.from(encoded,"base64"));
 if(WebAssembly.Module.imports(m).length)throw Error("unexpected Blood imports");
 kernel=new WebAssembly.Instance(m,{}).exports;kernel.__wasm_call_ctors?.();
}catch(_){kernel=null}
export function validPoseBounds(x,y,z,yaw,mode){
 // The caller additionally verifies types and finiteness. Reject non-integers here too.
 if(![x,y,z,yaw].every(Number.isFinite)||!Number.isInteger(mode)||mode<0||mode>4)return false;
 const fallback=()=>x>=-254&&x<=254&&y>=0&&y<=125&&z>=-222&&z<=222&&Math.abs(yaw)<=1e6;
 if(!kernel)return fallback();
 try{return kernel.pose_valid(x,y,z,yaw,mode)===1&&fallback()}catch(_){kernel=null;return fallback()}
}
export function bloodRulesActive(){return !!kernel}

// Preserve the authoritative Node policy even if the numerical kernel is unavailable.
let scratch=0;
export function timingRules(now,updated,poll,chat){
 const ref={expired:now-updated>=25000,pollReady:now-poll>=750,chatReady:now-chat>=3000};
 if(!kernel||![now,updated,poll,chat].every(Number.isFinite))return ref;
 try{
  const bits=kernel.session_timing(now,updated,poll,chat),got={expired:!!(bits&1),pollReady:!!(bits&2),chatReady:!!(bits&4)};
  return got.expired===ref.expired&&got.pollReady===ref.pollReady&&got.chatReady===ref.chatReady?got:ref;
 }catch(_){kernel=null;return ref}
}
export function spawnPose(poses){
 const pads=Array.from({length:16},(_,i)=>({x:7+(i%4)*3.1,z:14+Math.floor(i/4)*3.1,y:7,yaw:.14,mode:0}));
 const index=pads.findIndex(p=>poses.every(q=>Math.hypot(q.x-p.x,q.z-p.z)>2.7||Math.abs(q.y-p.y)>1.1));
 const ref=index<0?poses.length%16:index;
 if(!kernel||poses.length>16||!poses.every(p=>[p.x,p.y,p.z].every(Number.isFinite)))return pads[ref];
 try{
  if(!scratch)scratch=kernel.blood_alloc(64*8,16)>>>0;
  if(!scratch)throw Error('allocation');
  const data=poses.flatMap(p=>[p.x,p.y,p.z]);new Float64Array(kernel.memory.buffer,scratch,data.length).set(data);
  const got=kernel.session_spawn(scratch,data.length);
  return pads[got===ref?got:ref];
 }catch(_){kernel=null;return pads[ref]}
}
export function normalizePose(p){
 const round=n=>Math.round(n*1000)/1000;
 const ref={x:round(p.x),y:round(p.y),z:round(p.z),yaw:round(Math.atan2(Math.sin(p.yaw),Math.cos(p.yaw))),mode:p.mode};
 if(!kernel)return ref;
 try{
  if(!scratch)scratch=kernel.blood_alloc(64*8,16)>>>0;
  if(!scratch)throw Error('allocation');
  if(kernel.session_pose(scratch,5,p.x,p.y,p.z,p.yaw,p.mode,0)!==1)return ref;
  const [x,y,z,yaw,mode]=new Float64Array(kernel.memory.buffer,scratch,5);
  const got={x,y,z,yaw,mode};return Object.keys(ref).every(k=>Object.is(ref[k],got[k]))?got:ref;
 }catch(_){kernel=null;return ref}
}
