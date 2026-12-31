const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.join(__dirname,'..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
test('manifest has a stable identity, local launch scope and installable icons',()=>{
 assert.ok(fs.existsSync(path.join(root,'manifest.webmanifest')));
 const m=JSON.parse(read('manifest.webmanifest'));
 assert.equal(m.id,'./');assert.equal(m.start_url,'./');assert.equal(m.scope,'./');
 assert.equal(m.display,'standalone');
 for(const [size,purpose] of [[192,'any'],[512,'any'],[512,'maskable']]){
  const icon=m.icons.find(x=>x.sizes===size+'x'+size&&x.purpose===purpose);
  assert.ok(icon);const png=fs.readFileSync(path.join(root,icon.src));
  assert.equal(png.readUInt32BE(16),size);assert.equal(png.readUInt32BE(20),size);
 }
});
test('built game exposes install metadata and registers the scoped worker',()=>{
 const html=read('index.html');
 assert.match(html,/<link rel="manifest" href="\.\/manifest\.webmanifest"/);
 assert.match(html,/apple-touch-icon/);
 assert.match(html,/serviceWorker\.register\(['"]\.\/sw\.js['"]/);
});
test('service worker routes only app navigation and local install assets',()=>{
 assert.ok(fs.existsSync(path.join(root,'sw.js')));
 const listeners={};
 const scope='https://melky.tech/edealina-pixel-art/';
 vm.runInNewContext(read('sw.js'),{URL, fetch:()=>Promise.resolve({ok:false}),caches:{open:async()=>({match:async()=>undefined})}, self:{registration:{scope},addEventListener:(name,fn)=>listeners[name]=fn}});
 function handled(url,method='GET',mode='navigate'){
  let response=false;
  listeners.fetch({request:{url,method,mode},respondWith(p){response=true;Promise.resolve(p).catch(()=>{});}});
  return response;
 }
 assert.ok(handled(scope+'?v=new'));
 assert.ok(handled(scope+'index.html'));
 assert.ok(handled(scope+'manifest.webmanifest','GET','cors'));
 assert.equal(handled('https://melky.tech/'),false);
 assert.equal(handled(scope+'api/private','POST','cors'),false);
 assert.equal(handled('https://edealina-multiplayer.vercel.app/api/multiplayer','POST','cors'),false);
 assert.equal(handled('https://api.open-meteo.com/v1/forecast','GET','cors'),false);
});
