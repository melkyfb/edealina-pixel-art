/* Original procedural low-poly pets. No external assets or runtime dependencies.
 * +Y up, forward -Z, ground plane at y=0; pivots drive diagonal walking and jumps. */
(function(){
"use strict";
function makeEdealinaPet(T,mode,accent){
 const isDog=mode===3, root=new T.Group, body=new T.Group;root.add(body);
 const colors=isDog?{fur:0xc68a48,light:0xf4d7a1,dark:0x845128,eye:0x241d17,collar:accent??0x28b4d4}: {fur:0xda8c45,light:0xffe9c9,dark:0x995222,eye:0x212620,collar:accent??0x9b63c8};
 function part(parent,x,y,z,w,h,d,color,geometry){
   const m=new T.Mesh(geometry||new T.BoxGeometry(1,1,1),new T.MeshStandardMaterial({color,roughness:.94,flatShading:true}));
   m.position.set(x,y,z);m.scale.set(w,h,d);m.castShadow=m.receiveShadow=true;parent.add(m);return m;
 }
 const ell=(parent,x,y,z,w,h,d,c)=>part(parent,x,y,z,w,h,d,c,new T.IcosahedronGeometry(.5,0));
 const ball=(parent,x,y,z,w,h,d,c)=>part(parent,x,y,z,w,h,d,c,new T.SphereGeometry(.5,7,5));
 const legs=[], tail=new T.Group;
 if(isDog){
  // Compact corgi-inspired silhouette: short paws, broad chest, floppy ears and bright bandana.
  ell(body,0,.244,.035,.24,.26,.53,colors.fur);
  ell(body,0,.19,-.16,.22,.23,.24,colors.light);
  ell(body,0,.26,.17,.24,.24,.23,colors.fur);
  const head=new T.Group;head.position.set(0,.327,-.245);body.add(head);
  ball(head,0,.018,-.018,.28,.245,.25,colors.fur);
  ell(head,0,-.038,-.112,.18,.125,.135,colors.light);
  ell(head,0,-.018,-.175,.075,.052,.051,0x282527);
  for(const sign of [-1,1]){
    const ear=ell(head,sign*.125,.018,.015,.12,.225,.085,colors.dark);ear.rotation.z=sign*.34;ear.rotation.x=.15;
    ball(head,sign*.074,.045,-.115,.036,.042,.028,colors.eye);
    ball(head,sign*.077,.053,-.129,.013,.015,.009,0xffffff);
    for(const z of [-.15,.18]){const pivot=new T.Group;pivot.position.set(sign*.073,.207,z);body.add(pivot);legs.push({pivot,sign,z});
      ell(pivot,0,-.087,0,.079,.16,.085,colors.fur);ell(pivot,0,-.164,-.015,.095,.075,.124,colors.light);}
  }
  const collar=part(body,0,.245,-.21,.212,.063,.045,colors.collar,new T.CylinderGeometry(.5,.5,1,10));collar.rotation.x=Math.PI/2;
  ell(body,0,.175,-.232,.059,.074,.021,0xffcf69);
  tail.position.set(0,.27,.235);body.add(tail);const tailBase=ell(tail,0,.048,.066,.074,.12,.18,colors.fur);tailBase.rotation.x=-.55;
  ell(tail,0,.092,.13,.067,.074,.09,colors.light);
 }else{
  // Small tabby with triangular ears, facial markings and a curved, striped tail.
  ell(body,0,.185,.025,.17,.205,.43,colors.fur);ell(body,0,.15,-.105,.15,.15,.23,colors.light);
  const head=new T.Group;head.position.set(0,.258,-.20);body.add(head);
  ball(head,0,0,0,.22,.21,.19,colors.fur);
  for(const sign of [-1,1]){
    const ear=part(head,sign*.069,.119,.004,.115,.125,.083,colors.fur,new T.ConeGeometry(.5,1,3));ear.rotation.z=-sign*.13;
    const inner=part(head,sign*.069,.128,-.035,.063,.073,.015,0xeeb1a7,new T.ConeGeometry(.5,1,3));inner.rotation.z=-sign*.13;
    ball(head,sign*.065,.018,-.082,.042,.037,.022,0xcad76d);
    ball(head,sign*.065,.018,-.095,.015,.032,.013,colors.eye);
    ell(head,sign*.037,-.04,-.084,.076,.052,.058,colors.light);
    for(let i=0;i<2;i++){const whisker=part(head,sign*.09,-.043+i*.017,-.098,.09,.008,.008,0x5f5549);whisker.rotation.z=sign*(i===0?-.18:.18);}
    for(const z of [-.11,.15]){const pivot=new T.Group;pivot.position.set(sign*.058,.15,z);body.add(pivot);legs.push({pivot,sign,z});
      ell(pivot,0,-.054,0,.047,.112,.055,colors.fur);ell(pivot,0,-.124,-.015,.065,.051,.081,colors.light);}
    for(const z of [-.03,.065,.16]){const stripe=ell(body,sign*.075,.205,z,.031,.11,.055,colors.dark);stripe.rotation.z=sign*.18;}
  }
  ell(head,0,-.02,-.114,.035,.027,.022,0xe78d89);
  for(const z of [-.045,-.01,.025])ell(head,0,.092,z,.034,.02,.025,colors.dark);
  tail.position.set(0,.19,.22);body.add(tail);
  let seg=tail;for(let i=0;i<5;i++){const p=new T.Group;p.position.set(0,i===0?0:.067,i===0?0:.034);p.rotation.x=i===0?.55:-.14;seg.add(p);ell(p,0,.038,.016,.047-i*.004,.10,.05-i*.004,i%2===0?colors.dark:colors.fur);seg=p;}
  ell(body,0,.13,-.174,.045,.055,.02,colors.collar);
 }
 root.scale.setScalar(isDog?.91:.79);
 let phase=0;
 function animate(dt,now,speed=0,jumping=false){
  const running=Math.min(1,Math.abs(speed)/(isDog?2.1:2.7));phase+=Math.max(0,dt)*(3+running*15);
  for(const {pivot,sign,z} of legs){
    const p=phase+((sign>0)===(z>0)?0:Math.PI);
    pivot.rotation.x=jumping?(z<0?-.5:.7):Math.sin(p)*running*(isDog?.70:.88);
  }
  body.position.y=jumping?0:Math.abs(Math.sin(phase))*running*(isDog?.018:.012);
  body.rotation.x=jumping?-.14:0;tail.rotation.y=Math.sin(now*.009)*(isDog?.6:.22);tail.rotation.z=Math.sin(now*.003)*(isDog?.08:.19);
 }
 return {root,animate,height:isDog?.426:.376,footprint:isDog?.205:.107};
}
function createEdealinaPets({T,scene}){
 const dog=makeEdealinaPet(T,3),cat=makeEdealinaPet(T,4);scene.add(dog.root,cat.root);dog.root.visible=cat.root.visible=false;
 let last=null;
 return {dog:dog.root,cat:cat.root,update(dt,now,state){
  const [x,y,z,yaw,vx,vz,mode]=state,dogMode=mode===3,catMode=mode===4;dog.root.visible=dogMode;cat.root.visible=catMode;
  if(!dogMode&&!catMode){last=null;return}
  const pet=dogMode?dog:cat,position=pet.root.position;
  const speed=dt>0&&last?.mode===mode?Math.hypot(x-last.x,z-last.z)/dt:Math.hypot(vx||0,vz||0);
  const airborne=last?.mode===mode&&Math.abs(y-last.y)>.009||state[9]===1;position.set(x,y,z);pet.root.rotation.y=yaw;
  pet.animate(dt,now,speed,airborne);last={x,y,z,mode};
 }};
}
if(typeof module!=='undefined'&&module.exports)module.exports={makeEdealinaPet,createEdealinaPets};else{window.makeEdealinaPet=makeEdealinaPet;window.createEdealinaPets=createEdealinaPets;}
})();
