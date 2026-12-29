/* City Life, phase 2. All coordinates use the existing north-positive street graph.
   The visitor scenes use the station camera on a separate canvas. They never
   advance Cruise, rewrite the traffic graph, or move the parked vehicle. */
window.CityDistrict = (() => {
  'use strict';
  const prices = [0,380,620,950], PI=Math.PI;
  const homes = [
    ['Harbor studio','flat',240], ['West End cottage','depot',390],
    ['North Heights house','office',580], ['Beacon villa','hotel',850],
    ['Waterfront penthouse','harbor',1100], ['Pine Reserve mansion','pines',1590]
  ];
  const shops = [
    ['plaza','Sunset Mall','mall'], ['garage','West End Motors','dealer'],
    ['airport','Beacon Airport','airport'], ['diner','Sunset Diner','food'],
    ['store','Corner Shop','shop'], ['hospital','Sunset Hospital','hospital'],
    ['precinct','South Precinct','police'], ['firehall','East Fire Station','fire'],
    ['campus','Beacon College','college'], ['station','Central Bank','bank'],
    ['hotel','Beacon Hotel','hotel'], ['office','North Offices','office']
  ];
  const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
  const idOf=(key)=>Trips.places.find(p=>p.id===key)||Career.stops.find(p=>p.id===key);
  const player=()=>c.g.onFoot?c.g.walker:c.g;
  const idle=()=>!c.g.patrol.active&&!c.g.tollGate&&!c.g.changing&&!c.g.over&&!c.g.aidCall&&
    ((c.g.seated&&c.g.stopped)||c.g.driver==='out'&&!c.g.walking);
  const at=(p)=>p&&dist(player(),p)<(p.kind==='rail'?5:10)&&!player().roundFlyover;
  const buttons=items=>'<div class="cl-grid">'+items.filter(Boolean).join('')+'</div>';
  const btn=(id,label,desc='',style='')=>c.button('city:'+id,label,desc,style);
  const owns=i=>c.save.owned.includes(i);
  const spots=()=>2+Object.values(s.houses).reduce((n,h)=>n+h,0);
  const count=()=>c.save.owned.length+' / '+spots()+' spaces';
  const power=i=>Chase.cars[i].name+' · '+Math.round([39,36,34,42][i]*3.6)+' km/h';
  const works={x:168,z:-126};
  const closed=()=>c.g.district23?.closed??c.g.t%120<35;
  const busy=()=>!!window.CityJobs?.active?.();
  let c,s,places,buses,rails,aim,visit,trial,confirm,page='map',selected;
  function init(api){
    c=api;
    if(!c.save.city||typeof c.save.city!=='object'||Array.isArray(c.save.city)) c.save.city={};
    s=c.save.city;
    s.houses=Object.fromEntries(homes.flatMap((_,i)=>{
      const level=s.houses?.[i];
      return Number.isInteger(level)&&level>0&&level<=3?[[i,level]]:[];
    }));
    if(!s.houses[s.home])delete s.home;
    if(!Array.isArray(s.souvenirs))s.souvenirs=[];
    places={};
    const place=(id,name,key,kind,extra={})=>places[id]={...idOf(key),id:key,name,kind,key:id,...extra};
    shops.forEach(([id,name,kind])=>place(id,name,id,kind));
    homes.forEach(([name,id],n)=>place('h'+n,name,id,'home',{n}));
    rails=RailNetwork.gpsStops.map((p,i)=>place('r'+i,p.name,p.id,'rail',p));
    buses=CityDetails.stops.map((stop,n)=>{
      const side=stop.axis?stop.x:stop.z;
      const name=['Hospital','South Plaza','East Avenue','West Avenue','Market','North Heights','West Park','East Point'][n];
      return place('b'+n,name,'','bus',{...stop,x:stop.axis?side:Math.sign(stop.x)*10,z:stop.axis?Math.sign(stop.z)*10:side,n});
    });
    page='map';aim=null;visit=null;trial=null;confirm=null;
    if(s.home!=null&&s.spawn&&!busy()&&!c.g.trip?.id&&c.g.seated&&c.g.stopped){
      const p=places['h'+s.home];
      if(p.z<610||c.g.world){
        const safe=[0,-5,5,-9,9].map(offset=>({...p,z:p.z+offset})).find(q=>
          !roadSpan(q.x,q.z)&&!c.g.solidAt(q.x,q.z,1.7,false)&&!c.g.life.occupied(q.x,q.z,2.6,false)
          &&!c.g.life.people.some(v=>dist(q,v)<3)&&!c.g.life.cars.some(v=>dist(q,v)<8));
        if(safe){
          Object.assign(c.g,{x:safe.x,z:safe.z,yaw:0,cam:0,lower:false,roundFlyover:false});
          c.g.patrol.path.length=0;c.g.patrol.record(c.g);
        }
      }
    }
  }
  const sorted=arr=>arr.slice().sort((a,b)=>dist(a,player())-dist(b,player()));
  const nearest=()=>at(aim)?aim:sorted(Object.values(places).filter(p=>at(p)&&(p.kind!=='home'||s.houses[p.n])))[0];
  const route=p=>btn('go:'+p.key,p.name,(at(p)?'Nearby · ':'')+Math.round(dist(player(),p))+' m · '+(at(p)?'Visit':'Set GPS'),at(p)?'hot':'');
  function menu(){
    const site=nearest();
    if(page==='bus'&&!at(places[selected]))page='map';
    const top=page==='map'?'':buttons([btn('page:map','‹ City guide','Places, transit and homes')]);
    if(confirm){
      const [op,i]=confirm.split(':');
      const name=op==='buy'||op==='sell'?Chase.cars[i].name:homes[i][0];
      const price=op==='buy'?prices[i]:op==='sell'?Math.floor(prices[i]*.6):op==='deed'?homes[i][2]:
         op==='extend'?120:Math.floor((homes[i][2]+(s.houses[i]-1)*120)*.75);
      const sale=['sell','release'].includes(op);
      return '<h3>'+name+'</h3><p>'+(sale?'Sell for ':op==='extend'?'Add a garage space for ':'Purchase for ')+price+' cr?</p>'+
        buttons([btn('approve',sale?'Confirm sale':'Confirm purchase',price+' cr','hot'),btn('decline','Cancel')]);
    }
    if(page==='homes')return top+'<h3>Property listings</h3><p>Every property adds a garage space. Upgrade to three spaces per address.</p>'+
      buttons(homes.map(([name,id,price],i)=>btn('lot:'+i,name,s.houses[i]?(s.home===i?'Home · ':'Owned · ')+s.houses[i]+' spaces':price+' cr · '+idOf(id).name)));
    if(page==='lot'){
      const i=selected,h=s.houses[i],p=places['h'+i];
      return top+'<h3>'+p.name+'</h3><p>'+idOf(p.id).name+' · '+count()+'</p>'+buttons([
        route(p), !h&&btn('deed:'+i,'Buy property',homes[i][2]+' cr','hot'),
        h&&s.home!==i&&btn('home:'+i,'Set as home','Adds a shortcut to your city guide'),
        h&&s.home===i&&btn('spawn','Start here · '+(s.spawn?'On':'Off'),'If a clear parking space is available'),
        h&&h<3&&btn('extend:'+i,'Expand garage','120 cr · Add one space'),
        h&&btn('release:'+i,'Sell property','Recover 75% of investment'),
        btn('page:homes','All properties')
      ]);
    }
    if(page==='dealer')return top+'<h3>West End Motors</h3><p>'+count()+' · Choose a model to inspect, test or purchase.</p>'+
      buttons([...prices.map((price,i)=>btn('car:'+i,power(i),Chase.cars[i].handling.character+' · '+(owns(i)?i===c.save.car?'Selected':'Owned':price+' cr'))),route(places.garage)]);
    if(page==='car'){
      const i=selected,m=Chase.cars[i],h=m.handling;
      return top+'<h3>'+power(i)+'</h3><p>'+h.character+' · Acceleration '+h.acceleration+' · Grip '+h.grip+' · '+count()+'</p>'+
        buttons([btn('inspect:'+i,'3D showroom','View all sides of this car'),
          !owns(i)&&btn('buy:'+i,'Purchase',prices[i]+' cr · Delivered to your garage','hot'),
          owns(i)&&btn('drive:'+i,'Drive','Swap your parked vehicle','hot'),
          !owns(i)&&btn('test:'+i,'Test drive','45 seconds · park to end'),
          owns(i)&&i&&i!==c.save.car&&btn('sell:'+i,'Sell car','Recover '+Math.floor(.6*prices[i])+' cr'),
          btn('page:dealer','All vehicles')]);
    }
    if(page==='transport'){
      return top+'<h3>Express bus</h3><p>Park at a stop, select a destination and pay 4 cr. The bus leaves every 8 seconds. Your car stays parked.</p>'+
        buttons(sorted(buses).map(route))+'<h3>Metro · 8 stations</h3><p>Your city pass covers rail travel. Follow GPS to the lift, then enter the station.</p>'+
        buttons(sorted(rails).map(route))+'<h3>Flights</h3>'+buttons([route(places.airport)]);
    }
    if(page==='bus'){
      const origin=places[selected];
      return top+'<h3>'+origin.name+' · Express</h3><p>Choose a stop. Step off on foot at your destination. Return to your car free.</p>'+
        buttons(buses.filter(p=>p.axis===origin.axis&&p!==origin).map(p=>btn('ride:'+p.key,p.name,'4 cr · '+Math.round(dist(p,origin))+' m')));
    }
    if(page==='venues')return top+'<h3>Visit a building</h3><p>Stop near a marked entrance. Walk with arrows or WASD. Press E at a service counter.</p>'+buttons(sorted(shops.map(([id])=>places[id])).map(route));
    const time=Math.max(1,Math.ceil(35-c.g.t%120));
    return '<h3>Explore the city</h3>'+buttons([
      trial&&btn('end','Return test car','Park before handing back the keys','hot'),
      aim&&btn('cancel','Clear route',aim.name),
      site&&btn('go:'+site.key,'Visit '+site.name,idle()?'Enter now':'Park first','hot'),
      c.g.driver==='out'&&btn('return','Return to parked car','Free shuttle'),
      s.home!=null&&route(places['h'+s.home]),
      btn('page:homes','Homes',Object.keys(s.houses).length+' owned · Buy, upgrade or sell'),
      btn('page:dealer','Dealership & garage',count()+' · Inspect or drive'),
      btn('page:venues','Buildings','Mall, bank, offices and services'),
      btn('page:transport','Public transport','Express buses, trains and flights'),
      route(places.plaza),route(places.airport)
    ])+(s.souvenirs.length?'<p>Collected · '+s.souvenirs.map(x=>c.escape(x)).join(' · ')+'</p>':'')+'<p>'+(closed()?'Construction on East Avenue · Reopens in '+time+' s. City routes avoid the work zone.':'East Avenue open · Next repairs in '+Math.ceil(120-c.g.t%120)+' s.')+'</p>';
  }
  function trade(op,i){
    const h=s.houses[i];
    if(['buy','sell'].includes(op)&&(busy()||trial))return c.notice('End the current drive before trading');
    if(op==='deed'&&homes[i]&&!h&&c.spend(homes[i][2],homes[i][0])){
      s.houses[i]=1;if(s.home==null)s.home=i;
    }else if(op==='extend'&&h&&h<3&&c.spend(120,'Garage expansion'))s.houses[i]++;
    else if(op==='release'&&h){
      if(spots()-h<c.save.owned.length)return c.notice('Sell a spare car or add storage first');
      if(s.home===i){delete s.home;s.spawn=false}
      delete s.houses[i];c.earn(Math.floor((homes[i][2]+(h-1)*120)*.75),0,'Property sold');
    }else if(op==='buy'&&prices[i]&&!owns(i)){
      if(c.save.owned.length>=spots())return c.notice('Buy a home or expand a garage first');
      if(c.spend(prices[i],Chase.cars[i].name))c.save.owned.push(i);
    }else if(op==='sell'&&prices[i]&&owns(i)&&c.save.car!==i&&c.g.car!==i&&!trial){
      c.save.owned=c.save.owned.filter(n=>n!==i);c.earn(Math.floor(prices[i]*.60),0,'Car sold');
    }
    if(c.drive)c.drive.owned=c.save.owned.slice();
    c.persist();
  }
  function endTrial(){
    if(!trial)return;
    const old=trial;trial=null;
    if(c.view)c.view.driverModel=null;
    if(c.g.car===old.id&&c.g.bodyType==='car') Object.assign(c.g,old.restore);
    c.notice('Test drive finished');
  }
  const detour={paths:new Map(),blocked(a,b){
    return a.x===168&&b.x===168&&Math.min(a.z,b.z)<-105&&Math.max(a.z,b.z)>-147;
  }};
  let nextRoute=0,guide=[];
  function guideRoute(){
    const p=player();
    const avoid=closed()&&dist(p,works)>45&&dist(aim,works)>45;
    guide=Trips.route(p,aim,avoid?detour:undefined);
    if(!guide.length&&avoid)guide=Trips.route(p,aim);
    nextRoute=c.g.t+.8;
  }
  function go(p){
    if(!p)return;
    if(!at(p)){
      if(trial)return c.notice('End the test drive before setting a route');
      if(busy())return c.notice('Finish or cancel the active shift first');
      c.start('city');aim=p;guideRoute();c.close();return;
    }
    if(!idle())return c.notice('Park safely before visiting');
    if(p.kind==='home'&&!s.houses[p.n]){selected=p.n;page='lot';c.refresh();return}
    if(['rail','bus','airport'].includes(p.kind)&&(busy()||trial))return c.notice('Finish your shift or test drive first');
    if(aim===p)cancel();
    if(p.kind==='rail'){c.railway();return}
    if(p.kind==='bus'){page='bus';selected=p.key;c.refresh();return}
    openVisit({type:'room',site:p,room:p.kind});
  }
  function click(action){
    const [,op,id]=action.split(':'),i=Number(id);
    if(visit)return;
    if(op==='approve'&&confirm){const [cmd,n]=confirm.split(':');confirm=null;trade(cmd,Number(n))}
    else if(op==='decline')confirm=null;
    else if(op==='page'){page=id;confirm=null}
    else if(op==='lot'&&homes[i]||op==='car'&&prices[i]!=null){page=op;selected=i}
    else if(op==='go')return go(places[id]);
    else if(op==='cancel')cancel();
    else if(op==='home'&&s.houses[i]){s.home=i;c.persist()}
    else if(op==='spawn'&&s.home!=null){s.spawn=!s.spawn;c.persist()}
    else if(op==='inspect'&&prices[i]!=null)return openVisit({type:'room',room:'dealer',site:places.garage,model:i});
    else if(op==='ride'){
      const from=places[selected],to=places[id];
      if(from&&at(from)&&idle()&&from.kind==='bus'&&to?.kind==='bus'&&from!==to&&from.axis===to.axis&&!busy()&&!trial)return board(from,to,false);
    }else if(op==='return'&&c.g.driver==='out'&&idle()&&!trial&&!busy()){
      if(disembark(c.g,true)){cancel();c.close();c.notice('Back at your car');return}
      c.notice('No clear space next to the car');
    }else if(['drive','test','end'].includes(op)){
      if(!idle()||!c.g.seated||c.g.bodyType!=='car'||busy())return c.notice('Park your car and finish any shift first');
      endTrial();
      if(op==='test'&&prices[i]&&!owns(i)){
        c.start('city');aim=null;
        trial={id:i,left:45,restore:{car:c.g.car,paint:c.g.paint,cosmeticDamage:c.g.cosmeticDamage}};
        Object.assign(c.g,{car:i,paint:undefined,cosmeticDamage:0});if(c.view)c.view.driverModel=null;c.close();return;
      }
      if(op==='drive'&&owns(i)){c.driveCar(i);c.close();return}
    }else if(['buy','sell','deed','release','extend'].includes(op)&&selected===i){
      if((op==='buy'||op==='sell')&&(busy()||trial))return c.notice('Finish your shift or test drive first');
      if((page==='car'&&prices[i]&&['buy','sell'].includes(op))||(page==='lot'&&homes[i]&&['deed','release','extend'].includes(op)))confirm=op+':'+i;
    }
    c.refresh();
  }
  function tick(dt){
    if(trial){
      trial.left-=dt;
      if(c.g.car!==trial.id||c.g.bodyType!=='car'||trial.left<=0&&idle())endTrial();
    }
    if(aim&&c.g.t>=nextRoute)guideRoute();
  }
  function hint(){
    if(trial)return trial.left>0?'Test drive · '+Math.ceil(trial.left)+' s':'Park to return test car';
    if(!aim)return '';
    if(at(aim))return idle()?'Open City to visit':'Park near the entrance';
    const p=player(),q=guide.find(pt=>dist(p,pt)>10);
    if(!q)return 'Follow the city marker';
    const bearing=Math.atan2(q.x-p.x,q.z-p.z)-(c.g.onFoot?c.g.cam:c.g.yaw);
    return (Math.cos(bearing)>.83?'Ahead':Math.cos(bearing)<-.83?'Turn around':Math.sin(bearing)>0?'Right':'Left')+' · '+Math.round(dist(p,q))+' m';
  }
  function cancel(){aim=null;guide=[];endTrial()}
  function prompt(){
    if(trial)return idle()?'End test drive':'';
    if(aim&&at(aim)&&idle())return 'Visit '+aim.name;
    return '';
  }
  function action(){if(trial){if(idle())endTrial();return}if(aim&&at(aim)&&idle()){c.open('city');go(aim)}}

  // Find the first clear sidewalk point, leaving the saved vehicle in place.
  function disembark(target,returning=false){
    const g=c.g,cs=Math.cos(g.yaw),sn=Math.sin(g.yaw);
    const axis=target.axis,side=Math.sign(axis?target.z:target.x);
    const points=[];
    if(returning){
      for(const n of [1,-1,1.2,-1.2])points.push([g.x+n*cs*1.86,g.z-n*sn*1.86]);
    }else{
      for(const d of [1.65,2.45,.8,0,-.8])for(const k of [0,-1,1,-2,2,-3,3,-5,5]){
        points.push([target.x+(axis?k:d*side),target.z+(axis?d*side:k)]);
      }
    }
    for(const [x,z] of points){
      const lower=returning?g.lower:false;
      if(g.solidAt(x,z,.35,lower)||g.life.occupied(x,z,.55,lower)||insideVehicle(g,x,z,.33,lower)
          ||g.life.people.some(p=>!p.hidden&&Math.hypot(x-p.x,z-p.z)<.87))continue;
      const dx=x-g.x,dz=z-g.z;
      g.releaseTraffic();
      Object.assign(g,{driver:'out',door:1,walkLower:lower,walkRound:returning&&g.roundFlyover,
        footX:(dx*cs-dz*sn)/2,footY:-(dx*sn+dz*cs)/2,walkX:0,walkY:0,walking:false,facing:1,back:false});
      if(g.ignition){g.ignition.belt=false;g.ignition.warning=false}
      return true;
    }
    return false;
  }
  function board(from,to,flight){
    if(!idle()||busy()||trial||!at(from))return;
    if(c.save.cash<(flight?20:4)){c.notice('Insufficient fare');return}
    c.start('city');aim=null;
    const seconds=flight?21:dist(from,to)/13+1;
    openVisit({type:'ride',flight,from,to,seconds,delay:flight?1.5:8-c.g.t%8,side:0});
  }
  function ridePose(v){
    const r=Math.max(0,Math.min(1,(v.time-v.delay)/v.seconds));
    if(v.flight){
      // Sightseeing charter departs, circles Beacon Island and returns to gate 1.
      // Fly parallel to the terminal until clear of the control tower on both legs.
      const radius=95,turn=PI*radius,total=360+2*turn;
      const d=r*total,alt=Math.min(1,d/143,(total-d)/143);
      const height=2.2+63*alt*alt*(3-2*alt);
      let x,z,yaw;
      if(d<90){x=84+d;z=846;yaw=PI/2}
      else if(d<90+turn){
        const a=(d-90)/radius;x=174+radius*Math.sin(a);z=751+radius*Math.cos(a);yaw=PI/2+a;
      }else if(d<270+turn){x=174-(d-90-turn);z=656;yaw=-PI/2}
      else if(d<270+2*turn){
        const a=(d-270-turn)/radius;x=-6-radius*Math.sin(a);z=751-radius*Math.cos(a);yaw=-PI/2+a;
      }else{x=84-(total-d);z=846;yaw=PI/2}
      return {x,z,yaw,height,lower:true};
    }
    const axis=v.from.axis,sign=Math.sign(axis?v.to.x-v.from.x:v.to.z-v.from.z);
    const coord=k=>v.from[k]+r*(v.to[k]-v.from[k]);
    return {x:axis?coord('x'):3.5*sign,z:axis?-3.5*sign:coord('z'),yaw:axis?sign*PI/2:sign===1?0:PI,height:2.05};
  }
  function finishRide(v){
    const ok=v.flight||disembark(v.to);
    if(ok){
      c.spend(v.flight?20:4,v.flight?'Scenic flight':'City bus');
      s.rides=(Number(s.rides)||0)+1;c.persist();
    }
    closeVisit();c.close();
    c.notice(ok?(v.flight?'Landed at Beacon Airport':'Arrived · '+v.to.name):'Stop occupied · Fare waived');
  }
  // All room and passenger input listeners live only for the duration of the
  // modal, including cancellation on blur and Android interrupted touches.
  function openVisit(options){
    if(visit)return;
    const v=visit={...options,x:0,z:-3.8,yaw:0,held:new Map(),time:0,start:performance.now(),last:performance.now(),fallback:!c.view.cityMesh};
    const root=v.root=document.createElement('dialog'),room=v.type==='room';
    root.id='cd-visit';
    const key=(action,text,label)=>'<button type="button" data-cd="'+action+'" aria-label="'+(label||text)+'">'+text+'</button>';
    root.innerHTML='<canvas aria-hidden="true"></canvas><header><div><small>ESCAPE CITY  /  '+(room?'VISITOR PASS':v.flight?'BEACON AIR':'CITY EXPRESS')+'</small><strong></strong></div>'+
      key('exit',room?'Leave':'Cancel')+'</header><section><output></output><nav>'+
      (room?key('left','↶','Turn left')+key('up','↑','Walk forward')+key('down','↓','Walk back')+key('right','↷','Turn right')+key('use','Interact')+key('next','Next room'):
        key('look','Side view')+key('skip','Skip ride'))+'</nav></section>';
    root.setAttribute('aria-label',room?options.site.name:'Passenger trip');
    document.body.append(root);
    if(root.showModal)root.showModal();else root.setAttribute('open','');
    const $=selector=>root.querySelector(selector);
    v.canvas=$('canvas');v.ctx=v.canvas.getContext('2d');v.msg=$('output');v.title=$('strong');
    v.title.textContent=room?v.site.name:v.flight?'Beacon Island loop':'To '+v.to.name;
    v.use=$('[data-cd=use]');v.next=$('[data-cd=next]');
    v.abort=new AbortController();
    const listen=(target,event,f)=>target.addEventListener(event,f,{capture:true,signal:v.abort.signal});
    const clear=()=>v.held.clear();
    listen(window,'blur',clear);
    listen(document,'visibilitychange',clear);
    listen(root,'cancel',e=>{e.preventDefault();closeVisit()});
    const act=(op)=>{
      if(v!==visit)return;
      if(op==='exit')return closeVisit();
      if(!room){
        if(op==='skip')finishRide(v);
        else if(op==='look'){v.side=v.side?0:PI/2;$('[data-cd=look]').textContent=v.side?'Front view':'Side view'}
        return;
      }
      if(op==='use')service(v);
      else if(op==='next'&&v.next&&!v.next.hidden){
        v.floor=(v.floor||0)+1;
        v.room=v.site.kind==='mall'?['mall','food','parking'][v.floor%3]:['home','bed','kitchen','private'][v.floor%4];
        Object.assign(v,{x:0,z:-3.8,yaw:0,status:''});
      }
    };
    const keys={ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',ArrowUp:'up',KeyW:'up',ArrowDown:'down',KeyS:'down',KeyE:'use',Escape:'exit',KeyR:'next'};
    for(const name of ['keydown','keyup'])listen(window,name,e=>{
      e.stopImmediatePropagation();
      const op=keys[e.code];if(!op)return;
      e.preventDefault();
      if(name==='keyup')v.held.delete(e.code);
      else if(!e.repeat){
        if(['use','exit','next'].includes(op))act(op);
        else v.held.set(e.code,op);
      }
    });
    listen(root,'pointerdown',e=>{
      const op=e.target.dataset.cd;
      if(!['up','down','left','right'].includes(op))return;
      e.target.setPointerCapture?.(e.pointerId);v.held.set(e.pointerId,op);
    });
    for(const type of ['pointerup','pointercancel','lostpointercapture'])listen(root,type,e=>v.held.delete(e.pointerId));
    root.addEventListener('click',e=>act(e.target.dataset.cd));
    v.frame=requestAnimationFrame(animate);
  }
  function closeVisit(){
    if(!visit)return;
    const v=visit;visit=null;cancelAnimationFrame(v.frame);v.abort.abort();
    v.root.close?.();v.root.remove();c.refresh();
  }
  const rooms={
    mall:['Stores · G','Buy cap · 12 cr'],food:['Food court','Order lunch · 6 cr'],
    parking:['Parking · B1','Reserve bay · 5 cr'],dealer:['Showroom','Choose model'],
    home:['Living room','Rest'],bed:['Bedroom','Rest'],kitchen:['Kitchen','Make tea'],
    private:['Personal garage','Manage cars'],airport:['Departures · Gate 1','Fly · 20 cr'],
    bank:['Bank','Deposit 50 cr'],hospital:['Lobby','Check in'],police:['Front desk','Police jobs'],
    fire:['Dispatch','Fire jobs'],shop:['Corner Shop','Buy bag · 8 cr'],college:['Library','Read a book'],
    hotel:['Hotel lobby','Stay · 12 cr'],office:['Reception','Browse jobs']
  };
  function service(v){
    if(v.z<.45||Math.abs(v.x)>2.6){v.status='Walk straight to the gold line';return}
    if(v.room==='airport'){
      if(c.save.cash<20){v.status='Flight costs 20 cr';return}
      closeVisit();return board(v.site,v.site,true);
    }
    if(v.room==='dealer'||v.room==='private'){page='dealer';return closeVisit()}
    if(['office','police','fire'].includes(v.room)){closeVisit();c.open('jobs');return}
    if(v.room==='bank'){
      if(c.save.bank>=50&&c.transfer(-50)){v.status='50 cr withdrawn'}
      else if(c.transfer(50)){v.status='50 cr deposited'}
      else v.status='You need 50 cr';
      c.persist();return;
    }
    const offer={mall:['Mall cap',12],shop:['Shopping tote',8],hotel:['Hotel keycard',12],
      parking:['Bay B1 ticket',5],food:['Lunch voucher',6],kitchen:['Tea set',0],
      college:['City atlas',0],hospital:['Visitor card',0]}[v.room]||['Rested at home',0];
    if(s.souvenirs.includes(offer[0])){v.status='Already collected · '+offer[0];return}
    if(offer[1]&&!c.spend(offer[1],offer[0])){v.status='Not enough credits';return}
    s.souvenirs.push(offer[0]);v.status='Collected · '+offer[0]+'  +5 XP';c.earn(0,5,'City visit');
  }
  const write=(el,str)=>{if(el.textContent!==str)el.textContent=str};
  function animate(now){
    const v=visit;if(!v)return;
    const dt=document.hidden?0:Math.min(.1,Math.max(0,(now-v.last)/1000));
    v.time+=dt;v.last=now;
    const {w,h,dpr}=c.view;
    if(v.w!==w||v.h!==h||v.dpr!==dpr){
      Object.assign(v,{w,h,dpr});v.canvas.width=Math.round(w*dpr);v.canvas.height=Math.round(h*dpr);
      v.ctx.setTransform(dpr,0,0,dpr,0,0);
    }
    let eye;
    if(v.type==='room'){
      const held=new Set(v.held.values());
      v.yaw+=dt*2.05*(+held.has('right')-held.has('left'));
      const n=dt*3.5*(+held.has('up')-held.has('down'));
      v.x=Math.min(3,Math.max(-3,v.x+n*Math.sin(v.yaw)));
      v.z=Math.min(1.5,Math.max(-4.45,v.z+n*Math.cos(v.yaw)));
      const pass=v.z>=.45&&Math.abs(v.x)<=2.6;
      if(pass&&v.status==='Walk straight to the gold line')v.status='';
      if(v.use.disabled!==!pass)v.use.disabled=!pass;
      write(v.use,v.room==='bank'&&c.save.bank>=50?'Withdraw 50 cr':rooms[v.room][1]);
      write(v.title,v.site.name+(v.site.kind==='mall'||v.site.kind==='home'?' · '+rooms[v.room][0]:''));
      const hideNext=!['mall','home'].includes(v.site.kind);
      if(v.next.hidden!==hideNext)v.next.hidden=hideNext;
      write(v.next,v.site.kind==='mall'?'Lift · '+['Food','B1','G'][(v.floor||0)%3]:'Next room');
      write(v.msg,v.status||(pass?'Press E or tap the service button':'Arrows / WASD · Walk to the gold line'));
      eye={x:v.x,z:v.z,yaw:v.yaw,height:101.65,lower:true};
    }else{
      if(v.time>=v.seconds+v.delay){finishRide(v);return}
      eye=ridePose(v);eye.yaw+=v.side;
      write(v.msg,v.time<v.delay?'Doors open · Departure in '+Math.ceil(v.delay-v.time)+' s':
        (v.flight?'Scenic flight':'On board')+' · '+Math.ceil(v.seconds+v.delay-v.time)+' s to arrival');
    }
    paintVisit(v,eye);
    v.frame=requestAnimationFrame(animate);
  }
  function paintVisit(v,eye){
    const {w,h,ctx}=v;
    const sky=ctx.createLinearGradient(0,0,0,h);
    sky.addColorStop(0,'#448ace');sky.addColorStop(.5,'#ffdabb');sky.addColorStop(1,'#225461');
    ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
    if(!v.fallback){
      const scene=Object.assign(Object.create(c.g),{x:eye.x,z:eye.z,lower:eye.lower,parkedPlayer:c.g,orbitMode:false,passengerView:true,cityVisit:true});
      const stage=Object.assign(Object.create(c.view),{c:ctx,platformEye:eye,cockpit:false,rescue:null});
      try{c.view.cityMesh.render(scene,stage)}catch(err){console.warn('City guide map view',err);v.fallback=true}
    }
    if(v.fallback){
      ctx.fillStyle='#172438';ctx.fillRect(0,0,w,h);
      if(v.type==='room'){
        softwareRoom(v,eye);
        ctx.save();ctx.translate(w-42,Math.min(120,h*.33));ctx.scale(5,-5);
        ctx.fillStyle='#406680';ctx.fillRect(-6,-5,12,10);
        ctx.fillStyle='#f9bf4a';ctx.fillRect(-2.6,.45,5.2,1);
        ctx.fillStyle='#c4eafa';ctx.fillRect(-3,2,6,1.2);
        ctx.translate(v.x,v.z);ctx.rotate(-v.yaw);
        ctx.beginPath();ctx.moveTo(0,1.25);ctx.lineTo(-.85,-.86);ctx.lineTo(.85,-.86);ctx.closePath();ctx.fillStyle='#fff';ctx.fill();ctx.restore();
      }else{
        ctx.save();ctx.translate(w/2,h/2);ctx.scale(h/620,-h/620);
        for(let i=-252;i<=252;i+=84){ctx.fillStyle='#407180';ctx.fillRect(i,-250,5,500);ctx.fillRect(-250,i,500,5)}
        ctx.translate(v.flight?-84:0,v.flight?-700:0);
        ctx.beginPath();ctx.arc(eye.x,eye.z,9,0,2*PI);ctx.fillStyle='#ffc84b';ctx.fill();ctx.restore();
      }
    }
    if(v.type==='ride'){
      ctx.fillStyle='#101c30';ctx.fillRect(0,h*.8,w,h*.2);
      ctx.lineWidth=10;ctx.strokeStyle='#142138';ctx.strokeRect(0,0,w,h*.8);
      ctx.fillStyle='#ffc950';ctx.fillRect(0,h*.8,w*Math.max(0,(v.time-v.delay)/v.seconds),4);
    }
  }

  // Canvas-only devices get the same room geometry. Cull triangles outside
  // the viewport, clip at the near plane and compare inverse depth per pixel.
  function softwareRoom(v,eye){
    const key=[v.canvas.width,v.canvas.height,v.x,v.z,v.yaw,v.room,v.model,Math.floor(v.time*12)].join(':');
    const {ctx}=v,w=v.canvas.width,h=v.canvas.height,f=Math.min(w*.91,h*.86);
    const cs=Math.cos(eye.yaw),sn=Math.sin(eye.yaw);
    if(!v.pixels||v.pixels.width!==w||v.pixels.height!==h){
      v.pixels=ctx.createImageData(w,h);
      v.depth=new Float32Array(w*h);
    }
    const rgba=v.pixels.data,depth=v.depth;
    if(v.lastPaint===key){ctx.putImageData(v.pixels,0,0);return}
    v.lastPaint=key;depth.fill(0);rgba.fill(0);
    function triangle(a,b,c,r,g,blue){
      const left=Math.max(0,Math.floor(Math.min(a[0],b[0],c[0])));
      const right=Math.min(w-1,Math.ceil(Math.max(a[0],b[0],c[0])));
      const top=Math.max(0,Math.floor(Math.min(a[1],b[1],c[1])));
      const bottom=Math.min(h-1,Math.ceil(Math.max(a[1],b[1],c[1])));
      const det=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1]);
      if(Math.abs(det)<.0001)return;
      const ax=(b[1]-c[1])/det,ay=(c[0]-b[0])/det,bx=(c[1]-a[1])/det,by=(a[0]-c[0])/det;
      for(let y=top;y<=bottom;y++){
        let u=ax*(left-c[0])+ay*(y-c[1]),t=bx*(left-c[0])+by*(y-c[1]);
        for(let x=left;x<=right;x++,u+=ax,t+=bx){
          if(u<-.00001||t<-.00001||u+t>1.00001)continue;
          const inv=u*a[2]+t*b[2]+(1-u-t)*c[2],i=y*w+x;
          if(inv<=depth[i])continue;
          depth[i]=inv;
          rgba[4*i]=r;rgba[4*i+1]=g;rgba[4*i+2]=blue;rgba[4*i+3]=255;
        }
      }
    }
    function render(p,mesh){
      const si=Math.sin(p.yaw),co=Math.cos(p.yaw);
      function point(k){
        const a=mesh[k],b=mesh[k+2],x=p.x-eye.x+a*co+b*si,z=p.z-eye.z+b*co-a*si;
        return [x*cs-z*sn,mesh[k+1]+p.lift-eye.height,x*sn+z*cs];
      }
      for(let k=0;k<mesh.length;k+=21){
        const pts=[point(k),point(k+7),point(k+14)];
        if(pts.every(q=>q[2]<.23))continue;
        const cut=[];
        for(let i=0;i<3;i++){
          const a=pts[i],b=pts[(i+1)%3];
          if(a[2]>=.23)cut.push(a);
          if((a[2]>=.23)!==(b[2]>=.23)){
            const r=(.23-a[2])/(b[2]-a[2]);cut.push([a[0]+r*(b[0]-a[0]),a[1]+r*(b[1]-a[1]),.23]);
          }
        }
        const screen=cut.map(([x,y,z])=>[w*.5+f*x/z,h*.44-f*y/z,1/z]);
        if(screen.every(q=>q[0]<0)||screen.every(q=>q[0]>w)||screen.every(q=>q[1]<0)||screen.every(q=>q[1]>h))continue;
        for(let j=2;j<screen.length;j++)triangle(screen[0],screen[j-1],screen[j],mesh[k+3]*255,mesh[k+4]*255,mesh[k+5]*255);
      }
    }
    v.batch??=new StreetBatch();
    interior(v.batch,render,v);
    ctx.putImageData(v.pixels,0,0);
  }

  // The room is outside the driving volume, entirely enclosed at 100 m.
  // Its walls and furnishings share the base renderer and bounded mesh cache.
  const ink=0x19293d,white=0xf9f0dc,orange=0xff9341,gold=0xffce60,teal=0x2dc6ad;
  function interior(b,add,v){
    const home=['home','kitchen','bed'].includes(v.room),car=['dealer','private','parking'].includes(v.room);
    const tint={home:0xff905b,bed:0x639ce9,bank:0xffce60,fire:0xe54132,police:0x518aff,mall:0xbf7df1,food:0xff7041,shop:0x54bf82}[v.room]||teal;
    const place=(x,z,yaw=0)=>({x,z,yaw,lift:100,lower:true});
    add(place(0,0),b.mesh('city-room-'+v.room,(box,face)=>{
      const floor=home?0x986244:car?0x425067:0x748191;
      box(0,0,0,12,.1,11,floor);
      for(let n=-5;n<=5;n++){
        box(n,.1,0,.017,.012,11,ink);
        if(!home||n%3===0)box(0,.1,n,12,.012,.017,ink);
      }
      for(const k of [-1,1]){
        box(6*k,0,0,.16,5,11,home?0xfed1a3:0x658eb1);
        box(0,0,5.5*k,12,5,.16,ink);
        box(0,4.5,5.38*k,12,.14,.1,tint);
        box(k*4.5,0,4.8,.44,5,.5,white);
        box(k*2.3,4.93,0,.33,.04,8,0xffffdc);
        box(k*4.6,.12,-4.3,.54,.48,.54,white,.85);
        box(k*4.6,.6,-4.3,.13,1,.13,0x984a25);
        box(k*4.6,1.1,-4.3,1.23,1.25,1.1,0x3b936a,.5);
        for(let i=0;i<4;i++){
          const x=k*(i+1)*1.11;
          box(x,.72,5.34,1.02,3.27,.1,0x579abb);
          box(x,.72,5.25,1,1+((i*31)%11)/8,.085,0x37547e);
          for(let j=0;j<3;j++)box(x,.93+j*.3,5.19,.72,.105,.04,0xffc75e);
        }
      }
      face([-6,5,-5.5],[6,5,-5.5],[6,5,5.5],[-6,5,5.5],0x26344b);
      box(0,.115,1.2,5.2,.02,.18,gold);
      for(const sign of [-1,1])box(sign*2.56,.115,1.015,.08,.02,.4,gold);
      box(0,0,-5.36,2.6,3,.12,0x4c6885);
      box(0,0,-5.25,.07,3,.1,ink);box(0,3,-5.23,2.6,.18,.12,tint);
      if(car){
        box(0,.12,3.74,6,.12,3,ink);box(0,.245,2.3,6,.05,.1,tint);
        for(const sign of [-1,1]){
          box(sign*4.75,.13,-.3,2.4,.02,5.3,white);box(sign*4.75,.16,-.3,2.18,.02,5.1,ink);
          for(let i=0;i<6;i++)box(sign*5.89,.3+i*.58,0,.08,.19,9,tint);
        }
      }else if(home){
        box(0,.12,-.72,4.9,.027,3.6,0xa44738);
        box(0,.15,-.72,4.65,.025,3.35,0xf2b06a);
        for(const side of [-1,1]){
          box(side*4.5,.2,-.6,1.82,.48,3.4,tint);
          box(side*5.26,.35,-.6,.39,.97,3.4,0x2e5d71);
          for(const z of [-2, .8])box(side*4.63,.67,z,1.4,.29,.55,white);
        }
        if(v.room==='bed'){
          box(0,.2,3.75,3.95,.43,2.9,0x7a4a41);
          box(0,.65,3.75,3.81,.22,2.86,white);
          box(0,.87,3.26,3.71,.15,1.94,tint);
          for(const side of [-1,1])box(side,.87,4.72,1.43,.25,.69,white,.9);
        }else if(v.room==='kitchen'){
          box(0,.1,3.2,5,.9,1.2,white);box(0,1,3.2,5.22,.15,1.24,ink);
          for(const side of [-1,1]){
            box(side*2.73,.1,4.6,1.85,3.94,1.2,0xccccca);
            box(side*2.15,1.22,3.95,.08,.82,.09,ink);
          }
          box(0,1.16,3,.54,.5,.54,tint,.72);
        }else{
          box(0,.2,3.2,4,.54,1.1,0x764534);
          box(0,.73,3.2,4.2,.1,1.3,white);
          box(0,.83,3.2,2.96,1.7,.27,ink);
          box(0,.97,3.04,2.7,1.42,.07,0x3994c2);
          for(let i=-6;i<=6;i++)box(i*.195,.98,2.99,.18,.3+Math.cos(i)*.2,.045,teal);
        }
      }else{
        box(0,.1,2.99,5.88,.92,1.35,ink);box(0,1,2.95,6.1,.14,1.6,white);
        box(0,.7,2.26,5.9,.15,.1,tint);box(-1.7,1.15,2.78,1.05,.61,.23,ink);
        box(-1.7,1.24,2.65,.89,.44,.05,0x4286ae);
        for(const side of [-1,1]){
          box(side*5.4,0,.44,.45,3.66,6.3,ink);
          for(let i=0;i<4;i++){
            box(side*5.12,.42+.76*i,.44,.8,.08,6.3,white);
            for(let j=0;j<9;j++)box(side*5.06,.5+.76*i,-2.2+j*.66,.46,.3+(j%3)*.1,.48,[tint,gold,0x57becc,white][(i+j)%4]);
          }
        }
        if(v.room==='hospital'){
          box(0,2.6,5.1,.46,1.54,.18,white);box(0,3.13,5.1,1.54,.46,.18,white);
        }
      }
    }));
    if(car){
      const model=v.model??c.save.car;
      const span=[{...place(0,3.75,PI/2+.42*Math.sin(v.time*.65)),lift:100.26,car:model}];
      const others=v.room==='dealer'?prices.map((_,i)=>i):c.save.owned;
      others.filter(i=>i!==model).slice(0,2).forEach((i,k)=>span.push({...place(k?4.75:-4.75,-.3,PI),lift:100.19,car:i}));
      for(const p of span){
        if(owns(p.car))p.paint=c.save.cars?.[p.car]?.paint??undefined;
        add(p,b.auto(p,false));
      }
    }else if(!home){
      const p={...place(.5,3.83,PI),lift:100.1,tint:v.room==='police'?6:v.room==='hospital'?7:1,idle:true};
      add(p,b.human(p,true));
      if(v.room==='mall'){
        const age=v.time*.53;
        const guest={...place(-3.97,2.7*Math.sin(age),Math.cos(age)>0?0:PI),lift:100.1,tint:2,stride:v.time*5};
        add(guest,b.human(guest,true));
      }
    }
  }
  function airport(b,add,g){
    if(!g.world||g.z<590)return;
    const runwayZ=846,center=84;
    add({x:center,z:runwayZ,yaw:0},b.mesh('city-runway',box=>{
      box(0,.03,0,253,.06,10,0x354259);
      for(let i=-120;i<=120;i+=10){
        box(i,.1,0,4,.03,.36,white);
        for(const k of [-1,1])box(i,.1,k*4.8,.28,.14,.18,0xffed78);
      }
      for(const k of [-1,1]){
        box(118*k,.11,0,1.2,.02,9.5,white);
        for(let i=-3;i<=3;i++)box(111*k,.11,i,6,.02,.51,white);
        box(k*27,.2,-38,2,4,2,ink);box(k*27,3.3,-38,5,1.8,2.2,teal);
      }
      box(0,.03,-39,74,.06,8.2,0x596272);
      for(let x=-27;x<=27;x+=4)box(x,.1,-39,.12,.04,5.4,white);
    }));
    const plane=b.mesh('city-jet',(box,face)=>{
      box(0,.67,0,1.98,1.97,13.1,white,.83);
      box(0,.87,6.74,1.46,1.4,2,white,.36);
      box(0,1.36,7.53,1.13,.62,.26,0x24405a,.76);
      box(0,2.48,-5.68,.4,2.9,3.23,teal,.55,-.54);
      box(0,2.22,-5.5,6.3,.22,1.39,teal);
      for(const k of [-1,1]){
        face([k*.9,1.26,2.4],[k*7.6,1.83,-2.9],[k*7.6,1.83,-3.88],[k*.9,1.26,-1.5],0x78aec6);
        box(k*7.57,1.82,-3.43,.16,.86,1.21,k<0?0xec5f5b:0x41edb1);
        box(k*3.25,.62,-.23,1.17,1.05,2.84,teal);
        box(k*3.25,.66,1.21,.97,.86,.1,ink);
        box(k*.71,.03,-.4,.28,.75,.84,ink);
        box(k,1.19,0,.06,.32,12.86,teal);
        for(let i=-5;i<=5;i++)box(k*.94,1.83,i,.08,.35,.43,0x153f62);
      }
    });
    const sec=g.t%48,phase=sec/48;
    const x=-170+phase*510;
    const climb=Math.max(0,Math.abs(phase-.5)-.105);
    if(!g.cityVisit)add({x,z:runwayZ,yaw:PI/2,lift:climb**2*410+.12},plane);
    if(g.z>720){
      const van={x:61+47*(.5+.5*Math.sin(g.t*.27)),z:803,yaw:Math.cos(g.t*.27)>0?PI/2:-PI/2,bodyType:'van',car:1};
      add(van,b.auto(van,false));
    }
  }
  function draw(b,add,g){
    if(!c||!g?.life)return;
    if(g.cityVisit&&visit?.type==='room'){interior(b,add,visit);return}
    airport(b,add,g);
    if(closed()&&dist(g,works)<105){
      add({x:179,z:-126,yaw:0},b.mesh('city-service',box=>{
        for(let j=-17;j<=17;j+=4){
          box(-1,.04,j,.68,.1,.68,ink);
          box(-1,.14,j,.57,.79,.57,orange,.18);
          box(-1,.5,j,.34,.13,.34,white,.76);
        }
        box(1,.05,0,2,.6,5.2,ink);box(1,.64,0,2.2,.92,5.41,orange);
        box(1,1.54,1.5,1.76,1.3,1.6,0x26658a);box(1,2.83,1.5,2,.16,2,orange);
        box(1,1.56,-1.24,.54,2.1,.61,gold,1,-1.3);
        box(1,1.4,-3.15,.5,2.22,.49,orange,1,.6);
        box(1,.48,-3.28,1.84,1.03,1.56,ink);
        for(let n=0;n<3;n++)box(1,.07,6+n*.5,1.8,.31,.41,0x788aa4);
      }));
      const worker={x:178.7,z:-131,yaw:PI/4,traffic:true,tint:1,stride:0,idle:true,repairing:true,kneel:.5+.25*Math.sin(g.t*1.2)};
      add(worker,b.human(worker,true));
    }
    if(!aim||g.cityVisit||g.onFoot)return;
    const marker=b.mesh('city-guide',box=>box(0,.09,0,.25,.045,1.68,teal));
    let count=0;
    for(let i=1;i<guide.length&&count<20;i++){
      const a=guide[i-1],q=guide[i],length=dist(a,q);
      if(!length)continue;
      for(let d=4;d<length&&count<20;d+=5){
        const x=a.x+(q.x-a.x)*d/length,z=a.z+(q.z-a.z)*d/length;
        if(Math.hypot(x-g.x,z-g.z)>85)break;
        add({x,z,yaw:Math.atan2(q.x-a.x,q.z-a.z),lower:a.lower},marker);count++;
      }
    }
  }
  return {init,menu,click,tick,draw,path:()=>guide,goal:()=>aim,active:()=>!!(aim||trial),hint,prompt,action,cancel,exit(){closeVisit();cancel()}};
})();
