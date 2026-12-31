const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const file=__dirname+'/hud.js';
const {createInputState,installHudInputs}=fs.existsSync(file)?require(file):{};
function state(mode=0){assert.equal(typeof createInputState,'function');return createInputState(()=>mode);}
function keys(s){return [...s.keys()].sort();}
test('independent touches survive release and duplicate release',()=>{
 const s=state();s.press('p1','w');s.press('p2','arrowup');s.press('p3','q');
 assert.deepEqual(keys(s),['arrowup','q','w']);s.release('p2');s.release('p2');assert.deepEqual(keys(s),['q','w']);s.release('p1');s.release('p3');assert.deepEqual(keys(s),[]);
});
test('all drone opposite pairs replace old input and late release cannot clear new input',()=>{
 for(const [left,right] of [['w','s'],['a','d'],['q','e'],['arrowup','arrowdown'],['arrowleft','e']]){
  const s=state();s.press('old',left);s.press('new',right);assert.deepEqual(keys(s),[right]);
  s.press('old',left);s.release('old');assert.deepEqual(keys(s),[right]);s.release('new');assert.deepEqual(keys(s),[]);
 }
});
test('ground aliases share axes and two pointers on the same command remain independent',()=>{
 const s=state(1);s.press('a','w');s.press('b','arrowup');s.release('a');assert.deepEqual(keys(s),['arrowup']);
 s.press('c','s');assert.deepEqual(keys(s),['s']);s.release('b');assert.deepEqual(keys(s),['s']);
 s.press('left','a');s.press('right','e');assert.deepEqual(keys(s),['e','s']);s.reset();assert.deepEqual(keys(s),[]);
});
function fixture(mode=0){
 const events={},winEvents={},commands=[],buttons=[];
 const add=(obj,type,fn)=>(obj[type]??=[]).push(fn);
 const dispatch=(obj,type,event={})=>{for(const handler of obj[type]||[])handler(event)};
 let currentMode=mode;
 const button=key=>{const b={dataset:{k:key},attrs:{},captured:new Set,closest(sel){return sel==='footer .pad button[data-k]'?this:null},
  setAttribute(name,value){this.attrs[name]=value},setPointerCapture(id){this.captured.add(id)},hasPointerCapture(id){return this.captured.has(id)},releasePointerCapture(id){this.captured.delete(id)}};buttons.push(b);return b};
 const doc={hidden:false,addEventListener:(t,f)=>add(events,t,f),querySelectorAll:()=>buttons,querySelector:()=>null,getElementById:()=>null};
 const win={innerWidth:400,innerHeight:800,addEventListener:(t,f)=>add(winEvents,t,f)};
 const controller=installHudInputs({doc,win,getMode:()=>currentMode,onChange:k=>commands.push([...k]),onResetPosition:()=>{}});
 function down(b,id){dispatch(events,'pointerdown',{target:b,pointerId:id,button:0,preventDefault(){}})}
 function end(type,id,target={}){dispatch(events,type,{pointerId:id,target})}
 return {button,doc,win,controller,commands,down,end,dispatchDoc:(t,e)=>dispatch(events,t,e),dispatchWin:(t,e)=>dispatch(winEvents,t,e),setMode:m=>{currentMode=m;controller.reset()}};
}
test('native event path captures the actual button and handles outside release / cancel / lost capture',()=>{
 assert.equal(typeof installHudInputs,'function');const f=fixture();const up=f.button('arrowup'),forward=f.button('w');
 for(let i=0;i<8;i++){f.down(up,i);assert.ok(up.captured.has(i));assert.equal(up.attrs['aria-pressed'],'true');f.end('pointerup',i);assert.equal(up.attrs['aria-pressed'],'false');}
 f.down(up,20);f.down(forward,21);f.end('pointercancel',20);assert.equal(up.attrs['aria-pressed'],'false');assert.equal(forward.attrs['aria-pressed'],'true');
 f.end('lostpointercapture',21,forward);f.end('pointerup',21);assert.equal(forward.attrs['aria-pressed'],'false');
});
test('global reset clears both visual and engine state and leaves no stale touches',()=>{
 const f=fixture();const forward=f.button('w'),back=f.button('s');
 for(const cause of ['blur','visibilitychange','pagehide','orientationchange','mode','menu']){
  f.down(forward,30);assert.equal(forward.attrs['aria-pressed'],'true');
  if(cause==='visibilitychange'){f.doc.hidden=true;f.dispatchDoc(cause,{});f.doc.hidden=false;}
  else if(cause==='mode')f.setMode(1);
  else if(cause==='menu')f.dispatchDoc('pointerdown',{target:{closest:s=>s==='button,select,input,a,dialog,#edealina-multiplayer .mp-panel'?{}:null}});
  else f.dispatchWin(cause,{});
  assert.equal(forward.attrs['aria-pressed'],'false',cause);assert.deepEqual(f.commands.at(-1),[],cause);assert.equal(forward.captured.size,0,cause);
  f.down(back,31);f.end('pointerup',30);assert.equal(back.attrs['aria-pressed'],'true');f.end('pointerup',31);
 }
});

test('every HUD key clears after repeated presses, even if capture fails',()=>{
 const f=fixture();for(const key of ['w','s','a','d','q','e','arrowup','arrowdown',' ']){
  const b=f.button(key);
  for(let i=0;i<5;i++){f.down(b,91);assert.equal(b.attrs['aria-pressed'],'true');f.end('pointerup',91);assert.equal(b.attrs['aria-pressed'],'false');}
 }
 const b=f.button('w');b.setPointerCapture=()=>{throw Error('unavailable')};f.down(b,96);f.end('pointerup',96);assert.equal(b.attrs['aria-pressed'],'false');
});
test('touches on the canvas preserve active HUD controls and late cancelled opposites do not affect replacement',()=>{
 const f=fixture();const front=f.button('w'),back=f.button('s');
 f.down(front,1);f.dispatchDoc('pointerdown',{target:{closest:s=>s==='#view'?{}:null},pointerId:2,button:0});
 assert.equal(front.attrs['aria-pressed'],'true');
 f.down(back,3);assert.equal(front.attrs['aria-pressed'],'false');assert.equal(back.attrs['aria-pressed'],'true');
 f.end('pointercancel',1);assert.equal(back.attrs['aria-pressed'],'true');f.end('pointerup',3);assert.deepEqual(f.commands.at(-1),[]);
});
test('keyboard and pointer do not release each other, a held repeat cannot revive a reset input',()=>{
 const f=fixture(),forward=f.button('w');const event=(key,code,repeat=false)=>({key,code,repeat,preventDefault(){}});
 f.down(forward,1);f.dispatchWin('keydown',event('w','KeyW'));f.end('pointerup',1);assert.equal(forward.attrs['aria-pressed'],'true');
 f.dispatchWin('blur',{});f.dispatchWin('keydown',event('w','KeyW',true));assert.equal(forward.attrs['aria-pressed'],'false');
 f.dispatchWin('keyup',event('w','KeyW'));f.dispatchWin('keydown',event('w','KeyW'));assert.equal(forward.attrs['aria-pressed'],'true');
 f.dispatchWin('keyup',event('w','KeyW'));assert.equal(forward.attrs['aria-pressed'],'false');
});
