()=>{
 let n=0;
 function check(x,m){if(!x)throw Error(m);n++}
 for(const side of [-1,1]){
  const g=new Cruise(3,()=>{}),p=g.patrol;
  Object.assign(g,{x:400*side,z:-260,settings:{}});p.path=[];
  function drive(kmh,ticks){g.speed=kmh/3.6;for(let i=0;i<ticks;i++){g.t+=1/60;g.dist+=g.speed/60;g.z+=g.speed/60;p.tick(g,1/60)}}
  drive(120,180);check(!p.active,'limit');
  drive(130,89);check(!p.active,'short spike');
  drive(120,1);drive(121,89);check(!p.active,'grace reset');
  drive(121,1);check(p.active&&p.reason==='Highway speeding','trigger');
  drive(150,200);check(p.units.length===1&&p.stars===1&&p.units[0].visible,'single unit');
  p.end(g,'Escaped');drive(145,130);check(!p.active,'no duplicate');
  drive(118,3);drive(145,90);check(p.active,'rearmed');
  drive(0,185);check(!p.active,'cleared');
  g.x=352*side;g.z=-40;drive(160,120);check(!p.active,'toll approach');
  g.x=400*side;drive(152,60);g.x=371*side;drive(152,1);g.x=400*side;drive(152,60);check(!p.active,'boundary reset');
  p.beginPursuit(g,'Pedestrian collision');drive(152,50);check(p.units.length===1&&p.reason==='Pedestrian collision','combined');
 }
 return n
}
