from fallback import *
p=page('web')
print(p.evaluate("""()=>{
const out=[];
for(const [x,z,reason] of [[3,15,'Red light'],[-6,-35,'Red light'],[400,95,'Highway speeding'],[-400,-95,'Highway speeding'],[3,-25,'Pedestrian collision']]){
 let bills=[],g=new Cruise(0,(name,d)=>{if(name==='road-ticket')bills.push(d.amount)});
 Object.assign(g,{settings:{},x,z,yaw:x<0?Math.PI:0,speed:0});g.patrol.path=[];
 if(reason==='Pedestrian collision'){
  let p=g.life.people.find(p=>p.node);
  Object.assign(p,{x:3,z:g.z+2.72,crossing:false});g.speed=12;g.stopping=true;
 }else g.patrol.beginPursuit(g,reason);
 let phases=[];
 for(let i=0;i<2400;i++){
  g.step(1/60);let s=g.patrol.stop;
  if(s&&phases.at(-1)!==s.phase)phases.push(s.phase);
  if(s&&s.elapsed>.45)Roadside.hand(g);
  if(!g.patrol.active)break;
 }
 out.push({x,z,bills,phases:phases.length,reason,active:g.patrol.active,last:phases.at(-1)});
}
return out
}"""))
b.close()
