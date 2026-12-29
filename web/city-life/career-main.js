// The shell is included only by career.html. ECD controls continue to own every driving input.
window.CityCareer=(()=>{
 'use strict';
 const $=id=>document.getElementById(id);
 const esc=s=>String(s??'').replace(/[&<>"']/g,v=>'&#'+v.charCodeAt(0)+';');
 const button=(id,label,desc='',cls='')=>'<button type="button" class="cl-card '+esc(cls)+'" data-action="'+esc(id)+'"><b>'+esc(label)+'</b>'+(desc?'<small>'+esc(desc)+'</small>':'')+'</button>';
 const tabs={home:'Overview',play:'Challenges',jobs:'Work',city:'City',garage:'Workshop',book:'Profile',net:'Friends'};
 let bridge,api,profile,s,panel,body,hud,actionBtn,nav,toast,timer,tab='home',modules,ready=false,elapsed=0,update=0,owner='',lastRoute='',leaving=false;
 const rank=()=>['Rookie','City regular','Specialist','Professional','Veteran','City legend'][Math.min(5,Math.floor(s.xp/200))];
 const grid=(...items)=>'<div class="cl-grid">'+items.filter(Boolean).join('')+'</div>';
 function toastMsg(message){
   toast.textContent=String(message);toast.hidden=false;
   clearTimeout(timer);timer=setTimeout(()=>toast.hidden=true,3300);
 }
 const active=()=>Object.values(modules).find(m=>m.goal?.()||m.active?.());
 const netGoal=()=>{const item=CityNetwork.goal();return item&&{x:item.x,z:item.y,name:item.name,yaw:item.a}};
 function goal(){return active()?.goal?.()||netGoal()}
 function start(next){
   for(const [k,m] of Object.entries(modules))if(k!==next)m.cancel?.();
   owner=next;Trips.guide(bridge.g,null);lastRoute='';
 }
 function home(){
   const w=s.weekly;
   const target=goal();
   const goalText=target?'Continue to '+target.name:CityJobs.railActive()?'Continue train service':'Explore the city';
   return '<section class="cl-hero"><div><small>LEVEL '+(1+Math.floor(s.xp/100))+' · '+rank().toUpperCase()+'</small><h2>'+esc(Chase.cars[s.car].name)+'</h2>'+
    '<progress max="100" value="'+(s.xp%100)+'"></progress><p>'+s.xp+' XP · '+(100-s.xp%100)+' to next level</p></div><canvas width="430" height="205" id="cl-ride" aria-hidden="true"></canvas></section>'+
    grid(button('drive',goalText,'Drive · O opens City Life · Y interacts','hot'),
    button('tab:jobs','Choose a shift','10 professions · Work vehicles provided'),
    button('tab:play','Explore & compete','Clues, postcards, driving tests and time trials'),
    button('tab:city','Find a place','Homes, dealerships, public transport and shops'),
    button('tab:garage','Look after your car','Paint, decals, washing and vehicle care'),
    button('tab:book',profile.challenge(),w.paid?'Weekly reward collected':w.count+' completed · '+(w.metres/1000).toFixed(1)+' km · 250 cr'))+
    '<p class="cl-note">Career progress stays on this device. Choose a shift or challenge to set a destination. Use the original driving controls and stop at each marker.</p>';
 }
 function ledger(){
   const achievements=[...s.badges];
   if(Object.keys(s.city.houses||{}).length)achievements.push('Homeowner');
   const badges=achievements.map(a=>'<span>'+esc(a)+'</span>').join('');
   return '<h3>'+rank()+' · '+s.xp+' XP</h3><p>'+s.completed+' activities · '+(s.metres/1000).toFixed(2)+' km · '+s.owned.length+' vehicles · '+profile.status()+'</p>'+
    '<div class="cl-badges">'+(badges||'Complete a drive to earn your first badge.')+'</div>'+
    '<h3>Weekly reward · '+profile.challenge()+'</h3><p>'+(s.weekly.paid?'Collected':'250 cr + 80 XP')+' · Resets Monday UTC. Compare weekly times in Ghost Run.</p>'+
    '<h3>Bank · '+s.bank+' cr</h3>'+grid(button('deposit','Deposit 100 cr'),button('withdraw','Withdraw 100 cr'),button('save','Save progress',profile.status()))+
    '<h3>Recent transactions</h3>'+s.ledger.map(a=>'<div class="cl-line"><span>'+esc(a.label)+'</span><b>'+(a.delta>=0?'+':'')+esc(a.delta)+' cr</b></div>').join('');
 }
 function render(reset=false){
   if(!panel||panel.hidden)return;
   const oldTop=body.scrollTop,focus=document.activeElement?.dataset?.action;
   $('cl-wallet').textContent=s.cash.toLocaleString('en-US')+' cr';
   nav.querySelectorAll('button').forEach(b=>b.setAttribute('aria-current',String(b.dataset.action==='tab:'+tab)));
   body.innerHTML=tab==='home'?home():tab==='book'?ledger():tab==='net'?CityNetwork.menu():modules[tab].menu();
   const canvas=$('cl-ride');
   if(canvas)CityGarage.preview(canvas);
   modules[tab]?.mounted?.(body);
   body.scrollTop=reset?0:oldTop;
   if(focus&&!reset)Array.from(body.querySelectorAll('[data-action]')).find(b=>b.dataset.action===focus)?.focus({preventScroll:true});
 }
 function refresh(){render(false)}
 function open(next='home'){
   if(!Object.prototype.hasOwnProperty.call(tabs,next))next='home';
   if(!['citylife','race'].includes(bridge.scene))return;
   if(panel.hidden){bridge.freeze();hud.hidden=true;panel.hidden=false;panel.inert=false}
   tab=next;render(true);
   nav.querySelector('[aria-current=true]')?.scrollIntoView({block:'nearest',inline:'nearest'});
   $('cl-drive').focus({preventScroll:true});
 }
 function close(){
   if(panel.hidden)return;
   panel.hidden=true;body.replaceChildren();
   bridge.thaw();hud.hidden=false;updateHUD();
 }
 function persist(){
   bridge.save.money=s.cash;
   return profile.persist();
 }
 function checkpoint(){
   if(!ready)return;
   persist();bridge.checkpoint();
 }
 function driveCar(index){
   if(!s.owned.includes(index)||!Chase.cars[index])return false;
   if(CityJobs.active())CityJobs.cancel();
   const g=bridge.g;
   CityGarage.storeCar();
   s.car=index;g.car=index;g.bodyType='car';bridge.save.car=index;bridge.save.owned=s.owned.slice();
   CityGarage.select();
   checkpoint();return true;
 }
 function leave(restart=false){
   if(leaving)return;
   leaving=true;
   for(const m of Object.values(modules))m.exit?.();
   CityNetwork.stop();
   checkpoint();
   if(restart){delete bridge.save.trip;bridge.persist();location.replace('career.html')}
   else location.replace('../index.html');
 }
 function handle(action){
   bridge.unlock();
   if(action==='open'){open(owner||'home');return}
   if(action==='interact'){const m=Object.values(modules).find(m=>m.prompt?.());m?.action?.();updateHUD();return}
   if(action==='drive'){close();return}
   if(action==='exit'){leave();return}
   if(action==='save'){checkpoint();toastMsg(profile.status());return}
   if(action==='deposit'||action==='withdraw'){
     if(!profile.transfer(action==='deposit'?100:-100))toastMsg('You need 100 credits in the source account.');
     persist();refresh();return
   }
   const [kind,id]=action.split(':');
   if(kind==='tab'){open(id);return}
   if(kind==='net'){CityNetwork.click(action);return}
   const key={job:'jobs',city:'city',tour:'play',shop:'garage'}[kind];
   if(key){modules[key].click(action);if(!panel.hidden&&key===tab)refresh()}
 }
 function updateHUD(){
   hud.hidden=bridge.scene!=='race';
   if(hud.hidden)return;
   const m=active(),p=m?.goal?.()||netGoal(),g=bridge.g,point=g.driver==='out'?g.walker:g;
   let prompt='',hint=m?.hint?.()||CityNetwork.hint()||'';
   for(const mod of Object.values(modules))if((prompt=mod.prompt?.()))break;
   actionBtn.hidden=!prompt;
   if(prompt&&actionBtn.textContent!==prompt)actionBtn.textContent=prompt;
   let title='City Life · '+s.cash+' cr';
   if(p){
     const dx=p.x-point.x,dz=p.z-point.z,angle=Math.atan2(dx,dz)-(g.onFoot?g.cam:g.yaw);
     const dir=['↑','↗','→','↘','↓','↙','←','↖'][(Math.round(angle*4/Math.PI)+80)%8]||'•';
     title=dir+' '+Math.round(Math.hypot(dx,dz))+' m · '+p.name;
   }
   if($('cl-name').textContent!==title)$('cl-name').textContent=title;
   if($('cl-hint').textContent!==hint)$('cl-hint').textContent=hint;
   if(!m)owner='';
   const route=p?p.x+','+p.z:'';
   if(route!==lastRoute){
     Trips.guide(g,p);
     lastRoute=route;
   }
 }
 function tick(dt){
   if(!ready)return;
   const g=bridge.g;
   elapsed+=dt;
   profile.travel(Math.abs(g.speed)*dt);
   for(const mod of Object.values(modules))mod.tick?.(dt);
   CityNetwork.tick(dt,{x:g.x,y:g.z,a:g.yaw,speed:g.speed});
   if(elapsed>=6){elapsed=0;profile.milestones();persist()}
 }
 function draw(batch,add,g){
   if(!ready)return;
   if(g.cityVisit){CityDistrict.draw(batch,add,g);return}
   const p=goal();
   if(p&&Math.hypot(p.x-g.x,p.z-g.z)<175){
     add({x:p.x,z:p.z,yaw:0,lift:g.settings?.reducedMotion?0:.12*Math.sin(g.t*3)},batch.mesh('city-life-marker',box=>{
       for(let i=0;i<5;i++)box(0,3.2+i*.24,0,.32+i*.38,.25,.32+i*.38,i===4?0xe8fff9:0x15edbc);
       box(0,4.6,0,.6,.6,.6,0xf9d258);
     }));
   }
   for(const m of Object.values(modules))m.draw?.(batch,add,g);
   for(const v of CityNetwork.peers()){
     const a={x:v.x,z:v.y,yaw:v.a,car:1,paint:1,speed:1};
     if(Math.hypot(a.x-g.x,a.z-g.z)>160)continue;
     add(a,batch.auto(a,true));
     add(a,batch.mesh('room-peer',box=>{box(0,2.45,0,1.25,.19,.19,0x61ffff);box(0,2.45,0,.19,.19,1.25,0x61ffff)}));
   }
 }
 function overlay(g,view){
   if(!ready)return;
   CityJobs.overlay?.(g,view);
   CityGarage.overlay?.(g,view);
   const now=performance.now();
   if(now>=update){update=now+125;updateHUD()}
 }
 function key(e){
   if(!ready||e.metaKey||e.ctrlKey||e.altKey||$('cd-visit'))return;
   if(!panel.hidden){
     if(e.key==='Escape'){e.preventDefault();close()}
     else if(e.key==='Tab'){
       const all=Array.from(panel.querySelectorAll('button:not([disabled]),input,select')).filter(b=>b.getClientRects().length);
       if(e.shiftKey&&document.activeElement===all[0]){all.at(-1)?.focus();e.preventDefault()}
       else if(!e.shiftKey&&document.activeElement===all.at(-1)){all[0]?.focus();e.preventDefault()}
     }
     e.stopImmediatePropagation();return;
   }
   if(bridge.scene!=='race'||e.target.closest('input,textarea'))return;
   if(e.code==='KeyO'||(e.code==='KeyY'&&!actionBtn.hidden)){
     if(VehicleRealism.key(bridge.g,e))return;
     e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)handle(e.code==='KeyO'?'open':'interact');return;
   }
   if(CityJobs.railActive()&&!['KeyW','KeyS','ArrowUp','ArrowDown','KeyP','Escape','KeyM','KeyH'].includes(e.code))e.stopImmediatePropagation();
 }
 function boot(driver){
   bridge=driver;
   const begin=()=>{
     document.body.insertAdjacentHTML('beforeend',`<div id="cl-hud" hidden><button data-action="open" aria-label="Open City Life" aria-keyshortcuts="O"><b id="cl-name"></b><small id="cl-hint"></small></button><button data-action="interact" aria-keyshortcuts="Y" hidden></button></div>
      <section id="cl-panel" role="dialog" aria-modal="true" aria-label="City Life Career" hidden><div class="cl-shell">
      <header><div><small>ESCAPE CITY DRIFT</small><h1>City Life</h1></div><strong id="cl-wallet"></strong><button data-action="exit">Exit</button><button class="hot" data-action="drive" id="cl-drive">Drive →</button></header>
      <nav id="cl-tabs" aria-label="City Life"></nav><div id="cl-body"></div></div></section>
      <div role="status" id="cl-toast" hidden></div>`);
     panel=$('cl-panel');body=$('cl-body');hud=$('cl-hud');actionBtn=hud.lastElementChild;nav=$('cl-tabs');toast=$('cl-toast');
     nav.innerHTML=Object.entries(tabs).map(([k,v])=>'<button data-action="tab:'+k+'">'+v+'</button>').join('');
     profile=LifeProfiles.load(toastMsg);s=profile.save;
     bridge.save.car=s.car;bridge.save.owned=s.owned.slice();bridge.save.money=s.cash;
     const saveDrive=cityHost.save.bind(cityHost);
     cityHost.save=data=>{
       if(ready&&Number.isSafeInteger(data.money)&&data.money>=0&&s.cash!==data.money){s.cash=data.money;profile.persist()}
       return saveDrive(data)
     };
     if(bridge.save.trip){bridge.save.trip.car=s.car;bridge.save.trip.bodyType='car'}
     bridge.launch();
     CityNetwork.tick(0,{x:bridge.g.x,y:bridge.g.z,a:bridge.g.yaw,speed:0});
     modules={jobs:CityJobs,play:CityTours,city:CityDistrict,garage:CityGarage};
     api={...profile,g:bridge.g,view:bridge.view,drive:bridge.save,escape:esc,button,start,goal,driveCar,notice:toastMsg,open,close,refresh,persist,railway(){
       panel.hidden=true;body.replaceChildren();bridge.railway();
     },earn(...a){const ok=profile.earn(...a);bridge.save.money=s.cash;return ok},
     spend(...a){const ok=profile.spend(...a);bridge.save.money=s.cash;return ok},cue:bridge.cue};
     for(const m of Object.values(modules))m.init?.(api);
     window.cityRefresh=()=>{if(tab==='net')refresh()};window.cityNotice=toastMsg;
     for(const node of [hud,panel])node.addEventListener('click',e=>{
       const b=e.target.closest('button[data-action]');if(b&&!b.disabled){e.stopPropagation();handle(b.dataset.action)}
     });
     window.addEventListener('keydown',key,true);
     window.addEventListener('pagehide',()=>{if(!leaving){CityGarage.storeCar();checkpoint()}});
     document.addEventListener('visibilitychange',()=>{if(document.hidden)checkpoint()});
     new MutationObserver(()=>{hud.hidden=bridge.scene!=='race'}).observe($('overlay'),{attributes:true,attributeFilter:['hidden']});
     ready=true;open('home');
   };
   if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',begin,{once:true});else setTimeout(begin,0);
 }
 return {boot,tick,draw,overlay,get ready(){return ready},exit:()=>leave(),restart:()=>leave(true),
   event(type,data){if(ready){CityTours.event(type,data);CityGarage.event(type,data)}}};
})();
