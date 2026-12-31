/* Native pointer ownership for the HUD. No delegated framework event target or
 * browser :active state is used as a source of truth for the simulation. */
(function(){
"use strict";
const padSelector='footer .pad button[data-k]';
const menuSelector='button,select,input,a,dialog,#edealina-multiplayer .mp-panel';
const keyOrder=['w','s','a','d','q','e','arrowup','arrowdown','arrowleft','arrowright',' '];
const valid=new Set(keyOrder);
function axis(key,mode){
 const rule=typeof window!=="undefined"?window.edealinaBlood?.axis(keyOrder.indexOf(key),mode):null;
 if(rule!=null)return rule===255?null:[Math.floor(rule/2),rule%2];

 const pairs=mode===0?[[['w'],['s']],[['a'],['d']],[['q','arrowleft'],['e','arrowright']],[['arrowup'],['arrowdown']]]:
  [[['w','arrowup'],['s','arrowdown']],[['a','q','arrowleft'],['d','e','arrowright']]];
 for(let i=0;i<pairs.length;i++)for(let side=0;side<2;side++)if(pairs[i][side].includes(key))return [i,side];
 return null;
}
function createInputState(getMode){
 const held=new Map();
 function press(id,key){
  if(held.has(id)||!valid.has(key))return false;
  const a=axis(key,getMode());
  if(a)for(const record of held.values()){
   const b=axis(record.key,getMode());
   if(record.active&&b&&a[0]===b[0]&&a[1]!==b[1])record.active=false;
  }
  held.set(id,{key,active:true});return true;
 }
 function release(id){return held.delete(id)}
 function keys(){return new Set([...held.values()].filter(x=>x.active).map(x=>x.key))}
 return {press,release,keys,reset:()=>held.clear()};
}
function installHudInputs({doc,win,getMode,onChange,onResetPosition}){
 const state=createInputState(getMode),pointers=new Map();
 const pid=id=>'pointer:'+id;
 function sync(){
  const keys=state.keys();
  for(const b of doc.querySelectorAll(padSelector))b.setAttribute('aria-pressed',String(keys.has(b.dataset.k)));
  onChange([...keys]);
 }
 function finish(id,releaseCapture=true){
  const b=pointers.get(id);
  if(!b)return;
  pointers.delete(id);state.release(pid(id));sync();
  if(releaseCapture&&b.hasPointerCapture?.(id)){try{b.releasePointerCapture(id)}catch(_){}}
 }
 function reset(){
  const captured=[...pointers];pointers.clear();state.reset();sync();
  for(const [id,b] of captured)if(b.hasPointerCapture?.(id)){try{b.releasePointerCapture(id)}catch(_){}}
 }
 doc.addEventListener('pointerdown',e=>{
  const b=e.target?.closest?.(padSelector);
  if(!b){
   // A second finger on the 3D canvas still controls the look independently.
   if(e.target?.closest?.(menuSelector))reset();
   return;
  }
  if(e.button!==0||pointers.has(e.pointerId)||!valid.has(b.dataset.k))return;
  e.preventDefault();
  // Capture the real native button, not Yew's delegated currentTarget (body).
  pointers.set(e.pointerId,b);
  try{b.setPointerCapture(e.pointerId)}catch(_){}
  state.press(pid(e.pointerId),b.dataset.k);sync();
 },{capture:true,passive:false});
 for(const type of ['pointerup','pointercancel','lostpointercapture']){
  doc.addEventListener(type,e=>{
   if(type==='lostpointercapture'&&pointers.get(e.pointerId)!==e.target)return;
   finish(e.pointerId,type!=='lostpointercapture');
  },true);
 }
 // If a desktop mouse loses its release outside the window, an unpressed move is a safe fallback.
 doc.addEventListener('pointermove',e=>{if(e.pointerType==='mouse'&&e.buttons===0)finish(e.pointerId)},true);
 const edit='input,select,textarea,[contenteditable="true"],#edealina-multiplayer .mp-panel,dialog';
 const editing=e=>!!e.target?.closest?.(edit);
 const keyId=e=>'keyboard:'+(e.code||e.key.toLowerCase());
 win.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.altKey||e.metaKey||editing(e)||doc.querySelector('dialog[open]'))return;
  const key=e.key.toLowerCase();
  if(key==='r'&&!e.repeat){reset();onResetPosition();return;}
  if(!valid.has(key))return;
  if(key.startsWith('arrow')||key===' ')e.preventDefault();
  if(!e.repeat&&state.press(keyId(e),key))sync();
 });
 win.addEventListener('keyup',e=>{
  if(state.release(keyId(e))){if(e.key===' ')e.preventDefault();sync();}
 },true);
 // Opening native selects, dialogs and panels must not leave a held command.
 doc.addEventListener('focusin',e=>{if(editing(e))reset()},true);
 doc.addEventListener('change',e=>{if(e.target?.closest?.('select'))reset()},true);
 doc.addEventListener('click',e=>{if(!e.target?.closest?.(padSelector)&&e.target?.closest?.(menuSelector))reset()},true);
 win.addEventListener('blur',reset);
 win.addEventListener('pagehide',reset);
 doc.addEventListener('visibilitychange',()=>{if(doc.hidden)reset()});
 win.addEventListener('orientationchange',reset);
 let portrait=win.innerHeight>=win.innerWidth;
 win.addEventListener('resize',()=>{const next=win.innerHeight>=win.innerWidth;if(next!==portrait){portrait=next;reset()}});
 sync();
 return {reset};
}
if(typeof module!=='undefined'&&module.exports)module.exports={createInputState,installHudInputs};
if(typeof window!=='undefined'){
 let hud=null;
 window.installEdealinaHud=(onChange,onResetPosition)=>{
  hud=installHudInputs({doc:document,win:window,getMode:()=>Number(document.getElementById('vehicle')?.value||0),
   onChange:keys=>onChange(keys.join('|')),onResetPosition});
 };
 window.resetHudInputs=()=>hud?.reset();
}
})();
