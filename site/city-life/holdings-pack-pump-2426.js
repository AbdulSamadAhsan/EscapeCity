// Property deeds refer to named stops on the shared road graph.
globalThis.Holdings=(()=>{
 const lots=[
  ['Apartment','office',80],['House','heights',130],['Villa','hotel',260],
  ['Garage','garage',95],['Office','station',150],['Warehouse','harbor',200],
  ['Commercial unit','market',180],['Parking space','depot',45]
 ].map(([name,place,price])=>({name,place,price}));
 function panel(c){
  let html='<small>Set a home GPS shortcut or rent out a property. Rent is collected once per successful shift of at least 30 seconds. Selling returns 75% of invested credits.</small>';
  for(const [i,l] of lots.entries()){
   const deed=c.lots?.[i],stop=Career.place(l.place);
   html+=Career.card('lotgps-'+i,l.name+' · '+stop.name,'Set GPS'+(c.home===i?' · Home':''));
   if(!deed)html+=Career.card('account-buy'+i,'Purchase · '+l.price+' cr','Buy this property');
   else{
    html+='<div class="careerTabs">'+
     (c.home===i?'':'<button data-go="account-home'+i+'">Set home</button>')+
     '<button data-go="account-rent'+i+'">'+(deed.rented?'End lease':'Rent +'+deed.level+' cr')+'</button>'+
     (deed.level<3?'<button data-go="account-improve'+i+'">Upgrade 30 cr</button>':'')+
     '<button data-go="account-sell'+i+'">Sell '+Math.floor(deed.cost*.75)+' cr</button></div>';
   }
  }
  return html;
 }
 function trade(c,cmd){
  const match=/^(buy|rent|home|improve|sell)([0-7])$/.exec(cmd);
  if(!match)return;
  const [,op,n]=match,i=Number(n),l=lots[i];
  c.lots??={};
  const deed=c.lots[i];
  if(op==='buy'&&!deed){
   c.lots[i]={cost:l.price,level:1,rented:false};
   return ['Bought '+l.name,-l.price];
  }
  if(!deed)return;
  if(op==='sell'){
   if(c.home===i)delete c.home;
   delete c.lots[i];return ['Sold '+l.name,Math.floor(deed.cost*.75)];
  }
  if(op==='improve'&&deed.level<3){
   deed.level++;deed.cost+=30;return ['Improved '+l.name,-30];
  }
  if(op==='rent'){
   if(c.home===i)delete c.home;
   deed.rented=!deed.rented;return ['',0];
  }
  if(op==='home'){deed.rented=false;c.home=i;return ['',0]}
 }
 return {lots,panel,trade};
})();

;
globalThis.Challenge=(()=>{
 const modes=[
  ['Time trial',120,['plaza','station','office','hospital'],'Stop at four checkpoints'],
  ['City circuit',220,['plaza','market','works','terminal','plaza'],'Return to the plaza via three districts'],
  ['Highway run',180,['easttoll','eastnorthtoll'],'Drive 180 m on the highway between tolls'],
  ['Parking challenge',240,['forward','reverse','parallel'],'Complete all three parking maneuvers'],
  ['Drift challenge',90,[],'Score 120 drift points in one combo · Normal or Realistic'],
  ['Exploration',0,['cafe','heights','park','hotel'],'Visit four landmarks at your own pace']
 ];
 function panel(g){
  return '<small>Starting a challenge replaces the active route. The timer runs only while driving. Earn a personal best and a completion badge. Challenges end on restart.</small>'+
   modes.map(([name,limit,,detail],i)=>{
    const best=g.trip.save.world.records?.[i];
    return Career.card('challenge-'+i,name+(limit?' · '+limit+' s':''),detail+(best?' · ✓ Best '+best+' s':''));
   }).join('');
 }
 function start(g,i){
  if(i===4&&!Drive.advanced(g))return false;
  const [name,limit,route]=modes[i];
  Trips.select(g,route[0]||null);
  g.school=null;g.driftPts=g.chainTime=0;
  g.eventRun={name,limit,route,i,step:0,elapsed:0,highway:0,last:g.dist};
  return true;
 }
 function tick(g,dt,arrived){
  const run=g.eventRun;if(!run)return;
  run.elapsed+=dt;
  if(run.limit&&run.elapsed>run.limit){g.eventRun=null;g.trip.toast('Time up · Retry in Challenges');return}
  if(run.step&&Math.abs(g.x)>375)run.highway+=Math.max(0,g.dist-run.last);
  run.last=g.dist;
  if(run.i===4){if(!(g.driftPts>=120))return}
  else{
   if(!arrived)return;
   if(arrived!==run.route[run.step]){g.eventRun=null;return}
   if(run.i===2&&run.step&&run.highway<180){
    g.eventRun=null;g.trip.toast('Use the highway for at least 180 m');return;
   }
   if(++run.step<run.route.length){
    Trips.select(g,run.route[run.step]);g.eventRun=run;return;
   }
  }
  const records=g.trip.save.world.records??={},time=Math.max(.1,Math.round(run.elapsed*10)/10);
  records[run.i]=Math.min(records[run.i]||Infinity,time);
  g.eventRun=null;Trips.snapshot(g);g.trip.toast(run.name+' complete · '+time+' s');
 }
 function status(g){
  const r=g.eventRun;
  return (r.limit?Math.ceil(r.limit-r.elapsed)+' s':'Explore')+' · '+(r.i===4?Math.floor(g.driftPts||0)+'/120':(r.step+1)+'/'+r.route.length);
 }
 return {panel,start,tick,status};
})();

;
// Branches share the player's shift clock. No background timers or offline payouts.
globalThis.Fleet=(()=>{
 const types=['Taxi company','Ride-hailing','Bus transport','Trucking','Logistics','Car rental','Dealership','Petrol station','Workshop','Parking','Delivery'];
 const staff=['Rae','Omar','Ana','Jun','Mina','Jay','Luca','Sam','Noa','Ada','Ari'];
 const routes=['Downtown','Harbor','Airfield'];
 const vehicles=[
  {type:'van',name:'Relay 26',price:65,limit:31,capacity:'2 seats · 850 kg'},
  {type:'bus',name:'Metro 40',price:90,limit:25,capacity:'32 seats · 300 kg'}
 ];
 function trade(c,cmd){
  const [,op,id]=/^(branch|shift|route|hire|service|purchase|sellcar)(\d+)$/.exec(cmd)||[];
  const i=Number(id);
  if(op==='branch'&&types[i]&&c.fleet.length<11){
   c.fleet.push({name:types[i],driver:staff[i],route:0,shifts:0,profit:0,wear:0});
   return ['Opened '+types[i],-100];
  }
  const v=vehicles[i];
  if(v&&op==='purchase'&&!c.owned?.includes(i)){
   (c.owned??=[]).push(i);return ['Bought '+v.name,-v.price];
  }
  if(v&&op==='sellcar'&&c.owned?.includes(i)){
   c.owned=c.owned.filter(n=>n!==i);return ['Sold '+v.name,Math.floor(v.price*.65)];
  }
  const unit=c.fleet[i];if(!unit)return;
  if(op==='shift'){unit.off=!unit.off;return ['',0]}
  if(op==='route'){unit.route=((unit.route||0)+1)%routes.length;return ['',0]}
  if(op==='hire'&&!unit.driver){unit.driver=staff[i];return ['Hired '+unit.driver,-10]}
  if(op==='service'&&unit.wear){unit.wear=0;unit.profit-=5;return ['Fleet service',-5]}
 }
 function work(unit,elapsed,rating){
  const route=unit.route||0;
  if(unit.off||!unit.driver||unit.wear>=10||elapsed<30+route*30)return 0;
  const gross=11+3*route+Math.min(4,Math.floor(unit.shifts/3))+(rating===5?1:0);
  const salary=5,fuel=2+route,maintenance=1;
  const profit=gross-salary-fuel-maintenance;
  unit.shifts++;unit.wear=(unit.wear||0)+1;unit.profit=(unit.profit||0)+profit;
  return profit;
 }
 function panel(c){
  const card=Career.card;
  let html='<small>Each active branch runs one shift per completed contract meeting its route time. Salary costs 5 cr, fuel 2–4 and maintenance 1. Service after 10 shifts. Higher ratings and experience raise earnings.</small>';
  for(const [i,u] of c.fleet.entries()){
   const route=u.route||0;
   html+='<p>'+u.name.replaceAll('<','&lt;')+' · '+(u.driver||'Vacant').replaceAll('<','&lt;')+'</p><small>'+u.shifts+' shifts · '+(u.profit||0)+' cr lifetime operating profit · '+(10-(u.wear||0))+' shifts until service</small>'+
    '<div class="careerTabs"><button data-go="account-shift'+i+'">'+(u.off?'Start':'Pause')+'</button>'+
    '<button data-go="account-route'+i+'">'+routes[route]+' · '+(30+route*30)+' s</button>'+
    (u.wear?'<button data-go="account-service'+i+'">Service 5 cr</button>':'')+'</div>';
  }
  if(c.fleet.length<11){
   html+='<p>Register a branch</p>';
   types.forEach((name,i)=>html+=card('account-branch'+i,name+' · 100 cr','Includes one vehicle and driver · '+staff[i]));
  }
  return html;
 }
 function dealer(g){
  const c=g.trip.save.world.career;
  let html='<p>Commercial vehicles</p><small>Buy and collect at West End Garage. Switch to another vehicle before selling.</small>';
  for(const [i,v] of vehicles.entries()){
   const owns=c?.owned?.includes(i),driving=g.bodyType===v.type;
   html+=Career.card(owns?'collect-'+i:'dealer-purchase'+i,v.name+' · '+v.type+' · '+(owns?'Drive':v.price+' cr'),Math.round(v.limit*3.6)+' km/h · '+v.capacity);
   if(owns&&!driving)html+=Career.card('dealer-sellcar'+i,'Sell '+v.name+' · '+Math.floor(v.price*.65)+' cr','Remove from storage');
  }
  return html;
 }
 function collect(g,i){
  if(Trips.hud(g).service!=='garage'||!g.trip.save.world.career?.owned?.includes(i))return false;
  const v=vehicles[i],pose={x:g.x,z:g.z,yaw:g.yaw,bodyType:v.type};
  if([...g.life.cars,...g.life.parked].some(o=>vehiclesOverlap(o,pose)))return false;
  if(g.bodyType==='car')g.trip.garage[g.car]=g.cosmeticDamage;
  g.bodyType=v.type;g.car=i;g.paint=undefined;g.manualGear=1;
  Fuel.collect(g,'fleet:'+i);Trips.snapshot(g);return true;
 }
 return {trade,work,panel,dealer,collect};
})();

;
// All distances are metres, all fares and ledger entries whole fictional credits.
globalThis.Career=(()=>{
 const stops=[...North.stops,...[
  ['heights','Heights School',-176,208],['harbor','Harbor Freight',328,-208],
  ['terminal','East Terminal',244,124],['depot','West Depot',-244,-124],
  ['cafe','Plaza Café',8,-38],['office','North Offices',92,210],
  ['works','South Works',176,-294],['hotel','Beacon Hotel',130,554],
  ['station','Central Station',-92,126],['park','West Park',-176,-208]
 ].map(([id,name,x,z])=>({id,name,x,z,info:'Stop at the marked curb'}))];
 // Rules differ by service. Fleet roles use the existing van and bus bodies.
 const contracts=[
  ['cab','Taxi driver','station','hotel',38,160,'passenger'],
  ['bus','Bus driver','terminal','station',45,185,'bus'],
  ['truck','Truck driver','harbor','depot',52,205,'van'],
  ['food','Food delivery','cafe','office',22,85,'express'],
  ['packages','Parcel delivery','depot','market',25,105,'freight'],
  ['courier','Courier','office','station',24,90,'express'],
  ['medic','Ambulance driver','park','hospital',40,130,'response'],
  ['patrol','Police officer','station','harbor',35,150,'patrol'],
  ['traffic','Traffic officer','plaza','terminal',25,120,'patrol'],
  ['fire','Fire crew transport','depot','works',48,155,'response'],
  ['tow','Tow operator','fuel','garage',44,175,'van'],
  ['coach','Driving instructor','heights','plaza',30,160,'lesson'],
  ['mechanic','Mobile mechanic','garage','depot',25,130,'repair'],
  ['chauffeur','Personal chauffeur','hotel','office',46,170,'comfort'],
  ['school','School bus driver','park','heights',52,210,'bus'],
  ['tanker','Fuel tanker route','harbor','westfuel',56,230,'van'],
  ['build','Construction supply','works','harbor',34,150,'repair'],
  ['shuttle','Airport shuttle transfer','hotel','airport',42,175,'passenger'],
  ['logistics','Logistics','depot','terminal',45,180,'freight'],
  ['ride0','Mira','hospital','hotel',0,155,'ride'],
  ['ride1','Leo','station','office',0,120,'ride'],
  ['ride2','Noor','market','terminal',0,145,'ride']
 ].map(([id,name,from,to,pay,limit,rule])=>({id,name,from,to,pay,limit,rule,
  passenger:['passenger','comfort','bus','ride','lesson'].includes(rule),
  needed:['comfort','van','response'].includes(rule)?50:0}));
 const details={bus:'Bus required · Dwell 6 s at each stop',van:'Van required · Keep cargo below 72 km/h',
  express:'Meet the deadline',freight:'Reverse to unload',repair:'Hold for 8 s at the work site',
  patrol:'Stop for 5 s at both checkpoints',response:'Reach the scene and finish before timeout',
  lesson:'Stay below 50 km/h',comfort:'Avoid hard braking for a better rating',
  passenger:'Stop for boarding and drop-off',ride:'Collect within 90 s · Stop to board and start'};
 const rates={base:8,perKm:34,perMinute:3,waiting:1,commission:.12};
 function fare(m,seconds,wait,demand){
  const gross=rates.base+m*rates.perKm/1000+Math.min(seconds,150)*rates.perMinute/60+Math.min(wait,30)*rates.waiting/10;
  return Math.round(gross*demand*(1-rates.commission));
 }
 function distance(a,b){
  const path=Trips.route(a,b);
  return Math.round(path.reduce((n,p,i)=>i?n+Math.hypot(p.x-path[i-1].x,p.z-path[i-1].z):0,0));
 }
 const place=id=>Trips.places.find(p=>p.id===id)||stops.find(p=>p.id===id);
 function offer(g,j){
  const a=place(j.from),b=place(j.to),meters=distance(a,b),pickup=distance(g,a);
  const eta=Math.ceil(meters/10+12),demand=g.settings.rain?1.25:1;
  return {...j,meters,eta,demand,pickup,pay:j.rule==='ride'?fare(meters,eta,0,demand):j.pay};
 }
 const empty=()=>({version:1,xp:0,bank:0,count:0,stars:0,rides:0,online:false,request:0,history:[],badges:[],fleet:[]});
 const state=save=>save.world?.career??empty();
 const rank=x=>x>=500?'Director':x>=200?'Specialist':x>=50?'Professional':'Rookie';
 function log(c,label,amount){
  c.history.unshift({at:Date.now(),label,amount});c.history.length=Math.min(c.history.length,150);
 }
 function transact(save,cmd){
  const c=structuredClone(state(save));
  let amount=0,label='';
  if(cmd==='deposit'||cmd==='withdraw'){
   amount=cmd==='deposit'?-10:10;
   if(c.bank<amount||save.money+amount<0)return 'Insufficient credits';
   c.bank-=amount;label=cmd==='deposit'?'Deposit':'Withdrawal';
  }else if(cmd==='online')c.online=!c.online;
  else if(cmd==='reject')c.request=(c.request+1)%3;
  else if(cmd==='fine'){
   const due=save.fineDue||0;
   if(!due||save.money<due)return 'Insufficient credits';
   label='Outstanding fine';amount=-due;
  }else{
   const trade=Holdings.trade(c,cmd)||Fleet.trade(c,cmd);
   if(!trade)return 'Transaction unavailable';
   [label,amount]=trade;
  }
  if(!Number.isSafeInteger(save.money+amount)||save.money+amount<0)return 'Insufficient credits';
  if(label)log(c,label,amount);
  const next={...save,fineDue:cmd==='fine'?0:save.fineDue,money:save.money+amount,world:{version:1,...save.world,career:c}};
  if(/^sellcar[01]$/.test(cmd)&&save.fuelBook){
   next.fuelBook={...save.fuelBook,tanks:{...save.fuelBook.tanks}};
   delete next.fuelBook.tanks['fleet:'+cmd.slice(-1)];
  }
  if(cmd==='fine')Precinct.record(next,'Payment',-amount,-amount);
  if(!cityHost.commitWorld(next))return 'Could not save transaction';
  Object.assign(save,next);
 }
 function complete(t,credits){
  const c=t.save.world.career??=empty(),j=t.job;
  const rating=Math.max(1,5-(t.clean?0:2)-(t.elapsed>j.limit?1:0)-(t.rough?1:0));
  if(j.rule==='ride'){
   credits=fare(j.meters,t.elapsed-t.boarded,t.boarded,j.demand)+(t.clean&&!t.rough?3:0)+(t.elapsed<=j.limit?2:0);
   const day=Math.floor(Date.now()/86400000);
   c.taxiDay={day,total:(c.taxiDay?.day===day?c.taxiDay.total:0)+credits};
   c.trips??=[];
   c.trips.unshift({at:Date.now(),id:j.id,fare:credits,rating,seconds:Math.round(t.elapsed-t.boarded)});
   c.trips.length=Math.min(150,c.trips.length);
   c.rides++;c.stars+=rating;c.request=(c.request+1)%3;
  }
  c.count++;c.xp+=rating*5;
  if(!c.badges.includes(j.id))c.badges.push(j.id);
  log(c,j.name+' · '+rating+'/5',credits);
  // One staffed vehicle works alongside the player per full shift, never while offline.
  for(const unit of c.fleet){
   const profit=Fleet.work(unit,t.elapsed,rating);
   if(profit){credits+=profit;log(c,unit.name+' net',profit)}
  }
  if(t.elapsed>=30){
   const rent=Object.values(c.lots||{}).reduce((sum,d)=>sum+(d.rented?d.level:0),0);
   if(rent){log(c,'Rent',rent);credits+=rent}
  }
  return {credits,rating};
 }
 function failure(g,t){
  const rule=t.job.rule;
  if(rule==='ride'&&!t.stage&&t.elapsed>90)return 'Passenger left';
  if(['express','response'].includes(rule)&&t.elapsed>t.job.limit)return 'Deadline missed';
  if(t.stage&&((rule==='van'&&g.speed>20)||(rule==='lesson'&&g.speed>50/3.6)))return 'Speed target exceeded';
  if(rule==='comfort'&&t.stage&&g.stopping&&g.speed>12)t.rough=true;
  return '';
 }
 function requirement(g,j){
  if(state(g.trip.save).xp<j.needed)return 'Requires '+j.needed+' XP';
  if(['bus','van'].includes(j.rule)&&g.bodyType!==j.rule)return 'Enter a '+j.rule+' or buy one at West End Garage';
  return '';
 }
 const card=(action,title,body)=>'<button class="setting-choice" data-go="'+action+'"><span><strong>'+title+'</strong><small>'+body+'</small></span>›</button>';
 function panel(g,tab){
  const save=g.trip.save,c=state(save);
  let html='<div class="careerStrip"><b>'+rank(c.xp)+' · '+c.xp+' XP</b><span>'+save.money+' cr</span></div>'+
   '<div class="careerTabs">'+['Jobs','Rides','Bank','Fleet','School','Property','Challenges'].map((v,i)=>'<button aria-pressed="'+(i===tab)+'" data-go="career-'+i+'">'+v+'</button>').join('')+'</div>';
  if(tab===0)html+='<small>Stop at both markers. Earn up to 10 extra credits for clean, on-time work. Retry any contract here. Choosing a job replaces your GPS route.</small>';
  if(tab===1)html+=card('account-online',c.online?'Go offline':'Go online',c.rides+' rides · '+(c.rides?(c.stars/c.rides).toFixed(1)+'/5':'No ratings yet'));
  if(tab===1&&g.trip.job?.rule==='ride'){
   html+='<p>'+g.trip.job.name+' · '+(g.trip.stage?'On board':'Waiting')+'</p><small>Resume to continue your ride. To cancel, clear your GPS route.</small>';
  }else if(tab===0||tab===1&&c.online){
   for(const j of contracts){
    if(tab===0?j.rule==='ride':j.id!=='ride'+c.request)continue;
    const o=offer(g,j),locked=requirement(g,j),difficulty=j.needed?'Advanced':j.rule==='express'||j.rule==='bus'?'Intermediate':'Starter';
    html+=card('contract-'+j.id,(c.badges.includes(j.id)?'✓ ':'')+(tab?'Accept · ':'')+j.name+' · '+o.pay+' cr',
     place(j.from).name+' → '+place(j.to).name+'<br>'+o.pickup+' m to pickup · '+o.meters+' m · ~'+o.eta+' s · target '+j.limit+' s<br>'+
     difficulty+' · '+(locked||details[j.rule])+(tab?'<br>Estimated net fare · '+o.demand+'× demand · 12% commission':''));
   }
   if(tab)html+=card('account-reject','Reject','See the next passenger');
  }
  if(tab===1){
   const trips=c.trips||[];
   for(const days of [1,7]){
    const income=trips.filter(e=>Date.now()-e.at<days*86400000).reduce((sum,e)=>sum+e.fare,0);
    html+='<small>'+days+' d · '+income+' cr net fares</small>';
   }
   for(const trip of trips){
    const j=contracts.find(job=>job.id===trip.id);if(!j)continue;
    const feedback=trip.rating===5?'Excellent service':trip.rating>=4?'Good ride':'Please take more care';
    html+='<p>'+j.name+' · '+trip.rating+'/5 · '+trip.fare+' cr</p><small>'+place(j.from).name+' → '+place(j.to).name+' · '+trip.seconds+' s · '+feedback+'</small>';
   }
  }
  if(tab===2){
   if(save.fineDue)html+=card('account-fine','Pay outstanding fines · '+save.fineDue+' cr','Clear the remaining City Life balance');
   html+='<p>Savings · '+c.bank+' cr</p>'+card('account-deposit','Deposit 10 cr','Move wallet credits to savings')+card('account-withdraw','Withdraw 10 cr','Return savings to your wallet');
   for(const days of [1,7,30]){
    const net=c.history.filter(e=>Date.now()-e.at<days*86400000&&!['Deposit','Withdrawal'].includes(e.label)).reduce((sum,e)=>sum+e.amount,0);
    html+='<small>'+days+' d · '+net+' cr net</small>';
   }
   html+='<p>Career ledger</p><small>Latest 150 entries · excludes City Life transactions</small>';
   for(const e of c.history)html+='<div class="careerStrip"><span>'+new Date(e.at).toLocaleDateString()+' · '+e.label.replaceAll('<','&lt;')+'</span><b>'+e.amount+' cr</b></div>';
  }
  if(tab===3)html+=Fleet.panel(c);
  if(tab===4)html+=School.panel(g);
  if(tab===5)html+=Holdings.panel(c);
  if(tab===6)html+=Challenge.panel(g);
  return html;
 }
 return {contracts,stops,place,offer,complete,transact,requirement,failure,panel,card};
})();

;
globalThis.School=(()=>{
 const lessons=[
  ['Acceleration','Reach 30 km/h from rest',g=>!g.reverse&&g.speed>=30/3.6],
  ['Braking','Reach 30 km/h then brake to rest',(g,s)=>s.peak>=30/3.6&&g.stopped&&g.stopping],
  ['Steering','Turn 60° while moving',(g,s)=>s.turn>=Math.PI/3],
  ['Reverse','Back up 8 m', (g,s)=>s.reverse>=8],
  ['Parallel parking','Follow GPS and park inside the lines',null,'parallel'],
  ['Reverse parking','Back into the marked bay',null,'reverse'],
  ['Highway merge','Join a waterfront highway and reach 50 km/h',(g,s)=>s.city&&Math.abs(g.x)>375&&g.speed>=50/3.6],
  ['Signals','Stop within 6 m of a red light',g=>{const a=Signals.ahead(g);return g.stopped&&a?.color==='red'&&a.distance<=6}],
  ['Roundabout','Drive 60 m on a city loop',(g,s)=>s.loop>=60],
  ['Lane change','Signal and move across 4 m on a straight highway',(g,s)=>Math.abs(g.x)>375&&Math.abs(g.z)<300&&g.blinker&&Math.abs(g.x-s.lane)>=4],
  ['Crossings','Stop near a pedestrian crossing',g=>g.stopped&&g.life.crossing.some(p=>Math.hypot(p.x-g.x,p.z-g.z)<12)],
  ['Emergency braking','Brake from 50 km/h within 22 m',(g,s)=>g.stopped&&s.brake!=null&&g.dist-s.brake<=22],
  ['Rain','Drive 100 m in rain',(g,s)=>s.wet>=100],
  ['Night','Drive 100 m at night with lights on',(g,s)=>s.night>=100]
 ];
 function panel(g){
  return Career.card('practice',g.exam?'Driving test':'Practice','Switch modes · Tests allow 180 s per lesson. Start stopped. New lessons replace your GPS route.')+
   lessons.map(([name,hint],i)=>Career.card('lesson-'+i,(g.trip.save.world.passed?.includes(i)?'✓ ':'')+name,hint)).join('');
 }
 function start(g,i){
  if(!g.stopped||!g.seated)return false;
  Trips.select(g,lessons[i][3]||null);
  g.eventRun=null;g.school={i,started:g.t,peak:0,turn:0,reverse:0,loop:0,wet:0,night:0,lane:g.x,dist:g.dist,yaw:g.yaw,city:Math.abs(g.x)<348};
  return true;
 }
 function tick(g,parked){
  const s=g.school;if(!s)return;
  const d=Math.max(0,g.dist-s.dist);s.dist=g.dist;
  s.city||=Math.abs(g.x)<348;
  s.peak=Math.max(s.peak,g.speed);
  if(d)s.turn+=Math.abs(g.yaw-s.yaw);
  s.yaw=g.yaw;
  if(g.reverse)s.reverse+=d;
  if(onLoop(g.x,g.z))s.loop+=d;
  if(!g.blinker||Math.abs(g.x)<375)s.lane=g.x;
  if(g.stopping&&g.speed>=13.5)s.brake??=g.dist;
  if(!g.stopping)s.brake=null;
  if(g.settings.rain&&g.environment!=='tunnel')s.wet+=d;
  if(g.settings.timeOfDay==='night'&&g.headlights)s.night+=d;
  const [name,,check,bay]=lessons[s.i];
  if(g.exam&&g.t-s.started>180){g.school=null;g.trip.toast('Time up · Retry in School');return}
  if(!g.seated||!(bay?parked===bay:check(g,s)))return;
  g.school=null;
  if(g.exam){
   const passed=g.trip.save.world.passed??=[];
   if(!passed.includes(s.i))passed.push(s.i);
   Trips.snapshot(g);
  }
  g.trip.toast(name+(g.exam?' · Passed':' · Practice complete'));
 }
 return {panel,start,tick,hint:g=>lessons[g.school.i][1]};
})();

;
// Optional activities and road conditions for the current Free Roam drive.
const CityLife=(()=>{
 const sites=[
  {id:'precinct',name:'South Precinct',x:-8,z:-44,info:'Police desk & impound yard',color:0x437edf},
  {id:'firehall',name:'East Fire Station',x:76,z:60,info:'Dispatch a fire engine',color:0xe3483f},
  {id:'diner',name:'Sunset Diner',x:8,z:-37,info:'Restaurant counter',color:0xff8038},
  {id:'flat',name:'Harbor Apartments',x:8,z:108,info:'Visit your flat',color:0x49bfa8},
  {id:'store',name:'Corner Shop',x:-9,z:110,info:'Collect a shopping bag',color:0x966de6},
  {id:'railstop',name:'Island Rail Crossing',x:98,z:542,info:'Passenger line · watch the gates',color:0xffc445}
 ];
 const near=(g,s,r)=>Math.hypot(g.x-s.x,g.z-s.z)<r;
 const rooms={precinct:'Police desk',firehall:'Brigade dispatch',diner:'Restaurant',flat:'Living room',store:'Shop counter',hospital:'Patient ward'};
 function state(g){
  return g.cityLife??={enabled:false,flat:false,hot:false,wrong:0,bumps:[],lastImpact:g.collisionAt,
   nextHorn:0,fire:0,rail:0,visits:0,patient:0,notices:[],window:0,clock:0,tickets:0};
 }
 function nearby(g){
  const p=g.onFoot?g.walker:g;
  if(Math.abs(p.x+252)<46){
   const bay=WestLinks.bays.find(b=>near(p,b,7.5));
   if(bay)return bay.side>0?{id:'diner',name:'Westline Café'}:{id:'store',name:'Westline Market'};
  }
  return [...sites,Trips.places.find(s=>s.id==='hospital')].find(s=>rooms[s.id]&&near(p,s,10));
 }
 function say(g,msg){
  const a=state(g);a.notices.unshift(msg);a.notices.length=Math.min(4,a.notices.length);
  g.trip?.toast?.(msg);
 }
 function held(g){return g.cityLife?.impound&&g.cityLife.held===g.cityVehicle}
 function receipt(g){
  const s=state(g);
  if(!s.enabled)return;
  s.tickets++;
  if(s.tickets>=3&&!g.trip?.job){
   s.impound=true;s.tickets=0;s.held=g.cityVehicle??= {};
   say(g,'Vehicle held · Pause → City services → Request release');
  }
 }
 function menu(g,save,btn){
  const a=state(g),site=nearby(g),last=save.lastTrafficFine;
  const row=(key,title,desc)=>'<button class="setting-choice waypoint" data-go="city-'+key+'"><span><strong>'+title+'</strong><small>'+desc+'</small></span></button>';
  return '<p>Free Roam · Current drive</p>'+
   (g.settings?.city23?'<small>Corner Shop · '+(City23.open(g,'store')?'Open':'Closed')+' 08–21<br>Sunset Diner · '+(City23.open(g,'diner')?'Open':'Closed')+' 06–23<br>Bins serviced · '+(g.district23?.collections||0)+'</small>':'')+
   (save.lastToll?row('toll','Latest toll receipt',new Date(save.lastToll.at).toLocaleString()+' · '+(+save.lastToll.paid||0)+' cr'):'')+
   row('toggle','Extended simulation · '+(a.enabled?'On':'Off'),'Adds wrong-way and reckless driving fines, impound after three tickets, mechanical faults, traffic changes and railway gates.')+
   row('beam','Headlights · '+(!g.headlights?'Off':g.highBeam?'High':'Low'),'Switch between dipped and full beams')+
   row('window','Power window · '+(g.windowOpen?'Open':'Closed'),'Raise or lower the driver’s window')+
   (a.enabled&&a.flat?row('tyre','Fit spare tyre','Stop the vehicle before changing the tyre'):'')+
   (a.enabled&&a.hot?row('cool','Roadside assistance','Stop to cool and restart the engine'):'')+
   (a.impound?row('release','Request vehicle release','Review the ticket at the police desk. No additional charge.'):'')+
   (site?row('enter','Enter '+site.name,'Stationary visits only'):'<p>Use City GPS to visit the precinct, fire station, hospital, apartments, restaurant or shop. Stop near the marker and reopen City services.</p>')+
   '<p>'+((last?last.reason+' · '+last.amount+' cr · ':'')+(save.fineDue||0)+' cr outstanding')+'</p>'+
   (a.notices.length?'<small>'+a.notices.join('<br>')+'</small>':'')+
   btn('resume','Resume driving','primary','play');
 }
 function command(g,arg,save,btn){
  const a=state(g),site=nearby(g);
  if(g.settings?.city23&&(arg==='enter'||arg==='use')&&['store','diner'].includes(site?.id)&&!City23.open(g,site.id))
   return {title:site.name,html:'<p>Closed · '+(site.id==='store'?'08:00–21:00':'06:00–23:00')+'</p>'+btn('city-menu','City services','slant')+btn('resume','Resume driving')};
  if(arg==='toll'&&save.lastToll){
   const r=save.lastToll,plaza=(r.side<0?'West':'East')+' '+(r.z>0?'North':r.z<0?'South':'Central');
   const vehicle=r.body==='bus'?'Bus':r.body==='van'?'Van':Chase.cars[Number(r.car)]?.name||'Car';
   return {title:'Toll receipt',html:'<div class="tollSlip"><strong>'+plaza+' · Entry</strong><small>'+new Date(r.at).toLocaleString()+'</small><p>'+vehicle+'</p><hr><p>'+(r.paid?'Paid · '+Number(r.paid)+' cr':'Free pass · 0 cr')+'</p><small>Balance after entry · '+Number(r.balance)+' cr</small></div>'+btn('city-menu','City services','slant')+btn('resume','Resume driving')};
  }
  if(arg==='toggle'){
   if(a.impound){say(g,'Request vehicle release first');return}
   a.enabled=!a.enabled;a.wrong=0;a.bumps=[];a.rail=0;
   if(!a.enabled){a.flat=a.hot=false;a.fire=0;a.fireUnit=null}
  }else if(arg==='window')g.windowOpen=!g.windowOpen;
  else if(arg==='beam'){g.highBeam=!g.highBeam;g.headlights=true}
  else if(['release','tyre','cool','enter','confirm','use'].includes(arg)){
   if(!g.stopped||g.patrol.active){say(g,'Finish the stop and park first');return}
   if(arg==='tyre'){a.flat=false;g.wear=0;say(g,'Spare tyre fitted')}
   if(arg==='cool'){a.hot=false;g.temp=0;say(g,'Cooling system serviced')}
   if(arg==='confirm'&&a.impound){a.impound=false;a.held=null;say(g,'Vehicle released')}
   if(arg==='release'&&a.impound)return {title:'Police desk',html:'<p>Vehicle held after three tickets. Your outstanding fines remain on the account.</p>'+btn('city-confirm','Acknowledge and release')+btn('city-menu','Back','plain')};
   if(arg==='enter'&&site){
    const label={precinct:'Review citations',firehall:'Dispatch crew',flat:'Rest',diner:'Order breakfast',store:'Collect bag',hospital:'Check treatment'}[site.id];
    const desc={precinct:(save.fineDue||0)+' credits outstanding',firehall:a.fire?'Crew responding':'Training call · East Avenue · Enables extended simulation',flat:'City apartment',diner:'Today’s special · Eggs and toast',store:'Shopping bag ready',hospital:'Admissions this drive · '+g.life.admissions}[site.id];
    return {title:site.name,html:'<canvas id="cityRoom" width="560" height="210" aria-label="'+rooms[site.id]+'"></canvas><p>'+desc+'</p>'+btn(site.id==='precinct'?'desk':'city-use',label)+btn('city-menu','Leave','plain'),room:site.id};
   }
   if(arg==='use'&&site){
    a.visits++;
    if(site.id==='firehall'){
     if(!a.fire){a.enabled=true;a.fire=.01;a.fireUnit={x:75.5,z:54,yaw:Math.PI,speed:0};say(g,'Dispatch · East Avenue fire crew responding')}
    }else if(site.id==='store'){a.bag=true;say(g,'Shopping bag collected')}
    else if(site.id==='flat'){a.rested=true;say(g,'Rested at home')}
    else if(site.id==='diner'){a.meal=true;say(g,'Breakfast served')}
    else if(site.id==='hospital')say(g,g.life.admissions?(a.patient?'Treatment in progress':'Patient stable'):'No recent admissions');
    else say(g,save.lastTrafficFine?save.lastTrafficFine.reason+' · '+save.lastTrafficFine.amount+' cr':'No tickets recorded');
   }
  }
 }
 function room(id){
  const c=document.getElementById('cityRoom')?.getContext('2d');if(!c)return;
  const rect=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h)};
  const g=c.createLinearGradient(0,0,0,210);g.addColorStop(0,'#243058');g.addColorStop(1,'#556b90');
  rect(0,0,560,210,g);rect(0,144,560,66,'#182039');
  for(let i=0;i<14;i++)rect(i*45,144,1,66,'#2b3651');
  rect(32,20,142,103,'#ffc28c');
  for(let i=0;i<8;i++){let h=24+(i*31)%50;rect(34+i*17,123-h,15,h,'#725382');rect(37+i*17,130-h,5,4,'#fff5bf')}
  rect(101,20,5,103,'#1a2542');rect(32,75,142,5,'#1a2542');
  const color=({hospital:'#81e2dc',firehall:'#f16946',precinct:'#6aaffe',diner:'#ffb15c',flat:'#64dfbb',store:'#bc95fa'})[id];
  c.fillStyle=color;c.font='bold 22px system-ui';c.fillText(rooms[id].toUpperCase(),207,44);
  if(id==='flat'||id==='hospital'){
   rect(168,118,260,55,color);rect(173,109,250,22,'#f2e7df');rect(182,91,69,26,'#ffffff');rect(253,105,160,32,color);
   rect(455,73,7,96,'#182039');rect(433,65,50,32,'#ffdf84');
  }else{
   for(let j=0;j<3;j++){rect(408,84+j*23,131,5,'#152339');for(let i=0;i<7;i++)rect(412+17*i,70+j*23,12,14,i%2?color:'#e0e9ee')}
   rect(251,93,64,48,color);rect(265,62,36,38,'#bb7752');rect(262,57,42,15,'#19243a');
   rect(73,141,414,49,'#213052');rect(61,132,438,12,'#ffcc87');rect(73,150,414,4,color);
   rect(146,92,70,40,'#17203a');rect(152,98,58,27,color);
  }
 }
 function toll(g,a){
  const n=a.wait;
  if(a.paid)return a.open>.93?'Officer cleared you · Drive through':'Pass verified · Barrier opening…';
  if(!a.checking)return '';
  const stage=n<5?'Officer approaching':n<Highway.scanStart?(g.windowOpen?'Pass received':'Electronic pass received'):n<Highway.scanEnd?'Scanning pass':n<Highway.radioStart?'Checking registration':n<Highway.radioEnd?'Radio confirmation':n<Highway.returnEnd?'Returning pass':'Authorizing entry';
  return stage+' · '+Math.max(1,Math.ceil(Highway.passSeconds-n-1e-8))+'s · Stay stopped';
 }
 function tick(g,dt){
  const a=state(g);
  a.window+=Math.max(-dt*1.3,Math.min(dt*1.3,Number(!!g.windowOpen)-a.window));
  if(g.life.admissions!==(a.admissions||0)){a.admissions=g.life.admissions;a.patient=18;say(g,'Hospital · Patient receiving treatment')}
  if(a.patient>0&&(a.patient-=dt)<=0)say(g,'Hospital · Patient stabilized');
  if(a.enabled){
  if(held(g)&&!g.patrol.active){g.gas=false;g.cruise=0}
  if(a.hot){g.gas=false;g.cruise=0}
  if(g.temp>=.995&&!a.hot){a.hot=true;say(g,'Overheated · Stop for roadside assistance')}
  if(g.wear>=.98&&!a.flat){a.flat=true;say(g,'Tyre failure · Stop to fit spare')}
  if(g.collisionAt>a.lastImpact){
   a.lastImpact=g.collisionAt;a.bumps=a.bumps.filter(t=>g.t-t<12);a.bumps.push(g.t);
   if(g.cosmeticDamage>=2.5&&!a.flat&&g.motion.impact>.65){a.flat=true;say(g,'Puncture · Fit spare in City services')}
  }
  const lane=g.x-Math.sign(g.x)*392;
  const wrong=g.seated&&Math.abs(g.x)>=375&&Math.abs(g.z)<290&&!Highway.exit(g.z)&&!Highway.crossover(g.z)&&!g.reverse&&g.speed>7&&Math.cos(g.yaw)*Math.sign(lane)<-.78;
  a.wrong=wrong?a.wrong+dt:0;
  if(!g.patrol.active&&g.seated){
   if(a.wrong>2.5){a.wrong=0;g.patrol.beginPursuit(g,'Wrong way')}
   else if(a.bumps.length>=3&&g.t-a.bumps[0]<12){a.bumps=[];g.patrol.beginPursuit(g,'Reckless driving')}
  }
  }
  if(a.fire){
   const v=a.fireUnit;a.fire+=dt;
   const dest=a.fire<23?-40:54;
   const travel=Math.min(Math.abs(dest-v.z),9*dt);
   const z=v.z+Math.sign(dest-v.z)*travel;
   if(travel>0&&Math.hypot(v.x-g.x,z-g.z)>4&&!g.life.cars.some(o=>Math.hypot(o.x-v.x,o.z-z)<4))v.z=z;
   else if(travel>0)a.fire-=dt;
   if(a.fire>=23)v.yaw=0;
   if(a.fire>=23&&v.z>=53.99){a.fire=0;a.fireUnit=null;say(g,'Dispatch · Fire crew back at station')}
  }
  if(!a.enabled&&!g.settings?.traffic22){a.rail=0;return}
  const step=(g.t+6)%48;
  const inside=o=>Math.abs(o.x-106)<6&&Math.abs(o.z-546)<14;
  if(!a.rail&&step>4&&step<9&&!inside(g)&&!g.life.cars.some(inside))a.rail=.001;
  if(a.rail){a.rail+=dt;if(a.rail>=16)a.rail=0}
  if(a.rail&&Math.abs(g.z-546)<14&&Math.abs(g.x-106)<42){
   const dir=Math.sign(106-g.x),inward=dir*Math.sin(g.yaw)*(g.reverse?-1:1);
   if(inward>.2)g.speed=Math.min(g.speed,Math.sqrt(13*Math.max(0,Math.abs(g.x-106)-6)));
  }
  if(a.enabled&&Math.abs(g.x)<10&&Math.abs(g.z-36)<.9&&g.speed>2&&g.t>(a.bumpAt||0)){
   g.suspensionVelocity=Math.min(1.4,g.speed*.08);a.bumpAt=g.t+.8;
   if(g.speed>12)g.speed*=.91;
  }
 }
 // A separate foot patrol keeps the ambulance approach clear.
 function secure(g,u,dt){
  if(!g.cityLife?.enabled||u.phase==='transport'||u.phase==='admit'||u.phase==='unload'){u.sceneOfficer=null;return}
  if(!u.sceneAssigned){
   u.sceneAssigned=true;
   const {x,z}=u.patient;
   for(const axis of [0,1]){
    const across=axis?z:x,line=Math.round(across/84)*84;
    if(Math.abs(across-line)>11)continue;
    for(const side of [1,-1]){
     const curb=line+Math.sign(across-line||1)*11.6;
     const post=axis?{x:x+side*3,z:curb}:{x:curb,z:z+side*3};
     const from=axis?{x:x+side*12,z:curb}:{x:curb,z:z+side*12};
     if([from,post].some(p=>g.solidAt(p.x,p.z,.4,u.lower)||g.life.occupied(p.x,p.z,.4,u.lower)))continue;
     u.sceneOfficer={...from,lower:u.lower,post,scene:{x,z},tint:6,yaw:0,stride:0,traffic:true,plan:0,route:[]};
     say(g,'Dispatch · Keep the ambulance lane clear');g.emit('city-radio');break;
    }
    if(u.sceneOfficer)break;
   }
  }
  const p=u.sceneOfficer;if(!p)return;
  if(!p.idle&&Roadside.walk(g,p,p.post,dt)){
   p.idle=true;p.yaw=Math.atan2(p.scene.x-p.x,p.scene.z-p.z);
   p.witnesses=g.life.people.filter(q=>q.routine?.kind==='observe'&&near(p.scene,q,17)).length;
   say(g,'Scene secured · '+p.witnesses+' witnesses nearby');
  }
  p.radio=p.idle&&u.phase==='care';p.directing=p.idle&&!p.radio;
  g.life.crossing.push(p);
 }
 function limit(g,v){
  const a=g.cityLife;
  if(a?.rail&&v.axis===1&&Math.abs(v.z-546)<14&&(106-v.x)*v.sign>0)
   v.target=Math.min(v.target,Math.sqrt(10*Math.max(0,Math.abs(v.x-106)-7)));
  if(!a?.enabled)return;
  for(const u of g.life.rescues)if(u.sceneOfficer&&near(v,u.sceneOfficer.scene,19))v.target=Math.min(v.target,4);
  if(v.route%13===0&&v.speed<.3&&v.gap<4&&near(g,v,18)&&g.t>a.nextHorn&&!g.patrol.active){
   a.nextHorn=g.t+12;g.emit('city-horn');
  }
  if(v.route%10===2&&!v.service&&!v.highway)v.target=Math.min(v.target,5);
 }
 function tip(g){
  const a=g.cityLife;
  if(!a?.enabled)return '';
  if(held(g))return 'Impounded · Pause → City services';
  if(a.hot||a.flat)return (a.hot?'Overheated':'Flat tyre')+' · Pause → City services';
  if(a.wrong>.6)return 'Wrong way · Return to your lane';
  if(a.rail&&near(g,{x:106,z:546},40))return 'Rail crossing · Stop for train';
  if(a.fire&&near(g,a.fireUnit,35))return 'Fire engine · Keep clear';
  return '';
 }
 return {secure,held,sites,state,tick,toll,receipt,menu,command,room,limit,tip};
})();

;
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

;
// Free Roam only. Store litres per vehicle, project a percentage for legacy HUD/ignition.
globalThis.Fuel=(()=>{
 'use strict';
 const models=[[65,8],[50,14],[72,7],[80,5]],types={van:[75,10],bus:[250,4],ambulance:[90,7],police:[70,10],fire:[200,3],tow:[120,5]};
 const scale=100, litresPerCredit=10, maxSlots=768;
 const spec=v=>types[v.towTruck?'tow':v.ambulance?'ambulance':v.police?'police':v.fireEngine?'fire':v.bodyType]||models[v.car]||models[0];
 const cap=g=>g.tankSpec[0], percent=g=>100*g.tank.l/cap(g);
 const valid=id=>typeof id==='string'&&/^(own:[0-3]|fleet:[01]|[pn]:[0-9:.\-]{1,48}|legacy:[0-3])$/.test(id);
 const owner=g=>'own:'+g.car;
 const book=g=>g.trip.save.fuelBook;
 function record(g,id,v,initial){
  const b=book(g),c=spec(v)[0];
  let r=b.tanks[id];
  if(!r||!Number.isFinite(r.l)||r.l<0||r.l>c){
   let lo=90,hi=100;
   if(id.startsWith('p:'))[lo,hi]=[10,90];
   if(id.startsWith('n:'))[lo,hi]=v.bodyType==='bus'?[30,95]:v.bodyType==='van'?[30,95]:[15,95];
   if(v.police||v.towTruck)[lo,hi]=[60,100];
   if(v.ambulance||v.fireEngine)[lo,hi]=[70,100];
   const pct=Number.isFinite(initial)?Math.max(0,Math.min(100,initial)):lo+Math.random()*(hi-lo);
   r=b.tanks[id]={l:c*pct/100};
  }
  return r;
 }
 function sync(g){
  g.trip.fuel=percent(g);
  g.trip.empty=!!g.settings?.fuel&&g.tank.l<=0;
 }
 function attach(g,id){
  g.fuelId=id;g.tankSpec=spec(g);g.tank=record(g,id,g);
  g.trip.lastDist=g.dist;sync(g);
 }
 function init(g,resume){
  const save=g.trip.save,s=save.trip,old=save.fuelBook;
  const tanks=Object.create(null);
  if(old?.version===1&&old.tanks){
   for(const [id,r] of Object.entries(old.tanks)){
    if(!valid(id)||!Number.isFinite(r?.l))continue;
    tanks[id]={l:r.l};
    if(Number.isFinite(r.bought)&&r.bought>0)tanks[id].bought=r.bought;
   }
  }
  save.fuelBook={version:1,tanks,prepaid:Number.isFinite(old?.prepaid)&&old.prepaid>=0&&old.prepaid<litresPerCredit?old.prepaid:0};
  let id=valid(s?.fuelId)?s.fuelId:null;
  if(!id&&s&&Number.isInteger(s.car)&&s.car>=0&&s.car<4){
   id=(!s.bodyType||s.bodyType==='car')&&save.owned?.includes(s.car)?'own:'+s.car:'legacy:'+s.car;
  }
  if(id&&!tanks[id]&&Number.isFinite(s.fuel))record(g,id,s,s.fuel);
  attach(g,resume&&id?id:owner(g));
  // Stable spawn slots, independent of draw order. Exclude the resumed car from its old slot.
  for(const v of g.life?.parked||[])v.fuelId='p:'+v.x+':'+v.z+':'+v.car;
  for(const v of g.life?.cars||[])v.fuelId='n:'+v.route+':'+v.car;
  for(const group of [g.life?.parked,g.life?.cars]){
   if(!group)continue;
   for(const v of group)if(v.fuelId===g.fuelId)v.fuelId+=':1';
  }
  if(g.settings?.fuel)for(const v of g.life?.parked||[])record(g,v.fuelId,v);
  trim(g);
 }
 function trim(g){
  const tanks=book(g).tanks,ids=Object.keys(tanks);
  if(ids.length<=maxSlots)return;
  const active=new Set([g.fuelId,...(g.life?.cars||[]).map(v=>v.fuelId),...(g.life?.parked||[]).map(v=>v.fuelId)]);
  let n=ids.length;
  for(const id of ids)if(n>maxSlots&&/^[np]:/.test(id)&&!active.has(id)){delete tanks[id];n--}
 }
 function swap(g,old,next){
  old.fuelId=g.fuelId;
  attach(g,next.fuelId);
 }
 function collect(g,id){
  // An owned vehicle brought to the garage cannot also stay parked on the street.
  const parked=g.life?.parked||[],i=parked.findIndex(v=>v.fuelId===id);
  if(i>=0)parked.splice(i,1);
  attach(g,id);
 }
 function upgraded(g){return g.fuelId===owner(g)&&Drive.advanced(g)&&Drive.installed(g,5)}
 function efficiency(g){return g.tankSpec[1]/(upgraded(g)?.85:1)}
 function range(g){return g.tank.l*efficiency(g)*1000/scale}
 function nearest(g){
  let best;
  for(const p of Trips.places){
   if(p.service!=='fuel')continue;
   const path=Trips.route(g,p);
   if(!path.length)continue;
   let m=0;
   for(let i=1;i<path.length;i++)m+=Math.hypot(path[i].x-path[i-1].x,path[i].z-path[i-1].z);
   if(!best||m<best.m)best={p,m};
  }
  return best;
 }
 // Mission vehicles use temporary tanks. A relief supply keeps dispatched units in service.
 function duty(v,type,dt){
  if(!v||v.vehicle===false)return;
  const [capacity,e]=types[type];
  if(!Number.isFinite(v.dutyLitres))v.dutyLitres=capacity*(.72+Math.random()*.28);
  v.dutyLitres-=dt*(Math.abs(v.speed||0)*scale/1000/e+.0003);
  if(v.dutyLitres<capacity*.1)v.dutyLitres=capacity*.85;
 }
 // One temporary roadside visit per vehicle. Never join the pursuit or traffic AI.
 function stranded(g){
  return g.settings.fuel&&g.seated&&g.stopped&&g.tank.l===0;
 }
 function call(g,kind){
  if(!stranded(g)||g.aidCall||!['tow','patrol'].includes(kind))return false;
  g.aidCall={kind,id:g.fuelId,age:0,unit:null};
  g.trip.toast((kind==='tow'?'Tow truck':'Police patrol')+' dispatched · Stay stopped');
  return true;
 }
 function clearSpot(g,v){
  for(const d of [-1.55,0,1.55]){
   const {x,z}=localPoint(v,0,d);
   if(g.solidAt(x,z,1.48,g.lower)||g.life.occupied(x,z,1.48,g.lower)||
    g.patrol.units.some(u=>u.visible&&insideVehicle(u,x,z,1.48,g.lower))||
    g.life.people.some(p=>!p.hidden&&Math.hypot(x-p.x,z-p.z)<1.7))return false;
  }
  return true;
 }
 function assist(g,dt){
  const a=g.aidCall;
  if(!stranded(g)||g.fuelId!==a.id){g.aidCall=null;g.trip.toast('Roadside call cancelled');return}
  a.age+=dt;
  if(a.age>=8){
   g.aidCall=null;
   g.trip.toast(deliver(g,0,true)?'Roadside fuel delivered · 20% free':'Could not save fuel · Try again');
   return;
  }
  if(a.age<3)return;
  if(!a.arrived){
   a.arrived=true;
   const tow=a.kind==='tow';
   for(const offset of [[4,5],[-4,5],[0,9],[4,-5],[-4,-5],[0,-9]]){
    const u={...localPoint(g,...offset),yaw:g.yaw,lower:g.lower,car:tow?8:4,bodyType:tow?'van':'car',towTruck:tow,police:!tow,speed:0,flash:0};
    if(clearSpot(g,u)){a.unit=u;break}
   }
   g.trip.toast((tow?'Tow crew':'Patrol')+' arrived · Adding fuel');
  }
  if(a.unit){
   a.unit.flash=g.settings.reducedMotion?0:Math.floor(a.age*4)%2;
   if((a.check=(a.check||0)-dt)<=0){a.check=.2;if(!clearSpot(g,a.unit))a.unit=null}
  }
 }
 function tick(g,metres,dt){
  if(g.aidCall)assist(g,dt);
  const t=g.trip,r=g.tank;
  if(!g.settings?.fuel){t.empty=false;return}
  if(g.life){
   for(const v of g.life.rescues)duty(v,'ambulance',dt);
   for(const v of g.patrol.units)duty(v,'police',dt);
   duty(g.cityLife?.fireUnit,'fire',dt);
   for(const crew of g.life.trafficPolice?.crews||[])duty(crew.unit,crew.unit?.towTruck?'tow':'police',dt);
  }
  if(!r.l||g.ignition&&g.ignition.state!=='RUNNING'||!g.seated&&g.ignition?.mode==='Classic'){sync(g);return}
  const prev=percent(g),rpm=Math.min(1,(g.tx?.rpm||850)/7500);
  const load=t.job&&t.stage===1?1.08:1;
  const throttle=g.gas||g.throttle;
  const wear=g.world?.wear==='On'?Math.min(1,g.wear||0):0;
  const factor=(throttle?.83:.35)+.25*rpm*rpm+.21*(g.speed/35)**2+
   .12*Math.min(2,Math.max(0,g.motion?.accel||0))+.35*Math.abs(g.motion?.slip||0)+
   .12*wear+(g.settings.rain?.035:0);
  const idle=(.7+3*rpm*rpm)*Math.min(.1,dt)/3600;
  r.l=Math.max(0,r.l-(metres*scale/1000*factor*load/efficiency(g)+idle*(upgraded(g)?.85:1)));
  sync(g);
  const now=t.fuel;
  if(!now)t.toast('Tank empty · Stop for roadside help');
  else if(now<=5&&prev>5)t.toast('Critical fuel · Open GPS for stations');
  else if(now<=10&&prev>10)t.toast('10% fuel remaining · Check GPS');
  else if(now<=20&&prev>20)t.toast('Low fuel · Find a station');
 }
 // Use the existing traffic controller and its breakdown response. No new pathfinding per frame.
 // Reverse breadth-first search on legal grid approaches. No U-turns. Build once,
 // reuse for the lane preview, indicators and real movement.
 let pumpTurns;
 function turnAt(x,z,axis,sign){
  const key=(x,z,a,s)=>((x/84+3)*7+z/84+3)*4+a*2+(s>0?1:0);
  if(!pumpTurns){
   pumpTurns=new Map();
   const queue=[];
   function visit(x,z,a,s,dir){
    const k=key(x,z,a,s);if(pumpTurns.has(k))return;
    pumpTurns.set(k,dir);queue.push([x,z,a,s]);
   }
   function arrivals(x,z,a,s){
    visit(x,z,a,s,0);
    for(const from of [-1,1])visit(x,z,1-a,from,(a?1:-1)*from*s);
   }
   arrivals(252,0,0,1);arrivals(-252,84,0,-1);
   for(let i=0;i<queue.length;i++){
    const [cx,cz,a,s]=queue[i],px=cx-(a?84*s:0),pz=cz-(a?0:84*s);
    if(Signals.valid(px,pz))arrivals(px,pz,a,s);
   }
  }
  return pumpTurns.get(key(x,z,axis,sign));
 }
 function traffic(g,v,dt){
  if(!v.fuelId||!g.tank)return;
  if(!g.settings?.fuel){
   if(v.trafficFault==='fuel')delete v.trafficFault;
   if(v.fuelWait!=null){delete v.fuelWait;v.activitySignal=0}
   v.seekPump=false;v.fuelSide=0;v.fuelLimit=Infinity;return;
  }
  const r=v.fuelTank??=record(g,v.fuelId,v),[c,e]=v.fuelSpec??=spec(v);
  if(v.fuelWait!=null){
   if(v.trafficFault&&v.trafficFault!=='fuel')return;
   if(v.trafficFault==='fuel'&&(v.fuelWait-=dt)>0)return;
   if(v.trafficFault==='fuel')delete v.trafficFault;
   delete v.fuelWait;r.l=c*.2;v.activitySignal=0;
  }
  r.l=Math.max(0,r.l-dt*(v.speed*scale/1000/e+.0002));
  if(!v.service&&!v.flagged&&r.l<c*.16)v.seekPump=true;
  if(r.l>c*.6||v.flagged)v.seekPump=false;
  if(v.fuelSide||r.l<c*.16){
   // Keep signed transit lines intact. Approach the pump on the correct side of the road.
   const z=(52-v.z)*v.sign;
   const lane=!v.axis&&!v.arc&&!v.loop&&!v.highway&&!v.flagged&&!v.service&&!v.policeOffset&&!v.yielding&&Math.abs(v.x-260.5*v.sign)<7;
   if(lane&&z>=-2&&z<22&&r.l<c*.88&&(v.pumpTime||0)<14){
    v.pumpTime=(v.pumpTime||0)+dt;v.fuelSide=4.9;
    v.fuelLimit=Math.sqrt(Math.max(0,z-.4)*6);
    if(v.speed<.3&&Math.abs(z)<2&&v.pull>3)r.l=Math.min(c,r.l+dt*25);
   }else{
    v.fuelSide=0;v.fuelLimit=Infinity;
    if(!lane||z< -2)v.pumpTime=0;
   }
  }
  if(!r.l&&!v.trafficFault&&!v.flagged){
   v.trafficFault='fuel';v.fuelWait=45;v.activitySignal=2;
  }
 }
 function ready(g){
  if(!g.settings.fuel||!g.seated||!g.stopped||Trips.hud(g).service!=='fuel')return 'Stop at a fuel pump';
  if(g.ignition?.mode==='Realistic'){
   if(!['P','N'].includes(g.tx.pos))return 'Select Park or Neutral';
   if(g.ignition.state!=='OFF')return 'Switch off the engine';
  }
  return '';
 }
 // Whole credits are required by the career ledger. Preserve unused fractions as prepaid litres.
 function quote(g,amount=Infinity){
  const b=book(g),credit=b.prepaid||0,price=litresPerCredit;
  const litres=Math.max(0,Math.min(amount,cap(g)-g.tank.l,g.trip.save.money*price+credit));
  const cost=Math.max(0,Math.ceil((litres-credit)/price-1e-10));
  return {litres,cost,change:Math.max(0,credit+cost*price-litres)};
 }
 function deliver(g,amount,reserve=false,free=false,surcharge=0){
  const s=g.trip.save,b=book(g),r=g.tank;
  if(reserve?!stranded(g):!!ready(g))return false;
  const q=reserve||free?{litres:reserve?cap(g)*.2:cap(g)-r.l,cost:0,change:b.prepaid||0}:quote(g,amount);
  if(!Number.isSafeInteger(surcharge)||surcharge<0||reserve&&surcharge||free&&surcharge)return false;
  if(!Number.isFinite(q.litres)||q.litres<=0||q.cost+surcharge>s.money)return false;
  const prev=[s.money,r.l,r.bought,b.prepaid,s.trip];
  s.money-=q.cost+surcharge;b.prepaid=q.change;r.l=Math.min(cap(g),r.l+q.litres);
  if(!reserve&&!free)r.bought=(r.bought||0)+q.litres;
  sync(g);
  if(Trips.snapshot(g)===false){
   [s.money,r.l,r.bought,b.prepaid,s.trip]=prev;sync(g);return false;
  }
  return true;
 }
 return {stranded,call,turnAt,init,swap,collect,traffic,tick,cap,percent,range,efficiency,nearest,quote,ready,deliver,sync,litresPerCredit};
})();
