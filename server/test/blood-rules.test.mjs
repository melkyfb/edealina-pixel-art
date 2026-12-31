import test from 'node:test';
import assert from 'node:assert/strict';
import {validPoseBounds,bloodRulesActive} from '../lib/blood-rules.mjs';
test('production Blood kernel is active and numeric pose admission matches the reference',()=>{
 assert.equal(bloodRulesActive(),true);
 for(const x of [-255,-254,0,254,255])for(const y of [-1,0,125,126])for(const z of [-223,-222,0,222,223])for(const yaw of [-1e6-1,-1e6,0,1e6,1e6+1])for(const mode of [-1,0,1,2,3,4,5]){
  assert.equal(validPoseBounds(x,y,z,yaw,mode), x>=-254&&x<=254&&y>=0&&y<=125&&z>=-222&&z<=222&&Math.abs(yaw)<=1e6&&Number.isInteger(mode)&&mode>=0&&mode<=4);
 }
 assert.equal(validPoseBounds(NaN,7,0,0,1),false);assert.equal(validPoseBounds(0,7,0,0,0.5),false);
});
test('Blood session spawn, expiry and cooldown match production boundaries',async()=>{
 const {spawnPose,timingRules}=await import('../lib/blood-rules.mjs');
 assert.deepEqual(spawnPose([]),{x:7,y:7,z:14,yaw:.14,mode:0});
 assert.deepEqual(spawnPose([{x:7,y:7,z:14}]),{x:10.1,y:7,z:14,yaw:.14,mode:0});
 assert.deepEqual(spawnPose([{x:7,y:9,z:14}]),{x:7,y:7,z:14,yaw:.14,mode:0});
 for(const elapsed of [0,749,750,2999,3000,24999,25000,25001,-1]){
  const now=1000000,then=now-elapsed;
  assert.deepEqual(timingRules(now,then,then,then),{expired:elapsed>=25000,pollReady:elapsed>=750,chatReady:elapsed>=3000});
 }
});
