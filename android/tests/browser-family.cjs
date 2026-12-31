const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');
const assets=process.argv[2]||path.resolve(__dirname,'../app/build/generated/gameAssets');
const game=fs.readFileSync(path.join(assets,'index.html'),'utf8');
const origin='https://melky.tech';
const base=origin+'/edealina-pixel-art/android-family/';
const api='https://edealina-multiplayer.vercel.app/api/multiplayer';
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.BROWSER_BIN||'/opt/brave.com/brave/brave-browser',headless:true,args:['--enable-unsafe-swiftshader']});
 try{
  for(const viewport of [{width:412,height:850},{width:850,height:412}]){
   const context=await browser.newContext({viewport,hasTouch:true,isMobile:true});
   const requests=[],unwanted=[],errors=[];
   await context.addInitScript(()=>{
    window.testParent={allow:false,asked:0};
    window.FamilyControl={isAllowed:()=>window.testParent.allow,requestAccess:()=>window.testParent.asked++,revoke:()=>{window.testParent.allow=false}};
   });
   await context.route('**/*',async route=>{
    const req=route.request(),url=req.url();
    if(url===base+'index.html')return route.fulfill({status:200,contentType:'text/html',body:game});
    if(url===base+'credits.html')return route.fulfill({status:200,contentType:'text/html',body:fs.readFileSync(path.join(assets,'credits.html'),'utf8')});
    if(url!==api){unwanted.push(url);return route.abort();}
    if(req.method()==='OPTIONS')return route.fulfill({status:204,headers:{'access-control-allow-origin':origin,'access-control-allow-methods':'POST, OPTIONS','access-control-allow-headers':'content-type'}});
    const p=req.postDataJSON();requests.push(p);
    const reply={ok:true,id:'fixture-player',token:'fixture-token',room:'ABC123',alias:p.alias||'Ana Silva',players:[{id:'fixture-player',alias:'Ana Silva',x:0,y:7,z:0,yaw:0,mode:0},{id:'other-fixture',alias:'Private Name',x:5,y:7,z:5,yaw:0,mode:4}],events:[{id:'event1',playerId:'other-fixture',alias:'Private Name',message:'Oi!'}]};
    return route.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':origin},body:JSON.stringify(reply)});
   });
   const page=await context.newPage();
   page.on('pageerror',e=>errors.push(String(e)));
   await page.goto(base+'index.html');
   await page.locator('#view').waitFor({timeout:30000});
   await page.waitForFunction(()=>document.documentElement.dataset.gameEngine==='blood'&&document.documentElement.dataset.flightEngine==='blood'&&document.documentElement.dataset.cityEngine==='blood',{timeout:30000});
   assert.equal(await page.locator('#gps-locate').count(),0);
   assert.equal(await page.locator('#vehicle option').count(),5);
   for(const mode of await page.locator('#vehicle option').evaluateAll(opts=>opts.map(o=>o.value)))await page.locator('#vehicle').selectOption(mode);
   const weather=page.locator('select[aria-label="Clima de Edealina"]');
   await weather.selectOption('snow');
   await page.locator('.mp-toggle').click();
   assert.equal(await page.locator('.mp-alias').getAttribute('readonly'),'');
   await page.locator('.mp-join').click();
   assert.equal(await page.evaluate(()=>window.testParent.asked),1);
   assert.equal(requests.length,0);
   await page.evaluate(()=>window.dispatchEvent(new CustomEvent('familyaccess',{detail:false})));
   assert.equal(requests.length,0);
   await page.evaluate(()=>{window.testParent.allow=true;window.dispatchEvent(new CustomEvent('familyaccess',{detail:true}));});
   await page.locator('.mp-online').waitFor({timeout:15000});
   assert.ok(requests.some(p=>p.action==='join'));
   assert.ok(!(await page.locator('.mp-log').innerText()).includes('Private Name'));
   assert.ok((await page.locator('.mp-log').innerText()).includes('Oi!'));
   await page.locator('.mp-leave').click();
   await page.locator('.mp-join').waitFor();
   await page.waitForFunction(()=>!window.testParent.allow);
   assert.ok(requests.some(p=>p.action==='leave'));
   assert.equal(await page.evaluate(()=>window.testParent.allow),false);
   const before=requests.length;
   await page.locator('.mp-join').click();
   assert.equal(await page.evaluate(()=>window.testParent.asked),2);
   assert.equal(requests.length,before);
   await page.locator('.mp-toggle').click();
   if(viewport.width===412)await page.screenshot({path:process.env.EDEALINA_SCREENSHOT||'/tmp/edealina-family-preview.png'});
   assert.deepEqual(unwanted,[]);
   assert.deepEqual(errors,[]);
   await context.close();
   console.log('PASS mocked native gate, local Blood game, all five modes, weather, pseudonym, lock and network at '+viewport.width+'×'+viewport.height);
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
