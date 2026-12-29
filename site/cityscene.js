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
  if(!a?.enabled&&!g.settings?.traffic22)return;
  if(a.enabled&&near(g,0,36,80))add({x:0,z:36,yaw:0},b.mesh('school-bump',box=>{
   for(let j=-9;j<10;j++)box(j,.025,0,.99,.09,1.04,j%2?yellow:ink,.87);
  }));
  if(a.enabled&&near(g,0,-48,100)){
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
  // Scenery-only station upgrade. CityLife owns train timing, crossing
  // safety, traffic slowing and collision logic; none is modified here.
  if(near(g,106,546,132)){
   const closed=a.rail>0,flash=Math.floor(g.t*3.5)%2;
   const detailed=g.settings?.quality!=='low';
   add({x:106,z:546,yaw:0},b.mesh('rail-crossing-station-'+closed+'-'+flash,box=>{
    box(0,-.025,4,4.05,.09,104,0x45515c);
    for(let z=-45;z<57;z+=1.8){
     box(0,.015,z,3.2,.13,.3,0x785847);
     if(z%5<1.8)box(0,.15,z,3.2,.035,.08,0x97735b);
    }
    for(const s of [-1,1]){
     box(s*.82,.15,4,.12,.105,104,0xc5d1dc);
     box(s*5.5,0,s*10,.54,2.2,.54,0x18243a);
     box(s*5.5,2.21,s*10,.56,.44,.56,closed?0xf14543:0x42eb85);
     // Original animated crossing arms, unchanged.
     for(let i=0;i<10;i++)box(s*5.5,closed?1.1:1.1+i*.57,s*(closed?9.5-i:10),.18,closed?.22:.58,closed?1:.2,i%2?0xf2f6ec:0xf14543);
     box(s*5.5,2.78,s*10,.12,1.12,.12,0x263448);
     for(const k of [-1,1])box(s*5.5,3.23,s*10+k*.26,.3,.28,.15,closed&&flash?0xff493e:0x551d28);
     box(s*5.5,3.76,s*10,.12,.14,1.56,0xf2f6ec);
     box(s*5.5,3.76,s*10,.12,1.55,.14,0xf2f6ec);
     box(s*5.5,4.63,s*10,.4,.28,.38,0x1c2a3c);
     for(let i=0;i<5;i++)box(s*(3.5+i*.8),.035,s*10,.56,.038,.17,i%2?0xf2f6ec:0xffc445);
    }
   }));

   // A cached station mesh avoids regenerating geometry every frame.
   add({x:106,z:546,yaw:0},b.mesh('island-central-station-'+(detailed?'full':'lite'),box=>{
    const roof=0x1e4356,frame=0x314858,concrete=0x8e9ba3;
    for(const s of [-1,1]){
     const x=s*7.7;
     box(x,0,28,6.8,.68,39,concrete);
     box(s*4.34,.68,28,.36,.035,38,0xffd34c);
     box(s*10.85,.68,28,.22,1.05,39,0x617783);
     for(let z=10;z<47;z+=1.7)box(s*4.76,.72,z,.13,.045,.21,0xffdf83);
     box(x,4.13,29,6.8,.32,31,roof);
     box(x,4.43,29,7,.19,31,0x547385);
     for(const z of [16,29,42]){
      box(s*9.8,.68,z,.28,3.48,.28,frame);
      box(x,4.05,z,6.6,.16,.16,0xc2d1cf);
      box(s*6.4,4.04,z,.31,.12,2.2,0xffe6a2);
      box(s*10.05,4.52,z,.3,.21,.57,0xffe8af);
     }
     for(const z of [20,39]){
      box(s*8.1,.75,z,1.65,.16,2.15,0x785d47);
      box(s*8.85,.91,z,.2,1.12,2.15,0x5c473a);
      for(const k of [-.75,.75])box(s*8.1,.68,z+k,.18,.65,.18,frame);
     }
     box(s*9.68,.72,34,.8,.92,.75,0x186577);
     box(s*9.68,1.6,34,.87,.1,.8,0xffcf5a);
     box(s*10.15,.83,35.7,.38,2.6,.32,frame);
     box(s*10.15,2.5,35.7,.62,.78,1.35,0x087f87);
    }
    // Entrance, ticket hall and platform-facing glass doors.
    box(20,0,29,11.5,5.55,19,0xb6c5c8);
    box(20,5.54,29,12.1,.4,19.8,roof);
    box(20,5.92,29,11.9,.17,19.6,0x527887);
    for(const z of [22,27,32,37]){
     box(14.16,.86,z,.13,2.95,2.75,0x245977);
     box(14.02,.86,z+1.35,.16,3,.12,0xd9e5e4);
    }
    box(14.1,.55,29,.19,3.3,2.15,0x102d42);
    box(14.01,1.02,29,.13,2.25,1.75,0x367b90);
    box(14.02,4.04,29,.15,1.4,9.6,0x125264);
    const glyph={
     I:['111','010','010','010','111'],S:['111','100','111','001','111'],
     L:['100','100','100','100','111'],A:['010','101','111','101','101'],
     N:['101','111','111','111','101'],D:['110','101','101','101','110'],
     C:['111','100','100','100','111'],E:['111','100','111','100','111'],
     T:['111','010','010','010','010'],R:['110','101','110','101','101']
    };
    for(const [word,base] of [['ISLAND',4.82],['CENTRAL',4.14]]){
     const size=.115,step=size*4,width=(word.length*4-1)*size;
     for(let j=0;j<word.length;j++)for(let r=0;r<5;r++)for(let c=0;c<3;c++){
      if(glyph[word[j]][r][c]==='1')box(13.92,base+(4-r)*size,29-width/2+j*step+c*size,.07,size*.9,size*.9,0xfaf4d3);
     }
    }
    if(detailed){
     // Over-track bridge and stairs for safe platform access.
     box(0,6.25,43,26,.43,2.55,0x718898);
     for(const s of [-1,1]){
      box(0,6.68,43+s*.95,25,1.02,.16,0x477386);
      box(s*12.3,.7,43,.48,5.6,.47,frame);
      for(let i=0;i<9;i++){
       box(s*(11.5+i*.65),.7+i*.62,43,1.12,.15,2.2,concrete);
       box(s*(11.5+i*.65),.87+i*.62,44.2,.11,.85,.11,roof);
      }
      for(const z of [10.4,48.5]){
       box(s*10.5,.68,z,.2,3.8,.2,frame);
       box(s*10.5,4.34,z,1.1,.14,.35,0xffe1a8);
      }
     }
     box(20,2.8,18.3,10,.2,3,0x507e8b);
     for(const x of [16.5,23.5])box(x,0,18.3,.23,2.8,.23,frame);
    }
   }));

   // Waiting passengers remain behind platform edges, not on the rails.
   if(a.enabled)for(const [sx,z,tint] of [[-7.4,19,0],[-8.6,35,3],[7.6,24,2],[8.8,38,4]]){
    const p={x:106+sx,z:546+z,yaw:sx<0?Math.PI/2:-Math.PI/2,tint,stride:0,idle:true,traffic:true};
    if(range(p)<8500)add(p,b.human(p,false));
   }

   // Existing train motion and two-coach count retained; richer coach mesh.
   if(a.rail>2&&a.rail<15)for(let n=0;n<2;n++){
    const z=trainZ(a.rail)-n*12.5;
    if(z<506||z>585)continue;
    add({x:106,z,yaw:0},b.mesh('commuter-station-v1',box=>{
     const ivory=0xf1f1de,navy=0x1d405b,glass=0x34627c,red=0xcf393c;
     box(0,.42,0,2.74,2.9,12.1,ivory);
     box(0,1.58,0,2.8,.28,12.2,red);
     box(0,3.34,0,2.5,.22,11.7,0x708594);
     box(0,.36,0,2.78,.24,12.16,navy);
     for(const s of [-1,1]){
      for(const wheelZ of [-3.75,3.75]){
       box(s*1.19,.02,wheelZ,.36,.68,1.1,navy);
       box(s*1.34,.2,wheelZ,.13,.44,.46,0x687583);
      }
      for(let i=-5;i<=5;i+=2){
       box(s*1.4,1.98,i,.08,.86,1.45,glass);
       box(s*1.45,2.84,i,.06,.11,1.44,0xcbd9d6);
      }
      for(const door of [-2.85,2.85]){
       box(s*1.425,.53,door,.09,2.5,1.22,0xced9d6);
       box(s*1.48,1.65,door,.09,1.1,.89,glass);
      }
      box(s*1.42,.6,0,.08,.2,10.7,0xd5b362);
     }
     for(const front of [-1,1]){
      box(0,1.7,front*6.1,2.3,1.05,.11,glass);
      box(0,.95,front*6.12,2.34,.24,.12,red);
      for(const s of [-1,1]){
       box(s*.97,.85,front*6.2,.33,.24,.1,0xffeeac);
       box(s*.97,.56,front*6.22,.22,.1,.1,red);
      }
      box(0,.28,front*6.17,1.15,.24,.18,navy);
     }
    }));
   }
  }
  if(!a.enabled)return;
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
  const a=g.cityLife;if(!a?.enabled&&!g.settings?.traffic22)return;
  c.save();c.fillStyle='#ffcb57';
  if(a.enabled&&visible(0,36))c.fillRect(-10,35.6,20,.8);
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
