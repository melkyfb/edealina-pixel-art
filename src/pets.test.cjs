const test=require('node:test'),assert=require('node:assert/strict');
const T=require('../three.min.js');
const {makeEdealinaPet,createEdealinaPets}=require('./pets.js');
test('both original procedural meshes have small ground-level bounds and articulated movement',()=>{
 for(const mode of [3,4]){
  const p=makeEdealinaPet(T,mode);
  const box=new T.Box3().setFromObject(p.root);
  assert.ok(box.min.y>=-.001&&box.min.y<.02);
  assert.ok(box.max.y>.30&&box.max.y<.45);
  const before=p.root.children[0].rotation.x;
  p.animate(.05,1000,2,true);
  assert.notEqual(p.root.children[0].rotation.x,before);
 }
});
test('player pet switches and tracks virtual position',()=>{
 const scene=new T.Scene();const p=createEdealinaPets({T,scene});
 p.update(.016,100,[1,.1,2,.6,0,0,3,0]);
 assert.equal(p.dog.visible,true);assert.equal(p.cat.visible,false);
 assert.deepEqual(p.dog.position.toArray(),[1,.1,2]);
 p.update(.016,116,[1,2,2,.6,0,0,4,0]);
 assert.equal(p.cat.visible,true);assert.equal(p.dog.visible,false);
 p.update(.016,132,[1,2,2,.6,0,0,0,0]);assert.equal(p.cat.visible,false);
});
