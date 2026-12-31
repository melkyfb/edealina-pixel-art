import {randomBytes,randomInt,createHash,createHmac} from "node:crypto";
import {validPoseBounds} from "./blood-rules.mjs";
export const CHAT_OPTIONS=Object.freeze(["Oi!","Tudo bem?","Vamos passear?","Até logo!","Que legal!","Bom dia!","Boa noite!","Obrigado!","Venha comigo!","Tchau!"]);
const MODELS=new Set([0,1,2,3,4]),PLAZA={x:7,y:7,z:14,yaw:.14,mode:0};
const ROOM_TTL=90,PLAYER_TTL=25000,CHAT_TTL=25000,MAX_PLAYERS=16,MAX_EVENTS=64,POLL_MS=750,CHAT_MS=3000;
const NAMES=["Andorinha","Capivara","Goiabinha","Girassol","Nuvem","Vagalume","Pipoca","Estrela","Peixinho","Grilo","Tucano","Sabiá","Corujinha","Borboleta","Flor","Lua","Sol","Bicudo","Tatu","Arara","Pintinho","Raposa","Gatinho","Aventureiro"];
const BLOCKED=["puta","merda","caralho","foda","buceta","viado","idiota","retardado","porn","sex","fuck","shit","bitch","asshole","nazi","kill","whatsapp","telegram","instagram","telefone","endereco","email","cpf","contato"];
const fold=s=>s.normalize("NFD").replace(/\p{M}/gu,"").toLowerCase().replace(/\s/g,"");
const sha=s=>createHash("sha256").update(s).digest("hex");
const tokenValid=s=>typeof s==="string"&&/^[A-Za-z0-9_-]{43}$/.test(s);
const idValid=s=>typeof s==="string"&&/^[A-Za-z0-9_-]{16}$/.test(s);
const roomValid=s=>typeof s==="string"&&/^[A-Z0-9]{6}$/.test(s);
const cleanRoom=s=>typeof s==="string"?s.trim().toUpperCase():null;
const own=(x,k)=>Object.hasOwn(x,k);
const exact=(v,keys)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).every(k=>keys.includes(k));
const ok=(body={})=>({status:200,body:{ok:true,...body}});
const err=(status,error)=>({status,body:{ok:false,error}});
function cleanAlias(value){
 if(typeof value!=="string")return null;
 const alias=value.trim().normalize("NFC");
 if(alias.length<2||alias.length>24||!/^\p{Script=Latin}{2,16}(?: \p{Script=Latin}{2,16})?$/u.test(alias))return null;
 if(BLOCKED.some(x=>fold(alias).includes(x)))return null;
 return alias;
}
function cleanPose(p){
 if(!exact(p,["x","y","z","yaw","mode"])||Object.keys(p).length!==5)return null;
 if(![p.x,p.y,p.z,p.yaw].every(Number.isFinite)||!MODELS.has(p.mode))return null;
 if(!validPoseBounds(p.x,p.y,p.z,p.yaw,p.mode))return null;
 const round=n=>Math.round(n*1000)/1000;
 return {x:round(p.x),y:round(p.y),z:round(p.z),yaw:round(Math.atan2(Math.sin(p.yaw),Math.cos(p.yaw))),mode:p.mode};
}
function chooseAlias(players){
 const used=new Set(Object.values(players).map(p=>fold(p.alias)));
 const options=NAMES.filter(n=>!used.has(fold(n)));
 return options.length?options[randomInt(options.length)]:null;
}
function createCode(){
 const alphabet="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
 return Array.from({length:6},()=>alphabet[randomInt(alphabet.length)]).join("");
}
function validate(body){
 if(!exact(body,["action","alias","room","id","token","pose","chat"]))return err(400,"invalid_request");
 const action=body.action;
 if(action==="join"){
  if(!exact(body,["action","alias","room"]))return err(400,"invalid_request");
  const alias=own(body,"alias")&&body.alias!==""?cleanAlias(body.alias):undefined;
  if(alias===null)return err(400,"invalid_alias");
  const room=own(body,"room")&&body.room!==""?cleanRoom(body.room):undefined;
  if(room!==undefined&&!roomValid(room))return err(400,"invalid_room");
  return {action,alias,room};
 }
 if(action!=="poll"&&action!=="leave")return err(400,"invalid_request");
 if(!exact(body,action==="poll"?["action","room","id","token","pose","alias","chat"]:["action","room","id","token"]))return err(400,"invalid_request");
 const room=cleanRoom(body.room);
 if(!roomValid(room)||!idValid(body.id)||!tokenValid(body.token))return err(400,"invalid_session");
 const v={action,room,id:body.id,tokenHash:sha(body.token)};
 if(action==="poll"){
  v.pose=cleanPose(body.pose);
  if(!v.pose)return err(400,"invalid_pose");
  if(own(body,"alias")){v.alias=cleanAlias(body.alias);if(!v.alias)return err(400,"invalid_alias");}
  if(own(body,"chat")){
   if(!CHAT_OPTIONS.includes(body.chat))return err(400,"invalid_chat");
   v.chat=body.chat;v.eventId=randomBytes(12).toString("base64url");
  }
 }
 return v;
}
function prune(state,now){
 for(const [id,p] of Object.entries(state.players))if(now-p.updatedAt>=PLAYER_TTL)delete state.players[id];
 state.events=state.events.filter(e=>now-e.ts<CHAT_TTL).slice(-MAX_EVENTS);
 return state;
}
function newState(){return {v:1,players:{},events:[]};}
function publicRoom(state,room,now){
 const players=Object.entries(state.players).map(([id,p])=>({id,alias:p.alias,...p.pose}));
 const events=state.events.filter(e=>state.players[e.playerId]).map(({id,playerId,alias,message,ts})=>({id,playerId,alias,message,ts}));
 return {room,players,events,serverTime:now};
}
function transition(raw,input,now,create=false){
 if(raw===null&&!create)return {out:err(input.action==="join"?404:401,input.action==="join"?"room_not_found":"invalid_session")};
 let state=raw===null?newState():JSON.parse(raw);
 if(state.v!==1||!state.players||!Array.isArray(state.events))throw new Error("invalid store state");
 if(create&&raw!==null)return {out:err(409,"room_collision")};
 state=prune(state,now);
 if(input.action==="join"){
  if(Object.keys(state.players).length>=MAX_PLAYERS)return {out:err(503,"room_full")};
  const alias=input.alias||chooseAlias(state.players);
  if(!alias||Object.values(state.players).some(p=>fold(p.alias)===fold(alias)))return {out:err(409,"alias_taken")};
  const pads=Array.from({length:16},(_,i)=>({x:PLAZA.x+(i%4)*3.1,z:PLAZA.z+Math.floor(i/4)*3.1,y:PLAZA.y,yaw:PLAZA.yaw,mode:0}));
  const spawn=pads.find(p=>Object.values(state.players).every(q=>Math.hypot(q.pose.x-p.x,q.pose.z-p.z)>2.7||Math.abs(q.pose.y-p.y)>1.1))||pads[Object.keys(state.players).length%16];
  state.players[input.id]={alias,tokenHash:input.tokenHash,pose:spawn,updatedAt:now,lastPoll:0,lastChat:0};
  return {state,out:ok({...publicRoom(state,input.room,now),id:input.id,token:input.token,alias})};
 }
 const p=state.players[input.id];
 if(!p||p.tokenHash!==input.tokenHash)return {out:err(401,"invalid_session")};
 if(input.action==="leave"){
  delete state.players[input.id];state.events=state.events.filter(e=>e.playerId!==input.id);
  return {state,out:ok()};
 }
 if(now-p.lastPoll<POLL_MS)return {out:err(429,"poll_rate")};
 if(input.alias&&fold(input.alias)!==fold(p.alias)&&Object.values(state.players).some(q=>q!==p&&fold(q.alias)===fold(input.alias)))return {out:err(409,"alias_taken")};
 if(input.alias)p.alias=input.alias;
 p.pose=input.pose;p.updatedAt=now;p.lastPoll=now;
 let chatAccepted=false;
 if(input.chat&&now-p.lastChat>=CHAT_MS){
  p.lastChat=now;chatAccepted=true;
  state.events.push({id:input.eventId,playerId:input.id,alias:p.alias,message:input.chat,ts:now});
  state.events=state.events.slice(-MAX_EVENTS);
 }
 return {state,out:ok({...publicRoom(state,input.room,now),id:input.id,alias:p.alias,chatAccepted})};
}
const CAS_LUA=`local actual=redis.call('GET',KEYS[1])
if ARGV[1]=='missing' then
 if actual then return 0 end
elseif not actual or actual~=ARGV[2] then return 0 end
redis.call('SET',KEYS[1],ARGV[3],'EX',tonumber(ARGV[4]))
return 1`;
const RATE_LUA=`local n=redis.call('INCR',KEYS[1])
if n==1 then redis.call('EXPIRE',KEYS[1],60) end
return n`;
/** Production is stateless; Redis is authoritative. CAS prevents lost or overflow joins. */
export class RedisStore {
 constructor({url,token,prefix="edealina-v1",fetcher=fetch}){
  if(!/^[A-Za-z0-9-]{1,40}$/.test(prefix))throw new Error("invalid store prefix");
  const u=new URL(url);if(u.protocol!=="https:"||!u.hostname.endsWith(".upstash.io")||u.username||u.password||u.pathname!=="/"||u.search||u.hash)throw new Error("invalid storage URL");
  if(typeof token!=="string"||!token)throw new Error("missing storage token");
  this.url=u.origin;this.token=token;this.prefix=prefix;this.fetcher=fetcher;
 }
 async command(args){
  const reply=await this.fetcher(this.url,{method:"POST",headers:{Authorization:"Bearer "+this.token,"Content-Type":"application/json"},body:JSON.stringify(args),signal:AbortSignal.timeout(2500)});
  if(!reply.ok)throw new Error("storage unavailable");
  const json=await reply.json();if(json.error||!own(json,"result"))throw new Error("storage unavailable");
  return json.result;
 }
 key(room){return this.prefix+":room:"+room;}
 async read(room){const value=await this.command(["GET",this.key(room)]);if(value!==null&&typeof value!=="string")throw new Error("invalid store result");return value;}
 async cas(room,expected,value,ttl){return Number(await this.command(["EVAL",CAS_LUA,1,this.key(room),expected===null?"missing":"present",expected??"",value,ttl]))===1;}
 async allowJoin(key){return Number(await this.command(["EVAL",RATE_LUA,1,this.prefix+":join:"+key]))<=12;}
}
/** Tests only. Never selected by the deployed handler. */
export class MemoryStore{
 constructor(){this.rooms=new Map();this.joins=new Map();}
 async read(room,now){const item=this.rooms.get(room);if(!item)return null;if(item.expiry<=now){this.rooms.delete(room);return null;}return item.value;}
 async cas(room,expected,value,ttl,now){
  // No await between validate and write; JavaScript event-loop turn is atomic here.
  const item=this.rooms.get(room),actual=item&&item.expiry>now?item.value:null;
  if(actual!==expected)return false;this.rooms.set(room,{value,expiry:now+ttl*1000});return true;
 }
 async allowJoin(key,now){
  const old=this.joins.get(key);const n=old&&old.expiry>now?old.n+1:1;
  this.joins.set(key,{n,expiry:old&&old.expiry>now?old.expiry:now+60000});return n<=12;
 }
}
async function mutate(store,input,now,create){
 for(let i=0;i<5;i++){
  const raw=await store.read(input.room,now);
  const result=transition(raw,input,now,create);
  if(!result.state)return result.out;
  if(await store.cas(input.room,raw,JSON.stringify(result.state),ROOM_TTL,now))return result.out;
 }
 return err(503,"busy");
}
function response(result,origin,extra={}){
 const headers={"Cache-Control":"no-store","Content-Type":"application/json; charset=utf-8","Vary":"Origin","X-Content-Type-Options":"nosniff",...extra};
 if(origin)headers["Access-Control-Allow-Origin"]=origin;
 if(result.status===429)headers["Retry-After"]="1";
 return new Response(JSON.stringify(result.body),{status:result.status,headers});
}
async function readBody(request){
 if(Number(request.headers.get("content-length"))>2048)return null;
 if(!request.body)return null;
 const reader=request.body.getReader();const decoder=new TextDecoder();let total=0,s="";
 try{for(;;){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>2048){await reader.cancel();return null;}s+=decoder.decode(value,{stream:true});}s+=decoder.decode();return JSON.parse(s);}catch(_){return null;}finally{reader.releaseLock();}
}
export function createHandler({store,now=Date.now,secret,allowedOrigins=[]}){
 const allowed=new Set(["https://melky.tech",...allowedOrigins]);
 return async function handler(request){
  const incoming=request.headers.get("origin");
  const origin=incoming&&(allowed.has(incoming)||incoming===new URL(request.url).origin)?incoming:null;
  if(incoming&&!origin)return response(err(403,"origin_not_allowed"),null);
  if(request.method==="OPTIONS")return new Response(null,{status:204,headers:{"Cache-Control":"no-store","Vary":"Origin","Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"Content-Type","Access-Control-Max-Age":"600",...(origin?{"Access-Control-Allow-Origin":origin}:{})}});
  if(request.method!=="POST")return response(err(405,"method_not_allowed"),origin,{"Allow":"POST, OPTIONS"});
  if(!store||!secret)return response(err(503,"offline"),origin);
  if(!request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))return response(err(415,"content_type"),origin);
  const input=validate(await readBody(request));
  if(input.status)return response(input,origin);
  const time=now();
  try{
   if(input.action==="join"){
    // Vercel overwrites the header; only an ephemeral keyed hash reaches Redis.
    const ip=(request.headers.get("x-forwarded-for")||"unknown").split(",")[0].trim().slice(0,128);
    const hash=createHmac("sha256",secret).update(ip).digest("hex");
    if(!await store.allowJoin(hash,time))return response(err(429,"join_rate"),origin);
    input.id=randomBytes(12).toString("base64url");input.token=randomBytes(32).toString("base64url");input.tokenHash=sha(input.token);
    if(input.room)return response(await mutate(store,input,time,false),origin);
    for(let i=0;i<5;i++){
     input.room=createCode();const result=await mutate(store,input,time,true);
     if(result.body.error!=="room_collision")return response(result,origin);
    }
    return response(err(503,"busy"),origin);
   }
   return response(await mutate(store,input,time,false),origin);
  }catch(_){return response(err(503,"offline"),origin);}
 };
}
export function fromEnvironment(env=process.env){
 const url=env.UPSTASH_REDIS_REST_URL||env.KV_REST_API_URL,token=env.UPSTASH_REDIS_REST_TOKEN||env.KV_REST_API_TOKEN;
 const origins=(env.ALLOWED_ORIGINS||"").split(",").map(s=>s.trim()).filter(s=>{try{const u=new URL(s);return u.origin===s&&(u.protocol==="https:"||u.hostname==="localhost"||u.hostname==="127.0.0.1");}catch(_){return false;}});
 let store=null;if(url&&token){try{store=new RedisStore({url,token,prefix:env.ROOM_PREFIX||"edealina-v1"});}catch(_){}}
 return createHandler({store,secret:token,allowedOrigins:origins});
}
