'use strict';
(()=>{
const $=sel=>document.querySelector(sel),all=sel=>Array.from(document.querySelectorAll(sel));
const home=$('#home'),race=$('#race'),panel=$('#panel'),overlay=$('#overlay'),road=$('#street');
const host=cityHost,view=new Stage(road);
// A suspended or unavailable sound device must never halt driving.
let audioFailed=false;
const sound={};
for(const name of ['unlock','mix','scene','play','drive','emergency','environment','levels']){
 sound[name]=(...args)=>{
  if(audioFailed)return;
  try{window.motorSound[name]?.(...args)}
  catch(err){audioFailed=true;console.warn('Audio unavailable',err)}
 };
}
const routes=Chase.routes,cars=Chase.cars,format=new Intl.NumberFormat('en-US').format;
const shapes={
 coin:'<circle cx="16" cy="17" r="14" fill="#ad5309" stroke="#532421" stroke-width="1.4"/><circle cx="16" cy="15" r="13" fill="#ffd01a" stroke="#fff896"/><circle cx="16" cy="15" r="9.7" fill="#f58b06" stroke="#db6805" stroke-width="1"/><path d="M13 8H23L22 12H16L14 18H20L19 22H9Z" fill="#fff48a" stroke="none"/>',
 help:'<path d="M9 11C9 2 24 2 24 11C24 17 16 15 16 21M16 27V26.8" stroke-width="4"/>',
 settings:'<path d="M5 8H27M5 16H27M5 24H27"/><circle cx="11" cy="8" r="3" fill="currentColor"/><circle cx="22" cy="16" r="3" fill="currentColor"/><circle cx="14" cy="24" r="3" fill="currentColor"/>',
 speaker:'<path d="M3 12H8L16 5V27L8 20H3Z" fill="currentColor" stroke-width="1"/><path d="M21 11Q26 16 21 21M25 6Q34 16 25 26"/>',
 off:'<path fill="currentColor" stroke-width="1" d="M3 12H8L16 5V27L8 20H3Z"/><path d="M21 12L29 20M21 20L29 12"/>',
 expand:'<path d="M5 12V5H12M20 5H27V12M27 20V27H20M12 27H5V20"/>',
 shrink:'<path d="M12 4V12H4M20 4V12H28M4 20H12V28M20 28V20H28"/>',
 play:'<path d="M5 3Q5 0 8 2L29 14Q32 16 29 18L8 30Q5 32 5 29Z" fill="currentColor" stroke="none"/>',
 car:'<path fill="currentColor" stroke="none" fill-rule="evenodd" d="M1 15L5 12L8 6Q16 4 24 6L27 12L31 15V26H26V23H6V26H1ZM7 13H25L22 8H10ZM4 16L10 17V19H4ZM28 16L22 17V19H28Z"/>',
 map:'<path d="M3 7L11 4L21 8L29 5V25L21 28L11 24L3 27ZM11 5V24M21 8V28" stroke-width="2.7"/>',
 pause:'<path d="M10 6V26M22 6V26" stroke-width="6"/>',
 arrow:'<path d="M10 5L22 16L10 27" stroke-width="5"/>',
 bolt:'<path d="M17 2L5 19H14L11 31L28 12H18L23 2Z" stroke="none" fill="currentColor"/>',
 close:'<path d="M7 7L25 25M7 25L25 7" stroke-width="4"/>',
 lock:'<rect x="5" y="14" width="22" height="15" fill="currentColor" rx="3"/><path d="M9 14V9A7 7 0 0 1 23 9V14"/>',
 check:'<path d="M4 17L12 25L28 7" stroke-width="4"/>',
 steer:'<circle cx="16" cy="16" r="13"/><path d="M4 14H28M16 15V28M9 14L16 20L23 14"/>',
 heart:'<path d="M12 3H20V12H29V20H20V29H12V20H3V12H12Z" fill="#41edbc" stroke="none"/>',
 endless:'<path d="M16 16C9 4 2 8 2 16S10 28 16 16S30 5 30 16S22 26 16 16Z"/>'
};
const svg=k=>'<svg aria-hidden="true" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="3">'+shapes[k]+'</svg>';
const icon=k=>'<i>'+svg(k)+'</i>';
const btn=(go,text,style='primary',sym='')=>'<button class="'+style+'" data-go="'+go+'"><span>'+(sym?icon(sym):'')+text+'</span></button>';
const tag=n=>'<span class="tag">'+icon('coin')+format(n)+'</span>';
document.body.classList.toggle('touch',matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>0);
all('[data-icon]').forEach(i=>i.innerHTML=svg(i.dataset.icon));
for(let k=0;k<32;k++){
 const el=document.createElement('b');el.style.cssText='left:'+Math.random()*91+'%;top:'+(40+62*Math.random())+'%;animation-delay:-'+Math.random()*7+'s;animation-duration:'+(3+Math.random()*4)+'s';$('#embers').append(el);
}
let save,scene='boot',g=null,level=0,select=0,last=0,acc=0,flash=0,toastTimer,paid=0;
const stick=$('#joystick'),walkKeys=new Set();
let stickId=null,stickX=0,stickY=0;
const walkCodes=['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','KeyA','KeyD','KeyW','KeyS'];
function updateWalk(){
 if(!g)return;
 const down=(a,b)=>Number(walkKeys.has(a)||walkKeys.has(b));
 g.walkX=stickX+down('ArrowRight','KeyD')-down('ArrowLeft','KeyA');
 g.walkY=stickY+down('ArrowDown','KeyS')-down('ArrowUp','KeyW');
}
function moveStick(e){
 const r=stick.getBoundingClientRect(),limit=r.width*.27;
 const x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2;
 const distance=Math.hypot(x,y),scale=distance<limit*.1?0:1/Math.max(limit,distance);
 stickX=x*scale;stickY=y*scale;
 stick.firstElementChild.style.transform='translate('+stickX*limit+'px,'+stickY*limit+'px)';
 updateWalk();
}
function resetStick(){
 stickId=null;stickX=stickY=0;stick.firstElementChild.style.transform='';updateWalk();
}
const pedals=new Map();
let holds=new Map(),swipe=null,cameraSwipe=null,turnAt=0;
let hudTime=0,drawFailures=0,parkedDraw=0;
let settingsReturn='home';
function put(q,s){const el=$(q);if(el.textContent!==String(s))el.textContent=s}
function persist(){
 const ok=host.save(save);
 if(!ok)toast('Progress not saved · Check storage or reload the latest save');
 return ok;
}
function unlock(){sound.unlock()}
let patrolVoice;
function audio(){
 const on=scene!=="reward"&&save&&!save.mute&&!host.muted;
 if(!on)patrolVoice?.pause();sound.mix(on,on);sound.levels(LivingCity.read(save?.settings?.living));
 all('[data-go=audio]').forEach(b=>{
  if(b.classList.contains('square'))b.innerHTML=icon(on?'speaker':'off');
  else b.innerHTML='<span>'+icon(on?'speaker':'off')+(on?'Sound on':'Sound off')+'</span>';
  b.setAttribute('aria-label',on?'Mute sound':'Enable sound');
 });
}
function placeNotice(){
 const el=$('#notice');
 el.style.bottom='';
 if(el.hidden||scene!=='race'||!g?.roam)return;
 const host=el.offsetParent;
 if(!host)return;
 const box=host.getBoundingClientRect();
 const controls=[$('#door'),$('#brake'),$('#gas'),...all('.steer')].map(b=>b.getBoundingClientRect()).filter(r=>r.width&&r.height);
 if(!controls.length)return;
 const y=Math.min(...controls.map(r=>r.top));
 el.style.bottom=Math.ceil((box.bottom-y+10)*host.offsetHeight/box.height)+'px';
}
window.addEventListener('resize',()=>requestAnimationFrame(placeNotice));
function toast(text){
 clearTimeout(toastTimer);put('#notice',text);$('#notice').hidden=false;placeNotice();toastTimer=setTimeout(()=>$('#notice').hidden=true,2200);
}
function dialog(page,title,content,closable=true){
 scene=page;overlay.hidden=false;home.inert=race.inert=true;
 panel.innerHTML=(closable?'<button class="square" data-go="back" aria-label="Close">'+icon('close')+'</button>':'')+
  '<h2 id="heading">'+title+'</h2>'+content;
 panel.scrollTop=0;panel.querySelector('button:enabled')?.focus({preventScroll:true});audio();
}
// Free Roam overlays always freeze simulation and clear held controls.
const slider=$('#slider'),controlPanel=$('#carTools');
let sliderId=null,plannerTab=0,plannerReturn='race';
const defaults={leftHand:false,steerSlider:false,buttonSize:1,sensitivity:1};
const groups=['places','jobs','parking'],labels=['Places','Jobs','Parking'];
function slideTo(n){
 const value=Math.abs(n)<.065?0:Math.max(-1,Math.min(1,n));
 if(g)g.analogSteer=value;
 slider.style.setProperty('--wheel',value);
 slider.setAttribute('aria-valuenow',Math.round(value*100));
}
function moveSlider(e){
 const r=slider.getBoundingClientRect();
 slideTo((e.clientX-r.x-r.width/2)/Math.max(1,r.width/2-21));
}
function foldTools(open){
 controlPanel.hidden=!open;$('#controls').setAttribute('aria-expanded',String(open));
}
function checkpoint(){if(g?.roam&&g.trip)Trips.snapshot(g)}
function chooseDrive(){
 if(!Trips.canResume(save))return start(level,false,true);
 const trip=save.trip,dest=groups.flatMap(key=>Trips[key]).concat(Career.contracts,Career.stops).find(d=>d.id===trip.id);
 dialog('drive','Free Roam','<p>'+icon('map')+(dest?.name||'City drive')+' · '+cars[trip.car].name+'</p>'+
 '<small>Continue from a safe stop with your vehicle and route. Starting fresh replaces this trip.</small>'+
 btn('continue','Continue trip','primary','play')+btn('fresh','New drive','slant','car'));
}
function planner(tab){
 if(!g?.roam)return;
 if(scene!=='planner'){
  plannerReturn=scene;
  stop();checkpoint();
  const active=groups.findIndex(group=>Trips[group].some(d=>d.id===g.trip.id));
  if(active>=0)plannerTab=active;
 }
 if(tab!=null)plannerTab=tab;
 const hint=['Select a destination to follow the cyan route.','Stop at both markers. Earn extra for a clean, on-time drive.','Follow the bay arrows and stop fully inside the lines.'][plannerTab];
 const tabs=labels.map((name,i)=>'<button data-go="tab-'+i+'" aria-pressed="'+(i===plannerTab)+'">'+name+'</button>').join('');
 const catalog=g.world&&plannerTab===0?[...Trips.places,...Career.stops]:Trips[groups[plannerTab]];
 const homeLot=g.world&&plannerTab===0&&Holdings.lots[save.world.career?.home];
 const cards=(homeLot?Career.card('destination-'+homeLot.place,'Home · '+homeLot.name,'Navigate home'):'')+catalog.filter(d=>d.service!=='fuel'||save.settings.fuel).map(d=>{
  const chosen=d.id===g.trip.id;
  return '<button class="setting-choice waypoint" data-go="destination-'+d.id+'" aria-pressed="'+chosen+'"><span><strong>'+d.name+'</strong><small>'+(d.railAccess&&g.railwayHub?.enabled===false?'Lift closed · Enable Railway activities in Railway Hub':d.info)+(save.settings.dashboard&&['fuel','garage'].includes(d.service)?' · Car wash':'')+'</small></span>'+icon(chosen?'check':'arrow')+'</button>';
 }).join('');
 const active=groups.flatMap(key=>Trips[key]).find(d=>d.id===g.trip.id)||g.trip.job||g.trip.goal;
 dialog('planner','City GPS','<div class="choices">'+tabs+'</div><p class="tripHint">'+hint+'</p>'+
 (active?'<div class="itinerary"><span>'+active.name+'</span><button data-go="clearroute">Cancel route</button></div>':'')+
 (plannerTab===0?fuelGPS():'')+cards+btn('back',plannerReturn==='pause'?'Back':'Resume','slant'));
}
let pump=null,receipt='',nextPurchase=0;
function fuelInfo(){
 const r=g.tank;
 return '<p>'+r.l.toFixed(2)+' / '+Fuel.cap(g)+' L · '+Math.ceil(Fuel.percent(g))+'% · '+Fuel.efficiency(g).toFixed(1)+' km/L</p>'+
 '<small>Estimated range '+Math.floor(Fuel.range(g))+' city m · Purchased '+(r.bought||0).toFixed(1)+' L</small>';
}
function fuelGPS(){
 if(!g?.tank||!g.settings.fuel)return '';
 const best=Fuel.nearest(g);
 if(!best)return fuelInfo()+'<p>No mapped route · Free reserve available when empty</p>';
 const note=best.m<=Fuel.range(g)?'within estimated range':'may need emergency reserve';
 return fuelInfo()+'<p>'+best.p.name+' · '+Math.ceil(best.m)+' m · '+note+'</p>'+
 (g.trip.id||g.school||g.eventRun?'':btn('destination-'+best.p.id,'Route to pump','slant','map'));
}
// Optional counter service. The normal pump and instant reserve stay independent.
let visit=null;
function attendantScene(){
 return `<svg id="forecourt" viewBox="0 0 340 138" aria-hidden="true">
 <defs><linearGradient id="dusk" x2="0" y2="1"><stop stop-color="#182044"/><stop offset="1" stop-color="#f78f79"/></linearGradient>
 <linearGradient id="paint19" x2="0" y2="1"><stop stop-color="#ff6458"/><stop offset="1" stop-color="#a92148"/></linearGradient></defs>
 <rect width="340" height="138" fill="url(#dusk)"/><circle cx="280" cy="49" r="24" fill="#ffcc85"/>
 <path fill="#2e294e" d="M0 83V54h32V39h24v16h21V26h22v28h17V40h24v24h30V36h17V24h16v42h33V47h25v23h36V33h19v22h14v28Z"/>
 <path d="M0 83H340V138H0Z" fill="#363956"/><path d="M0 89H340M9 130H327" stroke="#787196" stroke-width="2"/>
 <path d="M0 0H340V14H0Z" fill="#ffb936"/><path stroke="#fff2ba" stroke-width="4" d="M22 16h64m32 0h80m44 0h70"/>
 <path d="M30 16v72" stroke="#32324d" stroke-width="12"/><rect x="10" y="49" width="48" height="61" rx="5" fill="#ff9945"/>
 <rect x="15" y="55" width="38" height="23" rx="3" fill="#151e39"/><text x="34" y="70" text-anchor="middle" font-family="monospace" font-size="11" fill="#70ffe3">FUEL</text>
 <path d="M58 58Q73 59 67 94T54 83" stroke="#111a32" fill="none" stroke-width="4"/>
 <ellipse cx="216" cy="113" rx="116" ry="8" fill="#18172d"/>
 <path fill="url(#paint19)" stroke="#ff9973" d="M104 98L108 76L155 68L184 44Q211 37 248 45L280 70L322 82L327 101L312 106H111Z"/>
 <path fill="#1b2647" d="M166 68L187 48H211V68ZM218 48H245L273 70L218 68Z"/>
 <path id="pane19" d="M218 48H245L273 70L218 68Z" fill="#8ac3de"/>
 <path d="M109 80h19m180 6h14" stroke="#ffe49a" stroke-width="5"/><path stroke="#781935" fill="none" d="M215 69v30h56l4-28M163 71v23"/>
 <path stroke="#ffd6ba" stroke-width="2" d="M225 76h11m-66 0h11"/>
 <rect x="134" y="75" width="13" height="10" rx="3" fill="#9e2338" stroke="#ffaf91"/>
 ${[150,287].map(x=>'<circle cx="'+x+'" cy="102" r="16" fill="#10132b" stroke="#33344b" stroke-width="3"/><circle cx="'+x+'" cy="102" r="9" fill="#989db0" stroke="#e6dcee" stroke-width="2"/><circle cx="'+x+'" cy="102" r="4" fill="#353655"/>').join('')}
 <g id="hose19" display="none"><path d="M56 64Q79 147 118 115Q137 104 129 91" fill="none" stroke="#14172d" stroke-width="5"/><path d="M126 95l6-12 9-3" fill="none" stroke="#57ffbe" stroke-width="5"/></g>
 <g id="worker19" stroke-linecap="round"><ellipse cy="122" rx="15" ry="3" fill="#191729"/>
 <path id="legs19" stroke="#13223d" stroke-width="8" fill="none"/>
 <path fill="#13aca8" d="M-10 68Q0 61 10 68L9 96H-9Z"/><path d="M-8 83H8M-8 88H8" stroke="#fff474" stroke-width="3"/>
 <path id="arms19" fill="none" stroke="#db9161" stroke-width="6"/>
 <circle cy="57" r="10" fill="#e9a778"/><path d="M-10 56Q-10 41 8 49L10 56H-10" fill="#16c4b0"/><path d="M-9 55H14" stroke="#154059" stroke-width="3"/>
 <circle cx="5" cy="59" r="1.3" fill="#142137"/></g></svg>`;
}
function visitStep(phase,html,ms=0){
 const v=visit;v.phase=phase;v.start=performance.now();v.ms=ms;
 const art=$('#forecourt');
 if(!art)dialog('service','Attendant',attendantScene()+'<div id="counter19"></div>',false);
 $('#counter19').innerHTML=html;
 $('#panel').scrollTop=0;
 $('#counter19 button:enabled')?.focus({preventScroll:true});
 visitPose(0);
}
function visitPose(k){
 const v=visit,step=v.phase,still=g.settings.reducedMotion||g.settings.quality==='low';
 const route={approach:[79,205],tank:[205,117],return:[117,205],leave:[205,79]}[step];
 const t=still?1:k*k*(3-2*k),x=route?route[0]+(route[1]-route[0])*t:step==='fill'?117:205;
 const march=route&&!still?Math.sin(k*Math.PI*8)*8:0;
 $('#worker19').setAttribute('transform','translate('+x+' '+(-Math.abs(march)*.2)+')');
 $('#legs19').setAttribute('d','M-5 95L'+(-5+march)+' 119M5 95L'+(5-march)+' 119');
 $('#arms19').setAttribute('d','M-9 72L'+(-13-march)+' 91M9 72L'+(step==='fill'?'19 83':step==='done'?'18 54':route?(13+march)+' 91':'22 72'));
 $('#pane19').style.opacity=g.windowOpen?0:1;
 $('#hose19').setAttribute('display',step==='fill'?'inline':'none');
}
function visitOrder(){
 const paid=Fuel.quote(g).litres>.00001;
 visitStep('order','<p>How much petrol would you like?</p>'+btn('staff-free','Free full tank')+
 (paid?'<small>Paid service · '+save.money+' cr available</small><div class="choices">'+btn('staff-max',Fuel.quote(g).litres<Fuel.cap(g)-g.tank.l?'Max':'Full tank','slant')+btn('staff-l','Litres','slant')+btn('staff-cr','Credits','slant')+'</div>':'')+btn('staff-cancel','Back to pump','plain'));
}
function visitQuote(){
 const v=visit,n=Number($('#quantity19')?.value??1);
 const amount=v.mode==='max'?Infinity:v.mode==='cr'?n*Fuel.litresPerCredit:n;
 const q=Fuel.quote(g,amount);
 v.quantity=q.litres;
 const ok=n>0&&Number.isFinite(n)&&(v.mode!=='cr'||Number.isInteger(n))&&q.litres>0;
 put('#quote19',ok?q.litres.toFixed(2)+' L · '+q.cost+' cr · Balance '+(save.money-q.cost)+' cr':'Enter a positive '+(v.mode==='cr'?'whole credit amount':'litre amount'));
 $('[data-go="staff-confirm"]').disabled=!ok;
}
function staff(cmd){
 if(scene!=='service'||pump||!g?.roam)return;
 if(cmd==='start'&&!visit&&!Fuel.ready(g)&&g.tank.l<Fuel.cap(g)){
  visit={id:g.fuelId};
  visitStep('approach','<p>Attendant approaching your window</p>'+btn('staff-cancel','Cancel','plain'),1600);return;
 }
 const v=visit;if(!v)return;
 if(cmd==='cancel'){
  visit=null;serviceMenu();return;
 }
 if(cmd==='window'&&v.phase==='window'){
  if(!g.windowOpen)CityLife.command(g,'window');
  visitOrder();return;
 }
 if(v.phase==='order'&&['max','l','cr','free'].includes(cmd)){
  v.mode=cmd;
  if(cmd!=='free'){
   visitStep('quote',(cmd==='max'?'<p>Fill to the affordable maximum?</p>':'<p><label>'+(cmd==='l'?'Litres':'Credit limit')+' <input type="number" id="quantity19" min="0" inputmode="decimal" value="'+(cmd==='l'?5:1)+'"></label></p>')+
    '<p id="quote19"></p>'+btn('staff-confirm','Confirm order')+btn('staff-change','Change order','plain'));
   $('#quantity19')?.addEventListener('input',visitQuote);visitQuote();return;
  }
  v.quantity=Fuel.cap(g)-g.tank.l;
 }else if(cmd==='change'&&v.phase==='quote'){visitOrder();return}
 else if(cmd==='finish'&&v.phase==='done'){visitStep('leave','<p>Thank you. Drive safely!</p>',1200);return}
 else if(cmd!=='confirm'||v.phase!=='quote'||$('[data-go="staff-confirm"]').disabled)return;
 visitStep('tank','<p>Walking to the fuel tank</p>'+btn('staff-cancel','Cancel','plain'),1400);
}
function visitFrame(time){
 const v=visit;
 if(scene!=='service'||v.id!==g?.fuelId){visit=null;return}
 if(!v.ms)return;
 if(document.hidden){v.hiddenAt??=time;return}
 if(v.hiddenAt){v.start+=time-v.hiddenAt;v.hiddenAt=0}
 const k=Math.max(0,Math.min(1,(time-v.start)/v.ms));
 visitPose(k);
 if(v.phase==='fill'){
  $('#fill19').value=k;put('#sent19',(v.quantity*k).toFixed(2)+' / '+v.quantity.toFixed(2)+' L');
 }
 if(k<1)return;
 const cancel=btn('staff-cancel','Cancel','plain');
 if(v.phase==='approach'){
  if(g.windowOpen)visitOrder();
  else visitStep('window','<p>Welcome! Please lower your window.</p>'+btn('staff-window','Lower window')+btn('staff-cancel','Back to pump','plain'));
 }else if(v.phase==='tank')visitStep('fill','<progress id="fill19" max="1" value="0"></progress><p id="sent19"></p>'+cancel,Math.max(1600,1000*v.quantity/25));
 else if(v.phase==='fill'){
  const free=v.mode==='free',cost=free?0:Fuel.quote(g,v.quantity).cost;
  v.result=Fuel.deliver(g,v.quantity,false,free)?'Delivered '+v.quantity.toFixed(2)+' L · '+cost+' cr':'Could not complete fill · No charge';
  visitStep('return','<p>Attendant returning to your window</p>',1400);
 }else if(v.phase==='return')visitStep('done','<p>'+v.result+'</p><small>Balance · '+save.money+' cr</small>'+btn('staff-finish','Back to drive'));
 else if(v.phase==='leave'){visit=null;resume();heads()}
}

function pumpMenu(){
 const room=Fuel.cap(g)-g.tank.l,issue=Fuel.ready(g),q=Fuel.quote(g);
 const info=fuelInfo()+'<p>'+room.toFixed(2)+' L space · 1 cr / '+Fuel.litresPerCredit+' L</p><small>'+save.fuelBook.prepaid.toFixed(2)+' prepaid L · Unused fractions carry forward.</small>';
 const msg=receipt;receipt='';
 if(issue||room<.00001)return info+'<p>'+(msg||issue||'Tank full')+'</p>'+(Fuel.stranded(g)?btn('pumpreserve','Free reserve · 20%','slant'):'');
 const free=btn('freefill','Free petrol · Full tank')+btn('staff-start','Call attendant','slant');
 if(q.litres<.00001)return info+free;
 return info+free+'<p>'+(msg||'Paid pump options')+'</p><div class="choices">'+
 btn('order-max',q.litres<room?'Affordable max':'Full tank','slant')+btn('order-l','Litres','slant')+btn('order-cr','Credits','slant')+'</div>';
}
function previewOrder(){
 if(!pump||pump.started)return;
 const input=$('#pumpAmount'),n=input?Number(input.value):Infinity;
 const q=Fuel.quote(g,pump.mode==='cr'?Math.floor(n)*Fuel.litresPerCredit:n);
 pump.amount=q.litres;
 put('#pumpQuote',q.litres.toFixed(2)+' L · '+q.cost+' cr · Balance after '+(save.money-q.cost)+' cr · '+q.change.toFixed(2)+' prepaid L');
 $('[data-go=dispense]').disabled=!(q.litres>0);
}
function order(mode){
 if(scene!=='service'||Fuel.ready(g)||performance.now()<nextPurchase)return;
 pump={id:g.fuelId,mode};
 dialog('service','Fuel station',tag(save.money)+fuelInfo()+
 (mode==='max'?'':'<p><label>'+(mode==='cr'?'Credit limit':'Litres')+' <input style="font:inherit;width:6em" type="number" inputmode="decimal" min="0" id="pumpAmount" value="'+(mode==='cr'?1:5)+'"></label></p>')+
 '<p id="pumpQuote"></p>'+btn('dispense','Start pump')+btn('stopfill','Cancel','slant'),false);
 $('#pumpAmount')?.addEventListener('input',previewOrder);previewOrder();
}
function finishPump(){
 if(!pump)return;
 const p=pump;pump=null;
 if(p.started&&scene==='service'&&p.id===g.fuelId&&p.sent>0){
  const q=Fuel.quote(g,p.sent);
  receipt=Fuel.deliver(g,p.sent)?'Delivered '+q.litres.toFixed(2)+' L · '+q.cost+' cr':'Payment cancelled · Check storage';
  nextPurchase=performance.now()+450;
 }
 if(scene==='service')serviceMenu();
}
function pumpFrame(time){
 if(!pump?.started)return;
 if(scene!=='service'||pump.id!==g.fuelId){pump=null;return}
 if(document.hidden){pump.last=time;return}
 pump.sent=Math.min(pump.amount,pump.sent+Math.min(.1,Math.max(0,(time-pump.last)/1000))*25);
 pump.last=time;
 const q=Fuel.quote(g,pump.sent);
 $('#pumpBar').value=pump.sent;
 put('#meter',pump.sent.toFixed(1)+' / '+pump.amount.toFixed(1)+' L · '+q.cost+' cr');
 if(pump.sent>=pump.amount)finishPump();
}

function serviceMenu(){
 if(!g?.roam)return;
 const h=Trips.hud(g);
 if(!h.service)return;
 if(h.service==='recover'){
  if(scene==='race'){stop();checkpoint()}
  const a=g.aidCall;
  dialog('service','Roadside help','<p>Free emergency petrol · 20% of your tank</p>'+
   (a?'<small>Delivery in '+Math.ceil(8-a.age)+' seconds of driving time</small>'+btn('helpfuel-cancel','Cancel call','slant'):
    btn('helpfuel-tow','Call tow truck')+btn('helpfuel-patrol','Call police patrol','slant')+'<small>Stay in the stopped vehicle for 8 seconds. Both crews bring petrol to you.</small>')+
   btn('helpfuel-now','Use free reserve now','slant')+btn('resume','Back to drive','plain'));return
 }
 if(scene==='race'){stop();checkpoint()}
 const garage=h.service==='garage',colors=['Coral','Mint','Amber','Lilac'];
 const content=garage?
 '<p>'+(g.world&&g.bodyType!=='car'?Fleet.vehicles.find(v=>v.type===g.bodyType)?.name||g.bodyType:cars[g.car].name)+' · '+(g.cosmeticDamage>0?'Bodywork damaged':'Good condition')+'</p>'+
 btn('repair','Repair · 5 cr','slant','settings')+
 '<p>Repaint · 5 cr</p><div class="choices paint">'+Trips.colors.map((hex,i)=>'<button data-go="paint-'+i+'" aria-pressed="'+(g.paint===i)+'"><i style="background:'+hex+'"></i>'+colors[i]+'</button>').join('')+'</div>'+
 '<p>Owned cars</p><div class="choices fleetSelect">'+save.owned.filter(i=>cars[i]).map(i=>'<button data-go="switchcar-'+i+'" aria-pressed="'+(g.car===i&&g.bodyType==='car')+'">'+cars[i].name+'</button>').join('')+'</div>':
 pumpMenu()+btn('fuelreal','Full service · Interactive forecourt','slant');
 dialog('service',garage?'West End Garage':'Fuel station',tag(save.money)+content+(instruments()?btn('care-wash','Car wash · Free','slant')+(garage?btn('care-service','Service & tire check · Free','slant'):''):'')+(garage?Drive.shop(g)+(g.world?Fleet.dealer(g):''):'')+btn('resume','Back to drive','primary','play'));
}
// Avoid invalidating layout and accessibility state on unchanged HUD ticks.
function visibility(el,hidden){if(el.hidden!==!!hidden)el.hidden=!!hidden}
function aria(el,key,value){if(el.getAttribute(key)!==String(value))el.setAttribute(key,String(value))}
function drivingHUD(){
 visibility($('#tripTools'),!g.roam);
 if(!g.roam)return;
 const h=Trips.hud(g),fuel=h.fuel==null?'':h.fuel+'% · '+g.tank.l.toFixed(1)+'/'+Fuel.cap(g)+' L';
 $('#gps small').style.color=h.fuel==null||h.fuel>25?'':h.fuel<=10?'#ff8585':'#ffda69';
 const distance=Number.isFinite(h.distance)?Math.ceil(h.distance):0;
 const passenger=StationEntry.walkingInfo(g);
 put('#gps b',h.name? h.name+' · '+distance+' m':passenger?passenger.here:'GPS · '+g.neighborhood);
 put('#gps small',g.eventRun?Challenge.status(g):g.school?School.hint(g):passenger&&!h.name&&!h.progress?'Parked car · '+passenger.meters+' m':(fuel?fuel+' · ':'')+(h.progress||Drive.status(g)||Math.round(g.dist)+' m'));
 const aids=$('#driveTools');
 visibility(aids,!Drive.advanced(g)||!g.seated||controlPanel.hidden);
 if(!aids.hidden){
  for(const b of aids.querySelectorAll('button'))visibility(b,b.dataset.go!=='aid-cruise'&&g.tx.pos!=='M');
  aria(aids.lastElementChild,'aria-pressed',String(!!g.cruise));
 }
 $('#gps').classList.toggle('routing',!!h.name);
 visibility($('#controls'),!g.seated);
 const orbit=$('#orbitSwitch');
 visibility(orbit,!canOrbit());
 aria(orbit,'aria-pressed',!!g.orbitMode);
 put('#orbitSwitch',g.orbitMode?'360° Camera ON':'360° Camera');
 const walkOrbit=$('#walkOrbitSwitch');
 visibility(walkOrbit,!(g.driver==='out'&&canOrbit()));
 aria(walkOrbit,'aria-pressed',!!g.orbitMode);
 put('#walkOrbitSwitch',g.orbitMode?'360° Look ON':'360° Look');
 if(!g.seated&&!controlPanel.hidden)foldTools(false);
 if(!controlPanel.hidden){
  aria(roamLamp,'aria-pressed',String(!!g.headlights));
 }
 visibility($('#service'),!h.service||!controlPanel.hidden||(!!g.tollGate&&h.service!=='recover'));
 if(h.service)put('#service',({garage:'Visit garage',fuel:'Fuel station',recover:g.aidCall?'Help · '+Math.ceil(8-g.aidCall.age)+'s':'Fuel help'})[h.service]);
 return h;
}
// Optional Free Roam instruments. Odometer data lives alongside the existing save.
const dashButton=$('#dash21'),wipeModes=['Auto','Low','High','Off'];
function instruments(){
 if(!g?.roam||!save.settings.dashboard||!g.tank)return null;
 if(g.cluster?.tank===g.tank)return g.cluster;
 if(!save.meters21||typeof save.meters21!=='object'||Array.isArray(save.meters21))save.meters21={};
 const d=save.meters21;
 // Only the active vehicle's counters are accessed on a simulation step.
 const key=g.fuelId;
 if(!d[key]||!['odo','trip','dirt','next'].every(k=>Number.isFinite(d[key][k]))){
  if(Object.keys(d).length>=128){
   const old=Object.keys(d).find(id=>/^[np]:/.test(id));if(old)delete d[old];
  }
  d[key]={odo:0,trip:0,dirt:0,next:10000};
 }
 const record=d[key];
 return g.cluster={tank:g.tank,record,park:false,temp:74,alarm:0,reminded:false};
}
function meterStep(dt,metres,a=instruments()){
 if(!a)return;
 const r=a.record;
 if(!g.seated){a.park=false;return}
 if(metres>0){
  r.odo+=metres;r.trip+=metres;
  r.dirt=Math.min(1,r.dirt+metres*(g.settings.rain ? .00045 : .00018));
 }
 if(r.odo>=r.next&&!a.reminded){a.reminded=true;toast('Service due · Visit West End Garage')}
 const target=Ignition.powered(g)?86+Math.min(23,g.speed*.35+(g.gas?5:0)):25;
 a.temp+=(target-a.temp)*dt*.06;
 const fuel=g.settings.fuel?g.trip.fuel:100;
 const alarm=fuel<=5?3:fuel<=10?2:fuel<=20?1:0;
 if(alarm>a.alarm&&!save.mute&&!host.muted)sound.play('beep');
 a.alarm=alarm;
 const dark=g.cityClock?g.cityClock.hour>=18||g.cityClock.hour<6.5:false;
 const auto=(!g.world||g.world.clock==='Manual')||dark||!!g.autoLights||g.environment==='tunnel';
 if(a.auto!==auto||a.base!==g.autoLights){g.headlights=g.manualLights??auto;a.auto=auto;a.base=g.autoLights}
}
function gauge(a){
 const r=a.record,wear=Drive.advanced(g)&&g.world.wear==='On';
 const temp=g.cityLife?.hot?125:Math.round(wear?75+(g.temp||0)*50:a.temp);
 const pressure=32-Math.min(10,Math.floor((r.odo-(r.serviced||0))/2000))+Math.min(2,Math.floor(g.speed/16));
 const stationPsi=globalThis.FuelExperience?.pressure(g,save);
 const psi=Array.isArray(stationPsi)?stationPsi:[pressure,pressure,pressure+1,g.cityLife?.flat?0:pressure+1];
 const warning=[a.park&&'BRAKE',temp>=110&&'HOT',g.settings.fuel&&g.trip.fuel<=20&&'FUEL',Math.min(...psi)<28&&'TIRES',r.odo>=r.next&&'SERVICE',g.ignition?.warning&&'BELT'].filter(Boolean);
 return {temp,psi,warning};
}
function clusterHUD(){
 const a=instruments(),show=!!a&&g.seated;
 if(dashButton.hidden===show){dashButton.style.display='';dashButton.hidden=!show;placeDock()}
 if(!show||g.t<a.nextPaint)return;
 a.nextPaint=g.t+.2;
 const {temp,warning}=gauge(a);
 put('#dash21 b',warning[0]||temp+'°C');
 put('#dash21 small',warning.length>1?warning.slice(1).join(' · '):'Trip '+(a.record.trip/1000).toFixed(2));
 dashButton.classList.toggle('alert21',warning.length>0);
}
function dashboard(cmd){
 if(!g?.roam||!['race','pause','dashboard'].includes(scene))return;
 if(scene==='race'){checkpoint();stop()}
 if(cmd==='toggle'){
  save.settings.dashboard=!save.settings.dashboard;
  g.settings.dashboard=save.settings.dashboard;
  g.cluster=null;
  if(!save.settings.dashboard&&g.manualLights==null)g.headlights=g.world?!!g.autoLights:g.settings.timeOfDay==='night';
  persist();
 }
 const a=instruments();
 if(!a){
  dialog('dashboard','Dashboard','<p>Optional Free Roam instruments</p><small>Track mileage and vehicle condition. Use the parking brake, automatic lights and cockpit wipers. Turn on Fuel separately for low-fuel alerts.</small>'+btn('dash-toggle','Enable dashboard')+btn('resume','Resume','slant'));return;
 }
 const r=a.record;
 if(cmd==='park'){
  if(!g.seated||!g.stopped){toast('Stop the car before parking');return}
  a.park=!a.park;if(a.park)g.cruise=0;
 }
 if(cmd==='trip'){r.trip=0;persist();a.nextPaint=0;put('.dash21 .read21 div:nth-child(2) strong','0.00 km');return}
 if(cmd==='wipe'){
  save.settings.wipers= (save.settings.wipers+1)%4;
  g.settings.wipers=save.settings.wipers;persist();
  put('#panel [data-go="dash-wipe"] span','Cockpit wipers · '+wipeModes[save.settings.wipers]);return
 }
 const {temp,psi,warning}=gauge(a);
 if(cmd==='park'){
  a.nextPaint=0;
  put('#panel [data-go="dash-park"] span',a.park?'Release parking brake':'Set parking brake');
  put('.dash21 .tell21',warning.join(' · ')||'No warnings');return;
 }
 const stat=(name,value)=>'<div><small>'+name+'</small><strong>'+value+'</strong></div>';
 const km=m=>(m/1000).toFixed(2)+' km';
 dialog('dashboard','Dashboard','<div class="dash21">'+
 '<div class="tell21">'+(warning.join(' · ')||'No warnings')+'</div>'+
 '<div class="read21">'+stat('Odometer',km(r.odo))+stat('Trip',km(r.trip))+
 stat('Coolant',temp+'°C')+stat('Fuel',g.settings.fuel?Math.ceil(g.trip.fuel)+'%':'Off')+
 stat('Front · L / R',psi.slice(0,2).join(' / ')+' psi')+stat('Rear · L / R',psi.slice(2).join(' / ')+' psi')+
 stat('Next service',r.next<=r.odo?'Due now':km(r.next-r.odo))+stat('Body',Math.round(100-100*r.dirt)+'% clean')+'</div>'+
 '<meter aria-label="Coolant temperature" min="20" max="125" high="109" optimum="85" value="'+temp+'"></meter>'+
 '<small>Simulated tire pressures · '+(g.headlights?'Lights on':'Lights off')+' · Manual control with L or Pause</small></div>'+
 (g.seated&&g.stopped?btn('dash-park',a.park?'Release parking brake':'Set parking brake','slant'):'<small>Stop in the vehicle to set the parking brake.</small>')+
 btn('dash-wipe','Cockpit wipers · '+wipeModes[save.settings.wipers],'slant')+
 btn('resume','Resume','primary','play')+
 (g.seated?btn('lampmenu','Headlights · '+(g.headlights?'On':'Off'),'slant'):'')+
 btn('dash-trip','Reset trip meter','plain')+
 '<small>Open World → Camera → Cockpit for wipers. Wash at West End Garage or an active fuel station. Service every 10 km at the garage. For a flat or overheated engine, use City services.</small>'+
 btn('dash-toggle','Disable dashboard','plain'));
}
function maintain(cmd){
 if(scene!=='service'||!g?.roam||visit||pump)return;
 const a=instruments(),site=Trips.hud(g).service;
 if(!a||!g.stopped||!g.seated||!(site==='garage'||site==='fuel'&&cmd==='wash'))return;
 const r=a.record;
 if(cmd==='wash')r.dirt=0;
 else{r.serviced=r.odo;r.next=r.odo+10000;a.reminded=false}
 if(persist())toast(cmd==='wash'?'Washed · 100% clean':'Service complete · Tires checked');
 serviceMenu()
}

function preferenceRows(s,choice){
 return '<p class="groupLabel">Free Roam</p>'+
 OpenWorld.rows(save,(go,title,detail,...args)=>choice(go,title,go==='world-camera'&&mapCamera(save.world?.camera)?'2D preference only. Each drive starts in 3D. Use Pause to switch.':detail,...args))+
 choice('time','Time · '+(s.timeOfDay==='sunset'?'Sunset':'Night'),'Switch the sky, lighting and automatic headlights.')+
 choice('rain','Light rain · '+(s.rain?'On':'Off'),'Wet roads reduce grip and increase braking distance.',s.rain)+
 choice('districtmode','City realism · '+(s.city23?'On':'Off'),'Shop hours, plaza parking, street sweeping, recycling, detours and fuel boards. Pause near Sunset Plaza to park.',!!s.city23)+
 choice('streetmode','Traffic realism · '+(s.traffic22?'On':'Off'),'Signal timers, crossing lights, rush hours, school zones, diversions and railway gates.',!!s.traffic22)+
 choice('dashsetting','Dashboard · '+(s.dashboard?'On':'Off'),'Free Roam gauges, cockpit wipers, automatic lights, parking brake and vehicle care.',s.dashboard)+
 choice('fuel','Fuel · '+(s.fuel?'On':'Off'),'GPS stations offer free petrol. Call a tow truck or police patrol when empty.',s.fuel)+
 '<p class="groupLabel">Driving controls</p>'+
 (s.useWheel?'':choice('hand','Pedals · '+(s.leftHand?'Left':'Right'),'Swap the sides of the touch controls.'))+
 choice('size','Buttons · '+({0.85:'Compact',1:'Standard',1.2:'Large'})[s.buttonSize],'Change the height of the touch controls.')+
 choice('sensitivity','Steering · '+({0.7:'Gentle',1:'Standard',1.3:'Quick'})[s.sensitivity],'Adjust the response of held steering inputs.')+
 CityWheel.rows(s,choice)+
 btn('resetcontrols','Reset driving controls','plain')+Transmission.rows(s.transmission,choice)+CityIndicators.rows(s.indicators,choice);
}
function updatePreferences(cmd){
 const s=save.settings,cycle=(key,values)=>s[key]=values[(values.indexOf(s[key])+1)%values.length];
 if(cmd==='time')cycle('timeOfDay',['sunset','night']);
 if(cmd==='rain'||cmd==='fuel')s[cmd]=!s[cmd];

 if(cmd==='hand')s.leftHand=!s.leftHand;
 if(cmd==='size')cycle('buttonSize',[.85,1,1.2]);
 if(cmd==='sensitivity')cycle('sensitivity',[.7,1,1.3]);
 if(cmd==='slider'){
  const slider=!s.useWheel&&!s.steerSlider;
  s.useWheel=s.steerSlider;s.steerSlider=slider;
 }
 if(cmd==='resetcontrols')Object.assign(s,defaults,{useWheel:false,rim:CityWheel.read()});
 applySettings();if(cmd==='fuel'&&g?.tank)Fuel.sync(g);persist();preferences(false);
}

const wheelHub=$('#rim'),hubTouches=new Set();
function clear(){
 GearPanel.close();SignalPanel.hide();VehicleRealism.clear();
 if(g?.lamps?.owner!=null)CityIndicators.release(g,g.lamps.owner,true);
 if(g?.tx){g.tx.armed=false;g.rawGas=false;g.tx.inhibit=false}
 CityWheel.reset();hubTouches.clear();
 sliderId=null;slideTo(0);foldTools(false);
 walkKeys.clear();resetStick();
 holds.clear();swipe=null;cameraSwipe=null;pedals.clear();if(g){g.gas=g.stopping=false;g.wheel=0;if(g.world)Drive.cancel(g)}
 all('.held').forEach(b=>b.classList.remove('held'));
}
function hide(){
 overlay.hidden=true;home.inert=race.inert=false;panel.innerHTML='';$('#notice').hidden=true;
}
function bank(){
 if(g){
  const earned=g.coins-paid;
  const withheld=Math.min(earned,save.fineDue||0);
  g.finePaid=(g.finePaid||0)+withheld;
  save.fineDue=(save.fineDue||0)-withheld;
  if(withheld)Precinct.record(save,'Payment',withheld,withheld);
  save.money+=earned-withheld;paid=g.coins;
 }
 persist();
}
function stop(){StationEntry.hide();patrolVoice?.pause();Ignition.suspend(g);VehicleRealism.hide(g,view);host.play(false);clear();sound.scene('silent')}
function carTarget(){
 const n=DriftGoals.next(save,cars);
 if(!n)return '<span class="gold">All four cars unlocked</span>';
 return '<span class="carGoal"><strong>'+n.name+'</strong><span>'+(n.left?n.have+' / '+n.cost+' cr':'Unlock now')+'</span><em><b style="width:'+Math.round(n.have*100/n.cost)+'%"></b></em></span>';
}
function updateHome(){
 const button=$('#payDue'),due=save.fineDue||0,amount=Math.min(save.money,due);
 put('#total',format(save.money).split(',').join(',\u200b'));
 button.hidden=due<=0;
 button.disabled=amount<=0;
 if(due>0){
  put('#payDue span',format(due)+' cr');
  button.setAttribute('aria-label','Pay Due · '+format(amount)+' of '+format(due)+' credits');
  button.title=amount?'Pay '+format(amount)+' credits':'Earn credits to pay this fine';
 }
 const list=DriftGoals.tasks(save),done=list.filter(x=>x.count===x.target).length;
 put('#dailyCount',done===3?'Complete':done+' / 3');
 $('#daily').classList.toggle('done',done===3);
 $('#nextRide').innerHTML=carTarget();$('#nextRide').hidden=false;
}
function goalsPanel(paused=false){
 const list=DriftGoals.tasks(save);
 const rows=list.map(x=>'<div class="task'+(x.count===x.target?' earned':'')+'"><strong>'+x.title+'</strong><b>'+(x.count===x.target?'✓ Paid':'+'+x.credits+' cr')+'</b><em><b style="width:'+100*x.count/x.target+'%"></b></em><span>'+x.count+' / '+x.target+'</span></div>').join('');
 dialog(paused?'racegoals':'daily','Daily challenges',
  '<small class="resetTime">Races &amp; Endless · Resets at 00:00 UTC</small>'+rows+
  '<small>Credits are automatic. Outstanding fines apply first.</small>'+
  '<div class="nextGarage">'+carTarget()+'</div>'+
  (paused?btn('resume','Resume','primary','play'):btn('start','Race now','primary','play')));
}
function menu(){
 if(window.CityCareer?.ready){window.CityCareer.exit();return}
 checkpoint();stop();hide();bank();g=null;scene='home';home.hidden=false;race.hidden=true;
 level=Math.min(routes.length-1,save.cleared);
 updateHome();sound.scene('menu');
}
function help(){
 const touch=document.body.classList.contains("touch");
 const items=[
 ['map','City realism','On by default in Free Roam settings. Park near Sunset Plaza and pause for free surface or B1 parking. Corner Shop opens 08:00–21:00 and Sunset Diner 06:00–23:00. Open World → Time → Cycle advances hours. Watch for blue sweepers, green recycling trucks and the temporary closure southeast of downtown.'],
 ['map','Traffic realism','On by default. Change it in Settings → Free Roam. Look for school markings south of the first north junction and cones one block southeast of downtown. Green crossing lights let pedestrians start walking. Yield until clear. Use GPS for Island Rail Crossing. Rush hours run from 7–9 am and 4–7 pm.'],
 ['map','Open World preview','Enable Open World under Settings → Free Roam. Pause your drive to find Career & school. Follow GPS north across either bridge for Beacon Airfield.'],
 ['heart','Reach the exit before damage fills.','Four hard hits end the race. Light scrapes slow you down. Green repairs reduce damage.'],
 ['steer',touch?'Hold Gas to start.':'Hold ↑ to start.',touch?'Use the arrows to steer. Tap Brake to slow down.':'Steer with ← and →. Hold ↓ to brake.'],
 ['coin','Follow coins to find safe lanes.','Avoid traffic and barriers. Hit blue ramps to jump.'],
 ['bolt',touch?'Tap your power when it lights up.':'Press Space when your power is ready.','Collect lightning to recharge it.'],
 ['map','Free Roam · Explore the city.',touch?'Hold Gas and steer through intersections.':'Hold ↑ and steer with ← or →. Release ↑ to coast.'],
 ['map','Open GPS for places, jobs and parking.',touch?'Tap the map or GPS panel. Stop at the marker to pick up or drop off.':'Press G to set a route. Stop at the marker to pick up or drop off.'],
 ['steer','Turn signals and hazards','Q signals left, X signals right. '+save.settings.indicators.key+' toggles hazards. Tap the active switch again to cancel.'],
 ['car','Vehicle controls',touch?'Tap the headlight button to turn lights on or off. The triangle switches hazards on or off.':'H sounds the horn, L toggles lights and Q or X signals left or right.'],
 ['settings','Visit West End Garage.','Stop inside the marker for repairs, new paint or an owned car. Enable fuel, night or light rain in Settings.'],
 ['steer','Traffic police clear long queues.','Look for a police shield on the map. Stop for the raised hand, then follow the green arrows when the road is clear.'],
 ['heart','Give the ambulance room.','Keep the road and the hospital bay clear while the crew assists a pedestrian.'],
 ['steer','Free Roam · 80 km/h in town, 120 on highways.','Yield at zebra crossings. Drive east or west from Sunset Plaza for the highways. Police respond to red lights, pedestrian collisions and highway speeding above 120 km/h for '+Highway.speedGrace+' seconds.'],
 ['car','Free Roam · On foot during a chase','Officers will follow you. Getting caught costs 25 credits. Any unpaid amount comes from future race earnings.'],
 ['car','Flag down traffic on foot.',touch?'Tap Stop car, then walk to the gold diamond and tap Get in.':'Press F near traffic. Walk beside the car with the gold diamond and press E.'],
 ['map','Drive to Beacon Island.','Head north from Sunset Plaza for Sunset Bridge. Return via Azure Bridge to the east.'],
 ['car','Cyan diamonds mark parked cars.',touch?'Walk beside a door and tap Get in.':'Walk beside a door and press E to drive that car.'],
 ['steer','Transmission · Click the gear display or tap ▴ and drag.','Hold Brake to leave Park. 1–5 select P/R/N/D/M; Shift+4 applies Brake + Drive from stopped Park; Shift+R opens the selector. Letters mode: B/N/J/K. Use Z/C or −/+ to shift.'],
 ['steer','Stop to change gear.',touch?'Tap Reverse, then hold Gas to back up. Stop and tap Drive to go forward.':'Press R to toggle reverse. Hold ↑ to back up in reverse.'],
 ['car','Stop completely to get out.',touch?'Tap Get out. Use the joystick to walk back to the car and tap Get in.':'Press E to exit. Walk with the arrows or WASD, then press E near the car.'],
 ['settings','Make the drive comfortable.','Settings includes Automatic, Battery saver, and High detail quality; optional tire effects and reduced camera motion.'],
 ];
 dialog('help','How to play',items.map(([k,title,desc])=>'<div class="hint">'+icon(k)+'<div>'+title+'<small>'+desc+'</small></div></div>').join('')+btn('start','Play','primary','play'));
}
function applySettings(){
 document.body.classList.toggle('reduced-motion',save.settings.reducedMotion);
 document.body.classList.toggle('effects-off',!save.settings.effects);
 const s=save.settings;
 CityWheel.configure(s,race);GearPanel.configured(s.transmission);
 race.classList.toggle('arcade',s.arcade);
 race.classList.toggle('swap',s.leftHand);race.classList.toggle('sliderMode',s.steerSlider);
 race.style.setProperty('--button-scale',s.buttonSize);
 if(g){if(g.roam){OpenWorld.configure(g,save);if(!driveView&&mapCamera(g.world?.camera))g.world.camera="Auto"}else g.settings=s;g.living=LivingCity.read(s.living);g.steeringSensitivity=s.sensitivity;Transmission.configure(g,s.transmission,sound.play,toast);CityIndicators.configure(g,s.indicators,sound.play);Ignition.configure(g,s.vehicleRealism,sound.play,toast)}
 sound.levels(LivingCity.read(s.living));view.configure?.(save.settings);
}
function preferences(open=true){
 const scroll=open?0:panel.scrollTop;
 if(open)settingsReturn=scene==='pause'?'pause':'home';
 const s=save.settings;
 const quality={auto:'Automatic',low:'Low · Battery saver',medium:'Medium · Balanced',high:'High detail'}[s.quality];
 const choice=(go,title,detail,pressed)=>'<button class="setting-choice" data-go="'+go+'"'+(pressed===undefined?'':' aria-pressed="'+pressed+'"')+'><span><strong>'+title+'</strong><small>'+detail+'</small></span>'+icon(pressed===undefined?'arrow':pressed?'check':'close')+'</button>';
 dialog('settings','Settings','<p class="settings-intro">Your driving, your comfort.</p>'+
 '<a class="setting-choice" style="display:flex;text-decoration:none;color:white" href="https://escape-city-drift.vercel.app/privacy.html" target="_blank" rel="noopener noreferrer"><span><strong>Privacy Policy</strong><small>Game saves, ads and privacy requests · Opens in a new tab</small></span></a>'+
 choice('arcade','Race controls · '+(s.arcade?'Arcade':'Full'),'Arcade hides signals and extra controls during automatic races. Free Roam keeps all controls.',s.arcade)+
 choice('realism','Vehicle realism · '+VehicleRealism.presets[s.vehicleRealism.preset],'Free Roam ignition, seat belts, mirrors and parking sensors.')+
 choice('policemod','Realistic Police Mode · '+(s.policeMode?'On':'Off'),'Free Roam · Park for stops. Adds checkpoints, higher fines, wrong-way, reckless driving, enabled belt violations and refusal after 25s. Pause for police records.',!!s.policeMode)+
 choice('quality','Graphics · '+quality,s.quality==='auto'?'Adjust detail to keep driving smooth.':s.quality==='low'?'Lower resolution and fewer decorative effects.':'Sharper scenery; may use more battery.')+
 choice('effects','Tire effects · '+(s.effects?'On':'Off'),'Smoke, skid marks, and small impact particles.',s.effects)+
 choice('motion','Reduced camera motion · '+(s.reducedMotion?'On':'Off'),'Keep the camera steady and remove impact shake.',s.reducedMotion)+
 preferenceRows(s,choice)+LivingCity.rows(s,choice,save.livingStats)+'<small class="settings-note">Preferences save automatically.</small>'+btn('back','Done','primary','check'));
 panel.scrollTop=scroll;
}
let realTab='',settingsScroll=0;
function realMenu(reset=false){
 const y=reset?0:panel.scrollTop;
 dialog('realism','Vehicle realism',VehicleRealism.rows(save.settings.vehicleRealism,realTab)+btn('back','Done','primary','check'));
 panel.scrollTop=y;
}
let nextShowroom=0;
function garage(){
 const car=cars[select],owned=save.owned.includes(select),using=select===save.car;
 dialog('garage','Garage',tag(save.money)+'<div class="nextGarage">'+carTarget()+'</div>'+'<canvas id="showroom" width="710" height="332"></canvas><h3>'+car.name+'</h3><p><span class="cyan">'+car.power+'</span> · '+car.info+'</p>'+
 '<div class="handling"><span>Acceleration <meter min="10" max="18" value="'+car.handling.acceleration+'"></meter></span><span>Braking <meter min="20" max="32" value="'+car.handling.braking+'"></meter></span><span>Grip <meter min=".8" max="1.2" value="'+car.handling.grip+'"></meter></span></div><small>'+car.handling.character+'</small>'+
 '<div class="fleet">'+cars.map((m,i)=>'<button data-go="model-'+i+'" class="'+(i===select?'select':'')+'" aria-label="'+m.name+'"><canvas width="194" height="135"></canvas>'+(save.car===i?icon('check'):save.owned.includes(i)?'':icon('lock'))+'</button>').join('')+'</div>'+
 (using?btn('start','Play','primary','play'):owned?btn('choose','Drive this car'):btn('choose','Unlock for '+car.cost,'primary','coin')));
 all('.fleet canvas').forEach((el,i)=>carArt(el.getContext('2d'),i,97,115,157,.26,0));
 showroom(0);
}
function showroom(t){
 const el=$('#showroom');if(!el)return;
 const c=el.getContext('2d');c.clearRect(0,0,710,332);
 const color=cars[select].color;
 const grd=c.createRadialGradient(355,176,0,355,176,225);grd.addColorStop(0,color+'55');grd.addColorStop(1,color+'00');
 c.fillStyle=grd;c.fillRect(0,0,710,332);
 c.fillStyle='#090921a8';c.beginPath();c.ellipse(355,293,260,29,0,0,Math.PI*2);c.fill();
 carArt(c,select,355,294,430,.64+.23*Math.sin(t/925),t/1000);
}
function cities(){
 dialog('cities','Cities',routes.map((r,i)=>{
  const lock=i>save.cleared,done=save.best[i]>0;
  return '<button class="route" data-go="route-'+i+'" '+(lock?'disabled':'')+'><canvas width="840" height="156"></canvas><span><strong>0'+(i+1)+' &nbsp; '+r.name+'</strong><small>'+r.km+' km'+(r.final?' · Final':'')+(done?' &nbsp; · &nbsp; Best '+format(save.best[i]):lock?' &nbsp; · &nbsp; Locked':'')+'</small></span>'+icon(lock?'lock':done?'check':'play')+'</button>'
 }).join('')+btn('endless','Endless','slant','endless')+(save.record?'<small>Endless best &nbsp; '+format(save.record)+' pts</small>':''));
 all('.route canvas').forEach((el,i)=>citySky(el.getContext('2d'),i,el.width,el.height,0));
}
function say(text,duration=1.04){
 flash=g.t+duration;put('#callout',text);$('#callout').hidden=false;
}
function citation(data){
 const {amount,reason}=data;
 Precinct.charge(save,data);
 const debit=data.paid+(data.refusalPaid||0);
 persist();
 stop();
 const detail=save.fineDue?format(save.fineDue)+' credits due from future race earnings.':'Paid in full.';
 dialog('citation','Caught on foot','<p>'+reason+(data.refusal?' + refusal':'')+' · '+format(amount+(data.refusal?250:0))+' credit fine</p>'+
  '<div class="stats"><div><small>Paid now</small><b>'+format(debit)+'</b></div><div><small>Balance</small><b>'+format(save.money)+'</b></div></div>'+
  '<p>'+detail+'</p>'+btn('resume','Continue','primary','play')+btn('back','Main menu','plain'),false);
}
function event(type,data){
 window.CityCareer?.event(type,data);
 if(type==='crash'||type==='bump')CityIndicators.impact(g,data?.strength||0);
 if(type==='traffic-control'){toast(data);return}
 if(type==='traffic-whistle'){sound.play('trafficWhistle');return}
 if(type==='patrol-voice'){
  if(!save.mute&&!host.muted&&!document.hidden&&typeof Audio==='function')try{
   patrolVoice??=new Audio('../dispatch.mp3');patrolVoice.volume=.55*(g.living?.effectsVolume??100)/100;
   patrolVoice.currentTime=0;patrolVoice.play().catch(()=>{});
  }catch{/* Captions remain available without media playback. */}
  return;
 }
 if(type==='traffic-radio'){sound.play('trafficRadio');return}
 if(type==='rescue-stage'){toast(data);return}
 if(type==='ambulance'){toast('Pedestrian hit · Police and ambulance dispatched');return}
 if(type==='admitted'){toast('Patient admitted to Sunset Hospital');return}
 if(type==='barrier'){sound.play('crash');toast('Barrier damaged · Slow down');return}
 if(type==='toll'){
  const paid=save.money>=data?data:0,a=g.tollGate;
  save.money-=paid;
  save.lastToll={at:Date.now(),paid,balance:save.money,car:g.car,body:g.bodyType,
   side:a?.side??Math.sign(g.x),z:a?.z??0};
  if(persist())toast('Toll receipt · '+(paid?'−'+paid+' cr':'Free pass')+' · Balance '+save.money+' cr');
  return;
 }
 if(type==='city-radio'){sound.play(type);return}
 if(type==='city-horn'){sound.play('horn',{bodyType:'car'});return}
 if(type==='road-ticket'){
  CityLife.receipt(g);
  Precinct.charge(save,data);
  save.lastTrafficFine={reason:data.reason,amount:data.amount,paid:data.paid};
  persist();return;
 }
 if(type==='citation'){citation(data);return}
 if(type==='blocked'){toast('Move away from the wall to get out.');return}
 const wins=DriftGoals.event(save,g,type,data);
 if(wins.length){
  bank();
  const prize=wins.reduce((sum,w)=>sum+w[1],0);
  say((wins.length>1?'Double bonus':wins[0][0])+' +'+prize+' cr',1.35);
 }
 view.event(type,g,data);
 const names={bonus:'coin',energy:'coin',smash:'near'};
 if(type!=='drift')sound.play(names[type]||type,data);
 switch(type){
  case 'boost':if(!wins.length)say(cars[g.car].power+'!');break;
  case 'crash':say(g.damage===3?'Last chance!':'Collision · Damage increased!');break;
  case 'scrape':if(!g.roam)say('Light scrape',.65);break;
  case 'jump':if(!wins.length)say('Air time! +180');break;
  case 'repair':say('Damage reduced!');break;
  case 'energy':say(cars[g.car].power+' ready');break;
  case 'bonus':say('+5 credits');break;
  case 'near':if(g.combo>1&&g.t>flash&&g.t>5)say('Near miss ×'+g.combo,.8);break;
 }
}
const meter=$('#speed'), needle=$('#speedPointer'), band=$('#speedFill');
function updateSpeed(speed){
 const value=Math.round(speed*3.6);
 if(meter.getAttribute('aria-valuenow')===String(value))return;
 const dial=Math.min(400,Math.max(0,value));
 meter.setAttribute('aria-valuenow',String(dial));
 put('#kmh',value);
 needle.style.transform='rotate('+(dial*.6-120)+'deg)';
 band.style.strokeDashoffset=String(400-dial);
}
const raceLamp=$('#raceLamp'),roamLamp=$('#carTools [data-go=lights]');
// Keep automatic and manual switch settings separate from actual lamp power.
function connectLights(car){
 let selected=car.headlights;
 Object.defineProperty(car,'headlights',{
  configurable:true,enumerable:true,
  get(){return Ignition.powered(this)&&!!selected},
  set(value){selected=value}
 });
}
function lightsBlocked(){
 if(!g?.roam||Ignition.powered(g))return false;
 toast('Start the engine to use headlights');
 return true;
}
function lampHUD(){
 if(g.roam&&!Ignition.powered(g))g.highBeam=false;
 const on=!!g.headlights,button=raceLamp;
 aria(button,'aria-pressed',on);
 aria(button,'aria-label','Headlights '+(on?'on':'off'));
 const label=on?'On':'Off';
 put('#raceLamp span',label);
 if(g.roam){
  aria(roamLamp,'aria-pressed',on);
  aria(roamLamp,'aria-label','Headlights '+(on?'on':'off'));
  put('#carTools [data-go=lights]','Lights '+label);
  roamLamp.disabled=!g.seated;
 }
 button.disabled=!g.seated;
}
function switchLights(){
 if(!g?.seated||lightsBlocked())return;
 g.headlights=!g.headlights;g.manualLights=g.headlights;
 if(!g.headlights)g.highBeam=false;
 lampHUD();
 if(g.roam)drivingHUD();
 if(scene==='pause'||scene==='dashboard')put('[data-go=lampmenu] span','Headlights · '+(g.headlights?'On':'Off'));
 else toast('Headlights '+(g.headlights?'on':'off'));
}
function enterStation(){
 if(scene!=='race'||!StationEntry.near(g))return;
 checkpoint();stop();scene='platform';
 StationEntry.open(g,view,!!driveView,()=>{resume();heads()});
}
function heads(){
 StationEntry.update(g,scene,enterStation);
 lampHUD();
 if(g?.roam){cabStatus();if(g.settings.dashboard||!dashButton.hidden)clusterHUD()}
 const touch=document.body.classList.contains("touch");
 const boost=g.power>0,ready=g.charge>=100&&!boost,power=$('#power');
 put('#credit',format(g.coins));put('#score',format(g.points)+' PTS');
 if(g.roam){
   put('#place',g.cityEvent?g.neighborhood+' · '+g.cityEvent.label:g.neighborhood);
   put('#left',(g.cityClock?.text||'18:00')+' · '+(g.weatherKind||g.climate?.kind||'Clear')+' · '+Math.round(g.dist)+' m');
 }else{
   put('#place',g.endless?'Endless':routes[g.city].name);
   put('#left',(g.endless?'':'Exit ')+format(Math.ceil(g.endless?Math.max(0,g.dist):g.goal-g.dist))+' m');
 }
 const nav=drivingHUD();
 updateSpeed(g.speed);
 const advanced=Drive.advanced(g);
 put('#power b',advanced?'Drift':boost?Math.ceil(g.power)+'s':ready?cars[g.car].power:Math.floor(g.charge)+'%');
 $('#charge').style.width=(boost?g.power/cars[g.car].time*100:g.charge)+'%';
 power.classList.toggle('ready',ready);aria(power,'aria-label',advanced?'Hold handbrake':cars[g.car].power+' '+(ready?'ready':'charging'));
 $('.rail em').style.width=Math.max(0,g.endless?g.dist%1600/16:100*g.dist/g.goal)+'%';
 all('#heat b').forEach((bar,i)=>bar.classList.toggle('on',i<g.damage));
 aria($('#heat'),'aria-label',g.damage+' of 4 damage');
 visibility($('#callout'),g.t>=flash);
 const rules=$('#rules');
 visibility(rules,!g.roam||!g.seated);
 race.classList.toggle('pursuit',!!g.patrol?.active);
 race.classList.toggle('searching',!!g.patrol?.lost);
 if(!rules.hidden){
  const light=Signals.ahead(g);
  put('#rules strong',g.speedLimit);
  rules.classList.toggle('fast',g.speed*3.6>g.speedLimit);
  put('#rules span',light?light.color.toUpperCase()+(g.streets?Traffic22.timer(g,light):'')+' · '+Math.ceil(light.distance)+' m':'');
  const signal=$('#rules span'),color=light?.color||'';if(signal.className!==color)signal.className=color;
 }
 const hail=$('#hail');
 const toll=g.roam&&g.tollGate;
 const paying=toll&&!toll.paid&&!toll.checking&&g.stopped;
 const windowOffer=toll?.checking&&toll.wait<Highway.scanStart&&!g.windowOpen&&g.stopped;
 visibility(hail,!paying&&!windowOffer&&!(g.roam&&g.driver==='out'));
 if(windowOffer){
  hail.disabled=false;hail.classList.remove('waiting');put('#hail b','Lower window');
 }else if(paying){
  hail.disabled=false;hail.classList.remove('waiting');
  put('#hail b',g.tollPaid||save.money<Highway.toll?'Show free pass':'Show pass · '+Highway.toll+' cr');
 }else if(!hail.hidden){
  hail.disabled=!g.hailTarget;
  hail.classList.toggle('waiting',!!g.flagged);
  put('#hail b',g.flagged?'Release car':'Stop car');
 }
 const door=$('#door');
 race.classList.toggle('onfoot',!g.seated);
 visibility(stick,g.driver!=='out'||!document.body.classList.contains('touch'));
 visibility(door,!g.stopped||(!g.seated&&!g.canExit));visibility(power,g.roam&&(!Drive.advanced(g)||!g.seated)||g.stopped||g.reverse);

 if(door.disabled!==!g.canExit)door.disabled=!g.canExit;
 put('#door b',g.changing?'Wait…':g.seated?'Get out':'Get in');
 for(const button of all('.pedal,.steer'))if(button.disabled!==!g.seated)button.disabled=!g.seated;
 race.classList.toggle('simple',!g.roam&&g.seated&&g.tx.pos==='D'&&g.tx.type==='Automatic'&&g.tx.o.layout==='Compact');
 const coach=$('#coach');
 const tutorial=g.city===0&&!g.endless&&!save.best[0];
 let tip='';
 if(g.movingTime<3.65)tip=tutorial?(save.settings.useWheel?'Turn the wheel · Follow the coins':touch&&save.settings.steerSlider?'Drag to steer · Follow the coins':touch?'Hold arrows to steer · Follow the coins':'Hold ← → to steer · Follow the coins'):(g.endless?'Endless · Dodge traffic':routes[g.city].name+' · Reach the exit');
 else if(tutorial&&g.dist>165&&g.dist<260&&g.jumps===0)tip='Hit the blue ramp to jump';
 else if(tutorial&&g.movingTime>=13&&g.movingTime<16)tip='Dodge traffic to avoid damage';
 else if(tutorial&&g.movingTime>8&&g.movingTime<12&&ready)tip=touch?'Tap your power to blast through traffic':'Space · Blast through traffic';
 else if(!g.endless&&g.goal-g.dist<200)tip='Exit ahead!';
 if(g.finale&&g.movingTime<4)tip='Final run · Follow the gold arrows';
 if(g.finale&&g.goal-g.dist<200)tip='Finish line ahead!';
 if(g.stopped){visibility($('#callout'),true);flash=0}
 if(g.stopped)tip=g.changing?'':!g.seated?(g.nearCar?(stick.hidden?'Arrows to walk · E to get in':'Joystick to walk · Tap Get in'):'Walk back to the car to get in'):(touch?'Hold Gas to drive · Tap ▴ for gears':'↑ Drive · ↓ Brake · R Reverse · E Get out');
 if(g.seated&&g.stopped&&!g.reverse&&g.movingTime===0){
  const goal=g.roam?'Explore the city':g.endless?'Dodge traffic':'Reach the exit';
  tip=(touch?'Hold Gas':!g.roam&&save.settings.arcade?'Hold ↑ or W':'Hold ↑')+' · '+goal;
 }
 if(g.roam&&g.driver==='out'){
  const v=g.nearby;
  if(g.flagged&&v!==g.flagged){
   const at=g.walker,car=g.flagged;
   const meters=Math.round(Math.hypot(at.x-car.x,at.z-car.z));
   tip=car.speed>0?'Car stopping · Gold diamond':'Walk to the gold car marker · '+meters+' m';
  }else tip=v?(stick.hidden?'E · Drive ':'Get in · ')+cars[v.car].name:
    g.hailTarget?(stick.hidden?'F · Stop a traffic car':'Tap Stop car to flag down traffic'):'Walk toward traffic or a cyan marker';
 }
 if(g.roam&&g.seated&&!g.stopped)tip=g.movingTime<4?'Cyan diamonds · Parked cars you can drive':'';
 if(g.roam&&g.seated&&!g.reverse&&!g.stopped){
  if(g.speedLimit===120)tip=Math.abs(g.z)>272?'Slow down · Turnaround ahead':Highway.exit(g.z)?'City exit · 80 km/h':Highway.crossover(g.z)?'Median opening · Check traffic before turning':'';
  else if(Math.abs(g.x)>300&&Highway.exit(g.z)){
   const entering=Math.sin(g.yaw)*g.x>0;
   tip=entering?'Release gas to stop · '+(save.money<Highway.toll?'Free pass':Highway.toll+' credits'):'Free exit · City 80 km/h';
  }
  else if(g.z>348&&g.z<504)tip=g.neighborhood+' · '+(Math.cos(g.yaw)>0?'Beacon Island':'City');
  else if(g.z>504&&g.z<531)tip='Beacon Island · Cross road ahead';
  else if(g.neighborhood==='City Loop')tip='Follow the curve to turn around';
  else if(g.movingTime>=4&&g.movingTime<10)tip='Straight over · Cyan loop to the underpass';
 }
 if(g.seated&&g.tx.pos==='P')tip=touch?'Park · Hold Brake and select D or R':'Park · Hold S + 4, or Shift+4 (Brake + Drive)';
 else if(g.seated&&g.tx.pos==='N')tip='Neutral · Select a drive gear';
 else if(g.reverse)tip=!g.roam&&g.dist<=g.reverseLimit?'End of road · Switch to Drive':g.stopped?(touch?'Reverse · Hold Gas to back up':'Reverse · Hold ↑ to back up · R for Drive'):'Reversing';
 if(g.roam){
  const p=g.patrol;
  if(p.active){
   const stars='★'.repeat(p.stars)+'☆'.repeat(5-p.stars);
   if(coach.dataset.stars!==stars)coach.dataset.stars=stars;
   const action=p.stopTime>=3?'Wait for officer':g.stopped?(touch?'Get out':'E to exit')+' or wait '+Math.ceil(3-p.stopTime)+'s':'Pull over for 3s';
   if(p.lost)tip='Out of sight · Stay hidden '+Math.ceil(p.hideTime-p.lost)+'s';
   else if(g.seated)tip='Police · '+p.reason+' · '+action;
   else{
    const point=g.walker;
    const closest=Math.min(...p.units.filter(u=>u.officer).map(u=>Math.hypot(u.officer.x-point.x,u.officer.z-point.z)));
    tip=g.driver==='enter'||g.driver==='approach'?'Police · Getting in…':
     Number.isFinite(closest)?'Police on foot · '+Math.ceil(closest)+' m · 25 credit fine':'Officers approaching · 25 credit fine';
   }
  }else if(g.t<p.until)tip=p.message;
  else if(g.seated&&!g.reverse&&g.movingTime<4)tip='Free Roam · 80 km/h · Stop at red lights';
  if(g.district23?.info&&g.seated&&!p.active&&g.t>=p.until&&!toll&&!g.reverse)tip=g.district23.info;
  if(g.streets&&!p.active&&g.t>=p.until&&g.seated&&!g.reverse&&!toll)tip=Traffic22.tip(g)||tip;
  if(g.seated&&nav?.instruction&&!p.active&&g.t>=p.until)tip=nav.instruction;
  const control=g.life.trafficPolice?.nearestLead(g);
  const location=control?.officer||control;
  if(control&&!p.active&&g.t>=p.until&&g.seated&&!g.reverse&&!toll&&
     Math.hypot(location.x-g.x,location.z-g.z)<58){
   const light=Signals.ahead(g);
   if(!nav?.instruction&&(control.phase==='arriving'||control.phase==='walk'))tip='Traffic police arriving · Keep clear';
   if(control.phase==='directing'&&control.investigated&&control.officer?.directing){
    if(control.node&&light&&control.node.x===light.x&&control.node.z===light.z)
     tip=light.color==='green'?'Officer · Go when clear':light.color==='amber'?'Officer · Prepare to stop':'Officer · Stop and wait';
    else if(!nav?.instruction)tip='Traffic police · Keep the junction clear';
   }
  }
  const rescue=g.life.rescues.at(-1);
  if(!p.active&&rescue&&g.seated&&Math.hypot(g.x-rescue.x,g.z-rescue.z)<65){
   if(rescue.phase==='approach')tip='Ambulance approaching · Keep clear';
   if(rescue.phase==='walk'||rescue.phase==='care')tip='Paramedics on scene · Keep clear';
   if(['lift','carry','load'].includes(rescue.phase))tip='Loading stretcher · Keep clear';
   if(rescue.phase==='transport')tip='Give way · Ambulance to Sunset Hospital';
   if(rescue.phase==='unload'||rescue.phase==='admit')tip='Hospital entrance · Keep clear';
  }
  if(!p.active&&p.overLimit>0&&!p.speedReported)tip='Slow down · Highway limit '+g.speedLimit+' km/h';
  if(!p.active)tip=CityLife.tip(g)||tip;
  if(toll)tip=toll.checking||toll.paid?CityLife.toll(g,toll):
   paying?(touch?'Tap to show pass · '+Highway.passSeconds+'s check':'F · Show pass · '+Highway.passSeconds+'s check'):'Stop for the toll officer';
  else if(g.seated&&g.stopped&&g.speedLimit===120&&!p.active&&!nav?.instruction)tip='Steer while stopped · Cross at a cyan gap';
 }
 if(g.patrol?.active&&toll)tip=g.patrol.reason+' · '+tip;
 if(g.seated&&g.tx.pos==='P'&&!g.patrol?.active&&!g.tollGate)tip=touch?'Park · Hold Brake and select D or R':'Park · Hold S + 4, or Shift+4 (Brake + Drive)';
 if(g.seated&&g.tx.pos==='N'&&!g.patrol?.active&&!g.tollGate)tip='Neutral · Select a drive gear';
 if(g.seated&&g.ignition&&g.ignition.mode!=='Classic'&&!Ignition.powered(g)&&!g.patrol?.active&&!g.tollGate&&!g.school&&!g.eventRun){
  const s=g.ignition;
  tip=s.state==='STARTING'?'Starting engine…':s.state==='STOPPING'?'Stopping engine…':
   matchMedia('(pointer:fine)').matches?'Enter · Start engine'+(s.mode==='Realistic'?' · '+(g.tx.type==='Manual'?'N':'P or N'):''):
   s.mode==='Assisted'&&s.engine.autoStart?'Press Gas or Start to start':
   s.mode==='Realistic'&&s.engine.requireBrake?'Hold Brake + Start · '+(g.tx.type==='Manual'?'N':'P or N'):'Press Start to drive';
 }
 if(g.duty&&!g.tollGate)tip=Precinct.tip(g)||tip;
 visibility(coach,!tip||(!g.patrol?.active&&!g.stopped&&g.t<flash));if(tip)put('#coach',tip);
 coach.classList.toggle('passScan',!!toll?.officer?.scan&&!g.settings?.reducedMotion);
 Roadside.render(g);
 if(g.patrol?.stop||g.duty?.bay.ready&&g.duty.bay.checked<=g.t){visibility(coach,true);visibility(hail,true)}
 if(g.roam&&g.seated){
  aria($('#beamSwitch'),'aria-pressed',!!(g.highBeam&&g.headlights));
  aria($('#glassSwitch'),'aria-pressed',!!g.windowOpen);
 }
 GearPanel.show(g,scene==='race');SignalPanel.show(g,scene==='race');
}
// A temporary renderer choice never changes the saved camera or graphics settings.
let driveView=null;
const mapCamera=mode=>['Top down','Angled map','North map'].includes(mode);
function canOrbit(){
 if(scene!=='race'||!g?.roam||driveView||mapCamera(g.world?.camera))return false;
 // The car retains cockpit restrictions; walking already uses a 3D viewpoint.
 return g.seated?g.world?.camera!=='Cockpit':g.driver==='out';
}
function resetOrbit(){
 if(!g)return;
 g.orbitMode=false;g.orbitAngle=0;g.cam=g.yaw;
}
function useMap(active){
 if(g)g.mapView=!!active;
 if(active)resetOrbit();
 driveView=active?Object.create(view):null;
 if(active){driveView.cityMesh=null;driveView.last=g.t;driveView.mapApproved=true}
 else{
  view.last=g?.t||0;
  if(view.cityMesh===null)view.cityMesh=undefined;
 }
 if(g?.world){
  const preferred=save.world?.camera;
  if(mapCamera(preferred))g.world.camera=active?preferred:'Auto';
 }
}
function viewChoice(failed){
 if(scene==='race'){checkpoint();stop()}
 dialog('viewchoice',failed?'3D unavailable':'Switch to 2D?',
  '<p>'+(failed?'Your drive is paused. Retry 3D or choose 2D for this drive.':'Your next drive will start in 3D. You can return to 3D from Pause at any time.')+'</p>'+
  btn('keepthree',failed?'Retry 3D':'Keep 3D','primary','play')+
  btn('allowmap','Use 2D for this drive','slant','map')+
  btn('back','Main menu','plain'),false);
}
function resume(){
 hide();clear();GearPanel.configured(save.settings.transmission);scene='race';last=performance.now();acc=0;hudTime=0;sound.scene('race');host.play(true);
 if(document.hidden)pause();else if(g.roam)placeDock();
}
function start(city=level,endless=false,roam=false,continueTrip=false){
 useMap(false);
 race.classList.toggle('cruise',roam);
 race.classList.toggle('endless',endless);
 level=city;paid=0;flash=0;
 g=roam?new Cruise(save.car,event,LivingCity.read(save.settings.living)):new Chase(city,save.car,endless,Math.floor(Math.random()*4294967296),event);
 g.settings=save.settings;applySettings();
 if(!roam)g.headlights=save.settings.timeOfDay==='night';
 if(roam){
  LivingCity.update(g);Trips.start(g,save,continueTrip,{persist,toast});
  Transmission.configure(g,save.settings.transmission,sound.play,toast);
  Ignition.configure(g,save.settings.vehicleRealism,sound.play,toast);
  CityWeather.tick(g);connectLights(g);if(Precinct.enabled(g))Precinct.tick(g,0);plannerTab=0;
 }
 home.hidden=true;race.hidden=false;if(roam){dashButton.style.display='';placeDock()}view.reset();drawFailures=0;heads();
 if(!g.ignition||g.ignition.mode==='Classic')sound.play('start');
 resume();
}
let careerTab=0;
function career(tab=careerTab){
 careerTab=tab;
 dialog('career','Career',Career.panel(g,tab)+btn('back','Back to pause','slant'));
}
// A paused, two-level parking view. Exit returns the driver to the same safe stop.
function plaza23(arg){
 if(!g?.roam||!g.settings.city23||!['pause','city'].includes(scene))return;
 const level=arg.startsWith('B')?'B':'G',underground=level==='B';
 if(!City23.canPark(g)){
  dialog('city','Plaza parking','<p>Stop in the driver’s seat near Sunset Plaza, clear of police stops and roadside calls.</p><small>Choose City GPS → Places → Sunset Plaza.</small>'+btn('resume','Resume driving'));return;
 }
 const busy=underground?[1,4,6]:[2,3,5,8];
 const bay=Number(arg.slice(1)),parked=bay>=1&&bay<=8&&!busy.includes(bay);
 let rows='';
 for(let n=1;n<=8;n++){
  const full=busy.includes(n),mine=parked&&bay===n;
  rows+='<button data-go="plaza-'+level+n+'" '+(parked||full?'disabled':'')+' style="border:2px solid '+(mine?'#ffce43':full?'#64687d':'#54e9c9')+';border-radius:6px;min-height:66px;background:'+(mine?'#654b1c':full?'#383d53':'#104847')+';color:white;font:inherit;opacity:1;padding:5px 1px;display:flex;flex-direction:column;gap:2px">'+level+n+'<small style="font-size:11px">'+(mine?'YOU':full?'Taken':'Park')+'</small></button>';
  if(n===4)rows+='<div style="grid-column:1/-1;color:#f8d762;text-align:center">→ → → &nbsp; EXIT</div>';
 }
 dialog('city','Sunset Plaza','<p>'+(underground?'B1 · Underground':'G · Surface parking')+' · Free</p><div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px;background:'+(underground?'#111627':'#23384a')+';padding:10px;border-radius:12px">'+rows+'</div>'+
 (parked?'<p>Parked in '+level+bay+' · '+cars[g.car].name+'</p><small>Driving is paused. Exit to return to the entrance.</small>'+btn('resume','Retrieve car and exit','primary','play'):
 '<small>Select a green bay. Your trip stays paused.</small>'+btn('plaza-'+(underground?'G':'B'),underground?'Up to surface':'Down to B1','slant')+btn('resume','Exit parking','plain')));
}
function pause(){
 if(scene!=='race')return;
 checkpoint();stop();
 dialog('pause','Paused','<p>'+ (g.roam?'Free Roam · '+g.neighborhood:(g.endless?'Endless':routes[g.city].name)+' · '+format(g.points)+' pts')+'</p>'+
 '<small>'+(g.roam?'City 80 km/h · Highways 120 km/h. Stop at tolls. Press F or tap Show pass. Lowering the window is optional. Find your latest toll receipt in City services. Stay stopped for the '+Highway.passSeconds+'-second pass check. Cross the median at cyan gaps. Pull over for 3 seconds. Use F or tap to show your licence and vehicle papers. Wait for the officer to return.':cars[g.car].power+' · '+cars[g.car].info)+'</small>'+
 btn('resume','Resume','primary','play')+
 (g.seated?btn('lampmenu','Headlights · '+(g.headlights?'On':'Off'),'slant'):'')+
 (g.roam&&g.settings.city23?btn('plaza-G','Plaza parking','slant','map'):'')+
 (g.roam?btn('dash-open','Dashboard','slant','steer')+btn('desk','Police station','slant','map'):'')+
 (g.roam?
 btn('driveview',driveView?'Return to 3D':'Switch to 2D','slant','map'):'')+(!g.roam?btn('daily','Daily challenges','slant','check')+btn('arcade',save.settings.arcade?'Show full controls':'Use arcade controls','slant','steer'):'')+(g.world?btn('career-0','Career & school','slant','map'):'')+(g.roam?btn('planner','City GPS','slant','map')+btn('city-menu','City services','slant','settings')+btn('railway-menu','Railway Hub','slant','map'):'')+btn('settings','Settings','slant','settings')+btn('audio','Sound','slant')+btn('retry','Restart','slant')+btn('back','Main menu','plain'),false);
}
function end(){
 stop();bank();
 if(g.finish){
  save.best[g.city]=Math.max(save.best[g.city]||0,g.points);
  if(save.cleared<g.city+1){save.cleared=g.city+1;host.complete(save.cleared,routes.length)}
 }else if(g.endless)save.record=Math.max(save.record,g.points);
 persist();
 const final=g.finish&&g.finale;
 const result=g.endless?'Endless race':g.finish?(final?'You win!':'Finished!'):'Race over!';
 const detail=g.endless?'Best '+format(save.record)+' pts':final?'All five routes cleared · 200 bonus credits':g.finish?'Next up · '+routes[level+1].name:'Follow coins and grab green repairs.';
 const labels=[['Score',format(g.points)],['Credits earned','+'+format(g.coins)],['Distance',format(Math.floor(Math.max(0,g.dist)))+' m'],['Jumps',g.jumps]];
 const settlement=g.finePaid?'<small>'+format(g.finePaid)+' credits applied to fines · '+format(save.fineDue)+' due</small>':'';
 dialog('result',result,(final?'<div class="champ">Escape City Champion</div>':'')+'<p>'+detail+'</p>'+settlement+(g.goalBonus?'<div class="gold">Includes +'+g.goalBonus+' bonus credits</div>':'')+'<div class="nextGarage">'+carTarget()+'</div><div class="stats">'+labels.map(([k,v])=>'<div><small>'+k+'</small><b>'+v+'</b></div>').join('')+'</div>'+
 (g.finish?(final?btn('retry','Replay final','primary','play')+btn('endless','Endless','slant','endless'):btn('next','Next city','primary','play')):btn('retry','Try again','primary','play'))+
 btn('garage','Garage','slant','car')+btn('back','Main menu','plain'),false);
}
// Reuse Career contracts and Trips' atomic settlement, including in classic Free Roam.
const dock=$('#cabDock');
let layoutPending=false;
function placeDock(){
 if(layoutPending||!g?.roam)return;
 layoutPending=true;
 requestAnimationFrame(()=>{
  layoutPending=false;
  if(!g?.roam||race.hidden||scene!=='race')return;
  const blocked=all('#race button,#race input,#progress,#heat,#speed,#roadside,#slider,#carTools,#ranges,#stick,#rim,#coach,#callout,#rules,#driveTools,#signalBar').filter(b=>!dock.contains(b)).map(b=>b.getBoundingClientRect()).filter(b=>b.width&&b.height);
  const map=$('#routeMap').getBoundingClientRect();
  // Measure once before writing. Trying both directions should not force two layouts.
  const buttons=Array.from(dock.children).map(b=>b.getBoundingClientRect()).filter(b=>b.width&&b.height);
  if(!buttons.length)return;
  const gap=4*(buttons.length-1);
  for(const dir of ['row','column']){
   const w=dir==='row'?buttons.reduce((v,b)=>v+b.width,gap):Math.max(...buttons.map(b=>b.width));
   const h=dir==='row'?Math.max(...buttons.map(b=>b.height)):buttons.reduce((v,b)=>v+b.height,gap);
   const edges=(min,key)=>[...new Set([min,...blocked.map(b=>Math.ceil(b[key])+4).filter(v=>v>min)])].sort((a,b)=>a-b);
   const xs=edges(Math.max(8,map.left),'right');
   for(const y of edges(Math.max(8,map.top),'bottom')){
    if(y+h>innerHeight-5)break;
    for(const x of xs){
     if(x+w>innerWidth-5)break;
     if(blocked.some(b=>x<b.right+4&&x+w>b.left-4&&y<b.bottom+4&&y+h>b.top-4))continue;
     Object.assign(dock.style,{flexDirection:dir,left:x+'px',top:y+'px',visibility:'visible'});return;
    }
   }
  }
  dock.style.visibility='hidden';
  if(!dashButton.hidden&&!dashButton.style.display){dashButton.style.display='none';placeDock()}
 });
}
addEventListener('resize',()=>{dashButton.style.display='';placeDock()});
new MutationObserver(records=>{
 if(records.some(r=>(r.attributeName==='hidden'||r.target===race||r.target.id==='gear')&&!dock.contains(r.target)&&r.oldValue!==r.target.getAttribute(r.attributeName)))placeDock();
}).observe(race,{attributes:true,attributeOldValue:true,subtree:true,attributeFilter:['hidden','class']});
function cabStatus(){
 const c=save.world?.career,t=g.trip;
 const ready=c?.online&&!t.id&&!g.school&&!g.eventRun;
 put('#cab',ready?'Taxi Mode · New':t.job?.rule==='ride'?'Taxi Mode · Trip':c?.online?'Taxi Mode · On':'Taxi Mode');
 $('#cab').classList.toggle('online',!!c?.online);
}
function taxi(cmd){
 if(!g?.roam||!['race','taxi'].includes(scene))return;
 if(scene==='race'){if(cmd)return;stop();checkpoint()}
 const t=g.trip,free=!t.id&&!g.school&&!g.eventRun;
 if(cmd==='toggle'||(cmd==='reject'&&free&&save.world?.career?.online)){
  const error=Career.transact(save,cmd==='toggle'?'online':'reject');
  if(error)toast(error);
 }
 const c=save.world?.career||{},lastRide=c.trips?.[0];
 const day=Math.floor(Date.now()/86400000);
 const daily=c.taxiDay?.day===day?c.taxiDay.total:(c.trips||[]).reduce((v,r)=>v+(Math.floor(r.at/86400000)===day?r.fare:0),0);
 let html='<div class="careerStrip"><b>Today · '+daily+' cr</b><span>'+(c.rides?'★ '+(c.stars/c.rides).toFixed(1)+' / 5':'No ratings yet')+'</span></div>'+
  btn('cab-toggle',c.online?'Go offline':'Go online','slant');
 if(!free){
  html+=t.job?.rule==='ride'?'<p>'+t.job.name+' · '+(t.stage?'Drop off':'Pick up')+' at '+t.goal.name+'</p><small>Going offline stops new requests. Your ride continues.</small>':'<p>Finish or clear your current activity to take a ride.</p>';
 }else if(c.online){
  const j=Career.contracts.find(j=>j.id==='ride'+(c.request||0)),o=Career.offer(g,j);
  if(cmd==='accept'&&g.seated){
   Trips.select(g,j.id);resume();heads();return;
  }
  html+='<section class="rideOffer"><header><strong>'+j.name+'</strong><b>Est. '+o.pay+' cr</b></header>'+
   '<div><small>Pickup · '+o.pickup+' m · within 90 s</small>'+Career.place(j.from).name+'</div>'+
   '<div><small>Drop-off · '+o.meters+' m · target '+j.limit+' s</small>'+Career.place(j.to).name+'</div>'+
   '<footer>Safe driving +3 cr &nbsp; · &nbsp; On time +2 cr</footer></section>'+
   '<div class="rideActions">'+(g.seated?btn('cab-accept','Accept'):'<small>Enter a vehicle to accept.</small>')+btn('cab-reject','Reject','slant')+'</div>';
 }else html+='<small>Go online to receive ride requests.</small>';
 if(lastRide)html+='<small>Last passenger · ★ '+lastRide.rating+'/5 · +'+lastRide.fare+' cr</small>';
 cabStatus();dialog('taxi','Taxi Mode',html+btn('back','Back to drive','plain'));
}
// Google H5 is opt-in via a verified publisher ID in the standalone page.
const localTest=['localhost','127.0.0.1'].includes(location.hostname);
const portalApproved=$('meta[name="crazygames-rewarded"]')?.content==='enabled';
const publisher=$('meta[name="h5-publisher"]')?.content;
let googleReady=false,unavailableUntil=0,busy=false;
function provider(){
 if(!navigator.onLine||Date.now()<unavailableUntil)return;
 const sdk=host.rewardSDK;
 if(host.portal){
  if((portalApproved&&sdk?.environment==='crazygames'||localTest&&sdk?.environment==='local')&&sdk.ad?.requestAd)return sdk.ad;
 }else if(googleReady)return 'google';
}
function quota(){
 const day=Math.floor(Date.now()/86400000),r=save.videoCredits;
 return {day,count:!r||r.day<day?0:r.day===day&&Number.isInteger(r.count)&&r.count>=0?r.count:5};
}
function refreshEarn(){
 if(!save)return;
 const available=!!provider(),left=5-quota().count;
 for(const b of all('.earn')){
  b.hidden=!available&&(host.portal||dock.contains(b));b.disabled=!available||busy||left<=0;
  if(!available){b.textContent='Watch & Earn · Unavailable';b.title='No rewarded videos available';continue}
  b.textContent=left<=0?'Daily limit':'Watch & Earn +10';
  b.title='10 credits · '+left+' left today';
 }
 placeDock();
}
addEventListener('online',()=>{loadAds();refreshEarn()});addEventListener('offline',refreshEarn);
let loadingAds=false;
function loadAds(){
 if(host.portal||loadingAds||googleReady||!/^ca-pub-\d{16}$/.test(publisher)||!navigator.onLine)return;
 loadingAds=true;
 const ad=document.createElement('script');
 ad.async=true;ad.crossOrigin='anonymous';ad.dataset.adClient=publisher;
 if(localTest||location.hostname!=='escape-city-drift.vercel.app')ad.dataset.adbreakTest='on';
 window.adsbygoogle=window.adsbygoogle||[];
 ad.onerror=()=>{loadingAds=false;ad.remove()};
 window.adsbygoogle.push({preloadAdBreaks:'on',onReady(){googleReady=true;refreshEarn()}});
 ad.src='https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client='+publisher;
 document.head.append(ad);
}
loadAds();
function watchVideo(){
 const api=provider(),driving=scene==='race'&&g?.roam;
 if(!api||busy||quota().count>=5||(!driving&&scene!=='home'))return;
 busy=true;
 if(driving)checkpoint();
 stop();scene='reward';audio();race.inert=home.inert=true;refreshEarn();
 let closed=false,started=false,seen=false,shown=false;
 let timeout=setTimeout(()=>finish(false),15000);
 function begin(){
  if(closed||started)return;
  started=true;clearTimeout(timeout);timeout=setTimeout(()=>finish(false),180000);
 }
 function finish(ok){
  if(closed)return;
  closed=true;clearTimeout(timeout);
  let msg='Video unavailable · No credits added';
  const {day,count}=quota();
  if(ok&&started&&count<5&&Number.isSafeInteger(save.money+10)){
   const next={...save,money:save.money+10,videoCredits:{day,count:count+1}};
   if(host.commitWorld(next)){Object.assign(save,next);msg='+10 credits · '+(count+1)+'/5 today'}
   else msg='Could not save reward · Reload your latest save';
  }else{
   unavailableUntil=Date.now()+60000;setTimeout(refreshEarn,60100);
  }
  busy=false;
  if(driving){resume();heads()}else menu();
  audio();refreshEarn();toast(msg);
 }
 try{
  if(api==='google'){
   window.adsbygoogle.push({type:'reward',name:'wallet',
    beforeReward:show=>{if(!closed&&!shown){shown=true;show()}},
    beforeAd:()=>{if(shown)begin()},adViewed:()=>{seen=started},
    adDismissed:()=>{seen=false;shown=false},adBreakDone:r=>finish(shown&&seen&&r?.breakStatus==='viewed')});
  }else api.requestAd('rewarded',{adStarted:begin,adFinished:()=>finish(true),adError:()=>finish(false)})?.catch?.(()=>finish(false));
 }catch{finish(false)}
}

function action(cmd){
 if(window.CityJobs?.railActive?.() && scene==='race' && !['pause','audio','fullscreen','brake','gas','horn'].includes(cmd))return;
 if(cmd==='retry'&&window.CityCareer?.ready){window.CityCareer.restart();return}
 if(cmd==='world-toggle')return toast('Open World is required for City Life');
 if(scene==='platform')return;
 if(cmd.startsWith('staff-')){staff(cmd.slice(6));return}
 if(visit&&scene==='service'){
  if(cmd==='back'||cmd==='resume'){visit=null;resume();heads()}
  return;
 }
 if(scene==='reward')return;
 if(cmd==='earn'){watchVideo();return}
 if(cmd==='cab'||cmd.startsWith('cab-')){taxi(cmd.slice(4));return}
 if(scene==='taxi'&&cmd==='back'){resume();return}
 if(!save)return;
 if(pump&&scene==='service'&&!['dispense','stopfill'].includes(cmd)){if(cmd==='back'||cmd==='resume')finishPump();return}
 unlock();
 const [name,arg]=cmd.split('-'),i=Number(arg);
 if(scene==='race'&&!['dash','present','left','right','power','brake','gas','gear','door','hail','pause','audio','fullscreen','planner','service','controls','signal','horn','lights','beam','window','aid','vehicle','orbit'].includes(name))return;
 if(!['gear','signal','aid','left','right','power','start','retry','vehicle'].includes(name))sound.play('click');
 switch(name){
  case 'districtmode':if(scene==='settings'){save.settings.city23=!save.settings.city23;updatePreferences(name)}break;
  case 'plaza':plaza23(arg);break;
  case 'streetmode':if(scene==='settings'){save.settings.traffic22=!save.settings.traffic22;updatePreferences(name)}break;
  case 'dashsetting':if(scene==='settings'){
   save.settings.dashboard=!save.settings.dashboard;
   if(g?.roam){g.cluster=null;if(!g.world&&g.manualLights==null)g.headlights=save.settings.timeOfDay==='night'}
   updatePreferences(name)
  }break;
  case 'dash':dashboard(arg);break;
  case 'care':maintain(arg);break;
  case 'paydue':{
   if(scene!=='home'||!(save.fineDue>0&&save.money>0))return;
   const due=save.fineDue;
   if(!Precinct.pay(save)){toast('Payment not saved · Reload and try again');return}
   updateHome();
   toast('Paid '+format(due-save.fineDue)+' cr · '+(save.fineDue?format(save.fineDue)+' cr remaining':'All fines cleared'));
   break;
  }
  case 'daily':if(scene==='home'||scene==='pause')goalsPanel(scene==='pause');break;
  case 'arcade':
   if(scene==='settings'||scene==='pause'){
    save.settings.arcade=!save.settings.arcade;
    race.classList.toggle('arcade',save.settings.arcade);persist();
    if(scene==='settings')preferences(false);else {scene='race';pause()}
   }
   break;
  case 'railway':if(g?.roam&&(scene==='pause'||scene==='railway')){
   const page=globalThis.RailwayExperience?.command(g,arg,save,btn);
   if(page){dialog('railway',page.title,page.html);persist()}
  }break;
  case 'city':if(g?.roam&&(scene==='pause'||scene==='city')){
   if(arg==='beam'&&lightsBlocked())break;
   const page=CityLife.command(g,arg,save,btn);if(arg==='beam')g.manualLights=true;
   dialog('city',page?.title||'City services',page?.html||CityLife.menu(g,save,btn));
   if(page?.room)CityLife.room(page.room);
  }break;
  case 'audio':if(host.muted)return toast('Muted by CrazyGames');save.mute=!save.mute;audio();persist();break;
  case 'fullscreen':try{const res=document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen();res?.catch(()=>toast('Full screen unavailable'))}catch{toast('Full screen unavailable')}break;
  case 'back':
   if(scene==='realism'){preferences(false);panel.scrollTop=settingsScroll;break}
   if(scene==='desk'||scene==='racegoals'||scene==='city'||scene==='railway'||scene==='career'||(scene==='settings'&&settingsReturn==='pause')||(scene==='planner'&&plannerReturn==='pause')){scene='race';pause()}
   else if(scene==='service'||scene==='planner'||scene==='dashboard')resume();
   else menu();
   break;
  case 'dealer':case 'collect':
   if(scene==='service'&&g.world&&Trips.hud(g).service==='garage'){
    const result=name==='collect'?(Fleet.collect(g,i)?null:'Make space around your vehicle'):Career.transact(save,arg);
    if(result)toast(result);else {serviceMenu();heads()}
   }
   break;
  case 'part':
   if(scene==='service'){
    const scroll=panel.scrollTop;
    if(Drive.buy(g,i)){Transmission.configure(g,save.settings.transmission,sound.play,toast);serviceMenu();panel.scrollTop=scroll}
    else toast('Unable to buy part · Check credits and storage');
   }
   break;
  case 'aid':
   if(arg==='up'||arg==='down')Transmission.select(g,arg==='up'?'+':'-');
   else if(g.tx.pos==='D'||g.tx.pos==='M')Drive.command(g,arg);
   heads();break;
  case 'career':if(g?.world)career(i);break;
  case 'account':{
   const error=Career.transact(save,arg);
   if(error)toast(error);else {const scroll=panel.scrollTop;career();panel.scrollTop=scroll}
   break;
  }
  case 'contract':{
   const job=Career.contracts.find(j=>j.id===arg),reason=Career.requirement(g,job);
   if(reason)return toast(reason);
   Trips.select(g,arg);resume();heads();break;
  }
  case 'lotgps':Trips.select(g,Holdings.lots[i].place);resume();heads();break;
  case 'challenge':
   if(!Challenge.start(g,i))return toast('Choose Normal or Realistic driving in Settings');
   resume();heads();break;
  case 'practice':g.exam=!g.exam;career();break;
  case 'lesson':
   if(!School.start(g,i))return toast('Stop in the driver’s seat to begin');
   resume();heads();break;
  case 'world':
   if(arg==='toggle'&&save.world?.enabled&&(save.trip?.north||g?.onFoot&&g.walker.z>608||North.stops.some(p=>p.id===save.trip?.id)))
    return toast('Return south of North Beacon and clear the route first');
   if(arg==='toggle'&&save.world?.enabled&&Career.contracts.some(j=>j.id===save.trip?.id))
    return toast('Finish your contract or cancel it in GPS before disabling Open World');
   if(!OpenWorld.change(save,arg))return toast('Storage unavailable or incompatible save');
   if(arg==='camera'&&g?.roam&&g.orbitMode)resetOrbit();
    if(arg==='camera'&&settingsReturn==='pause'&&g?.roam){
    if(mapCamera(save.world.camera)&&!driveView){applySettings();viewChoice(false);break}
    if(!mapCamera(save.world.camera)&&driveView)useMap(false);
   }
   if(arg==='gears'){save.settings.transmission.worldOnly=true;save.settings.transmission.type=save.world.gears==='Manual'?'Manual':'Automatic';persist()}
   applySettings();preferences(false);break;
  case 'tx':
   Transmission.edit(save.settings,arg);
   if((arg==='type'||arg==='reset')&&save.world?.version===1)
    save.world.gears=save.settings.transmission.type==='Manual'?'Manual':'Auto';
   updatePreferences('tx');break;
  case 'lamps':CityIndicators.edit(save.settings,arg);updatePreferences('lamps');break;
  case 'rim':CityWheel.change(save.settings,arg);updatePreferences('rim');break;
  case 'time':case 'rain':case 'fuel':case 'hand':case 'size':case 'sensitivity':case 'slider':case 'resetcontrols':
   updatePreferences(name);
   if(g&&!g.world&&g.manualLights==null&&name==='time')g.headlights=save.settings.timeOfDay==='night';
   break;
  case 'controls':if(g?.roam&&g.seated){foldTools(controlPanel.hidden);drivingHUD()}break;
  case 'orbit':
   if(canOrbit()){
    if(g.orbitMode){resetOrbit();cameraSwipe=null;toast('360° camera off · Steering restored')}
    else{g.orbitMode=true;g.orbitAngle=0;g.cam=g.yaw;swipe=null;toast(g.driver==='out'?'360° walking camera · Drag to look around':'360° camera on · Drag the road to rotate')}
    heads();
   }
   break;
  case 'horn':if(g?.roam&&g.seated){g.hornAt=g.t;sound.play('horn',{bodyType:g.bodyType})}break;
  case 'beam':if(g?.roam&&g.seated&&!lightsBlocked()){CityLife.command(g,'beam');g.manualLights=true;toast(g.highBeam?'High beams':'Low beams')}break;
  case 'window':if(g?.roam&&g.seated){CityLife.command(g,'window');toast(g.windowOpen?'Window opening':'Window closing')}break;
  case 'lights':case 'lampmenu':switchLights();break;
  case 'signal':if(scene==='race'&&g.seated){
   CityIndicators.press(g,arg==='l'?-1:arg==='r'?1:2,'click');
   CityIndicators.release(g,'click');heads();
  }break;
  case 'planner':planner();break;
  case 'tab':planner(i);break;
  case 'destination':case 'clearroute':
   if(scene==='planner'&&g?.roam){
     // Station IDs contain hyphens. Remove only the command prefix.
     const destination=name==='destination'?cmd.slice('destination-'.length):null;
     resume();Trips.select(g,destination||null);heads()
    }break;
  case 'fuelreal':
   if(scene==='service'&&g?.roam&&Trips.hud(g).service==='fuel'&&!pump&&!visit)
    globalThis.FuelExperience?.open(g,save,{persist,toast,onClose:serviceMenu,instruments});
   break;
  case 'order':order(arg);break;
  case 'dispense':
   if(scene==='service'&&pump&&!pump.started&&pump.amount>0&&!Fuel.ready(g)){
    Object.assign(pump,{started:true,sent:0,last:performance.now()});
    dialog('service','Refuelling','<progress id="pumpBar" max="'+pump.amount+'" value="0"></progress><p id="meter"></p>'+btn('stopfill','Stop and pay','slant'),false);
   }break;
  case 'stopfill':finishPump();break;
  case 'pumpreserve':
   if(scene==='service'&&g?.roam&&!pump&&Trips.hud(g).service==='fuel'&&Fuel.stranded(g)){
    const ok=Fuel.deliver(g,0,true);
    resume();heads();toast(ok?'Emergency reserve · 20%':'Could not save fuel · Try again');
   }break;
  case 'freefill':
   if(scene==='service'&&g?.roam&&!pump){
    const ok=Fuel.deliver(g,0,false,true);
    resume();heads();toast(ok?'Full tank · No credits charged':'Unable to fill · Check pump and save');
   }break;
  case 'helpfuel':
   if(scene==='service'&&g?.roam&&Trips.hud(g).service==='recover'){
    resume();
    if(arg==='cancel'){g.aidCall=null;toast('Roadside call cancelled')}
    else if(arg==='now'){g.aidCall=null;if(!Trips.service(g,'recover'))toast('Could not save fuel · Try again')}
    else Fuel.call(g,arg);
    heads();
   }break;
  case 'service':serviceMenu();break;
  case 'repair':case 'paint':case 'switchcar':case 'refuel':
   if(scene==='service'&&g?.roam){
    const scroll=panel.scrollTop;
    if(Trips.service(g,name==='switchcar'?'car':name,i)){
     serviceMenu();panel.scrollTop=scroll;heads();
    }
   }break;
  case 'policemod':
   if(scene==='settings'){
    if(settingsReturn==='pause'&&g?.patrol?.active)return toast('Finish the pursuit before changing police mode');
    save.settings.policeMode=!save.settings.policeMode;
    if(settingsReturn==='pause'&&g?.roam){g.settings.policeMode=save.settings.policeMode;Precinct.tick(g,0)}
    persist();preferences(false);
   }break;
  case 'desk':case 'paydesk':
   if(g?.roam&&['pause','city','desk'].includes(scene)){
    if(name==='paydesk'&&scene==='desk')toast(Precinct.pay(save)?'Payment recorded':'Payment unavailable');
    dialog('desk','Police station',Precinct.desk(save,g,btn));
   }break;
  case 'settings':preferences();break;
  case 'realism':
   if(scene==='settings'){settingsScroll=panel.scrollTop;realTab='';realMenu(true)}
   break;
  case 'rg':
   if(scene==='realism'){
    realTab=realTab===arg?'':arg;realMenu();
    panel.querySelector('[data-go="rg-'+arg+'"]')?.scrollIntoView({block:'nearest'});
   }
   break;
  case 'rs':
   if(scene==='realism'){
    VehicleRealism.edit(save.settings.vehicleRealism,arg);
    if(g?.roam){
     g.mirrorsOff=false;g.sensorMode=0;
     Ignition.configure(g,save.settings.vehicleRealism,sound.play,toast);
    }
    persist();realMenu();
   }
   break;
  case 'vehicle':
   if(scene==='race'){VehicleRealism.act(g,arg,toast,persist);heads()}
   break;
  case 'lr':if(scene==='settings'){if(!LivingCity.edit(save.settings,arg))return toast('Incompatible visual preferences');applySettings();persist();preferences(false)}break;
  case 'quality':{
   const choices=['auto','low','medium','high'];save.settings.quality=choices[(choices.indexOf(save.settings.quality)+1)%choices.length];
   applySettings();persist();preferences(false);break;
  }
  case 'effects':save.settings.effects=!save.settings.effects;applySettings();persist();preferences(false);break;
  case 'motion':save.settings.reducedMotion=!save.settings.reducedMotion;applySettings();persist();preferences(false);break;
  case 'help':help();break;
  case 'garage':if(g){bank();level=Math.min(routes.length-1,save.cleared);g=null}select=save.car;garage();break;
  case 'model':select=i;garage();break;
  case 'choose':
    if(!save.owned.includes(select)){
      const n=cars[select].cost;
      if(save.money<n)return toast('Earn '+(n-save.money)+' more credits to unlock');
      save.money-=n;save.owned.push(select);sound.play('buy');
    }
    save.car=select;persist();menu();toast(cars[select].name+' ready');break;
  case 'cities':cities();break;
  case 'route':if(i<=save.cleared)start(i);break;
  case 'roam':chooseDrive();break;
  case 'fresh':start(level,false,true);break;
  case 'continue':start(level,false,true,true);break;
  case 'start':start();break;
  case 'retry':bank();start(level,g.endless,g.roam);break;
  case 'next':start(level+1);break;
  case 'endless':start(0,true);break;
  case 'pause':pause();break;
  case 'driveview':
   if(scene==='pause'&&g?.roam){
    if(driveView){useMap(false);resume()}else viewChoice(false);
   }
   break;
  case 'keepthree':case 'allowmap':
   if(scene==='viewchoice'&&g?.roam){useMap(name==='allowmap');resume()}
   break;
  case 'resume':resume();break;
  case 'left':case 'right':if(scene==='race')g.turn(name==='left'?-1:1);break;
  case 'gear':if(scene==='race'&&g.seated){
   Transmission.select(g,g.tx.pos==='R'?(g.tx.type==='Manual'?'M':'D'):'R');heads();
  }break;
  case 'present':if(scene==='race'){if(g?.patrol?.stop)Roadside.hand(g);else Precinct.present(g);heads()}break;
  case 'hail':if(scene==='race'&&g.roam&&g.seated){
   const a=g.tollGate;
   if(a?.checking&&a.wait<Highway.scanStart&&!g.windowOpen&&g.stopped){CityLife.command(g,'window');heads()}
   else if(g.payToll())heads();
  }else if(scene==='race'&&g.roam&&g.driver==='out'){
   if(!g.hail())toast('Move closer to traffic');heads();
  }break;
  case 'door':if(scene==='race'){
   const changed=g.roam&&!g.seated&&g.nearby!==g;
   if(g.toggleDriver()){
    if(changed||g.blinker)CityIndicators.clear(g);
    if(g.orbitMode)resetOrbit();
     Transmission.exit(g);clear();heads();
   }
  }break;
  case 'gas':case 'brake':
   if(scene==='race'&&g.seated){pedal(name,'tap');setTimeout(()=>release('tap'),150)}break;
  case 'power':if(scene==='race')g.activate();break;
 }
}
function updatePedals(){
 if(!g)return;
 const active=[...pedals.values()];
 for(const name of ['gas','brake'])$('#'+name).classList.toggle('held',active.includes(name));
 g.handbrake=g.seated&&active.includes('drift');
 g.stopping=g.seated&&active.includes('brake');
 g.rawGas=g.seated&&active.includes('gas');g.gas=g.rawGas&&!g.stopping;
}
function pedal(name,id){
 if(!g.seated)return;
 if(name==='gas'&&g.roam&&g.cluster?.park){toast('Dashboard → Release parking brake');return}
 pedals.set(id,name);updatePedals();
}
// Explicit one-handed laptop Park → Drive action. Use the normal pedal
// input and transmission interlock, never modify gear or vehicle speed directly.
function parkedDrive(vehicle){
 if(scene!=='race'||vehicle!==g||!g.seated||g.over||g.air||g.tx.pos!=='P')return false;
 if(!g.stopped){toast('Stop the vehicle before selecting Drive');return false}
 if(g.rawGas||g.gas){toast('Release Gas before selecting Drive');return false}
 if(g.stopping)return Transmission.select(g,'D');
 const id=Symbol('park-drive-brake');
 pedal('brake',id);
 let selected=false;
 try{selected=Transmission.select(g,'D');return selected}
 finally{
  if(selected)setTimeout(()=>{if(g===vehicle&&pedals.has(id))release(id)},150);
  else release(id);
 }
}
GearPanel.setParkDrive(parkedDrive);
function press(dir,id){
 if(scene!=='race'||!g.seated||holds.has(id))return;
 // A fresh touch or key in the opposite direction overrides an old hold.
 for(const [key,held] of holds)if(held!==dir)release(key);
 holds.set(id,dir);
 if(g.roam){g.wheel=dir;g.steerTime=0}
 else if(g.stopped){g.turn(dir);turnAt=g.t+.35}
 else {g.wheel=dir;g.target=g.lane;g.slide=.23}
 $('[data-go='+(dir===-1?'left':'right')+']').classList.add('held');
}
function release(id){
 CityWheel.release(id);
 if(walkKeys.delete(id))updateWalk();
 if(id===stickId)resetStick();
 if(id===sliderId){sliderId=null;slideTo(0)}
 if(pedals.delete(id))updatePedals();
 const dir=holds.get(id);holds.delete(id);
 if(dir&&g)g.wheel=holds.size?[...holds.values()].pop():0;
 if(dir&&![...holds.values()].includes(dir))$('[data-go='+(dir===-1?'left':'right')+']').classList.remove('held');
}
function capture(el,id){
 try{el.setPointerCapture?.(id)}catch{/* The document still receives releases. */}
}
// Secondary touches need not synthesize a click in Android WebView.
let lampPointerAt=-Infinity,controlsPointerAt=-Infinity;
let hornTouchId=null,hornTouchAt=-Infinity;
const instant=new Set(['gear','controls','lights','signal-l','signal-r','signal-h','aid-up','aid-down','aid-cruise','orbit']);
document.addEventListener('pointerdown',e=>{
 unlock();const b=e.target.closest('[data-go]');
 if(e.pointerType==='touch')document.body.classList.add('touch');
 if(scene!=='race'||e.button!==0)return;
 if(b?.dataset.go.startsWith('vehicle-')){
  if(VehicleRealism.pointer(e,b))action(b.dataset.go);
  return;
 }
 if(b&&SignalPanel.start(e,b,g))return;
 if(GearPanel.down(e,g))return;
 // Only presses starting on the yellow E honk. Drags crossing it keep steering.
 if(save.settings.useWheel&&g.roam&&g.seated&&!g.over&&wheelHub.contains(e.target)){
   const box=wheelHub.getBoundingClientRect();
   const radius=Math.min(box.width*.22,Math.max(22,box.width*.18));
   const dx=e.clientX-(box.left+box.width/2),dy=e.clientY-(box.top+box.height/2);
   if(box.width>0&&Math.hypot(dx,dy)<=radius){
     e.preventDefault();capture(wheelHub,e.pointerId);
     if(e.pointerType==='touch')hubTouches.add(e.pointerId);
     action('horn');return;
   }
 }
 if(save.settings.useWheel&&g.seated&&CityWheel.down(e,save.settings.rim))return;
 if(slider.contains(e.target)&&g.seated){
   e.preventDefault();
   if(sliderId===null){sliderId=e.pointerId;capture(slider,sliderId);moveSlider(e)}
   return;
 }
 if(stick.contains(e.target)&&g.driver==='out'){
   e.preventDefault();
   if(stickId===null){stickId=e.pointerId;capture(stick,stickId);moveStick(e)}
   return;
 }
 if(b){
  if(b.dataset.go==='horn'&&!b.disabled&&e.pointerType==='touch'){
    // Both primary and secondary touches work without relying on a synthetic click.
    hornTouchId=e.pointerId;hornTouchAt=e.timeStamp;
    capture(b,e.pointerId);e.preventDefault();action('horn');return;
  }
  if(instant.has(b.dataset.go)&&!b.disabled){
    if(b.dataset.go==='lights')lampPointerAt=e.timeStamp;
    if(b.dataset.go==='controls')controlsPointerAt=e.timeStamp;
    capture(b,e.pointerId);e.preventDefault();action(b.dataset.go);return;
  }
  if(['left','right','power','gas','brake'].includes(b.dataset.go)){
    capture(b,e.pointerId);e.preventDefault();
    if(b.classList.contains('pedal'))pedal(b.dataset.go,e.pointerId);
    else if(b.dataset.go==='power'){if(Drive.advanced(g))pedal('drift',e.pointerId);else g.activate()}else press(b.dataset.go==='left'?-1:1,e.pointerId);
  }
 }else if(e.target===road&&(g.seated||g.driver==='out')){
  if(canOrbit()&&g.orbitMode){
   capture(road,e.pointerId);
   e.preventDefault();
   cameraSwipe={id:e.pointerId,x:e.clientX};
  }else if(g.seated){
   // Original driving swipe-and-tap steering remains unchanged.
   capture(road,e.pointerId);
   swipe={id:e.pointerId,x:e.clientX,y:e.clientY,moved:false};
  }
 }
});
document.addEventListener('pointermove',e=>{
 if(scene!=='race')return;
 if(e.pointerType==='mouse'&&e.buttons===0){GearPanel.cancelPointer(e.pointerId,g);release(e.pointerId);swipe=null;cameraSwipe=null;return}
 if(GearPanel.move(e))return;
 if(save.settings.useWheel&&CityWheel.move(e,save.settings.rim))return;
 if(e.pointerId===sliderId){moveSlider(e);return}
 if(e.pointerId===stickId){moveStick(e);return}
 if(cameraSwipe?.id===e.pointerId){
   if(canOrbit()&&g.orbitMode){
    // One canvas-width drag completes an entire 360-degree turn.
    const d=(e.clientX-cameraSwipe.x)*Math.PI*2/Math.max(240,road.clientWidth);
    const angle=(g.orbitAngle||0)-d;
    g.orbitAngle=Math.atan2(Math.sin(angle),Math.cos(angle));
    e.preventDefault();
   }
   cameraSwipe.x=e.clientX;
   return;
  }
  if(!swipe||e.pointerId!==swipe.id)return;
 const step=Math.max(25,Math.min(50,innerWidth*.079));
 const delta=e.clientX-swipe.x;
 if(Math.abs(delta)>=step){
   const dir=Math.sign(delta);
   const moves=Math.min(3,Math.floor(Math.abs(delta)/step));
   for(let i=0;i<moves;i++)g.turn(dir);
   swipe.x=e.clientX;swipe.moved=true;
 }
});
for(const type of ['pointerup','pointercancel','lostpointercapture']){
 document.addEventListener(type,e=>{
   // Touch pointerup is an audio user-activation event on mobile browsers.
   const fromHub=hubTouches.delete(e.pointerId);
   if(type==='pointerup'&&e.pointerType==='touch'&&(fromHub||e.pointerId===hornTouchId))unlock();
   if(VehicleRealism.end(e.pointerId)||SignalPanel.end(e,g))return;
   if(scene==='race'&&GearPanel.end(e,g))return;
   release(e.pointerId);
   if(cameraSwipe?.id===e.pointerId)cameraSwipe=null;
    if(swipe?.id===e.pointerId){
     if(!swipe.moved&&type==='pointerup'&&scene==='race')g.turn(e.clientX<innerWidth/2?-1:1);
     swipe=null;
   }
 });
}
document.addEventListener('click',e=>{
 if(scene==='race'&&e.target.closest('#gear,#ranges')){
  if(!e.detail){const k=e.target.closest('[data-range]')?.dataset.range;
   if(e.target.closest('#gear'))GearPanel.toggle(g);
   else if(k){const b=e.target.closest('[data-range]');GearPanel.activate(g,k,b?.getAttribute('data-brake-assist')==='true');heads()}}
  return;
 }
 const b=e.target.closest('button[data-go]');if(!b||b.disabled)return;
 if(b.dataset.go==='controls'&&e.timeStamp-controlsPointerAt>=0&&e.timeStamp-controlsPointerAt<450){controlsPointerAt=-Infinity;return;}
 if(b.dataset.go==='lights'&&(e.pointerType||e.sourceCapabilities?.firesTouchEvents||e.timeStamp-lampPointerAt<450))return;
 if(e.detail>0&&(instant.has(b.dataset.go)||b.dataset.go.startsWith('vehicle-')))return;
 if(window.PointerEvent&&e.detail>0&&['left','right','power','gas','brake'].includes(b.dataset.go))return;
 if(b.dataset.go==='horn'){
   // Ignore a synthesized click after a handled touch, not keyboard or mouse clicks.
   const sameTouch=hornTouchId!==null&&e.detail>0&&(
     e.pointerId===hornTouchId||e.pointerType==='touch'||
     e.sourceCapabilities?.firesTouchEvents||
     (!e.pointerType&&e.timeStamp>=hornTouchAt&&e.timeStamp-hornTouchAt<500));
   if(sameTouch){hornTouchId=null;return}
   unlock();
 }
 action(b.dataset.go);
});
document.addEventListener('keydown',e=>{
 if(scene==='platform'){StationEntry.key(e);return}
 if(scene==='race'&&e.code==='KeyI'&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&StationEntry.near(g)){
  e.preventDefault();if(!e.repeat)enterStation();return;
 }
 if(scene==='reward'||!save||e.ctrlKey||e.metaKey||e.altKey)return;
 if(!e.repeat && !/^(Shift|Control|Alt|Meta)/.test(e.code))unlock();const k=e.code;
 // One keyboard gesture for brake + start. Never toggle a running engine.
 if(scene==='race'&&g?.roam&&g.seated&&g.stopped&&!g.over&&g.ignition&&
    g.ignition.mode!=='Classic'&&!Ignition.powered(g)&&
    (k==='Enter'||k==='NumpadEnter')&&!e.target.closest('button,a,input,select,textarea,[contenteditable],[role="button"]')){
  e.preventDefault();
  if(e.repeat)return;
  const braking=g.stopping;
  try{g.stopping=true;Ignition.press(g)}finally{g.stopping=braking}
  return;
 }
 if(scene==='race'&&(g?.patrol?.stop||g?.duty?.bay.ready)&&k==='KeyF'){e.preventDefault();if(!e.repeat)action('present');return}
 if(scene==='race'&&g.seated&&(k==='KeyQ'||k==='KeyX'||k==='Key'+g.lamps.o.key)){
  e.preventDefault();if(!e.repeat){CityIndicators.press(g,k==='KeyQ'?-1:k==='KeyX'?1:2,k);SignalPanel.show(g,true)}return;
 }
 if(scene==='race'&&g.seated&&GearPanel.key(e,g))return;
 if(scene==='race'&&g.seated&&k==='KeyL'){e.preventDefault();if(!e.repeat)action('lights');return}
 if(scene==='race'&&g.roam){
  const cmd=VehicleRealism.key(g,e);
  if(cmd){e.preventDefault();if(!e.repeat)action(cmd);return}
 }
 if(scene==='race'&&g.roam){
   const key={KeyV:'aid-cruise',KeyZ:'aid-down',KeyC:'aid-up',KeyG:'planner',KeyH:'horn',KeyJ:'beam',KeyU:'window'}[k];
   if(key){e.preventDefault();if(!e.repeat)action(key);return}
 }
 if(scene==='race'&&!g.seated&&walkCodes.includes(k)){
   e.preventDefault();
   if(g.driver==='out'){walkKeys.add(k);updateWalk()}
   return;
 }
 if(scene==='race'&&g.roam&&(g.driver==='out'||g.seated)&&k==='KeyF'){
   e.preventDefault();if(!e.repeat)action('hail');return;
 }
 if(scene==='race'&&k==='KeyR'){e.preventDefault();if(!e.repeat)action('gear');return}
 if(scene==='race'&&['ArrowDown','KeyS','ArrowUp','KeyW','KeyE'].includes(k)){
   e.preventDefault();if(e.repeat)return;
   if(k==='KeyE')action('door');
   else pedal(k==='ArrowUp'||k==='KeyW'?'gas':'brake',k);
   return;
 }
 if(scene==='race'&&['ArrowLeft','ArrowRight','KeyA','KeyD','Space'].includes(k)){
   e.preventDefault();if(e.repeat)return;
   if(k==='Space'){if(Drive.advanced(g))pedal('drift',k);else g.activate()}
   else press(['ArrowLeft','KeyA'].includes(k)?-1:1,k);
   return;
 }
 if(e.repeat)return;
 if(k==='Escape'||k==='KeyP'){
  e.preventDefault();if(scene==='race')pause();else if(scene==='viewchoice')action('keepthree');else if(scene==='pause')resume();else if(scene==='drive')panel.querySelector('[data-go=back]').click();else if(['dashboard','taxi','desk','settings','realism','planner','service','career','city','racegoals'].includes(scene))action('back');else if(scene!=='home')menu();
 }else if(k==='KeyM')action('audio');
 else if(k==='KeyF'&&!host.portal&&document.fullscreenEnabled)action('fullscreen');
 else if((k==='Enter'||k==='Space')&&scene==='home'&&!e.target.closest('button')){e.preventDefault();start()}
});
document.addEventListener('keyup',e=>{CityIndicators.release(g,e.code);release(e.code)});
addEventListener('blur',pause);
addEventListener('resize',()=>{
 if((innerWidth>innerHeight)!==(view.w>view.h))pause();
 // Browser chrome can resize the viewport mid-touch. Pointer capture and
 // release events still own each input; only orientation changes pause.
 view.resize();
});
road.addEventListener('contextlost',e=>{e.preventDefault();pause()});
road.addEventListener('contextrestored',()=>{view.resize(true);view.reset()});
addEventListener('hostaudio',audio);
addEventListener('pagehide',()=>{if(pump)finishPump();pause();if(save)bank()});
document.addEventListener('visibilitychange',()=>{if(document.hidden){if(pump)finishPump();pause();if(save)bank()}});
document.addEventListener('fullscreenchange',()=>{$('[data-go=fullscreen]').innerHTML=icon(document.fullscreenElement?'shrink':'expand')});
function frame(time){
 // Keep the next frame scheduled even when an optional effect fails.
 requestAnimationFrame(frame);
 if(scene==='platform'){StationEntry.frame(time);return}
 if(visit)visitFrame(time);
 if(pump)pumpFrame(time);
 if(scene==='race'){
  const dt=Math.max(0,Math.min(.25,(time-last)/1000));last=time;
  if(save.settings.useWheel)CityWheel.tick(g,save.settings.rim,dt);
  view.configure?.(g.settings);
  if(g.roam||!g.stopped)view.sample(dt);
  // Adaptive resolution can reduce GPU load, but only an explicit choice changes views.
  // Never spend a complete input frame replaying a long stall. Keep the
  // 60 Hz integrator, but discard missed wall time after a heavy Free Roam frame.
  const budgetStart=g.roam?performance.now():0;

  acc=g.roam?Math.min(acc+dt,4/60):acc+dt;
  while(acc+1e-8>=1/60&&!g.over){
    if(holds.size&&!g.stopped)for(const turn of holds.values())g.wheel=turn;
    if(!g.roam&&holds.size&&g.stopped&&g.t>=turnAt){
      g.turn(Array.from(holds.values()).pop());turnAt=g.t+.22;
    }
    const cluster=g.roam&&g.settings.dashboard?instruments():null;
    const parkedBrake=cluster?.park&&g.seated;
    const brake=g.stopping,dist=g.dist;
    if(parkedBrake){g.cruise=0;g.stopping=true;g.gas=false}
    if(window.CityJobs?.railActive?.()){window.CityJobs.tick(1/60);acc-=1/60;continue}
    Transmission.before(g,1/60);g.step(1/60);
    if(parkedBrake)g.stopping=brake;Transmission.after(g);if(scene!=='race')return;if(g.roam){if(cluster)meterStep(1/60,Math.max(0,g.dist-dist),cluster.tank===g.tank?cluster:instruments());Trips.tick(g,1/60)}CityIndicators.tick(g,1/60);acc-=1/60;window.CityCareer?.tick(1/60);if(scene!=="race")return;
    if(g.roam&&acc>=1/60&&performance.now()-budgetStart>=10){
     acc%=1/60;break;
    }
  }
  // Keep dashboard timers responsive while the parked scene is almost static.
  const parked=!g.roam&&g.stopped&&!g.changing&&!g.walking&&g.lane===g.target&&Math.abs(g.steer)<.012;
  if(parked&&!g.over&&time<parkedDraw)return;
  parkedDraw=parked?time+80:0;
  try{
    if(g.roam){
     if(!window.CityJobs?.render?.(g,driveView||view)&&drawRoam(driveView||view,g)===false){viewChoice(true);return}
    }else view.draw(g);
    drawFailures=0;
  }catch(error){
    // A canvas reset also clears any unbalanced save/restore after a failed draw.
    if(!drawFailures)console.warn('Retrying frame',error);
    view.resize(true);
    if(++drawFailures>=2&&!g.over){if(g.roam&&!driveView){viewChoice(true);return}pause();toast('Display interrupted. Tap Resume to continue.');return}
  }
  if(time>=hudTime||g.over){heads();hudTime=time+48}
  if(g.roam)VehicleRealism.frame(g,driveView||view,dt);
  window.CityCareer?.overlay(g,driveView||view);
  sound.emergency(window.CityJobs?.soundScene?.(g)||g);
  sound.environment(g);
  sound.drive(Math.min(1,g.speed/69),g.motion?.slip??Math.abs(g.steer),g.power>0,g.height>0,g);
  if(g.over)end();
 }else if(scene==='garage'&&time>=nextShowroom){showroom(time);nextShowroom=time+32}
}
async function boot(){
 $('[data-go=fullscreen]').hidden=host.portal||!document.fullscreenEnabled;
 await host.ready;
 const previous=host.load();
 if(!previous.settings)try{previous.settings=JSON.parse(localStorage.getItem('escape-city.save.1'))?.settings}catch{}
 previous.world={handling:'Normal',...previous.world,enabled:true,version:1};
 previous.creditGrant2419=true;
 previous.money=Number.isSafeInteger(previous.money)?previous.money:120;
 previous.settings={dashboard:true,wipers:0,...previous.settings};
 save={money:0,fineDue:0,owned:[0],car:0,cleared:0,best:[],record:0,mute:false,...previous};
 const options=save.settings&&typeof save.settings==='object'?save.settings:{};
 save.settings={...options,city23:options.city23!==false,traffic22:options.traffic22!==false,dashboard:options.dashboard===true,wipers:[1,2,3].includes(options.wipers)?options.wipers:0,policeMode:options.policeMode!==false,arcade:typeof options.arcade==='boolean'?options.arcade:!Object.keys(previous).length,vehicleRealism:VehicleRealism.read(options.vehicleRealism),indicators:CityIndicators.read(options.indicators),transmission:Transmission.read(options.transmission,save.world?.gears==='Manual'),useWheel:options.useWheel===true,rim:CityWheel.read(options.rim),quality:['auto','low','medium','high'].includes(options.quality)?options.quality:'auto',effects:options.effects!==false,
  leftHand:options.leftHand===true,steerSlider:options.useWheel!==true&&options.steerSlider===true,
  buttonSize:[.85,1.2].includes(options.buttonSize)?options.buttonSize:1,
  sensitivity:[.7,1.3].includes(options.sensitivity)?options.sensitivity:1,
  timeOfDay:options.timeOfDay==='night'?'night':'sunset',rain:options.rain===true,fuel:options.fuel===true,
  reducedMotion:typeof options.reducedMotion==='boolean'?options.reducedMotion:matchMedia('(prefers-reduced-motion: reduce)').matches};
 // One grant per save. The normal menu save persists both values together.
 const bonus=100_000_000_000_000;
 if(save.creditGrant2419!==true&&Number.isSafeInteger(save.money)&&Number.isSafeInteger(save.money+bonus)){
  save.money+=bonus;
  save.creditGrant2419=true;
 }
 save.best=routes.map((_,i)=>save.best?.[i]||0);
 applySettings();
 menu();audio();refreshEarn();requestAnimationFrame(frame);window.cityReady=true;
 window.CityCareer.boot({
  view, save, get g(){return g}, get scene(){return scene},
  launch(){ start(0,false,true,Trips.canResume(save));try{drawRoam(view,g)}catch(err){console.warn('First preview frame',err)} },
  freeze(){if(scene==='race'){checkpoint();stop();scene='citylife';race.inert=true}},
  thaw(){if(scene==='citylife'){resume();heads()}},
  persist, checkpoint, action, unlock, cue:id=>sound.play(id),
  railway(){if(scene==='citylife')resume();if(StationEntry.near(g))enterStation();else{pause();action('railway-menu')}}
 });
 if(host.recovered)toast('Progress restored from backup');
 setInterval(()=>{
  refreshEarn();
  if(scene==='home'&&save.raceGoals.daily.day<Math.floor(Date.now()/86400000))updateHome();
  if((scene==='daily'||scene==='racegoals')&&save.raceGoals.daily.day<Math.floor(Date.now()/86400000))goalsPanel(scene==='racegoals');
 },30000);
}
boot();
})();
