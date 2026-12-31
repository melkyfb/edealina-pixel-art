const test=require('node:test'),assert=require('node:assert/strict');
const {CityLifeSim}=require('./life.js');
const roads=[[0,0,0,-20,'Rua','residential'],[0,-20,20,-20,'Rua B','residential'],[20,-20,20,0,'Rua C','residential'],[20,0,0,0,'Rua D','residential']];
test('traffic follows mapped lanes and changes road at intersections',()=>{
 const sim=new CityLifeSim(roads,[],{cars:1,walkers:0});
 const car=sim.cars[0],edge=car.edge;
 for(let i=0;i<800;i++)sim.step(.05,{x:200,y:1,z:200,mode:2});
 assert.notEqual(car.edge,edge);
 assert.ok(Number.isFinite(car.x)&&Number.isFinite(car.z));
 assert.ok(sim.distanceToRoad(car.x,car.z)<1.5)
});
test('stopped player ahead triggers one honk and holds traffic',()=>{
 const sim=new CityLifeSim(roads,[],{cars:1,walkers:0});
 const c=sim.cars[0],p={x:c.x+c.dx*2.2,z:c.z+c.dz*2.2,y:.1,mode:1};
 let honks=[];
 for(let i=0;i<40;i++)honks.push(...sim.step(.05,p).filter(e=>e.type==='honk'));
 assert.equal(honks.length,1);assert.equal(c.speed,0);
 for(let i=0;i<20;i++)sim.step(.05,{x:200,y:1,z:200,mode:2});
 assert.ok(c.speed>0);
});
test('a nearby pedestrian greets once, distant or high player does not',()=>{
 const sim=new CityLifeSim(roads,[],{cars:0,walkers:1});
 const p=sim.walkers[0];let events=[];
 events.push(...sim.step(.05,{x:p.x,z:p.z,y:25,mode:0}));
 assert.equal(events.length,0);
 for(let i=0;i<20;i++)events.push(...sim.step(.05,{x:p.x,z:p.z,y:.1,mode:2}));
 assert.equal(events.filter(e=>e.type==='greet').length,1)
});
