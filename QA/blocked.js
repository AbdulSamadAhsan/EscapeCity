()=>{
 const g=new Cruise(0,()=>{}); Object.assign(g,{settings:{policeMode:true},living:LivingCity.read({}),x:3,z:10,yaw:0,speed:0,dist:50,tx:{pos:'P'}});
 const p=g.patrol;p.path=[];g.life.parked=[];g.life.cars=[{x:3,z:0,yaw:0,speed:0,car:0}];
 for(let i=0;i<=50;i++)p.path.push({x:3,z:i-40,d:i,yaw:0,lower:g.lower});
 Precinct.tick(g,0);p.beginPursuit(g,'Red light');
 for(let i=0;i<1500&&(!p.stop||p.stop.phase==='approach');i++){g.t+=1/60;p.tick(g,1/60)}
 const res={phase:p.stop?.phase,wait:p.stopTime,distance:10-p.units[0]?.z};
 if(res.phase!=="window")throw Error("Officer never arrived");
 for(let i=0;i<2200&&p.active;i++){g.t+=1/60;p.tick(g,1/60);if(p.stop?.elapsed>.45)Roadside.hand(g)}
 if(p.active||!g.duty.depart)throw Error("Incomplete stop");
 for(let i=0;i<1100;i++){g.t+=1/60;Precinct.tick(g,1/60)}
 if(!g.duty.depart)throw Error("Disappeared");
 g.z+=100;Precinct.tick(g,0);if(g.duty.depart)throw Error("Not released");
 return {...res,parked:true,released:true};
}
