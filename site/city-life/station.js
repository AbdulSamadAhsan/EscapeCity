'use strict';
globalThis.StationEntry=(()=>{
 const $=id=>document.getElementById(id),game=$('game'),PI=Math.PI;
 const colors={harbor:0x38e6c4,crosstown:0xff9249,northern:0xc0a0ff};
 const cssColor=s=>'#'+colors[s.line].toString(16);
 const deck=s=>s.line==='northern'?26:18;
 const distance=(p,x,z)=>Math.hypot(p.x-x,p.z-z);
 const offsets=new WeakMap(),arrivals=new WeakMap();
 let visit=null;
 function clock(g){const car=g.parkedPlayer||g;return car.t+(offsets.get(car)||0)}
 game.insertAdjacentHTML('beforeend',`
 <button id="stationEnter" aria-keyshortcuts="I" hidden></button>
 <section id="stationVisit" hidden aria-label="Railway platform">
 <div id="liftDoors" aria-hidden="true"><i></i><i></i></div>
 <header><div><small id="stationLine"></small><strong id="stationName"></strong></div>
 <button id="stationExit" aria-keyshortcuts="Escape">Exit to street</button></header>
 <footer><div id="railTime" role="status"></div>
 <div id="railWalk"><button id="railPrev" aria-label="Walk back">← Back</button><button id="railLook">Look across</button><button id="railNext" aria-label="Walk forward">Ahead →</button></div></footer>
 </section>`);
 const enter=$('stationEnter'),panel=$('stationVisit');
 function near(g){
  if(!g?.roam||!g.life||g.over||g.railwayHub?.enabled===false||g.patrol?.active||g.tollGate||g.patrol?.stop||g.duty?.bay?.ready)return null;
  if(!(g.seated&&g.stopped||g.onFoot)||g.seated&&g.lower)return null;
  const p=g.onFoot?g.walker:g;
  if(p.lower)return null;
  return RailNetwork.stations.find(s=>distance(p,s.accessX,s.accessZ)<(g.onFoot?5.3:5)||g.onFoot&&distance(p,s.lift.x,s.lift.z)<3.5);
 }
 // The three elevated tracks meet at the central crossing and at both ends
 // of Crosstown. Model those connections separately from the street graph.
 const stations=()=>RailNetwork.stations;
 function itinerary(from,to){
  const list=stations(),junction={x:0,z:0},nodes=[...list,junction];
  const links=[[1,8],[8,0],[0,2],[3,8],[8,4],[3,5],[5,7],[7,6],[6,4]];
  const best=nodes.map(()=>Infinity),prev=[],start=list.indexOf(from),end=list.indexOf(to);
  best[start]=0;
  for(let k=0;k<nodes.length;k++)for(const pair of links)for(const dir of [0,1]){
   const a=pair[dir],b=pair[1-dir],len=distance(nodes[a],nodes[b].x,nodes[b].z);
   if(best[a]+len<best[b]){best[b]=best[a]+len;prev[b]=a}
  }
  const seq=[];for(let k=end;k!==start;k=prev[k])seq.unshift(nodes[k]);
  const legs=[];let origin=from,points=[from];
  for(const target of seq){
   points.push(target);if(target===junction)continue;
   const route=points,part=[];
   const point=(x,z)=>{
    const y=Math.abs(x)===252&&z>0?18+Math.min(8,z/21):z===252?26:18;
    const last=part.at(-1);part.push({x,z,y,d:last?last.d+distance(last,x,z):0})
   };
   for(let i=0;i<route.length;i++){
    const p=route[i],a=route[i-1],b=route[i+1];
    if(!a||!b||(a.x===b.x||a.z===b.z)){point(p.x,p.z);continue}
    for(let j=0;j<=10;j++){
     const t=j/10,u=(1-t)**2,w=t*t;
     point(p.x+6*(u*Math.sign(a.x-p.x)+w*Math.sign(b.x-p.x)),p.z+6*(u*Math.sign(a.z-p.z)+w*Math.sign(b.z-p.z)))
    }
   }
   const len=part.at(-1).d;
   legs.push({from:origin,to:target,part,len,seconds:len/17+2.4});
   points=[target];origin=target
  }
  return legs
 }
 function pose(leg,elapsed){
  const {part,len,seconds}=leg,ramp=2.4,t=Math.max(0,Math.min(seconds,elapsed)),left=seconds-t;
  const d=t<ramp?17*t*t/(2*ramp):left<ramp?len-17*left*left/(2*ramp):17*(t-ramp/2);
  let i=1;while(i<part.length-1&&part[i].d<d)i++;
  const a=part[i-1],b=part[i],u=(d-a.d)/(b.d-a.d),x=a.x+(b.x-a.x)*u,z=a.z+(b.z-a.z)*u;
  return {x,z,y:z===252?26:Math.abs(x)===252&&z>0?18+Math.min(8,z/21):18,
   yaw:Math.atan2(b.x-a.x,b.z-a.z),d,speed:17*Math.min(1,t/ramp,left/ramp)}
 }
 panel.insertAdjacentHTML('beforeend',`
 <div id="boarding" hidden><article role="dialog" aria-modal="true" aria-labelledby="rideTitle">
 <div class="rideHeading"><div><small>BOARDING · FREE TRAVEL</small><h2 id="rideTitle">Choose a destination</h2></div><button id="cancelRide">Back</button></div>
 <p id="rideNote"></p><div id="destinations"></div></article></div>
 <div id="windscreen" hidden><i></i><i></i></div>
 <div id="rideHUD" hidden>
 <div class="rideTop"><div><small id="serviceName"></small><strong id="nextStop"></strong></div><button id="rideSpeed">1× speed</button></div>
 <div class="rideBottom"><div id="tripProgress"><span id="rideStatus" role="status"></span><div><i></i></div></div>
 <div class="rideButtons"><button id="rideView">Window</button><button id="alight" disabled>Get off</button></div></div>
 </div>`);
 $('railWalk').insertAdjacentHTML('beforeend','<button id="board">Wait for train</button>');
 const board=$('board'),pick=$('boarding'),hud=$('rideHUD'),alight=$('alight');
 const nameOf=s=>s.name.replace(/ Rail$/,'');
 function doorTime(v,t){
  // Find the next scheduled dwell using the same clock as the visible coaches.
  for(let j=0;j<=Math.ceil(v.line.period);j++){
   const p=RailNetwork.trainPosition(v.line,t+j);
   if(p.stopped&&distance(p,v.s.x,v.s.z)<1)return j
  }
  return Infinity
 }
 function align(v){
  const wait=doorTime(v,v.start+v.elapsed);
  if(!Number.isFinite(wait))return false;
  v.start+=wait;offsets.set(v.g,v.start+v.elapsed-v.g.t);v.next=0;
  return true
 }
 function platform(v){
  $('stationName').textContent=v.s.name;
  $('stationLine').textContent=RailNetwork.paths.find(l=>l.id===v.s.line).label+'  /  '+deck(v.s)+' m';
  panel.style.setProperty('--route',cssColor(v.s));
  $('railLook').textContent='Look across';v.text='';v.next=0;
  $('stationExit').focus({preventScroll:true});
 }
 function boardNow(){
  const v=visit;if(!v||v.ride||v.choosing||board.disabled)return;
  if(doorTime(v,v.start+v.elapsed)>0){
   if(!align(v))return;
   v.hold=8;board.textContent='Board train';return
  }
  v.choosing=true;
  $('rideNote').textContent='From '+v.s.name+' · Exit on foot. Your vehicle stays parked.';
  const list=$('destinations');list.replaceChildren();
  for(const s of stations().filter(s=>s!==v.s)){
   const legs=itinerary(v.s,s),button=document.createElement('button'),n=legs.length;
   button.dataset.destination=s.id;button.style.setProperty('--line',cssColor(s));
   button.innerHTML='<strong>'+s.name+'</strong><small>'+n+(n===1?' stop':' stops')+' · '+Math.ceil(legs.reduce((sum,l)=>sum+l.seconds,0)+(n-1)*6)+' s</small>';
   if(distance(v.g,s.accessX,s.accessZ)<5){
    button.querySelector('small').textContent+=' · Car here'
   }
   button.onclick=()=>depart(v,legs);list.append(button)
  }
  pick.hidden=false;$('cancelRide').focus({preventScroll:true});
 }
 function cancelChoice(){if(!visit)return;visit.choosing=false;pick.hidden=true;board.focus({preventScroll:true})}
 function depart(v,legs){
  if(visit!==v||!v.choosing)return;
  v.ride={legs,index:0,elapsed:0,dwell:0,fast:false,view:v.map||v.g.settings.reducedMotion?2:0,at:null};
  v.choosing=false;v.hold=0;pick.hidden=true;panel.classList.add('riding');hud.hidden=false;
  $('rideSpeed').textContent='1× speed';$('rideView').focus({preventScroll:true});
  v.last=performance.now();rideFrame(v,0)
 }
 function leaveTrain(){
  const v=visit,r=v?.ride;if(!r?.at)return;
  v.s=r.at;v.traveled=true;v.line=RailNetwork.trainPaths.find(l=>l.id===v.s.line);
  v.side=Math.sign(v.s.axis?v.s.lift.z-v.s.z:v.s.lift.x-v.s.x);
  v.along=v.target=-4;v.look=0;v.ride=null;v.hold=5;
  panel.classList.remove('riding');hud.hidden=true;$('windscreen').hidden=true;
  align(v);platform(v);board.textContent='Board train';$('railTime').textContent='Arrived · '+v.s.name;
 }
 function street(v){
  // The game stores a pedestrian position in the parked car's local frame.
  // Only the pedestrian moves. Keep the vehicle, fuel, money and trip intact.
  const {g,s}=v,e=s.lift,cs=Math.cos(g.yaw),sn=Math.sin(g.yaw);
  const base=s.id==='rail-harbor-north'?1:2.25;
  let pos;
  if(distance(g,s.accessX,s.accessZ)<5){
   for(const side of [1,-1]){
    const x=g.x+side*1.85*cs,z=g.z-side*1.85*sn;
    if(!g.solidAt(x,z,.35,false)&&!g.life.occupied(x,z,.5,false)&&!g.life.people.some(p=>!p.hidden&&distance(p,x,z)<.85)){
     pos={x,z};break
    }
   }
  }
  search: for(const step of (pos?[]:[base,1,0,-1]))for(const lateral of [0,1.2,-1.2,2.4,-2.4,3.4,-3.4]){
   const x=s.accessX+step*e.nx+lateral*e.nz,z=s.accessZ+step*e.nz-lateral*e.nx;
   if(g.solidAt(x,z,.35,false)||g.life.occupied(x,z,.55,false)||insideVehicle(g,x,z,.42,false))continue;
   if(g.life.people.some(p=>!p.hidden&&distance(p,x,z)<.85))continue;
   pos={x,z};break search
  }
  if(!pos){$('railTime').textContent='Exit busy · Try another station';return false}
  const dx=pos.x-g.x,dz=pos.z-g.z;
  g.releaseTraffic();g.driver='out';g.door=1;g.walkLower=false;g.walkRound=false;
  g.footX=(dx*cs-dz*sn)/2;g.footY=-(dx*sn+dz*cs)/2;
  g.walkX=g.walkY=0;g.walking=false;g.facing=1;g.back=false;arrivals.set(g,s);
  if(g.ignition){g.ignition.belt=false;g.ignition.warning=false}
  return true
 }
 function rideKey(e){
  const v=visit;if(!v)return false;
  if(v.choosing){
   if(e.code==='Escape'||e.code==='KeyP'){cancelChoice();e.preventDefault()}
   if(e.code==='Tab'){
    const buttons=Array.from(pick.querySelectorAll('button')),i=buttons.indexOf(document.activeElement);
    buttons[(i+(e.shiftKey?-1:1)+buttons.length)%buttons.length].focus();e.preventDefault()
   }
   return true
  }
  if(v.ride){
   if(!e.repeat){
    if(['Escape','KeyP','KeyE'].includes(e.code)&&v.ride.at)leaveTrain();
    else if(e.code==='KeyV')$('rideView').click();
    else if(e.code==='KeyF')$('rideSpeed').click()
   }
   return true
  }
  if(e.code==='KeyB'){if(!e.repeat)boardNow();e.preventDefault();return true}
  return false
 }
 board.onclick=boardNow;$('cancelRide').onclick=cancelChoice;alight.onclick=leaveTrain;
 $('rideSpeed').onclick=()=>{const r=visit?.ride;if(r){r.fast=!r.fast;$('rideSpeed').textContent=r.fast?'4× speed':'1× speed'}};
 $('rideView').onclick=()=>{const v=visit;if(v?.ride&&!v.map)v.ride.view=[1,3,0,2][v.ride.view]};
 function rideFrame(v,dt){
  const r=v.ride;
  if(r.at&&r.index<r.legs.length-1){
   r.dwell-=dt;
   if(r.dwell<=0){r.index++;r.elapsed=0;r.at=null}
  }
  const leg=r.legs[r.index],end=r.legs.at(-1).to;
  if(!r.at){
   r.elapsed=Math.min(leg.seconds,r.elapsed+dt*(r.fast?4:1));
   if(r.elapsed>=leg.seconds){r.at=leg.to;r.dwell=6}
  }
  const p=pose(leg,r.elapsed),arrived=r.at===end;
  alight.disabled=!r.at;
  $('rideSpeed').disabled=arrived;
  $('serviceName').textContent=(r.at?'AT STATION':'NEXT STOP')+'  ·  '+(r.index+1)+' / '+r.legs.length;
  $('nextStop').textContent=leg.to.name;
  const msg=arrived?'Arrived · Doors open':r.at?'Doors open · Departing in '+Math.ceil(r.dwell)+' s':nameOf(end)+' · '+Math.round(p.speed*3.6)+' km/h';
  if($('rideStatus').textContent!==msg)$('rideStatus').textContent=msg;
  $('tripProgress').querySelector('i').style.width=100*(r.index+p.d/leg.len)/r.legs.length+'%';
  const map=v.map||!v.view.cityMesh||r.view===2;
  $('rideView').hidden=!!v.map;$('rideView').textContent=['Side view','Outside','Front view','Map'][r.view];
  $('windscreen').hidden=map||r.view===3;
  if(map){railMap(v,p);return}
  const {view,g}=v,{c,w,h}=view;
  const sky=c.createLinearGradient(0,0,0,h*.55);
  sky.addColorStop(0,g.darkness>.6?'#162041':'#5084c2');sky.addColorStop(1,g.darkness>.6?'#895677':'#ffc690');
  c.fillStyle=sky;c.fillRect(0,0,w,h);
  const exterior=r.view===3;
  const scene=Object.assign(Object.create(g),{x:p.x,z:p.z,lower:true,parkedPlayer:g,orbitMode:false,passengerView:true,
   coach:exterior?{...p,line:v.line.id,stopped:!!r.at}:null});
  const eye={x:p.x,z:p.z,height:p.y+2.35,yaw:p.yaw+(r.view?PI/2:0),lower:true};
  if(exterior){
   const d=w<h?21:16;
   eye.x-=Math.sin(p.yaw)*d;eye.z-=Math.cos(p.yaw)*d;
   eye.height=p.y+5.1;eye.yaw=p.yaw
  }
  try{view.cityMesh.render(scene,Object.assign(Object.create(view),{platformEye:eye,cockpit:false,rescue:null}))}
  catch(err){console.warn('Rail map fallback',err);v.map=true;railMap(v,p)}
 }
 function railMap(v,p){
  const {w,h,c}=v.view,r=v.ride;
  c.save();c.fillStyle='#0c1c30';c.fillRect(0,0,w,h);
  const scale=Math.min((w-48)/578,(h*.56)/550);
  c.translate(w*.5,h*.47);c.scale(scale,-scale);c.lineCap='round';c.lineJoin='round';
  const path=(a,color,width)=>{c.strokeStyle=color;c.lineWidth=width/scale;c.beginPath();for(const q of a)c.lineTo(q.x,q.z);c.stroke()};
  const dot=(q,color,r)=>{c.beginPath();c.arc(q.x,q.z,r/scale,0,2*PI);c.fillStyle=color;c.fill()};
  for(const list of [[1,0,2],[3,4],[3,5,7,6,4]])path(list.map(i=>stations()[i]),'#405974',4);
  for(const leg of r.legs)path(leg.part,cssColor(v.s),4);
  for(const s of stations()){dot(s,'#0c1c30',6);dot(s,cssColor(s),4)}
  dot(r.legs.at(-1).to,'#ffcf61',7);dot(p,'#102439',9);dot(p,'white',6);c.restore();
  c.save();c.textBaseline='middle';c.font='bold '+(w<500?11:13)+'px system-ui';
  for(const s of stations()){
   const x=w/2+s.x*scale,y=h*.47-s.z*scale;
   const spread=w/2-252*scale>141;
   const center=s.id==='rail-north-exchange';
   const right=spread?s.x< -100:s.x>100;
   c.textAlign=center?'center':right?'right':'left';
   c.fillStyle=s===r.legs.at(-1).to?'#ffd377':'#eef9ff';c.strokeStyle='#102138';c.lineWidth=3;
   const name=nameOf(s),tx=x+(center?0:right?-10:10),ty=y+(center&&!spread?-21:0);
   c.strokeText(name,tx,ty);c.fillText(name,tx,ty);
  }
  c.restore()
 }


 function hide(){enter.hidden=true}
 function update(g,scene,onEnter){
  const s=scene==='race'&&near(g);
  if(!s){hide();return}
  enter.classList.toggle('pedestrian',!!g.onFoot);
  if(enter.hidden||enter.dataset.stop!==s.id){
   enter.dataset.stop=s.id;enter.style.setProperty('--route',cssColor(s));
   enter.innerHTML='<span>Enter station</span><small>'+s.name+'</small><kbd>I</kbd>';
   enter.onclick=onEnter;enter.hidden=false;
  }
 }
 function mesh(b,g,add,s){
  const e=s.lift,h=deck(s),base=Harbor.elevation(s.accessX,s.accessZ),color=colors[s.line];
  const open=near(g)?.id===s.id;
  const dark=0x16334b,white=0xe2f6f2;
  add({...e,lower:true},b.mesh('lift-'+s.id+'-'+open,box=>{
   box(0,base,0,3.12,h-base+3,2.35,0x254965);
   box(0,base,-1.2,2.72,h-base+2.7,.10,0x367887);
   for(const side of [-1,1]){
    box(side*1.49,base,-1.25,.22,h-base+3,.23,dark);
    box(side*1.32,base,-1.39,.09,h-base+2.9,.06,color);
    box(side*1.57,base,0,.06,h-base+2.8,.24,color);
   }
   for(let y=4.8+base;y<h;y+=3.2)box(0,y,-1.31,3,.16,.08,dark);
   box(0,base,-1.37,2.35,2.85,.08,0x0d232e);
   for(const side of [-1,1]){
    const x=side*(open?1.05:.53),w=open?.23:1.03;
    box(x,base,-1.45,w,2.66,.11,0x7399aa);
    box(x,base+1,-1.53,w*.76,1.38,.06,0x204458);
    box(side*1.19,base,-1.52,.1,2.8,.12,white);
   }
   box(0,base+.02,-1.79,3,.08,1.14,color);
   box(0,base+2.77,-1.74,3.7,.21,1.57,dark);
   box(0,base+2.98,-1.75,3.73,.13,1.59,color);
   box(0,base+3.1,-1.47,2.86,1.43,.28,dark);
   // Train pictogram on the entrance canopy.
   box(0,base+3.37,-1.64,1.09,.96,.09,white);
   box(0,base+3.77,-1.7,.83,.37,.05,dark);
   for(const side of [-1,1]){
    box(side*.33,base+3.47,-1.71,.16,.15,.05,color);
    box(side*.37,base+3.22,-1.68,.16,.17,.05,white);
   }
   box(0,h+2.85,0,3.4,.25,2.6,color);
  }));
  const lateral=s.axis?e.z-s.z:e.x-s.x,span=Math.abs(lateral)-5.5;
  const x=s.axis?e.x:s.x+Math.sign(lateral)*(5.5+span/2),z=s.axis?s.z+Math.sign(lateral)*(5.5+span/2):e.z;
  add({x,z,yaw:s.axis?PI/2:0,lower:true},b.mesh('footbridge-'+s.id,box=>{
   box(0,h-.1,0,span,.39,2.55,0x879ba8);
   for(const sign of [-1,1]){
    box(0,h+.28,sign*1.23,span,1.02,.1,dark);
    box(0,h+1.3,sign*1.23,span,.07,.11,color);
   }
  }));
 }
 function open(g,view,map,done){
  const s=near(g);if(!s){done();return}
  Trips.enterLift(g,s);
  const line=RailNetwork.trainPaths.find(l=>l.id===s.line);
  const side=Math.sign(s.axis?s.lift.z-s.z:s.lift.x-s.x);
  visit={s,line,g,view,map:map||!view.cityMesh,done,side,along:Math.max(-9,Math.min(9,s.landing)),target:Math.max(-9,Math.min(9,s.landing)),look:s.landing>0?2:0,elapsed:0,last:performance.now(),start:clock(g),text:'',next:0};
  board.disabled=true;board.textContent='Wait for train';hide();$('notice').hidden=true;
  game.classList.add('inStation');$('race').inert=true;
  panel.style.setProperty('--route',cssColor(s));panel.hidden=false;
  $('stationLine').textContent=RailNetwork.paths.find(l=>l.id===s.line).label+'  /  '+deck(s)+' m';
  $('stationName').textContent=s.name;
  $('railLook').textContent=visit.look===2?'Look ahead':'Look across';
  $('liftDoors').hidden=!!g.settings.reducedMotion;
  $('railTime').textContent='Lift to platform';
  $('stationExit').focus({preventScroll:true});
 }
 function exit(){
  if(!visit||visit.ride||visit.choosing)return;
  if(visit.traveled&&!street(visit))return;
  const {done,view,g}=visit;visit=null;
  panel.hidden=true;game.classList.remove('inStation');$('race').inert=false;
  view.last=g.t;done();
 }
 function move(n){
  if(!visit)return;
  visit.target=Math.max(-9,Math.min(9,visit.target+n*(visit.look===2?-3:3)));
 }
 function look(){
  if(!visit)return;
  visit.look=(visit.look+1)%3;
  $('railLook').textContent=['Look across','Look back','Look ahead'][visit.look];
 }
 $('railPrev').onclick=()=>move(-1);$('railNext').onclick=()=>move(1);$('railLook').onclick=look;$('stationExit').onclick=exit;
 function key(e){
  if(e.metaKey||e.altKey||e.ctrlKey)return;
  if(rideKey(e))return;
  if(['Escape','KeyP'].includes(e.code))exit();
  else if(['KeyW','ArrowUp','ArrowRight','KeyD'].includes(e.code))move(1);
  else if(['KeyS','ArrowDown','ArrowLeft','KeyA'].includes(e.code))move(-1);
  else if(e.code==='KeyL'){if(!e.repeat)look()}
  else return;
  e.preventDefault();
 }
 function plan(v,t){
  const {w,h,c}=v.view,scale=Math.min(w/34,h/21);
  c.save();c.fillStyle='#102438';c.fillRect(0,0,w,h);c.translate(w/2,h/2);c.scale(scale,scale);
  for(const n of [-1,1]){
   c.fillStyle='#52677a';c.fillRect(-13,n*4-1.58,26,3.16);
   c.fillStyle='#ffcd58';c.fillRect(-13,n*2.78,26,.13);
   c.fillStyle='#a7b2b9';c.fillRect(-17,n*.84,34,.1);
  }
  for(let x=-16;x<=16;x+=1.3){c.fillStyle='#354b60';c.fillRect(x,-.74,.18,1.48)}
  c.fillStyle=cssColor(v.s);
  c.fillRect(-12,5.6*v.side-1,2,2);
  for(let x=-10;x<12;x+=4){
   c.fillStyle='#a3b1bb';c.fillRect(x,-5.46,1.6,.56);c.fillRect(x,4.9,1.6,.56)
  }
  const tr=RailNetwork.trainPosition(v.line,t),dx=v.s.axis?tr.x-v.s.x:tr.z-v.s.z;
  if(Math.abs(dx)<23&&distance(tr,v.s.x,v.s.z)<24){
   c.fillStyle=cssColor(v.s);c.fillRect(dx-6,-1.35,12,2.7);
   c.fillStyle='#163548';for(let i=-5;i<=5;i+=2)c.fillRect(dx+i-.5,-.9,1,1.8);
  }
  c.translate(v.along,4*v.side);c.rotate([0,-v.side*PI/2,PI][v.look]);
  c.fillStyle='#fff';c.beginPath();c.moveTo(1,0);c.lineTo(-.6,-.62);c.lineTo(-.6,.62);c.fill();c.restore();
 }
 function frame(now){
  if(!visit)return;
  const v=visit,{g,s,view,side}=v,dt=Math.max(0,Math.min(.25,(now-v.last)/1000));
  v.last=now;
  if(v.ride){rideFrame(v,document.hidden?0:dt);return}
  if(v.choosing)return;
  if(!document.hidden){if(v.hold>0)v.hold-=dt;else v.elapsed+=dt}
  const t=v.start+v.elapsed;
  offsets.set(g,t-g.t);
  const low=g.settings.reducedMotion;
  v.along+=Math.sign(v.target-v.along)*Math.min(Math.abs(v.target-v.along),low?20:dt*4);
  const f=low?1:Math.min(1,v.elapsed/1.45),ease=f*f*(3-2*f);
  const crossing=low||v.map||v.traveled?1:Math.min(1,Math.max(0,(v.elapsed-1.45)/1.55));
  const slide=Math.max(0,Math.min(1,(f-.76)/.24));
  if(!$('liftDoors').hidden){
   $('liftDoors').style.setProperty('--slide',slide*100+'%');
   if(slide===1)$('liftDoors').hidden=true;
  }
  if(now>=v.next){
   v.next=now+200;
   const wait=doorTime(v,t);
   // Give a passenger arriving by lift time to board even at the end of a stop.
   if(board.disabled&&crossing===1&&f===1&&!wait)v.hold=5;
   board.disabled=f<1||crossing<1;
   const label=board.disabled?'Entering…':wait?'Wait for train':'Board train';
   if(board.textContent!==label)board.textContent=label;
   const msg=f<1?'Lift to platform':crossing<1?'Crossing footbridge':wait?'Train in '+wait+' s':'Doors open';
   if(msg!==v.text){$('railTime').textContent=msg;v.text=msg}
  }
  const forward=v.look===2?-v.target:v.target;
  $('railPrev').disabled=forward<=-9;$('railNext').disabled=forward>=9;
  if(v.map||!view.cityMesh){plan(v,t);return}
  const {c,w,h}=view,axis=s.axis,across=side*3.65;
  const base=Harbor.elevation(s.accessX,s.accessZ);
  const eye={x:s.x+(axis?v.along:across),z:s.z+(axis?across:v.along),lower:true,
   height:base+1.95+(deck(s)-base)*ease,yaw:(axis?PI/2:0)+(axis?1:-1)*side*[.28,PI/2,PI-.28][v.look]};
  if(crossing<1){
   // Start just outside the upstairs doors, walk straight between the rails,
   // then turn down the platform once clear of the opening.
   const smooth=t=>t*t*(3-2*t),walk=smooth(Math.min(1,crossing/.81));
   const turn=smooth(Math.max(0,(crossing-.62)/.38));
   const start=(axis?s.lift.z-s.z:s.lift.x-s.x)-side*1.67;
   const lateral=start+(across-start)*walk,along=s.landing+(v.along-s.landing)*turn;
   eye.x=s.x+(axis?along:lateral);eye.z=s.z+(axis?lateral:along);
   const yaw=axis?(side>0?PI:0):-side*PI/2;
   eye.yaw=yaw+Math.atan2(Math.sin(eye.yaw-yaw),Math.cos(eye.yaw-yaw))*turn;
  }
  const sky=c.createLinearGradient(0,0,0,h*.56);
  sky.addColorStop(0,g.darkness>.6?'#18203d':'#517ccb');sky.addColorStop(1,g.darkness>.6?'#734673':'#ffbe8c');
  c.fillStyle=sky;c.fillRect(0,0,w,h);
  const platformScene=Object.assign(Object.create(g),{x:s.x,z:s.z,parkedPlayer:g,orbitMode:false,lower:true});
  try{view.cityMesh.render(platformScene,Object.assign(Object.create(view),{platformEye:eye,cockpit:false,rescue:null}))}
  catch(err){console.warn('Using station plan',err);v.map=true;plan(v,t)}
 }
 function walkingInfo(g){
  const s=arrivals.get(g);
  if(!s)return null;
  if(g.seated){arrivals.delete(g);return null}
  if(!g.onFoot)return null;
  const p=g.walker;
  const here=distance(p,s.accessX,s.accessZ)<25?s.name:
   Object.assign(Object.create(g),{x:p.x,z:p.z}).neighborhood;
  return {here,meters:Math.round(distance(p,g.x,g.z))}
 }
 return {near,clock,mesh,open,frame,hide,key,update,walkingInfo};
})();
