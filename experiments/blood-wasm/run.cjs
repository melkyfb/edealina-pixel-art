const {readFileSync}=require('node:fs');
const {gzipSync}=require('node:zlib');
const {compare}=require('./benchmark.js');
const blood=readFileSync(__dirname+'/out/blood-drone.wasm');
const rust=readFileSync(__dirname+'/out/rust-drone.wasm');
const r=compare(blood,rust);
console.log(JSON.stringify({...r,bloodGzip:gzipSync(blood,{level:9}).length,rustGzip:gzipSync(rust,{level:9}).length,node:process.version},null,2));
