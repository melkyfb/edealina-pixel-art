/* Development only: isolated in-memory store bound to loopback. Never deployed. */
import {createServer} from "node:http";
import {Readable} from "node:stream";
import { createHandler, MemoryStore } from "../lib/multiplayer.mjs";
const port=Number(process.env.PORT)||8787;
const origins=["http://127.0.0.1:8099","http://localhost:8099"];
const handler=createHandler({store:new MemoryStore(),secret:"local-only-test-secret",allowedOrigins:origins});
createServer(async(req,res)=>{
 try{
  if(req.url!=="/api/multiplayer"){res.writeHead(404);res.end();return;}
  const opts={method:req.method,headers:req.headers};if(req.method!=="GET"&&req.method!=="HEAD"){opts.body=Readable.toWeb(req);opts.duplex="half";}
  const response=await handler(new Request("http://127.0.0.1:"+port+req.url,opts));
  res.writeHead(response.status,Object.fromEntries(response.headers));res.end(await response.text());
 }catch(_){res.writeHead(500);res.end();}
}).listen(port,"127.0.0.1",()=>console.log("Local test multiplayer only: http://127.0.0.1:"+port+"/api/multiplayer"));
