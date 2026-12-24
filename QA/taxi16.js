()=>{
 globalThis.cityHost={commitWorld:()=>true};
 const g=new Cruise(0,()=>{}),s={money:5,settings:{},car:0};
 g.settings={};g.living=LivingCity.read({});
 Trips.start(g,s,false,{persist:()=>true,toast:()=>{}});
 const check=(v,k)=>{if(!v)throw Error(k)};
 Career.transact(s,'online');Career.transact(s,'reject');
 check(s.world.career.online&&s.world.career.request===1,'reject');
 Trips.select(g,'ride0');g.trip.elapsed=91;Trips.tick(g,1/60);check(!g.trip.id&&s.money===5,'expired');
 for(const id of ['ride1','ride2','ride0']){
 const money=s.money;
 check(Trips.select(g,id),'select');
 for(let i=0;i<2;i++){
 const p=g.trip.goal;g.x=p.x;g.z=p.z;g.speed=0;
 for(let n=0;n<600;n++){g.t+=1/60;Trips.tick(g,1/60)}
 if(!i)check(g.trip.stage&&s.money===money,'pickup');
 }
 const c=s.world.career;
 check(!g.trip.id&&s.money===money+c.trips[0].fare&&c.taxiDay.total===s.money-5&&c.trips[0].rating===5,'credit');
 }
 Career.transact(s,'online');check(!s.world.career.online,'offline');
 return s.world.career.trips;
}
