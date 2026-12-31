/* Only included in the separate experimental HTML; no production PWA changes. */
(function(){
 const bytes=Uint8Array.from(atob('__BLOOD_WASM__'),c=>c.charCodeAt(0));
 const module=new WebAssembly.Module(bytes);
 if(WebAssembly.Module.imports(module).length)throw Error('Blood kernel must have no host imports');
 const e=new WebAssembly.Instance(module,{}).exports;
 e.__wasm_call_ctors?.();
 const ptr=e.blood_alloc(64,16)>>>0;
 if(!ptr)throw Error('Blood memory allocation failed');
 let frames=0;
 window.experimentalDroneStep=(state,dt,turn,forward,side,vertical)=>{
  const view=new Float64Array(e.memory.buffer,ptr,8);
  view.set(state);
  if(e.drone_step(ptr,8,dt,turn,forward,side,vertical)!==1)throw Error('Blood step rejected');
  frames++;
  return new Float64Array(view);
 };
 window.addEventListener('load',()=>{
  const label=document.createElement('div');
  label.style.cssText='position:fixed;top:0;left:50%;transform:translateX(-50%);z-index:10;background:#781b3c;color:white;padding:5px 12px;font:600 12px Arial;border-radius:0 0 9px 9px;pointer-events:none';
  label.textContent='EXPERIMENTO BLOOD · aguardando';
  document.body.append(label);
  setInterval(()=>{label.textContent='EXPERIMENTO BLOOD · '+frames+' passos';},300);
 });
})();
