function startScene(advance){
const [view,map,street,alt,pix,help]=['view','map','street','alt','pix','help'].map(id=>document.getElementById(id))

const T=THREE,scene=new T.Scene,cam=new T.PerspectiveCamera(58,1,.2,520),r=new T.WebGLRenderer({canvas:view,antialias:true}),{roads,homes}=__MAPA__
let seed=55,rand=()=> (seed=seed*16807%2147483647)/2147483647
const cube=new T.BoxGeometry,leaf=new T.DodecahedronGeometry(.56),cone=new T.ConeGeometry(.7,1,4),round=new T.CylinderGeometry(.5,.5,1,12),batches=new Map,lit=new T.MeshLambertMaterial,glow=new T.MeshBasicMaterial,axis=new T.Object3D
const models={};let active=null;function box(x,y,z,w,h,d,c,g=cube,rz=0,ry=0,m=lit){
 axis.position.set(x,y,z);axis.scale.set(w,h,d);axis.rotation.set(0,ry,rz);axis.updateMatrix()
 if(active&&location.search.includes('export'))(models[active]??=[]).push([g,axis.matrix.clone(),c])
 let key=g.id+'-'+m.id;if(!batches.has(key))batches.set(key,{g,m,list:[]})
 batches.get(key).list.push([axis.matrix.clone(),new T.Color(c)])
}
let white=0xffefd0,wood=0x724738,dark=0x264157,red=0xc95038
function tree(x,z,h=5){
 box(x,h*.28,z,.45,h*.55,.45,wood)
 box(x,h*.71,z,h*.75,h*.82,h*.72,[0x579349,0x87b741,0x348364,0xb3bf40][Math.floor(rand()*4)],leaf,rand())
}
function roof(x,y,z,w,d,c){
 for(let s of [-1,1])box(x+s*w*.25,y+w*.119,z,w*.59,.38,d+.9,c,cube,-s*.45)
 for(let i=0;i<6;i++)box(x,y+i*w*.04,z,w*(1-i/6),w*.05,d,white)
}

box(0,-.55,0,1400,1,1400,0x99aa55)
for(let [x,z,u,v,name,type] of roads){
 let l=Math.hypot(u-x,v-z),a=Math.atan2(x-u,z-v),w=type=='primary'?4.4:3
 box((x+u)/2,0,(z+v)/2,w+1.25,.1,l+1,0xdec59e,cube,0,a)
 box((x+u)/2,.069,(z+v)/2,w,.06,l+.6,0x62666b,cube,0,a)
 if(w>4)for(let i=1;i<l;i+=3)box(x+(u-x)*i/l,.12,z+(v-z)*i/l,.1,.02,1.6,0xffcf6a,cube,0,a)
}
for(let [x,z,k,a] of homes){
 let u=(x-5)*.986+(z-70)*.17,v=(z-70)*.986-(x-5)*.17
 if(Math.abs(u)<14&&Math.abs(v)<19)continue
 if(k<4){tree(x,z,3+rand()*2);continue}
 let h=k%11?1.32:2.6,c=[0xffc966,0x86c5bd,0xff9976,white,0xe1d5be,0xfef2df][k%6]
 function local(i,j,y,w,H,d,col,roll=0,m=lit){box(x+i*Math.cos(a)+j*Math.sin(a),y,z-i*Math.sin(a)+j*Math.cos(a),w,H,d,col,cube,roll,a,m)}
 local(0,0,h/2,3.25,h,3.8,c)
 for(let side of [-1,1]){
 local(side*.86,0,h+.32,1.98,.22,4.1,[red,0xb74727,0xe17943,0x988f83][k%4],-side*.34)
 local(.6,side*1.91,.77,.82,.6,.06,white,0,glow)
 local(-.65,side*1.91,.54,.56,1.1,.06,wood)
 }
 if(k%3==0)tree(x+2,z,2.9)
 if(k%5==0){local(0,-2.4,1.7,.09,3.4,.09,dark);local(0,-2.4,3.45,.32,.35,.32,0xffde87,0,glow)}
}
for(let i=0;i<150;i++){let a=rand()*6.28,l=365+rand()*100;box(Math.sin(a)*l,-8,Math.cos(a)*l,160,35+rand()*70,135,0x668250,leaf,0,a)}
for(let i=0;i<1600;i++){let x=rand()*680-340,z=rand()*680-340;if(Math.abs(x)>255||Math.abs(z)>230)tree(x,z,4)}
active='Praca'
// Praça entre as ruas 12 e 13
box(2.5,.09,.2,17,.22,17,0xe6c596,round)
box(2.5,.19,.2,14,.13,14,0x91ba54,round)
for(let a of [-.16,1.41])box(2.5,.27,.2,1.45,.1,15,0xffdaaa,cube,0,a)
for(let i=0;i<8;i++){let a=i*.785+.32,x=2.5+Math.sin(a)*6,z=.2+Math.cos(a)*6
 if(i%2==0)tree(x,z,i==0?2.1:4.7)
 else {box(x,2,z,.14,4,.14,dark);box(x,4,z,.53,.67,.53,0xffdd80,cube,0,0,glow)}
 if(i!=1&&i!=5)box(2.5+Math.sin(a)*4,.62,.2+Math.cos(a)*4,1.9,.45,.52,wood,cube,0,a)
}
for(let i=0;i<8;i++){
 if(i==1||i==5)continue;let a=i*Math.PI/4+.32,ax=Math.sin(a),az=Math.cos(a)
 for(let j of [-1,1]){
 box(2.5+ax*4+j*.66*az,.41,.2+az*4-j*.66*ax,.15,.36,.38,dark,cube,0,a)
 box(2.5+ax*4.27+j*.66*az,.87,.2+az*4.27-j*.66*ax,.1,.69,.1,dark,cube,0,a)}
 box(2.5+ax*4.27,1.1,.2+az*4.27,1.93,.29,.1,wood,cube,0,a)
 for(let k=0;k<6;k++)box(2.5+ax*5.3+az*(k-3)*.23,.53,.2+az*5.3-ax*(k-3)*.23,.38,.48,.38,k%2?0xE76F51:0xE9C46A,leaf)
}


// Duas construções com passagem em arco
for(let side of [-1,1]){
 let X=2.5+side*3.15
 box(X,1.87,.2,2.75,3.15,2.85,white)
 box(X,.53,.2,2.93,.45,2.98,0x228779)
 for(let face of [-1,1]){
  box(X,1.79,.2+face*1.45,1.12,2.2,.13,0x215463)
  box(X,2.98,.2+face*1.46,1.72,.16,.18,0xf4ac45)
  box(X+face*1.22,1.9,.2,.24,3.12,3,0xf4ac45)
 }
 box(X,3.5,.2,3.11,.25,3.2,0x228779)
 box(X,4.14,.2,3.32,1.13,3.35,red,cone,0,Math.PI/4)
}
for(let i=0;i<20;i++){
 let t=(i+.5)*Math.PI/20
 for(let [radius,width,color] of [[1.77,.37,white],[1.99,.13,0xf4ac45]])
 box(2.5+radius*Math.cos(t),2.39+radius*Math.sin(t),.2,width,.34,1.14,color,cube,t)
}
box(2.5,4.27,.2,.54,.67,1.28,0x228779)
active='Coreto'
const teal=0x228779,gold=0xf4ac45,oct=new T.CylinderGeometry(.5,.5,1,8),cap=new T.ConeGeometry(.5,1,8)
function pavilion(y,w,h,c,g=oct){box(6.53,y,61.13,w,h,w,c,g,0,.3927)}
pavilion(.36,5.7,.46,white);pavilion(.69,5.25,.3,teal);pavilion(.9,5.1,.18,white)
for(let i=0;i<8;i++){
 let a=i*Math.PI/4+.3927
 box(6.53+2.25*Math.sin(a),2.34,61.13+2.25*Math.cos(a),.2,2.8,.2,white,oct)
 a-=.3927
 if(i%2)for(let h of [1.14,1.75])box(6.53+2.08*Math.sin(a),h,61.13+2.08*Math.cos(a),1.76,.13,.15,teal,cube,0,a)
 else for(let k=0;k<3;k++)box(6.53+(2.83-.26*k)*Math.sin(a),.41+.18*k,61.13+(2.83-.26*k)*Math.cos(a),1.56,.2,.36,white,cube,0,a)
}
pavilion(3.68,6,.28,gold);pavilion(4.56,6.28,1.65,red,cap);pavilion(5.47,.44,.52,gold,leaf);pavilion(3.25,.64,.65,0xffdf85,leaf)
active='Igreja'
function site(i,j,y,w,h,d,c,g=cube,roll=0,m=lit){
 box(5+.986*i-.17*j,y,70+.17*i+.986*j,w,h,d,c,g,roll,-.171,m)
}
site(0,0,.04,21,.19,32,0xe7cda7)
for(let a of [-1,1]){
 for(let b of [-12,-7])site(5*a,b,.2,7.4,.19,3.9,0x79aa58)
 for(let b of [-12,-6,-1,6])tree(5+.986*8*a-.17*b,70+.17*8*a+.986*b,3.6)
 for(let b of [-12,-7])site(3.7*a,b,.56,.66,.6,2.65,wood)
 site(a*3,-3,2,.15,4,.15,dark);site(a*3,-3,4,.65,.8,.65,white,oct,0,glow)
}

site(1,5,2.45,8,4.8,12,white)
for(let a of [-1,1]){
 site(1+a*2.15,5,5.59,4.74,.35,12.9,red,cube,-a*.38)
 for(let b=0;b<6;b++)site(1+a*4.03,2*b,2.62,.2,2.55,.95,teal)
 site(1+a*2.9,-1.1,2.43,.44,4.85,.55,gold)
}
for(let i=0;i<9;i++)site(1,5,4.89+i*.18,8-i*.86,.22,12,white)
site(1,-1.25,1.64,2.6,3.2,.52,wood)
site(1,-1.35,4.52,1.52,1.52,.18,teal,cube,.785)
site(1,-1.49,4.52,1,1,.15,gold,cube,.785)
site(-4,1,4,2.5,8,2.6,white);site(-4,-.35,6.57,1.4,1.86,.15,dark)
site(-4,1,8,3,.35,3,gold);site(-4,1,9.2,3,2.2,3,teal,cone)
for(let [i,h] of [[-4,10.9],[1,7.22]]){site(i,-.1,h,.15,1.83,.16,wood);site(i,-.1,h+.22,1.18,.16,.16,wood)}
active='PitDog'
site(-6,-13,1.36,5,2.52,3.4,red);site(-6,-13,2.74,5.6,.32,4,gold)
site(-6,-14.76,1.95,4.56,1.18,.13,dark);site(-6,-15,1.28,5,.21,.88,white)
for(let i=0;i<11;i++)site(-8.5+i*.5,-15.44,2.58,.5,.2,1.55,i%2?white:red)
for(let i of [-9,-3]){site(i,-14,1,.98,.11,.98,gold,round);site(i,-14,.5,.14,1,.14,dark)
 for(let j of [-1,1])site(i,-14+j,.51,.67,.9,.67,red,round)}
site(-6,-14.63,3.48,6,.99,.18,dark)
active=null
const sign=document.createElement('canvas');sign.width=768;sign.height=128
let pen=sign.getContext('2d');pen.fillStyle='#142b3a';pen.fillRect(0,0,768,128);pen.fillStyle='#ffce76';pen.font='900 76px Arial';pen.textAlign='center';pen.fillText('PIT DOG DO ZEZÉ',384,93)
const tex=new T.CanvasTexture(sign);tex.colorSpace=T.SRGBColorSpace
let plaque=new T.Mesh(new T.PlaneGeometry(6,1),new T.MeshBasicMaterial({map:tex}));plaque.position.set(1.57,3.48,54.4);plaque.rotation.y=Math.PI-.171;scene.add(plaque)
for(let [x,z,w,d,a] of [[87,16,18,13,-.16],[-36,9,17,6,-.13]]){
 active=w==18?'Ginasio':'Colegio'
 function panel(i,j,y,W,H,D,col){box(x+i*Math.cos(a)+j*Math.sin(a),y,z-i*Math.sin(a)+j*Math.cos(a),W,H,D,col,cube,0,a)}
 for(let side of [-1,1]){
 for(let i=-8;i<=8;i+=2)panel(i,side*d/2,2.1,.24,4.2,.42,0x2A9D8F)
 panel(0,side*d/2,.5,w,1,.25,0x264653)
 panel(0,side*(d/2+.2),1.3,3,2.6,.22,0x264653)
 panel(0,side*(d/2+1),2.8,5,.22,2,0xE9C46A)
 for(let i of [-2,2])panel(i,side*(d/2+1.8),1.4,.18,2.8,.18,0x2A9D8F)
 }
 if(w==18)for(let i=-6;i<=6;i++){let j=Math.sqrt(49-i*i)*.38;panel(0,i,4.3+j,18.9,.44,1.16,0x2A9D8F)}
 box(x,2,z,w,4,d,white,cube,0,a);box(x,4.2,z,w+.6,.5,d+.6,0x437998,cube,0,a)
 for(let i=-6;i<=6;i+=2)box(x+i*Math.cos(a)+d/2*Math.sin(a),2,z-i*Math.sin(a)+d/2*Math.cos(a),1,2,.18,dark,cube,0,a)
}
active="Estadio";function pitch(i,j,y,w,h,d,c){box(58+(i-j)*.707,y,161+(i+j)*.707,w,h,d,c,cube,0,-.785)}
pitch(0,0,.1,17,.3,24,0x328451)
for(let t of [-1,1]){pitch(7*t,0,.28,.15,.05,21,white);pitch(0,t*10.5,.28,14,.05,.15,white);pitch(0,t*10.6,.95,4,1.4,.22,white);pitch(t*8,0,1,1.6,2,19,0x6997ac)}
pitch(0,0,.28,14,.05,.15,white)
for(let side of [-1,1]){
 for(let i=0;i<4;i++)pitch(side*(8+i*.65),0,1.95+i*.4,.74,.5,18,i%2?0x2A9D8F:white)
 for(let j of [-9,9]){
 pitch(side*11,j,4,.22,8,.22,dark);pitch(side*11,j,8,1,.9,2.6,0xE9C46A)
 }
 for(let j of [-7,0,7])pitch(side*10,j,3.7,.16,6,.16,dark)
 pitch(side*9.7,0,6.7,4,.23,17,0x2A9D8F)
 pitch(0,side*7.5,.29,7,.05,.13,white)
 for(let j of [-3.5,3.5])pitch(j,side*9,.29,.13,.05,3,white)
}
for(let i=0;i<24;i++){let a=i*Math.PI/12;box(58+2.3*Math.sin(a),.3,161+2.3*Math.cos(a),.64,.05,.12,white,cube,0,a)}
active=null
for(let {g,m,list} of batches.values()){
 let mesh=new T.InstancedMesh(g,m,list.length)
 list.forEach(([mat,c],i)=>{mesh.setMatrixAt(i,mat);mesh.setColorAt(i,c)})
 mesh.castShadow=mesh.receiveShadow=m===lit;scene.add(mesh)
}
const sun=new T.DirectionalLight,ambient=new T.HemisphereLight(0xffeeef,0xe4bdb1,1.7)
scene.add(sun,ambient);lit.flatShading=true;r.shadowMap.enabled=true;r.shadowMap.autoUpdate=false;sun.castShadow=true
Object.assign(sun.shadow.camera,{left:-300,right:300,top:300,bottom:-300,far:900});sun.shadow.camera.updateProjectionMatrix();sun.shadow.mapSize.set(2048,2048);sun.shadow.bias=-.00035
scene.fog=new T.FogExp2(0xffbf98,.005)
let sky=new T.Mesh(new T.SphereGeometry(425,32,24),new T.ShaderMaterial({side:T.BackSide,uniforms:{topC:{value:new T.Color},low:{value:scene.fog.color}},vertexShader:'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`varying vec3 p;uniform vec3 topC,low;void main(){vec3 v=normalize(p);float d=distance(v,normalize(vec3(-.29,.13,-1.)));gl_FragColor=vec4(mix(low,topC,smoothstep(-.04,.52,v.y))+vec3(1.,.76,.37)*(1.-smoothstep(.068,.07,d)+.34*exp(-7.*d)),1.);
#include <colorspace_fragment>
}`}))
scene.add(sky);let lamp=new T.PointLight(0xffb044,0,23);lamp.position.set(0,6,5);scene.add(lamp)
function time(i){lamp.intensity=[0,35,200][i];
 
 sky.material.uniforms.topC.value.set([0x429bea,0x916bad,0x071336][i]);scene.fog.color.set([0xc9f4ff,0xffb282,0x243668][i])
 sun.position.set(-275,[440,210,315][i],-230);sun.color.set([0xfff6d8,0xffb469,0x839bff][i]);sun.intensity=[2,2.8,1.15][i];ambient.intensity=[1.75,1.57,.84][i];ambient.color.set([0xffffff,0xffe3e1,0xb7caff][i]);glow.color.set([0x557487,0xffce88,0xffbf52][i]);r.shadowMap.needsUpdate=true
}
time(1)
let drone=new T.Group,props=[]
scene.add(drone)
function part(x,y,z,w,h,d,c,g=cube){
 let obj=new T.Mesh(g,new T.MeshStandardMaterial({color:c,emissive:c===0x00ffba?c:0}));obj.position.set(x,y,z);obj.scale.set(w,h,d);drone.add(obj);return obj
}
part(0,0,0,1.25,.46,.98,0x192335);part(0,.23,0,1.18,.21,.97,0xffb726);part(0,0,.505,.62,.08,.06,0x00ffba)
for(let s of [-1,1]){
 part(s*.47,-.34,0,.09,.35,.65,dark)
 for(let t of [-1,1]){
 part(.78*s,0,.5*t,1.24,.13,.19,dark).rotation.y=-s*t*.57
 part(1.26*s,.13,.8*t,.34,.36,.34,0xffba29,round)
 props.push(part(1.26*s,.36,.8*t,1.43,.045,.12,0x142135))
 }}
let x,y,z,yaw,last=0
function resize(){let f=(1+pix.value**1.45/105)*Math.max(1,innerWidth/1920);r.setSize(Math.round(innerWidth/f),Math.round(innerHeight/f),false);cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix()}
window.onresize=resize;resize()
let ctx=map.getContext('2d')

const base=document.createElement('canvas');base.width=base.height=308
let g=base.getContext('2d');g.fillStyle='#344f44';g.fillRect(0,0,308,308);g.translate(154,154);g.scale(.55,.55)
for(let [x,z,u,v,name,type] of roads){g.strokeStyle=type=='primary'?'#ffcc72':'#d3d9ce';g.lineWidth=type=='primary'?6:3;g.beginPath();g.moveTo(x,z);g.lineTo(u,v);g.stroke()}
for(let [x,z] of [[2,0],[6.53,61.13],[1,55],[58,161],[87,16],[-36,9]]){g.fillStyle='#ff9252';g.fillRect(x-6,z-6,12,12)}
let tick=0
function mini(){
 if(++tick%3!==1)return
 let best=Infinity,title='Edealina'
 for(let [a,b,u,v,n] of roads){if(!n)continue;let dx=u-a,dz=v-b,k=clamp(((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz),0,1),d=Math.hypot(x-a-k*dx,z-b-k*dz);if(d<best){best=d;title=n}}
 street.textContent=Math.hypot(x-1.6,z-55)<9.5?'Pit Dog do Zezé · aprox.':Math.hypot(x-6.53,z-61.13)<7?'Coreto · Praça da Igreja':Math.hypot(x-5,z-66)<21?'Praça da Igreja':Math.hypot(x-2.5,z)<13?'Arco · Praça central':best<18?title:'Edealina · GO'
 let c=ctx;c.drawImage(base,0,0);c.save();c.translate(154+x*.55,154+z*.55);c.rotate(-yaw);c.fillStyle='#61ffe4';c.strokeStyle='#0c2434';c.lineWidth=4;c.beginPath();c.moveTo(0,-19);c.lineTo(13,12);c.lineTo(0,7);c.lineTo(-13,12);c.closePath();c.fill();c.stroke();c.restore();alt.textContent=Math.round(y*4)+' m'
}
const clamp=(n,l,h)=>Math.min(h,Math.max(n,l))
window.setLight=time
window.resizeScene=resize
function frame(now){
 const dt=help.open?0:Math.min(.06,(now-last)/1000);last=now
 const state=advance(dt)
 ;[x,y,z,yaw]=state
 const vx=state[4],vz=state[5],s=Math.sin(yaw),c=Math.cos(yaw)
 let dist=Math.max(9,6.5/cam.aspect);drone.position.set(x,y-Math.max(0,y-25)*.004*dist*2.25+.065*Math.sin(now*.003),z);drone.rotation.set((vz*c+vx*s)*.008,yaw,-(vx*c-vz*s)*.009,'YXZ');props.forEach(p=>p.rotation.y=now*.035)
 
 cam.position.set(x+s*dist,y+dist*.69,z+c*dist);cam.rotation.set(-.367-Math.max(0,y-25)*.004,yaw,0,'YXZ');sky.position.copy(cam.position)
 mini();r.render(scene,cam);requestAnimationFrame(frame)
}
requestAnimationFrame(frame)

}