()=>{
 let tests=[];function ok(b,m){if(!b)throw Error(m);tests.push(m)}
 function make(x=3,z=10){
  const g=new Cruise(0,()=>{});Object.assign(g,{x,z,settings:{},speed:0});
  g.life.cars=[];g.life.people=[];g.life.parked=[];g.patrol.path=[];
  return g
 }
 const run=(g,n)=>{for(let i=0;i<n;i++)g.step(1/60)};
 let g=make(),p=g.patrol;
 p.beginPursuit(g,'Red light');run(g,810);
 ok(p.stop?.phase==='window','wait for input');
 g.speed=7;run(g,2);ok(!p.stop&&p.active,'drive off without payment');
 g=make();p=g.patrol;p.beginPursuit(g,'Red light');run(g,840);
 g.driver='out';run(g,1);ok(!p.stop,'get out resumes foot response');
 g=make(400,100);g.yaw=Math.PI;g.speed=16;g.gas=true;let a=CityLife.state(g);a.enabled=true;run(g,160);
 ok(g.patrol.reason==='Wrong way','optional wrong way');
 g=make();a=CityLife.state(g);a.enabled=true;a.bumps=[0,1,2];g.t=3;run(g,1);ok(g.patrol.reason==='Reckless driving','reckless');
 g=make();a=CityLife.state(g);a.enabled=true;g.temp=1;g.wear=1;run(g,1);ok(a.flat&&a.hot,'breakdown');
 CityLife.command(g,'tyre');CityLife.command(g,'cool');ok(!a.flat&&!a.hot&&!g.temp&&!g.wear,'service');
 for(let i=0;i<3;i++)CityLife.receipt(g);ok(a.impound,'hold');CityLife.command(g,'confirm');ok(!a.impound,'release');
 g=make(76,60);CityLife.command(g,'use',{});a=g.cityLife;ok(a.fireUnit,'fire call');
 g.x=68;run(g,840);ok(a.fireUnit.z===-40,'fire engine at site');run(g,1400);ok(!a.fireUnit,'engine returned');
 g=make(90,542);a=CityLife.state(g);a.enabled=true;g.yaw=Math.PI/2;g.gas=true;run(g,500);ok(g.x<=100.1&&a.rail>0,'rail stop');run(g,620);ok(g.x>106,'rail clears');
 g=make();a=CityLife.state(g);g.life.cars=[];a.enabled=true;const b=new StreetBatch();
 for(const [x,z] of [[3,-40],[106,546],[76,60],[0,0]]){
  g.x=x;g.z=z;g.settings={};g.living=LivingCity.read({});b.build(g);ok(b.data.every(Number.isFinite),'mesh '+x+' '+z)
 }
 for(const site of CityLife.sites)ok(Trips.route({x:0,z:-15},site).length>0,'GPS '+site.id);
 g=make(3,-25);a=CityLife.state(g);a.enabled=true;const unit={patient:{x:3,z:-22},phase:'care'};for(let i=0;i<480;i++){g.t+=1/60;CityLife.secure(g,unit,1/60)}ok(unit.sceneOfficer?.radio,'collision officer');unit.phase='transport';CityLife.secure(g,unit,1/60);ok(!unit.sceneOfficer,'ambulance departure');
 return tests;
}
