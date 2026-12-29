// The challenge referee samples the real car after each physics step.
// All exclusive checkpoints are virtual, with no collision proxies.
window.CityTours=(()=>{
 'use strict';
 let c,s,run,ghost=[],timed=false;
 const week=()=>Math.floor((Date.now()+259200000)/604800000);
 const location=id=>Trips.places.find(v=>v.id===id)||Career.stops.find(v=>v.id===id);
 const clue=[
   ['plaza','Look beside the fountain west of the starting lights.'],
   ['diner','The smell of breakfast leads south from the plaza.'],
   ['store','A shop faces the Harbor apartments.'],
   ['garage','A mechanic left something at West End.'],
   ['market','Find the parcel counter in South Market.'],
   ['island','Look beyond the bridges on Beacon Island.']
 ];
 const photos=['hospital','skyloop','railstop','airport','plaza','westline'];
 const gates=[{x:3,z:-14,name:'Starting line'},{x:3,z:55,name:'Hospital gate'},{x:42,z:80,name:'East Avenue'},{x:87,z:42,name:'East bend'},{x:87,z:0,name:'Finish'}];
 const school=[{x:3.5,z:27,name:'Keep right · Below 45 km/h'},{x:8,z:58,name:'Stop by the hospital'},{x:40,z:80,name:'Turn east · Stay below 45'},{x:76,z:60,name:'Park at the fire station'}];
 const photoKey=i=>'escape-city.life.card.1.'+i;
 const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
 const grid=arr=>'<div class="cl-grid">'+arr.join('')+'</div>';
 const b=(a,l,d,h)=>c.button('tour:'+a,l,d,h);
 function init(api){
   c=api;s=c.save.tours;
   for(const [k,n] of [['found',clue.length],['photos',photos.length]])s[k]=Array.from(new Set((Array.isArray(s[k])?s[k]:[]).filter(i=>Number.isInteger(i)&&i>=0&&i<n)));
   if(!s.parking||typeof s.parking!=='object')s.parking={};
   try{
     const rows=JSON.parse(localStorage.getItem('escape-city.life.ghost.1'));
     if(Array.isArray(rows)&&rows.length<=1900&&rows.every(p=>Array.isArray(p)&&p.length===4&&p.every(Number.isFinite)))ghost=rows;
   }catch{}
 }
 function menu(){
   if(run)return '<h3>'+c.escape(goal().name)+'</h3><p>'+c.escape(hint())+'</p>'+grid([b('continue','Continue challenge','Follow the turquoise marker','hot'),b('cancel','End challenge','No reward for this attempt')]);
   const next=clue.findIndex((v,i)=>!s.found.includes(i));
   const board=s.week===week()?s.times||[]:[];
   return '<h3>Start a challenge</h3><p>Park before starting. A new challenge replaces your current route. Stop at the marker and tap the action or press Y.</p>'+
     grid([b('school',s.licence?'Retake licence test':'Driving school','Follow four checkpoints, respect signals and keep below 45 km/h.','hot'),
       b('ghost','Ghost Run','Beat your own replay · '+(s.best?Number(s.best).toFixed(2)+' s':'Set a time')),
       b('hunt','Treasure hunt · '+s.found.length+'/'+clue.length,next<0?'All collected · Replay for practice':clue[next][1])])+
     '<h3>Parking Master</h3><p>Finish inside the lines and face the indicated direction. Avoid impacts for three stars.</p>'+
     grid([b('clock',timed?'Timed · 90 s':'Untimed','Switch challenge clock'),...Trips.parking.map((v,i)=>b('park:'+i,v.name+' '+ '★'.repeat(Math.min(3,Math.max(0,s.parking[i]||0))),v.info))])+
     '<h3>Photo hunt · '+s.photos.length+'/'+photos.length+'</h3><p>Park within 14 m and frame your view using the in-game camera. Postcards are saved locally.</p>'+
     grid(photos.map((k,i)=>b('photo:'+i,location(k).name,s.photos.includes(i)?'Retake postcard':'Collect 65 cr and 20 XP')))+
     '<div class="cl-album">'+s.photos.map(i=>{
       let img;try{img=localStorage.getItem(photoKey(i))}catch{}
       return img&&/^data:image\/(jpeg|png);base64,[a-z0-9+/=]+$/i.test(img)?'<img src="'+img+'" alt="'+c.escape(location(photos[i]).name)+'">':'';
     }).join('')+'</div><h3>Weekly time trial · Personal top five</h3><p>'+
     (Array.isArray(board)&&board.length?board.map(t=>Number(t).toFixed(2)+' s').join(' · '):'Complete a Ghost Run to post your first time this week.')+'</p>';
 }
 function click(a){
   const [,kind,n]=a.split(':'),g=c.g;
   if(kind==='clock'){timed=!timed;return}
   if(kind==='continue'){c.close();return}
   if(kind==='cancel'){cancel();return}
   if(!['school','ghost','hunt','park','photo'].includes(kind)||run)return;
   if(!g.seated||!g.stopped||g.patrol?.active||g.tollGate)return c.notice('Park safely to begin.');
   if(CityJobs.active())return c.notice('End your current shift before taking a challenge.');
   const i=kind==='hunt'?Math.max(0,clue.findIndex((_,j)=>!s.found.includes(j))):Number(n)||0;
   const stops={school,ghost:gates,hunt:[location(clue[i]?.[0])],park:[Trips.parking[i]],photo:[location(photos[i])]}[kind];
   if(!stops[0])return;
   c.start('play');
   run={kind,i,stops,step:0,time:0,reverse:0,forward:0,impacts:0,overspeed:0,hold:0,frames:[],index:0,next:0};
   c.close();c.notice(kind==='hunt'?clue[i][1]:hint());
 }
 const goal=()=>run?.stops[run.step];
 function hint(){
   if(!run)return '';
   const r=run;
   if(r.kind==='ghost')return r.step?'Gate '+r.step+'/4 · '+r.time.toFixed(1)+' s':'Stop at start · Press Y to set off';
   if(r.kind==='park')return (r.message||'Align inside the bay')+(timed?' · '+Math.ceil(90-r.time)+' s':'');
   if(r.kind==='school')return 'Test '+(r.step+1)+'/4 · '+(r.step%2?'Stop here':'Below 45 km/h');
   if(r.kind==='hunt')return clue[r.i][1];
   return 'Stop and tap Capture';
 }
 function prompt(){
   if(!run||!c.g.stopped||!c.g.seated)return '';
   const d=dist(c.g,goal());
   if(run.kind==='ghost'&&!run.step&&d<7)return 'Start run';
   if(run.kind==='photo'&&d<14)return 'Capture';
   if(run.kind==='hunt'&&d<7)return 'Collect treasure';
   return '';
 }
 function action(){
   if(!prompt())return;
   const {kind,i}=run;
   if(kind==='ghost'){run.step=1;run.time=0;return}
   if(kind==='photo'){
     const canvas=document.createElement('canvas'),src=document.getElementById('street');
     canvas.width=320;canvas.height=Math.round(320*src.height/src.width);
     const ctx=canvas.getContext('2d');
     ctx.drawImage(src,0,0,canvas.width,canvas.height);
     try{localStorage.setItem(photoKey(i),canvas.toDataURL('image/jpeg',.75))}
     catch{c.notice('Postcard storage full. No photo saved.');return}
     run=null;
     if(!s.photos.includes(i)){s.photos.push(i);c.earn(65,20,'Postcard collected')}
     else c.notice('Postcard replaced');
   }else{
     run=null;
     if(!s.found.includes(i)){
       s.found.push(i);c.earn(80+15*i,25,s.found.length===3?'Treasure · Aurora paint unlocked':'Treasure collected');
     }else c.notice('Practice complete');
   }
 }
 function event(type){
   if(!run)return;
   if(['citation','road-ticket','ambulance','crash','bump','barrier','scrape'].includes(type)){
     run.impacts++;
     if(run.kind==='school'){cancel();c.notice('Test ended · Avoid impacts and follow signals. Retry for free.')}
   }
 }
 function cancel(){run=null}
 function parking(g,p,r,dt){
   if(timed&&r.time>90){cancel();c.notice('Time up · Try again or turn the clock off');return}
   const d=dist(g,p),a=g.yaw-p.yaw;
   if(d<10)r[g.reverse?'reverse':'forward']+=Math.max(0,g.speed)*dt;
   else r.reverse=r.forward=0;
   const q=relativeTo(p,g.x,g.z),sn=Math.abs(Math.sin(a)),cs=Math.cos(a);
   r.message=d>10?p.info:cs<.97?'Face '+(p.yaw?'south':'north'):
    Math.abs(q.right)+cs+2.06*sn>p.w/2?'Centre between lines':
    Math.abs(q.front)+sn+2.06*cs>p.l/2?'Move inside bay':
    p.id==='reverse'&&r.reverse<.45?'Back into the bay':p.id==='forward'&&r.forward<.45?'Drive into the bay':
    !g.stopped?'Brake to stop':g.tx?.o.mode==='Realistic'&&g.tx.pos!=='P'?'Select P':'Hold still';
   if(r.message!=='Hold still'){r.hold=0;return}
   if((r.hold+=dt)<1.2)return;
   const stars=1+Number(r.impacts===0)+Number(d<.85&&cs>.99);
   s.parking[r.i]=Math.max(s.parking[r.i]||0,stars);run=null;
   c.earn(25*stars+(timed?20:0),10*stars,'Parking · '+stars+'/3 stars');
 }
 function tick(dt){
   if(!run)return;
   const r=run,g=c.g,p=goal();
   if(!g.seated){cancel();c.notice('Challenge ended · Return to your car to retry');return}
   r.time+=dt;
   if(r.kind==='park')return parking(g,p,r,dt);
   if(r.kind==='school'){
     r.overspeed=g.speed*3.6>45?r.overspeed+dt:0;
     if(r.overspeed>.65){cancel();c.notice('Test ended · Stay below 45 km/h');return}
     if(dist(g,p)>7||(r.step%2&&!g.stopped))return;
     if(++r.step===school.length){s.licence=true;run=null;c.earn(150,55,'Driving licence earned')}
     else c.notice(goal().name);
   }else if(r.kind==='ghost'&&r.step){
     if(r.time>180){cancel();c.notice('Time trial ended · Retry at the line');return}
     if(r.time>=r.next){
       r.frames.push([r.time,g.x,g.z,g.yaw].map(x=>+x.toFixed(3)));r.next+=.1;
     }
     while(r.index+1<ghost.length&&ghost[r.index+1][0]<r.time)r.index++;
     if(dist(g,p)>10)return;
     if(++r.step<gates.length){c.notice(goal().name);return}
     const best=!s.best||r.time<s.best;
     if(best){
       ghost=r.frames;s.best=r.time;
       try{localStorage.setItem('escape-city.life.ghost.1',JSON.stringify(ghost))}catch{c.notice('Replay available for this session only')}
     }
     if(s.week!==week()||!Array.isArray(s.times)){s.week=week();s.times=[]}
     s.times.push(r.time);s.times.sort((a,b)=>a-b);s.times=s.times.slice(0,5);
     run=null;c.earn(best?120:60,25,(best?'Personal best · ':'Finished · ')+r.time.toFixed(2)+' s');
   }
 }
 function draw(batch,add,g){
   if(!run)return;
   const p=goal(),r=run;
   if(dist(g,p)<120){
     if(r.kind==='park')add(p,batch.mesh('cl-parking-'+r.i,box=>{
       for(const side of [-1,1]){
         box(side*p.w*.5,.068,0,.105,.03,p.l,0x66ffdf);
         box(0,.068,side*p.l*.5,p.w,.03,.105,0x66ffdf);
         for(let i=0;i<4;i++)box(side*i*.19,.08,1.4-i*.21,.28,.03,.26,0xffdf6b)
       }
     }));
     if(r.kind==='hunt')add({x:p.x,z:p.z,yaw:g.settings.reducedMotion?0:g.t},batch.mesh('cl-treasure',box=>{
       box(0,.42,0,1.4,.76,.96,0xd07923);box(0,1.18,0,1.45,.38,1,0xffb934,.8);
       for(const x of [-.48,.48])box(x,.42,0,.12,1.12,1.06,0xffef82);box(0,.9,-.5,.25,.36,.12,0x472644);
     }));
   }
   if(r.kind!=='ghost'||!r.step||!ghost.length)return;
   const a=ghost[r.index],b=ghost[r.index+1];if(!a||!b)return;
   const t=Math.max(0,Math.min(1,(r.time-a[0])/(b[0]-a[0]||1)));
   const obj={x:a[1]+(b[1]-a[1])*t,z:a[2]+(b[2]-a[2])*t,yaw:a[3]+Math.atan2(Math.sin(b[3]-a[3]),Math.cos(b[3]-a[3]))*t};
   if(dist(g,obj)>135||dist(g,obj)<1.2)return;
   // Open contour model so the driver can see the track through the replay.
   add(obj,batch.mesh('cl-replay',box=>{
     for(const k of [-1,1]){
       for(const y of [.25,.82]){
         box(.99*k,y,0,.055,.05,4.1,0x55ffff);box(0,y,k*2.025,2,.05,.05,0x48ffec);
       }
       box(.72*k,1.32,0,.07,.07,1.98,0x87abff);box(0,1.32,.99*k,1.5,.07,.07,0x87abff);
       for(const j of [-1,1]){box(.72*k,.82,.99*j,.06,.51,.06,0x7ef9ff);box(k,.15,1.3*j,.1,.6,.62,0x4576ef)}
     }
   }));
 }
 return {init,menu,click,goal,hint,prompt,action,cancel,draw,tick,event};
})();
