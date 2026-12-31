// Deterministic, local-only ambient city simulation. No player data leaves the page.
class CityLifeSim {
 constructor(roads,places=[],opts={}){
  this.clock=0;this.seed=7128;this.graph=new Map;this.edges=[];this.cars=[];this.walkers=[];
  const blood=typeof window!=='undefined'&&window.bloodCityInit?.(
   roads.flatMap(([x,z,u,v,,kind])=>[x,z,u,v,kind==='primary'?4.4:3]),
   places.length?places.flat():[0,0],opts.cars??32,opts.walkers??42);
  if(blood){
   this.bloodEdges=blood.edges;
   for(let i=0;i<blood.edges.length;i+=8){
    const [x,z,u,v,len,dx,dz,width]=blood.edges.subarray(i,i+8);
    const edge={x,z,u,v,len,dx,dz,width,from:x+','+z,to:u+','+v,bloodIndex:this.edges.length};this.edges.push(edge);
    if(!this.graph.has(edge.from))this.graph.set(edge.from,[]);this.graph.get(edge.from).push(edge);
   }
   const st=blood.state;for(let i=0;i<st[2];i++)this.cars.push({kind:'car'});
   for(let i=0;i<st[3];i++)this.walkers.push({kind:'walker'});
   this.applyBlood(st);return;
  }
  const key=(x,z)=>x+','+z,limit=(x,z)=>Math.abs(x)<=254&&Math.abs(z)<=222;
  for(const [x,z,u,v,,kind] of roads){
   let len=Math.hypot(u-x,v-z);if(len<.7||!limit(x,z)||!limit(u,v))continue;
   for(const [a,b,c,d] of [[x,z,u,v],[u,v,x,z]]){
    const edge={x:a,z:b,u:c,v:d,len,dx:(c-a)/len,dz:(d-b)/len,width:kind==='primary'?4.4:3,from:key(a,b),to:key(c,d)};
    this.edges.push(edge);
    if(!this.graph.has(edge.from))this.graph.set(edge.from,[]);
    this.graph.get(edge.from).push(edge);
   }
  }
  const candidates=this.edges.filter(e=>e.len>5);
  const centers=places.length?places:[[0,0]];
  for(const [kind,count] of [['car',opts.cars??32],['walker',opts.walkers??42]]){
   const used=new Set;
   for(let i=0;i<count&&candidates.length;i++){
    const center=centers[i%centers.length];
    let pool=candidates.filter(e=>!used.has(e)&&Math.hypot((e.x+e.u)/2-center[0],(e.z+e.v)/2-center[1])<(i<count*.65?32:90));
    if(!pool.length)pool=candidates.filter(e=>!used.has(e));
    if(!pool.length)break;
    const edge=pool[Math.floor(this.rand()*pool.length)];used.add(edge);
    const a={kind,edge,t:edge.len*(.18+this.rand()*.62),speed:0,desired:kind==='car'?2.1+this.rand()*1.4:.38+this.rand()*.28,x:0,z:0,dx:edge.dx,dz:edge.dz,blocked:0,honkAt:0,greetAt:0,near:false,phrase:i%3,phase:this.rand()*6.28};
    this.place(a);
    (kind==='car'?this.cars:this.walkers).push(a);
   }
  }
 }
 applyBlood(st){
  this.seed=st[0];this.clock=st[1];
  const events=[],actors=[...this.cars,...this.walkers];
  for(let j=0;j<actors.length;j++){
   const a=actors[j],i=4+j*16;
   a.edge=this.edges[st[i]];a.t=st[i+1];a.speed=st[i+2];a.desired=st[i+3];a.x=st[i+4];a.z=st[i+5];a.dx=st[i+6];a.dz=st[i+7];
   a.blocked=st[i+8];a.honkAt=st[i+9];a.greetAt=st[i+10];a.near=!!st[i+11];a.phrase=st[i+12];a.phase=st[i+13];a.pauseUntil=st[i+14];
   if(st[i+15]===1)events.push({type:'honk',actor:a,text:'Biiip!'});
   else if(st[i+15]===2)events.push({type:'greet',actor:a,text:['Oi!','Olá!','Tudo bem?'][a.phrase]});
  }
  return events;
 }
 rand(){return (this.seed=this.seed*16807%2147483647)/2147483647}
 place(a){
  const e=a.edge,side=a.kind==='car'?e.width*.24:e.width*.5+.73;
  a.x=e.x+e.dx*a.t-e.dz*side;a.z=e.z+e.dz*a.t+e.dx*side;
  a.dx=e.dx;a.dz=e.dz;
 }
 distanceToRoad(x,z){
  let best=Infinity;
  for(const e of this.edges){const t=Math.max(0,Math.min(e.len,(x-e.x)*e.dx+(z-e.z)*e.dz));best=Math.min(best,Math.hypot(x-e.x-e.dx*t,z-e.z-e.dz*t))}
  return best;
 }
 move(a,dt){
  let t=a.t+a.speed*dt;
  if(t>=a.edge.len){
   const previous=a.edge;let next=(this.graph.get(previous.to)||[]).filter(e=>e.to!==previous.from);
   if(!next.length) next=this.graph.get(previous.to)||[];
   if(next.length){a.edge=next[Math.floor(this.rand()*next.length)];t=Math.min(a.edge.len,t-previous.len)}else t=previous.len;
  }
  a.t=t;this.place(a);
 }
 ahead(a,x,z,range=3.3,lane=1.05){
  const rule=typeof window!=="undefined"?window.edealinaBlood?.ahead(a.x,a.z,a.dx,a.dz,x,z,range,lane):null;
  if(rule!=null)return rule;
  const rx=x-a.x,rz=z-a.z,front=rx*a.dx+rz*a.dz,side=Math.abs(rx*a.dz-rz*a.dx);
  return front>-.55&&front<range&&side<lane;
 }
 step(dt,player){
  if(this.bloodEdges&&typeof window!=='undefined'){
   const state=new Float64Array(4+(this.cars.length+this.walkers.length)*16);
   state.set([this.seed,this.clock,this.cars.length,this.walkers.length]);
   for(const [j,a] of [...this.cars,...this.walkers].entries()){
    state.set([a.edge.bloodIndex,a.t,a.speed,a.desired,a.x,a.z,a.dx,a.dz,a.blocked,a.honkAt,a.greetAt,+a.near,a.phrase,a.phase,a.pauseUntil||0,0],4+j*16);
   }
   const next=window.bloodCityTick?.(this.bloodEdges,state,dt,player);
   if(next)return this.applyBlood(next);
   this.bloodEdges=null;
  }
  dt=Math.min(.06,Math.max(0,dt));this.clock+=dt;const events=[];
  const grounded=player.mode!==0&&player.y<1.1;
  for(const c of this.cars){
   const byPlayer=grounded&&this.ahead(c,player.x,player.z);
   const byCar=this.cars.some(other=>other!==c&&this.ahead(c,other.x,other.z,2.55,.85)&&c.dx*other.dx+c.dz*other.dz>.3);
   c.speed=byPlayer||byCar?0:c.desired;
   c.blocked=byPlayer?c.blocked+dt:0;
   if(c.blocked>.65&&this.clock>=c.honkAt){c.honkAt=this.clock+6;events.push({type:'honk',actor:c,text:'Biiip!'})}
   this.move(c,dt);
  }
  for(const p of this.walkers){
   const distance=Math.hypot(player.x-p.x,player.z-p.z),near=player.y<2.5&&distance<5.3;
   if(!near&&distance>7)p.near=false;
   if(near&&!p.near&&this.clock>=p.greetAt){
    p.near=true;p.greetAt=this.clock+12;p.pauseUntil=this.clock+1.6;
    events.push({type:'greet',actor:p,text:['Oi!','Olá!','Tudo bem?'][p.phrase]});
   }
   // Pedestrians take a tiny step aside when a player approaches, rather than entering traffic.
   p.speed=(this.clock<(p.pauseUntil||0)||near&&distance<1.4)?0:p.desired;
   this.move(p,dt);
  }
  return events;
 }
}
if(typeof module!=='undefined')module.exports={CityLifeSim};

function createCityLife({T,scene,cam,roads,lowpoly,houseBounds,closestRoad,protectedSites,surfaceHeight=()=>.105}){
 const places=[[2,0],[5,65],[-36,9],[87,16],[58,161],[0,0],[-40,-70],[100,100],[0,-105],[-110,45]];
 const sim=new CityLifeSim(roads,places);
 const cube=new T.BoxGeometry(),ball=new T.SphereGeometry(.5,8,6),cone=new T.ConeGeometry(.5,1,5),leaf=new T.DodecahedronGeometry(.5);
 const mats=new Map,objects=new Map,all=[],animals=[],birds=[];
 const material=c=>{if(!mats.has(c))mats.set(c,new T.MeshLambertMaterial({color:c,flatShading:true}));return mats.get(c)};
 function part(parent,color,x,y,z,w,h,d,geo=cube){
  const m=new T.Mesh(geo,material(color));m.position.set(x,y,z);m.scale.set(w,h,d);parent.add(m);return m;
 }
 const colors=[0xd3a24b,0x78a45c,0x659ac7,0xe8e4d7,0xc1656a,0x555c88,0xf39167,0x309b94];
 const skins=[0xd9a374,0x9e6c47,0xf5cba1,0x704c35];
 const carModel=lowpoly['quaternius-car1'];
 const carGroups=carModel.groups.map(g=>{
  let geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(g.positions,3));geo.setIndex(g.indices);geo=geo.toNonIndexed();geo.computeVertexNormals();
  return {geo,g};
 });
 function modelCar(i){
  const group=new T.Group(),[w,h,d]=carModel.bounds;
  for(const {geo,g} of carGroups){
   const col=g.name==='Blue'?colors[i%colors.length]:new T.Color().setRGB(...g.color).getHex();
   const m=new T.Mesh(geo,material(col));m.scale.set(.77/w,.66/h,1.65/d);group.add(m);
  }
  return group;
 }
 // Local speech WAVs are generated from original short Portuguese greetings.
 // Audio is enabled only after an ordinary user gesture, never on page load.
 const phrases=__GREETINGS__;
 let audio=null,muted=false,decoded=[],lastVoice=-99,lastHorn=-99;
 try{muted=localStorage.getItem('edealina-muted')==='true'}catch{}
 const sound=document.createElement('button');sound.id='city-sound';sound.textContent=muted?'🔇 Sons':'🔊 Sons';sound.title='Ativar/desativar sons';sound.setAttribute('aria-pressed',String(!muted));document.body.appendChild(sound);
 function unlock(){
  if(muted)return;
  try{
   if(!audio){audio=new (window.AudioContext||window.webkitAudioContext)();decoded=phrases.map(p=>audio.decodeAudioData(Uint8Array.from(atob(p),c=>c.charCodeAt(0)).buffer).catch(()=>null));}
   if(audio.state==='suspended')audio.resume().catch(()=>{});
  }catch{}
 }
 document.addEventListener('pointerdown',unlock,{passive:true});document.addEventListener('keydown',unlock,{passive:true});
 sound.addEventListener('click',()=>{muted=!muted;sound.textContent=muted?'🔇 Sons':'🔊 Sons';sound.setAttribute('aria-pressed',String(!muted));try{localStorage.setItem('edealina-muted',String(muted))}catch{};if(!muted)unlock();sound.blur()});
 function speak(i,volume){
  if(muted||!audio||audio.state!=='running'||sim.clock-lastVoice<2.2)return;
  lastVoice=sim.clock;decoded[i]?.then(buffer=>{if(!buffer||muted)return;const source=audio.createBufferSource(),gain=audio.createGain();source.buffer=buffer;gain.gain.value=volume*.7;source.connect(gain);gain.connect(audio.destination);source.start()});
 }
 function honk(volume){
  if(muted||!audio||audio.state!=='running'||sim.clock-lastHorn<1.2)return;lastHorn=sim.clock;
  let time=audio.currentTime;
  for(const hz of [370,465]){
   const osc=audio.createOscillator(),g=audio.createGain();osc.type='triangle';osc.frequency.value=hz;
   g.gain.setValueAtTime(.001,time);g.gain.linearRampToValueAtTime(.07*volume,time+.035);g.gain.linearRampToValueAtTime(.001,time+.28);
   osc.connect(g);g.connect(audio.destination);osc.start(time);osc.stop(time+.29);
  }
 }
 function bubble(group,text,y){
  const canvas=document.createElement('canvas');canvas.width=256;canvas.height=88;let c=canvas.getContext('2d');
  c.fillStyle='#fff9dd';c.strokeStyle='#172e36';c.lineWidth=6;c.beginPath();c.roundRect(6,6,244,58,22);c.fill();c.stroke();
  c.beginPath();c.moveTo(108,64);c.lineTo(128,81);c.lineTo(146,64);c.fill();c.stroke();
  c.font='bold 29px Arial';c.textAlign='center';c.textBaseline='middle';c.fillStyle='#172e36';c.fillText(text,128,35);
  const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
  const sprite=new T.Sprite(new T.SpriteMaterial({map:texture,depthTest:true,transparent:true}));sprite.position.set(0,y,0);sprite.scale.set(1.75,.60,1);sprite.visible=false;group.add(sprite);return sprite;
 }
 for(let i=0;i<sim.cars.length;i++){
  const a=sim.cars[i],group=modelCar(i);scene.add(group);
  const b=bubble(group,'Biiip!',1.15);objects.set(a,{group,b,until:0});all.push(group);
 }
 function person(i){
  const group=new T.Group(),skin=skins[i%skins.length],shirt=colors[i%colors.length],pants=[0x2f4455,0x4b4c5d,0x725846][i%3];
  part(group,shirt,0,.40,0,.24,.28,.16);
  part(group,skin,0,.63,0,.205,.21,.20,ball);
  part(group,[0x493426,0x26221e,0x8b552f][i%3],0,.72,.015,.195,.12,.19,ball);
  part(group,0x3e3028,-.047,.64,-.083,.025,.025,.024,ball);part(group,0x3e3028,.047,.64,-.083,.025,.025,.024,ball);
  const legs=[],arms=[];
  for(const side of [-1,1]){
   const leg=new T.Group();leg.position.set(side*.065,.27,0);group.add(leg);part(leg,pants,0,-.10,0,.095,.22,.10);part(leg,0x333f42,0,-.225,-.025,.1,.075,.15);legs.push(leg);
   const arm=new T.Group();arm.position.set(side*.15,.52,0);group.add(arm);part(arm,shirt,0,-.075,0,.075,.15,.085);part(arm,skin,0,-.159,0,.067,.09,.077);arms.push(arm);
  }
  group.scale.setScalar(1.18);return {group,legs,arms};
 }
 for(let i=0;i<sim.walkers.length;i++){
  const a=sim.walkers[i],p=person(i);scene.add(p.group);
  objects.set(a,{...p,b:bubble(p.group,['Oi!','Olá!','Tudo bem?'][i%3],1.08),until:0});all.push(p.group);
 }
 // Animals roam safe grassy pockets around public landmarks and homes.
 const free=(x,z)=>Math.abs(x)<250&&Math.abs(z)<218&&closestRoad(x,z)[0]>2.65&&!houseBounds.some(([cx,cz,w,d])=>Math.abs(x-cx)<Math.max(w,d)*.6+.6&&Math.abs(z-cz)<Math.max(w,d)*.6+.6);
 function pet(kind,i,x,z){
  const group=new T.Group(),dog=kind==='dog',fur=dog?[0xb27742,0xe4c399,0x9d6c47][i%3]:[0xe29c46,0xf1ece2,0x8d99a1][i%3],dark=dog?0x7c4b28:0x71584b;
  const sc=dog?1:.72;group.scale.setScalar(sc);
  part(group,fur,0,.245,0,.21,.23,.41,leaf);part(group,fur,0,.34,-.22,.24,.25,.24,leaf);
  part(group,dog?dark:fur,0,.295,-.325,.14,.13,.16,ball);
  part(group,0x312923,0,.33,-.40,.058,.06,.045,ball);
  for(const s of [-1,1]){
   part(group,0x272a25,s*.071,.377,-.31,.035,.035,.035,ball);
   const ear=part(group,dark,s*.101,dog?.392:.47,-.205,dog?.10:.095,dog?.18:.12,.095,dog?leaf:cone);ear.rotation.z=s*(dog?.25:-.15);
  }
  const legs=[];
  for(const side of [-1,1])for(const sign of [-1,1]){
   const pivot=new T.Group();pivot.position.set(side*.075,.19,sign*.135);group.add(pivot);part(pivot,fur,0,-.085,0,.066,.18,.072);legs.push(pivot);
  }
  const tail=new T.Group();tail.position.set(0,.29,.18);group.add(tail);part(tail,dark,0,.09,.12,.055,.06,.24,leaf).rotation.x=.65;
  scene.add(group);animals.push({group,legs,tail,x,z,cx:x,cz:z,phase:i*1.7,kind});all.push(group)
 }
 for(let i=0;i<20;i++){
  const [cx,cz]=places[i%places.length];let found=false;
  for(let n=0;n<60;n++){
   const angle=sim.rand()*6.28,r=4+sim.rand()*13,x=cx+Math.cos(angle)*r,z=cz+Math.sin(angle)*r;
   if(free(x,z)&&animals.every(a=>Math.hypot(a.x-x,a.z-z)>1.5)){pet(i%2===0?'dog':'cat',i,x,z);found=true;break;}
  }
 }
 function bird(i){
  const [x,z]=places[i%places.length],group=new T.Group();
  const c=[0x514845,0x667a82,0xa7895d][i%3];
  part(group,c,0,0,0,.22,.15,.36,leaf);part(group,c,0,.055,-.17,.15,.14,.16,ball);part(group,0xd1ac58,0,.033,-.27,.075,.06,.12,cone).rotation.x=-Math.PI/2;
  const wings=[];
  for(const side of [-1,1]){const w=new T.Group();w.position.x=side*.085;group.add(w);part(w,c,side*.24,0,0,.50,.055,.19,leaf);wings.push(w)}
  scene.add(group);birds.push({group,wings,x,z,phase:i*1.83,radius:4+sim.rand()*5,height:3+sim.rand()*3});all.push(group);
 }
 for(let i=0;i<18;i++)bird(i)
 function update(dt,now,player){
  const events=sim.step(dt,player);
  for(const e of events){
   const o=objects.get(e.actor);o.until=sim.clock+2.2;
   if(e.type==='honk')honk(.9);else speak(e.actor.phrase,.8)
  }
  for(const a of [...sim.cars,...sim.walkers]){
   const o=objects.get(a),g=o.group;
   g.visible=Math.hypot(a.x-player.x,a.z-player.z)<90;
   if(!g.visible)continue;
   g.position.set(a.x,a.kind==="car"?.105:surfaceHeight(a.x,a.z)+.01,a.z);g.rotation.y=Math.atan2(-a.dx,-a.dz)+(a.kind==='car'?Math.PI:0);
   o.b.visible=sim.clock<o.until&&Math.hypot(a.x-player.x,a.z-player.z)<14;
   if(o.legs){const phase=sim.clock*(a.speed?8:0)+a.phase;
    o.legs.forEach((l,i)=>l.rotation.x=a.speed?Math.sin(phase+i*Math.PI)*.5:0);
    o.arms.forEach((l,i)=>l.rotation.x=a.speed?Math.sin(phase+i*Math.PI)*-.4:0);
    if(o.b.visible){o.arms[1].rotation.z=-.9+Math.sin(now*.012)*.4}
    else o.arms[1].rotation.z=0;
   }
  }
  for(const a of animals){
   const t=sim.clock*.40+a.phase,pose=window.edealinaBlood?.ambient(0,sim.clock,a.phase,a.cx,a.cz,1.1,0);
   const nx=pose?pose[0]:a.cx+Math.cos(t)*1.1,nz=pose?pose[1]:a.cz+Math.sin(t)*1.1;
   if(free(nx,nz)&&Math.hypot(nx-player.x,nz-player.z)>(player.mode===0?0:.72)){
    const dx=nx-a.x,dz=nz-a.z;if(Math.hypot(dx,dz)>.00001)a.group.rotation.y=Math.atan2(-dx,-dz);a.x=nx;a.z=nz;
   }
   a.group.position.set(a.x,surfaceHeight(a.x,a.z)+.015,a.z);a.group.visible=Math.hypot(a.x-player.x,a.z-player.z)<55;
   a.legs.forEach((l,i)=>l.rotation.x=Math.sin(sim.clock*8+(i===0||i===3?0:Math.PI))*.4);a.tail.rotation.y=Math.sin(now*.008)*.35;
  }
  for(const b of birds){
   const t=sim.clock*.65+b.phase,pose=window.edealinaBlood?.ambient(1,sim.clock,b.phase,b.x,b.z,b.radius,b.height);
   const x=pose?pose[0]:b.x+Math.cos(t)*b.radius,z=pose?pose[1]:b.z+Math.sin(t)*b.radius;
   b.group.position.set(x,pose?pose[2]:b.height+Math.sin(t*3)*.5,z);b.group.rotation.y=pose?pose[3]:Math.atan2(Math.sin(t),-Math.cos(t));b.group.visible=Math.hypot(x-player.x,z-player.z)<85;
   b.wings.forEach((w,i)=>w.rotation.z=Math.sin(now*.015+b.phase)*.72*(i?1:-1));
  }
 }
 function obstacles(){
  const rows=[];
  for(const c of sim.cars)rows.push([c.x,c.z,.77,1.65,Math.atan2(-c.dx,-c.dz),.105,.77]);
  for(const p of sim.walkers){const y=surfaceHeight(p.x,p.z)+.01;rows.push([p.x,p.z,.38,.27,Math.atan2(-p.dx,-p.dz),y,y+.91]);}
  for(const a of animals){const y=surfaceHeight(a.x,a.z)+.015,sc=a.kind==='dog'?1:.72;rows.push([a.x,a.z,.24*sc,.47*sc,a.group.rotation.y,y,y+.48*sc]);}
  for(const b of birds){const p=b.group.position;if(p.y>0)rows.push([p.x,p.z,.62,.36,b.group.rotation.y,p.y-.08,p.y+.17]);}
  return rows;
 }
 return {update,sim,obstacles};
}
