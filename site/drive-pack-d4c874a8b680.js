// Optional aids are local to the current drive. Pausing cancels any held throttle.
globalThis.Drive=(()=>{
 const parts=[
  ['Engine','Acceleration +12%',35],['Turbo','Top speed +8%',45],
  ['Brakes','Braking force +15%',25],['Tires','Cornering grip +10%',25],
  ['Cooling','Heat buildup −30%',20],['Fuel system','Consumption −15%',20],
  ['Suspension','Steering response +10%',24],['Transmission','Acceleration +6%',18]
 ];
 const limits=[0,11,19,27,35,48];
 const advanced=g=>!!g.world&&g.world.handling!=='Arcade';
 function installed(g,i){
  if(i===5&&g.fuelId&&g.fuelId!=='own:'+g.car)return false;
  return g.bodyType==='car'&&g.trip?.save.world?.parts?.[g.car]?.includes(i);
 }
 function shop(g){
  if(!g.world||g.bodyType!=='car'||!g.trip.save.owned.includes(g.car))return '';
  return '<p>Performance parts</p><small>Active in Normal and Realistic. Cooling requires wear. Fuel upgrades require fuel enabled.</small>'+
   parts.map(([name,effect,cost],i)=>i===5&&g.fuelId&&g.fuelId!=='own:'+g.car?'':installed(g,i)?'<small>✓ '+name+' · '+effect+'</small>':Career.card('part-'+i,name+' · '+cost+' cr',effect)).join('');
 }
 function buy(g,i){
  const save=g.trip.save;
  if(!g.world||g.bodyType!=='car'||!save.owned.includes(g.car)||!parts[i]||installed(g,i)||Trips.hud(g).service!=='garage')return false;
  if(i===5&&g.fuelId&&g.fuelId!=='own:'+g.car)return false;
  const price=parts[i][2];
  if(save.money<price)return false;
  const world=structuredClone(save.world);
  world.parts??={};(world.parts[g.car]??=[]).push(i);
  const next={...save,money:save.money-price,world};
  if(!cityHost.commitWorld(next))return false;
  Object.assign(save,next);return true;
 }
 function cancel(g){
  g.cruise=0;g.handbrake=false;
 }
 function command(g,cmd){
  if(!advanced(g)||!g.seated||g.reverse)return;
  if(cmd==='cruise')g.cruise=g.cruise||g.speed<3?0:g.speed;
  if(cmd==='drift')g.handbrake=true;
  if(cmd==='up')g.manualGear=Math.min(5,(g.manualGear||1)+1);
  if(cmd==='down')g.manualGear=Math.max(1,(g.manualGear||1)-1);
 }
 function prepare(g,dt,limit){
  if(g.reverse||g.stopping||g.handbrake||g.trip?.empty||g.speed<1)g.cruise=0;
  const manual=g.tx?g.tx.pos==='M':g.world.gears==='Manual'&&!g.reverse;
  const gear=manual?g.manualGear||1:limits.findIndex((v,i)=>i&&v>g.speed);
  const throttle=!g.stopping&&!g.handbrake&&(g.gas||g.cruise>g.speed);
  const wear=g.world.wear==='On';
  const temp=Math.max(0,Math.min(1,(g.temp||0)+dt*(throttle&&g.speed>18?(installed(g,4)?.0056:.008):-.018)));
  if(wear){
   g.temp=temp;g.wear=Math.min(1,(g.wear||0)+dt*g.speed*(g.handbrake?.00055:.000018));
  }
  const power=wear?1-Math.min(.55,g.cosmeticDamage*.085+Math.max(0,temp-.75)):1;
  const tuned=limit*(installed(g,1)&&!g.reverse?1.08:1);
  g.gearNumber=gear>0?gear:5;
  g.throttle=throttle;
  g.pull=power*(installed(g,0)?1.12:1)*(installed(g,7)?1.06:1);
  g.brakeFactor=(installed(g,2)?1.15:1)*(g.world.handling==='Realistic'?.48:.74);
  g.traction=(installed(g,3)?1.1:1)*(wear?1-(g.wear||0)*.24:1);
  return manual?Math.min(tuned,g.tx?.limit??limits[gear]):tuned;
 }
 function score(g,dt){
  if(g.collisionAt===g.t){g.chainTime=0;g.driftPts=0}
  if(g.handbrake&&g.speed>6&&Math.abs(g.steer)>.25&&!g.reverse){
   g.chainTime=(g.chainTime||0)+dt;
   g.multiplier=Math.min(5,1+Math.floor(g.chainTime));
   g.driftPts=(g.driftPts||0)+g.speed*dt*g.multiplier;
   g.lastDrift=g.t;g.motion.slip=Math.max(.65,g.motion.slip);
  }else if(g.t-g.lastDrift>1.5){g.chainTime=0;g.driftPts=0}
 }
 function status(g){
  if(!advanced(g))return '';
  if(g.driftPts)return 'Drift '+Math.floor(g.driftPts)+' ×'+g.multiplier;
  return (g.tx?g.tx.pos+('DM'.includes(g.tx.pos)?g.tx.gear:''):g.reverse?'R':'G'+(g.gearNumber||1))+(g.cruise?' · Cruise':'')+
    (g.world.wear==='On'?' · '+Math.round(75+(g.temp||0)*50)+'°C · Tires '+Math.round(100-100*(g.wear||0))+'%':'');
 }
 return {shop,buy,prepare,command,advanced,score,cancel,status,installed};
})();

;
// Optional Free Roam extensions. The v1 trip and settings remain independently readable.
globalThis.OpenWorld=(()=>{
 const choices={
  camera:['Auto','Top down','High chase','Cockpit','Cinematic','Angled map','North map'],zoom:[100,115,85],
  handling:['Arcade','Normal','Realistic'],gears:['Auto','Manual'],wear:['Off','On'],clock:['Manual','Cycle','Day','Night'],
  minutes:[12,24,6],sky:['Manual','Clear','Light rain','Heavy rain','Fog','Storm','Changing','Sunny','Cloudy','Post-rain'],
  interval:[3,5,1],driver:['Classic','Jade','Indigo','Coral'],pace:['Walk','Run']
 };
 const labels={driver:'Driver suit',pace:'On foot',gears:'Transmission',wear:'Heat and tire wear',camera:'Camera',zoom:'Zoom %',handling:'Driving',clock:'Time',minutes:'Day length (min)',sky:'Weather',interval:'Weather interval (min)'};
 function options(save){
  const w=save.world;
  if(w?.version!==1||w.enabled!==true)return null;
  return Object.fromEntries(Object.entries(choices).map(([k,list])=>[k,list.includes(w[k])?w[k]:list[0]]));
 }
 function rows(save,choice){
  const o=options(save);
  let html=choice('world-toggle','Open World · '+(o?'On':'Off'),'2.0 preview · Pause in Free Roam to open Career & school. Original settings remain available.',!!o);
  if(o)for(const [k,list] of Object.entries(choices)){
   if((k==='gears'||k==='wear')&&o.handling==='Arcade')continue;
   if(k==='minutes'&&o.clock!=='Cycle'||k==='interval'&&o.sky!=='Changing')continue;
   html+=choice('world-'+k,labels[k]+' · '+o[k],k==='handling'?'Normal and Realistic add handbrake (Space), cruise (V), manual gears (Z/C) and garage parts.':'Tap to cycle through '+list.join(' / '));
  }
  return html;
 }
 function change(save,key){
  if(save.world!==undefined&&save.world?.version!==1)return false;
  const w={version:1,...save.world};
  if(key==='toggle')w.enabled=!w.enabled;
  else if(choices[key]){
   const list=choices[key];w[key]=list[(list.indexOf(options(save)[key])+1)%list.length];
  }else return false;
  if(!cityHost.commitWorld({...save,world:w}))return false;
  save.world=w;return true;
 }
 function configure(g,save){
  const was=g.world;
  g.world=options(save);
  g.settings=g.world?{...save.settings}:save.settings;
  g.manual=save.settings;
  g.darkness=undefined;g.weatherKind=null;g.climate=null;g.living=LivingCity.read(save.settings.living);
  if(was&&!g.world){g.school=null;g.eventRun=null;g.headlights=g.manualLights??(g.settings.timeOfDay==='night')}
  if(g.world)update(g,true);
 }
 function update(g,reset=false){
  const o=g.world,s=g.settings;
  const clock=LivingCity.clock(g.t,o.clock,o.minutes,g.manual.timeOfDay);
  const climate=LivingCity.climate(g.t,o.sky,o.interval,g.manual.rain);
  const dark=clock.dark,kind=climate.kind,night=dark>=.5;
  g.cityClock=clock;g.climate=climate;g.darkness=dark;g.weatherKind=kind;
  s.timeOfDay=night?'night':'sunset';
  s.rain=climate.rain>.04;
  const auto=night||climate.fog>.25||climate.rain>.65;
  if(reset||g.autoLights!==auto)g.headlights=g.manualLights??auto;
  g.autoLights=auto;
 }
 function grip(g){
  const preset=g.world?.handling;
  if(!preset||preset==='Arcade')return 1;
  const surface=g.surface==='grass'?.55:1;
  return surface*(preset==='Normal'?.95:.88);
 }
 function turn(g,yaw,grip){
  if(!g.world||g.world.handling==='Arcade'||g.speed<1)return yaw;
  const limit=(g.world.handling==='Normal'?13:9.81)*g.handling.grip*grip/g.speed;
  return Math.max(-limit,Math.min(limit,yaw));
 }
 function atmosphere(view,g){
  const {c,w,h}=view;
  if(g.environment==='tunnel'||g.living?.weatherFX===false)return;
  c.save();
  if((g.climate?.fog||0)>.01){
   const haze=c.createLinearGradient(0,0,0,h);
   haze.addColorStop(0,'#bbc9da99');haze.addColorStop(.38,'#b2c5d8bb');haze.addColorStop(.88,'#b6cdde21');
   c.globalAlpha=Math.min(1,g.climate.fog/.75);c.fillStyle=haze;c.fillRect(0,0,w,h);
  }else if(g.weatherKind==='Storm'){
   const glow=g.settings.reducedMotion||!g.settings.effects||!g.living?.lightning?0:Math.max(0,Math.sin(g.t*.87)-.94)*3;
   c.fillStyle='#16214455';c.fillRect(0,0,w,h);
   c.globalAlpha=glow;c.fillStyle='#c4ddff';c.fillRect(0,0,w,h);
  }
  c.restore();
 }
 function suit(g){
  return ({Jade:'#36f7ae',Indigo:'#a19aff',Coral:'#ff785b'})[g.world?.driver];
 }
 return {suit,options,rows,change,configure,update,grip,turn,atmosphere};
})();

;
// One input source. No physics, timers or independent render loop.
globalThis.CityWheel=(()=>{
 const el=document.querySelector('#rim'),rotor=el.firstElementChild;
 const choices={
  gain:['Sensitivity',[100,115,130,150,60,75,90],'%','Output at a given angle.'],
  diameter:['Wheel size',[100,110,125,75,90],'%','Capped to leave room for the dashboard.'],
  alpha:['Opacity',[75,85,100,35,50,65],'%','See the road through the rim.'],
  rise:['Position',['Bottom','Raised'],'','Raise the rim above the screen edge.'],
  lock:['Rotation',[180,270,360,450,90],'°','From center in each direction.'],
  rate:['Auto-center',[540,720,1080,240,360],'°/s','Return speed after release.'],
  dead:['Dead zone',[5,8,12,0,2],'%','Ignore small changes around center.'],
  assist:['Assistance',['Off','On'],'','Make small corrections gentler near center.']
 };
 function read(raw={}){
  const result={};
  for(const [k,[,list]] of Object.entries(choices))result[k]=list.includes(raw?.[k])?raw[k]:list[0];
  return result;
 }
 function rows(s,choice){
  const type=s.useWheel?'Steering wheel':s.steerSlider?'Steering slider':'Touch arrows';
  let html=choice('slider','Control type · '+type,'Tap to switch between arrows, slider and wheel.');
  if(!s.useWheel)return html;
  html+='<p class="groupLabel">Steering wheel</p>'+choice('hand',s.leftHand?'Left-handed · Wheel right':'Right-handed · Wheel left','Swap the wheel and pedals.');
  for(const [k,[name,,unit,hint]] of Object.entries(choices)){
   html+=choice('rim-'+k,name+' · '+s.rim[k]+unit,hint);
  }
  return html+choice('rim-reset','Reset steering wheel','Restore the wheel and layout defaults.');
 }
 function change(s,k){
  if(k==='reset'){s.rim=read();s.leftHand=false;return}
  const values=choices[k][1];
  s.rim[k]=values[(values.indexOf(s.rim[k])+1)%values.length];
 }
 let owner=null,x,y,r,previous=null,angle=0,output=0,latch=0,last=0;
 const clamp=(v,m)=>Math.max(-m,Math.min(m,v));
 function paint(){
  const degrees=Math.round(angle*10)/10;
  if(degrees===last)return;
  last=degrees;rotor.style.transform='rotate('+degrees+'deg)';
 }
 function release(id){
  if(id!==owner||owner===null)return;
  owner=null;previous=null;el.classList.remove('grip');
  if(el.hasPointerCapture(id))el.releasePointerCapture(id);
 }
 function reset(){
  release(owner);angle=output=latch=0;paint();el.hidden=true;
 }
 function configure(s,race){
  reset();
  race.classList.toggle('wheelMode',s.useWheel);
  race.style.setProperty('--rimScale',s.rim.diameter/100);
  race.style.setProperty('--lift',s.rim.rise==='Raised'?'5vmin':'0px');
  el.style.opacity=s.rim.alpha/100;
 }
 function move(e,s){
  if(e.pointerId!==owner)return false;
  const dx=e.clientX-x,dy=e.clientY-y;
  // Re-anchor after a crossing through the hub, where angle is undefined.
  if(dx*dx+dy*dy<r*r*.045){previous=null;return true}
  const next=Math.atan2(dy,dx);
  if(previous!==null){
   const delta=next-previous;
   angle=clamp(angle+Math.atan2(Math.sin(delta),Math.cos(delta))*180/Math.PI,s.lock);
  }
  previous=next;return true;
 }
 function down(e,s){
  if(!el.contains(e.target)||el.hidden)return false;
  e.preventDefault();
  if(owner===null){
   const b=el.getBoundingClientRect();
   r=b.width/2;x=b.left+r;y=b.top+r;
   owner=e.pointerId;el.classList.add('grip');
   try{el.setPointerCapture(owner)}catch{}
   move(e,s);
  }
  return true;
 }
 function tick(g,s,dt){
  if(!g.seated||g.over){if(!el.hidden)reset();g.analogSteer=0;return}
  if(el.hidden)el.hidden=false;
  if(owner===null)angle=Math.sign(angle)*Math.max(0,Math.abs(angle)-s.rate*dt);
  paint();
  const f=Math.abs(angle)/s.lock,d=s.dead/100;
  let target=Math.sign(angle)*Math.max(0,(f-d)/(1-d));
  if(s.assist==='On')target*=.55+.45*Math.abs(target);
  target=clamp(target*s.gain/100,1);
  // Slightly higher resistance at full lock. The existing steering response still applies.
  output+=(target-output)*(1-Math.exp(-dt*(34-8*f)));
  if(Math.abs(output-target)<.001)output=target||0;
  if(Math.abs(output)<.19)latch=0;
  if(!g.roam&&g.stopped){
   if(Math.abs(output)>=.53&&Math.sign(output)!==latch&&owner!==null){
    latch=Math.sign(output);g.turn(latch);
   }
   g.analogSteer=0;
  }else g.analogSteer=output;
 }
 return {read,rows,change,configure,reset,down,move,release,tick};
})();

;
// Pure drivetrain state. Road speed is always a magnitude. reverse carries
// the direction of motion even while a reversing car rolls in Neutral.
globalThis.Transmission=(()=>{
 'use strict';
 const options={
  mode:['Realism',['Classic','Normal','Realistic'],'Classic keeps the original pedal response and quick reverse.'],
  type:['Transmission',['Automatic','Manual'],'Default forward range. D shifts automatically. M uses − and +.'],
  creep:['Creep',[false,true],'Realistic only. Release the brake after engaging D or R to move slowly.'],
  lock:['Brake interlock',[true,false],'Require the brake to leave P. Always active in Realistic.'],
  park:['Auto Park on exit',[false,true],'Engage P when leaving a stopped vehicle.'],
  drag:['Engine braking',[true,false],'Extra drag in gear when coasting outside Classic.'],
  threshold:['Stop tolerance · km/h',[0,.2,.5],'Allow a braked shift at walking crawl. Motion must stop before engagement.'],
  rpm:['RPM display',[true,false],'Red marks the rev limit. The arrow suggests a manual shift.'],
  sound:['Shift sounds',[true,false],'Mechanical selector and gear changes.'],
  beep:['Reverse warning',[false,true],'Periodic reversing tone.'],
  camera:['Rear camera',[true,false],'Use the rear view in races and 3D Free Roam.'],
  buzz:['Shift vibration',[false,true],'On devices with browser vibration support.'],
  layout:['Selector',['Compact','Expanded'],'Tap the chevron for all gears. Slide across the strip and release to shift.'],
  side:['Strip position',['Auto','Left','Right','Center'],'Uses the nearest available space clear of driving controls.'],
  size:['Button size',['Standard','Large','Small'],'Automatically fits smaller screens.'],
  opacity:['Opacity · %',[95,100,70,85],'Adjust selector visibility.'],
  keys:['Keyboard',['Letters','Numbers'],'1–5 (or numpad 1–5) select P R N D M. Letters mode also supports B/N/J/K. R toggles reverse; Shift+R opens the selector. Shift+4 applies brake and selects Drive from stopped Park. Z/C or −/+ shift.']
 };
 function read(raw,legacy=false){
  const result={};
  for(const [k,[,list]] of Object.entries(options))result[k]=list.includes(raw?.[k])?raw[k]:list[0];
  if(!raw?.type&&legacy)result.type='Manual';
  // Earlier Manual applied only to advanced Free Roam.
  if(raw?.worldOnly||(!raw?.type&&legacy))result.worldOnly=true;
  return result;
 }
 function rows(o,choice){
  let html='<p class="groupLabel">Transmission</p>';
  for(const [key,[name,list,hint]] of Object.entries(options)){
   if(key==='creep'&&o.mode!=='Realistic'||key==='drag'&&o.mode==='Classic')continue;
   const value=key==='lock'&&o.mode==='Realistic'?true:o[key];
   if(key==='lock'&&o.mode==='Realistic'){html+='<small>Brake interlock is required in Realistic.</small>';continue}
   const flag=typeof value==='boolean';
   html+=choice('tx-'+key,name+' · '+(flag?(value?'On':'Off'):value),hint,flag?value:undefined);
  }
  return html+choice('tx-reset','Reset transmission','Keep wheel settings and progress.');
 }
 function edit(s,k){
  if(k==='reset'){s.transmission=read();return}
  const a=options[k][1],t=s.transmission;if(k==='type')delete t.worldOnly;t[k]=a[(a.indexOf(t[k])+1)%a.length];
 }
 // Redline road speeds represent effective wheel circumference and total gear reduction.
 // The original advanced manual limits are retained for Classic.
 const classic=[0,11,19,27,35,48],ratios=[0,.27,.46,.65,.84,1.09];
 const cap=(t,n)=>t.legacy?classic[n]:t.top*ratios[n];
 function profile(g,t){
  const bus=g.bodyType==='bus',van=g.bodyType==='van';
  t.car=g.car;t.body=g.bodyType;
  t.top=g.roam?(bus?25:van?31:([39,36,34,42][g.car]||36))*(g.world&&Drive.advanced(g)&&Drive.installed(g,1)?1.08:1):g.endless?66:Chase.routes[g.city].speed;
  t.red=bus?2900:van?4400:([7200,7800,6100,8000][g.car]||6500);
  t.idle=bus?580:van?720:850;
  t.legacy=t.o.mode==='Classic'&&!!g.world&&Drive.advanced(g);
 }
 function match(g,t){
  let n=1;while(n<5&&g.speed>cap(t,n)*.88)n++;return n;
 }
 function configure(g,o,sound,notify){
  const old=g.tx,type=o.worldOnly&&!(g.world&&Drive.advanced(g))?'Automatic':o.type;
  const t=g.tx=old||{pos:type==='Manual'?'M':'D',gear:1,last:-10,auto:-10,beep:-10,
   inhibit:false,armed:false,cut:0,rpm:0,warn:-10,braked:false,limit:Infinity,torque:1};
  const change=old&&t.type!==type;
  t.type=type;t.o=o;t.sound=sound;t.notify=notify;profile(g,t);
  if(change&&(t.pos==='D'||t.pos==='M')){t.pos=type==='Manual'?'M':'D';t.gear=match(g,t)}
  if(!t.rpm&&(!g.ignition||Ignition.powered(g)))t.rpm=t.idle;
  g.manualGear=t.gear;
 }
 function warn(g,msg){
  const t=g.tx;
  if(t.message!==msg||g.t-t.warn>1.7){t.notify(msg);t.message=msg;t.warn=g.t}
  return false;
 }
 function refusal(g,k){
  const t=g.tx,o=t.o,stop=g.stopped||(!g.air&&g.stopping&&g.speed*3.6<=o.threshold);
  if(!g.seated||g.over||g.air)return 'Gear unavailable right now';
  if(g.ignition?.state==='STARTING'||g.ignition?.state==='STOPPING')return 'Wait for ignition';
  if(k==='+'||k==='-'){
   if(t.pos!=='M')return 'Select M to shift manually';
   const n=t.gear+(k==='+'?1:-1);
   if(n<1||n>5||g.speed>cap(t,n))return 'Gear unavailable at this speed';
   return '';
  }
  if(!['P','R','N','D','M'].includes(k))return 'Unknown gear';
  if(t.pos===k)return '';
  if(k==='P'&&!stop)return 'Stop the vehicle before selecting Parking';
  if(k==='R'&&!stop)return 'Stop before selecting Reverse';
  if(g.reverse&&!stop&&(k==='D'||k==='M'))return 'Stop before changing direction';
  if(!g.stopped&&!stop&&t.pos==='P')return 'Stop the vehicle first';
  
  if(!g.stopping&&((t.pos==='P'&&(o.lock||o.mode==='Realistic'))||(k==='P'&&o.mode==='Realistic')))return 'Press the brake to change gear';
  return '';
 }
 function shift(g,n){
  const t=g.tx,up=n>t.gear;
  t.gear=g.manualGear=n;t.auto=g.t;
  if(t.o.mode!=='Classic')t.cut=.14;
  if(t.o.sound)t.sound(up?'upshift':'downshift');
 }
 function select(g,k){
  const t=g.tx;
  if(!t||!g.seated)return false;
  const err=refusal(g,k);if(err)return warn(g,err);
  if(t.pos===k)return true;
  if(g.t-t.last<.21)return warn(g,'Wait briefly before changing gear');
  t.last=g.t;
  if(k==='+'||k==='-')shift(g,t.gear+(k==='+'?1:-1));
  else{
   const was=t.pos,forward=k==='D'||k==='M';
   if((k==='R'||k==='P'||(forward&&g.reverse))&&!g.stopped){g.speed=g.pace=0}
   if(k!=='N'&&g.reverse!==(k==='R'))g.shift();
   if(!forward||was==='N'||was==='P'||was==='R'){
    g.cruise=0;
    if(!forward)g.power=0;
    t.inhibit=forward||k==='R'?!!(g.gas||g.rawGas):false;
    t.armed=!!g.stopping;
    if(!g.roam)g.pace=Math.min(g.pace,g.speed);
   }
   t.cut=0;t.pos=k;t.braked=k==='P'&&g.stopping;
   if(k==='P'){g.yawRate=0;g.pace=0;g.target=g.lane}
   if(forward){t.gear=g.manualGear=match(g,t);t.auto=g.t}
   if(t.o.sound)t.sound('select'+k);
  }
  if(t.o.buzz&&globalThis.navigator?.vibrate)try{navigator.vibrate(12)}catch{}
  return true;
 }
 function exit(g){
  const t=g.tx;
  t.pos=t.o.park||t.pos==='P'?'P':t.type==='Manual'?'M':'D';
  t.gear=g.manualGear=1;t.armed=t.inhibit=t.braked=false;t.cut=0;g.cruise=0;
 }
 function before(g,dt){
  const t=g.tx,o=t.o;
  t.gas=g.gas;t.torque=1;t.limit=Infinity;
  if(!g.seated)return;
  if(t.car!==g.car||t.body!==g.bodyType){profile(g,t);t.gear=g.manualGear=match(g,t);t.armed=false}
  if(t.pos==='N'&&g.stopped)g.reverse=false;
  if(g.ignition&&!Ignition.tick(g,dt))return;
  const free=t.pos==='P'||t.pos==='N',manual=t.pos==='M';
  if(!g.gas&&!g.rawGas)t.inhibit=false;
  if(g.stopping)t.armed=true;
  if(free){
   if(g.gas)warn(g,t.pos==='N'?'Vehicle is in Neutral':'Shift to Drive to accelerate');
   g.gas=false;g.cruise=0;
  }else if(t.inhibit)g.gas=false;
  const load=g.gas||g.cruise>g.speed;
  if(t.pos==='D'&&g.t-t.auto>.34&&!g.air){
   const n=t.gear;
   if(n<5&&g.speed>=cap(t,n)*(load?.91:.76))shift(g,n+1);
   else if(n>1&&g.speed<cap(t,n-1)*(load?.73:.52))shift(g,n-1);
  }
  if(t.pos==='R'&&o.beep&&g.t-t.beep>=1.1){t.sound('reverseTone');t.beep=g.t}
  if(!free&&!t.inhibit&&o.mode==='Realistic'&&o.creep&&t.armed&&!manual&&!g.stopping&&!g.handbrake&&!g.gas&&!g.cruise&&g.speed<1.22&&!g.air&&!g.trip?.empty){
   g.gas=true;t.torque=.12;
  }
  if(manual){
   t.limit=cap(t,t.gear);
   if(g.speed>=t.limit){g.gas=false;g.cruise=0}
   if(!t.legacy)t.torque*=Math.min(1,.32+g.speed/t.limit*2.2+1/t.gear);
  }
  if(t.cut>0){t.cut=Math.max(0,t.cut-dt);t.torque*=1-.62*Math.sin(Math.PI*t.cut/.14)}
  if(!free&&o.mode!=='Classic'&&o.drag&&!load&&!g.stopping&&!g.handbrake&&!g.gas&&!g.air&&!g.power){
   g.speed=Math.max(0,g.speed-dt*(.18+g.speed*.028)/Math.sqrt(t.gear));
  }
  const rail=t.pos==='R'?(g.roam?8:10):cap(t,t.gear);
  const rpm=free?t.idle+(g.stopping||!t.gas?0:(t.red-t.idle)*(t.pos==='P'?.48:.94)):
   Math.max(t.idle+(g.gas?480:0),g.speed*t.red/rail);
  t.rpm+=(Math.min(t.red,rpm)-t.rpm)*(1-Math.exp(-dt*(free?6:14)));
 }
 function after(g){
  const t=g.tx;g.gas=t.gas&&g.seated;
  if(g.seated)g.gearNumber=t.gear;
 }
 return {read,edit,rows,configure,select,refusal,exit,before,after};
})();

// Reflow only when the HUD changes, never while dragging the lever.
if(typeof document!=="undefined")
globalThis.GearPanel=(()=>{
 const root=document.querySelector('#race'),gear=document.querySelector('#gear'),panel=document.querySelector('#ranges');
 const label=gear.querySelector('b'),detail=gear.querySelector('small'),meter=gear.querySelector('em');
 const names={P:'Park',R:'Reverse',N:'Neutral',D:'Drive',M:'Manual','-':'Shift down','+':'Shift up'};
 const keys=['P','R','N','D','M','-','+'];
 const buttons=keys.map(k=>{
  const b=document.createElement('button');
  b.dataset.range=k;b.setAttribute('aria-label',names[k]);b.textContent=k==='-'?'−':k;panel.appendChild(b);return b;
 });
 const blockers=Array.from(root.querySelectorAll('#dash button,#speed,#rim,#slider,#coach,#callout,#progress,#heat,#routeMap,#rules,.scores,#gps,#driveTools')).filter(b=>!panel.contains(b)&&!b.closest('#signalBar'));
 let open=false,layout='',owner=null,current='',base=false,startX,startY,drag=false,parkDrive=null;
 function setParkDrive(fn){parkDrive=fn}
 function parkOffer(g){
  return !!parkDrive&&g.tx.pos==='P'&&(g.tx.o.lock||g.tx.o.mode==='Realistic')&&g.stopped&&!g.stopping&&typeof matchMedia==='function'&&matchMedia('(pointer: fine)').matches;
 }
 function attr(el,key,value){if(el.getAttribute(key)!==value)el.setAttribute(key,value)}
 function place(o){
  const bounds=root.getBoundingClientRect(),edge=parseFloat(getComputedStyle(gear).getPropertyValue('paddingLeft'))||0;
  const pad=root.querySelector('.pad').getBoundingClientRect();
  const margin=Math.max(8,Math.min(pad.left,bounds.width-pad.right,30),edge);
  const bottom=Math.min(bounds.bottom,pad.bottom||bounds.bottom);
  const blocks=blockers.map(b=>b.getBoundingClientRect()).filter(b=>b.width&&b.height);
  const preferred=o.side==='Auto'?(root.classList.contains('swap')?.25:.75):({Left:.17,Right:.83,Center:.5})[o.side];
  const n=buttons[5].hidden?5:7;
  const fit=({Standard:44,Large:52,Small:38})[o.size];
  let best=Infinity,found;
  for(const size of [fit,38,32,28]){
   if(size>fit)continue;
   const h=size+10,w=n*size+10;
   if(w+margin*2>bounds.width)continue;
   const xs=[bounds.width*preferred-w/2,margin,bounds.width-margin-w];
   const ys=[bottom-h-6];
   for(const b of blocks){xs.push(b.right+6,b.left-w-6);ys.push(b.top-h-7)}
   for(const y of ys){
    if(y<bounds.top+margin||y+h>bottom)continue;
    for(const x0 of xs){
     const x=Math.max(margin,Math.min(bounds.width-w-margin,x0));
     const cost=Math.abs(x+w/2-bounds.width*preferred)*.55+bottom-y-h+(fit-size)*6;
     if(cost>=best||blocks.some(b=>x<b.right+4&&x+w>b.left-4&&y<b.bottom+4&&y+h>b.top-4))continue;
     found={x,y,size};best=cost;
    }
   }
   if(found)break;
  }
  if(!found){panel.hidden=true;return false}
  panel.style.left=found.x+'px';panel.style.top=found.y+'px';
  panel.style.setProperty('--cell',found.size+'px');return true;
 }
 function choose(k){
  current=k;
  for(const b of buttons)b.classList.toggle('aim',b.dataset.range===k);
 }
 function cancel(){
  owner=null;choose('');base=false;drag=false;
 }
 function close(){
  cancel();panel.hidden=true;open=false;layout='';attr(gear,'aria-expanded','false');
 }
 function configured(o){
  close();open=o.layout==='Expanded';
  panel.style.opacity=gear.style.opacity=o.opacity/100;
 }
 function show(g,playing=true){
  const t=g.tx,o=t.o,k=t.pos,manual=k==='M';
  if(!playing||!g.seated||g.over){
   if(!gear.hidden||open){gear.hidden=true;close()}return;
  }
  if(gear.hidden&&o.layout==='Expanded')open=true;
  if(gear.hidden)gear.hidden=false;if(gear.disabled)gear.disabled=false;
  const name=k+('DM'.includes(k)?t.gear:'');
  const suggest=manual&&t.gear<5&&t.rpm>t.red*.84?' ↑':manual&&t.gear>1&&t.rpm<t.red*.32?' ↓':'';
  if(meter.parentElement.hidden===o.rpm)meter.parentElement.hidden=!o.rpm;
  const text=g.handbrake?'H · BRAKE':o.rpm?Math.round(t.rpm/50)*50+' RPM':names[k];
  if(label.textContent!==name+suggest)label.textContent=name+suggest;
  if(detail.textContent!==text)detail.textContent=text;
  const scale=Math.min(1,t.rpm/t.red).toFixed(2);
  if(meter.dataset.level!==scale){meter.dataset.level=scale;meter.style.transform='scaleX('+scale+')'}
  if(gear.dataset.range!==k){gear.dataset.range=k;gear.classList.toggle('reverse',k==='R')}
  attr(gear,'aria-label',names[k]+' '+text+'. Open gear selector');
  attr(gear,'title',names[k]+' · redline '+t.red+' RPM · Click to select P R N D M · Shift+R opens selector · 1–5 select gears');
  if(!open){if(!panel.hidden)panel.hidden=true;attr(gear,'aria-expanded','false');return}
  for(const b of buttons){
   const v=b.dataset.range;
   if(v==='D'){
    const assist=parkOffer(g);
    attr(b,'data-brake-assist',String(assist));
    attr(b,'aria-label',assist?'Apply brake and select Drive':'Drive');
    const text=assist?'Brake + D':'D';if(b.textContent!==text)b.textContent=text;
   }
   if(v==='-'||v==='+'){if(b.hidden===manual)b.hidden=!manual}
   attr(b,'aria-pressed',String(v===k));
   const refusal=Transmission.refusal(g,v);
   const offered=v==='D'&&parkOffer(g)&&!g.rawGas&&!g.gas&&refusal==='Press the brake to change gear';
   attr(b,'aria-disabled',String(!!(refusal&&!offered||v==='D'&&parkOffer(g)&&(g.rawGas||g.gas))));
  }
  const signature=[innerWidth,innerHeight,k,g.stopped,g.patrol?.active,root.className,root.querySelector('#carTools').hidden,root.querySelector('#hail').hidden,root.querySelector('#coach').textContent.length,root.querySelector('#power').hidden,root.querySelector('#service').hidden,root.querySelector('#callout').hidden].join('|');
  if(layout!==signature&&owner===null){
   panel.hidden=false;layout=signature;
   if(!place(o)){open=false;layout='';t.notify('Close vehicle tools to make room for gears')}
  }
  attr(gear,'aria-expanded',String(!panel.hidden));
 }
 function toggle(g){
  if(open)close();
  else{open=true;layout='';show(g)}
 }
 function down(e,g){
  if(!gear.contains(e.target)&&!panel.contains(e.target))return false;
  e.preventDefault();if(owner!==null||!g.seated)return true;
  base=gear.contains(e.target);
  const origin=base?gear:panel;
  startX=e.clientX;startY=e.clientY;
  const quick=e.pointerType!=='mouse'&&base&&g.tx.o.mode==='Classic'&&g.stopped&&!e.target.closest('.expandGear')&&'DR'.includes(g.tx.pos)&&!open;
  if(quick){
   Transmission.select(g,g.tx.pos==='R'?g.tx.type==='Manual'?'M':'D':'R');show(g);return true;
  }
  if(base&&!open){toggle(g);if(!open)return true}
  else if(base){toggle(g);return true}
  owner=e.pointerId;
  try{origin.setPointerCapture(owner)}catch{}
  if(!base)choose(e.target.closest('[data-range]')?.dataset.range||'');
  return true;
 }
 function move(e){
  if(e.pointerId!==owner)return false;
  if(Math.hypot(e.clientX-startX,e.clientY-startY)>5)drag=true;
  const b=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-range]');
  choose(b&&panel.contains(b)?b.dataset.range:'');return true;
 }
 function end(e,g){
  if(owner!==e.pointerId)return false;
  // Captured pointerup targets the strip, not the actual gear button.
  // Resolve the final physical mouse position, including nested button content.
  const hit=e.pointerType==='mouse'&&e.type==='pointerup'?document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-range]'):null;
  const k=e.pointerType==='mouse'?(hit&&panel.contains(hit)?hit.dataset.range:''):current;
  const doShift=e.type==='pointerup'&&k&&(!base||drag);
  cancel();
  if(doShift)activate(g,k,k==='D'&&parkOffer(g));else show(g);return true;
 }
 function activate(g,k,assist=false){
  const selected=assist&&k==='D'&&parkDrive&&g.tx.pos==='P'?parkDrive(g):Transmission.select(g,k);
  if(selected&&g.tx.o.layout==='Compact'&&k!=='M'&&k!=='+'&&k!=='-')close();
  show(g);
 }
 function cancelPointer(id,g){
  if(owner!==id)return false;
  cancel();show(g);return true;
 }
 function key(e,g){
  const k=e.code;
  if(k==='KeyR'&&e.shiftKey){
   e.preventDefault();if(!e.repeat)toggle(g);return true;
  }
  if((k==='Digit4'||k==='Numpad4')&&e.shiftKey&&g.tx.pos==='P'&&parkDrive){
   e.preventDefault();if(!e.repeat)activate(g,'D',true);return true;
  }
  const nums={Digit1:'P',Digit2:'R',Digit3:'N',Digit4:'D',Digit5:'M',
   Numpad1:'P',Numpad2:'R',Numpad3:'N',Numpad4:'D',Numpad5:'M'};
  // Reserve 1–5 in both keyboard modes; retain Letters preference for B/N/J/K.
  const cmd=({Equal:'+',Minus:'-',NumpadAdd:'+',NumpadSubtract:'-',KeyZ:'-',KeyC:'+'})[k]||
    nums[k]||(g.tx.o.keys==='Letters'?({KeyB:'P',KeyN:'N',KeyJ:'D',KeyK:'M'})[k]:undefined);
  if(!cmd)return false;
  e.preventDefault();if(!e.repeat){Transmission.select(g,cmd);show(g)}return true;
 }
 return {show,configured,close,toggle,down,move,end,key,activate,cancelPointer,setParkDrive};
})();

;
// The existing blinker value is directional intent for driving lessons.
// Indicator is the illuminated side for this frame. 2 lights both banks.
globalThis.CityIndicators=(()=>{
 'use strict';
 const options={
  enabled:['Indicator controls',[true,false],'Q for left, X for right. Press again to cancel.'],
  cancel:['Automatic cancellation',[true,false],'Finish the turn and straighten the wheel.'],
  angle:['Turn threshold · °',[25,35,45,15],'Equivalent wheel angle for arrows and slider.'],
  center:['Center tolerance · °',[8,10,5],'Steering must settle inside this range.'],
  minimum:['Minimum signal · s',[1,1.5,2],'Applies to automatic cancellation.'],
  delay:['Center delay · s',[.4,.6,.8,.2],'Keep the wheel straight for this long.'],
  taps:['One-touch flashes',[0,3,5],'Off for regular toggle. Hold for continuous signaling.'],
  rate:['Flashes per minute',[90,105,120,60,75],'Shared clock for the car, dashboard and relay.'],
  sound:['Turn signal sound',[true,false],'Synchronized tick and tock.'],
  volume:['Relay volume · %',[60,80,100,20,40],'Respects the game sound switch.'],
  hazard:['Hazard sound',[true,false],'Relay sound when both sides are active.'],
  dash:['Dashboard arrows',[true,false],'Show active signals in the speedometer.'],
  pin:['Always visible',[true,false],'When off, open Vehicle controls in Free Roam. Race controls stay available.'],
  side:['Position',['Auto','Left','Right','Center'],'Auto follows your steering side. Fits around other controls.'],
  size:['Button size',['Standard','Large','Small'],'Scales down on smaller screens.'],
  alpha:['Opacity · %',[75,90,100,60],'Active lamps stay bright.'],
  key:['Hazard shortcut',['Y','U','I'],'Press once for hazards and again to stop.'],
  buzz:['Haptic feedback',[false,true],'Short vibration on supported devices.'],
  emergency:['Emergency hazards',[false,true],'After a severe impact or when the fuel runs out.'],
  gps:['GPS signal reminders',[false,true],'Suggest a signal near a mapped turn.']
 };
 function read(raw){
  const o={};
  for(const [k,[,list]] of Object.entries(options))o[k]=list.includes(raw?.[k])?raw[k]:list[0];
  return o;
 }
 function rows(o,choice){
  let html='<p class="groupLabel">Indicators and hazard lights</p>';
  for(const [k,[title,,hint]] of Object.entries(options)){
   if(!o.enabled&&k!=='enabled'||!o.cancel&&['angle','center','minimum','delay'].includes(k))continue;
   const v=o[k],flag=typeof v==='boolean';
   html+=choice('lamps-'+k,title+' · '+(flag?v?'On':'Off':v||'Off'),hint,flag?v:undefined);
  }
  return html+choice('lamps-reset','Reset indicator settings','Keep driving preferences and saved progress.');
 }
 function edit(s,k){
  if(k==='reset'){s.indicators=read();return}
  const o=s.indicators,list=options[k][1];
  o[k]=list[(list.indexOf(o[k])+1)%list.length];
 }
 function configure(g,o,play){
  const s=g.lamps??={mode:0,owner:null,empty:false};
  s.o=o;s.play=play;
  if(s.car===undefined){s.car=g.car;s.body=g.bodyType}
  if(!o.enabled||!s.mode)set(g,0);
 }
 function lamp(g,on){
  const s=g.lamps;
  g.indicator=on?s.mode:0;
  if(s.mode&&(s.mode===2?s.o.hazard:s.o.sound))s.play(on?'relayOn':'relayOff',s.o.volume);
 }
 function set(g,mode){
  const s=g.lamps;
  s.mode=mode;s.age=s.phase=s.flashes=s.limit=s.travel=s.centered=0;
  s.owner=null;s.yaw=g.yaw;s.lane=g.lane;s.armed=false;
  g.blinker=mode===2?0:mode;
  lamp(g,!!mode);
 }
 function press(g,k,id){
  const s=g.lamps;if(!s?.o.enabled||!g.seated||g.over)return;
  set(g,s.mode===k?0:k);
  if(g.blinker&&s.o.taps)s.owner=id;
  if(s.o.buzz&&globalThis.navigator?.vibrate)try{navigator.vibrate(10)}catch{}
 }
 function release(g,id,canceled=false){
  const s=g?.lamps;
  if(!s||s.owner===null||s.owner!==id)return;
  s.owner=null;
  if(canceled)set(g,0);
  else if(s.age<.42)s.limit=s.o.taps;
 }
 function impact(g,strength){
  const s=g?.lamps;
  if(s?.o.enabled&&s.o.emergency&&g.seated&&strength>=.65&&s.mode!==2)set(g,2);
 }
 function tick(g,dt){
  const s=g.lamps,o=s.o;
  const empty=!!g.trip?.empty;
  if(empty&&!s.empty)impact(g,1);
  s.empty=empty;
  if(s.car!==g.car||s.body!==g.bodyType){
   if(s.car!==undefined)set(g,0);
   s.car=g.car;s.body=g.bodyType;
  }
  if(!s.mode)return;
  s.age+=dt;s.phase+=dt*o.rate/30;
  while(s.phase>=1-1e-9){
   s.phase-=1;
   if(g.indicator){lamp(g,false);s.flashes++}
   else if(s.limit&&s.flashes>=s.limit){set(g,0);return}
   else lamp(g,true);
  }
  if(!g.blinker||!o.cancel||s.limit||s.owner!==null)return;
  const delta=g.yaw-s.yaw;s.yaw=g.yaw;
  if(!g.seated||g.reverse||g.speed<1.5||g.handbrake||g.trip?.bay||g.tx?.pos==='P'){
   s.travel=s.centered=0;s.armed=false;s.lane=g.lane;return;
  }
  const steering=g.steer||0,deg=steering*(g.settings?.useWheel?g.settings.rim.lock:180);
  if(g.roam){
   if(deg*s.mode>=o.angle)s.armed=true;
   if(s.armed)s.travel+=s.mode*Math.atan2(Math.sin(delta),Math.cos(delta));
   if(s.travel<.55||Math.abs(deg)>o.center||Math.abs(g.yawRate||0)>.16)s.centered=0;
   else s.centered+=dt;
  }else if((g.lane-s.lane)*s.mode>=.8&&Math.abs(deg)<=o.center)s.centered+=dt;
  else s.centered=0;
  if(s.age>=o.minimum&&s.centered>=o.delay)set(g,0);
 }
 return {read,rows,edit,configure,press,release,tick,impact,clear:g=>set(g,0)};
})();

if(typeof document!=='undefined')globalThis.SignalPanel=(()=>{
 const bar=document.getElementById('signalBar'),buttons=[...bar.children],dial=document.getElementById('turnDial');
 const race=document.getElementById('race'),tools=document.getElementById('carTools'),ranges=document.getElementById('ranges');
 const obstacles=[...race.querySelectorAll('#dash button,#speed,#rim,#slider,#coach,#callout,#progress,#heat,#routeMap,#rules,.scores,#gps,#driveTools,#ranges,#carTools')].filter(b=>!bar.contains(b)&&(b===ranges||!ranges.contains(b)));
 const down=new Map();
 const watched=['power','service','hail','coach','callout','door','driveTools','slider','rim'].map(id=>document.getElementById(id));
 let signature='',shown='',reminder='';
 function place(o){
  const pad=race.querySelector('.pad').getBoundingClientRect();
  const safeTop=race.querySelector('.right').getBoundingClientRect().top;
  const edge=Math.max(8,Math.min(pad.left,innerWidth-pad.right)),bottom=Math.min(innerHeight-edge,pad.bottom||innerHeight-edge);
  const blocks=obstacles.map(b=>b.getBoundingClientRect()).filter(b=>b.width&&b.height);
  const pref=o.side==='Auto'?(race.classList.contains('swap')?.84:.16):({Left:.14,Right:.86,Center:.50})[o.side];
  const target=innerWidth*pref,base={Large:52,Standard:44,Small:38}[o.size];
  let best=Infinity,slot;
  for(const size of [base,38,32,28]){
   if(size>base)continue;
   for(const vertical of [false,true]){
    const w=(vertical?1:3)*size+8,h=(vertical?3:1)*size+8;
    if(w+edge*2>innerWidth)continue;
    const xs=[target-w/2,edge,innerWidth-edge-w],ys=[bottom-h,Math.max(safeTop,8)];
    for(const b of blocks){xs.push(b.left-w-5,b.right+5);ys.push(b.top-h-5,b.bottom+5)}
    for(const y of ys){
     if(y<Math.max(safeTop,8)||y+h>bottom+.1)continue;
     for(const a of xs){
      const x=Math.min(innerWidth-edge-w,Math.max(edge,a)),cx=x+w/2;
      const cost=Math.abs(cx-target)+Math.abs(y+h/2-innerHeight*.63)*.62+(vertical?52:0)+(Math.abs(cx-innerWidth/2)<innerWidth*.16&&y+h>innerHeight*.4&&y<innerHeight*.8?180:0);
      if(cost>=best||blocks.some(b=>x<b.right+3&&x+w>b.left-3&&y<b.bottom+3&&y+h>b.top-3))continue;
      best=cost;slot={x,y,size,vertical};
     }
    }
   }
   if(slot)break;
  }
  if(!slot){bar.hidden=true;return}
  bar.style.left=slot.x+'px';bar.style.top=slot.y+'px';
  bar.style.setProperty('--lampSize',slot.size+'px');
  bar.classList.toggle('vertical',slot.vertical);bar.hidden=false;
 }
 function hide(){
  signature=shown=reminder='';bar.dataset.suggest='';bar.hidden=true;dial.style.display='none';down.clear();
 }
 function show(g,playing){
  const s=g.lamps,o=s.o;
  if(!playing||!o.enabled||g.over||!g.seated){if(shown||signature)hide();return}
  const val=1+(s.mode+1)*4+g.indicator;
  if(shown!==val){
   shown=val;dial.style.display=o.dash?'':'none';
   dial.dataset.side=g.indicator;
   buttons.forEach((b,i)=>{
    const mode=[-1,2,1][i];
    b.setAttribute('aria-pressed',String(mode===s.mode));
    b.classList.toggle('lit',mode===g.indicator);
   });
  }
  if(!o.pin&&g.roam&&tools.hidden){bar.hidden=true;signature='';return}
  const gps=o.gps&&!s.mode&&g.trip?.turn||'';
  if(gps!==reminder){
   reminder=gps;
   const match=/^Turn (right|left) (?:ahead|in (\d+) m)/.exec(gps);
   bar.dataset.suggest=match&&+(match[2]||0)<=65?match[1]:'';
  }
  let hidden=0;
  for(let i=0;i<watched.length;i++)if(watched[i].hidden)hidden|=1<<i;
  const sig=[innerWidth,innerHeight,race.className,tools.hidden,ranges.hidden,ranges.style.left,
    ranges.style.top,ranges.style.getPropertyValue('--cell'),g.tx.pos,g.stopped,hidden,watched[3].textContent.length].join('|');
  if(signature!==sig&&!down.size){
   signature=sig;bar.style.setProperty('--rest',o.alpha/100);
   buttons[1].setAttribute('aria-keyshortcuts',o.key);
   place(o);
  }
 }
 function start(e,b,g){
  if(!bar.contains(b))return false;
  e.preventDefault();
  if(!down.has(e.pointerId)&&![...down.values()].includes(b)){
   down.set(e.pointerId,b);
   try{b.setPointerCapture(e.pointerId)}catch{}
   CityIndicators.press(g,Number(b.dataset.side),e.pointerId);
   show(g,true);
  }
  return true;
 }
 function end(e,g){
  if(!down.delete(e.pointerId))return false;
  CityIndicators.release(g,e.pointerId,e.type!=='pointerup');return true;
 }
 return {show,hide,start,end};
})();

;
// Ignition and restraint state belongs to the current vehicle, never to the save.
globalThis.Ignition=(()=>{
 'use strict';
 const available=g=>!!(g?.roam&&g.tx&&!g.over);
 const powered=g=>!g?.ignition||g.ignition.state==='RUNNING';
 const empty=g=>!!g.settings?.fuel&&g.trip?.fuel<=0;
 const startup=g=>g.bodyType==='bus'?1.9:g.bodyType==='van'?1.26:([.8,.69,1.08,.57][g.car]??1);
 const volume=o=>Number.isFinite(o.volume)?Math.min(1,Math.max(0,o.volume/100)):.75;
 function sound(g,name,seconds=0,belt=false){
  const s=g.ignition,o=belt?s.seatBelt:s.engine;
  if(o.soundEnabled===false||!volume(o))return;
  if(!belt&&(name==='shutdown'?o.shutdownSound:o.startupSound)===false)return;
  s.play(name,{bodyType:g.bodyType,car:g.car,duration:seconds,volume:volume(o)});
 }
 function hint(g,text){
  const s=g.ignition;
  if(!text||g.t<s.nextHint)return;
  s.notify(text);s.nextHint=g.t+2;
 }
 function clearWarning(s){
  s.warning=false;s.unbelted=0;s.nextChime=5;
 }
 function setBelt(g,belt,click=true){
  const s=g.ignition;
  if(s.belt===belt)return;
  s.belt=belt;clearWarning(s);
  if(click)sound(g,belt?'buckle':'unbuckle',0,true);
 }
 function buckle(g){
  const s=g?.ignition;
  if(!s?.seatBelt.enabled||!g.seated||g.over||g.t<s.beltAt)return false;
  s.beltAt=g.t+.25;setBelt(g,!s.belt);
  return true;
 }
 function reminder(g,dt){
  const s=g.ignition,b=s.seatBelt;
  if(!b.enabled||!b.reminderEnabled||s.belt||!powered(g)||!g.seated){clearWarning(s);return}
  const speed=g.speed*3.6,limit=b.warningSpeed||15;
  if(speed<limit-2){clearWarning(s);return}
  if(speed<limit&&!s.unbelted)return;
  s.unbelted+=dt;
  s.warning=s.unbelted>=5&&s.unbelted<35;
  if(s.warning&&s.unbelted>=s.nextChime){sound(g,'beltWarning',0,true);s.nextChime+=3}
 }
 function off(g){
  const s=g.ignition;
  s.state='OFF';s.elapsed=0;g.tx.rpm=0;g.tx.armed=false;
  clearWarning(s);
 }
 function resetVehicle(g){
  const s=g.ignition,t=g.tx;
  s.car=g.car;s.body=g.bodyType;s.changed=false;s.wasSeated=g.seated;s.autoEntry=g.seated;
  s.startAt=s.beltAt=s.nextHint=0;
  if(s.mode==='Classic'||!g.stopped){s.state='RUNNING';t.rpm=t.rpm||t.idle}
  else off(g);
  if(g.seated&&s.mode==='Realistic'&&s.state==='OFF'){
   // New, stationary vehicles start in a safe range. Never reverse motion here.
   if(!g.reverse){t.pos=t.type==='Manual'?'N':'P';t.armed=false}
  }
  setBelt(g,!!(s.seatBelt.enabled&&s.seatBelt.autoFasten&&g.seated),false);
 }
 function configure(g,options,play,notify){
  if(!available(g))return;
  const e=options?.engine||{},b=options?.seatBelt||{};
  const mode=['Realistic','Assisted'].includes(e.mode)?e.mode:'Classic';
  const s=g.ignition??={state:'RUNNING',belt:false,unbelted:0,warning:false,nextChime:5};
  const first=!s.mode;
  s.engine=e;s.seatBelt=b;s.mode=mode;s.play=play;s.notify=notify;
  if(first||s.car!==g.car||s.body!==g.bodyType)resetVehicle(g);
  if(mode==='Classic'){s.state='RUNNING';g.tx.rpm=g.tx.rpm||g.tx.idle}
  if(s.state==='OFF'||s.state==='ACCESSORY'||s.state==='IGNITION ON')g.tx.rpm=0;
  if(!b.enabled)setBelt(g,false,false);
  else if(b.autoFasten&&!s.autoFasten&&g.seated)setBelt(g,true,false);
  s.autoFasten=b.enabled&&b.autoFasten;
  if(!b.enabled||!b.reminderEnabled)clearWarning(s);
 }
 function begin(g){
  const s=g.ignition,t=g.tx;
  if(!g.stopped||empty(g))return false;
  s.state='STARTING';s.elapsed=0;s.duration=startup(g);
  t.rpm=0;t.armed=false;g.cruise=0;
  sound(g,'starter',s.duration);
  return true;
 }
 function shutdown(g){
  const s=g.ignition;
  s.state='STOPPING';s.elapsed=0;s.initialRPM=g.tx.rpm;
  // An old held pedal must not restart a deliberately stopped vehicle.
  s.awaitRelease=true;
  g.tx.armed=false;g.cruise=0;clearWarning(s);
  sound(g,'shutdown',.5);
 }
 function press(g){
  const s=g?.ignition,t=g?.tx;
  if(!available(g)||!g.seated||!s||s.mode==='Classic'||g.t<s.startAt)return false;
  if(s.state==='STARTING'||s.state==='STOPPING')return false;
  if(!g.stopped){hint(g,'Stop the vehicle before using the ignition');return false}
  s.startAt=g.t+.28;
  if(powered(g)){shutdown(g);return true}
  if(s.mode==='Realistic'){
   if(s.engine.requireBrake!==false&&!g.stopping){
    s.state=s.state==='OFF'?'ACCESSORY':s.state==='ACCESSORY'?'IGNITION ON':'OFF';
    sound(g,'ignitionClick');hint(g,'Hold Brake and press Start to run the engine');return true;
   }
   const manual=t.type==='Manual';
   if(t.pos!=='N'&&(manual||t.pos!=='P')){
    hint(g,manual?'Select Neutral to start':'Select Parking or Neutral to start');return false;
   }
  }
  if(empty(g)){hint(g,'Empty tank · Use the free reserve');return false}
  return begin(g);
 }
 function suspend(g){
  const s=g?.ignition;if(!s)return;
  if(s.state==='STARTING'||s.state==='STOPPING')off(g);
  s.warning=false;
 }
 function door(g,changed){
  const s=g.ignition;
  if(g.driver==='exit'){
   if(s.belt&&!s.seatBelt.autoRelease)hint(g,'Seat belt released for exit');
   setBelt(g,false);clearWarning(s);
   if(s.mode!=='Classic'&&(s.engine.autoStopOnExit||!powered(g))){
    if(powered(g))sound(g,'shutdown',.5);
    off(g);
   }
   s.wasSeated=false;
  }else if(changed)s.changed=true;
 }
 // Called before the existing transmission step. Returning false leaves
 // steering, brake, coasting, collisions and the driver's raw pedal intact.
 function tick(g,dt){
  const s=g.ignition,t=g.tx;
  if(!g.seated)return false;
  const entry=s.changed||!s.wasSeated||s.car!==g.car||s.body!==g.bodyType;
  if(s.changed||s.car!==g.car||s.body!==g.bodyType)resetVehicle(g);
  else if(entry){
   s.wasSeated=true;
   if(s.seatBelt.enabled&&s.seatBelt.autoFasten)setBelt(g,true);
  }
  if(s.seatBelt.enabled)reminder(g,dt);
  if(s.mode==='Classic'){
   s.autoEntry=false;
   if(empty(g)){s.state='OFF';t.rpm=0;g.gas=false;g.cruise=0;return false}
   s.state='RUNNING';return true;
  }
  if(!g.gas&&!g.rawGas)s.awaitRelease=false;
  if(powered(g)){
   if(!empty(g))return true;
   shutdown(g);
  }
  if(s.state==='STARTING'){
   if(empty(g)||!g.stopped)off(g);
   else{
    s.elapsed+=dt;
    const progress=Math.min(1,s.elapsed/s.duration);
    // Starter coupling turns the crank slowly until ignition catches.
    t.rpm=t.idle*(.28*Math.min(1,progress*6)+.72*Math.max(0,(progress-.72)/.28));
    if(progress>=1){
     s.state='RUNNING';t.rpm=t.idle;s.startAt=g.t+.4;
     t.inhibit=!!(g.gas||g.rawGas);sound(g,'engineStarted');
     if(t.inhibit)hint(g,'Engine started · Release gas before driving');
    }
   }
  }else if(s.state==='STOPPING'){
   s.elapsed+=dt;t.rpm=s.initialRPM*Math.max(0,1-s.elapsed/.5);
   if(s.elapsed>=.5)off(g);
  }else if(g.gas&&!s.awaitRelease||s.autoEntry||entry){
   if(s.mode==='Assisted'&&s.engine.autoStart!==false&&g.stopped&&!empty(g))begin(g);
   else if(g.gas)hint(g,empty(g)?'Empty tank · Use the free reserve':'Start the engine to accelerate');
  }
  s.autoEntry=false;
  t.armed=false;g.gas=false;g.cruise=0;
  return false;
 }
 return {available,powered,configure,press,buckle,tick,door,suspend};
})();

;
// Passive bumper probes for the metric Free Roam world. No collision or AI callbacks.
globalThis.ParkAssist=(()=>{
 'use strict';
 const sectors=new Float64Array(8).fill(Infinity),zones=new Uint8Array(8);
 const result={active:false,front:false,rear:false,distance:Infinity,zone:0,segments:sectors,zones,index:-1};
 const empty=[],pool=[],buildings=new Map();
 let used=0,clock=0,target=null,mask=0,buzz=0;
 const key=(x,z)=>Math.floor(x/16)*128+Math.floor(z/16);
 // Static footprints are indexed once. Eight metres covers a bus half length + max probe.
 function indexScenery(){
  for(const list of [District.blocks,District.trees])for(const b of list){
   const w=b.w||.32,d=b.d||.32;
   for(let i=Math.floor((b.x-w-8)/16);i<=Math.floor((b.x+w+8)/16);i++)
    for(let j=Math.floor((b.z-d-8)/16);j<=Math.floor((b.z+d+8)/16);j++){
     const k=i*128+j;if(!buildings.has(k))buildings.set(k,[]);
     buildings.get(k).push(b);
    }
  }
 }
 function obstacle(x,z,w,d,yaw=0){
  const a=pool[used]??={};used++;
  a.x=x;a.z=z;a.w=w;a.d=d;a.cos=Math.cos(yaw);a.sin=Math.sin(yaw);
 }
 // Same half-extents as insideVehicle in roam.js. A negative depth means a circle.
 function width(v){return v.ambulance||v.bodyType==='bus'?1.15:v.bodyType==='van'?1.05:1}
 function length(v){return v.ambulance?2.92:v.bodyType==='bus'?3.7:v.bodyType==='van'?2.6:2.05}
 function nearby(g,v){
  return v&&v!==g&&v.visible!==false&&!v.hidden&&Math.abs(v.x-g.x)<12&&Math.abs(v.z-g.z)<12&&!separated(g,v);
 }
 function vehicle(g,v){
  if(nearby(g,v))obstacle(v.x,v.z,width(v),length(v),v.yaw);
 }
 function person(g,v,r=.33){if(nearby(g,v))obstacle(v.x,v.z,r,-1)}
 function collect(g){
  used=0;
  const l=g.life;
  if(!buildings.size)indexScenery();
  for(const b of buildings.get(key(g.x,g.z))||empty)obstacle(b.x,b.z,b.w||.32,b.d||.32);
  const f=CityDetails.fountain;
  if(nearby(g,f))obstacle(f.x,f.z,f.r,-1);
  // The traffic grid's near() method mutates a shared AI query buffer. Read cells directly.
  if(l.grid?.cells.size){
   const k=l.grid.key(g.x,g.z);
   for(let i=-128;i<=128;i+=128)for(let j=-1;j<=1;j++)
    for(const v of l.grid.cells.get(k+i+j)||empty)vehicle(g,v);
  }else for(const v of l.cars)vehicle(g,v);
  for(const v of l.parked)vehicle(g,v);
  vehicle(g,g.parkedPlayer);
  for(const v of g.patrol?.units||empty){vehicle(g,v);person(g,v.officer)}
  const police=l.trafficPolice?.unit;
  vehicle(g,police);person(g,police?.officer,.4);
  for(const v of l.rescues){
   vehicle(g,v);person(g,v.medic);person(g,v.partner);person(g,v.handoff);person(g,v.cot,1.1);
  }
  for(const p of l.people)person(g,p);
  for(const a of l.gates){
   if(Math.abs(g.x-a.x)>8||Math.abs(g.z-a.z)>20)continue;
   const s=a.side*a.lane;
   obstacle(a.x,a.z-s*10.12,.37,.325);
   if(!a.broken&&a.open<=.93)obstacle(a.x,a.z-s*5.5,.09,5.5);
  }
 }
 // Project a unit ray into the obstacle's frame and clip it against the two slabs.
 function hit(a,x,z,u,v){
  x-=a.x;z-=a.z;
  if(a.d<0){
   const b=x*u+z*v,c=x*x+z*z-a.w*a.w;
   if(c<=0)return 0;
   return b>=0||b*b<c?Infinity:-b-Math.sqrt(b*b-c);
  }
  const px=x*a.cos-z*a.sin,pz=x*a.sin+z*a.cos,
        dx=u*a.cos-v*a.sin,dz=u*a.sin+v*a.cos;
  let lo=0,hi=Infinity;
  if(Math.abs(dx)<1e-8){if(Math.abs(px)>a.w)return Infinity}
  else{
   const t=-px/dx,r=Math.abs(a.w/dx);
   lo=Math.max(lo,t-r);hi=t+r;if(hi<lo)return Infinity;
  }
  if(Math.abs(dz)<1e-8){if(Math.abs(pz)>a.d)return Infinity}
  else{
   const t=-pz/dz,r=Math.abs(a.d/dz);
   lo=Math.max(lo,t-r);hi=Math.min(hi,t+r);
  }
  return lo>hi?Infinity:lo;
 }
 function blocked(g,x,z){
  return g.world&&z>610?North.solid(x,z,0):!Harbor.contains(x,z,0,g.lower);
 }
 function cast(g,x,z,u,v,limit,boundary){
  let d=Infinity;
  for(let i=0;i<used&&d>0;i++)d=Math.min(d,hit(pool[i],x,z,u,v));
  // Clip against the existing curved highway/bridge boundaries and North Beacon geometry.
  // Step below the narrowest rail thickness, then refine the first crossing to <1 cm.
  if(boundary&&d>0){
   const max=Math.min(limit,d);
   for(let t=0;;t=Math.min(max,t+.2)){
    if(blocked(g,x+t*u,z+t*v)){
     let a=Math.max(0,t-.2),b=t;
     for(let i=0;i<5;i++){
      const m=(a+b)*.5;if(blocked(g,x+m*u,z+m*v))b=m;else a=m;
     }
     d=b;break;
    }
    if(t>=max)break;
   }
  }
  return d<=limit+1e-7?d:Infinity;
 }
 const cuts=[Infinity,1.5,1,.6,.3];
 function zone(d,old){
  if(!Number.isFinite(d))return 0;
  let z=1;
  // Immediate escalation. Release each band with a 4 cm hysteresis margin.
  while(z<5&&d<=cuts[z]+(old>z?.04:1e-7))z++;
  return z;
 }
 function sample(g,bits,o){
  collect(g);
  const w=width(g),l=length(g),s=Math.sin(g.yaw),c=Math.cos(g.yaw);
  const boundary=Math.abs(g.x)>339||Math.abs(g.z)>339||
    (Math.abs(g.x)<21&&Math.abs(Math.abs(g.z)-168)<73)||
    (Math.abs(g.z)<21&&Math.abs(Math.abs(g.x)-168)<73);
  let min=Infinity,index=-1;
  for(let i=0;i<8;i++){
   const half=i<4?1:-1,j=i%4;
   let d=Infinity;
   if(bits&(half>0?1:2)){
    const limit=Math.min(4,Math.max(.5,half>0?o.frontRange??1.5:o.rearRange??2));
    const x=g.x+half*l*s,z=g.z+half*l*c;
    // A row of points covers the bumper face. The two outer sensors fan out by 32°.
    for(let k=0;k<5;k++){
     const off=w*((j*5+k+.5)/10-1);
     d=Math.min(d,cast(g,x+c*off,z-s*off,s*half,c*half,limit,boundary));
    }
    if(j===0||j===3){
     const dir=j===0?-1:1;
     for(let k=0;k<=4;k++){
      const a=g.yaw+half*dir*k*.14;
      d=Math.min(d,cast(g,x+c*w*dir,z-s*w*dir,Math.sin(a)*half,Math.cos(a)*half,limit,boundary));
     }
    }
   }
   const old=sectors[i];
   if(d<min){min=d;index=i}
   // Never smooth a closing gap, hide stale obstacles, or defer urgent alerts.
   sectors[i]=d>old&&d-old<.08?(d+old)*.5:d;
   zones[i]=zone(d,zones[i]);
  }
  result.distance=min;result.index=index;result.zone=index<0?0:zones[index];
  result.front=index>=0&&index<4;result.rear=index>=4;
 }
 function hide(){
  if(result.active){
   result.active=result.front=result.rear=false;result.distance=Infinity;result.zone=0;
   result.index=-1;sectors.fill(Infinity);zones.fill(0);
   target=null;mask=clock=buzz=0;
   if(panel)panel.hidden=true;signature='';reflow=0;
  }
  return result;
 }
 function update(g,dt,o,manual=false){
  if(!o?.enabled||!g?.roam||!g.seated||!g.life||g.over)return hide();
  if(g!==target){hide();target=g}
  const kmh=Math.abs(g.speed)*3.6,start=o.speed??12;
  if(kmh>=(result.active?start+6:start))return hide();
  const pos=g.tx?.pos??(g.reverse?'R':'D');
  const bits=manual?3:pos==='R'&&o.rear!==false?2:(pos==='D'||pos==='M')&&o.front!==false?1:0;
  if(!bits)return hide();
  clock-=dt;buzz-=dt;
  if(clock<=0||mask!==bits){
   if(mask!==bits){clock=0;zones.fill(0);sectors.fill(Infinity)}
   mask=bits;clock=Math.max(0,clock+1/18);
   const prev=result.zone;
   result.active=true;sample(g,bits,o);
   if((o.haptic||o.haptics)&&result.zone===5&&prev!==5&&buzz<=0){
    try{globalThis.navigator?.vibrate?.(24)}catch{}
    buzz=1.5;
   }
   if(typeof document!=='undefined')render(g,o);
  }else if(reflow===0&&typeof document!=='undefined')render(g,o);
  return result;
 }
 let panel,arcs,readout,vehicleBody,status,signature='',reflow=0,prevType;
 const colors=['#39465d','#43dfb4','#b4ee78','#ffd555','#ff933f','#ff4968'];
 function create(){
  panel=document.createElement('div');panel.id='parkRadar';panel.hidden=true;
  panel.setAttribute('role','img');
  let beams='';
  for(let i=0;i<8;i++){
   const j=i%4-2;
   let paths='';
   for(let k=0;k<3;k++){
    const w=11+4*k,y=29-8*k,a=j*w+1.5,b=(j+1)*w-1.5;
    paths+='<path d="M'+a+' '+(y+a*a*.006)+' Q'+(a+b)/2+' '+(y+a*b*.006)+' '+b+' '+(y+b*b*.006)+'"/>';
   }
   beams+='<g transform="translate(48 '+(i<4?0:136)+') scale(1 '+(i<4?1:-1)+')">'+paths+'</g>';
  }
  panel.innerHTML='<small></small><svg viewBox="0 0 96 136" aria-hidden="true">'+
   '<g fill="none" stroke-width="5" stroke-linecap="round">'+beams+'</g>'+
   '<g transform="translate(48 68)"><path fill="#b3cbdc" stroke="#f7faff" stroke-width="1.6" d="M-14-22Q-14-30 0-30T14-22L15 20Q15 29 10 29H-10Q-15 29-15 20Z"/>'+
   '<path fill="#162336" d="M-12-17Q0-21 12-17L9-7H-9ZM-10 14H10L12 21Q0 24-12 21ZM-13-12L-10-5V10L-13 16ZM13-12L10-5V10L13 16Z"/>'+
   '<path fill="#e0edf6" d="M-8-5H8V12H-8Z"/><path stroke="#ff5c7c" stroke-width="3" d="M-11 26h6m10 0h6"/>'+
   '<path stroke="#fff" stroke-width="3" d="M-11-24h6m10 0h6"/><path fill="#293f5c" d="M-5 6 0-1 5 6Z"/></g></svg><b></b>';
  document.getElementById('race').append(panel);
  arcs=panel.querySelector('svg').firstElementChild.children;
  vehicleBody=panel.querySelector('svg').lastElementChild;
  status=panel.firstElementChild;readout=panel.lastElementChild;
 }
 function layout(position,expanded){
  if(!panel)return;
  const race=document.getElementById('race');
  const bounds=race.getBoundingClientRect();
  const obstacles=Array.from(race.querySelectorAll('#dash button,#speed,#slider,#rim,#coach,#callout,#gps,#progress,#heat,#rules,#signalBar,#ranges,#carTools,#driveTools,#realStatus,#realDock,#realDock button,.scores')).map(el=>el.getBoundingClientRect()).filter(r=>r.width&&r.height);
  // Keep the car and the central sight line clear, even if an expanded display has to shrink.
  obstacles.push({left:bounds.width*.40,right:bounds.width*.60,top:bounds.height*.39,bottom:bounds.height*.81});
  if(race.classList.contains('pursuit')||document.getElementById('gear').classList.contains('reverse'))
   obstacles.push({left:bounds.width*.34,right:bounds.width*.66,top:0,bottom:bounds.height*.18});
  const pad=race.querySelector('.pad').getBoundingClientRect(),
    top=Math.max(8,race.querySelector('.right').getBoundingClientRect().top),
    edge=Math.max(8,Math.min(pad.left,bounds.width-pad.right)),bottom=Math.min(bounds.height-edge,pad.bottom||bounds.height-edge);
  const pref=({Left:.08,Right:.92,Center:.50})[position]??(race.classList.contains('swap')?.12:.88);
  let best=Infinity;
  for(const [w,h] of [[118,170],[84,118],[66,91],[52,74]]){
   if(!expanded&&w>84)continue;
   const xs=[edge,bounds.width*pref-w/2,bounds.width-edge-w],ys=[top,bottom-h,bounds.height*.53-h/2];
   for(const b of obstacles){xs.push(b.left-w-5,b.right+5);ys.push(b.top-h-5,b.bottom+5)}
   for(const y of ys){
    if(y<top||y+h>bottom)continue;
    for(const x of xs){
     if(x<edge||x+w>bounds.width-edge)continue;
     const cost=Math.abs(x+w/2-bounds.width*pref)+Math.abs(y+h/2-bounds.height*.53)*.73
      +(y<bounds.height*.34?65:0);
     if(cost>=best||obstacles.some(b=>x<b.right+3&&x+w>b.left-3&&y<b.bottom+3&&y+h>b.top-3))continue;
     best=cost;panel.style.left=x+'px';panel.style.top=y+'px';
     panel.style.width=w+'px';panel.style.height=h+'px';panel.dataset.size=w;
    }
   }
   if(best!==Infinity)break;
  }
  panel.hidden=best===Infinity;
 }
 function render(g,o){
  if(!panel)create();
  // Cache layout between HUD changes. New panels and gear strips have priority.
  if(--reflow<=0){
   reflow=4;
   const sig=[innerWidth,innerHeight,o.display,o.position,document.getElementById('race').className];
   for(const id of ['realDock','realStatus','signalBar','slider','ranges','carTools','coach','callout','service','power','driveTools','door','rim']){
    const el=document.getElementById(id);
    if(el)sig.push(el.hidden?'':el.style.cssText+el.className);
   }
   const next=sig.join('|');
   if(next!==signature){signature=next;layout(o.position,o.display==='Expanded')}
  }
  if(panel.hidden)return;
  if(prevType!==g.bodyType){
   prevType=g.bodyType;
   vehicleBody.setAttribute('transform','translate(48 68) scale('+(prevType==='bus'?.72:prevType==='van'?.86:1)+' 1)');
  }
  const opacity=String(o.opacity>1?o.opacity/100:o.opacity??1);
  if(panel.style.opacity!==opacity)panel.style.opacity=opacity;
  for(let i=0;i<8;i++){
   const el=arcs[i],z=zones[i],v=String(mask&(i<4?1:2)?z:-1);
   if(el.dataset.zone===v)continue;
   el.dataset.zone=v;el.setAttribute('stroke',colors[z]);
  }
  const side=result.rear?'REAR':result.front?'FRONT':mask===3?'PARK':mask===2?'REAR':'FRONT';
  const label=(result.zone===5?'STOP':side)+(o.soundEnabled===false?' ×':'');
  const value=!result.zone?'CLEAR':o.distance===false?['','FAR','NEAR','CLOSE','SLOW',side][result.zone]:result.distance.toFixed(2)+' m';
  if(readout.textContent!==value||status.textContent!==label){
   status.textContent=label;readout.textContent=value;
   panel.setAttribute('aria-label',side+' parking sensors, '+value+(o.soundEnabled===false?', muted':''));
  }
  const z=String(result.zone);
  if(panel.dataset.zone!==z){panel.dataset.zone=z;panel.style.setProperty('--zone',colors[result.zone]||colors[1])}
 }
 if(typeof document!=='undefined'&&document.getElementById('race'))create();
 return {update,hide,layout:()=>{signature='';reflow=0}};
})();

;
// Mirrors reuse the city pass's buffers, weather, actors and depth-tested lights.
// The main WebGL canvas is offscreen. Use a small scissored part of it BEFORE
// the forward pass, then composite only that area into each glass. This avoids
// third-party contexts, GPU readbacks, retained framebuffer attachments and any
// second update of the driving simulation.
globalThis.RealMirrors=(()=>{
 'use strict';
 const clamp=(v,lo,hi)=>Math.max(lo,Math.min(v,hi));
 const limited=(v,d,lo,hi)=>Number.isFinite(v)?clamp(v,lo,hi):d;
 const overhead=g=>g.world?.camera==='Top down'||g.world?.camera==='Angled map';
 const widths=[128,256,384,512],rates=[10,15,24,30];
 const cameras=[],anchor={x:0,z:0,lower:false};
 let owner,notice,dirty=true,active=false,lastMask=0,frame=0,skip=false;
 let tier=1,avg=0,samples=0,rotation=0,lastView=null;
 const obstacles='#dash button,#speed,#rim,#slider,#coach,#rules,#callout,#signalBar,#progress,#heat,.scores,#ranges,#carTools,#driveTools,#realDock button,#realStatus,#parkRadar';
 function mount(){
  const race=document.getElementById('race'),dash=document.getElementById('dash');
  for(const side of [0,-1,1]){
   const name=side<0?'left':side>0?'right':'rear';
   const el=document.createElement('canvas');
   el.id=name+'Mirror';el.className='real-mirror';el.setAttribute('role','img');
   el.setAttribute('aria-label',name+' mirror');
   el.style.cssText='position:fixed;pointer-events:none;box-sizing:border-box;background:#171c2b;visibility:hidden;border-radius:'+
    (side<0?'30% 12% 18% 35%':side>0?'12% 30% 35% 18%':'13px')+';box-shadow:0 3px 6px #070d2199';
   el.width=el.height=0;el.hidden=true;
   race.insertBefore(el,dash);
   cameras.push({el,side,ctx:el.getContext('2d',{alpha:false}),due:0,on:false});
  }
  notice=document.createElement('span');notice.id='mirrorState';notice.hidden=true;
  notice.style.cssText='pointer-events:none;position:fixed;white-space:nowrap;color:#eff9ff;background:#10182ae6;border-radius:9px;text-align:center;font:700 11px/24px Chakra,system-ui';
  race.insertBefore(notice,dash);
  // Watch only dimensions, visibility and anchor changes, never changing
  // speed/RPM values, countdown text or wheel transforms.
  const mo=new MutationObserver(records=>{
   if(!dirty&&records.some(r=>r.oldValue!==r.target.getAttribute(r.attributeName)))dirty=true;
  });
  const config={attributes:true,attributeOldValue:true,attributeFilter:['hidden','style','class']};
  mo.observe(race,config);
  const ro=typeof ResizeObserver!=='undefined'?new ResizeObserver(()=>{dirty=true}):null;
  for(const el of race.querySelectorAll(obstacles+',#realDock,#tripTools')){
   mo.observe(el,config);
   ro?.observe(el);
  }
 }
 function hide(m){
  m.el.hidden=true;m.el.style.visibility='hidden';m.on=false;m.due=0;
  if(m.el.width)m.el.width=m.el.height=0;
 }
 function clear(){
  if(!active)return;
  for(const m of cameras)hide(m);
  if(lastView)lastView.mirrorFrustum=null;
  notice.hidden=true;active=false;owner=null;lastView=null;frame=0;dirty=true;skip=false;
 }
 // Reserve occupied HUD rectangles first. Fit glass in the remaining skyline
 // with a preference for its actual side and a clear central driving corridor.
 function layout(g,view,o,mask,warning){
  const W=innerWidth,H=innerHeight;
  const blocks=[];
  for(const el of document.querySelectorAll(obstacles)){
   const r=el.getBoundingClientRect();
   if(r.width&&r.height)blocks.push(r);
  }
  const edge=Math.max(6,Math.min(W*.07,W-document.querySelector('#dash .right').getBoundingClientRect().right));
  const inset=Math.max(6,view.inset||0);
  function reserve(x,y,w,h){blocks.push({left:x,top:y,right:x+w,bottom:y+h})}
  if(view.rescue){
   const r=view.rescue;reserve(r.left,r.top,r.width,r.height);
  }
  if(mask&8)reserve(.345*W,.03*H,.31*W,.14*H);
  const upper=o.position==='upper',lower=o.position==='lower';
  const scale=limited(o.size,100,60,150)/100;
  function fit(side,width,aspect){
   const targetY=H*(lower?(side?.36:.22):upper?.03:side?.18:.05);
   let best=Infinity,chosen;
   for(const k of [1,.84,.68,.54]){
    const w=Math.round(width*k),h=Math.round(w/aspect);
    if(w<(side?45:65)||h<22)break;
    const idealX=side<0?edge:side>0?W-edge-w:(W-w)*.5;
    const floor=Math.max(inset,targetY);
    const xs=[idealX],ys=[floor,inset];
    for(const r of blocks){
     xs.push(r.left-w-5,r.right+5);
     ys.push(r.top-h-5,r.bottom+5);
    }
    for(const y of ys){
     if(y<inset||y+h>(side?.51:.35)*H)continue;
     for(const x of xs){
      if(x<edge||x+w>W-edge+.1)continue;
      if(side<0&&x+w>W*.45||side>0&&x<W*.55||!side&&Math.abs(x-idealX)>W*.18)continue;
      if(y+h>H*.31&&x<W*.62&&x+w>W*.38)continue;
      const score=Math.abs(x-idealX)+Math.abs(y-floor)+(1-k)*width*1.25;
      if(score>=best||blocks.some(r=>x<r.right+3&&x+w>r.left-3&&y<r.bottom+3&&y+h>r.top-3))continue;
      best=score;chosen={x,y,w,h};
     }
    }
   }
   if(chosen)reserve(chosen.x,chosen.y,chosen.w,chosen.h);
   return chosen;
  }
  const place=(el,s)=>{
   Object.assign(el.style,{left:s.x+'px',top:s.y+'px',width:s.w+'px',height:s.h+'px'});
   el.hidden=false;
  };
  let count=0;
  for(let i=0;i<cameras.length;i++){
   const m=cameras[i],el=m.el;
   const desired=m.side?Math.min(185,W*.22,H*.30):Math.min(277,W*.34,H*.45);
   const aspect=m.side?1.9:3.05;
   const slot=(mask&(1<<i))&&fit(m.side,Math.max(m.side?65:94,desired)*scale,aspect);
   if(!slot){if(m.on)hide(m);continue}
   if(!m.on){m.due=0;m.on=true}
   m.aspect=slot.w/slot.h;count++;
   el.style.border=o.frame==='plain'?'1px solid #deedff66':'3px ridge #76859a';
   el.style.opacity=limited(o.opacity,100,35,100)/100;
   const brightness=limited(o.brightness,100,50,150);
   el.style.filter=brightness===100?'none':'brightness('+brightness+'%)';
   place(el,slot);
  }
  if(warning&&!count){
   const slot=fit(0,145,6);
   notice.hidden=!slot;
   if(slot){notice.textContent=warning;place(notice,slot)}
  }else notice.hidden=true;
 }
 function sync(g,view,playing){
  const o=g?.settings?.vehicleRealism?.mirrors;
  if(!playing||!g?.roam||g.mirrorsOff||!g.seated||g.over||!o?.enabled||
    o.when==='cockpit'&&!view.cockpit||
    o.when==='parking'&&!g.reverse&&Math.abs(g.speed)>3.34){
   clear();return;
  }
  if(!notice)mount();
  const covered=!!((g.reverse&&(!g.tx||g.tx.pos==='R'&&g.tx.o.camera))||g.patrol?.active);
  const blocked=g.bodyType==='bus'||g.bodyType==='van'||g.bodyType==='truck'||g.ambulance;
  let mask=({all:7,rear:1,sides:6,left:2,right:4})[o.mode]??7;
  if(covered||blocked)mask&=6;
  const unavail=overhead(g)||!view.cityMesh||view.cityMesh.mirrorFailed;
  if(unavail)mask=16;
  if(covered)mask|=8;
  if(view.rescue)mask|=32;
  if(blocked)mask|=64;
  if(lastMask!==mask||owner!==g||lastView!==view.cityMesh){
   dirty=true;owner=g;lastMask=mask;lastView=view.cityMesh;
   for(const m of cameras)m.due=0;
  }
  active=true;
  if(dirty){
   dirty=false;
   layout(g,view,o,mask,unavail?'Mirrors require 3D':blocked&&!covered?'Use side mirrors':'');
  }
 }
 // The shared VBO is ordered by feature. Group contiguous triangles into
 // conservative XZ bounding circles. Never duplicate vertices or actor meshes.
 const span=120;
 function bounds(data,out){
  const needed=3*Math.ceil(data.length/(7*span));
  if(!out||out.length<needed)out=new Float32Array(needed);
  let n=0;
  for(let i=0;i<data.length;){
   let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity;
   const end=Math.min(i+7*span,data.length);
   for(;i<end;i+=7){
    const x=data[i],z=data[i+2];
    x0=Math.min(x0,x);z0=Math.min(z0,z);x1=Math.max(x1,x);z1=Math.max(z1,z);
   }
   out[n++]=(x0+x1)/2;out[n++]=(z0+z1)/2;
   out[n++]=.5*Math.hypot(x1-x0,z1-z0)+.3; // also covers wind sway
  }
  return out;
 }
 class Frustum{
  constructor(mesh){
   this.gl=mesh.gl;this.fixed=mesh.mirrorBounds;
   this.multi=mesh.gl.getExtension('WEBGL_multi_draw');
  }
  prepare(actors){
   this.dynamic=bounds(actors,this.dynamic);
   const n=Math.max(this.dynamic.length,this.fixed.length)/3;
   if(this.multi&&(!this.starts||this.starts.length<n)){
    this.starts=new Int32Array(n);this.counts=new Int32Array(n);
   }
  }
  aim(angle,f,far,x=anchor.x,z=anchor.z){
   this.x=x;this.z=z;
   this.sn=Math.sin(angle);this.cs=Math.cos(angle);this.f=f;
   this.far=far;this.edge=Math.sqrt(1+f*f);
  }
  draw(count,fixed){
   const a=fixed?this.fixed:this.dynamic,gl=this.gl;
   let start=-1,runs=0;
   for(let i=0,k=0;i<count;i+=span,k+=3){
    const x=a[k]-this.x,z=a[k+1]-this.z,r=a[k+2],depth=x*this.sn+z*this.cs;
    const visible=depth+r>0&&depth-r<this.far&&Math.abs(x*this.cs-z*this.sn)*this.f<depth+r*this.edge;
    if(visible&&start===-1)start=i;
    if(start>=0&&(!visible||i+span>=count)){
     const len=(visible?count:i)-start;
     if(this.multi){
      this.starts[runs]=start;this.counts[runs]=len;runs++;
     }else gl.drawArrays(gl.TRIANGLES,start,len);
     start=-1;
    }
   }
   if(runs)this.multi.multiDrawArraysWEBGL(gl.TRIANGLES,this.starts,0,this.counts,0,runs);
  }
 }
 function render(mesh,view,g,actors,draw){
  if(!active||g.mirrorsOff||owner!==g||mesh!==lastView||mesh.mirrorFailed)return;
  const o=g.settings.vehicleRealism.mirrors,now=performance.now();
  const elapsed=now-frame;frame=now;
  if(elapsed>0&&elapsed<1600){
   avg=avg*.92+elapsed*.08;
   if(++samples===45){
    if(avg>29)tier=Math.max(0,tier-1);
    if(avg<19)tier=Math.min(2,tier+1);
    samples=0;
   }
  }
  const q=g.settings.quality==='low'||g.settings.batterySaver?0:
   ({low:0,medium:1,high:2,ultra:3})[o.quality]??tier;
  // At sustained low frame rates, alternate a glass update with a normal
  // frame. Rotate fairly and never defer an empty view or a large turn.
  const turning=Math.abs(g.yawRate||0)>.48;
  const throttle=avg>42&&(q===0||o.quality==='adaptive')&&!turning;
  if(throttle&&skip&&cameras.every(m=>!m.on||m.due)){skip=false;return}
  skip=throttle;
  const hz=Math.min(rates[q],limited(o.refreshRate,15,5,30));
  let available=(q>=2&&hz>20)?2:1;
  const {gl,canvas}=mesh;
  let frustum;
  for(let step=0;step<3&&available;step++){
   const m=cameras[rotation];rotation=(rotation+1)%3;
   if(!m.on||m.due>now)continue;
   available--;
   if(!frustum){
    frustum=mesh.mirrorFrustum??=new Frustum(mesh);
    frustum.prepare(actors);
   }
   const w=Math.floor(Math.min(widths[q],canvas.width,canvas.height*m.aspect));
   const h=Math.round(w/m.aspect),el=m.el;
   if(!w||!h)continue;
   if(el.width!==w||el.height!==h){el.width=w;el.height=h}
   const van=g.bodyType==='van',bus=g.bodyType==='bus';
   const height=bus?2.25:van?1.78:1.38;
   const dx=m.side*(bus?1.31:van?1.19:1.11),dz=bus?2.53:van?1.43:.61;
   const sn=Math.sin(g.yaw),cs=Math.cos(g.yaw);
   anchor.x=g.x+cs*dx+sn*dz;anchor.z=g.z-sn*dx+cs*dz;anchor.lower=g.lower;
   const angle=g.yaw+Math.PI-m.side*.53;
   // Negative horizontal focal length cancels the backwards camera's X
   // inversion. Objects on the driver's left remain on the left of the glass.
   const f=1/Math.tan(limited(o.fov,84,55,110)*Math.PI/360);
   gl.enable(gl.SCISSOR_TEST);gl.scissor(0,0,w,h);gl.viewport(0,0,w,h);
   const dark=g.darkness??+(g.settings.timeOfDay==='night');
   gl.clearColor(.76-dark*.68,.47-dark*.35,.56-dark*.3,1);
   gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
   mesh.clipBias??=gl.getUniformLocation(mesh.program,'clipBias');
   const far=limited(o.distance,100,20,240);
   gl.uniform1f(mesh.clipBias,.46/far-.001);
   frustum.aim(angle,f,far);
   draw(w,h,angle,height,-f,f*m.aspect,m.side?.43:.29,anchor,frustum);
   m.ctx.drawImage(canvas,0,canvas.height-h,w,h,0,0,w,h);
   if(!m.due)el.style.visibility='visible';
   m.due=now+1000/hz-.5;
  }
 }
 function cityClip(mesh){
  const clip=new Frustum(mesh);
  clip.prepare(new Float32Array(0));
  return clip;
 }
 return {render,sync,bounds,cityClip,failed(mesh){mesh.mirrorFailed=true;dirty=true}};
})();

;
// Opt-in controls for the continuous city simulation. Never migrate the profile.
globalThis.VehicleRealism=(()=>{
 'use strict';
 const yes=[true,false],no=[false,true],volume=[75,100,25,50],sizes=[100,115,85],opacity=[100,75,50,90];
 const keys=['T','O','6','7','8','9','0'],groups=['engine','seatBelt','mirrors','parkingSensors','controls'];
 const titles=['Ignition','Seat belt','Mirrors','Parking sensors','Controls & keys'];
 const schema={
  engine:{
   mode:['Ignition',['Classic','Assisted','Realistic'],'Classic keeps existing starts. Assisted can start on entry. Realistic starts with the engine off.'],
   autoStart:['Automatic start',yes,'Starts on entry or on Gas. Release Gas after ignition before driving.'],
   requireBrake:['Require brake',yes,'Hold Brake in P or N to start. Use N for a manual. Without the brake, cycle the accessories and ignition.'],
   autoStopOnExit:['Stop on exit',no,'Shut down when leaving a parked vehicle.'],
   soundEnabled:['Engine sound',yes],startupSound:['Starter sound',yes],shutdownSound:['Shutdown sound',yes],idleSound:['Idle sound',yes],
   volume:['Engine volume %',volume],pin:['Pin ignition',yes,'Keep the start button in view when the panel is closed.']
  },
  seatBelt:{
   enabled:['Seat belt',no,'Fines only in Realistic Police Mode. Handling stays the same.'],autoFasten:['Fasten on entry',no],
   autoRelease:['Release on exit',yes,'Manual exits always require unfastening first.'],
   reminderEnabled:['Driving reminder',yes],warningSpeed:['Reminder speed · km/h',[15,20,25,5,10]],
   soundEnabled:['Reminder sound',yes],volume:['Belt volume %',volume],dash:['Dashboard symbol',yes],pin:['Pin buckle',no]
  },
  mirrors:{
   enabled:['Live mirrors',no,'Requires 3D Free Roam. Canvas and overhead cameras keep the original view.'],
   mode:['Views',['all','rear','sides','left','right'],'Enclosed vans and buses use exterior views.'],
   when:['Show',['always','cockpit','parking']],quality:['Detail',['adaptive','low','medium','high','ultra'],'Higher detail uses more GPU time. Battery saver limits quality.'],
   refreshRate:['Refresh limit · FPS',[15,24,30,10]],distance:['View distance · m',[100,140,60,40]],
   fov:['Field of view · °',[84,96,110,68]],brightness:['Brightness %',[100,115,130,70,85]],
   size:['Size %',sizes],opacity:['Opacity %',opacity],position:['Placement',['auto','upper','lower']],
   frame:['Frame',['metal','plain']],pin:['Pin mirror switch',no]
  },
  parkingSensors:{
   enabled:['Parking sensors',no,'Warnings only. The driver controls steering, acceleration and braking.'],
   front:['Automatic front scan',yes],rear:['Automatic reverse scan',yes],
   frontRange:['Front range · m',[1.5,2,2.5,1]],rearRange:['Rear range · m',[2,2.5,3,1.5]],speed:['Low speed limit · km/h',[12,15,18,6,9]],
   soundEnabled:['Warning beeps',yes],volume:['Warning volume %',volume],
   distance:['Distance readout',yes],display:['Display',['Compact','Expanded']],
   position:['Panel position',['Auto','Left','Right','Center']],opacity:['Panel opacity',[1,.85,.7,.55]],
   haptic:['Vibration',no,'On supported devices.'],pin:['Pin parking controls',no]
  },
  controls:{
   position:['Button position',['Auto','Left','Center','Right'],'Uses nearby open space around your existing controls.'],
   size:['Button size %',sizes],opacity:['Button opacity %',opacity],haptic:['Button vibration',no],
   start:['Ignition key',keys],belt:['Buckle key',keys],mirror:['Mirror key',keys],sensor:['Sensor key',keys],mute:['Parking sound key',keys]
  }
 };
 const presets={classic:'Classic',casual:'Casual',full:'Full',custom:'Custom'};
 const desc={
  classic:'Original driving controls and automatic starts.',
  casual:'Assisted starts, automatic buckling and low-speed parking alerts.',
  full:'Manual ignition, manual buckling, live mirrors and parking alerts.',
  custom:'Choose each feature separately below.'
 };
 const paths=[
 '<path d="M12 3v9M7 6a9 9 0 1 0 10 0"/>',
 '<circle cx="9" cy="4" r="2.3"/><path d="m4 19 4-10h5l4 6v5M4 16l14 4M4 18 20 4"/>',
 '<path d="M5 6h14c2 0 3 3 3 7s-3 5-10 4C5 18 2 17 2 13s1-7 3-7Zm7 0V3m-6 9 3-3m0 5 5-5"/>',
 '<path d="M4 18V6h4a4 4 0 0 1 0 8H4m11-6q3 4 0 8m4-11q5 7 0 14"/>',
 '<path d="M3 9h4l5-4v14l-5-4H3ZM16 9q3 3 0 6m3-9q6 6 0 12"/>',
 '<path d="M2 6h20M2 12h20M2 18h20M8 4v4m8 2v4M6 16v4"/>'
 ];
 const svg=i=>'<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'+paths[i]+'</svg>';
 const actions=['start','belt','mirror','sensor','mute'];
 const obj=x=>x&&typeof x==='object'&&!Array.isArray(x)?x:{};
 function read(input){
  const raw=obj(input),o={...raw,version:1,preset:Object.hasOwn(presets,raw.preset)?raw.preset:'classic'};
  for(const group of groups){
   const vals=o[group]={...obj(raw[group])};
   for(const [name,[,values]] of Object.entries(schema[group]))if(!values.includes(vals[name]))vals[name]=values[0];
  }
  const used=new Set();
  for(const [i,k] of actions.entries()){
   const key=o.controls[k];
   if(!raw.controls?.[k]||used.has(key))o.controls[k]=[keys[i],...keys].find(n=>!used.has(n));
   used.add(o.controls[k]);
  }
  return o;
 }
 function edit(o,arg){
  if(Object.hasOwn(presets,arg)||arg==='reset'){
   if(arg!=='custom'){
    const defaults=read();
    for(const g of groups)Object.assign(o[g],defaults[g]);
    if(arg==='full'||arg==='casual'){
     o.engine.mode=arg==='full'?'Realistic':'Assisted';
     o.seatBelt.enabled=o.parkingSensors.enabled=true;
     o.seatBelt.autoFasten=arg==='casual';
     o.mirrors.enabled=arg==='full';
     o.seatBelt.pin=arg==='full';
    }
   }
   o.preset=arg==='reset'?'classic':arg;
   return;
  }
  const [group,name]=arg.split('.');
  const values=schema[group]?.[name]?.[1];
  if(!values)return;
  const bag=o[group];let next=values.indexOf(bag[name]);
  do{next=(next+1)%values.length}while(values===keys&&actions.some(k=>bag[k]===values[next]));
  bag[name]=values[next];o.preset='custom';
 }
 const cap=v=>typeof v==='string'?v[0].toUpperCase()+v.slice(1):String(v);
 function rows(o,tab){
  let s='<div class="realSetup"><small>FREE ROAM &amp; OPEN WORLD</small><div class="realModes">';
  for(const [k,label] of Object.entries(presets))s+='<button data-go="rs-'+k+'" aria-pressed="'+(k===o.preset)+'">'+label+'</button>';
  s+='</div><p>'+desc[o.preset]+'</p>';
  groups.forEach((g,i)=>{
   const a=o[g],open=tab===g;
   const label=i===0?a.mode:i===4?'':a.enabled?'On':'Off';
   s+='<button class="realGroup" data-go="rg-'+g+'" aria-expanded="'+open+'">'+svg(i===4?5:i)+'<b>'+titles[i]+'</b><small>'+label+'</small><span>'+(open?'−':'+')+'</span></button>';
   if(!open)return;
   s+='<div class="realOptions">';
   for(const [k,[name,,hint]] of Object.entries(schema[g])){
    if(g==='engine'&&(a.mode==='Classic'&&k!=='mode'||k==='autoStart'&&a.mode!=='Assisted'||k==='requireBrake'&&a.mode!=='Realistic'))continue;
    if(i>0&&i<4&&k!=='enabled'&&!a.enabled)continue;
    const v=a[k],flag=typeof v==='boolean',display=flag?(v?'On':'Off'):cap(v);
    s+='<button data-go="rs-'+g+'.'+k+'"'+(flag?' aria-pressed="'+v+'"':'')+'><span>'+name+(hint?'<small>'+hint+'</small>':'')+'</span><b>'+display+'</b></button>';
   }
   s+='</div>';
  });
  return s+'<p>Use the steering icon in Free Roam to open vehicle controls. Tap the parking switch to cycle through manual scan, off and automatic.</p><button class="plain" data-go="rs-reset">Reset vehicle realism only</button></div>';
 }
 const by=id=>document.getElementById(id),race=by('race'),tools=by('carTools');
 const dock=document.createElement('div'),status=document.createElement('div');
 dock.id='realDock';status.id='realStatus';status.setAttribute('role','status');
 dock.hidden=status.hidden=true;race.append(dock,status);
 const names=['Engine','Seat belt','Mirrors','Parking scan','Parking sound'];
 const buttons=actions.map((k,i)=>{
  const b=document.createElement('button');
  b.dataset.go='vehicle-'+k;b.type='button';
  b.innerHTML=svg(i)+'<span></span>';dock.append(b);return b;
 });
 status.innerHTML='<b></b><i>'+svg(1)+'</i><em></em>';
 const [state,buckle,radar]=status.children;
 const blockers=[...race.querySelectorAll('#dash button,#speed,#rim,#slider,#coach,#callout,#progress,#heat,#rules,.scores,#signalBar,#ranges,#carTools,#driveTools')];
 const watched=['power','door','service','hail','coach','callout','rim','slider','driveTools','gear','ranges','signalBar','gps'].map(by);
 const down=new Map();
 let signature='',lastState='',visible=false,failed=false;
 // Base driving widgets and signals have priority. Other overlays fit around us.
 function arrange(o,count,showStatus){
  const W=innerWidth,H=innerHeight,corner=race.querySelector('.right').getBoundingClientRect();
  const edge=Math.max(7,W-corner.right),top=Math.max(6,corner.top),bottom=H-Math.max(8,H-race.querySelector('.pad').getBoundingClientRect().bottom);
  const blocks=blockers.map(b=>b.getBoundingClientRect()).filter(b=>b.width&&b.height);
  if(race.classList.contains('pursuit')||by('gear').classList.contains('reverse'))blocks.push({left:W*.34,right:W*.66,top:0,bottom:H*.18});
  function fit(w,h,xGoal,yGoal){
   const maxX=W-edge-w,maxY=bottom-h;
   if(maxX<edge||maxY<top)return;
   const xs=[edge,maxX,xGoal-w/2],ys=[top,maxY,yGoal-h/2];
   for(const b of blocks){xs.push(b.left-4-w,b.right+4);ys.push(b.top-4-h,b.bottom+4)}
   let best=Infinity,result;
   for(let y of ys){
    if(y<top||y>maxY)continue;
    for(let x of xs){
     if(x<edge||x>maxX)continue;
     const cost=Math.abs(x+w/2-xGoal)+Math.abs(y+h/2-yGoal)+
      (x<W*.56&&x+w>W*.44&&y<H*.69&&y+h>H*.4?W*.35:0);
     if(cost>=best||blocks.some(b=>x<b.right+2&&x+w>b.left-2&&y<b.bottom+2&&y+h>b.top-2))continue;
     best=cost;result={x,y,cost};
    }
   }
   return result;
  }
  if(count){
   const side=o.position==='Auto'?(race.classList.contains('swap')?.18:.82):({Left:.14,Center:.5,Right:.86})[o.position];
   const base=Math.round((W<680||H<380?44:50)*o.size/100);
   let rect;
   for(const size of [base,42,38,34,30]){
    if(size>base)continue;
    for(const cols of new Set([count,Math.ceil(count/2),1])){
     const rows=Math.ceil(count/cols),w=cols*(size+4)+4,h=rows*(size+4)+4;
     const r=fit(w,h,W*side,H*.58);
     if(r&&(!rect||r.cost<rect.cost))rect={...r,w,h,size,cols};
    }
    if(rect)break;
   }
   if(!rect){
    // Sparse layouts can leave individual gaps with no room for a full row.
    // Place each button separately, starting with ignition.
    dock.className='apart';
    for(const b of buttons){
     if(b.hidden)continue;
     const size=34,slot=fit(size,size,W*side,H*.58);
     if(!slot){b.hidden=true;continue}
     b.style.left=slot.x+'px';b.style.top=slot.y+'px';
     blocks.push({left:slot.x,right:slot.x+size,top:slot.y,bottom:slot.y+size});
    }
    dock.style.setProperty('--cell','34px');
   }else{
    dock.className=rect.size<38?'tiny':'';
    dock.style.left=rect.x+'px';dock.style.top=rect.y+'px';
    dock.style.setProperty('--cell',rect.size+'px');
    dock.style.gridTemplateColumns='repeat('+rect.cols+',var(--cell))';
    blocks.push({left:rect.x,right:rect.x+rect.w,top:rect.y,bottom:rect.y+rect.h});
   }
   dock.style.setProperty('--alpha',o.opacity/100);
  }
  dock.hidden=!count;
  if(showStatus){
   const meter=by('speed').getBoundingClientRect();
   const w=(state.hidden?0:55)+(buckle.hidden?0:20)+(radar.hidden?0:28)+12;
   const slot=fit(w,24,meter.x+meter.width/2,meter.top-17);
   if(slot){
    status.style.left=slot.x+'px';status.style.top=slot.y+'px';
    status.style.width=w+'px';
   }
   status.hidden=!slot;
  }else status.hidden=true;
 }
 function hide(g,view){
  if(visible){dock.hidden=status.hidden=true;visible=false;signature=lastState=''}
  down.clear();
  ParkAssist.hide();RealMirrors.sync(g,view,false);
  if(g)g.proximity=null;
 }
 function frame(g,view,dt){
  const o=g.settings.vehicleRealism;
  if(!g.seated||g.over||failed){if(visible)hide(g,view);return}
  const e=o.engine,b=o.seatBelt,m=o.mirrors,p=o.parkingSensors,c=o.controls;
  const start=e.mode!=='Classic';
  if(!start&&!b.enabled&&!m.enabled&&!p.enabled){if(visible)hide(g,view);return}
  try{
   visible=true;
   const s=g.ignition,open=!tools.hidden;
   let mask=(start&&(e.pin||open)?1:0)|(b.enabled&&(b.pin||open)?2:0)|
    (m.enabled&&(m.pin||open)?4:0)|(p.enabled&&(p.pin||open)?24:0);
   const ps=g.sensorMode||0;
   const code=s.state+'|'+s.belt+'|'+s.warning+'|'+g.mirrorsOff+'|'+ps+'|'+p.soundEnabled+'|'+!!g.proximity?.active;
   if(lastState!==code){
    lastState=code;
    const run=s.state==='RUNNING',short=({ACCESSORY:'ACC','IGNITION ON':'IGN ON',RUNNING:'ON',STARTING:'START',STOPPING:'STOP'})[s.state]||'OFF';
    const labels=[run?'STOP':s.state==='STARTING'?'WAIT':s.state==='STOPPING'?'WAIT':'START',s.belt?'ON':'BELT',g.mirrorsOff?'OFF':'VIEW',['AUTO','SCAN','OFF'][ps],p.soundEnabled?'TONE':'MUTE'];
    const pressed=[run,s.belt,!g.mirrorsOff,ps!==2,p.soundEnabled];
    buttons.forEach((el,i)=>{
     el.lastChild.textContent=labels[i];
     el.setAttribute('aria-label',names[i]+' · '+labels[i]);
     el.setAttribute('aria-pressed',String(pressed[i]));
     el.title=names[i]+' ('+c[actions[i]]+')';
     el.setAttribute('aria-keyshortcuts',c[actions[i]]);
    });
    const phase=({RUNNING:'run',STARTING:'start',STOPPING:'stop',OFF:'off',ACCESSORY:'acc','IGNITION ON':'on'})[s.state];
    buttons[0].dataset.phase=state.dataset.phase=phase;
    state.textContent=short;state.hidden=!start;
    buckle.hidden=!b.enabled||!b.dash;
    buckle.className=s.belt?'latched':s.warning?'alert':'';
    radar.hidden=!p.enabled;radar.textContent=ps===2?'P×':p.soundEnabled?'P))':'P·';
    radar.className=g.proximity?.active?'active':'';
    status.setAttribute('aria-label',[start?s.state:'',b.enabled?(s.belt?'Belt fastened':'Belt open'):'',p.enabled?'Parking '+labels[3]+' '+labels[4]:''].join(' '));
   }
   let hidden=0;
   for(let i=0;i<watched.length;i++)if(watched[i].hidden)hidden|=1<<i;
   const sig=innerWidth+':'+innerHeight+race.className+mask+':'+hidden+':'+open+':'+g.tx.pos+':'+by('coach').textContent.length+':'+by('signalBar').style.left+':'+by('ranges').style.top;
   if(signature!==sig&&!down.size){
    signature=sig;
    let count=0;
    for(let i=0;i<5;i++){buttons[i].hidden=!(mask&(1<<i));if(!buttons[i].hidden)count++}
    arrange(c,count,start||(b.enabled&&b.dash)||p.enabled);ParkAssist.layout();
   }
   g.proximity=p.enabled&&ps!==2?ParkAssist.update(g,dt,p,ps===1):ParkAssist.hide();
   RealMirrors.sync(g,view,m.enabled&&!g.mirrorsOff);
  }catch(err){
   failed=true;console.warn('Realism unavailable',err);hide(g,view);
  }
 }
 function act(g,cmd,toast,persist){
  if(!g?.roam||!g.seated||g.over)return;
  const o=g.settings.vehicleRealism,p=o.parkingSensors;
  if(cmd==='start'){if(!Ignition.press(g))return}
  else if(cmd==='belt'&&o.seatBelt.enabled){if(!Ignition.buckle(g))return;toast(g.ignition.belt?'Belt fastened':'Belt released')}
  else if(cmd==='mirror'&&o.mirrors.enabled){g.mirrorsOff=!g.mirrorsOff;toast(g.mirrorsOff?'Mirrors hidden':'Mirrors enabled')}
  else if(cmd==='sensor'&&p.enabled){
   g.sensorMode=((g.sensorMode||0)+1)%3;
   toast(['Parking sensors · Auto','All sensors · Low speed','Parking sensors off'][g.sensorMode]);
  }else if(cmd==='mute'&&p.enabled){p.soundEnabled=!p.soundEnabled;if(persist())toast(p.soundEnabled?'Parking tones on':'Parking tones muted')}
  else return;
  if(o.controls.haptic)try{navigator.vibrate?.(14)}catch{}
 }
 function key(g,e){
  if(!g.roam||!g.seated||e.shiftKey||e.target?.closest?.('input,select,textarea,[contenteditable]'))return;
  const o=g.settings.vehicleRealism,cmd=actions.find(a=>o.controls[a]===e.code.replace(/^(Key|Digit)/,''));
  if(!cmd||!(/^(Key[A-Z]|Digit[0-9])$/.test(e.code)))return;
  if(!(cmd==='start'?o.engine.mode!=='Classic':cmd==='belt'?o.seatBelt.enabled:cmd==='mirror'?o.mirrors.enabled:o.parkingSensors.enabled))return;
  return 'vehicle-'+cmd;
 }
 function pointer(e,b){
  if(!dock.contains(b))return false;
  e.preventDefault();
  if(!down.has(e.pointerId)&&![...down.values()].includes(b)){
   down.set(e.pointerId,b);try{b.setPointerCapture(e.pointerId)}catch{}
   return true;
  }
  return false;
 }
 return {read,edit,rows,act,frame,hide,key,pointer,end:id=>down.delete(id),clear:()=>down.clear(),presets};
})();

;
// Optional Free Roam patrol duty. Only the ledger and preference are persisted.
const Precinct=(()=>{
 const rates={'Red light':50,'Highway speeding':75,'Pedestrian collision':200,'Seat belt':25,'Wrong way':100,'Reckless driving':150,'Refusing to stop':250};
 const enabled=g=>g?.roam&&g.settings?.policeMode===true;
 const points=reason=>rates[reason]>=200?4:rates[reason]>=100?3:rates[reason]>=50?2:1;
 const num=n=>Number.isSafeInteger(n)&&n>0?n:0;
 function record(save,reason,amount,paid,extra=0){
  if(!num(amount))return;
  const l=save.precinct||{},payment=reason==='Payment',score=payment?0:points(reason)+extra;
  const id=num(l.id)+1;
  const entry={id,reason,amount,paid,score,due:num(save.fineDue),at:Date.now()};
  save.precinct={id,points:num(l.points)+score,entries:[entry,...(Array.isArray(l.entries)?l.entries.slice(0,29):[])]};
  return id;
 }
 function charge(save,data){
  if(data.number)return;
  function issue(reason,amount){
   const paid=Math.min(save.money,amount);
   save.money-=paid;save.fineDue=(save.fineDue||0)+amount-paid;
   return [record(save,reason,amount,paid),paid];
  }
  [data.number,data.paid]=issue(data.reason,data.amount);
  data.due=data.amount-data.paid;
  if(data.refusal)data.refusalPaid=issue('Refusing to stop',250)[1];
  data.balance=save.fineDue;
 }
 function pay(save){
  const sum=Math.min(num(save.money),num(save.fineDue));
  if(!sum)return false;
  const next={...save,money:save.money-sum,fineDue:save.fineDue-sum};
  record(next,'Payment',sum,sum);
  if(!cityHost.commitWorld(next))return false;
  Object.assign(save,next);return true;
 }
 function desk(save,g,btn){
  const l=save.precinct||{},pts=num(l.points),due=num(save.fineDue),cash=num(save.money);
  const rows=(Array.isArray(l.entries)?l.entries:[]).map(e=>{
   const reason=Object.hasOwn(rates,e?.reason)||e?.reason==='Payment'?e.reason:'Citation';
   return '<div class="slip"><b>#'+num(e?.id)+' · '+reason+'</b> · '+num(e?.amount)+' cr<small>'+
   new Date(num(e?.at)).toLocaleString()+' · Paid '+num(e?.paid)+' · Due then '+num(e?.due)+(e?.score?' · +'+num(e.score)+' pts':'')+'</small></div>';
  }).join('');
  const s=g.duty;
  return '<div class="badgeCard"><small>SOUTH PRECINCT &nbsp; / &nbsp; CITY DRIVER</small><strong>Licence · '+(pts>=12?'Review advised':pts>=6?'Warning':'Valid')+'</strong>'+pts+' penalty points · '+due+' cr due · '+cash+' cr available</div>'+
   (due&&cash?btn('paydesk','Pay '+Math.min(due,cash)+' cr','primary','check'):'')+
   (s?'<p>'+s.shift+' shift · '+s.bay.name+' inspection bay<br>Northbound · x '+s.bay.x+' / z '+(s.bay.z-6)+' · Pull right, brake, P, then F or tap.</p>':'')+
   '<p>Latest receipts · points are advisory</p>'+(rows||'<small>No receipts since the update.</small>')+btn('back','Back to pause','plain');
 }
 function squad(v){return Object.assign(Object.create(v),{car:4,paint:undefined,flash:0,pulse:false})}
 function init(g){
  const choices=[[-84,60,'West'],[84,60,'East'],[84,-24,'Southeast'],[-84,-24,'Southwest']];
  const [x,z,name]=choices[Math.floor(Math.random()*choices.length)];
  const bay={x:x+8.6,z,yaw:0,name,open:0,checked:0,officer:{x:x+11.8,z:z-5,yaw:-1.8,tint:6,traffic:true,idle:true,stride:0,go:false}};
  return g.duty={bay,shift:'',units:new Map(),posts:[],impacts:[],last:g.collisionAt,belt:0,wrong:0,elapsed:0,notice:'',until:0,next:0};
 }
 function roster(g,s,shift){
  s.shift=shift;s.units.clear();s.posts=[];
  // Reuse moving traffic so patrols inherit signals, avoidance and lane changes.
  const seen=new Set();
  for(const v of g.life.cars){
   if(v.service||v.flagged||v.bodyType!=='car'||v.arc||v.loop||v.highway||v.trafficFault)continue;
   const zone=Math.round((v.axis?v.z:v.x)/84);
   if(Math.abs(zone)>3||seen.has(zone)||v.sign!==(shift==='Night'?-1:1))continue;
   seen.add(zone);s.units.set(v,squad(v));
  }
  for(const v of g.life.parked){
   if(Math.abs(v.x)>300||Math.abs(v.z)>300||v.routine||Math.abs(v.x)<12||Math.abs(v.yaw)>3.2)continue;
   if(s.posts.some(p=>Math.hypot(v.x-p.x,v.z-p.z)<135))continue;
   const x=v.x+Math.cos(v.yaw)*2.65,z=v.z-Math.sin(v.yaw)*2.65;
   if(Math.hypot(x-s.bay.x,z-s.bay.z)<24)continue;
   if(g.solidAt(x,z,.4)||g.life.occupied(x,z,.36))continue;
   s.units.set(v,squad(v));s.posts.push({v,x,z,yaw:v.yaw-1.6,tint:6,traffic:true,idle:true,stride:0});
   if(s.posts.length>=6)break;
  }
 }
 function notify(g,s,msg,seconds=3){
  s.notice=msg;s.until=g.t+seconds;g.emit('city-radio');
 }
 function begin(g){
  const s=g.duty||init(g);s.elapsed=0;s.evasion=0;s.refusal=false;s.backup=false;s.depart=null;
  notify(g,s,'Please pull over when it’s safe. Stop and select Park.',5);g.emit('patrol-voice');
 }
 function backup(g,s){
  const p=g.patrol,first=p.units[0];
  if(!first||first.officer||p.lost||p.units.length>=2)return;
  const d=first.d-22;if(d<p.path[0].d)return;
  const q=p.at(d,g);
  if(g.solidAt(q.x,q.z,1.6,q.lower)||g.life.occupied(q.x,q.z,2,q.lower)||Math.hypot(q.x-g.x,q.z-g.z)<12)return;
  p.units.push({...q,d,car:4,visible:true,speed:first.speed,flash:0});
  s.backup=true;notify(g,s,'Dispatch · Second unit joining pursuit');
 }
 function depart(g,v){
  if(!enabled(g)||!v)return;
  const s=g.duty;s.depart={x:v.x,z:v.z,d:v.d,yaw:v.yaw,lower:v.lower,car:4,flash:0,speed:0,until:g.t+16};
  s.belt=s.wrong=0;s.impacts=[];s.cool=g.t+6;
  notify(g,s,'Documents returned · You may go');
 }
 function tick(g,dt){
  if(!enabled(g)){if(g.duty)delete g.duty;return}
  const s=g.duty||init(g),p=g.patrol,b=s.bay,t=g.t;
  if(t>=s.next){
   const shift=(g.darkness??g.cityClock?.dark??+(g.settings.timeOfDay==='night'))>.45?'Night':'Day';
   if(s.shift!==shift)roster(g,s,shift);
   s.next=t+.4;
   for(let i=0;i<s.posts.length;i++){
    const o=s.posts[i];o.hidden=(Math.floor(t/18)+i)%3===0||!g.life.parked.includes(o.v);
    o.radio=(t+i*4)%15<2;
   }
  }
  if(s.depart){
   const u=s.depart;
   if(p.active||!p.path.length)s.depart=null;
   else if(g.reverse||t>u.until||u.d<p.path[0].d){
    u.speed=0;
    if(Math.hypot(g.x-u.x,g.z-u.z)>85)s.depart=null;
   }
   else if(g.dist-u.d>10){
    const d=u.d+Math.min(8,u.speed+dt*3)*dt,q=p.at(d,g);
    if(!g.life.occupied(q.x,q.z,2,q.lower)&&Math.hypot(q.x-g.x,q.z-g.z)>6){
     u.speed=Math.min(8,u.speed+dt*3);Object.assign(u,q,{d});
    }
   }
  }
  const dz=b.z-g.z,aligned=g.seated&&!p.active&&!g.tollGate&&Math.abs(g.x-b.x)<1.65&&Math.cos(g.yaw)>.87&&!g.reverse;
  b.near=aligned&&dz>0&&dz<24;
  b.ready=b.near&&dz<=10&&g.stopped&&g.tx?.pos==='P';
  if(!b.ready){b.checking=0;b.vehicle=null}
  if(b.checking){
   b.checking+=dt;
   if(b.checking>=3){
    const valid=b.car===g.car&&b.body===g.bodyType&&g.seated&&b.vehicle===g.cityVehicle;
    b.checking=0;
    if(valid){b.checked=t+14;notify(g,s,'Registration verified · Proceed when clear')}
   }
  }
  if(b.checked&&t>b.checked&&Math.abs(dz)<4&&Math.abs(g.x-b.x)<2)b.checked=t+1;
  b.open=Math.max(0,Math.min(1,b.open+(b.checked>t?1:-1)*dt*1.6));
  b.officer.inspecting=!!b.checking;b.officer.radio=b.checking>2;b.officer.go=b.open>.8;b.officer.wave=.5+.5*Math.sin(t*4);
  if(p.active){
   s.elapsed+=dt;
   if(!p.stop&&!p.lost&&g.seated&&g.speed>5){
    s.evasion+=dt;
    if(s.evasion>15&&!s.backup&&t>=(s.retry||0)){s.retry=t+.5;backup(g,s)}
    if(s.evasion>20&&s.evasion<20+dt)notify(g,s,'Officer · Pull over now to avoid a refusal fine');
    if(s.evasion>25&&!s.refusal){s.refusal=true;notify(g,s,'Refusal to stop · 250 cr added')}
   }
   return;
  }
  if(!g.seated||g.tollGate||t<s.cool||g.school){s.wrong=s.belt=0;return}
  const ig=g.ignition;
  s.belt=ig?.seatBelt?.enabled&&!ig.belt&&g.speed>5?s.belt+dt:0;
  const lane=g.x-Math.sign(g.x)*392;
  const highway=Highway.contains(g.x,g.z,0)&&Math.abs(g.z)<290&&!Highway.exit(g.z)&&!Highway.crossover(g.z)&&Math.abs(lane)>1.4&&Math.cos(g.yaw)*Math.sign(lane)<-.82;
  const x=g.x-Math.round(g.x/84)*84,z=g.z-Math.round(g.z/84)*84;
  const city=Math.max(Math.abs(g.x),Math.abs(g.z))<329&&Math.max(Math.abs(g.x),Math.abs(g.z))>40&&!g.lower&&
   ((Math.abs(x)>1.6&&Math.abs(x)<6&&Math.abs(z)>18&&Math.cos(g.yaw)*Math.sign(x)<-.93)||
    (Math.abs(z)>1.6&&Math.abs(z)<6&&Math.abs(x)>18&&Math.sin(g.yaw)*Math.sign(z)>.93));
  s.wrong=!g.reverse&&g.speed>7&&(city||highway)?s.wrong+dt:0;
  if(g.collisionAt>s.last){
   s.last=g.collisionAt;s.impacts=s.impacts.filter(a=>t-a<12);
   if(g.collisionAt>=t-.2)s.impacts.push(t);
  }
  const reason=s.impacts.length>=3?'Reckless driving':s.wrong>2.5?'Wrong way':s.belt>6?'Seat belt':'';
  if(reason){s.impacts=[];s.belt=s.wrong=0;p.beginPursuit(g,reason)}
 }
 function tip(g){
  const s=g.duty;if(!s)return '';
  const b=s.bay;
  if(g.patrol.active&&g.seated&&g.stopped&&g.tx?.pos!=='P')return 'Officer · Hold brake and select P (1)';
  if(b.near&&b.checked<=g.t)return b.checking?'Officer · Checking registration…':b.ready?'Inspection bay · Present papers':g.stopped?'Inspection bay · Brake + P (1)':'Inspection bay · Stop beside officer';
  return g.t<s.until&&!g.patrol.lost?s.notice:s.belt>2?'Fasten your seat belt':s.wrong>.5?'Wrong way · Return to your lane':'';
 }
 function present(g){
  const b=g.duty?.bay;
  if(!b?.ready||b.checking||b.checked>g.t||g.patrol.active)return false;
  b.car=g.car;b.body=g.bodyType;b.vehicle=g.cityVehicle;b.checking=.001;g.emit('city-radio');return true;
 }
 return {enabled,rates,record,charge,pay,desk,begin,depart,tick,tip,present};
})();

;
// One active stop per player. All timings use simulation seconds.
const Roadside=(()=>{
 const fines={'Red light':25,'Highway speeding':15,'Pedestrian collision':40,'Wrong way':20,'Reckless driving':30};
 const panel=document.getElementById('roadside');
 const labels={approach:'Officer approaching',window:'Please lower your window',licence:'Driving licence, please',verify:'Checking driving licence',papers:'Registration and insurance, please',registry:'Checking vehicle documents',write:'Writing citation',ticket:'Documents returned',return:'Officer returning to patrol car',enter:'Officer getting in'};
 const buttons={window:'Lower window',licence:'Show licence',papers:'Show documents',ticket:'Take ticket'};
 function phase(s,name){
  s.phase=name;s.elapsed=0;
  const p=s.unit.officer;
  p.inspecting=['verify','registry','write'].includes(name);
  p.radio=name==='registry'||(name==='verify'&&s.reason==='Pedestrian collision');p.idle=!['approach','return'].includes(name);
  p.route=[];p.plan=0;
 }
 function windowPoint(g,side){
  const at=localPoint(g,side*(g.bodyType==='bus'?1.86:1.68),g.bodyType==='bus'?2.6:g.bodyType==='van'?1.47:.54);
  return {...at,lower:g.lower};
 }
 function clear(g,t){return !g.solidAt(t.x,t.z,.33,t.lower)&&!g.life.occupied(t.x,t.z,.33,t.lower)}
 function start(g){
  const patrol=g.patrol,v=patrol.units[0];
  // When queued behind traffic, let the officer walk the remaining distance.
  const queued=g.duty&&patrol.stopTime>=5&&v?.speed<.5&&patrolSight(v,g,24);
  if(!v?.visible||v.officer||v.speed>4||Math.hypot(g.x-v.x,g.z-v.z)>(queued?24:16)||g.t<(patrol.retryStop||0))return;
  const side=[g.side||1,-(g.side||1)].find(k=>clear(g,windowPoint(g,k)));
  if(!side){patrol.retryStop=g.t+1;return}
  leavePatrolCar(g,v,0);
  if(!v.officer){patrol.retryStop=g.t+1;return}
  v.officer.traffic=true;
  const s=patrol.stop={unit:v,side,queued,reason:patrol.reason,amount:(Precinct.enabled(g)?Precinct.rates[patrol.reason]:0)||fines[patrol.reason]||25,
   refusal:!!g.duty?.refusal,
   car:g.car,body:g.bodyType,started:g.t,printed:false};
  phase(s,'approach');
 }
 function hand(g){
  const s=g?.patrol?.stop;
  if(!s||!g.seated||!g.stopped||!buttons[s.phase]||s.elapsed<.18||(s.phase==='licence'&&g.cityLife?.window<.95))return;
  if(s.phase==='window'){g.windowOpen=true;phase(s,'licence')}
  else if(s.phase==='licence'){s.licence={driver:'City driver',category:g.bodyType};phase(s,'verify')}
  else if(s.phase==='papers'){s.documents={car:g.car,body:g.bodyType,cover:true};phase(s,'registry');g.emit('city-radio')}
  else if(s.phase==='ticket')phase(s,'return');
 }
 function walk(g,p,t,dt){
  if(Math.hypot(p.x-t.x,p.z-t.z)<.15)return true;
  if(g.t>=p.plan){
   p.route=officerRoute(g,p,t,g.life.cars,true);
   p.plan=g.t+.5;
  }
  const q=p.route[0];if(!q)return false;
  const dx=q.x-p.x,dz=q.z-p.z,d=Math.hypot(dx,dz),step=Math.min(d,dt*1.95);
  if(d>.0001){
   const x=p.x+dx*step/d,z=p.z+dz*step/d;
   if(g.life.cars.some(v=>insideVehicle(v,x,z,.29,p.lower))){p.plan=g.t+.15;return false}
   p.lower=lowerAt(x,z,p);p.x=x;p.z=z;const turn=Math.atan2(dx,dz)-p.yaw;
   p.yaw+=Math.atan2(Math.sin(turn),Math.cos(turn))*Math.min(1,dt*12);
   p.stride+=step*4.6;
  }
  if(d<=step+.001)p.route.shift();
  return false;
 }
 function cancel(g,s){
  const p=s.unit.officer;
  if(p){p.inspecting=p.radio=p.traffic=p.idle=false;p.plan=0;p.route=[];p.returning=null}
  s.unit.doorOpen=0;g.patrol.stop=null;g.patrol.stopTime=0;
 }
 function tick(g,dt){
  const a=g.patrol,s=a.stop,v=s.unit,p=v.officer;
  if(!p){a.stop=null;a.stopTime=0;return}
  if(!s.printed&&((Precinct.enabled(g)&&g.tx&&g.tx.pos!=='P')||!g.seated||!g.stopped||s.reason!==a.reason||g.car!==s.car||g.bodyType!==s.body)){
   cancel(g,s);return;
  }
  for(const u of a.units){u.speed=0;beacons(u,g.t)}
  p.age+=dt;s.elapsed+=dt;
  if(s.printed&&s.phase==='ticket'&&(!g.stopped||!g.seated))phase(s,'return');
  if(s.phase==='return'){
   if(walk(g,p,{x:p.doorX,z:p.doorZ},dt))phase(s,'enter');
   else if(s.elapsed>18)a.end(g,'Traffic stop complete');
   return;
  }
  if(s.phase==='enter'){
   const k=ease(s.elapsed/.95);v.doorOpen=k>.02&&k<.98?p.side:0;
   p.x=p.doorX+(v.x-p.doorX)*k;p.z=p.doorZ+(v.z-p.doorZ)*k;
   if(k>=1){v.doorOpen=0;a.end(g,'Traffic stop complete')}
   return;
  }
  if(s.phase==='approach'){
   if(p.age<.92){
    const k=ease((p.age-.13)/.58);v.doorOpen=Math.sin(Math.PI*p.age/.92)>.25?p.side:0;
    p.x=v.x+(p.doorX-v.x)*k;p.z=v.z+(p.doorZ-v.z)*k;p.stride=k*Math.PI*2;return;
   }
   v.doorOpen=0;
   if(s.elapsed>(s.queued?16:11)&&!s.switched){s.side*=-1;s.switched=true;p.plan=0}
   if(s.elapsed>24){cancel(g,s);a.retryStop=g.t+4;return}
   if(walk(g,p,windowPoint(g,s.side),dt))phase(s,g.windowOpen?'licence':'window');
   return;
  }
  p.yaw=Math.atan2(g.x-p.x,g.z-p.z);
  if(!s.printed){
   const target=windowPoint(g,s.side);
   if(Math.hypot(p.x-target.x,p.z-target.z)>.65){phase(s,'approach');return}
   if(!g.windowOpen&&s.phase!=='window'){phase(s,'window');return}
  }
  if(s.phase==='verify'&&s.elapsed>=1.8){
   s.verified=!!s.licence?.driver&&s.licence.category===s.body;
   phase(s,s.verified?'papers':'licence');
  }else if(s.phase==='registry'&&s.elapsed>=2.4){
   const d=s.documents;
   phase(s,s.verified&&d?.cover&&d.car===s.car&&d.body===s.body?'write':'papers');
  }else if(s.phase==='write'&&s.elapsed>=1.4&&!s.printed){
   s.printed=true;phase(s,'ticket');
   g.emit('road-ticket',s);
  }
 }
 function render(g){
  const a=g?.patrol,s=a?.stop;
  if(!s){
   const b=g?.duty?.bay;
   if(!b?.ready||b.checked>g.t||a?.active){panel.hidden=true;return}
   panel.hidden=false;
   panel.querySelector('small').textContent='TRAFFIC POLICE  /  '+b.name.toUpperCase();
   panel.querySelector('strong').textContent=b.checking?'Verifying registration…':'Your registration, please';
   panel.querySelector('span').textContent=b.checking?'Remain in Park · '+Math.ceil(3-b.checking)+'s':'Inspection bay · No fee';
   const button=panel.querySelector('button');button.hidden=!!b.checking;button.disabled=false;button.textContent='Show papers · F';return
  }
  const label=buttons[s.phase],button=panel.querySelector('button');
  const info=s.printed?'#'+(s.number||'—')+' · '+(s.amount+(s.refusal?250:0))+' cr'+(s.refusal?' incl. refusal':'')+' · '+(s.balance?s.balance+' cr outstanding':'Paid in full'):
    s.phase==='registry'||s.phase==='papers'?'Licence verified · '+(s.body==='car'?Chase.cars[s.car].name:s.body):
    s.phase==='write'?'Documents verified · '+(s.amount+(s.refusal?250:0))+' cr':s.phase==='verify'&&s.reason==='Pedestrian collision'?'Checking incident report with dispatch':s.phase==='verify'?'City licence · '+s.body+' · Checking class':
    s.phase==='licence'?'City driver · '+s.body+' licence':
    s.phase==='approach'?'Stay stopped · Wait for the officer':'Stay stopped · Use the button below';
  panel.hidden=false;
  for(const [el,value] of [[panel.querySelector('small'),'TRAFFIC POLICE  /  '+s.reason.toUpperCase()],[panel.querySelector('strong'),labels[s.phase]],[panel.querySelector('span'),info],[button,label?label+'  ·  F':'']])
   if(el.textContent!==value)el.textContent=value;
  button.hidden=!label;button.disabled=s.elapsed<.18||(s.phase==='licence'&&g.cityLife?.window<.95);
 }
 return {walk,start,tick,render,hand,cancel};
})();
