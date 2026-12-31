/* Blood game rules are shared by browser and server. Token hashing, authentication,
 * Redis atomicity, input shape checks and rate limits remain native Node code. */
import encoded from "./blood-kernel.mjs";
let kernel=null;
try{
 const m=new WebAssembly.Module(Buffer.from(encoded,"base64"));
 if(WebAssembly.Module.imports(m).length)throw Error("unexpected Blood imports");
 kernel=new WebAssembly.Instance(m,{}).exports;kernel.__wasm_call_ctors?.();
}catch(_){kernel=null}
export function validPoseBounds(x,y,z,yaw,mode){
 // The caller additionally verifies types and finiteness. Reject non-integers here too.
 if(![x,y,z,yaw].every(Number.isFinite)||!Number.isInteger(mode)||mode<0||mode>4)return false;
 const fallback=()=>x>=-254&&x<=254&&y>=0&&y<=125&&z>=-222&&z<=222&&Math.abs(yaw)<=1e6;
 if(!kernel)return fallback();
 try{return kernel.pose_valid(x,y,z,yaw,mode)===1&&fallback()}catch(_){kernel=null;return fallback()}
}
export function bloodRulesActive(){return !!kernel}
