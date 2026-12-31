/* Free look changes only the local camera, never the vehicle or network state. */
(function(){
"use strict";
const resetLook=()=>({yaw:0,pitch:0});
function dragLook(look,dx,dy){
 const result=typeof window!=="undefined"?window.edealinaBlood?.camera(look.yaw,look.pitch,dx,dy):null;
 if(result)return result;
 const angle=look.yaw-dx*.006;
 return {yaw:Math.atan2(Math.sin(angle),Math.cos(angle)),pitch:Math.max(-2.7,Math.min(2.7,look.pitch-dy*.006))};
}
function installEdealinaLook(view,T,cam){
 let look=resetLook(),pointer=null,lastX=0,lastY=0;
 const reset=()=>{look=resetLook()};
 view.style.cursor='grab';
 view.title='Arraste para olhar ao redor. Clique duas vezes para centralizar.';
 view.addEventListener('pointerdown',e=>{
  if(pointer!==null||e.button!==0)return;
  pointer=e.pointerId;lastX=e.clientX;lastY=e.clientY;
  view.setPointerCapture(pointer);view.style.cursor='grabbing';
 });
 view.addEventListener('pointermove',e=>{
  if(e.pointerId!==pointer)return;
  look=dragLook(look,e.clientX-lastX,e.clientY-lastY);
  lastX=e.clientX;lastY=e.clientY;
 });
 const finish=e=>{if(e.pointerId===pointer){pointer=null;view.style.cursor='grab'}};
 for(const type of ['pointerup','pointercancel','lostpointercapture'])view.addEventListener(type,finish);
 view.addEventListener('dblclick',reset);
 window.addEventListener('keydown',e=>{if(e.code==='KeyC'&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.target?.matches?.('input,textarea,select,[contenteditable]'))reset()});
 const button=document.createElement('button');
 button.type='button';button.textContent='🎥 Centralizar câmera';button.title='Voltar à câmera original (C)';
 button.style.cssText='width:100%;margin-top:4px;text-align:center;cursor:pointer;display:none';
 button.addEventListener('click',()=>{reset();button.blur()});
 document.querySelector('#edealina-weather')?.append(button);
 const rotation=new T.Euler(0,0,0,'YXZ');
 return ()=>{
  const moved=Math.abs(look.yaw)>.001||Math.abs(look.pitch)>.001;
  button.style.display=moved?'block':'none';
  if(!moved)return;
  rotation.setFromQuaternion(cam.quaternion,'YXZ');
  rotation.y+=look.yaw;
  rotation.x=Math.max(-Math.PI/2+.035,Math.min(Math.PI/2-.035,rotation.x+look.pitch));
  cam.quaternion.setFromEuler(rotation);
 };
}
if(typeof module!=='undefined'&&module.exports)module.exports={dragLook,resetLook};
if(typeof window!=='undefined')window.installEdealinaLook=installEdealinaLook;
})();
