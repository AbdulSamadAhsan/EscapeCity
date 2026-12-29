/* Escape City Drift — optional petrol station expansion v2.4.26 */
(function initFuelExperience() {
  'use strict';
  const $=s=>document.querySelector(s),clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
  const TYPES={
    petrol:{label:'Regular Petrol',rate:0.1,extra:0},
    premium:{label:'High Octane',rate:0.17,extra:0.07},
    diesel:{label:'Diesel',rate:0.1,extra:0}
  };
  const PAYMENTS={cash:'Cash',card:'Bank card',easypaisa:'Easypaisa',jazzcash:'JazzCash'};
  const SHOP=[
    {id:'water',title:'Bottled water',cost:2,emoji:'💧'},
    {id:'snack',title:'Travel snack',cost:3,emoji:'🥨'},
    {id:'oil',title:'Engine oil bottle',cost:9,emoji:'🛢️'},
    {id:'kit',title:'Travel safety kit',cost:12,emoji:'🧰'}
  ];
  const NOW=()=>performance.now();
  const clone=v=>JSON.parse(JSON.stringify(v));
  function blank(){
    return {version:1,vehicles:{},receipts:[],shop:{},staff:{xp:0,customers:0,earnings:0,streak:0},completed:0};
  }
  const validId=id=>typeof id==='string'&&id.length>0&&id.length<=60&&/^[a-zA-Z0-9.:_-]+$/.test(id);
  function data(save){
    let out=save.fuelStationV1;
    if(!out||out.version!==1||typeof out.vehicles!=='object'||!Array.isArray(out.receipts)||!out.staff||!out.shop){
      out=blank();save.fuelStationV1=out;
    }
    return out;
  }
  function pressure(g,save){
    const record=save?.fuelStationV1?.vehicles?.[g?.fuelId];
    if(!record||!Array.isArray(record.psi)||record.psi.length!==4)return null;
    if(!record.psi.every(p=>Number.isFinite(p)&&p>=0&&p<=45))return null;
    const result=record.psi.map(x=>Math.round(x));
    if(g?.cityLife?.flat)result[3]=0;
    return result;
  }
  let s=null,root=null,ctx=null,canvas=null,tickId=0;
  const state=()=>s&&s.save?data(s.save):null;
  function ensure(){
    if(root)return;
    root=document.createElement('div');
    root.id='ecd-fuel-experience';root.hidden=true;
    root.innerHTML=`
    <main class="ecd-fx-shell" role="dialog" aria-modal="true" aria-label="Interactive fuel station">
      <header class="ecd-fx-header">
        <div><strong>⛽ CITY FUEL &amp; SERVICE</strong><small>Interactive station · Fuel · Tyres · Shop · Attendant career</small></div>
        <div class="ecd-fx-header-actions"><span id="fx-shift">DAY SHIFT</span><button type="button" data-fx="close">← Back to regular pump</button></div>
      </header>
      <div class="ecd-fx-grid">
        <section class="ecd-fx-visual" aria-label="Animated petrol forecourt">
          <div class="ecd-fx-canvas-wrap"><canvas id="fx-station-canvas" width="960" height="390" aria-label="Fuel forecourt with three dispensers, attendant and queued customer cars"></canvas></div>
          <div class="ecd-fx-strip"><span id="fx-clock">City time</span><span id="fx-weather">Clear</span><span id="fx-queues">Pumps available</span></div>
          <div class="ecd-fx-dialogue" id="fx-dialogue" role="status" aria-live="polite">Attendant: Welcome! Please park and select a service.</div>
        </section>
        <section class="ecd-fx-control">
          <nav class="ecd-fx-tabs" aria-label="Fuel station activities">
            <button type="button" data-fx-tab="fuel">⛽ Fuel</button>
            <button type="button" data-fx-tab="tyre">🛞 Vehicle care</button>
            <button type="button" data-fx-tab="shop">🛒 Shop</button>
            <button type="button" data-fx-tab="job">🏅 Work shift</button>
          </nav>
          <div class="ecd-fx-panel" id="fx-panel"></div>
        </section>
      </div>
      <div class="ecd-fx-bottom"><span id="fx-wallet">Wallet 0 cr</span><span id="fx-status" role="status" aria-live="polite">Ready</span><span>Simulated in-game credits only · No real payments</span></div>
    </main>`;
    document.body.append(root);
    canvas=$('#fx-station-canvas');
    ctx=canvas.getContext('2d');
    root.addEventListener('click',event=>{
      const tab=event.target.closest('[data-fx-tab]');
      if(tab){changeTab(tab.dataset.fxTab);return}
      const target=event.target.closest('[data-fx]');
      if(!target)return;
      event.preventDefault();
      command(target.dataset.fx,target.dataset.arg||'');
    });
    root.addEventListener('input',e=>{
      if(!s)return;
      const t=e.target;
      if(t.id==='fx-order-litres'){s.order=Number(t.value);updateQuote()}
      if(t.id==='fx-tyre-target'){s.tyreTarget=Number(t.value)}
      if(t.id==='fx-job-litres')s.jobLitres=Number(t.value);
    });
    root.addEventListener('change',e=>{
      if(!s)return;
      if(e.target.id==='fx-fuel-type'){s.fuelType=e.target.value;updateQuote()}
      if(e.target.id==='fx-payment'){s.payment=e.target.value;updateQuote()}
      if(e.target.id==='fx-job-type')s.jobFuel=e.target.value;
    });
    root.addEventListener('keydown',e=>{
      if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close()}
      if(e.key===' '&&!['INPUT','SELECT','TEXTAREA','BUTTON'].includes(document.activeElement?.tagName))e.stopPropagation();
    },true);
  }
  function carFuel(g){
    if(g?.bodyType==='bus'||g?.bodyType==='van'||g?.bodyType==='truck'||g?.towTruck||g?.fireEngine)return'diesel';
    return'petrol';
  }
  function getPrice(q){
    const typ=TYPES[s.fuelType];
    const extra=s.fuelType==='premium'?Math.max(0,Math.ceil((q.litres||0)*typ.extra-1e-10)):0;
    return{...q,extra,total:q.cost+extra};
  }
  function quoted(){
    const litres=Number(s.order);
    const number=Number.isFinite(litres)&&litres>0?litres:0;
    return getPrice(Fuel.quote(s.g,number));
  }
  function safe(){
    if(!s||!s.g?.roam)return'No Free Roam vehicle';
    if(s.g.fuelId!==s.fuelId)return'Vehicle changed: return to drive';
    const reason=Fuel.ready(s.g);
    return reason||'';
  }
  function eligible(){
    return s.fuelType===carFuel(s.g)||s.fuelType==='premium'&&carFuel(s.g)==='petrol';
  }
  function status(text,warning=false){
    if(!root)return;
    const x=$('#fx-status');
    if(x){x.textContent=text;x.classList.toggle('warn',!!warning)}
  }
  function say(text){const el=$('#fx-dialogue');if(el)el.textContent=text}
  function money(){const el=$('#fx-wallet');if(s&&el)el.textContent='Wallet · '+new Intl.NumberFormat('en-US').format(s.save.money)+' cr'}
  function logReceipt(kind,text,amount,extra={}){
    const rec={id:Date.now()+'-'+Math.floor(Math.random()*1e6),kind,text,amount,at:Date.now(),...extra};
    const store=state();store.receipts.unshift(rec);store.receipts=store.receipts.slice(0,25);
    return rec;
  }
  function safeCommit(mutation,credits=0){
    if(!s||!Number.isSafeInteger(credits)||!Number.isSafeInteger(s.save.money)||s.save.money<credits||!Number.isSafeInteger(s.save.money-credits))return false;
    const before=clone(state()),wallet=s.save.money;
    try{
      s.save.money-=credits;
      mutation(state());
      if(!s.client.persist())throw Error('Save unavailable');
      money();return true;
    }catch(error){
      s.save.money=wallet;
      s.save.fuelStationV1=before;
      money();status('Transaction not saved · Try again',true);return false;
    }
  }
  function shift(){
    const hour=Number(s?.g?.cityClock?.hour);
    const h=Number.isFinite(hour)?(hour+24)%24:(s?.g?.settings?.timeOfDay==='night'?21:14);
    const night=h>=18||h<6.5;
    return{hour:h,night,name:night?'Night shift · Hamza':'Day shift · Ayesha'};
  }
  function updateTime(){
    const {hour,night,name}=shift();
    $('#fx-shift').textContent=name.toUpperCase();
    $('#fx-clock').textContent='City clock · '+Math.floor(hour).toString().padStart(2,'0')+':'+Math.floor((hour%1)*60).toString().padStart(2,'0');
    $('#fx-weather').textContent=s.g.settings.rain?'🌧️ Rain · Wet forecourt':night?'🌙 Night lighting':'☀️ Daytime';
    const busy=s.npcs.filter(x=>x.phase==='fuel').length;
    $('#fx-queues').textContent=busy+'/2 customer pumps busy · '+s.npcs.filter(x=>x.phase==='queue').length+' waiting';
  }
  function createNPC(){
    const i=s.seq++,lane=i%2;
    return{id:i,lane,x:-80,y:lane===0?232:306,phase:'approach',fuelTime:0,paint:['#e16e8b','#77bfea','#ecb967','#c9a9ee','#9ad9b9'][i%5]};
  }
  function advanceNPC(dt){
    s.spawn-=dt;
    if(s.spawn<=0&&s.npcs.length<6){
      s.npcs.push(createNPC());s.spawn=3.8+(s.seq%3)*.6;
    }
    for(const car of s.npcs){
      const target=car.lane===0?500:750;
      const occupied=s.npcs.some(v=>v!==car&&v.lane===car.lane&&v.phase==='fuel');
      if(car.phase==='approach'||car.phase==='queue'){
        const queueAt=car.lane===0?255:510;
        const ahead=s.npcs.some(v=>v!==car&&v.lane===car.lane&&v.id<car.id&&v.phase!=='exit'&&v.x<target+120);
        const dest=occupied||ahead?queueAt:target;
        if(dest<=car.x+2&&dest!==target){car.phase='queue'}
        else{
          const allowed=s.npcs.some(v=>v!==car&&v.lane===car.lane&&v.x>car.x&&v.x<car.x+115&&v.phase!=='exit')?car.x:dest;
          car.x=Math.min(allowed,car.x+dt*85);
          if(car.x>=target-2&&!occupied){car.phase='fuel';car.fuelTime=5+(car.id%3)}
          else if(car.x>=queueAt-2&&occupied)car.phase='queue';
        }
      }else if(car.phase==='fuel'){
        car.fuelTime-=dt;if(car.fuelTime<=0)car.phase='exit';
      }else if(car.phase==='exit')car.x+=dt*125;
    }
    s.npcs=s.npcs.filter(v=>v.x<1080);
  }
  function vehicleAt(x,y,color,scale=1){
    ctx.save();ctx.translate(x,y);ctx.scale(scale,scale);
    ctx.fillStyle='#121e30';ctx.fillRect(-40,-20,80,40);
    ctx.fillStyle=color;ctx.fillRect(-36,-17,72,34);
    ctx.fillStyle='#123449';ctx.fillRect(-6,-15,25,30);
    ctx.fillStyle='#dfefff';ctx.fillRect(27,-15,6,8);ctx.fillRect(27,7,6,8);
    ctx.fillStyle='#161623';for(const xx of [-28,24])for(const yy of [-20,16])ctx.fillRect(xx-9,yy,17,5);
    ctx.restore();
  }
  function paint(){
    if(!ctx||!s)return;
    const {night}=shift(),w=960,h=390;
    ctx.clearRect(0,0,w,h);
    const sky=ctx.createLinearGradient(0,0,0,h);
    sky.addColorStop(0,night?'#101a3f':'#447c9d');sky.addColorStop(1,night?'#46516c':'#b0d6cc');
    ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
    for(let x=0;x<w;x+=130){
      ctx.fillStyle=night?'#18243c':'#6b8392';
      ctx.fillRect(x,80+(x%3)*18,100,100);
      if(night){
        ctx.fillStyle='#e7c878';for(let n=0;n<3;n++)ctx.fillRect(x+13+n*29,103+(x%3)*18,12,12);
      }
    }
    ctx.fillStyle='#293c4b';ctx.fillRect(0,184,w,206);
    ctx.fillStyle='#465a67';ctx.fillRect(0,205,w,146);
    ctx.strokeStyle='#dcd38d';ctx.lineWidth=4;ctx.setLineDash([27,23]);for(const y of [230,310]){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(w,y);ctx.stroke()}ctx.setLineDash([]);
    ctx.fillStyle=night?'#e3c677':'#df3947';ctx.fillRect(70,33,817,37);
    ctx.fillStyle='#fff1c0';ctx.font='bold 22px system-ui';ctx.fillText('CITY FUEL • SERVICE • 24 HOURS',100,59);
    ctx.fillStyle='#243445';for(const x of [105,390,635,855])ctx.fillRect(x,70,19,142);
    for(const [i,x] of [205,480,730].entries()){
      ctx.fillStyle=night?'#ffdc77':'#bceef1';ctx.fillRect(x-24,148,55,76);
      ctx.fillStyle='#213142';ctx.fillRect(x-17,157,42,37);
      ctx.fillStyle='#a4ffda';ctx.font='bold 12px monospace';ctx.fillText(i===0&&s.phase==='filling'?s.filled.toFixed(1)+' L':'00.00',x-13,181);
      ctx.strokeStyle='#1c1f33';ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(x+26,185);ctx.bezierCurveTo(x+68,210,x+35,247,x+45,256);ctx.stroke();
    }
    ctx.fillStyle='#f3d39d';ctx.fillRect(38,85,139,90);
    ctx.fillStyle='#293849';ctx.fillRect(47,100,122,63);
    ctx.fillStyle='#f7efca';ctx.font='bold 15px system-ui';ctx.fillText('PAY · SHOP',51,125);
    ctx.font='12px system-ui';ctx.fillText(night?'OPEN · NIGHT SHIFT':'OPEN · DAY SHIFT',51,148);
    // The player stays on the dedicated pump; NPCs occupy isolated lanes.
    vehicleAt(297,145,'#f16c6c',1.1);
    ctx.fillStyle='#b3b7c7';ctx.beginPath();ctx.arc(215,136,10,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#0fcfa3';ctx.fillRect(209,146,14,25);
    ctx.strokeStyle='#152138';ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(215,170);ctx.lineTo(205,184);ctx.moveTo(215,170);ctx.lineTo(228,183);ctx.stroke();
    if(s.attached||s.phase==='filling'||s.phase==='receipt'){
      ctx.strokeStyle='#0f2031';ctx.lineWidth=6;ctx.beginPath();ctx.moveTo(230,182);ctx.bezierCurveTo(252,123,272,188,271,147);ctx.stroke();
      ctx.fillStyle='#efce70';ctx.fillRect(267,132,10,14);
    }
    for(const car of s.npcs)vehicleAt(car.x,car.y,car.paint,.9);
    if(night){ctx.fillStyle='#ffe6a022';for(const x of [205,480,730]){ctx.beginPath();ctx.ellipse(x,240,76,28,0,0,Math.PI*2);ctx.fill()}}
    if(s.g.settings.rain&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches){
      ctx.strokeStyle='#c5eafd77';ctx.lineWidth=1;
      for(let i=0;i<70;i++){
        const x=(i*67+(s.elapsed*180))%980,yy=(i*41+(s.elapsed*300))%370;
        ctx.beginPath();ctx.moveTo(x,yy);ctx.lineTo(x-8,yy+16);ctx.stroke();
      }
    }
    ctx.font='bold 14px system-ui';ctx.fillStyle='#e8fbff';ctx.fillText('PLAYER BAY',263,101);
    ctx.fillText('NPC QUEUE',580,355);
  }
  function frame(now){
    tickId=0;if(!s)return;
    const dt=clamp((now-s.last)/1000,0,.07);s.last=now;
    if(!document.hidden){
      s.elapsed+=dt;advanceNPC(dt);
      if(s.phase==='filling'){
        if(s.g.fuelId!==s.fuelId||safe()){
          s.phase='attached';s.filled=0;
          status('Refuelling stopped: vehicle safety status changed',true);
        }else{
          s.filled=Math.min(s.plan.litres,s.filled+dt*12);
          live();
          if(s.filled>=s.plan.litres-.001)settle();
        }
      }
      if(s.phase==='job-running'){
        s.jobElapsed+=dt;
        if(s.jobElapsed>=3.2)finishJob();
        else live();
      }
      paint();
      if(s.elapsed-s.lastInfo>=.6){s.lastInfo=s.elapsed;money();updateTime()}
    }
    tickId=requestAnimationFrame(frame);
  }
  function open(g,save,client){
    if(!g?.roam||!g.tank||!save||typeof client?.persist!=='function'||typeof client?.onClose!=='function')return false;
    if(!['fuel','recover'].includes(Trips.hud(g).service))return false;
    ensure();
    if(s)close(true);
    const db=data(save);
    s={g,save,client,fuelId:g.fuelId,tab:'fuel',fuelType:carFuel(g),payment:'cash',order:5,
      tyreTarget:32,phase:'idle',attached:false,filled:0,plan:null,last:NOW(),elapsed:0,lastInfo:-1,
      npcs:[],spawn:.2,seq:0,jobFuel:'petrol',jobLitres:12,job:null,jobRequest:null,jobSerial:0,jobElapsed:0};
    root.hidden=false;document.body.classList.add('ecd-fuel-experience-open');
    render();money();updateTime();paint();
    say(shift().name+': Welcome to City Fuel! Select fuel, tyre service, shop or an attendant shift.');
    status('Regular quick refuelling remains available when you leave this panel.');
    cancelAnimationFrame(tickId);tickId=requestAnimationFrame(frame);
    root.querySelector('[data-fx="close"]')?.focus({preventScroll:true});
    return true;
  }
  function close(silent=false){
    if(!s)return;
    if(s.phase==='filling'||s.phase==='job-running'){
      if(!silent){status('Complete or stop the current service before leaving.',true);return}
    }
    const callback=s.client.onClose;
    s=null;cancelAnimationFrame(tickId);tickId=0;
    root.hidden=true;document.body.classList.remove('ecd-fuel-experience-open');
    if(!silent)callback();
  }
  function changeTab(tab){
    if(!s||!['fuel','tyre','shop','job'].includes(tab))return;
    if(s.phase==='filling'||s.phase==='job-running'){status('Complete the current activity first.',true);return}
    s.tab=tab;render();
  }
  function noticeSafety(){
    const reason=safe();
    const realistic=s.g.ignition?.mode==='Realistic';
    const rule=realistic?'Engine must be off · Park or Neutral':'Classic ignition · Fully stopped in pump bay';
    return'<p class="fx-safety">'+(reason?'⚠ '+reason:'✓ Vehicle positioned safely')+' · '+rule+'</p>';
  }
  function selectFuel(){
    const types=Object.entries(TYPES).map(([id,value])=>'<option value="'+id+'"'+(s.fuelType===id?' selected':'')+'>'+value.label+'</option>').join('');
    const payments=Object.entries(PAYMENTS).map(([id,value])=>'<option value="'+id+'"'+(s.payment===id?' selected':'')+'>'+value+' (in-game credits)</option>').join('');
    return'<h2>Interactive refuelling</h2>'+noticeSafety()+
      '<div class="fx-fields"><label>Fuel grade<select id="fx-fuel-type">'+types+'</select></label>'+
      '<label>Litres<input id="fx-order-litres" type="number" inputmode="decimal" min="0.1" max="250" step="0.5" value="'+s.order+'"></label>'+
      '<label>Payment method<select id="fx-payment">'+payments+'</select></label></div>'+
      '<div class="fx-meter"><div><small>Dispenser litres</small><strong id="fx-litres">0.00 L</strong></div><div><small>Total cost</small><strong id="fx-credits">0 cr</strong></div></div>'+
      '<div class="fx-progress"><div id="fx-fill"></div></div>'+
      '<div class="fx-quote" id="fx-quote"></div>'+
      '<div class="fx-buttons">'+
      '<button type="button" data-fx="full">Select affordable full tank</button>'+
      '<button type="button" data-fx="nozzle">'+(s.attached?'Detach nozzle':'Open cap & attach nozzle')+'</button>'+
      '<button type="button" data-fx="fill" class="fx-primary">Start dispenser</button>'+
      '<button type="button" data-fx="stop">Stop & pay</button></div>'+
      '<p class="fx-mini">Meter resets before each transaction. The nozzle must be connected to the correct vehicle fuel type. Automatic cut-off prevents overflow.</p>'+
      (s.receiptHtml||'')+renderReceipts('fuel');
  }
  function vehicleService(){
    const tyre=pressure(s.g,s.save);
    const current=tyre||[29,30,29,30];
    const gauge=s.client.instruments?.();
    const dust=gauge?.record?.dirt??0;
    const wear=Number.isFinite(dust)?Math.round(dust*100):0;
    return '<h2>Tyres & vehicle care</h2>'+noticeSafety()+
      '<p>Tyre pressure (PSI): '+current.join(' / ')+' · dashboard warning integration '+(s.save.settings?.dashboard?'enabled':'available when dashboard is enabled')+'.</p>'+
      '<label>Target tyre pressure · 28–38 PSI <input id="fx-tyre-target" type="number" min="28" max="38" step="1" value="'+s.tyreTarget+'"></label>'+
      '<div class="fx-buttons"><button type="button" data-fx="tyre" class="fx-primary">Check and inflate tyres · Free</button>'+
      '<button type="button" data-fx="windscreen">Clean windscreen · Free</button>'+
      '<button type="button" data-fx="wash">Wash vehicle · Free</button></div>'+
      '<p class="fx-mini">Vehicle dirt '+wear+'% · Tyre inflation updates the optional dashboard PSI/warnings; washing clears recorded dirt. Existing vehicle physics and controls are unchanged.</p>'+
      renderReceipts('service');
  }
  function shopPanel(){
    const cards=SHOP.map(item=>'<div class="fx-shop-card"><b>'+item.emoji+' '+item.title+'</b><small>'+item.cost+' cr · Owned '+(state().shop[item.id]||0)+'</small><button type="button" data-fx="buy" data-arg="'+item.id+'">Buy</button></div>').join('');
    return '<h2>24-hour convenience store</h2><p>Pick up travel supplies without leaving Free Roam. Items are kept in your station purchase history.</p>'+
      '<div class="fx-shop">'+cards+'</div><p class="fx-mini">Checkout uses only your existing in-game wallet. No external payments are processed.</p>'+renderReceipts('shop');
  }
  function jobName(){
    if(s.job)return s.job;
    if(s.jobRequest)return s.jobRequest;
    const id=(state().staff.customers||0)+s.jobSerial;
    s.jobRequest={vehicle:id%3===0?'Taxi':id%3===1?'Van':'Car',fuel:id%3===1?'diesel':id%2===0?'premium':'petrol',
      litres:[7,10,13,15,20][id%5],name:['Hamza','Ali','Sara','Ayesha','Danish'][id%5]};
    return s.jobRequest;
  }
  function jobPanel(){
    const c=state().staff;
    const job=jobName();
    const type=Object.entries(TYPES).map(([id,v])=>'<option value="'+id+'"'+(id===s.jobFuel?' selected':'')+'>'+v.label+'</option>').join('');
    return'<h2>Petrol attendant career</h2><p>Serve queued AI customers correctly. Each completed order earns 6 in-game credits and 24 station XP.</p>'+
      '<div class="fx-career"><b>Station '+(c.xp>=300?'Supervisor':c.xp>=120?'Senior':'Trainee')+'</b><span>'+c.customers+' customers · '+c.xp+' XP · '+c.earnings+' cr earned</span></div>'+
      '<p class="fx-order"><b>'+job.name+' ('+job.vehicle+')</b>: “Please fill '+job.litres+' litres of '+TYPES[job.fuel].label+'.”</p>'+
      '<div class="fx-fields"><label>Customer fuel grade<select id="fx-job-type">'+type+'</select></label>'+
      '<label>Litres<input id="fx-job-litres" type="number" min="1" max="100" step="1" value="'+s.jobLitres+'"></label></div>'+
      '<div class="fx-buttons"><button type="button" data-fx="job-start" class="fx-primary">Dispense customer order</button></div>'+
      '<div class="fx-progress"><div id="fx-job-progress"></div></div>'+
      '<p class="fx-mini">Customer requests are local NPC simulations. Careers do not modify police AI, GPS routing or existing driving jobs.</p>'+renderReceipts('job');
  }
  function renderReceipts(kind){
    const a=state().receipts.filter(r=>kind==='fuel'?r.kind==='fuel':kind==='service'?r.kind==='service':kind==='shop'?r.kind==='shop':r.kind==='job').slice(0,3);
    if(!a.length)return'';
    const html=a.map(r=>'<div class="fx-receipt-row"><span>'+new Date(r.at).toLocaleString('en-PK')+' · '+String(r.text).replace(/[&<>]/g,'')+'</span><b>'+(r.amount<0?'+':'')+Math.abs(r.amount)+' cr</b></div>').join('');
    return'<details class="fx-receipt-list"><summary>Recent '+kind+' receipts</summary>'+html+'<button type="button" data-fx="print">Print station receipt</button></details>';
  }
  function render(){
    if(!s)return;
    root.querySelectorAll('[data-fx-tab]').forEach(btn=>btn.setAttribute('aria-current',String(btn.dataset.fxTab===s.tab)));
    const content={fuel:selectFuel,tyre:vehicleService,shop:shopPanel,job:jobPanel}[s.tab]();
    $('#fx-panel').innerHTML=content;
    money();if(s.tab==='fuel')updateQuote();if(s.tab==='job')live();
  }
  function updateQuote(){
    if(!s||s.tab!=='fuel')return;
    const q=quoted(),reason=safe();
    const mismatch=!eligible(),valid=q.litres>0&&!mismatch&&!reason&&q.total<=s.save.money&&Number.isFinite(s.order)&&s.order>0;
    const text=(mismatch?'⚠ Wrong fuel: '+(carFuel(s.g)==='diesel'?'diesel required':'petrol or high-octane required')+'. ':'')+
      (reason?reason+'. ':'')+
      q.litres.toFixed(2)+' L · Price '+TYPES[s.fuelType].rate.toFixed(2)+' cr/L · Base '+q.cost+' cr'+
      (q.extra?' · Grade surcharge '+q.extra+' cr':'')+' · Total '+q.total+' cr'+
      (q.total>s.save.money?' · Insufficient credits':'')+' · Available '+s.save.money+' cr';
    const x=$('#fx-quote');if(x)x.textContent=text;
    const start=$('[data-fx="fill"]');if(start)start.disabled=!valid||!s.attached||s.phase==='filling';
    const nozzle=$('[data-fx="nozzle"]');if(nozzle)nozzle.disabled=s.phase==='filling';
    live();
  }
  function live(){
    if(!s)return;
    const litre=$('#fx-litres'),cost=$('#fx-credits'),bar=$('#fx-fill');
    if(litre)litre.textContent=s.filled.toFixed(2)+' L';
    if(cost){
      const q=Fuel.quote(s.g,s.filled);
      cost.textContent=getPrice(q).total+' cr';
    }
    if(bar)bar.style.width=(s.plan?clamp(s.filled/Math.max(.01,s.plan.litres),0,1)*100:0).toFixed(1)+'%';
    const jobbar=$('#fx-job-progress');
    if(jobbar)jobbar.style.width=(s.phase==='job-running'?clamp(s.jobElapsed/3.2,0,1)*100:0)+'%';
  }
  function settle(){
    if(!s||s.phase!=='filling')return;
    const l=Math.min(s.filled,s.plan.litres);
    s.phase='attached';
    if(l<=.01){status('Nothing dispensed');render();return}
    const q=getPrice(Fuel.quote(s.g,l));
    if(q.total>s.save.money||safe()||!eligible()){
      status('Could not finish the transaction · Check fuel and safety',true);render();return;
    }
    const payment=s.payment,kind=s.fuelType;
    const ok=Fuel.deliver(s.g,q.litres,false,false,q.extra);
    if(!ok){status('No charge · Payment failed or storage unavailable',true);render();return}
    s.filled=q.litres;s.attached=false;s.plan=null;s.phase='receipt';
    const text='Paid via '+PAYMENTS[payment]+' · '+q.litres.toFixed(2)+' L '+TYPES[kind].label;
    logReceipt('fuel',text,q.total,{litres:q.litres,grade:kind,payment});
    state().completed++;s.client.persist();
    s.receiptHtml='<div class="fx-new-receipt"><b>✓ Fuel receipt</b><p>'+text+'</p><strong>Charged '+q.total+' credits · Remaining '+s.save.money+' cr</strong></div>';
    status('Payment completed · Tank '+Math.round(Fuel.percent(s.g))+'% full');
    say(shift().name+': Thank you! Your fuel receipt is ready. Please drive safely.');
    render();
  }
  function service(kind){
    if(safe()){status('Park safely at the station first.',true);return}
    const g=s.g,current=s.client.instruments?.();
    const id=validId(g.fuelId)?g.fuelId:'own:'+g.car;
    const target=clamp(Math.round(s.tyreTarget),28,38);
    const ok=safeCommit(st=>{
      const v=st.vehicles[id]??={psi:[29,30,29,30],cleaned:0,checks:0};
      if(kind==='tyre'){
        v.psi=[target,target,target+1,target+1];v.checks=(v.checks||0)+1;
        if(current?.record){current.record.serviced=current.record.odo;current.record.next=current.record.odo+10000}
      }else if(kind==='wash'){
        if(current?.record)current.record.dirt=0;
        v.cleaned=(v.cleaned||0)+1;
      }else if(kind==='windscreen'){
        v.windshield=Date.now();
        if(current?.record)current.record.dirt=Math.max(0,current.record.dirt-.15);
      }
      logReceipt('service',kind==='tyre'?'Tyres inflated to '+target+' PSI':kind==='wash'?'Body wash':'Windscreen cleaned',0);
    });
    if(ok){
      status(kind==='tyre'?'Pressure adjusted · Dashboard updated':kind==='wash'?'Vehicle washed':'Windscreen cleaned');
      say('Attendant: '+(kind==='tyre'?'Tyres checked and inflated to recommended pressure.':'Vehicle cleaning complete. No charge.'));
      render();
    }
  }
  function purchase(id){
    const item=SHOP.find(x=>x.id===id);if(!item)return;
    if(safe()){status('Park safely to shop.',true);return}
    const ok=safeCommit(st=>{
      st.shop[item.id]=(st.shop[item.id]||0)+1;
      logReceipt('shop',item.title,item.cost);
    },item.cost);
    if(ok){say('Shop cashier: '+item.title+' purchased. Your receipt is ready.');status(item.title+' · -'+item.cost+' cr');render()}
  }
  function startJob(){
    if(safe()){status('Park and stop the engine before serving other cars.',true);return}
    const j=jobName();
    if(s.jobFuel!==j.fuel||s.jobLitres!==j.litres){
      status('Wrong order! Read the fuel type and exact litres before dispensing.',true);
      say(j.name+': Please check my request: '+j.litres+' L of '+TYPES[j.fuel].label+'.');
      return;
    }
    s.job=j;s.phase='job-running';s.jobElapsed=0;status('Serving '+j.name+' · Pump 2');say('Attendant: Nozzle attached. Dispensing customer order…');live();
    const el=$('[data-fx="job-start"]');if(el)el.disabled=true;
  }
  function finishJob(){
    if(!s||s.phase!=='job-running')return;
    const j=s.job;
    const ok=safeCommit(st=>{
      st.staff.customers++;st.staff.xp+=24;st.staff.earnings+=6;st.staff.streak=(st.staff.streak||0)+1;
      logReceipt('job','Served '+j.name+' · '+j.litres+' L '+TYPES[j.fuel].label,-6);
    },-6);
    s.phase='idle';s.job=null;s.jobElapsed=0;s.jobSerial++;s.jobRequest=null;
    const next=jobName();
    s.jobLitres=next.litres;s.jobFuel=next.fuel;
    status(ok?'Customer served · +6 credits · +24 XP':'Customer payment could not be saved',!ok);
    say(ok?j.name+': Great service, thank you!':'Attendant: Unable to save payment.');
    render();
  }
  function command(name,arg){
    if(!s)return;
    if(name==='close'){close();return}
    if(name==='full'){
      s.order=Math.round(Fuel.quote(s.g).litres*100)/100;
      if(s.order<.01){status('Tank already full or no fuel credits available',true);return}
      const el=$('#fx-order-litres');if(el)el.value=String(s.order);
      updateQuote();return;
    }
    if(name==='nozzle'){
      if(s.phase==='filling')return;
      if(safe()||!eligible()){status(safe()||'Wrong nozzle for this vehicle',true);return}
      s.attached=!s.attached;
      s.phase=s.attached?'attached':'idle';s.filled=0;s.plan=null;s.receiptHtml='';
      say('Attendant: '+(s.attached?'Fuel cap open. Hose connected securely.':'Fuel cap closed. Nozzle returned to dispenser.'));
      render();return;
    }
    if(name==='fill'){
      const q=quoted();
      if(!s.attached||safe()||!eligible()||q.litres<=0||q.total>s.save.money){status('Cannot start · Check nozzle, fuel grade, credits and safety',true);return}
      s.plan=q;s.filled=0;s.phase='filling';status('Dispensing · Meter running · Automatic cut-off enabled');
      say('Attendant: Starting the pump. Please keep the engine off.');render();return;
    }
    if(name==='stop'){if(s.phase==='filling')settle();else status('No fuel is currently dispensing');return}
    if(name==='tyre'||name==='wash'||name==='windscreen'){service(name);return}
    if(name==='buy'){purchase(arg);return}
    if(name==='job-start'){startJob();return}
    if(name==='print'){
      const list=state().receipts;
      if(!list.length){status('No receipt yet',true);return}
      s.receiptHtml='<div class="fx-new-receipt"><b>Most recent receipt</b><p>'+String(list[0].text).replace(/[&<>]/g,'')+'</p><strong>'+Math.abs(list[0].amount)+' credits</strong></div>';
      render();window.print();return;
    }
  }
  globalThis.FuelExperience=Object.freeze({
    open,close,pressure,version:'2.4.26',
    testing:Object.freeze({
      state:()=>s?{active:true,tab:s.tab,phase:s.phase,npc:s.npcs.length,fuelType:s.fuelType,pumped:s.filled,job:s.job?.name||null}: {active:false},
      chooseTab:changeTab,chooseFuel:kind=>{if(s&&TYPES[kind]){s.fuelType=kind;render()}},
      chooseLitres:num=>{if(s){s.order=num;render()}},
      attach:()=>command('nozzle'),start:()=>command('fill'),stop:()=>command('stop'),
      step:seconds=>{if(s){for(let t=0;t<seconds;t+=.05){advanceNPC(.05);if(s.phase==='filling'){s.filled=Math.min(s.plan.litres,s.filled+.6);if(s.filled>=s.plan.litres-.001)settle()}else if(s.phase==='job-running'){s.jobElapsed+=.05;if(s.jobElapsed>=3.2)finishJob()}}paint()}},
      services:service,purchase,job:()=>{if(s){s.jobFuel=jobName().fuel;s.jobLitres=jobName().litres;startJob()}},
      balance:()=>s?.save.money??null,
      receipts:()=>s?clone(state().receipts):[]
    })
  });
})();
