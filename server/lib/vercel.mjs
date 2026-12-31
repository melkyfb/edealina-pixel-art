import { Readable } from "node:stream";
const FALLBACK_HOST="edealina-multiplayer.vercel.app";
function requestHeaders(node){
 const h=new Headers();
 for(const [key,value] of Object.entries(node?.headers||{})){
  if(Array.isArray(value))for(const item of value)h.append(key,String(item));
  else if(value!==undefined)h.set(key,String(value));
 }
 return h;
}
function nodeUrl(headers){
 // This handler has one route; never trust a client-supplied absolute req.url.
 const host=headers.get("host")||FALLBACK_HOST;
 const safe=/^[A-Za-z0-9.-]+(?::[0-9]{1,5})?$/.test(host)?host:FALLBACK_HOST;
 const protocol=/^(?:localhost|127\.0\.0\.1)(?::[0-9]+)?$/.test(safe)?"http:":"https:";
 try{return new URL(protocol+"//"+safe+"/api/multiplayer").href;}
 catch(_){return "https://"+FALLBACK_HOST+"/api/multiplayer";}
}
function toWebRequest(node){
 const headers=requestHeaders(node),method=String(node?.method||"GET").toUpperCase();
 const opts={headers,method};
 if(method!=="GET"&&method!=="HEAD"&&method!=="OPTIONS"){
  if(Number(headers.get("content-length"))>2048)opts.body="";
  else{
   // Vercel Node.js helpers may parse JSON before invoking the function.
   let parsed;try{parsed=node.body;}catch(_){parsed="invalid JSON";}
   if(parsed!==undefined){
    opts.body=typeof parsed==="string"||Buffer.isBuffer(parsed)||parsed instanceof Uint8Array?parsed:JSON.stringify(parsed);
   }else if(node instanceof Readable){opts.body=Readable.toWeb(node);opts.duplex="half";}
  }
 }
 return new Request(nodeUrl(headers),opts);
}
export function createVercelHandler(handler){
 return async function(request,response){
  // An explicit two-argument export matches Vercel's Node handler contract.
  // Web-standard invocations remain supported for local tests and fetch adapters.
  if(request instanceof Request)return handler(request);
  try{
   const result=await handler(toWebRequest(request));
   response.statusCode=result.status;
   for(const [name,value] of result.headers)response.setHeader(name,value);
   if(result.status===204||request.method==="HEAD")response.end();
   else response.end(Buffer.from(await result.arrayBuffer()));
  }catch(_){
   // Never log parsed body, request headers, tokens, or upstream secrets.
   if(response&&!response.writableEnded){
    if(!response.headersSent){
     response.statusCode=500;response.setHeader("Content-Type","application/json; charset=utf-8");
     response.setHeader("Cache-Control","no-store");response.setHeader("Vary","Origin");
    }
    response.end('{"ok":false,"error":"offline"}');
   }
  }
 };
}
