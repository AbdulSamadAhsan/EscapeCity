// Free Roam lighting and rain. Use simulation time so pausing freezes the effects.
(() => {
 'use strict';
 const night=g=>g.settings?.timeOfDay==='night';
 const wet=g=>g.environment!=='tunnel'&&(g.climate?.wet??(g.settings?.rain?.48:0));
 const lights=g=>g.headlights??night(g);
 const grip=g=>g.living?.wetPhysics===false?1:!g.world||g.world.sky==='Manual'?wet(g)?.92:1:1-.27*Math.pow(Math.max(0,Math.min(1,wet(g)||0)),1.7);
 function tick(g){
  if(g.headlights===undefined)g.headlights=night(g);
 }

 // Install the lighting pass before the existing police and medical reflections.
 // conditions = night, wet, headlights, high detail. beam = position + heading.
 const lighting=`
    float dark=conditions.x, rain=conditions.y;
    color=mix(color,color*vec3(.87,.91,.97),cityMood.x*.42);
    if(cityMood.y>0.&&kind<-.5&&max(abs(p.x),abs(p.y))<347.){
      vec2 cell=abs(mod(p+42.,84.)-42.);
      float lane=min(cell.x,cell.y),along=max(cell.x,cell.y);
      if(lane>.42&&lane<10.&&abs(lane-5.2)>.2&&along>17.){
       float grit=fract(sin(dot(floor(p*15.),vec2(17.23,47.12)))*13973.1);
       color=mix(color,vec3(.17,.19,.21)+grit*.035,.33);
       float crack=abs(mod(p.x*.81+p.y*.33+sin(p.y*1.45)*.22,21.)-10.5);
       color*=1.-.20*(1.-smoothstep(.025,.08,crack));
      }
    }
    if(dark>0.){
     float bright=max(max(color.r,color.g),color.b);
     float lit=smoothstep(.74,.98,bright);
     vec3 shade=kind>2.5?vec3(.70,.76,.89):vec3(.40,.48,.69);
     if(kind>.5&&kind<2.5&&color.r>.66&&color.g>.57)lit=1.;
     color=mix(color,mix(shade*color,color,lit*.85),dark);
    }
    if(kind<-.5||kind>3.5&&kind<4.5){
     if(rain>0.){
      float slick=.55;
      if(conditions.w>0.&&dist<38.){
       float ripple=sin(p.x*2.56+sin(p.y*3.24))*sin(p.y*4.17+p.x*.73);
       slick+=.23*ripple*(1.-smoothstep(9.,38.,dist));
       vec2 tail=p-beam.xy;
       float behind=-dot(tail,beam.zw), offset=abs(dot(tail,vec2(beam.w,-beam.z)));
       float streak=(1.-smoothstep(.02,.32,abs(offset-.73)))*(1.-smoothstep(.3,2.,abs(behind-1.4)));
       color+=vec3(.25,.022,.028)*streak*(.5+.3*ripple);
      }
      vec3 sky=mix(vec3(.59,.48,.61),vec3(.27,.40,.67),dark);
      color=mix(color*.84,sky,slick*(.08+.23*smoothstep(3.,38.,dist)));
     }
     if(dark>0.&&dist<128.&&max(abs(p.x),abs(p.y))<349.){
      vec2 block=floor((p+42.)/84.);
      vec2 local=p-block*84.;
      if(dot(block,block)>.1&&dot(block,block)!=4.){
       vec2 d=local-sign(local.y)*vec2(11.,16.);
       float patchLight=1.-smoothstep(0.,105.,dot(d,d));
       color+=vec3(.26,.175,.085)*patchLight;
       if(rain>0.&&conditions.w>0.){
        float reflectLine=abs(dot(d,vec2(camera.w,-camera.z)));
        color+=vec3(.28,.18,.065)*(1.-smoothstep(.12,1.7,reflectLine))*patchLight;
       }
      }
     }
    }
    if(conditions.z>0.&&dist<54.){
     vec2 delta=p-beam.xy;
     float forward=max(0.,dot(delta,beam.zw));
     float across=abs(dot(delta,vec2(beam.w,-beam.z)));
     float cone=1.-smoothstep(.48+.12*forward,1.18+.27*forward,across);
     float range=smoothstep(.35,2.5,forward)*(1.-smoothstep(8.,conditions.z>1.5?52.:32.,forward));
     float aim=1.-smoothstep(1.4,3.1,world.y);
     color+=vec3(.42,.42,.33)*cone*range*aim;
    }
    `;
 function shader(src){
  return src.replace('uniform float clock;','uniform float clock; uniform vec4 conditions,beam; uniform vec2 cityMood;')
   .replace('if(patrolLight.w!=0.)',lighting+'if(patrolLight.w!=0.)')
   .replace('vec3(.99,.54,.52),haze*.94',
    'mix(mix(vec3(.99,.54,.52),vec3(.13,.18,.33),dark),vec3(.43,.54,.68),rain*.35),min(.98,haze*.94+rain*.14*smoothstep(6.,96.,dist))');
 }
 function uniforms(mesh,g){
  const {gl,program}=mesh;
  const loc=mesh.weatherLocations??={
   conditions:gl.getUniformLocation(program,'conditions'),beam:gl.getUniformLocation(program,'beam'),mood:gl.getUniformLocation(program,'cityMood')
  };
  const v=g.parkedPlayer||g;
  gl.uniform4f(loc.conditions,g.darkness??+night(g),g.living?.weatherFX===false?0:+wet(g),(lights(v)?(v.highBeam?2:1):0),+(g.settings?.quality!=='low'&&g.living?.reflections!==false));
  gl.uniform4f(loc.beam,v.x,v.z,Math.sin(v.yaw),Math.cos(v.yaw));
  gl.uniform2f(loc.mood,g.living?.weatherFX===false?0:g.climate?.cloud||0,+(g.living?.buildings!==false&&g.settings?.quality!=='low'));
 }

 function pool(c,x,z,r,color){
  const glow=c.createRadialGradient(x,z,0,x,z,r);
  glow.addColorStop(0,color);glow.addColorStop(1,'rgba(255,189,110,0)');
  c.fillStyle=glow;c.fillRect(x-r,z-r,r*2,r*2);
 }
 function headlamps(c,v,driver){
  const front=v.bodyType==='bus'?3.7:v.bodyType==='van'?2.6:2.1;
  const distance=driver?25:13;
  c.save();c.translate(v.x,v.z);c.rotate(-v.yaw);c.translate(0,front);
  const light=c.createLinearGradient(0,0,0,distance);
  light.addColorStop(0,driver?'#ffffd879':'#fff1c842');
  light.addColorStop(.55,driver?'#fff2ba34':'#fff1c818');
  light.addColorStop(1,'#f5f8ff00');
  for(let s=-1;s<=1;s+=2){
   c.fillStyle=light;c.beginPath();c.moveTo(s*.48,0);c.lineTo(s*.94,0);
   c.lineTo(s*distance*.27,distance);c.lineTo(-s*distance*.095,distance);c.closePath();c.fill();
  }
  c.restore();
 }
 function overhead(c,g,visible,scale){
  const dark=g.darkness??night(g),rain=g.living?.weatherFX===false?0:wet(g),v=g.parkedPlayer||g;
  if(!dark&&!rain&&!lights(v)&&!v.indicator)return;
  c.save();
  if(dark||rain){
   c.globalAlpha=dark||Math.min(1,rain*1.5);
   c.fillStyle=dark?(rain?'#07143688':'#05113b75'):'#24476245';
   c.fillRect(-900,-900,1800,1800);c.globalAlpha=1;
  }
  if(dark){
   for(let x=-336;x<=336;x+=84)for(let z=-336;z<=336;z+=84){
    if(!visible(x,z,34)||(x===0&&z===0)||(x*x+z*z===168*168))continue;
    for(let s=-1;s<=1;s+=2){
     const u=x+s*11,w=z+s*16;
     if(Math.abs(w)>349)continue;
     pool(c,u,w,11,rain?'#ffd4838f':'#ffca776a');
     c.fillStyle='#ffe9b1';c.fillRect(u-.26,w-.18,.52,.36);
    }
   }
  }
  if((dark||rain)&&g.settings?.quality!=='low'&&g.living?.reflections!==false){
   for(const car of g.life.cars)if(visible(car.x,car.z,16)&&car.headlights!==false)headlamps(c,car,false);
  }
  if(lights(v))headlamps(c,v,true);
  if(v.indicator){
   const x=(v.bodyType==='bus'?1.1:.91),z=v.bodyType==='bus'?3.1:v.bodyType==='van'?2.1:1.8;
   c.translate(v.x,v.z);c.rotate(-v.yaw);
   for(let side=-1;side<=1;side+=2)if(v.indicator===2||v.indicator===side)
    for(let s=-1;s<=1;s+=2)pool(c,side*x,s*z,Math.max(1.4,12/scale),'#ffb015f2');
  }
  c.restore();
 }

 // Two depth layers of deterministic drops, batched in two strokes.
 function wipe(g){
  if(g.environment==='tunnel'||g.settings.reducedMotion)return 0;
  if(g.settings.dashboard){
   if(g.settings.wipers===3)return 0;
   if(g.settings.wipers===1)return 3;
   if(g.settings.wipers===2)return 8;
  }
  return !g.settings.rain?0:g.weatherKind==='Storm'?8:g.weatherKind==='Heavy rain'?6:3;
 }
 function finish(view,g){
  if(g.living?.weatherFX===false||!wet(g)||(g.climate&&g.climate.rain<.04))return;
  const {c,w,h,ground,hor}=view;
  const moving=!g.settings?.reducedMotion,detail=g.settings?.effects!==false&&g.settings?.quality!=='low';
  const speed=Math.min(1,Math.abs(g.speed||0)/40),time=moving?g.t:0;
  c.save();
  if(view.cityMesh){
   const mist=c.createLinearGradient(0,0,0,hor*1.45);
   mist.addColorStop(0,night(g)?'#0c1d42a1':'#345171b0');
   mist.addColorStop(.7,night(g)?'#506d9033':'#586f875f');
   mist.addColorStop(1,'#89a4b900');c.fillStyle=mist;c.fillRect(0,0,w,hor*1.45);
  }
  if(g.settings?.effects!==false){
   const heavy=g.weatherKind==='Storm'||g.weatherKind==='Heavy rain';
   const count=Math.ceil((detail?Math.min(84,Math.max(32,Math.floor(w*h/12500))):17)*(heavy?2:1)*Math.max(.15,g.climate?.rain||.48));
   const sweep=view.cockpit&&moving?(g.settings.dashboard?wipe(g):g.weatherKind==='Storm'?8:g.weatherKind==='Heavy rain'?6:3):0;
   const angle=sweep?.09+1.04*(1-Math.cos(g.t*sweep)):0;
   for(let layer=0;layer<2;layer++){
    c.lineWidth=layer?.96:.68;c.strokeStyle=layer?'#deefff54':'#b6daff45';c.beginPath();
    for(let i=1;i<=count;i++){
     const k=i+layer*107;
     const x=((k*.61803399+time*.048)%1)*(w+12)-6;
     const y=((k*k*.381012+time*(.83+layer*.73+speed*.25+(k%11)*.03))%1)*(h+28)-14;
     if(sweep){
      const dx=x-w*(x<w*.44?.4:.84),dy=y-h*.82;
      if(Math.hypot(dx,dy)<Math.min(h*.55,w*.39)&&Math.abs(Math.atan2(-dy,-dx)-angle)<.48)continue;
     }
     const len=(moving?1:.5)*(4+5*layer+k%6);
     c.moveTo(x,y);c.lineTo(x+len*(.16+speed*.35*(x/w-.5)),y+len);
    }
    c.stroke();
   }
   if(detail&&moving&&view.cityMesh&&!view.cockpit&&g.seated&&speed>.2){
    const width=view.lane*.715;
    c.strokeStyle='#c4e8ff67';c.lineWidth=1.2;c.beginPath();
    for(let side=-1;side<=1;side+=2)for(let i=0;i<17;i++){
     const d=(time*2.5+i*.32)%1;
     const x=view.px+width*side*(.37+d*(.1+i%6*.02));
     const y=ground+width*d*speed*(.24+.12*Math.sin(i));
     c.moveTo(x,y);c.lineTo(x+side*2,y+4);
    }
    c.stroke();
   }
  }
  c.restore();
 }
 globalThis.CityWeather=Object.freeze({wipe,tick,grip,shader,uniforms,overhead,finish});
})();

;
globalThis.Cockpit=(()=>{
 function draw(view,g){
  const {w,h,c}=view;
  c.save();
  const r=Math.min(w*.25,h*.225),y=h*.82;
  const speed=CityWeather.wipe(g);
  const grime=g.settings.dashboard&&g.cluster?.record.dirt;
  if(grime>.02&&g.settings.effects!==false){
   c.fillStyle='rgba(166,130,80,'+grime*.34+')';
   for(let i=0;i<24;i++){
    const x=(i*41%97)/100;
    c.fillRect(w*(i%2?1-.11*x:.11*x),h*(.25+(i*17%51)/100),2+i%5,2+i%3)
   }
  }
  if(speed){
   const a=.09+1.04*(1-Math.cos(g.t*speed));
   c.lineCap='round';
   for(const origin of [.4,.84]){
    c.save();c.translate(w*origin,y);c.rotate(a);
    const d=Math.min(h*.55,w*.39);
    c.beginPath();c.moveTo(0,0);c.lineTo(-d*.96,0);
    c.strokeStyle='#080d1b';c.lineWidth=4;c.stroke();
    c.beginPath();c.moveTo(-d*.32,0);c.lineTo(-d,0);
    c.lineWidth=7;c.stroke();c.lineWidth=1;c.strokeStyle='#657083';c.stroke();
    c.restore();
   }
  }
  const dash=c.createLinearGradient(0,y-h*.07,0,h);
  dash.addColorStop(0,'#485066');dash.addColorStop(.25,'#21253a');dash.addColorStop(1,'#080b1b');
  c.fillStyle=dash;c.beginPath();c.moveTo(0,h);c.lineTo(0,y);c.quadraticCurveTo(w*.5,h*.69,w,y);c.lineTo(w,h);c.fill();
  c.fillStyle='#0d1424';
  for(const side of [0,1]){
   c.save();c.translate(w*side,0);c.scale(side?-1:1,1);
   c.beginPath();c.moveTo(0,0);c.lineTo(w*.055,0);c.lineTo(w*.014,y);c.lineTo(0,h);c.fill();
   c.fillStyle='#65eee2';c.fillRect(0,y+5,w*.28,2);c.restore();
  }
  c.translate(w*.5,h*.985);
  c.fillStyle='#080e20';c.beginPath();c.ellipse(0,0,r*.87,r*.77,0,0,Math.PI*2);c.fill();
  c.textAlign='center';c.fillStyle='#c4ffff';c.font='bold '+Math.round(r*.25)+'px Barlow,sans-serif';
  c.fillText(Math.round(g.speed*3.6)+' km/h',0,-r*.42);
  const wheelAngle=g.steer*.8;
  c.rotate(wheelAngle);
  c.strokeStyle='#070a15';c.lineWidth=r*.19;c.beginPath();c.arc(0,0,r,0,Math.PI*2);c.stroke();
  c.strokeStyle='#404863';c.lineWidth=r*.09;c.stroke();
  c.fillStyle='#f5b739';c.fillRect(-r*.04,-r*1.09,r*.08,r*.18);
  c.fillStyle='#191e30';c.fillRect(-r,-r*.06,2*r,r*.16);
  c.beginPath();c.arc(0,0,r*.3,0,Math.PI*2);c.fill();
  // Visual only: grip coordinates follow the existing wheel angle, while
  // sleeves stay anchored to the seated driver's shoulders. No input hooks.
  c.rotate(-wheelAngle);
  const suit=({Jade:'#277d65',Indigo:'#4d568f',Coral:'#a25d52'})[g.world?.driver]||'#465769';
  c.lineCap='round';c.lineJoin='round';
  for(const side of [-1,1]){
   const grip=-Math.PI/2+side*.87+wheelAngle;
   const hx=Math.cos(grip)*r*.98,hy=Math.sin(grip)*r*.98;
   const ex=side*r*.92,ey=r*.14,wx=ex+(hx-ex)*.75,wy=ey+(hy-ey)*.75;
   c.beginPath();c.moveTo(side*r*1.16,r*.67);c.quadraticCurveTo(ex,ey,wx,wy);
   c.strokeStyle='#202a35';c.lineWidth=r*.24;c.stroke();
   c.strokeStyle=suit;c.lineWidth=r*.19;c.stroke();
   c.beginPath();c.moveTo(wx,wy);c.lineTo(hx,hy);
   c.strokeStyle='#936549';c.lineWidth=r*.155;c.stroke();
   c.strokeStyle='#d19a76';c.lineWidth=r*.115;c.stroke();
   c.save();c.translate(hx,hy);c.rotate(grip+Math.PI/2);
   c.beginPath();c.ellipse(0,0,r*.105,r*.071,0,0,Math.PI*2);
   c.fillStyle='#d9a482';c.fill();c.strokeStyle='#946347';c.lineWidth=r*.018;c.stroke();
   c.restore();
  }
  c.restore();
 }
 return {draw};
})();

;
// North Beacon uses the existing coordinate system and both island approaches.
// Each scenery cell shares a cached mesh and a matching collision footprint.
globalThis.North=(()=>{
 const stops=[
  {id:'airport',name:'Beacon Airfield',x:84,z:798,info:'Passenger terminal · North Beacon'},
  {id:'beach',name:'Shell Beach',x:196,z:658,info:'East shore promenade'},
  {id:'pines',name:'Pine Reserve',x:8,z:722,info:'Forest trail entrance'},
  {id:'campus',name:'Beacon College',x:84,z:674,info:'Campus entrance'}
 ];
 const objects=[
  {type:'terminal',x:84,z:824,w:34,d:10,h:11},
  {type:'tower',x:135,z:824,w:5,d:5,h:26},
  {type:'campus',x:84,z:701,w:26,d:12,h:14},
  {type:'campus',x:84,z:750,w:26,d:12,h:14}
 ];
 for(const x of [-34,-20,25,41,126,144])for(let z=693;z<=764;z+=14){
  objects.push({type:'pine',x:x+3*Math.sin(z),z:z+2*Math.cos(x),w:.4,d:.4,h:9});
 }
 const cells=new Map();
 for(const o of objects){
  const id=Math.floor(o.x/64)+','+Math.floor(o.z/64);
  if(!cells.has(id))cells.set(id,[]);
  cells.get(id).push(o);
 }
 function solid(x,z,r){
  return x< -54+r||x>222-r||z>850-r||objects.some(o=>Math.abs(x-o.x)<o.w+r&&Math.abs(z-o.z)<o.d+r);
 }
 function surface(x,z){
  return Math.min(Math.abs(x),Math.abs(x-168),Math.abs(z-666),Math.abs(z-790))<11?'road':x>182?'pavement':'grass';
 }
 function draw(c){
  c.fillStyle='#57856b';c.fillRect(-54,610,276,240);
  c.fillStyle='#e2b989';c.fillRect(182,610,40,240);
  c.fillStyle='#91d9d6';c.fillRect(218,610,4,240);
  c.fillStyle='#282b40';
  for(const x of [0,168])c.fillRect(x-11,610,22,240);
  for(const z of [666,790])c.fillRect(-54,z-11,276,22);
  c.fillStyle='#ffd282';
  for(const x of [0,168])c.fillRect(x-.15,610,.3,240);
  for(const z of [666,790])c.fillRect(-54,z-.15,276,.3);
  for(const o of objects){
   const tree=o.type==='pine';
   c.fillStyle=tree?'#185752':'#183756';
   c.fillRect(o.x-o.w+1,o.z-o.d-2,o.w*2,o.d*2);
   if(tree){
    c.beginPath();c.arc(o.x,o.z,2.7,0,Math.PI*2);c.fill();
    c.fillStyle='#5daf87';c.beginPath();c.arc(o.x-.7,o.z+.7,1.6,0,Math.PI*2);c.fill();
   }else{
    c.fillStyle=o.type==='campus'?'#ae645e':'#77bbc6';c.fillRect(o.x-o.w,o.z-o.d,o.w*2,o.d*2);
    c.fillStyle='#3a4e67';for(let x=o.x-o.w+3;x<o.x+o.w-2;x+=5)c.fillRect(x,o.z-3,3,6);
   }
  }
 }
 function mesh(batch,add,range){
  for(const [id,items] of cells){
   if(range(items[0])>310**2)continue;
   add({x:0,z:0,yaw:0},batch.mesh('beacon-'+id,box=>{
    for(const {x,z,w,d,h,type} of items){
     if(type==='pine'){
      box(x,0,z,.75,5,.75,0x754747);
      for(let i=0;i<3;i++)box(x,2+i*2,z,6-i,3.8,6-i,[0x185752,0x206b60,0x40a378][i],.14);
     }else if(type==='tower'){
      box(x,0,z,6,21,6,0xddd5bc,.7);
      box(x,21,z,9,4,9,0x255a75,1.2);
      box(x,25,z,12,1,12,0xe69849);
      box(x,26,z,.5,5,.5,0xe5e2d8);
      box(x,31,z,.8,.8,.8,0xff504c);
     }else{
      box(x,0,z,w*2,h,d*2,type==='campus'?0xb66556:0x318294);
      box(x,h,z,w*2+2,.55,d*2+2,0xf3d9ae);
      for(const side of [-1,1]){
       for(let y=1;y<h-2;y+=4)box(x,y,z+side*d,w*2-.5,2.8,.2,0x1c3659);
       for(let u=-w+1;u<=w;u+=5)box(x+u,0,z+side*d,.38,h,.36,0xded8cb);
       box(x,4,z+side*(d+1.5),18,.5,4,0x57dacf);
       box(x,0,z+side*(d+.2),6,3.8,.24,0x3e999f);
      }
     }
    }
   }));
  }
 }
 return {stops,solid,surface,draw,mesh};
})();
