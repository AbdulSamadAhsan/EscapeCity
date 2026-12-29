// Escape City Drift · Railway Hub v1.
// Additive Free Roam simulation. Never changes the original rail gates,
// existing AI routes, car handling, police enforcement, or GPS selections.
'use strict';
globalThis.RailwayExperience=(()=>{
 const KEY='escape-city-drift-railway-hub-v1';
 const rail={x:106,z:546},park={x:122,z:542};
 const drop={taxi:{x:-17,z:-9,name:'Sunset Plaza'},emergency:{x:8.2,z:58,name:'Sunset Hospital'}};
 const types=[
  {id:'local',name:'Island Local',color:0xc94540,stop:11,pay:24},
  {id:'express',name:'Harbor Express',color:0x148da4,stop:7,pay:30},
  {id:'freight',name:'Coastal Freight',color:0xc89539,stop:3,pay:22}
 ];
 const inRange=(p,q,r)=>!!p&&Math.hypot(p.x-q.x,p.z-q.z)<r;
 const player=g=>g.onFoot&&g.walker?g.walker:g;
 const safeNumber=v=>Math.min(9999,Math.max(0,Math.floor(Number(v)||0)));
 function load(){
  let s={};
  try{s=JSON.parse(localStorage.getItem(KEY)||'{}')||{}}catch{}
  return {enabled:s.enabled!==false,sound:!!s.sound,
   completed:safeNumber(s.completed),safeWaits:safeNumber(s.safeWaits),
   parking:safeNumber(s.parking),service:safeNumber(s.service),
   assistance:safeNumber(s.assistance),visits:safeNumber(s.visits)};
 }
 function save(s){
  try{localStorage.setItem(KEY,JSON.stringify({
   enabled:s.enabled,sound:s.sound,completed:s.completed,
   safeWaits:s.safeWaits,parking:s.parking,service:s.service,
   assistance:s.assistance,visits:s.visits}))}catch{}
 }
 function state(g){
  if(g.railwayHub)return g.railwayHub;
  const base=load();
  return g.railwayHub={...base,previousRail:g.cityLife?.rail||0,
   trainNumber:0,trainType:types[0],stationTrain:null,
   job:null,parkedAt:null,railWait:false,lastBell:-100,
   lastMessage:'Railway Hub ready',lastService:'',audioContext:null,crossingCandidate:null,lastBlockAlert:-100,crossingStart:0};
 }
 function notice(g,s,msg){
  s.lastMessage=msg;
  if(inRange(player(g),rail,125)){
   try{g.trip?.toast?.(msg)}catch{}
   if(s.sound)speak(s,msg);
  }
 }
 function speak(s,msg){
  // Browser speech is opt-in; silently skip unsupported/offline browsers.
  try{
   if(!s.sound||typeof window==='undefined'||!window.speechSynthesis||
       typeof SpeechSynthesisUtterance==='undefined')return;
   if(window.speechSynthesis.speaking)return;
   const u=new SpeechSynthesisUtterance(msg);
   u.volume=.28;u.rate=1.05;u.lang='en-US';
   window.speechSynthesis.speak(u);
  }catch{}
 }
 function bell(s){
  if(!s.sound||typeof window==='undefined')return;
  try{
   const C=window.AudioContext||window.webkitAudioContext;
   if(!C)return;
   const ac=s.audioContext||(s.audioContext=new C());
   if(ac.state==='suspended')ac.resume().catch(()=>{});
   for(const [i,f] of [[0,784],[1,988]]){
    const osc=ac.createOscillator(),gain=ac.createGain(),when=ac.currentTime+i*.19;
    osc.type='sine';osc.frequency.value=f;
    gain.gain.setValueAtTime(.0001,when);
    gain.gain.exponentialRampToValueAtTime(.015,when+.025);
    gain.gain.exponentialRampToValueAtTime(.0001,when+.165);
    osc.connect(gain);gain.connect(ac.destination);
    osc.start(when);osc.stop(when+.18);
   }
  }catch{}
 }
 function boarding(s,g){
  const service=s.stationTrain;
  return !!(service&&service.type.id!=='freight'&&g.t-service.since<service.type.stop);
 }
 function status(g,s){
  const crossing=g.cityLife?.rail||0;
  if(crossing>0)return 'Crossing active · gates closed · '+Math.max(0,Math.ceil(16-crossing))+' s';
  const svc=s.stationTrain;
  if(svc){
   const age=g.t-svc.since;
   if(age<svc.type.stop)return svc.type.name+(boarding(s,g)?' at platform · doors open':' at platform · no boarding');
   if(age<23)return svc.type.name+' departing platform';
  }
  const phase=((g.t+6)%48+48)%48;
  const estimate=Math.max(1,Math.ceil(phase<4?4-phase:52-phase));
  return 'Next crossing window in approximately '+estimate+' s';
 }
 function tick(g,dt){
  if(!g?.roam)return;
  const s=state(g);
  if(!s.enabled)return;
  const active=Number(g.cityLife?.rail)||0,nearRail=inRange(player(g),rail,40);
  if(active>0&&s.previousRail<=0){
   s.trainType=types[s.trainNumber++%types.length];
   s.stationTrain=null;
   s.railWait=false;
   if(nearRail){notice(g,s,s.trainType.name+' approaching. Stay behind the barrier.');bell(s)}
  }
  if(active>0&&nearRail&&g.stopped&&Math.abs(g.x-106)>5){s.railWait=true;s.crossingStart=Math.sign(g.x-106)}
  if(active>0&&nearRail&&g.life?.cars?.some(v=>Math.abs(v.x-106)<3&&Math.abs(v.z-546)<14&&v.speed<.5)&&g.t-s.lastBlockAlert>12){
   s.lastBlockAlert=g.t;notice(g,s,'Railway police · Please keep the crossing clear.');
  }
  if(active<=0&&s.previousRail>0){
   s.stationTrain={since:g.t,type:s.trainType};
   if(s.railWait&&s.crossingStart)s.crossingCandidate={side:s.crossingStart,at:g.t};
   s.railWait=false;
   notice(g,s,s.trainType.name+' arrived at Island Central.');
   if(nearRail)bell(s);
  }
  s.previousRail=active;
  if(!active&&s.crossingCandidate){
   const p=s.crossingCandidate,across=Math.sign(g.x-106)===-p.side&&Math.abs(g.z-546)<14&&Math.abs(g.x-106)>5;
   if(across&&g.t-p.at<40){s.safeWaits++;save(s);s.crossingCandidate=null;notice(g,s,'Achievement · Safe railway crossing');}
   else if(g.t-p.at>=40)s.crossingCandidate=null;
  }
  if(s.stationTrain&&g.t-s.stationTrain.since>23)s.stationTrain=null;
  if(s.job&&g.seated&&g.stopped&&inRange(g,s.job.to,12)&&g.t-s.job.at>1){
   const j=s.job,late=g.t-j.at>j.limit;
   const amount=late?Math.floor(j.reward*.6):j.reward;
   g.coins=(Number(g.coins)||0)+amount;
   s.completed++;
   if(j.kind==='emergency')s.assistance++;
   s.job=null;save(s);
   notice(g,s,(late?'Late arrival':'Trip complete')+' · '+amount+' credits earned');
  }
  // Each parked station car is tracked only in this extension; no car physics changes.
  if(s.parkedAt!=null&&!g.stopped)s.parkedAt=null;
 }
 function available(g,s){
  if(!inRange(player(g),rail,39))return 'Drive to Island Rail Crossing using City GPS.';
  if(!g.stopped)return 'Stop the vehicle at the station before interacting.';
  if(g.patrol?.active)return 'Finish the police stop before using station services.';
  return '';
 }
 function row(btn,cmd,title,info){
  return '<div class="waypoint" style="margin:7px 0">'+btn('railway-'+cmd,title,'slant')+
   '<small style="display:block;margin:3px 5px 10px">'+info+'</small></div>';
 }
 // Use the Hub's Close action for both keyboard shortcuts.
 function closeRailwayHub(event){
  if(event.repeat||event.defaultPrevented||!['Escape','KeyP'].includes(event.code))return;
  const hub=document.querySelector('#overlay:not([hidden]) #panel [data-go="railway-toggle"]');
  const close=hub?.closest('#panel')?.querySelector('[data-go="back"]');
  if(!close)return;
  event.preventDefault();
  event.stopPropagation();
  close.click();
 }
 document.addEventListener('keydown',closeRailwayHub,true);
 function menu(g,saveState,btn){
  const s=state(g),restriction=available(g,s);
  const service=s.stationTrain;
  const trip=s.job?s.job.kind==='taxi'?'Taxi passenger':'Medical passenger':null;
  const tripText=trip?trip+' · '+s.job.to.name+' · '+Math.max(0,Math.ceil(s.job.limit-(g.t-s.job.at)))+' s target':'No active station mission';
  const awards=['Trips '+s.completed,'Safe crossings '+s.safeWaits,'Parking '+s.parking,
   'Shops '+s.service,'Assists '+s.assistance].join(' · ');
  const announcement=s.lastMessage;
  return {title:'Island Central · Railway Hub',
   html:'<p>Optional railway activities for Free Roam. Original driving and crossing rules remain unchanged.</p>'+
   row(btn,'toggle','Railway activities · '+(s.enabled?'On':'Off'),'Disable to hide new trains, NPCs, and missions without changing the original railway crossing.')+
   (s.enabled?
   '<div class="tollSlip"><strong>Railway information</strong><small>'+status(g,s)+'</small>'+
   '<p>Current service · '+s.trainType.name+'</p>'+
   '<small>Platforms 1 and 2 · Local / Express / Freight · Fictional timetable, synchronized to in-game cycles</small>'+
   '<p><strong>City rail network</strong> · Harbor Line, Crosstown Line and Northern Loop</p>'+
   '<small>8 elevated stations are in City GPS. Enter a lift, wait for the train, then board and choose any of the other seven stations. Exit on foot. Your vehicle stays parked.</small>'+
   '<p>Public announcement · '+announcement+'</p></div>'+
   row(btn,'sound','Station announcements · '+(s.sound?'On':'Off'),'Opt-in spoken announcements and crossing chimes; respects browser audio support.')+
   (restriction?'<p>'+restriction+'</p>':'<p>Station services available · vehicle parked</p>')+
   row(btn,'taxi','Start station taxi mission','Pick up passengers and drive to Sunset Plaza · 24 credits plus safe timing.')+
   row(btn,'emergency','Medical transport mission','Carry a passenger to Sunset Hospital · 45 credits for timely arrival.')+
   '<p><strong>Active trip:</strong> '+tripText+'</p>'+
   (s.job?row(btn,'cancel','Cancel railway mission','Does not affect existing career or City GPS missions.'):'')+
   row(btn,'park',s.parkedAt==null?'Issue station parking ticket':'Finish station parking','Parking bay near station entrance · free vehicle-parking simulation.')+
   row(btn,'tea','Order tea at the station stall · 3 cr','Optional snack; purchases use existing in-game credits.')+
   row(btn,'ticket','Buy a platform ticket · 2 cr','Visit the station ticket desk and collect a receipt.')+
   row(btn,'police','Speak to railway police','Ask the crossing guard about barriers, traffic and passenger safety.')+
   '<p><strong>Railway achievements</strong></p><small>'+awards+'</small>'+
   '<small>Island Central doors open after the crossing gates reopen. Railway jobs do not override GPS, traffic enforcement or police chases.</small>'
   :'<p>Railway activities are disabled. Existing Free Roam railway crossing remains available.</p>')+
   btn('planner','Open City GPS','slant','map')+btn('resume','Back to drive','primary','play')};
 }
 function command(g,arg,saveState,btn){
  const s=state(g);
  if(arg==='toggle'){s.enabled=!s.enabled;save(s);return menu(g,saveState,btn)}
  if(arg==='sound'){s.sound=!s.sound;save(s);if(s.sound)bell(s);return menu(g,saveState,btn)}
  if(!s.enabled)return menu(g,saveState,btn);
  if(arg==='cancel'){
   if(s.job){s.job=null;s.lastMessage='Station mission cancelled';}
   return menu(g,saveState,btn);
  }
  const problem=available(g,s);
  if(problem){s.lastMessage=problem;return menu(g,saveState,btn)}
  if(arg==='taxi'||arg==='emergency'){
   if(s.job||g.trip?.job){s.lastMessage='Finish your active delivery before taking another job';return menu(g,saveState,btn)}
   const to=drop[arg],reward=arg==='taxi'?24:45,limit=arg==='taxi'?160:155;
   s.job={kind:arg,to,reward,limit,at:g.t};
   s.visits++;save(s);
   s.lastMessage=(arg==='taxi'?'Passenger onboard':'Medical passenger onboard')+' · Destination: '+to.name;
  }else if(arg==='park'){
   if(!inRange(player(g),park,23)){s.lastMessage='Park near the station entrance, east of the crossing';return menu(g,saveState,btn)}
   if(s.parkedAt==null){
    s.parkedAt=g.t;s.parking++;s.lastMessage='Free station parking ticket issued';save(s);
   }else{s.lastMessage='Parking complete · '+Math.ceil(g.t-s.parkedAt)+' s';s.parkedAt=null}
  }else if(arg==='tea'||arg==='ticket'){
   const price=arg==='tea'?3:2;
   if((saveState?.money||0)<price)s.lastMessage='Not enough credits · '+price+' required';
   else{
    saveState.money-=price;s.service++;save(s);
    s.lastService=arg;s.lastMessage=arg==='tea'?'Tea served · 3 credits':'Platform ticket issued · 2 credits';
   }
  }else if(arg==='police'){
   s.visits++;save(s);
   s.lastMessage=(g.cityLife?.rail>0?'Railway police · Gate closed. Wait for the train.':
    'Railway police · Use the footbridge, watch the yellow line, and obey the crossing signal.');
  }
  return menu(g,saveState,btn);
 }
 function draw(b,g,add,range){
  if(!g?.roam)return;
  const s=state(g);if(!s.enabled||range(rail)>145*145)return;
  const quality=g.settings?.quality||'auto',lite=quality==='low';
  const rainy=!!(g.settings?.rain||g.settings?.sky==='Heavy rain'||g.settings?.weather==='rain');
  const night=g.settings?.timeOfDay==='night'||g.world?.clock==='Night';
  const red=0xd54d41,amber=0xffca59,ink=0x21364a,white=0xeef1e9;
  // Local-scene coordinates: x=0 is the existing track centre and z=0 the crossing.
  add({...rail,yaw:0},b.mesh('railway-hub-furniture-'+lite+'-'+rainy+'-'+night,box=>{
   // Platform arrival boards, integrated departures display and benches.
   for(const side of [-1,1]){
    const x=side*8.7;
    box(x,3.18,26,2.7,.85,.2,ink);
    box(x,3.32,26,2.5,.47,.22,0x1b6980);
    for(let i=0;i<5;i++)box(x-.96+i*.46,3.43,26.13,.27,.14,.045,i%2?white:amber);
    box(x,2.55,26,.2,.64,.16,0x5f7686);
    for(let k=0;k<3;k++)box(side*9.65,.7,15+k*11,.16,2.5,.16,ink);
    if(!lite)for(let k=0;k<5;k++){
     box(side*9.25,.75,18+k*4,.36,.44,.34,k%2?0xb58a64:0x8e7156);
     box(side*9.25,1.21,18+k*4,.4,.06,.38,white);
    }
   }
   // Ticket counter, tea stall, station police kiosk, taxi stand and park bays.
   box(21.5,0,5,5.1,2.4,3.9,0x8c5341);
   box(21.5,2.42,5,6.1,.26,4.8,red);
   box(21.5,1.2,2.98,4.2,.45,.16,0xd3c4a3);
   box(21.5,1.75,2.9,3.5,.22,.15,amber);
   for(const x of [19.7,20.9,22.1,23.3])box(x,1.67,2.7,.25,.3,.2,white);
   box(17.5,0,-13,3.2,2.8,3,0x335875);
   box(17.5,2.8,-13,3.8,.3,3.8,0x65afae);
   box(17.5,1.8,-11.48,2.7,.54,.14,0x0d3041);
   for(const z of [-19,-12,-5]){
    for(const x of [12,17,22]){
     box(x,.04,z,2.2,.035,.14,white);
     box(x-1.1,.04,z+2,.12,.035,4.1,amber);
    }
   }
   for(const x of [13,20]){
    box(x,0,-20,.17,4.9,.17,ink);
    box(x,4.6,-20,.45,.3,.45,night?0xfff2a0:0x7aa3aa);
   }
   // Wet platform and entrance reflections, without changing the game's weather.
   if(rainy)for(const x of [-8.4,8.4,18,23])for(const z of [15,26,38]){
    box(x,.74,z,.6,.014,1.1,0x6b9fae);
   }
   if(night)for(const x of [-7.9,7.9])for(const z of [16,29,42])
    box(x,3.91,z,1.7,.055,.25,0xffedac);
   // Guard's signal board and reflective crossing guideposts, off the road.
   for(const x of [-7,7]){
    box(x,0,-7,.2,2.4,.2,ink);
    box(x,2.05,-7,1.4,.7,.16,amber);
    box(x,2.15,-6.89,1,.13,.08,ink);
   }
  }));
  add({...rail,yaw:0},b.mesh('railway-parking-exit-'+(s.parkedAt!=null),box=>{
   // Decorative ticket barrier, outside the original traffic lane.
   box(12,0,-15,.55,1.55,.55,ink);
   box(12,1.55,-15,.75,.4,.7,amber);
   const open=s.parkedAt!=null;
   for(let j=0;j<5;j++)box(12+(open?.14:j*.65),open?1.85+j*.52:1.55,-15,
    open?.22:.68,open?.6:.19,.12,j%2?white:red);
  }));
  const guard={x:120,z:537,yaw:g.cityLife?.rail>0?-1.5:-.7,tint:6,stride:0,traffic:true,idle:true,signal:g.cityLife?.rail>0?'stop':null};
  if(range(guard)<85*85)add(guard,b.human(guard));
  if(!lite){
   const guard2={x:95.5,z:536.5,yaw:1.1,tint:6,stride:0,traffic:true,idle:true};
   if(range(guard2)<85*85)add(guard2,b.human(guard2));
  }
  // Passengers walk along existing platforms; all stay behind the yellow line.
  for(let i=0;i<(lite?3:8);i++){
   const side=i%2?1:-1,walk=!g.settings?.reducedMotion;
   const phase=g.t*(i%3===0?.65:.32)+i*1.8;
   const z=558+(i%4)*8+(walk?2.4*Math.sin(phase):0);
   const boardingNow=boarding(s,g);
   if(boardingNow&&i%3===0&&(g.t-s.stationTrain.since)/s.stationTrain.type.stop>(i+1)/(lite?5:10))continue;
   const x=106+side*(7.4-(boardingNow&&walk?1.0*Math.abs(Math.sin(phase*.8)):0));
   const p={x,z,yaw:Math.sin(phase)>0?0:Math.PI,tint:i%6,stride:walk?phase*2:0,
    traffic:true,idle:!walk};
   if(range(p)<95*95)add(p,b.human(p,false));
   if(!lite&&i%2===0)add({x:x+side*.28,z:z-.65,yaw:0},
    b.mesh('rail-luggage-'+i%3,box=>{
     box(0,.0,0,.42,.76,.34,i%3===0?red:0x547e92);
     box(0,.75,0,.2,.18,.1,ink);
    }));
  }
  const service=s.stationTrain;
  if(service){
   const elapsed=Math.max(0,g.t-service.since),dwell=service.type.stop;
   if(elapsed<23){
    const advance=Math.min(85,Math.max(0,elapsed-dwell)**2*.62);
    const color=service.type.color,freight=service.type.id==='freight';
    for(let n=0;n<2;n++){
     const z=577+advance-n*12.4;
     if(z>665)continue;
     add({x:106,z,yaw:0},b.mesh('station-service-'+service.type.id+'-'+(elapsed<dwell),box=>{
      const top=freight?2.8:3.36,glass=0x23516d;
      box(0,.32,0,2.7,top-.32,11.85,freight?0x885e34:0xe9e7d6);
      box(0,1.39,0,2.8,.27,12.0,color);
      box(0,top,0,2.55,.19,11.8,0x60778b);
      for(const side of [-1,1]){
       for(const k of [-3.8,3.8])box(side*1.21,.1,k,.44,.68,.98,ink);
       if(freight){
        for(let k=-4;k<=4;k+=2)box(side*1.4,1.4,k,.09,1.6,.08,0xb68b57);
        box(side*1.42,2.8,0,.09,.18,9.9,0x4c422f);
       }else{
        for(let k=-4.8;k<=4.8;k+=1.7)box(side*1.39,1.92,k,.08,.85,1.14,glass);
        for(const k of [-2.9,2.9]){
         box(side*1.44,.54,k,.06,2.3,1.17,elapsed<dwell?glass:0xd8dbd6);
         box(side*1.48,.55,k,.04,.11,1.24,color);
        }
       }
      }
      for(const face of [-1,1]){
       box(0,1.9,face*5.99,2.32,1.03,.09,freight?0x624b34:glass);
       for(const side of [-1,1])box(side*.98,.71,face*6.04,.28,.22,.12,amber);
       box(0,.51,face*6.04,1.32,.18,.12,ink);
      }
     }));
    }
   }
  }
  if(s.job){
   const q=s.job.to;
   if(range(q)<140*140)add({...q,yaw:0,lift:2},
    b.mesh('railway-delivery-marker',box=>{
     box(0,0,0,.35,3.2,.35,amber);
     box(0,3.1,0,1.55,.52,.35,0x176d7a);
     box(0,3.25,0,1.2,.13,.39,white);
    }));
  }
 }
 function map(c,g,visible){
  if(!g?.roam||!state(g).enabled)return;
  const s=state(g);
  c.save();
  if(visible(rail.x,rail.z)){
   c.fillStyle='#ffd479';c.fillRect(123,533,4,13);
   c.fillStyle='#153e52';c.fillRect(119,544,3,4);
   if(s.stationTrain){
    const elapsed=Math.max(0,g.t-s.stationTrain.since),dz=Math.min(85,Math.max(0,elapsed-s.stationTrain.type.stop)**2*.62);
    c.fillStyle='#d5e6ec';c.fillRect(105,564+dz,2.4,25);
   }
  }
  if(s.job&&visible(s.job.to.x,s.job.to.z)){
   c.fillStyle='#ffe36a';c.fillRect(s.job.to.x-2,s.job.to.z-2,4,4);
  }
  c.restore();
 }
 return {state,tick,draw,map,menu,command,status};
})();