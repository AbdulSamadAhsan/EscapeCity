/* Escape City Drift optional playable modes v2.4.25 */
(function OptionalModes() {
  'use strict';
  const VERSION='2.4.25', KEY='ecd.optionalModes.v1', PI=Math.PI, TAU=2*PI;
  const W=1500,H=960;
  const TRACK=[[180,180],[570,160],[1110,190],[1290,430],[1160,770],[800,815],[380,765],[165,500]].map(([x,y])=>({x,y}));
  const RAMPS=[[325,250,0],[720,240,.3],[1130,470,1.5],[835,690,3.2],[400,680,4.7]].map(([x,y,a])=>({x,y,a}));
  const JOBS={
    taxi:{name:'Taxi Driver',xp:55,credits:170,limit:190,stops:[{x:610,y:275,label:'Passenger pickup'},{x:1080,y:700,label:'Hotel drop-off'}]},
    courier:{name:'Courier Driver',xp:75,credits:210,limit:210,stops:[{x:850,y:275,label:'Parcel collection'},{x:1180,y:700,label:'Harbour delivery'}]},
    licence:{name:'Professional Licence',xp:95,credits:260,limit:230,stops:[{x:610,y:275,label:'Precision stop 1'},{x:730,y:700,label:'Precision stop 2'},{x:1170,y:480,label:'Final assessment'}]}
  };
  const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
  const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  const $=s=>document.querySelector(s);
  const empty=()=>({version:1,stunt:{best:0,attempts:0},race:{wins:0,bestMs:null,attempts:0},career:{xp:0,credits:0,completed:0,jobs:{taxi:0,courier:0,licence:0}}});
  let progress=empty(),lastRaw,locked=false,storeFailed=false;
  try {
    lastRaw=localStorage.getItem(KEY);
    if(lastRaw!==null){
      const p=JSON.parse(lastRaw);
      if(p?.version===1 && p.stunt && p.race && p.career?.jobs)progress=p;
      else locked=true;
    }
  } catch (_) {locked=true}
  function save(){
    try {
      if(locked||localStorage.getItem(KEY)!==lastRaw){locked=storeFailed=true;return}
      const next=JSON.stringify(progress);
      localStorage.setItem(KEY,next);lastRaw=next;storeFailed=false;
    } catch (_){storeFailed=true}
  }
  const rank=x=>x>=600?'Legend':x>=300?'Expert':x>=120?'Professional':'Rookie';
  const nav=$('#home nav .options')||$('#home nav');
  if(!nav)return;
  const launcher=document.createElement('button');
  launcher.id='ecd-mode-launcher';launcher.type='button';launcher.className='slant';
  launcher.textContent='Stunts · Rivals · Career';
  launcher.setAttribute('aria-label','Open Stunt Arena, AI Rival Racing, Driver Career Mode');
  nav.appendChild(launcher);
  const root=document.createElement('div');
  root.id='ecd-extras';root.hidden=true;
  root.innerHTML=`
  <main class="ecd-shell" role="dialog" aria-modal="true" aria-label="Optional driving modes">
   <header class="ecd-head">
    <div><b>ESCAPE CITY <em>DRIFT</em></b><small>EXTRA MODES · ${VERSION} · OPTIONAL</small></div>
    <div class="ecd-actions"><button type="button" data-act="pause" id="ecd-pause" hidden>Pause</button><button type="button" data-act="exit">← Original game</button></div>
   </header>
   <section id="ecd-menu">
     <p>Choose a new driving challenge. Your original Free Roam, GPS, police, railway, and existing save files are left untouched.</p>
     <div class="ecd-cards">
       <button type="button" data-act="stunt"><strong>🚀 Stunt Arena</strong><small>5 ramps · real jumps · landing combos · 100-second challenge</small><span id="ecd-stunt-best"></span></button>
       <button type="button" data-act="race"><strong>🏎️ AI Rival Racing</strong><small>Competitive steering AI · 8 checkpoints · 2 laps</small><span id="ecd-race-best"></span></button>
       <button type="button" data-act="jobs"><strong>🏆 Driver Career Mode</strong><small>Taxi, courier and licence jobs · XP · career credits</small><span id="ecd-career-rank"></span></button>
     </div>
     <div id="ecd-jobs" hidden>
       <h2>Select a driver assignment</h2>
       <div class="ecd-cards">
         <button type="button" data-act="job-taxi"><strong>🚕 Taxi Driver</strong><small>2 safe stops · 170 credits · 55 XP</small></button>
         <button type="button" data-act="job-courier"><strong>📦 Courier Driver</strong><small>2 deliveries · 210 credits · 75 XP</small></button>
         <button type="button" data-act="job-licence"><strong>🪪 Professional Licence</strong><small>3 safe stops · 260 credits · 95 XP</small></button>
       </div><button type="button" data-act="back">← All modes</button>
     </div>
     <p class="ecd-tip">Desktop: W/A/S/D or arrow keys · Space nitro · P pause · R restart · Esc back. Mobile: use the touch controls. Records are saved locally on your device.</p>
   </section>
   <section id="ecd-play" hidden>
     <div class="ecd-hud"><b id="ecd-title"></b><span id="ecd-main"></span><span id="ecd-extra"></span></div>
     <div class="ecd-trackbox"><canvas id="ecd-track" aria-label="Driving course with car, jumps, opponent and checkpoints"></canvas><div id="ecd-banner" role="status" aria-live="polite"></div></div>
     <div class="ecd-touch" aria-label="Mobile driving controls">
       <div><button type="button" data-hold="left">◀</button><button type="button" data-hold="right">▶</button></div>
       <div><button type="button" data-hold="brake">BRAKE</button><button type="button" data-hold="nitro">NITRO</button><button type="button" data-hold="gas">GAS</button></div>
     </div>
     <div class="ecd-foot"><b id="ecd-speed">0 km/h</b><span id="ecd-nitro">Nitro 100%</span><button type="button" data-act="restart">Restart</button><button type="button" data-act="back">Modes</button></div>
   </section>
  </main>`;
  document.body.appendChild(root);
  const menu=$('#ecd-menu'),jobsPanel=$('#ecd-jobs'),play=$('#ecd-play'),pauseBtn=$('#ecd-pause'),banner=$('#ecd-banner');
  const canvas=$('#ecd-track'),ctx=canvas.getContext('2d');
  if(!ctx)return;
  let active=false,session=null,last=0,frameId=0,oldFocus=null;
  const held=new Set(),KEYS={
    gas:['KeyW','ArrowUp','gas'],brake:['KeyS','ArrowDown','brake'],
    left:['KeyA','ArrowLeft','left'],right:['KeyD','ArrowRight','right'],nitro:['Space','nitro']
  };
  const down=k=>KEYS[k].some(v=>held.has(v));
  const inputCodes=new Set(['KeyW','ArrowUp','KeyS','ArrowDown','KeyA','ArrowLeft','KeyD','ArrowRight','Space']);
  const car=(x,y,a=0)=>({x,y,a,v:0,z:0,vz:0,air:0,nitro:100,lastRamp:-10,checkpoint:1,laps:0});
  const bestMs=x=>x?(x/1000).toFixed(1)+'s':'none yet';
  function cards(){
    $('#ecd-stunt-best').textContent='Best '+Math.round(progress.stunt.best)+' points';
    $('#ecd-race-best').textContent='Wins '+progress.race.wins+' · Fastest '+bestMs(progress.race.bestMs);
    $('#ecd-career-rank').textContent=rank(progress.career.xp)+' · '+progress.career.xp+' XP · '+progress.career.credits+' credits';
  }
  function open(){
    if(active)return;
    oldFocus=document.activeElement;active=true;
    document.getElementById('game').inert=true;root.hidden=false;document.body.classList.add('ecd-modes-open');
    modes();root.querySelector('[data-act="stunt"]').focus();
  }
  function exit(){
    active=false;document.getElementById('game').inert=false;root.hidden=true;document.body.classList.remove('ecd-modes-open');
    session=null;held.clear();cancelAnimationFrame(frameId);frameId=0;oldFocus?.focus?.();
  }
  function modes(){
    session=null;held.clear();cancelAnimationFrame(frameId);frameId=0;
    play.hidden=true;menu.hidden=false;jobsPanel.hidden=true;pauseBtn.hidden=true;cards();
  }
  function begin(mode,job='taxi'){
    if(!active||!['stunt','race','career'].includes(mode)||mode==='career'&&!JOBS[job])return;
    const first=TRACK[0],second=TRACK[1];
    const a=Math.atan2(second.y-first.y,second.x-first.x);
    const p=mode==='race'?car(first.x,first.y,a):car(210,515,0);
    session={mode,job,p,ai:null,elapsed:0,remaining:mode==='stunt'?100:mode==='race'?300:JOBS[job].limit,
      paused:false,finished:false,score:0,combo:1,comboAt:-30,jumps:0,offroad:0,stops:0,messageUntil:0};
    if(mode==='race'){
      session.ai=car(first.x-10,first.y+75,a);session.ai.v=240;
      progress.race.attempts++;save();
    }
    if(mode==='stunt'){progress.stunt.attempts++;save()}
    play.hidden=false;menu.hidden=true;pauseBtn.hidden=false;pauseBtn.textContent='Pause';
    $('#ecd-title').textContent=mode==='stunt'?'STUNT ARENA':mode==='race'?'AI RIVAL RACING':'DRIVER CAREER · '+JOBS[job].name.toUpperCase();
    held.clear();banner.classList.remove('visible');resize();hud();
    last=performance.now();cancelAnimationFrame(frameId);frameId=requestAnimationFrame(frame);
  }
  function resize(){
    const b=canvas.getBoundingClientRect(),d=Math.min(2,devicePixelRatio||1);
    if(b.width&&b.height){canvas.width=Math.round(b.width*d);canvas.height=Math.round(b.height*d);ctx.setTransform(d,0,0,d,0,0)}
  }
  function notice(s,ms=1900){
    banner.textContent=s;banner.classList.add('visible');if(session)session.messageUntil=performance.now()+ms;
  }
  function pause(value){
    if(!session||session.finished)return;
    session.paused=value===undefined?!session.paused:!!value;
    pauseBtn.textContent=session.paused?'Resume':'Pause';
    if(session.paused){held.clear();notice('PAUSED · PRESS P TO RESUME',86400000)}
    else{banner.classList.remove('visible');session.messageUntil=0;last=performance.now()}
    if(!frameId)frameId=requestAnimationFrame(frame);
  }
  function finish(won,msg){
    if(!session||session.finished)return;
    session.finished=true;session.paused=true;held.clear();pauseBtn.hidden=true;
    if(session.mode==='stunt')progress.stunt.best=Math.max(progress.stunt.best,Math.round(session.score));
    if(session.mode==='race'&&won){
      progress.race.wins++;progress.race.bestMs=Math.min(progress.race.bestMs||Infinity,Math.round(session.elapsed*1000));
    }
    if(session.mode==='career'&&won){
      const j=JOBS[session.job],c=progress.career;c.xp+=j.xp;c.credits+=j.credits;c.completed++;
      c.jobs[session.job]=(c.jobs[session.job]||0)+1;
    }
    save();notice(msg+(storeFailed?' · Save unavailable':''),86400000);hud();
  }
  function trackDistance(p){
    let best=Infinity;
    TRACK.forEach((a,i)=>{
      const b=TRACK[(i+1)%TRACK.length],x=b.x-a.x,y=b.y-a.y;
      const t=clamp(((p.x-a.x)*x+(p.y-a.y)*y)/(x*x+y*y),0,1);
      best=Math.min(best,Math.hypot(p.x-a.x-x*t,p.y-a.y-y*t));
    });
    return best;
  }
  function playerStep(dt){
    const s=session,p=s.p;
    if(down('gas'))p.v=Math.min(350,p.v+480*dt);
    else if(down('brake'))p.v=Math.max(-70,p.v-650*dt);
    else p.v*=Math.exp(-1.9*dt);
    if(Math.abs(p.v)<1)p.v=0;
    if(down('nitro')&&down('gas')&&p.nitro>0&&p.v>25){
      p.v=Math.min(465,p.v+660*dt);p.nitro=Math.max(0,p.nitro-30*dt);
    }else p.nitro=Math.min(100,p.nitro+9*dt);
    const steer=Number(down('right'))-Number(down('left'));
    p.a+=steer*2.65*dt*clamp(Math.abs(p.v)/175,.15,1)*Math.sign(p.v||1);
    p.x+=Math.cos(p.a)*p.v*dt;p.y+=Math.sin(p.a)*p.v*dt;
    if(p.x<38||p.x>W-38||p.y<38||p.y>H-38)p.v*=-.12;
    p.x=clamp(p.x,38,W-38);p.y=clamp(p.y,38,H-38);
    if(s.mode==='race'&&trackDistance(p)>102){p.v*=Math.exp(-2.4*dt);s.offroad+=dt}
    if(s.mode==='career'&&Math.min(Math.abs(p.x-240),Math.abs(p.x-730),Math.abs(p.x-1160),Math.abs(p.y-275),Math.abs(p.y-700))>113){
      p.v*=Math.exp(-1.6*dt);if(s.job==='licence')s.offroad+=dt;
    }
    if(s.mode==='stunt'){
      if(p.z<=0)for(const r of RAMPS){
        if(dist(p,r)<58&&p.v>155&&s.elapsed-p.lastRamp>2.2){
          p.lastRamp=s.elapsed;p.z=1;p.vz=330+Math.min(130,p.v*.38);p.air=0;s.jumps++;
          notice('RAMP · JUMP!',800);break;
        }
      }
      if(p.z>0||p.vz>0){
        p.air+=dt;p.z+=p.vz*dt;p.vz-=640*dt;
        if(p.z<=0){
          p.z=0;p.vz=0;
          if(p.air>.3){
            s.combo=s.elapsed-s.comboAt<10?Math.min(5,s.combo+1):1;s.comboAt=s.elapsed;
            const bonus=Math.round(p.air*355*s.combo);s.score+=bonus;notice('LANDED! +'+bonus+' · '+s.combo+'× COMBO');
          }
        }
      }
    }
  }
  function checkpoint(p){
    if(dist(p,TRACK[p.checkpoint])>=94)return;
    p.checkpoint=(p.checkpoint+1)%TRACK.length;
    if(p.checkpoint===1)p.laps++;
  }
  function rivalStep(dt){
    const r=session.ai,t=TRACK[r.checkpoint],angle=Math.atan2(t.y-r.y,t.x-r.x);
    const d=Math.atan2(Math.sin(angle-r.a),Math.cos(angle-r.a));
    r.a+=clamp(d,-2.5*dt,2.5*dt);
    r.v+=(clamp(272-80*Math.abs(d),165,275)-r.v)*Math.min(1,dt*2.3);
    r.x+=Math.cos(r.a)*r.v*dt;r.y+=Math.sin(r.a)*r.v*dt;
    checkpoint(r);
    if(dist(r,session.p)<38)session.p.v*=.97;
  }
  function simulate(dt){
    const s=session;if(!s||s.paused||s.finished)return;
    s.elapsed+=dt;s.remaining=Math.max(0,s.remaining-dt);playerStep(dt);
    if(s.mode==='race'){
      rivalStep(dt);checkpoint(s.p);
      if(s.p.laps>=2)return finish(true,'YOU WIN · '+s.elapsed.toFixed(1)+' SECONDS');
      if(s.ai.laps>=2)return finish(false,'AI RIVAL WINS · TRY AGAIN');
    }
    if(s.mode==='career'){
      const target=JOBS[s.job].stops[s.stops];
      if(target&&dist(s.p,target)<75&&Math.abs(s.p.v)<65){
        s.stops++;
        if(s.stops>=JOBS[s.job].stops.length){
          if(s.job==='licence'&&s.offroad>2)return finish(false,'LICENCE FAILED · STAY ON ROADS');
          const j=JOBS[s.job];
          return finish(true,'JOB COMPLETE · +'+j.credits+' CREDITS · +'+j.xp+' XP');
        }
        notice('CHECKPOINT REACHED · NEXT STOP: '+JOBS[s.job].stops[s.stops].label.toUpperCase());
      }
    }
    if(s.remaining===0){
      if(s.mode==='stunt')return finish(s.score>=1200,s.score>=1200?'STUNT MASTER · '+Math.round(s.score)+' POINTS':'TIME UP · '+Math.round(s.score)+' POINTS · TARGET 1200');
      finish(false,'TIME UP · TRY AGAIN');
    }
  }
  function ring(x,y,r,fill,stroke){
    ctx.beginPath();ctx.arc(x,y,r,0,TAU);if(fill){ctx.fillStyle=fill;ctx.fill()}if(stroke){ctx.strokeStyle=stroke;ctx.stroke()}
  }
  function background(){
    const s=session;
    ctx.fillStyle='#244739';ctx.fillRect(0,0,W,H);
    ctx.strokeStyle='#325949';ctx.lineWidth=2;
    for(let x=0;x<W;x+=80){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,H);ctx.stroke()}
    for(let y=0;y<H;y+=80){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(W,y);ctx.stroke()}
    if(s.mode==='stunt'){
      ctx.fillStyle='#3e4858';ctx.fillRect(105,120,1280,730);
      ctx.strokeStyle='#dbbd67';ctx.lineWidth=14;ctx.strokeRect(105,120,1280,730);
      ctx.setLineDash([25,18]);ctx.strokeStyle='#a1a8ab';ctx.lineWidth=3;ctx.strokeRect(160,175,1160,620);ctx.setLineDash([]);
      for(const r of RAMPS){
        ctx.save();ctx.translate(r.x,r.y);ctx.rotate(r.a);ctx.fillStyle='#ffb55b';ctx.fillRect(-45,-40,90,80);
        ctx.fillStyle='#fff1bd';for(let x=-35;x<40;x+=18)ctx.fillRect(x,-30,8,60);ctx.restore();
        ring(r.x,r.y,66,null,'#ffdd77');
      }
      for(const [x,y] of [[290,370],[700,570],[1030,320],[1240,610],[540,460]]){
        ring(x,y,16,'#ff6246');ring(x,y,6,'#ffdfc5');
      }
    }else if(s.mode==='race'){
      const p=new Path2D();TRACK.forEach((v,i)=>i?p.lineTo(v.x,v.y):p.moveTo(v.x,v.y));p.closePath();
      ctx.strokeStyle='#172331';ctx.lineWidth=193;ctx.stroke(p);
      ctx.strokeStyle='#596679';ctx.lineWidth=171;ctx.stroke(p);
      ctx.strokeStyle='#e7d16d';ctx.lineWidth=3;ctx.setLineDash([25,28]);ctx.stroke(p);ctx.setLineDash([]);
      TRACK.forEach((v,i)=>ring(v.x,v.y,i===s.p.checkpoint?60:24,i===s.p.checkpoint?'#45fff023':'#ffffff18',i===s.p.checkpoint?'#41ffdd':'#ffffff4f'));
    }else{
      ctx.fillStyle='#596477';
      for(const y of [275,700])ctx.fillRect(110,y-85,1290,170);
      for(const x of [240,730,1160])ctx.fillRect(x-85,115,170,725);
      ctx.lineWidth=3;ctx.strokeStyle='#e9d379';ctx.setLineDash([25,30]);
      for(const y of [275,700]){ctx.beginPath();ctx.moveTo(120,y);ctx.lineTo(1400,y);ctx.stroke()}
      for(const x of [240,730,1160]){ctx.beginPath();ctx.moveTo(x,120);ctx.lineTo(x,840);ctx.stroke()}
      ctx.setLineDash([]);
      for(const v of JOBS[s.job].stops)ring(v.x,v.y,32,'#17505b','#8ccfc5');
      const goal=JOBS[s.job].stops[s.stops];
      if(goal){
        ctx.lineWidth=7;ctx.strokeStyle='#6effd1';ctx.setLineDash([14,12]);ring(goal.x,goal.y,59,null,'#6effd1');ctx.setLineDash([]);
        ctx.fillStyle='#fff';ctx.font='bold 20px system-ui';ctx.fillText(goal.label,goal.x-65,goal.y-74);
      }
    }
  }
  function paintCar(c,color){
    ctx.save();ctx.translate(c.x,c.y);
    if(c.z>0){ring(0,0,24,'#0c182699');ctx.translate(0,-c.z*.23)}
    ctx.rotate(c.a);
    ctx.fillStyle='#0a1726';ctx.fillRect(-31,-18,63,36);
    ctx.fillStyle=color;ctx.fillRect(-26,-14,52,28);
    ctx.fillStyle='#183342';ctx.fillRect(-5,-11,16,22);
    ctx.fillStyle='#effaff';ctx.fillRect(20,-10,5,6);ctx.fillRect(20,4,5,6);
    ctx.fillStyle='#fa8a92';ctx.fillRect(-27,-10,5,7);ctx.fillRect(-27,3,5,7);
    ctx.fillStyle='#141823';for(const x of [-18,17])for(const y of [-18,14])ctx.fillRect(x-7,y,15,5);
    ctx.restore();
  }
  function minimap(width){
    const s=session,x=width-155,y=15,mx=p=>x+9+p.x/W*122,my=p=>y+8+p.y/H*77;
    ctx.fillStyle='#081c2aee';ctx.fillRect(x,y,140,96);ctx.strokeStyle='#91b6bc';ctx.strokeRect(x,y,140,96);
    if(s.mode==='race'){
      ctx.strokeStyle='#afc3c3';ctx.lineWidth=2;ctx.beginPath();TRACK.forEach((p,i)=>i?ctx.lineTo(mx(p),my(p)):ctx.moveTo(mx(p),my(p)));ctx.closePath();ctx.stroke();
      ring(mx(s.ai),my(s.ai),4,'#fd5478');
    }
    if(s.mode==='stunt')for(const r of RAMPS)ring(mx(r),my(r),3,'#ffe18d');
    if(s.mode==='career'){
      const goal=JOBS[s.job].stops[s.stops];if(goal)ring(mx(goal),my(goal),5,'#ffe18d');
    }
    ring(mx(s.p),my(s.p),4,'#53ffe0');
  }
  function draw(){
    if(!session||play.hidden)return;
    const b=canvas.getBoundingClientRect(),w=b.width,h=b.height,d=Math.min(2,devicePixelRatio||1);
    if(!w||!h)return;
    if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d))resize();
    ctx.clearRect(0,0,w,h);
    const z=Math.min(w/950,h/640),p=session.p;
    ctx.save();ctx.translate(w/2-p.x*z,h/2-p.y*z);ctx.scale(z,z);
    background();
    if(session.ai)paintCar(session.ai,'#fd567b');
    paintCar(p,'#48e4c4');ctx.restore();minimap(w);
    if(session.paused&&!session.finished){
      ctx.fillStyle='#071927bb';ctx.fillRect(0,h/2-35,w,70);
      ctx.font='bold 24px system-ui';ctx.fillStyle='#fff';ctx.textAlign='center';ctx.fillText('PAUSED',w/2,h/2+7);ctx.textAlign='left';
    }
  }
  function hud(){
    if(!session)return;
    const s=session;$('#ecd-speed').textContent=(s.p.v<0?'R ':'')+Math.round(Math.abs(s.p.v)*.24)+' km/h';
    $('#ecd-nitro').textContent='Nitro '+Math.round(s.p.nitro)+'%';
    if(s.mode==='stunt'){
      $('#ecd-main').textContent='Score '+Math.round(s.score)+' / 1200';
      $('#ecd-extra').textContent='Time '+Math.ceil(s.remaining)+'s · Jumps '+s.jumps+' · '+s.combo+'× combo';
    }else if(s.mode==='race'){
      $('#ecd-main').textContent='You '+Math.min(2,s.p.laps)+'/2 · Rival '+Math.min(2,s.ai.laps)+'/2';
      $('#ecd-extra').textContent='Time '+Math.ceil(s.remaining)+'s · Checkpoint '+(s.p.checkpoint+1);
    }else{
      $('#ecd-main').textContent='Stop '+Math.min(s.stops+1,JOBS[s.job].stops.length)+'/'+JOBS[s.job].stops.length;
      $('#ecd-extra').textContent='Time '+Math.ceil(s.remaining)+'s · '+(JOBS[s.job].stops[s.stops]?.label||'Complete');
    }
  }
  function frame(now){
    frameId=0;if(!active||!session)return;
    const dt=clamp((now-last)/1000,0,.05);last=now;
    if(!session.paused&&!session.finished)simulate(dt);
    if(session.messageUntil && now>session.messageUntil){banner.classList.remove('visible');session.messageUntil=0}
    draw();hud();if(session&&!session.finished&&!session.paused)frameId=requestAnimationFrame(frame);
  }
  root.addEventListener('click',e=>{
    const b=e.target.closest('[data-act]');if(!b)return;
    const a=b.dataset.act;
    if(a==='exit')exit();
    else if(a==='back')modes();
    else if(a==='pause')pause();
    else if(a==='jobs')jobsPanel.hidden=false;
    else if(a==='stunt'||a==='race')begin(a);
    else if(a.startsWith('job-'))begin('career',a.slice(4));
    else if(a==='restart'&&session)begin(session.mode,session.job);
  });
  for(const button of root.querySelectorAll('[data-hold]')){
    button.addEventListener('pointerdown',e=>{
      if(!session||session.paused)return;
      e.preventDefault();held.add(button.dataset.hold);
      try{button.setPointerCapture(e.pointerId)}catch(_){}
    });
    for(const t of ['pointerup','pointercancel','lostpointercapture'])button.addEventListener(t,()=>held.delete(button.dataset.hold));
  }
  launcher.addEventListener('click',e=>{e.stopPropagation();open()});
  window.addEventListener('keydown',e=>{
    if(!active)return;
    if(e.code==='Enter'||e.code==='NumpadEnter'){
      if(!root.contains(e.target))e.preventDefault();
      e.stopPropagation();return;
    }
    if(inputCodes.has(e.code)||['Escape','KeyP','KeyR'].includes(e.code)){e.preventDefault();e.stopImmediatePropagation()}
    if(e.repeat&&['KeyP','KeyR','Escape'].includes(e.code))return;
    if(e.code==='Escape'){if(session)modes();else exit()}
    else if(e.code==='KeyP')pause();
    else if(e.code==='KeyR'&&session)begin(session.mode,session.job);
    else if(inputCodes.has(e.code)&&session&&!session.paused&&!e.repeat)held.add(e.code);
  },true);
  window.addEventListener('keyup',e=>{
    if(!active)return;
    if(inputCodes.has(e.code)){e.preventDefault();e.stopImmediatePropagation();held.delete(e.code)}
  },true);
  window.addEventListener('blur',()=>{if(active&&session&&!session.finished)pause(true);held.clear()});
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&active&&session&&!session.finished)pause(true)});
  window.addEventListener('resize',()=>{if(active&&session){resize();if(session.paused)draw()}});
  // Debug/QA API never writes to the original game's save object.
  window.ECDOptionalModes=Object.freeze({
    version:VERSION,open,exit,start:begin,modes,pause,
    status:()=>({active,mode:session?.mode||null,finished:!!session?.finished,paused:!!session?.paused,
      score:session?.score||0,laps:session?.p.laps||0,rivalLaps:session?.ai?.laps||0,
      stops:session?.stops||0,progress:JSON.parse(JSON.stringify(progress))}),
    testing:Object.freeze({track:TRACK.map(x=>({...x})),ramps:RAMPS.map(x=>({...x})),
      advance:dt=>{if(session&&!session.finished){simulate(clamp(dt,0,.1));draw();hud()}},
      player:p=>session&&Object.assign(session.p,p),ai:p=>session?.ai&&Object.assign(session.ai,p),
      finish:(won=true)=>session&&finish(won,'QA FINISH')})
  });
})();
