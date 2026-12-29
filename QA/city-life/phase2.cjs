// Isolated fixtures against the game's own street graph, save object and meshes.
// Coordinates place the test driver at stops, without simulating the whole drive.
const {run,read,ctx}=require('./context.cjs')(process.argv[2]||'web/city-life');
ctx.assert=require('node:assert/strict');
for (const name of ['career-store.js','career-city.js']) run(read(name),name);
run(`{
  const city=CityDistrict,g=new Cruise(0,()=>{}),messages=[];
  g.settings={};g.world={};g.life.cars=[];g.life.parked=[];g.life.people=[];
  const api={...LifeProfiles.load(t=>messages.push(t)),g,button:(a,b,d)=>[a,b,d].join(' '),close(){},refresh(){},
    notice:t=>messages.push(t),start:t=>assert.equal(t,'city'),driveCar:i=>{api.save.car=g.car=i},railway:()=>messages.push('train')};
  const s=api.save,cmd=id=>city.click('city:'+id),trade=id=>{cmd(id);cmd('approve')};
  city.init(api);
  assert.ok(city.menu().includes('Sunset Mall'));
  cmd('page:homes');assert.ok(city.menu().includes('Pine Reserve mansion'));
  cmd('lot:0');cmd('deed:0');cmd('decline');assert.equal(s.cash,900);
  trade('deed:0');trade('deed:0');assert.equal(s.cash,660);assert.equal(s.city.home,0);
  assert.equal(s.city.houses[0],1);trade('extend:0');assert.equal(s.city.houses[0],2);
  cmd('page:dealer');cmd('car:1');cmd('test:1');assert.equal(g.car,1);assert.equal(s.car,0);
  assert.match(city.hint(),/Test drive/);city.tick(46);assert.equal(g.car,0);
  trade('buy:1');assert.equal(s.cash,160);assert.deepEqual(Array.from(s.owned).join(','),'0,1');
  cmd('drive:1');assert.equal(s.car,1);trade('sell:1');assert.ok(s.owned.includes(1));
  cmd('car:0');cmd('drive:0');cmd('car:1');trade('sell:1');assert.equal(s.cash,388);
  cmd('car:2');trade('buy:2');assert.equal(s.cash,388);assert.equal(s.owned.length,1);
  cmd('lot:0');trade('release:0');assert.equal(s.cash,658);
  assert.equal(s.city.home,undefined);assert.equal(s.city.houses[0],undefined);
  const batch=new StreetBatch();
  let draws=0;
  const draw=()=>city.draw(batch,(pose,mesh)=>{
    assert.ok(Number.isFinite(pose.x)&&Number.isFinite(pose.z)&&Number.isFinite(pose.yaw));
    assert.ok(mesh.every(Number.isFinite),'finite geometry');draws++;
  },g);
  let count=0; const seen=new Set();
  for(const page of ['transport','homes','venues']){
    cmd('page:'+page);
    for(const hit of city.menu().matchAll(/city:(go|lot):([a-z0-9]+)/g)){
      const [_,kind,key]=hit;
      const id=kind==='lot'?'h'+key:key;
      if(seen.has(id))continue;seen.add(id);cmd('go:'+id);const p=city.goal();
      assert.ok(p?.name,id);assert.ok(Trips.route(g,p).length>0,p.name+' route');
      assert.ok(!g.solidAt(p.x,p.z,.41,false),p.name+' reachable');
      city.tick(.16);draw();count++;city.cancel();
    }
  }
  assert.equal(count,34);
  cmd('go:r0');const station=city.goal();g.x=station.x;g.z=station.z;cmd('go:r0');assert.equal(messages.at(-1),'train');
  g.x=168;g.z=-126;g.t=1;draws=0;draw();assert.ok(draws>=2);
  g.t=40;draws=0;draw();assert.equal(draws,0);
  g.x=84;g.z=798;draws=0;draw();assert.ok(draws>=3);
  city.exit();
  assert.equal(LifeProfiles.load(()=>{}).save.cash,s.cash);
  console.log('PASS: '+count+' road destinations, deed and vehicle transactions, test drive, home release, rail entry, work cycle, airport geometry and profile reload');
}`);

// Optional integration pass: node qa/phase2.cjs web --browser
// Only the browser fixture captures the API to park at each test entrance.
async function browserChecks(){
  const assert=require('node:assert/strict');
  const {webkit}=require('playwright');
  const {createCityServer}=await import('../tools/server.mjs');
  const {once}=require('node:events');
  const server=createCityServer({root:require('node:path').resolve(process.argv[2]||'web/city-life')});
  server.listen(0,'127.0.0.1');await once(server,'listening');
  let browser;
  try{
    browser=await webkit.launch({headless:true,env:{...process.env,LIBGL_ALWAYS_SOFTWARE:'1'}});
    const p=await browser.newPage({viewport:{width:820,height:510}});
    const errors=[];
    p.on('pageerror',err=>errors.push(String(err)));
    p.setDefaultTimeout(10000);
    await p.route('**/career-city.js',r=>r.fulfill({
      contentType:'text/javascript',body:read('career-city.js').replace('c=api;','c=api; window.testing=api;')
    }));
    await p.goto('http://127.0.0.1:'+server.address().port+'/career.html');
    await p.waitForFunction(()=>window.CityCareer?.ready);
    const act=a=>p.locator('#cl-panel [data-action="'+a+'"]').first().click();
    const room=a=>p.locator('#cd-visit [data-cd="'+a+'"]').click();
    const park=(x,z)=>p.evaluate(([x,z])=>{
      Object.assign(testing.g,{x,z,speed:0,driver:'in',lower:false});testing.refresh()
    },[x,z]);
    const walk=async()=>{
      await p.waitForSelector('#cd-visit [data-cd=use]:disabled');
      await p.keyboard.down('w');
      await p.waitForFunction(()=>!document.querySelector('#cd-visit [data-cd=use]').disabled);
      await p.keyboard.up('w');await room('use');
    };
    const cash=()=>p.evaluate(()=>testing.save.cash);
    await act('tab:city');await park(-17,-9);await act('city:go:plaza');
    await walk();assert.equal(await cash(),888);
    await room('use');assert.equal(await cash(),888);
    await room('next');await p.getByText('Sunset Mall · Food court').waitFor();
    await room('next');await p.getByText('Sunset Mall · Parking · B1').waitFor();
    await room('exit');
    await park(84,798);await act('city:go:airport');await walk();
    await room('skip');assert.equal(await cash(),868);
    await p.evaluate(()=>testing.open('city'));await act('city:page:transport');await park(10,46);
    await act('city:go:b0');await act('city:ride:b1');await room('skip');assert.equal(await cash(),864);
    assert.ok(await p.evaluate(()=>testing.g.onFoot&&Math.abs(testing.g.walker.z+114)<6&&testing.g.z===46));
    await p.evaluate(()=>testing.open('city'));await act('city:return');
    assert.ok(await p.evaluate(()=>Math.abs(testing.g.walker.z-46)<3));
    await p.evaluate(()=>testing.open('city'));await park(12,76.4);await act('city:page:transport');
    await act('city:go:r0');await p.locator('#stationVisit').waitFor({state:'visible'});
    assert.deepEqual(errors,[]);
    console.log('PASS: WebKit mall purchase, duplicate reward guard, elevator, scenic flight, bus ride, parked vehicle, station visit');
  }finally{await browser?.close();server.close()}
}
if(process.argv.includes('--browser'))browserChecks().catch(err=>{console.error(err);process.exitCode=1});
