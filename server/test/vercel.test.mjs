import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { createVercelHandler } from '../lib/vercel.mjs';
import { createHandler, MemoryStore, fromEnvironment } from '../lib/multiplayer.mjs';
const headers={host:'edealina-multiplayer.vercel.app',origin:'https://melky.tech','content-type':'application/json'};
function nodeResponse(){
 const h={};return {statusCode:0,setHeader(k,v){h[k]=v},end(b){this.body=b;this.headers=h;this.writableEnded=true;}};
}
test('Vercel Node req/res adapter forwards parsed JSON and writes status, CORS, body',async()=>{
 const handler=createVercelHandler(createHandler({store:new MemoryStore(),secret:'test'}));
 const res=nodeResponse();await handler({method:'POST',headers,body:{action:'join',alias:'Gatinho'}},res);
 assert.equal(res.statusCode,200);assert.equal(res.headers['access-control-allow-origin'],'https://melky.tech');
 const data=JSON.parse(res.body);assert.equal(data.alias,'Gatinho');assert.ok(data.room);
 const pre=nodeResponse();await handler({method:'OPTIONS',headers},pre);assert.equal(pre.statusCode,204);assert.equal(pre.body,undefined);
 const offline=nodeResponse();await createVercelHandler(fromEnvironment({}))({method:'POST',headers,body:{action:'join'}},offline);
 assert.equal(offline.statusCode,503);assert.equal(JSON.parse(offline.body).error,'offline');
});
test('Web Request and raw streaming Node bodies supported',async()=>{
 const handler=createVercelHandler(createHandler({store:new MemoryStore(),secret:'test'}));
 const web=await handler(new Request('https://edealina-multiplayer.vercel.app/api/multiplayer',{method:'POST',headers,body:'{"action":"join","alias":"Sol"}'}));
 assert.equal(web.status,200);
 const req=Readable.from([Buffer.from('{"action":"join","alias":"Lua"}')]);req.method='POST';req.headers=headers;
 const res=nodeResponse();await handler(req,res);assert.equal(res.statusCode,200);assert.equal(JSON.parse(res.body).alias,'Lua');
});
test('dog/cat avatar modes and 24-letter alias accepted',async()=>{
 let now=100000;
 const handler=createHandler({store:new MemoryStore(),secret:'test',now:()=>now});
 const call=async body=>(await handler(new Request('https://edealina-multiplayer.vercel.app/api/multiplayer',{method:'POST',headers,body:JSON.stringify(body)}))).json();
 const a=await call({action:'join',alias:'Aventureiro Corajoso'});assert.equal(a.ok,true);
 for(const mode of [3,4]){now+=2000;const b=await call({action:'poll',room:a.room,id:a.id,token:a.token,pose:{x:7,y:.105,z:14,yaw:0,mode}});assert.equal(b.ok,true);assert.equal(b.players[0].mode,mode);}
});
