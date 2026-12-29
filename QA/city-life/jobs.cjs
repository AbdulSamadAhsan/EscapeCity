// Headless mission fixtures. Positioning a vehicle at a curb is not a drive-through.
const assert = require('node:assert/strict');
const {run,read,ctx}=require('./context.cjs')(process.argv[2]||'web/city-life');
ctx.assert=assert;
run(read('career-jobs.js'),'career-jobs.js');
run(`{
const jobs=CityJobs;
const g=new Cruise(0,()=>{});
g.settings={};
g.world={};
g.life.cars=[];g.life.parked=[];g.life.people=[];
const batch=new StreetBatch(), messages=[], successes=[];
const api={g,escape:String,save:{cash:900,jobs:{}},button:(a,b,c)=>[a,b,c].join(' '),close(){},persist(){},refresh(){},
  notice:t=>messages.push(t),start:tab=>assert.equal(tab,'jobs'),
  earn:(cash,xp,msg)=>{assert.ok(cash>0&&xp>0);api.save.cash+=cash;successes.push(msg)},
  spend:amount=>{if(amount>api.save.cash)return false;api.save.cash-=amount;return true}};
const draw=()=>jobs.draw(batch,(p,mesh)=>{
  assert.ok(Number.isFinite(p.x)&&Number.isFinite(p.z)&&Number.isFinite(p.yaw));
  assert.ok(mesh.every(Number.isFinite),'finite mesh');
},g);
const at=p=>{ g.x=p.x;g.z=p.z;g.speed=0;g.yaw=0 };
const tick=seconds=>{for(let i=0;i<seconds*60;i++)jobs.tick(1/60)};
const place=()=>{
  const p=jobs.goal();assert.ok(p?.name);assert.ok(Trips.route({x:0,z:-15},p).length,p.name);
  assert.equal(g.solidAt(p.x,p.z,1.15,false),false,p.name+' road');
  at(p);draw();assert.ok(jobs.prompt(),jobs.hint());jobs.action();
  tick(.5);draw();tick(5);
};
jobs.init(api);assert.ok(jobs.menu().includes('Taxi driver'));
const police=g.life.trafficPolice;
const call={id:724,site:{x:6,z:24},severity:2,cause:'breakdown',messages:new Map()};
police.incidents.set('fixture',call);
assert.ok(jobs.menu().includes('job:assist:724'));jobs.click('job:assist:724');
assert.ok(jobs.menu().includes('Help dispatched'));jobs.click('job:assist:724');
assert.equal(police.stats.assistance,1);assert.equal(call.assistanceRequested,true);
police.incidents.delete('fixture');
jobs.click('job:crew');assert.equal(api.save.cash,640);assert.equal(api.save.jobs.fleet,1);
g.speed=5;jobs.click('job:take:school');assert.ok(!jobs.active());
g.speed=0;jobs.click('job:take:school');assert.equal(g.bodyType,'bus');
jobs.action();assert.equal(jobs.prompt(),'');
at(jobs.goal());jobs.action();g.speed=5;tick(.5);g.speed=0;
assert.ok(jobs.prompt());assert.equal(successes.length,0);
place();const before=jobs.goal().name;
jobs.exit();assert.equal(g.bodyType,'car');jobs.init(api);assert.ok(jobs.menu().includes('Resume'));
jobs.click('job:resume');assert.equal(jobs.goal().name,before);
jobs.cancel();assert.equal(g.bodyType,'car');assert.equal(api.save.jobs.saved,null);
assert.equal(successes.length,0);
for(const id of ['taxi','delivery','school','bus','police','ambulance','fire','tow','truck','rail']){
  for(let attempt=0;attempt<(id==='taxi'||id==='delivery'?3:2);attempt++){
    at({x:0,z:-15});g.rawGas=false;g.reverse=false;
    const success=successes.length;
    jobs.click('job:take:'+id);assert.ok(jobs.active(),messages.at(-1));assert.ok(jobs.menu().includes('Continue'));
    if(id!=='rail'){
      const mesh=jobs.vehicle(batch,g);assert.ok(mesh.length>0);assert.ok(mesh.every(Number.isFinite),id+' fleet vehicle');
    }
    let guard=0;
    while(jobs.active()&&guard++<10){
      if(jobs.railActive()){
        assert.equal(g.speed,0);assert.equal(jobs.goal(),null);assert.ok(jobs.menu().includes('view'));
        g.rawGas=true;let loops=0;
        while(!jobs.prompt()&&loops++<60)tick(1);
        assert.equal(jobs.prompt(),'Open doors');
        g.rawGas=false;jobs.action();tick(3);continue;
      }
      if(id==='truck'&&jobs.hint().includes('Unload')){
        at(jobs.goal());jobs.action();tick(4);assert.ok(jobs.active());g.reverse=true;
      }
      place();
    }
    assert.ok(!jobs.active());assert.equal(successes.length,success+1,id);
    assert.equal(g.bodyType,'car');assert.equal(g.paint,undefined);
    jobs.action();tick(1);assert.equal(successes.length,success+1,'single award');
    assert.equal(api.save.jobs.records[id].count,attempt+1);
  }
}
assert.ok(api.save.jobs.profit>0);
at({x:0,z:-15});jobs.click('job:take:rail');place();
assert.ok(jobs.railActive());g.rawGas=true;
for(let n=0;n<300&&parseInt(jobs.hint())>52;n++)tick(.1);
g.rawGas=false;g.stopping=true;tick(6);assert.ok(jobs.prompt(),'brake at platform');
g.stopping=false;jobs.action();tick(3);assert.ok(jobs.railActive());
assert.equal(jobs.prompt(),'');
jobs.cancel();assert.equal(jobs.railActive(),false);
at({x:0,z:-15});jobs.click('job:take:ambulance');place();g.speed=2;
const proxy=jobs.soundScene(g);assert.equal(proxy.life.rescues.length,g.life.rescues.length+1);
assert.ok(!g.life.rescues.length);jobs.click('job:quiet');assert.equal(jobs.soundScene(g),g);
jobs.cancel();
console.log(JSON.stringify({pass:true,routes:successes.length,roles:Object.keys(api.save.jobs.records).length,
  company:api.save.jobs.profit,checks:'GPS, curbs, service meshes, stop, interrupt, resume, cancel, reverse, drive train, braking, one award, emergency dispatch, siren muting'}));
}`,'jobs-fixtures');

// Optional: node qa/jobs.cjs web --browser
// The diagnostic closure below is exposed only in this intercepted response.
// No browser bridge is written to the preview files.
async function browserCheck(){
  const {once}=require('node:events');
  const {webkit}=require('playwright');
  const {createCityServer}=await import('../tools/server.mjs');
  const service=createCityServer({root:require('node:path').resolve(process.argv[2]||'web/city-life')});
  service.listen(0,'127.0.0.1');await once(service,'listening');
  let browser;
  try{
    browser=await webkit.launch();
    const page=await browser.newPage({viewport:{width:800,height:420},hasTouch:true});
    const errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    page.on('console',m=>{if(/3D render failed|Using train route map/.test(m.text()))errors.push(m.text())});
    await page.route('**/career-main.js',r=>r.fulfill({contentType:'text/javascript',
      body:read('career-main.js').replace('ready=true;', 'window.testShift=api;ready=true;')}));
    await page.goto('http://127.0.0.1:'+service.address().port+'/career.html');
    const press=action=>page.locator('[data-action="'+action+'"]').tap();
    await page.locator('#cl-tabs [data-action="tab:jobs"]').tap();
    const road=['fire','school','police','ambulance','tow','truck','delivery','taxi','bus'];
    for(const role of road){
      await press('job:take:'+role);
      await page.waitForFunction(()=>CityJobs.active()&&testShift.view.cityMesh&&
        testShift.g.trip.goal?.name===CityJobs.goal()?.name);
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))));
      if(role==='school'){
        await page.keyboard.down('w');await page.waitForFunction(()=>testShift.g.speed>2);
        await page.keyboard.up('w');await page.keyboard.down('s');
        await page.waitForFunction(()=>testShift.g.stopped);await page.keyboard.up('s');
        assert.ok(await page.evaluate(()=>testShift.g.bodyType==='bus'&&testShift.g.z> -15));
      }
      await page.keyboard.press('o');await press('job:cancel');
      assert.ok(await page.evaluate(()=>!CityJobs.active()&&testShift.g.bodyType==='car'));
    }
    await press('job:take:rail');
    await page.evaluate(()=>{const {x,z}=CityJobs.goal();Object.assign(testShift.g,{x,z})});
    await press('interact');
    await page.waitForFunction(()=>CityJobs.railActive());
    for(const seconds of [25,13]){
      await page.evaluate(seconds=>{
        testShift.g.rawGas=true;
        for(let n=0;n<60*seconds;n++)CityJobs.tick(1/60);
        testShift.g.rawGas=false;
      },seconds);
      await page.waitForFunction(()=>CityJobs.prompt()==='Open doors'&&!document.querySelector('[data-action="interact"]').hidden);
      if(seconds===25)await page.keyboard.press('y');
      else await press('interact');
      await page.evaluate(()=>{for(let n=0;n<180;n++)CityJobs.tick(1/60)});
    }
    assert.ok(await page.evaluate(()=>!CityJobs.active()&&testShift.save.jobs.records.rail.count===1));
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({pass:true,engine:'WebKit',workVehiclePreviews:road.length,
      checks:'GPS switch, real keyboard bus movement, return loaners, accelerated rail fixture, tap and keyboard doors'}));
  }finally{await browser?.close();service.close()}
}
if(process.argv.includes('--browser'))browserCheck().catch(error=>{console.error(error);process.exitCode=1});
