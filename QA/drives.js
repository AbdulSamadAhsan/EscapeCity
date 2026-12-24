()=>{
 const runs=[];
 for(const turbo of [false,true]){
 const g=new Cruise(3,()=>{});
 const save={world:{version:1,enabled:turbo,handling:'Normal',parts:{3:[1]}},settings:{}};
 g.trip={save};OpenWorld.configure(g,save);
 Object.assign(g,{x:400,z:-275,speed:41,gas:true,t:1});
 g.life.cars=[];g.life.people=[];g.life.parked=[];g.patrol.path=[];
 Transmission.configure(g,Transmission.read({}),()=>{},()=>{});g.tx.gear=5;
 Ignition.configure(g,{engine:{mode:'Classic'}},()=>{},()=>{});
 let max=0,chase=0;
 for(let i=0;i<600;i++){Transmission.before(g,1/60);g.step(1/60);Transmission.after(g);max=Math.max(max,g.speed);chase+=+g.patrol.active}
 runs.push({turbo,top:g.tx.top*3.6,max:max*3.6,chase,z:g.z});
 }
 for(const speed of [12,42]){
 const events=[],g=new Cruise(3,n=>events.push(n));Object.assign(g,{x:3,z:-25,speed,t:1,settings:{}});
 let p=g.life.people.find(p=>p.node);
 Object.assign(p,{x:3,z:g.z+2.72,crossing:false});
 g.life.cars=[];g.life.parked=[];g.life.people=[p];g.patrol.path=[];
 g.step(1/60);let hit=!!p.fall,rescue=g.life.rescues.length,chase=+g.patrol.active;
 for(let i=0;i<600;i++){g.step(1/60);chase+=+g.patrol.active}
 runs.push({speed:speed*3.6,events,hit,rescue,chase,stars:g.patrol.stars})
 }
 return runs
}
