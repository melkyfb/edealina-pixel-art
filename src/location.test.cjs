const test=require('node:test'), assert=require('node:assert/strict');
const {toGamePosition,locationDecision}=require('./location.js');
test('origin and east/south projection',()=>{
 assert.deepEqual(toGamePosition(-17.42315,-49.66484),{x:0,z:0});
 const p=toGamePosition(-17.42325,-49.66474);
 assert.ok(p.x>2.6&&p.x<2.7); assert.ok(p.z>2.7&&p.z<2.9);
});
test('local Edealina coordinates fall inside the map',()=>{
 const p=toGamePosition(-17.42500,-49.66600);
 assert.ok(p&&p.x<0&&p.z>0);
});
test('outside Edealina, invalid data, and unreliable fix return fallback',()=>{
 assert.equal(toGamePosition(-16.68,-49.25),null);
 assert.equal(toGamePosition(NaN,-49.66),null);
 assert.equal(locationDecision({latitude:-17.42315, longitude:-49.66484, accuracy:1000}).position,null);
 assert.equal(locationDecision({latitude:-16.68,longitude:-49.25,accuracy:15}).reason,'outside');
});
test('progress round trips with version, lat/lon, vehicle, and height',()=>{
 const {progressFromState,parseProgress}=require('./location.js');
 const saved=progressFromState([120,20,-44,.70,0,0,0]);
 assert.equal(saved.v,1); assert.ok(saved.latitude>-17.42315); assert.ok(saved.longitude>-49.66484);
 const restored=parseProgress(JSON.stringify(saved));
 assert.ok(Math.abs(restored.x-120)<1e-8&&Math.abs(restored.z+44)<1e-8);
 assert.equal(restored.y,20);assert.equal(restored.yaw,.70);assert.equal(restored.mode,0);
 assert.equal(parseProgress('{"v":2}'),null);
 assert.equal(parseProgress(JSON.stringify({...saved,mode:33})),null);
 assert.equal(parseProgress(JSON.stringify({...saved,latitude:0})),null);
 assert.equal(parseProgress(JSON.stringify({...saved,y:-2})),null);
});
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
function mockLocation({initial,permission=false}={}) {
 const events={},windowEvents={},elements=new Map(),requests=[],locates=[];
 const key='edealina.game-progress.v1';
 const value=new Map(initial?[[key,initial]]:[]);
 let resolvePermission;
 function element(){
  return {disabled:false,textContent:'',append(...children){for(const child of children){if(child.id)elements.set(child.id,child);for(const nested of child.children||[]){if(nested.id)elements.set(nested.id,nested)}}this.children=children},setAttribute(){},blur(){},addEventListener(name,fn){this[name]=fn}};
 }
 const document={createElement:element,head:element(),body:element(),getElementById:id=>elements.get(id),addEventListener:(name,fn)=>events[name]=fn,hidden:false};
 const navigator={geolocation:{getCurrentPosition:(ok,error)=>requests.push({ok,error})}};
 if(permission)navigator.permissions={query:()=>new Promise(resolve=>{resolvePermission=resolve})};
 const context={module:{exports:{}},document,navigator,window:{addEventListener:(name,fn)=>windowEvents[name]=fn},localStorage:{getItem:k=>value.get(k)||null,setItem:(k,v)=>value.set(k,v)},performance:{now:()=>8888}};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'location.js'),'utf8'),context);
 const progress=context.module.exports.installEdealinaLocation((...args)=>locates.push(args));
 return {progress,requests,locates,button:elements.get('gps-locate'),get current(){return value.get(key)},pagehide:()=>windowEvents.pagehide(),resolvePermission};
}
test('online progress is never persisted; disconnect restores prior solo pose',()=>{
 const h=mockLocation();
 const solo=[23,18,45,0.8,0,0,0];
 h.progress.update(solo,1000);
 // Last solo state has not yet reached the usual save interval.
 h.progress.update([24,19,46,0.9,0,0,1],1100);
 h.progress.setOnline(true);
 const snapshot=h.current;
 assert.equal(JSON.parse(snapshot).mode,1);
 assert.equal(JSON.parse(snapshot).y,19);
 assert.equal(h.button.disabled,true);
 h.progress.update([-111,50,90,0,0,0,2],4000);
 h.pagehide();
 assert.equal(h.current,snapshot);
 h.progress.setOnline(false);
 assert.equal(h.button.disabled,false);
 const [x,z,y,yaw,mode]=h.locates.at(-1);
 assert.ok(Math.abs(x-24)<1e-8&&Math.abs(z-46)<1e-8);
 assert.deepEqual([y,yaw,mode],[19,.9,1]);
 assert.equal(h.current,snapshot);
});
test('GPS requests and responses cannot leak into online or later solo sessions',()=>{
 const h=mockLocation();
 h.progress.update([5,8,7,0.1,0,0,0],1000);
 h.button.click();assert.equal(h.requests.length,1);
 h.progress.setOnline(true);
 h.button.click();assert.equal(h.requests.length,1);
 h.requests[0].ok({coords:{latitude:-17.425,longitude:-49.666,accuracy:10}});
 assert.equal(h.locates.length,0);
 h.progress.setOnline(false);
 assert.equal(h.locates.length,1);
 h.button.click();assert.equal(h.requests.length,2);
 h.requests[0].error({code:1}); // Stale callback may not unlock or teleport the new GPS request.
 assert.equal(h.button.disabled,true);
 assert.equal(h.locates.length,1);
 h.requests[1].ok({coords:{latitude:-17.424,longitude:-49.665,accuracy:10}});
 assert.equal(h.button.disabled,false);
 assert.equal(h.locates.length,2);
});
test('delayed permission result is discarded across online enter/exit',async()=>{
 const h=mockLocation({permission:true});
 h.progress.setOnline(true);
 h.progress.setOnline(false);
 h.resolvePermission({state:'granted'});
 await Promise.resolve();await Promise.resolve();
 assert.equal(h.requests.length,0);
 assert.equal(h.locates.length,1);
 assert.ok(Number.isNaN(h.locates[0][0]));
});
test('dog and cat progress can be saved and restored without enabling GPS online',()=>{
 const {progressFromState,parseProgress}=require('./location.js');
 for(const mode of [3,4]){
  const s=progressFromState([12,1.6,-23,0.7,0,0,mode]);
  assert.ok(s);assert.equal(parseProgress(JSON.stringify(s)).mode,mode);
 }
 assert.equal(progressFromState([0,0,0,0,0,0,5]),null);
});
