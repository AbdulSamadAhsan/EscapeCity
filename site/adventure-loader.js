// Ship Adventure as a same-origin deferred script. No inline script execution.
'use strict';
try {
  const style=document.createElement('style');
  style.setAttribute('data-adventure','style');
  style.textContent="/* Optional Adventure UI. Scoped styles; leaves the game's existing UI untouched. */\n#home #adventureStart{display:flex;width:100%;min-height:36px;max-height:54px;background:linear-gradient(120deg,#164b55,#14505a 55%,#2c2a69);border-color:#9cf9d6;color:#e7fffb;font-size:clamp(12px,1.62vw,18px);padding:5px 7px;box-shadow:0 2px 9px #060b19b6}\n#home #adventureStart>span{display:flex;flex-direction:column;gap:3px;line-height:1.07}\n#home #adventureStart small{font:600 clamp(10px,1.03vw,13px)/1.1 Chakra,sans-serif;letter-spacing:0;text-transform:none;color:#b8ffe8}\n#race #adventureHud{position:absolute;right:max(10px,var(--edge));bottom:max(24%,120px);z-index:3;box-sizing:border-box;width:min(232px,34vw);min-width:160px;padding:9px;display:grid;gap:5px;background:#0c1934e8;border:1px solid #6cebd3;border-radius:13px;color:#f0fffd;box-shadow:0 5px 20px #0c0222ab;font:700 12px/1.25 Chakra,system-ui,sans-serif;pointer-events:auto}\n#race #adventureHud[hidden]{display:none!important}\n#adventureHud .adventure-hud-info{display:grid;gap:4px}\n#adventureHud .adventure-title{font-size:13px;color:#8ffff0}\n#adventureHud .adventure-detail{font-size:11px;max-height:3.8em;overflow:hidden}\n#adventureHud .adventure-plate{font-size:10px;color:#fbd48c;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n#adventureHud .adventure-hud-actions{display:flex;flex-wrap:wrap;gap:5px}\n#adventureHud button{font:700 11px/1.15 Chakra,system-ui,sans-serif;min-height:32px;padding:5px 8px;border:1px solid #6cebd3;border-radius:8px;background:#18385e;color:white;flex:auto}\n#adventureHud #adventureCollect{border-color:#efc36f;background:#493825}\n#game #adventureHub{position:fixed;inset:0;z-index:12;display:grid;place-items:center;background:#080c1ad9;padding:clamp(8px,3vh,28px);color:#e9fff9;font:600 14px/1.42 system-ui,sans-serif;pointer-events:auto;touch-action:pan-y}\n#game #adventureHub[hidden]{display:none!important}\n#adventureHub .adventureHubPanel{width:min(680px,100%);max-height:95%;overflow:auto;overscroll-behavior:contain;position:relative;background:linear-gradient(140deg,#123049,#15172c 64%);border:2px solid #69dfd0;border-radius:17px;box-shadow:0 10px 65px #000d;padding:clamp(12px,2.5vw,20px);color:#f6fff9}\n#adventureHub .adventureHubPanel>header{display:flex;justify-content:space-between;gap:14px;align-items:center}\n#adventureHub h2{font:800 clamp(23px,3.5vw,34px)/1.1 Chakra,system-ui,sans-serif;color:#a9fff0;margin:0}\n#adventureHub h3{font:800 19px/1.2 Chakra,system-ui,sans-serif;color:#fff;margin:0}\n#adventureHub .adventureHubCount{font:600 12px/1.3 system-ui,sans-serif;color:#ffd985;display:block;margin:5px 0}\n#adventureHub #adventureHubClose{width:40px;height:40px;flex:none;border-radius:10px;border:1px solid #90cccc;font-size:20px;background:#25394c;color:white}\n#adventureHub .adventureTabs{position:static;inset:auto;display:flex;flex-direction:row;flex-wrap:wrap;align-items:center;width:100%;gap:6px;margin:12px 0 14px}\n#adventureHub .adventureTabs button{flex:auto;min-width:91px;min-height:34px;padding:6px;border-radius:9px;border:1px solid #52959a;background:#18384d;color:#eafff6;font-size:12px}\n#adventureHub .adventureTabs button[aria-current=page]{background:#27766c;color:#fff;border-color:#8ffff0}\n#adventureHub .adventureHubBody{display:grid;gap:10px;overflow:visible}\n#adventureHub .adventure-card{background:#141f38;border:1px solid #487079;border-radius:12px;padding:12px;display:grid;gap:6px}\n#adventureHub .adventure-card strong{font-size:16px;color:#fff}\n#adventureHub .adventure-card p{margin:0;color:#c6e6e0;font-size:13px;line-height:1.45}\n#adventureHub .adventure-card small{font-size:11px;color:#a6ffdf}\n#adventureHub button[data-adventure]{position:relative;transform:none;display:inline-flex;gap:6px;border:1px solid #67dbc8;background:#1d585a;color:#fff;border-radius:8px;font:700 12px/1.3 system-ui,sans-serif;padding:8px 10px;min-height:35px;width:fit-content;max-width:100%;text-align:left}\n#adventureHub button[data-adventure]:disabled{opacity:.52;cursor:default}\n#adventureHub .adventure-options{display:flex;gap:7px;flex-wrap:wrap}\n#adventureHub .adventure-hint{color:#e3ddbb;margin:0 0 5px;font-size:13px}\n#adventureHub .adventure-active{background:#2a3d45;border:1px solid #ffdc84;border-radius:10px;padding:10px;display:flex;flex-wrap:wrap;align-items:center;gap:10px;justify-content:space-between}\n#adventureHub .adventure-collect{grid-template-columns:minmax(100px,1fr) auto;align-items:center}\n#adventureHub .adventure-collect small{grid-column:1}\n#adventureHub .adventure-collect button{grid-column:2;grid-row:1/span 2}\n#adventureHub .adventure-plate-label{display:grid;gap:4px;font-size:12px;color:#b9fff0}\n#adventureHub .adventure-plate-label input{background:#0f1c33;border:1px solid #68b1a9;border-radius:8px;color:#fff;font:800 17px/1.2 monospace;text-transform:uppercase;letter-spacing:1px;padding:9px;max-width:180px;user-select:text}\n#adventureHub .adventure-preview{border:1px solid #7eeedc;border-radius:14px;padding:14px;background:linear-gradient(135deg,#104563,#19183d);display:grid;gap:8px;justify-items:center}\n#adventureHub .adventure-preview[data-theme=sunset]{background:linear-gradient(135deg,#694219,#2e2841)}\n#adventureHub .adventure-preview[data-theme=forest]{background:linear-gradient(135deg,#164d38,#1e2948)}\n#adventureHub .adventure-preview-car{background:var(--paint,#49dbce);border-radius:28px 28px 16px 16px;border:3px solid #fff8c6;box-shadow:0 7px 0 #0c1837;min-height:63px;min-width:140px;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#16212c;text-shadow:0 1px #fff4}\n#adventureHub .adventure-preview-car span{font-size:23px}\n#adventureHub .adventure-preview-car b{font-size:12px;letter-spacing:2px;background:#f9f0a2;border:1px solid #233345;padding:2px 5px;border-radius:3px}\n#adventureHub footer{margin-top:12px;font-size:11px;text-align:center;color:#aec7c8}\n@media(max-width:690px){#race #adventureHud{right:8px;bottom:max(29%,100px);min-width:0;width:min(190px,43vw);padding:6px}#adventureHud .adventure-title{font-size:12px}#adventureHub .adventureHubPanel{max-height:96%;padding:11px}#adventureHub .adventureTabs button{min-width:85px;min-height:34px;font-size:11px}}\n@media(max-height:450px){#home #adventureStart{min-height:30px;max-height:38px;font-size:12px}#home #adventureStart small{font-size:10px}#game #adventureHub{padding:5px}#race #adventureHud{bottom:27%;max-width:170px;font-size:10px}#adventureHud .adventure-detail{font-size:10px}}\n@media(prefers-reduced-motion:reduce){#adventureHub *,#adventureHud *{animation:none!important;transition:none!important}}\n";
  document.head.appendChild(style);
/* Escape City Drift — Adventure Mode (additive module, release 1).
 * Loaded after game.js. Opt-in only: existing races, Free Roam controls,
 * physics, police, tolls, missions, and Android downloads are unchanged.
 * Uses the existing Free Roam car and Trips profile for safe persistence.
 */
'use strict';
(() => {
  if (typeof Cruise !== 'function' || typeof Trips === 'undefined') return;
  if (globalThis.EscapeAdventure) return;

  const $ = (selector, root = document) => root.querySelector(selector);
  const safeText = value => String(value).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const sites = Object.freeze({
    plaza: {name: 'Sunset Plaza', x: -17, z: -9},
    hospital: {name: 'Sunset Hospital', x: 8.2, z: 58},
    market: {name: 'South Market', x: -92.5, z: -194},
    garage: {name: 'West End Garage', x: -75.5, z: 54},
    fuel: {name: 'East Point Fuel', x: 260.5, z: 52},
    westfuel: {name: 'West End Fuel', x: -260.5, z: 52},
    underpass: {name: 'Market Underpass', x: 0, z: -168},
    westline: {name: 'Westline Flyover', x: -252, z: -168},
    island: {name: 'Beacon Island', x: 84, z: 554}
  });
  const missions = Object.freeze([
    {id:'welcome',title:'Welcome to the City',npc:'ari',steps:['plaza','hospital'],reward:3,description:'Visit the guide, then take a welcome letter to the hospital.'},
    {id:'parcel',title:'Market Messenger',npc:'mina',steps:['market','plaza'],reward:4,description:'Collect a parcel at South Market and deliver it to the plaza.'},
    {id:'workshop',title:'Garage Delivery',npc:'noor',steps:['plaza','garage'],reward:4,description:'Bring the workshop a small box of spare car parts.'},
    {id:'help',title:'Helping Hands',npc:'ari',steps:['hospital','garage'],reward:4,description:'Drive safely from the hospital to the workshop.'},
    {id:'tunnel',title:'Hidden Tunnel',npc:'mina',steps:['underpass','market'],reward:5,description:'Explore Market Underpass and report back to the market.'},
    {id:'island',title:'Island Explorer',npc:'noor',steps:['plaza','island'],reward:6,description:'A longer scenic adventure across the bridges.'}
  ]);
  const challenges = Object.freeze([
    {id:'landmarks',title:'Three Landmarks',steps:['plaza','hospital','garage'],reward:5,description:'Visit three landmarks in order. No time limit.'},
    {id:'scenic',title:'Underpass Explorer',steps:['underpass','market','westline'],reward:6,description:'Find the tunnel, market, and flyover.'},
    {id:'smooth',title:'Smooth Driver',distance:300,reward:5,description:'Drive 300 metres without a new collision. An accident resets the attempt.'}
  ]);
  const collectibles = Object.freeze([
    {id:'sunset',name:'Sunset Star',site:'plaza',icon:'✦',clue:'Near the fountain in Sunset Plaza'},
    {id:'helper',name:'Helper Heart',site:'hospital',icon:'♥',clue:'Outside Sunset Hospital'},
    {id:'parcel',name:'Parcel Pin',site:'market',icon:'◆',clue:'By the South Market counter'},
    {id:'spark',name:'Workshop Spark',site:'garage',icon:'✧',clue:'At West End Garage'},
    {id:'tunnel',name:'Tunnel Moon',site:'underpass',icon:'☾',clue:'Through Market Underpass'},
    {id:'bridge',name:'Flyover Badge',site:'westline',icon:'★',clue:'On Westline Flyover'},
    {id:'island',name:'Island Gem',site:'island',icon:'◇',clue:'Explore Beacon Island'},
    {id:'fuel',name:'Fuel Star',site:'fuel',icon:'✶',clue:'At East Point Fuel'}
  ]);
  const npcs = Object.freeze([
    {id:'ari',name:'Ari the Guide',site:'plaza',line:'Welcome to the city! Would you like to deliver a welcome note for me?',mission:'welcome'},
    {id:'mina',name:'Mina the Shopkeeper',site:'market',line:'A parcel is ready. Could you bring it to Sunset Plaza?',mission:'parcel'},
    {id:'noor',name:'Noor the Mechanic',site:'garage',line:'I love custom cars. Want to try the garage delivery mission?',mission:'workshop'}
  ]);
  const decals = Object.freeze([
    {id:'none',name:'Clean',mark:'○',need:0},
    {id:'star',name:'Star Driver',mark:'★',need:1},
    {id:'heart',name:'Helpful Driver',mark:'♥',need:3},
    {id:'bolt',name:'Adventure Spark',mark:'⚡',need:5}
  ]);
  const themes = Object.freeze([
    {id:'neon',name:'Neon Blue'},
    {id:'sunset',name:'Golden Sunset'},
    {id:'forest',name:'Forest Green'}
  ]);
  const palette=['#f06348','#49dbce','#f5c34d','#bf8cfa'];
  const defaultProgress = () => ({version:1,stars:0,complete:[],challenges:[],collected:[],met:[],active:null,style:{plate:'CITY01',decal:'none',theme:'neon'},easy:true});
  const allow = (items, list) => Array.isArray(items) ? [...new Set(items.filter(id=>list.includes(id)))].slice(0,30) : [];
  const validQuest = id => [...missions,...challenges].some(x=>x.id===id);
  function sanitize(value) {
    const result = defaultProgress();
    if(!value || typeof value !== 'object') return result;
    const missionIds=missions.map(m=>m.id), challengeIds=challenges.map(c=>c.id);
    result.stars=Number.isSafeInteger(value.stars)?Math.max(0,Math.min(9999,value.stars)):0;
    result.complete=allow(value.complete,missionIds);
    result.challenges=allow(value.challenges,challengeIds);
    result.collected=allow(value.collected,collectibles.map(c=>c.id));
    result.met=allow(value.met,npcs.map(n=>n.id));
    const active=value.active;
    if(active && typeof active.id === 'string' && validQuest(active.id) && Number.isInteger(active.step) && active.step>=0 &&
      active.step<(getTask(active.id)?.steps?.length||1) && ![...result.complete,...result.challenges].includes(active.id)) result.active={id:active.id,step:active.step};
    result.style.plate=String(value.style?.plate||result.style.plate).toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,7)||'CITY01';
    result.style.decal=decals.some(d=>d.id===value.style?.decal)?value.style.decal:'none';
    result.style.theme=themes.some(t=>t.id===value.style?.theme)?value.style.theme:'neon';
    result.easy=value.easy!==false;
    return result;
  }

  const session={enabled:false,pending:false,drive:null,progress:null,lastDraw:-Infinity,resetDistance:0,lastCollision:null,pauseOwned:false,dialog:null};
  const home=$('#home'),race=$('#race');
  let hud,summary,subline,actionButton,hub,hubBody,tab='missions';
  const distance=(g,site)=>Math.hypot(g.x-site.x,g.z-site.z);
  const isStopped=g=>!!(g?.seated && g.stopped && Number.isFinite(g.x) && Number.isFinite(g.z));
  function atSite(g,id){
    if(distance(g,sites[id])>15)return false;
    if(id==='underpass')return marketUnderpass(g);
    if(id==='westline')return !g.lower&&roadSpan(g.x,g.z)===westline;
    return true;
  }
  const current=()=>session.enabled&&session.drive?.trip?.save ? session.drive:null;
  const progress=()=>session.progress;
  const save=()=>{
    const g=current();if(!g)return false;
    g.trip.save.adventureV1={...session.progress};
    return !!g.trip.persist();
  };
  const note=text=>{
    if(!hud)return;
    subline.textContent=text;
    hud.dataset.messageUntil=String((current()?.t||0)+4.5);
  };
  const getTask=id=>[...missions,...challenges].find(t=>t.id===id);
  const selected=()=>getTask(progress()?.active?.id);
  function startQuest(id){
    const g=current(),task=getTask(id),p=progress();if(!g||!task)return;
    if(p.complete.includes(id)||p.challenges.includes(id)){note('Already completed · Try another challenge');return}
    if(p.active?.id===id){closeHub();renderHud(true);return}
    p.active={id,step:0};session.resetDistance=g.dist||0;session.lastCollision=g.collisionAt;
    save();closeHub();note(task.title+' started!');renderHud(true);
  }
  function doneTask(task){
    const p=progress();if(!task||!p?.active)return;
    const list=missions.includes(task)?p.complete:p.challenges;
    if(!list.includes(task.id)){list.push(task.id);p.stars=Math.min(9999,p.stars+task.reward)}
    p.active=null;save();note(task.title+' complete! +'+task.reward+' Adventure stars');renderHud(true);
  }
  function cancelTask(){if(!current())return;progress().active=null;save();closeHub();renderHud(true)}
  function collect(id){
    const g=current(),p=progress(),item=collectibles.find(c=>c.id===id);
    if(!g||!item||p.collected.includes(id))return;
    if(!isStopped(g)||!atSite(g,item.site)){note('Stop close to '+sites[item.site].name);return}
    p.collected.push(id);p.stars=Math.min(9999,p.stars+2);save();note(item.icon+' '+item.name+' found · +2 stars');renderHud(true);
  }
  function update(g){
    const p=progress(),task=selected();
    if(task && p.active){
      if(task.id==='smooth'){
        if(session.lastCollision!==null&&g.collisionAt>session.lastCollision){session.resetDistance=g.dist;session.lastCollision=g.collisionAt;note('Safe drive restarted after collision')}
        if((g.dist||0)-session.resetDistance>=task.distance)doneTask(task);
      }else{
        const location=task.steps[p.active.step];
        if(location && isStopped(g) && atSite(g,location)){
          p.active.step++;
          if(p.active.step>=task.steps.length)doneTask(task);
          else{save();note('Checkpoint reached · Next: '+sites[task.steps[p.active.step]].name)}
        }
      }
    }
    renderHud();
  }
  function nearCollectible(g){return collectibles.find(item=>!progress().collected.includes(item.id)&&atSite(g,item.site))}
  function nearestTarget(g){
    const task=selected(),p=progress();
    if(task?.steps){const at=sites[task.steps[p.active.step]];if(at)return {name:at.name,distance:distance(g,at),point:at}}
    return null;
  }
  function compass(g,target){
    const dx=target.x-g.x,dz=target.z-g.z;
    const angle=Math.atan2(dx,dz)-g.yaw;
    const cos=Math.cos(angle),sin=Math.sin(angle);
    return cos>.72?'↑':cos<-.72?'↓':sin>0?'→':'←';
  }
  function renderHud(force=false){
    const g=current();if(!g||!hud)return;
    hud.hidden=!!race.hidden;
    if(hud.hidden)return;
    if(!force && g.t<session.lastDraw+.27)return;
    session.lastDraw=g.t;
    const p=progress(),task=selected(),loc=nearestTarget(g),item=nearCollectible(g);
    const label=task?task.title:'Choose an adventure';
    const quest=task?.id==='smooth'?'Safe distance '+Math.min(task.distance,Math.max(0,Math.floor(g.dist-session.resetDistance)))+' / '+task.distance+' m':loc?compass(g,loc.point)+' '+loc.name+' · '+Math.ceil(loc.distance)+' m':'Open Adventure Hub to start';
    const msgUntil=Number(hud.dataset.messageUntil)||0;
    if(g.t>=msgUntil){summary.textContent=label;subline.textContent=quest}
    const plate=p.style.plate,mark=decals.find(d=>d.id===p.style.decal)?.mark||'';
    $('.adventure-plate',hud).textContent=mark+' '+plate+' · ★ '+p.stars;
    actionButton.hidden=!(item&&isStopped(g));
    if(item)actionButton.textContent='Collect '+item.icon+' '+item.name;
  }
  function easyDrive(){
    const g=current();if(!g||!progress().easy)return;
    if(!isStopped(g)){note('Stop your car first');return}
    if(!g.tx || g.tx.pos!=='P'){note('Already in '+(g.tx?.pos||'Drive')+' · Use the normal pedals');return}
    if(g.rawGas||g.gas){note('Release Gas before selecting Drive');return}
    const brake=g.stopping;
    try{
      // Invoke the real transmission controller with its normal braking interlock.
      g.stopping=true;
      const ok=Transmission.select(g,'D');
      note(ok?'Drive selected · Press Gas gently':'Select Drive using the normal gear control');
    } finally {g.stopping=brake}
  }
  const button=(label,cmd,extra='')=>`<button type="button" data-adventure="${cmd}" ${extra}>${label}</button>`;
  const positionLine=(g,site)=>g?Math.ceil(distance(g,sites[site]))+' m away':'—';
  const isComplete=id=>progress().complete.includes(id)||progress().challenges.includes(id);
  function missionCards(tasks){
    const g=current();return tasks.map(m=>{
      const completed=isComplete(m.id),active=progress().active?.id===m.id;
      const steps=m.steps?.map(s=>sites[s].name).join(' → ')||'Drive 300m safely';
      return `<section class="adventure-card"><strong>${safeText(m.title)}</strong> <small>${completed?'✓ Completed':active?'● Active':'+'+m.reward+' ★'}</small><p>${safeText(m.description)}</p><small>${safeText(steps)}</small>${button(completed?'Completed':active?'Continue':'Start adventure','quest:'+m.id,completed?'disabled':'')}</section>`;
    }).join('');
  }
  function collectibleCards(){
    const g=current(),p=progress();
    return `<p class="adventure-hint">Find hidden souvenirs by exploring. Stop near a landmark to collect a souvenir.</p>`+
      collectibles.map(c=>{const done=p.collected.includes(c.id),dist=positionLine(g,c.site),near=g&&isStopped(g)&&atSite(g,c.site);
        return `<section class="adventure-card adventure-collect"><b>${c.icon} ${safeText(c.name)}</b><small>${done?'✓ Found':safeText(c.clue)+' · '+dist}</small>${button(done?'Collected':near?'Collect':'Drive close and stop','collect:'+c.id,done||!near?'disabled':'')}</section>`;
      }).join('');
  }
  function storyCards(){
    const g=current();return `<p class="adventure-hint">All conversations are fictional, offline, and scripted. Stop next to a character to talk.</p>`+
      npcs.map(n=>{const near=isStopped(g)&&distance(g,sites[n.site])<=19;
        return `<section class="adventure-card"><strong>${safeText(n.name)}</strong><small>${safeText(sites[n.site].name)} · ${positionLine(g,n.site)}</small><p>${near?safeText(n.line):'Drive to this location and stop to speak.'}</p>${button(near?'Talk to '+safeText(n.name):'Come closer','npc:'+n.id,near?'':'disabled')}</section>`;
      }).join('');
  }
  function personalCards(){
    const g=current(),p=progress(),style=p.style,paint=g?.paint;
    const canPaint=!!(g&&isStopped(g)&&distance(g,sites.garage)<5.5&&g.bodyType==='car'&&g.trip?.save?.money>=5);
    const theme=themes.find(t=>t.id===style.theme)||themes[0];
    return `<p class="adventure-hint">Decorate your Adventure profile. The plate and decals appear on your Adventure dashboard, not on the 3D car. Visit the garage to repaint your actual car.</p>
      <div class="adventure-preview" data-theme="${theme.id}"><div class="adventure-preview-car" style="--paint:${palette[paint]||'#49dbce'}"><span>${decals.find(d=>d.id===style.decal)?.mark||'○'}</span><b>${safeText(style.plate)}</b></div><small>${safeText(theme.name)} · Adventure workshop</small></div>
      <section class="adventure-card"><strong>Number plate</strong><label class="adventure-plate-label">Letters and numbers (up to 7)<input id="adventurePlateInput" maxlength="7" autocapitalize="characters" autocomplete="off" spellcheck="false" value="${safeText(style.plate)}"></label>${button('Save plate','plate')}</section>
      <section class="adventure-card"><strong>Choose your decal</strong><div class="adventure-options">${decals.map(d=>button(d.mark+' '+safeText(d.name)+(p.collected.length<d.need?' · '+d.need+' finds':''),'decal:'+d.id,p.collected.length<d.need?'disabled':'' )).join('')}</div></section>
      <section class="adventure-card"><strong>Workshop style</strong><div class="adventure-options">${themes.map(t=>button(safeText(t.name),'theme:'+t.id)).join('')}</div></section>
      <section class="adventure-card"><strong>Real car paint · existing garage service</strong><small>Park at West End Garage. Repainting costs 5 existing game credits and uses the normal garage rules.</small><div class="adventure-options">${palette.map((c,i)=>`<button type="button" style="border-color:${c}" data-adventure="paint:${i}" ${canPaint?'':'disabled'}>${['Coral','Turquoise','Gold','Violet'][i]}</button>`).join('')}</div></section>`;
  }
  function guide(){
    const p=progress();
    return `<section class="adventure-card"><strong>Beginner-friendly driving</strong><p>Easy Adventure gives direction arrows, no mission timer, and an optional safe Drive selector. Your normal car physics, police, toll rules, and controls are unchanged.</p>${button(p.easy?'✓ Easy guidance ON · Tap to switch off':'Easy guidance OFF · Tap to switch on','easy')}</section>
      <section class="adventure-card"><strong>Drive on your phone</strong><p>Hold Gas to accelerate. Use steering arrows or the wheel to turn. Hold Brake to stop. If Park is selected, stop and choose Drive.</p>${button('Select Drive while stopped','drive',p.easy?'':'disabled')}</section>
      <section class="adventure-card"><strong>Drive on your keyboard</strong><p>Arrow Up or W accelerates, Left / Right steers, and Down or S brakes. To start the engine in Realistic mode, use your normal ignition controls.</p></section>
      <section class="adventure-card"><strong>Preserve your existing game</strong><p>Adventure badges are separate from the main credits and race achievements. To play normally, return to the main menu and choose Play or Free Roam.</p></section>`;
  }
  function openHub(tabName='missions'){
    const g=current();if(!g||!hub)return;
    if(tabName)tab=tabName;
    const overlay=$('#overlay'),pauseBtn=$('#race [data-go="pause"]');
    session.pauseOwned=!!overlay?.hidden;
    if(session.pauseOwned&&pauseBtn)pauseBtn.click();
    hub.hidden=false;hub.dataset.theme=progress().style.theme;
    drawHub();
    $('#adventureHubClose')?.focus();
  }
  function closeHub(){
    if(!hub||hub.hidden)return;
    hub.hidden=true;session.dialog=null;
    if(session.pauseOwned){
      const b=$('#overlay [data-go="resume"]');if(b)b.click();
    }
    session.pauseOwned=false;
  }
  function drawHub(){
    const g=current();if(!g||hub.hidden)return;
    const p=progress(),tabs=[['missions','Missions'],['challenges','Challenges'],['collectibles','Finds'],['friends','Characters'],['garage','Workshop'],['help','Easy mode']];
    const main=tab==='missions'?missionCards(missions):tab==='challenges'?missionCards(challenges):tab==='collectibles'?collectibleCards():tab==='friends'?storyCards():tab==='garage'?personalCards():guide();
    const items=(p.complete.length+p.challenges.length);
    $('.adventureHubCount',hub).textContent=`★ ${p.stars} · ${items} activities · ${p.collected.length}/${collectibles.length} finds`;
    $('.adventureTabs',hub).innerHTML=tabs.map(([key,label])=>button(safeText(label),'tab:'+key,tab===key?'aria-current="page"':'' )).join('');
    hubBody.innerHTML=(p.active?`<div class="adventure-active"><b>Current activity: ${safeText(selected()?.title||'Adventure')}</b>${button('Cancel current activity','cancel')}</div>`:'')+main;
  }
  function talk(id){
    const g=current(),npc=npcs.find(n=>n.id===id);if(!g||!npc)return;
    if(!isStopped(g)||distance(g,sites[npc.site])>19){note('Stop near '+npc.name);return}
    if(!progress().met.includes(id)){progress().met.push(id);progress().stars=Math.min(9999,progress().stars+1);save()}
    hubBody.innerHTML=`<section class="adventure-card"><h3>${safeText(npc.name)}</h3><p>“${safeText(npc.line)}”</p><p>Meet new characters, earn stars, and accept optional jobs. No online chat is required.</p>${button('Accept '+safeText(getTask(npc.mission)?.title||'mission'),'quest:'+npc.mission)}${button('Maybe later','tab:friends')}</section>`;
  }
  function handleAction(key){
    const [op,id]=String(key).split(':');const g=current(),p=progress();if(!g||!p)return;
    if(op==='tab'){tab=id;drawHub();return}
    if(op==='quest'){startQuest(id);return}
    if(op==='cancel'){cancelTask();return}
    if(op==='collect'){collect(id);drawHub();return}
    if(op==='npc'){talk(id);return}
    if(op==='easy'){p.easy=!p.easy;save();drawHub();renderHud(true);return}
    if(op==='drive'){easyDrive();drawHub();return}
    if(op==='decal'){
      const d=decals.find(x=>x.id===id);
      if(d && p.collected.length>=d.need){p.style.decal=id;save();drawHub();renderHud(true)}return;
    }
    if(op==='theme'){if(themes.some(t=>t.id===id)){p.style.theme=id;hub.dataset.theme=id;save();drawHub()}return}
    if(op==='plate'){
      p.style.plate=String($('#adventurePlateInput')?.value||'CITY01').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,7)||'CITY01';
      save();drawHub();renderHud(true);return;
    }
    if(op==='paint'){
      const i=Number(id);
      if(!Number.isInteger(i)||i<0||i>=palette.length)return;
      const ok=g.bodyType==='car'&&Trips.service(g,'paint',i);
      if(!ok)note('Park at West End Garage with at least 5 credits');
      drawHub();return;
    }
  }
  function activate(g){
    if(session.drive===g && session.enabled)return;
    session.pending=false;session.enabled=true;session.drive=g;session.progress=sanitize(g.trip?.save?.adventureV1);
    session.resetDistance=g.dist||0;session.lastCollision=g.collisionAt;
    hud.hidden=false;renderHud(true);
    note('Adventure Mode · Choose a mission or explore!');
  }
  function deactivate(){
    closeHub();session.enabled=false;session.drive=null;session.progress=null;session.lastDraw=-Infinity;
    if(hud)hud.hidden=true;
  }
  function initUi(){
    const nav=$('#home nav'),roam=$('#home [data-go="roam"]');
    if(!nav||!roam||!race)return;
    const starter=document.createElement('button');starter.id='adventureStart';starter.type='button';starter.className='slant adventure-start';starter.innerHTML='<span>✦ Adventure Mode <small>Explore · Collect · Create</small></span>';
    roam.after(starter);
    starter.addEventListener('click',()=>{
      if(home.hidden || home.hasAttribute('inert'))return;
      session.pending=true;
      roam.click();
    });
    // Cancel a queued Adventure launch if the player exits the original resume/new-trip chooser.
    document.addEventListener('click',e=>{
      if(!session.pending)return;
      const go=e.target.closest('button[data-go]')?.dataset.go;
      if(['back','start','garage','cities'].includes(go))session.pending=false;
    },true);
    hud=document.createElement('section');hud.id='adventureHud';hud.setAttribute('aria-label','Adventure Mode progress');hud.hidden=true;
    hud.innerHTML='<div class="adventure-hud-info"><b class="adventure-title">Adventure</b><span class="adventure-detail"></span><small class="adventure-plate"></small></div><div class="adventure-hud-actions"><button type="button" id="adventureCollect" hidden>Collect</button><button type="button" id="adventureEasyDrive" hidden>Drive</button><button type="button" id="adventureOpen">✦ Adventure Hub</button></div>';
    race.appendChild(hud);summary=$('.adventure-title',hud);subline=$('.adventure-detail',hud);actionButton=$('#adventureCollect',hud);
    actionButton.addEventListener('click',()=>{const g=current(),item=g&&nearCollectible(g);if(item)collect(item.id)});
    $('#adventureOpen',hud).addEventListener('click',()=>openHub());
    $('#adventureEasyDrive',hud).addEventListener('click',easyDrive);
    hub=document.createElement('div');hub.id='adventureHub';hub.hidden=true;
    hub.innerHTML='<section class="adventureHubPanel" role="dialog" aria-modal="true" aria-label="Adventure Mode activities"><header><div><h2>Adventure Mode</h2><small class="adventureHubCount"></small></div><button type="button" id="adventureHubClose" aria-label="Close Adventure Hub">✕</button></header><nav class="adventureTabs" aria-label="Adventure categories"></nav><div class="adventureHubBody"></div><footer>Original Free Roam and Race modes remain unchanged.</footer></section>';
    $('#game').appendChild(hub);hubBody=$('.adventureHubBody',hub);
    $('#adventureHubClose',hub).addEventListener('click',closeHub);
    hub.addEventListener('click',e=>{if(e.target===hub)closeHub();const cmd=e.target.closest('button[data-adventure]')?.dataset.adventure;if(cmd)handleAction(cmd)});
    document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!hub.hidden){e.stopImmediatePropagation();e.preventDefault();closeHub()}},true);
    const pausePanel=$('#panel');
    if(pausePanel){
      const observer=new MutationObserver(()=>{
        if(!session.enabled||!current()||$('#overlay')?.hidden||pausePanel.querySelector('#heading')?.textContent!=='Paused'||!pausePanel.querySelector('[data-go="resume"]')||pausePanel.querySelector('#adventurePauseEntry'))return;
        const b=document.createElement('button');b.type='button';b.id='adventurePauseEntry';b.className='slant';b.textContent='✦ Adventure Hub';b.addEventListener('click',()=>openHub());
        const resume=pausePanel.querySelector('[data-go="resume"]');resume?.after(b);
      });
      observer.observe(pausePanel,{childList:true});
    }
    document.addEventListener('visibilitychange',()=>{if(document.hidden)closeHub()});
    window.addEventListener('pagehide',()=>{if(session.enabled)save()});
    setInterval(()=>{
      if(session.enabled && home && !home.hidden)deactivate();
      const btn=$('#adventureEasyDrive',hud);
      if(btn && current())btn.hidden=!progress().easy||!isStopped(current())||current().tx?.pos!=='P';
    },600);
  }
  // Tiny optional hook: when inactive it changes no inputs, timers, state or physics.
  const originalStep=Cruise.prototype.step;
  Cruise.prototype.step=function adventureStep(dt){
    const result=originalStep.call(this,dt);
    // A fresh ordinary Free Roam drive never inherits a previous Adventure session.
    if(session.enabled && session.drive!==this)deactivate();
    if(session.pending && this.trip?.save && !session.enabled)activate(this);
    if(session.enabled && session.drive===this && this.t>=session.lastDraw+.25)update(this);
    return result;
  };
  initUi();
  Object.defineProperty(globalThis,'EscapeAdventure',{value:Object.freeze({sites,missions,challenges,collectibles,sanitize,get active(){return !!current()},get progress(){return current()?sanitize(progress()):null}}),configurable:false});
})();

} catch (error) {
  console.warn('Optional Adventure Mode unavailable; normal gameplay continues.',error);
}
