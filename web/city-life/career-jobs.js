// City Life dispatch. The road simulator owns traffic, input and rendering.
// Temporary fleet assignments and their payouts live only in the career profile.
'use strict';
window.CityJobs=(()=>{
  const places={
    firstBay:{x:8,z:43,name:'Sunset bus stop'},
    eastBay:{x:115,z:-8,name:'East bus stop'},
    westBay:{x:-115,z:8,name:'West bus stop'},
    southBay:{x:-8,z:-114,name:'Market bus stop'},
    northBay:{x:-8,z:210,name:'Heights bus stop'},
    southJct:{x:-8,z:-65,name:'Market crossing'},
    eastJct:{x:65,z:-8,name:'East crossing'},
    northJct:{x:8,z:65,name:'School crossing'},
    marketRail:{x:8,z:-258,name:'South Market Rail'},
    westRail:{x:-244,z:8,name:'West End Rail'},
    cityRail:{x:8,z:78,name:'Sunset Central Rail'}
  };
  const place=id=>places[id]||Trips.places.find(p=>p.id===id)||Career.stops.find(p=>p.id===id);
  const stop=(id,task,kind='check',seconds=1.8,riders=0)=>({id,task,kind,seconds,riders});
  const take=(id,n=1)=>stop(id,n===1?'Pick up rider':'Board '+n,'board',1.6+n*.28,n);
  const drop=id=>stop(id,'Open doors','drop',2);
  const load=(id,label)=>stop(id,'Load '+label,'load',2.4);
  const unload=id=>stop(id,'Unload','unload',2.4);
  const role=(name,pay,body,paint,tip,routes)=>({name,pay,body,paint,tip,routes});
  const roles={
    taxi:role('Taxi driver',135,'car',2,'Drive smoothly for tips.',[
      [take('plaza'),drop('hospital')],
      [take('cityRail'),drop('office')],
      [take('hotel'),drop('airport')]
    ]),
    delivery:role('Delivery business',150,'van',1,'Protect fragile goods. Grow your fleet below.',[
      [load('diner','lunch'),unload('office')],[load('store','cake'),unload('heights')],
      [load('market','parcels'),unload('flat'),unload('terminal')]
    ]),
    school:role('School bus',220,'bus',2,'Carry up to 12 riders. Stay under 30 km/h near school.',[
      [take('firstBay',4),take('flat',5),drop('heights')],
      [take('heights',8),drop('northBay'),take('office',3),drop('flat')]
    ]),
    bus:role('City bus',195,'bus',1,'Serve every stop. Capacity 24.',[
      [take('southBay',5),take('firstBay',3),drop('northBay')],
      [take('westBay',6),take('eastBay',4),drop('terminal')]
    ]),
    police:role('Traffic officer',185,'car',1,'Report for duty, inspect a crossing and guide pedestrians.',[
      [stop('precinct','Start duty'),stop('northJct','Guide crossing','cross',4),stop('eastJct','File report')],
      [stop('precinct','Collect radio'),stop('southJct','Guide crossing','cross',4),stop('garage','Log inspection')]
    ]),
    ambulance:role('Ambulance driver',190,'van',1,'Collect the patient and return gently to hospital.',[
      [stop('hospital','Take call'),stop('diner','Help patient','board',3,1),stop('hospital','Handover','drop',3)],
      [stop('hospital','Take call'),stop('park','Help patient','board',3,1),stop('hospital','Handover','drop',3)]
    ]),
    fire:role('Fire brigade',190,'van',0,'Collect the crew, cool the training target and return.',[
      [stop('firehall','Start drill'),stop('terminal','Spray water','cool',4),stop('firehall','Return crew')],
      [stop('firehall','Start drill'),stop('works','Spray water','cool',4),stop('firehall','Return crew')]
    ]),
    tow:role('Tow operator',175,'van',2,'Collect a stranded car. Drive the loaded truck below 60 km/h.',[
      [stop('southBay','Winch car','winch',3.2),stop('garage','Release car','release',2)],
      [stop('eastBay','Winch car','winch',3.2),stop('depot','Release car','release',2)]
    ]),
    truck:role('Freight driver',245,'van',3,'Load the truck. Stay below 72 km/h and reverse to unload.',[
      [load('harbor','goods'),unload('depot')],[load('depot','tools'),unload('works')]
    ]),
    rail:role('Train driver',225,null,null,'Drive to the station. Use Gas and Brake on the line.',[
      [stop('marketRail','Take Harbor Line','rail',1)],
      [stop('westRail','Take Crosstown','rail',1)]
    ])
  };
  const lines=[
    [{name:'Sunset Central',d:336},{name:'North Harbour',d:444}],
    [{name:'East Point',d:504}]
  ];
  const proper=id=>typeof id==='string'&&Object.hasOwn(roles,id);
  const number=(value,max=9999999)=>Number.isFinite(value)?Math.max(0,Math.min(max,Math.floor(value))):0;
  const ranks=['Trainee','Operator','Specialist','Supervisor'];
  const level=n=>+(n>=1)+(n>=4)+(n>=10);
  const rank=n=>ranks[level(n)];
  let api,s,run;
  const count=id=>s.records[id].count;
  const routeFor=id=>count(id)%(id==='taxi'&&!api.g.world?2:roles[id].routes.length);
  function init(c){
    api=c;
    const src=c.save.jobs||{};
    s=c.save.jobs={records:{},fleet:number(src.fleet,3),profit:number(src.profit),
      saved:null,quiet:src.quiet===true};
    for(const id of Object.keys(roles)){
      const r=src.records?.[id]||{};
      s.records[id]={count:number(r.count),best:number(r.best,5),earned:number(r.earned),stars:number(r.stars)};
    }
    const a=src.saved;
    if(a&&proper(a.id)&&a.route===routeFor(a.id)&&Number.isInteger(a.index)&&roles[a.id].routes[a.route][a.index]){
      s.saved={id:a.id,route:a.route,index:a.index,penalty:number(a.penalty,4),elapsed:number(a.elapsed,100000)};
    }
    run=null;
  }
  function saveShift(){
    s.saved=run?{id:run.id,route:run.route,index:run.index,
      penalty:run.penalty,elapsed:Math.floor(run.time)}:null;
    api.persist();
  }
  const railActive=()=>!!run?.rail;
  const current=()=>run.stops[run.index];
  const goal=()=>run&&!run.rail?run.target:null;
  const passengers=(stops,index)=>stops.slice(0,index).reduce((n,p)=>p.kind==='drop'?0:n+p.riders,0);
  function start(id,resume){
    if(run||!proper(id))return;
    const g=api.g,r=roles[id];
    if(!g.seated||!g.stopped||g.patrol?.active||g.tollGate||g.roundFlyover||g.lower){
      api.notice('Stop at a clear street curb in the driver’s seat.');return;
    }
    // Changing the fleet body must not enlarge a vehicle through a neighbour.
    if(r.body&&r.body!==g.bodyType){
      const pose={x:g.x,z:g.z,yaw:g.yaw,bodyType:r.body};
      if([...g.life.cars,...g.life.parked].some(v=>vehiclesOverlap(v,pose))||
         [-1,1].some(dir=>{
           const p=localPoint(g,0,dir*(r.body==='bus'?2.55:1.48));
           return g.solidAt(p.x,p.z,1.2,false);
         })){
        api.notice('The work vehicle needs more room. Find an open curb.');return;
      }
    }
    const saved=resume&&s.saved?.id===id?s.saved:null;
    const route=routeFor(id),stops=r.routes[route],index=saved?.index||0;
    api.start('jobs');
    run={id,r,route,stops,index,target:place(stops[index].id),time:saved?.elapsed||0,
      penalty:saved?.penalty||0,riders:passengers(stops,index),dwell:0,
      previous:{bodyType:g.bodyType,paint:g.paint,serviceDoor:g.serviceDoor,cosmeticDamage:g.cosmeticDamage,wear:g.wear,temp:g.temp},
      condition:{flat:g.cityLife.flat,hot:g.cityLife.hot},
      collision:g.collisionAt,offense:g.patrol?.lastOffense,limit:0,rough:0};
    if(r.body){
      g.bodyType=r.body;g.paint=r.paint;
      g.cosmeticDamage=g.wear=g.temp=0;g.cityLife.flat=g.cityLife.hot=false;
    }
    saveShift();api.close();api.notice(r.name+' · '+current().task+' at '+run.target.name);
  }
  function release(){
    if(!run)return;
    const g=api.g;
    if(run.r.body){Object.assign(g,run.previous);Object.assign(g.cityLife,run.condition)}
    if(run.rail){g.gas=g.rawGas=g.stopping=false}
    run=null;
  }
  function cancel(){
    if(!run)return;
    release();saveShift();
  }
  function exit(){
    if(run){saveShift();release()}
  }
  const base=id=>roles[id].pay+level(count(id))*15;
  function complete(){
    const {id,r,penalty}=run;
    const record=s.records[id],stars=5-penalty,crew=id==='delivery'?s.fleet*(8+stars*3):0;
    const cash=base(id)+stars*(id==='taxi'?10:5)+crew,xp=20+stars*5;
    const title=r.name+' · '+stars+'/5'+(level(count(id)+1)>level(count(id))?' · '+rank(count(id)+1):'');
    record.earned+=cash;record.count++;record.stars+=stars;
    record.best=Math.max(record.best,stars);s.profit+=crew;
    s.saved=null;release();api.earn(cash,xp,title);
  }
  // Read the traffic manager's own live incident list. Its request() function
  // handles deduplication, readiness, recovery crews and lane reopening.
  function liveCalls(){
    const g=api.g;
    const traffic=g.life?.trafficPolice;
    const incidents=Array.from(traffic?.incidents?.values()||[]).filter(q=>
      !q.resolved&&q.clearSince==null&&q.site&&q.blocker!==g&&Number.isSafeInteger(q.id));
    return incidents.sort((a,b)=>b.severity-a.severity||a.created-b.created);
  }
  function dispatch(){
    const traffic=api.g.life.trafficPolice;
    const calls=liveCalls().slice(0,3);
    const medics=api.g.life.rescues?.length||0;
    const reports=calls.map(q=>{
      const dist=Math.round(Math.hypot(q.site.x-api.g.x,q.site.z-api.g.z));
      const label=traffic.causeLabel(q.cause)+' · '+dist+' m';
      if(q.assistanceRequested)return '<p>'+api.escape(label)+' · '+(q.assistanceArrived?'Crew on site':'Help dispatched')+'</p>';
      return '<div class="cl-grid">'+api.button('job:assist:'+q.id,'Request assistance',label)+'</div>';
    });
    return '<h3>Live dispatch</h3><p>'+(calls.length?'Priority road calls · '+calls.length:'No road calls')+
      ' · Ambulances out · '+medics+'</p>'+reports.join('');
  }
  function menu(){
    const b=(cmd,text,help='',style='')=>api.button('job:'+cmd,text,help,style);
    const row=html=>'<div class="cl-grid">'+html+'</div>';
    let html='';
    if(run){
      const line=run.rail;
      html+='<h3>'+run.r.name+' · '+rank(count(run.id))+'</h3><p>'+run.r.tip+'</p>';
      html+='<p>'+run.stops.map((a,i)=>(i<run.index?'✓ ':i===run.index?'› ':'')+place(a.id).name).join(' → ')+'</p>';
      html+=row(b('back','Continue',hint(),'hot')+
        (line?b('camera',line.outside?'Cab view':'Outside view','Change train camera'):'')+
        (sirenJob()?b('quiet',s.quiet?'Unmute siren':'Mute siren','Only affects your vehicle'):'')+
        b('cancel','End shift','No reward for incomplete shifts'));
      return html+(run.rail?'':dispatch());
    }
    if(s.saved)html+='<h3>Saved shift</h3>'+row(b('resume','Resume '+roles[s.saved.id].name,
      'Next · '+place(roles[s.saved.id].routes[s.saved.route][s.saved.index].id).name,'hot'))+
      '<p>Starting a new shift replaces this checkpoint.</p>';
    html+='<h3>Dispatch</h3><p>Park to take a shift. Stop at each marker, tap the action or press Y and wait. Leaving the vehicle ends the shift.</p>';
    html+=row(Object.entries(roles).map(([id,r])=>{
      const record=s.records[id],route=r.routes[routeFor(id)];
      const brief=place(route[0].id).name+' → '+(id==='rail'?lines[routeFor(id)].at(-1).name:place(route[0].id===route.at(-1).id?route[1].id:route.at(-1).id).name);
      return b('take:'+id,r.name+' · '+base(id)+' cr',rank(record.count)+' · '+brief+
        (record.count?' · '+(record.stars/record.count).toFixed(1)+'★':''));
    }).join(''));
    html+='<h3>Delivery company</h3><p>'+s.fleet+' of 3 crews · '+s.profit+' cr net. Each staffed van earns 8 cr plus 3 cr per star on your finished delivery shifts.</p>';
    if(s.fleet<3)html+=row(b('crew',s.fleet?'Hire another crew':'Open a branch','Van + driver · '+crewPrice()+' cr'));
    const stats=Object.entries(s.records).filter(([,v])=>v.count);
    if(stats.length)html+='<h3>Service record</h3>'+stats.map(([id,v])=>'<p>'+roles[id].name+' · '+v.count+
      ' shifts · '+v.earned+' cr · Best '+v.best+'/5 · '+(v.count>=10?'Certified':([1,4,10].find(n=>n>v.count)-v.count)+' to promotion')+'</p>').join('');
    return html+dispatch();
  }
  function crewPrice(){return 260+s.fleet*120}
  function click(cmd){
    const [,name,id]=cmd.split(':');
    if(name==='assist'){
      const incident=liveCalls().find(q=>q.id===Number(id));
      if(!incident||incident.assistanceRequested)api.notice('This call is already covered.');
      else{
        api.g.life.trafficPolice.request(api.g,incident);
        api.notice('Road crew requested · Give the crew room to approach');
      }
      api.refresh();return;
    }
    if(name==='take')return start(id,false);
    if(name==='resume'&&s.saved)return start(s.saved.id,true);
    if(name==='back')return api.close();
    if(name==='crew'&&!run&&s.fleet<3){
      if(api.spend(crewPrice(),'Delivery van + driver')){s.fleet++;api.persist()}
    }else if(name==='cancel')cancel();
    else if(name==='camera'&&run?.rail)run.rail.outside=!run.rail.outside;
    else if(name==='quiet'){s.quiet=!s.quiet;api.persist()}
    api.refresh();
  }
  function near(g){return Math.hypot(g.x-run.target.x,g.z-run.target.z)<=10&&!g.lower&&!g.roundFlyover}
  function prompt(){
    if(!run||run.dwell)return '';
    if(run.rail)return run.rail.arrived?'Open doors':'';
    const g=api.g;
    return g.seated&&g.stopped&&near(g)&&!g.patrol?.active?current().task:'';
  }
  function hint(){
    if(!run)return '';
    const a=current(),g=api.g;
    if(run.dwell)return (run.rail?'Boarding':a.task)+' · Stay still '+Math.ceil(run.dwell)+'s';
    if(run.rail){
      const t=run.rail;
      return t.arrived?'Open doors':Math.ceil(nextStation().d-t.d)+' m · '+Math.round(t.speed*3.6)+' km/h · '+railCue();
    }
    if(!g.seated)return 'Return to the work vehicle';
    if(g.patrol?.active)return 'Complete the traffic stop';
    if(near(g))return g.stopped?a.task:'Stop at the marker';
    const extra=run.riders?' · '+run.riders+' aboard':run.id==='truck'&&run.index?' · Reverse to unload':
      run.id==='tow'&&run.index?' · 60 km/h':run.id==='school'?' · 30 near school':'';
    return (run.index+1)+'/'+run.stops.length+' · '+a.task+extra;
  }
  function action(){
    if(!prompt())return;
    if(run.rail){run.dwell=2.5;return}
    const g=api.g,a=current();
    if(run.id==='truck'&&a.kind==='unload'&&!g.reverse&&g.tx?.pos!=='R'){
      api.notice('Select Reverse while stopped to unload.');return;
    }
    if(a.kind==='rail'&&g.cluster?.park){api.notice('Release the parking brake before boarding.');return}
    run.dwell=a.seconds;
    if(a.kind==='board'||a.kind==='drop')g.serviceDoor=1;
  }
  function nextStop(){
    const a=current();
    api.g.serviceDoor=run.previous.serviceDoor;
    if(a.kind==='rail'){
      run.rail={stops:lines[run.route],i:0,d:0,speed:0,arrived:false,outside:false};
      api.g.gas=api.g.rawGas=api.g.stopping=false;
      api.notice('Gas to move · Brake near the platform · Stop within 5 m');return;
    }
    if(++run.index===run.stops.length)return complete();
    run.target=place(current().id);
    run.riders=passengers(run.stops,run.index);
    saveShift();api.notice(current().task+' · '+run.target.name);
  }
  const sirenJob=()=>run&&['ambulance','fire','police'].includes(run.id);
  const responding=()=>sirenJob()&&run.index>0&&(!run.dwell)&&(run.id!=='fire'||run.index===1);
  // The regular sound mixer handles volume, suspension and quiet mode.
  // No responder is ever appended to the live rescue simulation.
  function soundScene(g){
    if(!responding()||s.quiet||!g.seated||g.speed<.5)return g;
    const unit=run.siren??={phase:'approach',visible:true};
    unit.x=g.x;unit.z=g.z;
    const sound=Object.create(g);
    if(run.id==='police')sound.patrol={...g.patrol,units:[unit,...g.patrol.units]};
    else sound.life=Object.assign(Object.create(g.life),{rescues:[unit,...g.life.rescues]});
    return sound;
  }
  function deduct(){
    if(run.penalty<4)run.penalty++;
  }
  function tick(dt){
    if(!run||!(dt>0))return;
    run.time+=dt;
    if(run.rail)return railTick(dt);
    const g=api.g;
    // A loaner never follows the player if they leave it to exchange vehicles.
    if(!g.seated){cancel();api.notice('Shift ended. Parked vehicle returned.');return}
    if(run.collision!==g.collisionAt||run.offense!==g.patrol?.lastOffense){
      deduct();run.collision=g.collisionAt;run.offense=g.patrol?.lastOffense;
    }
    const school=run.id==='school'&&(Traffic22.school(g)||Math.hypot(g.x+176,g.z-208)<40);
    const cap=school?30:run.id==='truck'?72:run.id==='tow'&&run.index?60:g.speedLimit;
    if(g.speed*3.6>cap+1){
      if(!run.limit)api.notice('Shift limit · '+cap+' km/h');
      run.limit+=dt;
      if(run.limit>1.5&&run.limit-dt<=1.5)deduct();
    }else run.limit=0;
    if(['taxi','delivery','ambulance'].includes(run.id)&&run.index&&g.motion?.accel< -9&&g.speed>5){
      if(!run.rough)deduct();
      run.rough=1;
    }else run.rough=Math.max(0,run.rough-dt);
    // Apply the engine's normal give-way logic at its own traffic cadence.
    if(responding()&&g.speed>1&&g.life.phase%5===1&&!g.patrol?.active){
      const units=[...g.life.rescues,{x:g.x,z:g.z,yaw:g.yaw,phase:'approach',lower:g.lower,roundFlyover:g.roundFlyover}];
      for(const v of g.life.cars)if(Math.abs(g.x-v.x)<50&&Math.abs(g.z-v.z)<50)giveWay(v,units);
    }
    if(!run.dwell)return;
    if(!g.stopped||!near(g)||g.patrol?.active){
      run.dwell=0;g.serviceDoor=run.previous.serviceDoor;api.notice('Stop and try again.');return;
    }
    run.dwell=Math.max(0,run.dwell-dt);
    if(!run.dwell)nextStop();
  }
  const nextStation=()=>run.rail.stops[run.rail.i];
  const railCue=()=>nextStation().d-run.rail.d<run.rail.speed**2/8+5?'Brake':'Gas to move';
  // Track distance belongs to this service alone. The player's parked car and
  // the city timetable stay frozen, just as they do in the passenger camera.
  function railTick(dt){
    const t=run.rail,g=api.g;
    if(!g.seated){cancel();return}
    if(run.dwell){
      run.dwell=Math.max(0,run.dwell-dt);
      if(!run.dwell){
        t.wait=0;
        if(++t.i===t.stops.length)return complete();
        t.arrived=false;api.notice('Doors closed · Next '+nextStation().name);
      }
      return;
    }
    if(t.arrived){
      t.wait=(t.wait||0)+dt;
      if(t.wait>7)run.dwell=2.5;
      return;
    }
    const braking=g.stopping;
    t.speed=Math.max(0,Math.min(20,t.speed+dt*(braking?-4:g.rawGas||g.gas?2.4:-.52)));
    t.d+=t.speed*dt;
    const remaining=nextStation().d-t.d;
    if((t.speed<.1&&remaining<=5)||remaining< -5){
      if(t.speed>=.1){deduct();api.notice('Automatic stop · Brake sooner for a bonus');t.d=nextStation().d}
      t.speed=0;t.arrived=true;
    }
  }
  // Reuse the original mesh buffers. Scale only the private display copies to
  // the van collision envelope used by Cruise for these temporary loaners.
  const fleetMeshes=new WeakMap(), manualMesh=new Float32Array(0);
  function fit(mesh,width,length){
    if(!fleetMeshes.has(mesh)){
      const copy=mesh.slice();
      for(let i=0;i<copy.length;i+=7){copy[i]*=width;copy[i+2]*=length}
      fleetMeshes.set(mesh,copy);
    }
    return fleetMeshes.get(mesh);
  }
  const special=()=>run&&['ambulance','tow','police','truck','fire'].includes(run.id);
  function vehicle(b,g){
    if(!run||!g.seated||g.passengerView||!run.r.body)return null;
    if(g.busCamera)return manualMesh;
    if(!special())return b.auto(g,false);
    const pulse=!!responding()&&!g.settings?.reducedMotion;
    const flash=pulse&&Math.floor(run.time*2)%2===0;
    if(run.id==='ambulance'){
      return fit(b.ambulance({flash,pulse,rearOpen:!!run.dwell&&run.index>0}),2.1/2.24,5.2/5.88);
    }
    if(run.id==='police'){
      return b.auto({x:g.x,z:g.z,car:4,speed:g.speed,braking:g.braking,indicator:g.indicator,flash,pulse},false);
    }
    if(run.id==='tow'){
      return fit(b.auto({towTruck:true,flash:!g.settings?.reducedMotion&&Math.floor(run.time*2)%2===0}),2.1/2.2,5.2/5.5);
    }
    // Compact cab-over fire and freight trucks fit the standard commercial
    // chassis. Cache brake, signal and beacon phases, never per-frame poses.
    const fire=run.id==='fire',brake=g.stopping||g.braking,turn=g.indicator||0;
    return b.mesh(['job-truck',fire,flash,brake,turn].join('/'),box=>{
      const paint=fire?0xe34835:0x524596,ink=0x172432,glass=0x254158,light=0xffecaf;
      box(0,.23,0,2.01,.40,5.12,ink);
      box(0,.64,1.66,2.04,1.66,1.78,paint,.98);
      box(0,1.27,2.545,1.82,.83,.045,glass);
      box(0,1.28,.75,1.37,.68,.045,glass);
      box(0,2.28,1.63,2.04,.11,1.78,fire?0xf3f2e9:paint);
      box(0,.57,2.59,.96,.48,.04,ink);
      box(0,.62,-.93,2.06,1.8,3.19,fire?paint:0xd7e3ec);
      box(0,.66,-2.55,1.84,1.63,.05,ink);
      box(0,.63,-2.58,.45,.15,.03,light);
      for(const sign of [-1,1]){
        box(sign*.45,.87,-2.59,.84,1.30,.045,fire?0x738390:0xf7f3e8);
        box(sign*.45,1.18,-2.62,.82,.23,.03,paint);
        box(sign*.19,.98,-2.625,.19,.05,.02,ink);
        box(sign*.984,1.34,1.65,.08,.74,1.19,glass);
        box(sign*.75,.79,2.58,.33,.24,.05,light);
        box(sign*.82,.36,-2.58,.34,.19,.05,brake?0xff4036:0x961c24);
        box(sign*1.04,1.27,-.93,.04,.35,3.05,fire?0xffda49:paint);
        if(turn===sign||turn===2)box(sign*.83,.64,-2.61,.32,.14,.025,0xffae28);
        for(const z of [-1.72,1.60]){
          for(let i=0;i<8;i++){
            const a=i*Math.PI/4;
            box(sign*.94,.42+Math.cos(a)*.27,z+Math.sin(a)*.27,.27,.27,.27,0x121824);
          }
          box(sign*1.015,.23,z,.15,.36,.36,0xb9c8d8);
        }
        if(fire){
          box(sign*.47,2.41,1.72,.81,.21,.38,(sign<0)===flash?0xff3929:0x438bd7);
          box(sign*.4,2.44,-.95,.085,.11,3.08,0x657489);
          for(let i=0;i<7;i++)box(sign*.45,.99+i*.16,-2.625,.84,.02,.025,0xcad2e1);
        }
      }
      if(fire)for(let i=0;i<8;i++)box(0,2.47,-2.31+i*.36,.8,.07,.078,0xcdced5);
    });
  }
  function render(g,view){
    if(!run?.rail){
      if(!run||!run.r.body||!view.cityMesh||!g.seated||g.world?.camera==='Cockpit')return false;
      // Request the existing 3D vehicle path without touching simulation or camera inputs.
      const pose=Object.assign(Object.create(g),{orbitMode:true});
      // The original shader trims objects 3.5 m behind its anchor. Pull
      // back just the bus camera so the entire 7.4 m vehicle stays visible.
      if(g.bodyType==='bus'){
        pose.busCamera=true;pose.x-=.84*Math.sin(g.cam);pose.z-=.84*Math.cos(g.cam);
      }
      // Raise the automatic work camera so a bus or ambulance never hides
      // the road. This copy of the camera settings lasts exactly one frame.
      if(g.world?.camera==='Auto')pose.world={...g.world,camera:'High chase',
        zoom:g.world.zoom*(g.bodyType==='car'?.95:.78)};
      return drawRoam(view,pose)!==false;
    }
    const t=run.rail,{w,h,c}=view,n=nextStation(),line=run.route?'crosstown':'harbor';
    const pos={x:run.route?t.d-252:0,z:run.route?0:t.d-252,y:18,yaw:run.route?Math.PI/2:0};
    c.save();
    try{
      const sky=c.createLinearGradient(0,0,0,h*.55);
      sky.addColorStop(0,g.darkness>.6?'#162041':'#5084c2');
      sky.addColorStop(1,g.darkness>.6?'#895677':'#ffc690');
      c.fillStyle=sky;c.fillRect(0,0,w,h);
      if(view.cityMesh&&!t.map){
        const d=t.outside?(w<h?21:16):0;
        const scene=Object.assign(Object.create(g),{x:pos.x,z:pos.z,lower:true,parkedPlayer:g,orbitMode:false,
          passengerView:true,coach:t.outside?{...pos,line,stopped:!!run.dwell}:null});
        const eye={x:pos.x-Math.sin(pos.yaw)*d,z:pos.z-Math.cos(pos.yaw)*d,height:t.outside?23.1:20.35,yaw:pos.yaw,lower:true};
        try{
          view.cityMesh.render(scene,Object.assign(Object.create(view),{platformEye:eye,cockpit:false,rescue:null}));
        }catch(error){t.map=true;console.warn('Using train route map',error)}
      }
      if(!view.cityMesh||t.map){
        // A schematic operating view for the existing overhead fallback renderer.
        const length=t.stops.at(-1).d,x=d=>w*(.13+.74*d/length);
        c.fillStyle='#162538';c.fillRect(0,0,w,h);
        c.fillStyle='#83dddf';c.fillRect(x(0),h*.5,x(length)-x(0),4);
        c.textAlign='center';c.font='bold 12px system-ui';
        for(const a of t.stops){
          c.fillRect(x(a.d)-4,h*.5-4,8,12);
          c.fillText(a.name,x(a.d),h*.5-16);
        }
        c.fillStyle='#ffe174';c.fillRect(x(t.d)-18,h*.5-5,20,13);
      }else if(!t.outside){
        c.fillStyle='#102035';c.beginPath();c.moveTo(0,h);c.lineTo(w*.06,h*.86);c.lineTo(w*.94,h*.86);
        c.lineTo(w,h);c.fill();
      }
      const width=Math.min(350,w*.64),left=(w-width)/2,y=h*.67;
      c.fillStyle='#101631f0';c.fillRect(left,y,width,50);
      c.textAlign='center';c.fillStyle='#f5fbff';c.font='bold '+(w<480?12:15)+'px Chakra,system-ui';
      c.fillText(n.name+' · '+Math.max(0,Math.round(n.d-t.d))+' m',w*.5,y+18,width-8);
      c.fillStyle='#ffe072';
      const cue=run.dwell?'Boarding · '+Math.ceil(run.dwell)+'s':t.arrived?'Open doors':railCue();
      c.fillText(Math.round(t.speed*3.6)+' km/h · '+cue,w*.5,y+37,width-8);
      c.fillStyle='#61e6cc';c.fillRect(left,y+47,width*Math.min(1,t.d/t.stops.at(-1).d),3);
    }finally{c.restore()}
    return true;
  }

  function draw(b,add,camera){
    if(!run||run.rail||!camera?.life)return;
    const g=api.g,p=run.target,a=current();
    const progress=run.dwell?1-run.dwell/a.seconds:0;
    if(camera.busCamera)add(g,b.auto(g,false));
    if(camera.orbitMode&&g.seated&&!special()){
      const roof=g.bodyType==='van'?2.19:g.bodyType==='bus'?2.83:[1.36,1.56,1.47,1.32][g.car]||1.48;
      const badge=b.mesh('job-top-'+run.id+'-'+roof+'-'+!!g.stopping,box=>{
        if(run.id==='taxi'){
          box(0,roof,0,.85,.23,.31,0xffce44);
          for(let i=-2;i<=2;i++)box(i*.16,roof+.03,-.17,.075,.063,.02,0x1e2237);
        }else if(['school','bus'].includes(run.id)){
          const gold=run.id==='school'?0xf8c138:0x30dcbb,ink=0x182739;
          box(0,1.43,-3.79,2,.72,.07,ink);
          box(0,1.44,-3.84,.06,.71,.04,gold);
          box(0,2.24,-3.8,1.54,.34,.08,ink);
          for(let i=-2;i<=2;i++)box(i*.22,2.35,-3.85,.15,.08,.02,gold);
          box(0,.51,-3.8,2.2,.12,.08,ink);
          box(0,.71,-3.8,.42,.21,.06,0xffefbb);
          for(const sign of [-1,1]){
            box(.92*sign,2.26,-3.8,.23,.2,.09,0xfd8842);
            box(.91*sign,.73,-3.83,.27,.25,.09,g.stopping?0xff563b:0xd63625);
          }
        }else box(0,.97,-2.69,1.52,.35,.06,0xffde80);
      });
      add(g,badge);
    }
    if(run.id==='tow'&&run.index&&camera.orbitMode){
      const carried={...localPoint(g,0,-.98),yaw:g.yaw,lower:g.lower,lift:.91,car:1,speed:0};
      add(carried,fit(b.auto(carried,false),.87,.72));
    }
    if(special()&&camera.orbitMode&&(g.stopping||g.indicator)){
      const brake=!!g.stopping,signal=g.indicator||0,depth=run.id==='police'?-2.17:-2.68;
      add(g,b.mesh('job-lamps-'+brake+'-'+signal+'-'+depth,box=>{
        for(const side of [-1,1]){
          if(brake)box(side*.77,.58,depth,.30,.15,.05,0xff3531);
          if(signal===side||signal===2)box(side*.89,.77,depth,.20,.15,.05,0xffb036);
        }
      }));
    }
    if(Math.hypot(camera.x-p.x,camera.z-p.z)>75)return;
    // Place pickup props beside the nearest pavement, never in the collision grid.
    const dx=p.x-Math.round(p.x/84)*84,dz=p.z-Math.round(p.z/84)*84;
    const curb={x:p.x,z:p.z,yaw:0};
    if(Math.abs(dx)<Math.abs(dz))curb.x+=Math.sign(dx||1)*11.6-dx;
    else curb.z+=Math.sign(dz||1)*11.6-dz;
    if(g.solidAt(curb.x,curb.z,.5,false)){curb.x=p.x;curb.z=p.z}
    if(a.kind==='board'||a.kind==='drop'){
      const n=Math.max(1,Math.min(4,a.riders||run.riders));
      if(!progress&&a.kind==='drop')return;
      const exit=localPoint(g,1.56,.65);
      for(let i=0;i<n;i++){
        const f=Math.max(0,Math.min(1,progress*1.55-i*.16));
        if(a.kind==='board'&&f===1||a.kind==='drop'&&f===0)continue;
        const m=a.kind==='board'?f:1-f;
        const z=curb.z+1.2*i;
        const actor={x:curb.x+(exit.x-curb.x)*m,z:z+(exit.z-z)*m,
          yaw:Math.atan2(exit.x-curb.x,exit.z-z)+(a.kind==='drop'?Math.PI:0),tint:(i+1)%7,
          stride:run.dwell?run.time*8:0,idle:!run.dwell};
        add(actor,b.human(actor,true));
      }
    }else if(a.kind==='cool'){
      const level=Math.ceil((1-progress)*5);
      add(curb,b.mesh('job-heat-'+level,box=>{
        box(0,0,0,1.6,.9,1.5,0x38404b);
        for(let i=-1;i<=1;i++){
          box(i*.45,.9,0,.55,(i? .24:.45)*level,.9,0xe95934,.17);
          box(i*.45,.9,-.34,.52,.2*level,.49,0xffbd38,.2);
        }
      }));
      if(progress){
        const dx=curb.x-g.x,dz=curb.z-g.z;
        const span=Math.round(Math.hypot(dx,dz)*2)/2;
        add({x:g.x,z:g.z,yaw:Math.atan2(dx,dz)},b.mesh('job-spray-'+span,box=>{
          for(let i=0;i<12;i++)box(0,1.65+.68*Math.sin(i*Math.PI/12),span*i/12,.18,.18,.28,0x84e7ff);
        }));
      }
    }else if(a.kind==='winch'){
      const bed=localPoint(g,0,-.98);
      const car={x:curb.x+(bed.x-curb.x)*progress,z:curb.z+(bed.z-curb.z)*progress,
        yaw:g.yaw*progress,car:1,speed:0,lift:progress*.91};
      add(car,fit(b.auto(car,false),.87,.72));
    }else if(a.kind==='cross'){
      const officer={...curb,yaw:Math.PI,tint:4,traffic:true,idle:true,go:!!run.dwell,stride:0};
      add(officer,b.human(officer,true,true));
      add(curb,b.mesh('job-guide',box=>{
        for(const z of [-1.5,1.5])box(0,.02,z,.55,.8,.55,0xff8d28,.1);
      }));
    }else if(a.kind==='load'||a.kind==='unload'){
      const units=Math.ceil((a.kind==='load'?1-progress:progress)*4);
      add(curb,b.mesh('job-shipment-'+units,box=>{
        box(0,.07,0,1.22,.16,1.6,0x8d6545);
        for(let i=0;i<units;i++){
          box((i%2-.5)*.58,.24+Math.floor(i/2)*.55,0,.54,.54,.67,0xe5ac64);
          box((i%2-.5)*.58,.24+Math.floor(i/2)*.55,0,.1,.55,.68,0xffdb96);
        }
      }));
    }
  }
  return {init,menu,click,tick,draw,vehicle,goal,hint,cancel,exit,action,prompt,railActive,render,soundScene,active:()=>!!run};
})();
