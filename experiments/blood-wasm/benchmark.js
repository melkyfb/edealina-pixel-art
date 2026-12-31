/* Identical ABI, precomputed input trace, shared state layout, no host imports.
 * Benchmarks kinematics only, not rendering, collisions, battery or FPS. */
(function(root){
'use strict';
const initial=[7,70,14,.14,0,0,0,0];
function inputs(){
 let seed=20261231, rows=[];
 const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
 const axis=()=>Math.floor(rand()*3)-1;
 for(let i=0;i<12000;i++){
  const turn=axis(),forward=axis(),side=axis(),vertical=axis();
  rows.push([.008+rand()*.072,turn,forward,side,vertical]);
 }
 return rows;
}
function open(bytes,name){
 const module=new WebAssembly.Module(bytes);
 if(WebAssembly.Module.imports(module).length)throw Error(name+' has host imports');
 const e=new WebAssembly.Instance(module,{}).exports;
 e.__wasm_call_ctors?.();
 const ptr=(name==='Blood'?e.blood_alloc(64,16):e.alloc_state())>>>0;
 if(!ptr||!e.memory||!e.drone_step)throw Error('missing ABI');
 const state=new Float64Array(e.memory.buffer,ptr,8);
 return {name,state,step:row=>{if(e.drone_step(ptr,8,...row)!==1)throw Error('step rejected')},
 free:()=>name==='Blood'?e.blood_free(ptr,64):e.free_state(ptr)};
}
function equal(a,b,epsilon=1e-8){
 let max=0;
 for(let i=0;i<8;i++){
  if(!Number.isFinite(a[i])||!Number.isFinite(b[i]))throw Error('non-finite output');
  const err=Math.abs(a[i]-b[i]);max=Math.max(max,err);
  if(err>epsilon)throw Error('parity mismatch at field '+i+': '+a[i]+' vs '+b[i]);
 }
 return max;
}
function compare(bloodBytes,rustBytes){
 const b=open(bloodBytes,'Blood'),r=open(rustBytes,'Rust'),rows=inputs();
 try{
  let maxError=0,frames=0;
  const cases=[
   {state:initial,rows},
   {state:[253,124,221,0,0,8,22,0],rows:[[.06,0,-1,1,1],[.06,0,0,0,0],[.06,0,0,0,-1]]},
   {state:[-253,.7,-221,0,-22,-8,-22,0],rows:[[.06,0,1,-1,-1],[.06,0,0,0,0],[.06,0,0,0,1]]},
   {state:[0,7,0,0,0,-8,0,0],rows:[[.05,0,0,0,1],[.05,0,0,0,0]]},
  ];
  for(const c of cases){b.state.set(c.state);r.state.set(c.state);for(const row of c.rows){b.step(row);r.step(row);maxError=Math.max(maxError,equal(b.state,r.state));frames++;}}
  const loops=16,samples=9,calls=rows.length*loops;
  const run=(m)=>{let t=performance.now();for(let j=0;j<loops;j++){m.state.set(initial);for(const row of rows)m.step(row);}return performance.now()-t};
  run(b);run(r);run(r);run(b);
  const timings={Blood:[],Rust:[]};
  for(let i=0;i<samples;i++){
   for(const m of i%2===0?[b,r]:[r,b])timings[m.name].push(run(m));
   maxError=Math.max(maxError,equal(b.state,r.state));
  }
  const median=arr=>[...arr].sort((a,b)=>a-b)[Math.floor(arr.length/2)];
  return {frames,maxError,calls,samples,bloodMs:median(timings.Blood),rustMs:median(timings.Rust),rawTimings:timings,
    bloodBytes:bloodBytes.byteLength,rustBytes:rustBytes.byteLength};
 } finally {b.free();r.free();}
}
if(typeof module!=='undefined'&&module.exports)module.exports={compare};
else root.compareDroneWasm=compare;
})(typeof window!=='undefined'?window:globalThis);
