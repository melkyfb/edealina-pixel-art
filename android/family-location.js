/* Android family edition: local virtual position only. No GPS API. */
const FAMILY_PROGRESS_KEY='edealina.family-progress.v1';
function familyPose(state){
 if(!state||state.length<7)return null;
 const [x,y,z,yaw]=state,mode=state[6];
 if(![x,y,z,yaw].every(Number.isFinite)||Math.abs(x)>254||Math.abs(z)>222||y<0||y>125||!Number.isInteger(mode)||mode<0||mode>4)return null;
 return {v:1,x,y,z,yaw,mode};
}
function installEdealinaLocation(locate){
 let latest=null,online=false,solo=null,lastSave=-Infinity;
 function read(){
  try{const p=JSON.parse(localStorage.getItem(FAMILY_PROGRESS_KEY));return p?.v===1?familyPose([p.x,p.y,p.z,p.yaw,0,0,p.mode]):null}catch{return null}
 }
 function save(now,force=false){
  if(online||!latest||(!force&&now-lastSave<2200))return;
  lastSave=now;const p=familyPose(latest);
  try{if(p)localStorage.setItem(FAMILY_PROGRESS_KEY,JSON.stringify(p))}catch{}
 }
 function restore(p){if(p)locate(p.x,p.z,p.y,p.yaw,p.mode);else locate(NaN,NaN,7,.14,0)}
 const prior=read();if(prior)restore(prior);
 function setOnline(flag){
  flag=!!flag;if(flag===online)return;
  if(flag){solo=familyPose(latest)||read();save(performance.now(),true);}
  online=flag;latest=null;
  if(!flag){restore(solo);solo=null;lastSave=-Infinity;}
 }
 window.addEventListener('pagehide',()=>save(performance.now(),true));
 document.addEventListener('visibilitychange',()=>{if(document.hidden)save(performance.now(),true)});
 return {setOnline,update(state,now){if(!online){latest=Array.from(state);save(now)}}};
}
if(typeof module!=='undefined')module.exports={familyPose};
