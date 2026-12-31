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
