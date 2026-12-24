()=>{
 const result=[];
 for(const [reason,amount] of [['Red light',25],['Highway speeding',15],['Pedestrian collision',40]]){
  let events=[],g=new Cruise(0,(n,s)=>{if(n==='road-ticket')events.push(s.amount)});
  Object.assign(g,{x:reason==='Highway speeding'?400:3,z:10,yaw:0,settings:{},speed:0});
  g.life.cars=[];g.life.people=[];g.life.parked=[];g.patrol.path=[];g.patrol.beginPursuit(g,reason);
  let hist=[],path=[],p=g.patrol;
  for(let i=0;i<2100&&p.active;i++){
   g.step(1/60);
   const s=p.stop;
   if(s){
    if(hist.at(-1)!==s.phase){hist.push(s.phase);path.push([s.unit.officer?.x,s.unit.officer?.z])}
    if(s.elapsed>.35){Roadside.hand(g);Roadside.hand(g)}
   }
  }
  result.push({reason,hist,path,events,active:p.active,t:g.t});
 }
 return result
}
