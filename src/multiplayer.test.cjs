const test=require('node:test'),assert=require('node:assert/strict');
const {GIVEN_NAMES,FAMILY_NAMES,QUICK_CHAT,sanitizeAlias,randomAlias,virtualPose,pollPayload,chatPreset,apiEndpoint,roomCode}=require('./multiplayer.js');
test('100 distinct given and family names, valid privacy pseudonyms',()=>{
  for(const list of [GIVEN_NAMES,FAMILY_NAMES]){assert.equal(list.length,100);assert.equal(new Set(list).size,100);}
  for(let i=0;i<2000;i++){const n=randomAlias();assert.ok(n.length>=2&&n.length<=24);assert.equal(n,sanitizeAlias(n));}
});
test('only normalized Latin letters and optional space in aliases',()=>{
 assert.equal(sanitizeAlias(' João 👋123! '),'João');
 assert.equal(sanitizeAlias('Maria de Souza'),'Maria de');
 assert.equal(sanitizeAlias('A'),'');
});
test('pose and outgoing payload enumerate only virtual fields and room credentials',()=>{
 const state=[4,7,3,Math.PI*3,100,200,1,999,0];state.latitude=-17;state.longitude=-49;state.email='a@b';
 const session={id:'uid',token:'tok',room:'ABCDEF',latitude:123,longitude:123};
 const p=pollPayload(session,state,'Ana','Oi!');
 assert.deepEqual(Object.keys(p).sort(),['action','alias','chat','id','pose','room','token']);
 assert.deepEqual(Object.keys(p.pose).sort(),['mode','x','y','yaw','z']);
 assert.equal(p.pose.x,4);assert.equal(p.pose.yaw,3.14);assert.equal(virtualPose([255,0,0,0,0,0,0]),null);
 assert.equal(pollPayload({...session,room:'x'},state,'Ana','Oi!'),null);
});
test('quick-chat accepts preset only and no free messages',()=>{
 assert.equal(QUICK_CHAT.length,10);assert.equal(chatPreset('Oi!'),'Oi!');assert.equal(chatPreset('my phone number'),null);
 const p=pollPayload({id:'1',token:'2',room:'ABCDEF'},[0,7,0,0,0,0,0],'Ana','<script>');
 assert.ok(!('chat' in p));
});
test('explicit backend configuration, no requests for missing config',()=>{
 assert.equal(apiEndpoint(''),'');assert.equal(apiEndpoint('__MULTIPLAYER_API__'),'');
 assert.equal(apiEndpoint('https://example.vercel.app/'),'https://example.vercel.app/api/multiplayer');
 assert.equal(apiEndpoint('http://evil.example'),'');
 assert.equal(roomCode(' ab-cd ef'),'ABCDEF');
});

test('dog and cat poses participate in the same virtual multiplayer protocol',()=>{for(const mode of [3,4]){const p=pollPayload({id:'a',token:'b',room:'ABCDEF'},[1,.4,2,0,0,0,mode],'Ana',null);assert.equal(p.pose.mode,mode)}assert.equal(virtualPose([0,0,0,0,0,0,5]),null)});
