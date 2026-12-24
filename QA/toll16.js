()=>{
 let n=0;
 const ok=(v,m)=>{if(!v)throw Error(m);n++};
 for(let side of [-1,1])for(let z of [-252,0,252]){
  const ev=[],g=new Cruise(0,(name,data)=>ev.push([name,data]));
  Object.assign(g,{x:352*side,z:z-side*4,yaw:side*Math.PI/2,cam:side*Math.PI/2,speed:0,settings:{policeMode:true}});
  g.life.people=[];g.life.cars=[];g.life.parked=[];g.patrol.path=[];
  const advance=t=>{for(let i=0;i<t;i++)g.step(1/60)};
  advance(3);let a=g.tollGate;
  ok(a?.officer&&!a.open,'officer at gate '+side+' '+z);
  ok(a.lamp==='red'&&a.segments===0,'red');ok(g.payToll()&&!g.payToll(),'avoid duplicate');
  advance(60);ok(a.checking&&a.officer.inspecting&&!a.open&&!ev.length,'wait');
  g.x=340*side;advance(1);ok(!a.checking&&!a.owner&&!ev.length,'abandon');
  g.x=352*side;advance(2);ok(g.payToll(),'retry');
  advance(1801);ok(a.lamp==='amber'&&a.segments===3,'checking');ok(new StreetBatch().build(g).every(Number.isFinite),'valid mesh');advance(1798);ok(a.checking&&a.officer.inspecting&&!a.open&&!ev.some(v=>v[0]==='toll'),'closed until 60');advance(1);ok(a.lamp==="amber"&&a.paid&&!a.checking&&a.open<.1,'approval');
  advance(45);ok(a.lamp==="green"&&a.segments===6&&a.officer.go&&a.open===1&&!g.payToll(),'clear');
  ok(ev.filter(v=>v[0]==='toll'&&v[1]===5).length===1,'one payment');
  g.gas=true;advance(95);ok(Math.abs(g.x)>359&&!g.patrol.active,'safe passage '+g.x);
  g.gas=false;g.x=341*side;g.speed=0;advance(60);g.gas=true;g.speed=42;advance(35);
  ok(ev.some(v=>v[0]==='barrier')&&!g.patrol.active,'barrier no chase');
  const arm=new TollArm(side,z,true),npc={x:352*side,z:z-side*4,speed:0,axis:1,sign:side};
  for(let i=0;i<120;i++)arm.update(g,[npc],1/60);
  ok(arm.owner===npc&&arm.open===1,'npc');
  const exit=new TollArm(side,z,false);
  Object.assign(g,{x:361*side,z:z+side*4,speed:0});
  for(let i=0;i<60;i++)exit.update(g,[],1/60);
  ok(exit.paid&&exit.open===1,'free exit')
 }
 return n
}
