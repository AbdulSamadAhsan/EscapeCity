()=>{
 let n=0;
 const check=(condition,msg)=>{if(!condition)throw Error(msg);n++};
 for(const side of [-1,1])for(const z of [-252,0,252]){
  let bills=0;const g=new Cruise(0,k=>{if(k==='toll')bills++});
  Object.assign(g,{x:352*side,z:z-side*4,yaw:side*Math.PI/2,speed:0,settings:{timeOfDay:'night'}});
  g.life.parked=[];g.life.cars=[];g.life.people=[];
  const a=g.life.gates.find(t=>t.side===side&&t.z===z&&t.entry),p=a.officer;
  const home=[p.x,p.z],step=(frames,cars=[])=>{for(let k=0;k<frames;k++)a.update(g,cars,1/60)};
  step(1);check(a.showPass(g),'pass');
  step(300);check(Math.hypot(p.x-g.x,p.z-g.z)<2&&!insideVehicle(g,p.x,p.z,.3),'at window');
  step(420);check(p.scan&&new StreetBatch().build(g).every(Number.isFinite),'scan');
  g.x=340*side;step(300);check(!a.owner&&!p.scan&&Math.hypot(p.x-home[0],p.z-home[1])<.03&&!bills,'reset');
  g.x=352*side;g.bodyType='bus';step(1);check(a.showPass(g),'retry');step(3599);
  check(!a.paid&&p.idle&&Math.hypot(p.x-home[0],p.z-home[1])<.03,'returned');
  step(46);g.x=360*side;step(3);check(bills===1&&a.open===1&&a.owner===g,'rear clearance');
  const car={x:352*side,z:z-side*4,speed:0,axis:1,sign:side};
  g.x=365*side;step(25,[car]);check(!a.owner&&a.open<1&&a.open>0,'closing');
  step(20,[car]);check(a.open===0&&!a.paid,'closed');
  step(110,[car]);check(a.owner===car&&a.open===1&&bills===1,'next driver');
 }
 return n
}
