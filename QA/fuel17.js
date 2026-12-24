()=>{
 let n=0,ok=(v,m)=>{if(!v)throw Error(m);n++};
 const g=new Cruise(0,()=>{}),s={money:0,settings:{fuel:true,policeMode:true},car:0};
 g.settings=s.settings;g.living=LivingCity.read({});let valid=true;
 Trips.start(g,s,false,{persist:()=>valid,toast:()=>{}});
 Object.assign(g,{x:3,z:10,yaw:0,speed:0});
 g.life.cars=[];g.life.parked=[];g.life.people=[];
 const empty=()=>{g.tank.l=0;Fuel.sync(g)};
 const step=k=>{for(let i=0;i<k;i++)Fuel.tick(g,0,1/60)};
 Trips.select(g,'ride0');
 for(const kind of ['patrol','tow']){
  empty();ok(Fuel.call(g,kind)&&!Fuel.call(g,kind),'single call');
  step(205);ok(g.aidCall.unit&&g.aidCall.unit.towTruck===(kind==='tow'),'arrival');
  ok(new StreetBatch().build(g).every(Number.isFinite),'mesh');
  step(280);ok(!g.aidCall&&g.trip.fuel>19.95&&g.trip.fuel<=20&&g.trip.id==='ride0'&&!g.patrol.active&&s.money===0,'arrival fuel');
  ok(!Fuel.call(g,kind),'nonempty');
 }
 empty();Fuel.call(g,'tow');g.speed=10;step(1);ok(!g.aidCall&&!g.tank.l,'cancel movement');g.speed=0;
 ok(Trips.service(g,'recover')&&g.trip.fuel===20,'reserve');
 for(const x of [-260.5,260.5]){
  g.x=x;g.z=52;empty();valid=false;
  ok(!Fuel.deliver(g,0,false,true)&&!g.tank.l,'rollback');valid=true;
  ok(Fuel.deliver(g,0,false,true)&&g.trip.fuel===100&&s.money===0,'free');
  empty();s.money=20;s.fuelBook.prepaid=2;
  ok(Fuel.deliver(g,0,false,true)&&s.money===20&&s.fuelBook.prepaid===2,'prepaid');
  empty();ok(Fuel.deliver(g,12)&&s.money===19,'paid');s.money=0;
 }
 return n
}
