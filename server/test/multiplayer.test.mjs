import test from 'node:test';
import assert from 'node:assert/strict';
import { createHandler, MemoryStore, CHAT_OPTIONS } from '../lib/multiplayer.mjs';
let now=100000;
const setup=()=>{const store=new MemoryStore();const run=createHandler({store,now:()=>now,secret:'test-only'});return {store,request:async(body,origin='https://melky.tech',ip='192.0.2.1')=>{const res=await run(new Request('https://game-api.vercel.app/api/multiplayer',{method:'POST',headers:{origin,'content-type':'application/json','x-forwarded-for':ip},body:JSON.stringify(body)}));return {status:res.status,...await res.json()};}};};
const plaza={x:7,y:7,z:14,yaw:.14,mode:0};
test('private room joins, movement, quick chats and isolation',async()=>{
 const {request}=setup();
 const a=await request({action:'join',alias:'Estrela'});
 assert.equal(a.status,200);assert.match(a.room,/^[A-Z0-9]{6}$/);assert.equal(a.alias,'Estrela');
 assert.equal(a.players[0].id,a.id);assert.equal(a.players[0].x,7);
 assert.equal(a.players[0].token,undefined);assert.ok(a.token);
 const b=await request({action:'join',alias:'Lulu',room:a.room});assert.equal(b.players.length,2);assert.notDeepEqual(b.players.find(p=>p.id===b.id),b.players.find(p=>p.id===a.id));assert.ok(Math.hypot(b.players.find(p=>p.id===b.id).x-a.players[0].x,b.players.find(p=>p.id===b.id).z-a.players[0].z)>2.7);
 const c=await request({action:'join',alias:'Vagalume'});assert.notEqual(c.room,a.room);assert.equal(c.players.length,1);
 now+=2000;
 const update=await request({action:'poll',room:a.room,id:a.id,token:a.token,pose:{...plaza,x:10},chat:'Oi!'});
 assert.equal(update.status,200);assert.equal(update.events[0].message,'Oi!');
 assert.equal(update.events[0].playerId,a.id);assert.equal(update.players.find(p=>p.id===a.id).x,10);assert.equal(update.token,undefined);
 const other=await request({action:'poll',room:c.room,id:c.id,token:c.token,pose:plaza});
 assert.equal(other.events.length,0);assert.equal(other.players.length,1);
 const denied=await request({action:'poll',room:c.room,id:a.id,token:a.token,pose:plaza});assert.equal(denied.status,401);
});
test('invalid aliases, unknown rooms, out-of-bounds pose, extra fields, arbitrary chat rejected',async()=>{
 const {request}=setup();const a=await request({action:'join',alias:'Gatinho'});
 for(const bad of [{action:'join',alias:'12345'},{action:'join',alias:'a@b.com'},{action:'join',alias:'Olá!'}])assert.equal((await request(bad)).status,400);
 assert.equal((await request({action:'join',room:'AAAAAA'})).status,404);
 for(const bad of [{pose:{...plaza,x:255}},{pose:{...plaza,lat:-17.4}},{pose:plaza,chat:'Meu telefone é 123'},{pose:plaza,latitude:-17.4}])assert.equal((await request({action:'poll',room:a.room,id:a.id,token:a.token,...bad})).status,400);
});
test('token validity, poll and chat cooldown, expiration and leave',async()=>{
 const {request}=setup();const a=await request({action:'join',alias:'Sol'});const b=await request({action:'join',alias:'Lua',room:a.room});
 const poll={action:'poll',room:a.room,id:a.id,token:a.token,pose:plaza};
 now+=1000;
 assert.equal((await request({...poll,token:'a'.repeat(43)})).status,401);
 assert.equal((await request({...poll,chat:'Oi!'})).chatAccepted,true);
 assert.equal((await request(poll)).status,429);
 now+=1000;
 const second=await request({...poll,chat:'Tchau!'});assert.equal(second.chatAccepted,false);assert.equal(second.events.length,1);
 assert.equal((await request({action:'leave',room:a.room,id:b.id,token:b.token})).status,200);
 now+=4000;
 assert.equal((await request(poll)).players.length,1);
 now+=26000;
 assert.equal((await request(poll)).status,401);
});
test('CORS exact origin, OPTIONS, offline, no storage fallback',async()=>{
 const {request}=setup();assert.equal((await request({action:'join'},'https://evil.example')).status,403);
 const handler=createHandler({store:null,secret:'test'});
 const pre=await handler(new Request('https://game-api.vercel.app/api/multiplayer',{method:'OPTIONS',headers:{origin:'https://melky.tech'}}));
 assert.equal(pre.status,204);assert.equal(pre.headers.get('access-control-allow-origin'),'https://melky.tech');
 const result=await handler(new Request('https://game-api.vercel.app/api/multiplayer',{method:'POST',headers:{origin:'https://melky.tech','content-type':'application/json'},body:'{"action":"join"}'}));
 assert.equal(result.status,503);assert.equal((await result.json()).error,'offline');
});
test('bounded 16-player room and join abuse throttle',async()=>{
 const {request}=setup();const a=await request({action:'join',alias:'Sol'});
 const names=['Lua','Nuvem','Gato','Caramelo','Pato','Cao','Arara','Grilo','Bento','Urso','Galo','Peixe','Leao','Tigre','Foca'];
 for(let i=0;i<names.length;i++){const out=await request({action:'join',alias:names[i],room:a.room},'https://melky.tech','192.0.2.'+(i+2));assert.equal(out.status,200);}
 const full=await request({action:'join',alias:'Coruja',room:a.room},'https://melky.tech','192.0.2.30');assert.equal(full.error,'room_full');
 for(let i=0;i<12;i++)assert.equal((await request({action:'join',room:'ZZZZZZ'},'https://melky.tech','192.0.2.50')).status,404);
 assert.equal((await request({action:'join',room:'ZZZZZZ'},'https://melky.tech','192.0.2.50')).status,429);
 assert.ok(CHAT_OPTIONS.includes('Vamos passear?'));
});
test('concurrent room joins/updates cannot lose players',async()=>{
 const {request}=setup();
 const host=await request({action:'join',alias:'Pomba'},'https://melky.tech','192.0.2.100');
 const [a,b]=await Promise.all([request({action:'join',alias:'Galo',room:host.room},'https://melky.tech','192.0.2.101'),request({action:'join',alias:'Sabiá',room:host.room},'https://melky.tech','192.0.2.102')]);
 assert.equal(a.status,200);assert.equal(b.status,200);
 now+=1000;
 const result=await request({action:'poll',room:host.room,id:host.id,token:host.token,pose:plaza});
 assert.equal(result.players.length,3);assert.equal(new Set(result.players.map(p=>p.id)).size,3);
 const duplicate=await request({action:'join',alias:'SABIA',room:host.room});
 assert.equal(duplicate.status,409);
});
