const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const filename=__dirname+'/camera.js';
const camera=fs.existsSync(filename)?require(filename):{};
test('drag independently adjusts look direction and upward pitch',()=>{
 const result=camera.dragLook?.({yaw:0,pitch:0},80,-100);
 assert.ok(result?.yaw<0&&result?.pitch>0);
});
test('look pitch stays bounded and heading wraps indefinitely',()=>{
 const result=camera.dragLook?.({yaw:0,pitch:0},100000,-100000);
 assert.ok(result?.pitch<=Math.PI*.98&&Math.abs(result.yaw)<=Math.PI);
});
test('reset returns the original following camera',()=>{
 assert.deepEqual(camera.resetLook?.(),{yaw:0,pitch:0});
});
