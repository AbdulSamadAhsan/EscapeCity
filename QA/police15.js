()=>{
 let n=0;
 const ok=(a,k)=>{if(!a)throw Error(k);n++};
 function setup(){
  const events=[],g=new Cruise(0,(name,e)=>events.push([name,e]));
  Object.assign(g,{settings:{policeMode:true},events,living:LivingCity.read({}),x:3,z:10,speed:0});
  Precinct.tick(g,0);return g
 }
 const step=(g,count)=>{for(let i=0;i<count;i++){g.t+=1/60;Precinct.tick(g,1/60)}};
 let g=setup(),s=g.duty;
 ok(s.posts.length>0&&s.units.size>s.posts.length,'patrol cars and posts');
 g.darkness=1;step(g,30);ok(s.shift==='Night','shift');
 let mesh=new StreetBatch();
 for(const pos of [[92.6,-24],[92.6,60],[-75.4,-24],[-75.4,60]]){
  const b=s.bay;[b.x,b.z]=pos;b.officer.x=b.x+3.2;b.officer.z=b.z-5;
  g.x=b.x;g.z=b.z-6;g.tx={pos:'P'};step(g,1);
  ok(!g.solidAt(g.x,g.z,1.2)&&!g.life.parked.some(v=>insideVehicle(v,g.x,g.z,1.2)),'bay clear '+pos);
  ok(b.ready&&Precinct.present(g),'present');
  step(g,45);ok(mesh.build(g).every(Number.isFinite),'geometry');
  g.tx.pos='D';step(g,5);ok(!b.checking&&!b.open,'cancel');
  g.tx.pos='P';step(g,1);Precinct.present(g);step(g,230);
  ok(b.open===1,'open');ok(mesh.build(g).every(Number.isFinite),'raised arm');
  g.x=3;step(g,920);ok(!b.open,'close');
 }
 g=setup();g.x=-3.6;g.z=45;g.speed=9;step(g,120);ok(!g.patrol.active,'wrong grace');step(g,34);ok(g.patrol.reason==='Wrong way','wrong');
 g=setup();g.speed=7;g.ignition={seatBelt:{enabled:true},belt:false};step(g,362);ok(g.patrol.reason==='Seat belt','seat belt');
 g=setup();g.speed=7;g.ignition={seatBelt:{enabled:false},belt:false};step(g,540);ok(!g.patrol.active,'belt disabled');
 for(let i=0;i<3;i++){step(g,60);g.collisionAt=g.t;step(g,1)}
 ok(g.patrol.reason==='Reckless driving','reckless');
 g=setup();g.life.cars=[];g.life.parked=[];g.life.people=[];g.patrol.path=[];g.speed=7;
 for(let i=0;i<1950;i++){g.z+=7/60;g.dist+=7/60;g.t+=1/60;if(i===300)g.patrol.beginPursuit(g,'Red light');g.patrol.tick(g,1/60)}
 ok(g.patrol.units.length===2,'backup');ok(g.duty.refusal,'refusal');
 for(const [reason,amount] of Object.entries(Precinct.rates)){
  if(reason==='Refusing to stop')continue;
  g=setup();g.life.cars=[];g.life.parked=[];g.life.people=[];g.patrol.path=[];g.tx={pos:'D'};
  g.patrol.beginPursuit(g,reason);
  for(let i=0;i<300;i++)g.step(1/60);
  ok(!g.patrol.stop,'need Park');
  g.tx.pos='P';
  for(let i=0;i<2200&&g.patrol.active;i++){g.step(1/60);if(g.patrol.stop?.elapsed>.35)Roadside.hand(g)}
  const tickets=g.events.filter(e=>e[0]==='road-ticket');
  ok(tickets.length===1&&tickets[0][1].amount===amount&&!g.patrol.active,'ticket '+reason);
  ok(g.duty.depart,'return');
 }
 let wallet={money:80},bill={reason:'Red light',amount:50,refusal:true};Precinct.charge(wallet,bill);Precinct.charge(wallet,bill);ok(wallet.money===0&&wallet.fineDue===220&&wallet.precinct.entries.length===2&&bill.balance===220,'single charge plus refusal');
 let save={money:30,fineDue:50};
 globalThis.cityHost={commitWorld:()=>false};ok(!Precinct.pay(save)&&save.money===30,'failed payment');
 cityHost.commitWorld=()=>true;ok(Precinct.pay(save)&&save.money===0&&save.fineDue===20&&!Precinct.pay(save),'partial');
 for(let i=0;i<40;i++)Precinct.record(save,'Seat belt',25,25);
 ok(save.precinct.points===40&&save.precinct.entries.length===30,'bounded');
 return n;
}
