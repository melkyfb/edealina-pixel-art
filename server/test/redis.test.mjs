import test from "node:test";
import assert from "node:assert/strict";
import { RedisStore } from "../lib/multiplayer.mjs";
test("REST transport keeps token server-side and CAS isolates each room",async()=>{
 const seen=[];
 const fetcher=async(url,options)=>{
  const args=JSON.parse(options.body);seen.push(args);
  assert.equal(url,"https://test.upstash.io");assert.equal(options.headers.Authorization,"Bearer fake-test-token");
  if(args[0]==="GET")return new Response('{"result":null}',{status:200});
  if(args[0]==="EVAL")return new Response('{"result":1}',{status:200});
  throw new Error("unexpected");
 };
 const store=new RedisStore({url:"https://test.upstash.io",token:"fake-test-token",prefix:"test",fetcher});
 assert.equal(await store.read("ABCDEF"),null);
 assert.equal(await store.cas("ABCDEF",null,'{}',90),true);
 assert.equal(await store.allowJoin("hashed-ip"),true);
 assert.deepEqual(seen[0],["GET","test:room:ABCDEF"]);
 assert.equal(seen[1][0],"EVAL");assert.equal(seen[1][2],1);assert.equal(seen[1][3],"test:room:ABCDEF");assert.equal(seen[1][4],"missing");assert.equal(seen[1][7],90);
 assert.equal(seen[2][3],"test:join:hashed-ip");
 assert.throws(()=>new RedisStore({url:"https://attacker.example.org",token:"test"}));
});
