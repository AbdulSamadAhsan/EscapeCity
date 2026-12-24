// Free Roam street furniture and local actors. No changes to map coordinates.
const CityScene=(()=>{
 const near=(g,x,z,r)=>Math.hypot(g.x-x,g.z-z)<r;
 const ink=0x18243a,white=0xf2f6ec,glass=0x24506d,red=0xf14543,yellow=0xffce44;
 const trainZ=t=>505+6.5*(t-2);
 function draw(b,g,add,range){
  const a=g.cityLife;
  for(const p of CityLife.sites){
   if(range(p)>10000||p.id==='railstop')continue;
   const side=p.x>40?-1:Math.sign(p.x);
   const x=p.x+side*5.8;
   add({x,z:p.z,yaw:-side*Math.PI/2},b.mesh('site'+p.id,(box)=>{
    box(0,0,-.55,5.2,3.45,2.2,ink);
    box(0,3.3,-.1,5.55,.38,3.5,p.color);
    box(0,.1,.59,4.8,2.82,.13,glass);
    for(const s of [-1,1]){
     box(s*.81,0,.74,.09,2.8,.08,white);
     box(s*1.58,.9,.71,1.37,1.4,.1,0xffce98);
    }
    box(0,2.75,.9,4.9,.45,.35,p.color);
    if(p.id==='precinct'||p.id==='firehall'){
     box(0,3.55,.85,.95,.87,.12,p.color,.65);
     box(0,3.88,.93,.59,.13,.05,white);box(0,3.73,.94,.13,.43,.05,white);
    }
   }));
  }
  if(!a?.enabled)return;
  if(near(g,0,36,80))add({x:0,z:36,yaw:0},b.mesh('school-bump',box=>{
   for(let j=-9;j<10;j++)box(j,.025,0,.99,.09,1.04,j%2?yellow:ink,.87);
  }));
  if(near(g,0,-48,100)){
   add({x:0,z:-48,yaw:0},b.mesh('walkway',box=>{
    box(0,5.65,0,29,.36,2.25,0x6e819d);
    for(const s of [-1,1]){
     box(14*s,0,0,.49,5.7,1.83,ink);
     box(0,6.88,s*1.03,29,.12,.12,yellow);
     for(let i=-14;i<=14;i+=2)box(i,6,s*1.03,.08,.94,.09,ink);
     for(let i=0;i<30;i++)box(13.45*s,0,s*(1.25+i*.31),1.88,6-i*.2,.32,0x748ba4);
    }
   }));
   for(let i=0;i<3;i++){
    const n=(g.t*1.5+i*23)%92,q=n<46?n:92-n,x=Math.max(-13.45,Math.min(13.45,q-23));
    const z=-48+Math.sign(x)*Math.max(0,Math.abs(q-23)-13.45);
    const p={x,z,lift:Math.max(.05,6-Math.max(0,Math.abs(q-23)-13.45)*.627),yaw:(Math.abs(x)<13.45?Math.PI/2:0)+(n>=46?Math.PI:0),tint:i,stride:n*4};
    add(p,b.human(p,false));
   }
  }
  if(near(g,106,546,120)){
   const closed=a.rail>0;
   add({x:106,z:546,yaw:0},b.mesh('rails'+closed,box=>{
    for(let i=-35;i<40;i+=2)box(0,.022,i,3,.03,.28,0x80564a);
    for(const s of [-1,1]){
     box(s*.82,.054,1,.105,.046,77,0xa1aabc);
     box(s*5.5,0,s*10,.54,2.2,.54,ink);
     box(s*5.5,2.21,s*10,.56,.44,.56,closed?red:0x42eb85);
     for(let i=0;i<10;i++)box(s*5.5,closed?1.1:1.1+i*.57,s*(closed?9.5-i:10),.18,closed?.22:.58,closed?1:.2,i%2?white:red);
    }
   }));
   if(a.rail>2&&a.rail<15)for(let n=0;n<2;n++){
    const z=trainZ(a.rail)-n*12.5;
    if(z<506||z>585)continue;
    add({x:106,z,yaw:0},b.mesh('commuter',box=>{
     box(0,.28,0,2.65,2.9,12,white);box(0,1.48,0,2.7,.25,12.06,red);
     box(0,1.85,6.03,2.37,1,.1,glass);
     for(const s of [-1,1])for(let i=-5;i<=5;i+=2){
      box(1.33*s,1.83,i,.12,1,1.61,glass);
      box(.85*s,.08,i,.26,.5,.69,ink);
     }
    }));
   }
  }
  if(a.fire&&a.fireUnit){
   const v=a.fireUnit;
   if(range(v)<16000)add(v,b.mesh('firetruck'+(Math.floor(g.t*4)%2),box=>{
    box(0,.44,0,2.32,1.93,5.6,red);box(0,.85,0,2.38,.19,5.62,white);
    box(0,1.57,2.79,2.18,.7,.09,glass);
    for(const s of [-1,1]){
     box(s*.56,2.37,1.88,.85,.23,.4,Math.sin(g.t*12)*s>0?white:red);
     box(s*.68,2.53,-.6,.11,.14,4.55,white);
     for(const j of [-1.76,1.76])box(1.03*s,.08,j,.45,.78,.86,ink);
    }
    for(let j=-2.65;j<1.6;j+=.4)box(0,2.55,j,1.38,.09,.075,white);
   }));
   if(a.fire<23&&near(g,71,-42,105)){
    const t=Math.floor(g.t*5)%4;
    add({x:71,z:-42,yaw:0},b.mesh('call'+t,box=>{
     box(0,0,0,1.35,.93,1.2,ink);
     for(let i=0;i<5;i++)box(i*.28-.55,.85,.13*(i%2),.54,1.1+(t+i)%4*.57,.47,i%2?yellow:0xff5d24,.16);
    }));
    if(a.fire>11.2){
     const p={x:73.7,z:-41,yaw:-2,tint:6,stride:0,idle:true,traffic:true,repairing:true};
     add(p,b.human(p));
     add(p,b.mesh('hose'+t,box=>{for(let j=0;j<15;j++)box(0,1+.47*Math.sin(j*.18),.5+.16*j,.08,.085,.16,0xb0faff)}));
    }
   }
  }
  if(near(g,20,-17,65)){
   const n=g.t*.4;
   add({x:22+Math.cos(n)*5,z:-17+Math.sin(n)*5,yaw:-n},b.mesh('park-dog'+Math.floor(g.t*6)%2,box=>{
    box(0,.29,0,.29,.31,.7,0xc88042);box(0,.48,.35,.32,.33,.31,0xecbb83);
    for(const s of [-1,1]){
     box(.13*s,.67,.35,.09,.24,.13,0x623a2c);
     for(const k of [-1,1])box(.105*s,0,k*.23+s*Math.sign(Math.sin(g.t*6))*.06,.085,.31,.09,0xa3623c);
    }
   }));
  }
  if(!g.settings?.reducedMotion&&g.settings?.quality!=='low')for(let j=0;j<4;j++){
   const t=g.t*.23+j*.16;
   add({x:34*Math.cos(t),z:32*Math.sin(t),lift:12+j*.45,yaw:-t},b.mesh('pigeon'+Math.floor(t*24)%2,box=>{
    box(0,0,0,.16,.16,.4,ink);
    for(const s of [-1,1])box(s*.24,Math.sin(t*24)>0?.1:0,0,.38,.056,.16,ink);
   }));
  }
 }
 function vehicle(b,g,v){
  if(!g.cityLife?.enabled||v.service||v.flagged||v.bodyType!=='car'||v.highway||v.loop)return;
  const type=v.route%20;
  if(type===0)return b.auto({...v,car:4,flash:0,pulse:false},false);
  if(type>4)return;
  return b.mesh('city-vehicle'+type,box=>{
   const wheel=(x,z,r)=>{for(let i=0;i<12;i++)box(x,r+.02+Math.cos(i*Math.PI/6)*r,z+r*Math.sin(i*Math.PI/6),.11,.14,.14,ink)};
   if(type===4){
    box(0,.4,1.13,1.94,1.9,1.6,0x358caa);box(0,1.52,1.92,1.73,.6,.08,glass);
    box(0,.42,-.82,1.98,2.09,2.35,0xd6dabf);
    for(const s of [-1,1])for(const k of [-1,1])wheel(s*.93,k*1.31,.35);
    return;
   }
   for(const s of [-1,1])wheel(0,.8*s,type===2?.34:.28);
   box(0,.5,0,.13,.1,1.61,ink);box(0,.45,.7,.07,.69,.11,ink);
   box(0,1.09,.7,.64,.06,.06,ink);box(0,.74,-.2,.28,.08,.47,ink);
   if(type!==2)box(0,.32,.11,.47,.49,.9,type===3?yellow:0xe95239);
   box(0,.85,-.12,.4,.65,.37,0x34518d);box(0,1.5,-.05,.28,.28,.29,type===1?red:0xcd884e);
   for(const s of [-1,1]){
    box(s*.22,1.16,.31,.11,.13,.74,0x34518d);
    box(s*.16,.35,.13,.13,.55,.24,ink);
    if(type===3){
     wheel(s*.58,-.78,.31);box(.65*s,.52,-.43,.08,1.32,1.3,0x19a575);
    }
   }
   if(type===3){box(0,1.83,-.06,1.44,.16,1.94,yellow);box(0,.34,-1.07,1.37,1.48,.16,0x16836d)}
  });
 }
 function map(c,g,visible){
  const a=g.cityLife;if(!a?.enabled)return;
  c.save();c.fillStyle='#ffcb57';
  if(visible(0,36))c.fillRect(-10,35.6,20,.8);
  if(visible(106,546)){
   c.fillStyle='#738691';c.fillRect(105,508,2,74);
   if(a.rail){c.fillStyle='#ff4d4d';c.fillRect(100,535,1,22);c.fillRect(111,535,1,22);if(a.rail>2)c.fillRect(104.5,trainZ(a.rail)-18,3,24)}
  }
  if(a.fireUnit){c.fillStyle='#ff4f41';c.fillRect(a.fireUnit.x-1,a.fireUnit.z-2.5,2,5)}
  c.restore();
 }
 function effects(view,g){
  const a=g.cityLife;if(!a)return;
  const {c,w,h}=view;
  if(view.cockpit&&a.window<1){
   c.save();c.fillStyle='#89daf323';
   for(const s of [0,.95])c.fillRect(w*s,h*(.12+.6*a.window),w*.05,h*.6*(1-a.window));
   c.restore();
  }
  if(!view.cityMesh||view.cockpit||!g.seated||g.settings?.reducedMotion||!g.settings?.rain||g.speed<7||g.living?.weatherFX===false)return;
  c.save();c.fillStyle='#cff5ff77';
  const u=view.playerFrame?.width||view.lane*.715,y=view.playerFrame?.ground||view.ground;
  for(const s of [-1,1])for(let i=0;i<13;i++){
   const f=(g.t*2.9+i*.314)%1;
   c.fillRect(w*.5+s*u*(.42+.22*f),y-u*.1*Math.sin(f*Math.PI),1+3*f,2+2*f);
  }
  c.restore();
 }
 return {draw,vehicle,map,effects};
})();
