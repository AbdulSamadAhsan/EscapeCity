()=>{
 const checks=[],ok=(v,m)=>{if(!v)throw Error(m);checks.push(m)};
 const save=JSON.stringify(localStorage);
 function car(speed=12,t=6){
  let g=new Cruise(0,()=>{});Object.assign(g,{x:3,z:67.1,speed,t,settings:{}});
  g.life.cars=[];g.life.people=[];g.life.parked=[];g.patrol.path=[];g.patrol.record(g);return g;
 }
 for(const speed of [42,45.36]){
  for(const [time,color] of [[16,'green'],[3,'amber'],[6,'red']]){
   let g=car(speed,time);
   ok(Signals.ahead(g).color===color,color+' setup '+speed);
   g.step(1/60);
   ok(g.z>67.2&&g.patrol.units.length===(color==='red'?1:0),color+' crossing '+speed);
   if(color==='red'){
    g.speed=0;
    for(let i=0;i<182;i++){g.t+=1/60;g.patrol.tick(g,1/60)}
    ok(!g.patrol.active&&g.patrol.message==='Traffic stop complete','disengage '+speed)
   }
  }
 }
 for(const x of [3,400]){
  let g=car(42);g.x=x;
  for(let i=0;i<1800;i++){g.t+=1/60;g.dist+=.7;g.z+=.7;g.patrol.tick(g,1/60)}
  ok(!g.patrol.active&&!g.patrol.stars&&g.patrol.lastOffense<0,'30s sustained speeding '+x);
  g.patrol.tick(g,1/60,true);g.patrol.tick(g,1/60,true);
  ok(g.patrol.units.length===1&&g.patrol.reason==='Red light','red at speed, single dispatch '+x);
 }
 let g=car();
 for(const cause of ['Speeding','Broken toll barrier','Pedestrian collision']){
  g.patrol.offense(g,cause);ok(!g.patrol.active&&!g.patrol.stars,cause+' no pursuit')
 }
 for(const [w,h] of [[1280,720],[890,430]]){
  const v={w,h,lane:w*.13,hor:h*.3,ground:h*.9},f=Math.min(w*.91,h*.86);
  const frame=playerChaseFrame(g,v,f,f*2/(v.lane*.715));
  ok(frame.width>v.lane*.715&&Math.abs(frame.x-w/2)<.01&&Math.abs(frame.ground-v.ground)<.01,'car projection '+w);
 }
 ok(playerVehicleBlocked({x:0,z:0,yaw:0},{x:0,z:1,yaw:0},[{x:0,z:5,yaw:0}]),'bumper collision');
 ok(document.querySelector('.release-label').textContent==='2.4.7','final label');
 ok(save===JSON.stringify(localStorage),'storage unchanged');
 return checks
}
