// Enable the existing SDK adapter on CrazyGames, the explicit portal entry, or an SDK local test.
// Standalone browsers and offline Android WebViews do not need to fetch the SDK.
(()=>{
'use strict';
const key='escape-city.save.1',backupKey=key+'.recovery.1',memory={};
let recovered=false;
function decode(raw){
 const data=JSON.parse(raw);
 if(!data||typeof data!=='object'||Array.isArray(data))throw Error('Unreadable profile');
 return data;
}
let readFailed=false,lastRaw,validRaw;
let sdk,store,playing=false,reported=false,lastStop=-Infinity,restart,muted=false,started=false;
function report(name,...args){
 try{sdk?.game?.[name]?.(...args)?.catch?.(()=>{})}catch{}
}
function settings(data){
 muted=!!data?.muteAudio;
 window.dispatchEvent(new Event('hostaudio'));
}
function sync(){
 clearTimeout(restart);
 if(!sdk||reported===playing)return;
 if(!playing){reported=false;lastStop=Date.now();report('gameplayStop');return}
 const delay=1010-(Date.now()-lastStop);
 if(delay>0){restart=setTimeout(sync,delay);return}
 reported=true;report('gameplayStart');
}
function isCrazyGames(url){
 try {const name=new URL(url).hostname.toLowerCase();return name==='crazygames.com'||name.endsWith('.crazygames.com')||name==='crazygamesfiles.com'||name.endsWith('.crazygamesfiles.com')}catch{return false}
}
const portal=!!document.querySelector('meta[name="crazygames"]')||isCrazyGames(location.href)||isCrazyGames(document.referrer)||new URLSearchParams(location.search).get('useLocalSdk')==='true';
function connect(){
 if(!portal)return Promise.resolve();
 return new Promise(resolve=>{
   // Standalone previews have no parent SDK handshake. Do not delay them.
   // Pin storage once the menu loads, even if a late SDK enables reporting.
   let local=false;
   const hosted=isCrazyGames(location.href)||isCrazyGames(document.referrer)||window.parent!==window;
   const timer=setTimeout(()=>{local=true;resolve()},hosted?4000:1200);
   const done=()=>{clearTimeout(timer);resolve()};
   async function init(){
     try{
       const cg=window.CrazyGames.SDK;await cg.init();
       if(!['crazygames','local'].includes(cg.environment))return;
       sdk=cg;
       if(!local)try{
         const db=sdk.data;
         db.getItem(key); // A disabled data module throws even when present.
         store=db;
       }catch{}
       try{settings(sdk.game.settings)}catch{}
       report('addSettingsChangeListener',settings);
       if(!started&&document.readyState!=='complete'){
          report('loadingStart');addEventListener('load',()=>report('loadingStop'),{once:true});
       }
       sync();
     }catch{}finally{done()}
   }
   if(window.CrazyGames?.SDK){init();return}
   const s=document.createElement('script');s.src='https://sdk.crazygames.com/crazygames-sdk-v3.js';
   s.onload=init;s.onerror=done;document.head.appendChild(s);
 });
}
window.cityHost={
 ready:connect(),
 get muted(){return muted},
 get recovered(){return recovered},
 get portal(){return portal},
 get rewardSDK(){return sdk},
 load(){
   try{
     lastRaw=(store||localStorage).getItem(key)??null;
     // Compare against the actual primary, but migrate only a decoded profile.
     recovered=false;
     validRaw=lastRaw;
     let data;
     try{data=decode(lastRaw)}
     catch{
       validRaw=(store||localStorage).getItem(backupKey)??null;
       data=lastRaw===null&&validRaw===null?{}:decode(validRaw);
       recovered=validRaw!==null;
     }
     readFailed=false;return data;
   }catch{readFailed=true;return memory.save||{}}
 },
 commitWorld(data){
   try{
     const db=store||localStorage,backup=key+'.before-world.1',raw=db.getItem(key);
     if(readFailed||(raw??null)!==lastRaw)return false;
     if(validRaw!=null&&db.getItem(backup)==null){
       db.setItem(backup,validRaw);
       if(db.getItem(backup)!==validRaw)return false;
     }
     const json=JSON.stringify(data);
     db.setItem(key,json);lastRaw=validRaw=json;memory.save=data;
     try{db.setItem(backupKey,json)}catch{}
     return true;
   }catch{return false}
 },
 save(data){
   memory.save=data;
   if(readFailed)return false;
   try{
     const db=store||localStorage;
     if((db.getItem(key)??null)!==lastRaw)return false;
     if(data.fuelBook&&validRaw&&!db.getItem(key+'.before-fuel.1')&&!JSON.parse(validRaw).fuelBook){
       db.setItem(key+'.before-fuel.1',validRaw);
     }
     const json=JSON.stringify(data);
     if(json===lastRaw)return true;
     db.setItem(key,json);lastRaw=validRaw=json;
     try{db.setItem(backupKey,json)}catch{}
     return true;
   }catch{return false}
 },
 play(value){playing=value;if(value)started=true;sync()},
 complete(n,total){
   report('reportGameCompletedPercentage',Math.min(100,Math.round(n*100/total)));
   if(n===total)report('happytime');
 }
};
})();

;
// Daily races use the same cars and courses as campaign runs. No new currency.
globalThis.DriftGoals=(()=>{
 'use strict';
 const catalogue=[
  ['coin','Collect 8 coins',8,6],
  ['jump','Take 2 ramps',2,9],
  ['near','Make 5 near misses',5,10],
  ['boost','Use your power twice',2,6],
  ['win','Reach an exit',1,12],
  ['sky','Catch 3 airborne coins',3,9],
  ['clean','Finish with at most 1 damage point',1,14],
  ['smash','Break through 3 obstacles',3,9]
 ];
 const starter={coin:['First coin',2],jump:['First jump',5]};
 const day=()=>Math.floor(Date.now()/86400000);
 function today(profile,now=day()){
  const state=profile.raceGoals??={};
  const saved=state.daily;
  if(!saved||!Number.isInteger(saved.day)||saved.day<now||!Array.isArray(saved.ids)||
     saved.ids.length!==3||!saved.ids.every(id=>Number.isInteger(id)&&catalogue[id])||
     !saved.progress||typeof saved.progress!=='object'){
   const ids=[now%4,4+Math.floor(now/2)%4,(now+3)%4];
   state.daily={day:now,ids,progress:{}};
  }
  return state.daily;
 }
 function tasks(profile,now){
  const d=today(profile,now);
  return d.ids.map(i=>{
   const [key,title,target,credits]=catalogue[i];
   return {key,title,target,credits,count:d.progress[key]||0};
  });
 }
 function event(profile,run,key,data,now){
  if(run.roam||!['coin','jump','near','boost','win','smash'].includes(key))return [];
  const d=today(profile,now),state=profile.raceGoals,rewards=[];
  if(starter[key]&&!state[key]){
   state[key]=true;
   rewards.push(starter[key]);
  }
  for(const id of d.ids){
   const [kind,title,target,credits]=catalogue[id];
   if(kind!==key && !(kind==='sky'&&key==='coin'&&data?.kind==='skycoin') &&
       !(kind==='clean'&&key==='win'&&run.damage<=1))continue;
   const n=Number.isInteger(d.progress[kind])?d.progress[kind]:0;
   if(n>=target)continue;
   d.progress[kind]=n+1;
   if(n+1===target)rewards.push([title,credits]);
  }
  // Keep bonuses in the normal bank so a fine, retry or tab switch settles once.
  for(const [,value] of rewards){
   run.coins+=value;
   run.goalBonus=(run.goalBonus||0)+value;
  }
  return rewards;
 }
 function next(profile,cars){
  const car=cars.find((c,i)=>!profile.owned.includes(i));
  if(!car)return null;
  return {name:car.name,cost:car.cost,have:Math.min(car.cost,profile.money),left:Math.max(0,car.cost-profile.money)};
 }
 return {today,tasks,event,next};
})();

;
// Escape City · motor and effects synthesized entirely in Web Audio.
(() => {
  'use strict';
  let ac, master, bus, fx, motor, hiss, pickup, keys;
  let scene = 'silent', fxOn = true, away = false;
  let levels={engineVolume:100,environmentVolume:100,effectsVolume:100};
  let engine, shiftAt = -2, gear = 0, rpm = 0;
  const clamp = x => Math.min(1, Math.max(0, x || 0));
  const transient = new Set();

  const node = (n, dest) => { n.connect(dest); return n; };
  function gain(dest, value) {
    const n = node(ac.createGain(), dest);
    n.gain.value = value;
    return n;
  }
  function filter(dest, type, freq, q = .7) {
    const n = node(ac.createBiquadFilter(), dest);
    n.type = type; n.frequency.value = freq; n.Q.value = q;
    return n;
  }
  function wave(harmonics) {
    const b = Float32Array.from([0, ...harmonics]);
    return ac.createPeriodicWave(new Float32Array(b.length), b);
  }
  function osc(dest, shape, pitch) {
    const n = node(ac.createOscillator(), dest);
    if (typeof shape === 'string') n.type = shape;
    else n.setPeriodicWave(shape);
    n.frequency.value = pitch;
    return n;
  }
  function noise(dest) {
    const n = node(ac.createBufferSource(), dest);
    n.buffer = hiss; n.loop = true;
    return n;
  }
  function gate(dest, t, amp, duration, attack = .004, sustain = .05) {
    const env = gain(dest, 0);
    const p = env.gain;
    p.setValueAtTime(0, t);
    p.linearRampToValueAtTime(amp, t + attack);
    p.linearRampToValueAtTime(.84 * amp, t + attack + duration * sustain);
    p.exponentialRampToValueAtTime(.00003, t + duration);
    p.linearRampToValueAtTime(0, t + duration + .006);
    return env;
  }
  function tone(dest, t, freq, duration, amp, shape = 'sine', end = 0, attack = .005, sustain = .09) {
    if(transient.size>=48)return;
    const envelope=gate(dest, t, amp, duration, attack, sustain);
    const voice = osc(envelope, shape, freq);
    transient.add(voice);
    if (end) {
      voice.frequency.setValueAtTime(freq, t);
      voice.frequency.exponentialRampToValueAtTime(end, t + duration * .83);
    }
    voice.onended=()=>{transient.delete(voice);voice.disconnect();envelope.disconnect()};
    voice.start(t); voice.stop(t + duration + .008);
    return voice;
  }
  function burst(dest, t, duration, amp, freq, q, end = 0, attack = .003, offset) {
    if(transient.size>=48)return;
    const envelope=gate(dest, t, amp, duration, attack);
    const color = filter(envelope, 'bandpass', freq, q);
    if (end) {
      color.frequency.setValueAtTime(freq, t);
      color.frequency.exponentialRampToValueAtTime(end, t + duration);
    }
    const voice = noise(color);
    transient.add(voice);
    voice.onended=()=>{transient.delete(voice);voice.disconnect();color.disconnect();envelope.disconnect()};
    voice.start(t, offset ?? Math.random()); voice.stop(t + duration + .008);
    return voice;
  }
  function create() {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return;
    ac = new Context({latencyHint:'balanced'});
    master = gain(ac.destination, 0);
    master.channelCountMode="explicit"; master.channelCount=2;
    const limiter = node(ac.createDynamicsCompressor(), master);
    limiter.threshold.value = -12; limiter.ratio.value = 4; limiter.knee.value = 8;
    limiter.attack.value = .003; limiter.release.value = .11;
    bus = filter(limiter, 'highpass', 29);
    fx = gain(bus, 0);
    motor = gain(bus, 0);
    hiss = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    const samples = hiss.getChannelData(0);
    for (let i=0; i<samples.length; i++) samples[i] = Math.random()*2-1;

    pickup = wave([1,.42,.24,.19,.12,.09,.08,.06,.03,.02]);
    keys = wave([1,.30,.14,.08,.04,.07,.018]);
    sync();
  }

  function fade(param, value, tau=.024) {
    param.setTargetAtTime(value, ac.currentTime, tau);
  }
  // A native looping control signal sweeps each horn on the audio clock.
  // Frames update the listener position only. No note timers or downloads.
  const sirenShapes=[];
  function sirenShape(ems){
    const rate=8000,period=ems?4.8:5.6;
    const curve=ac.createBuffer(1,Math.round(rate*period),rate);
    const data=curve.getChannelData(0);
    const smooth=x=>x*x*(3-2*x);
    for(let i=0;i<data.length;i++){
      const t=i/rate;
      if(ems){
        // Two-tone horn with a brief glide between low and high notes.
        const u=t%1.2;
        data[i]=u<.055?smooth(u/.055):u<.56?1:u<.64?1-smooth((u-.56)/.08):0;
        data[i]+=.006*Math.sin(2*Math.PI*5*t);
      }else{
        // Long, asymmetric wail followed by a burst of four short yelps.
        const u=t<3.84?(t%1.92)/1.92:((t-3.84)%.44)/.44;
        const rise=u<.43?u/.43:(1-u)/.57;
        data[i]=smooth(rise)*(t<3.84?1:.91);
      }
    }
    const shape=wave(ems?[1,.56,.21,.09,.067,.036,.018]:[1,.19,.38,.09,.12,.055,.045]);
    return {curve,shape};
  }
  function startSiren(ems){
    const {curve,shape}=sirenShapes[+ems] ||= sirenShape(ems);
    const output=gain(motor,0);
    const pan=ac.createStereoPanner?node(ac.createStereoPanner(),output):null;
    const air=filter(pan||output,'lowpass',3600);
    const horn=osc(air,shape,ems?675:535);
    const modulator=gain(horn.frequency,ems?265:885);
    const control=node(ac.createBufferSource(),modulator);
    control.buffer=curve;control.loop=true;
    // A quieter, darker reflection gives the horn a little space.
    const echoGain=gain(air,.16),echoFilter=filter(echoGain,'lowpass',1750);
    const echo=node(ac.createDelay(.15),echoFilter);
    echo.delayTime.value=ems?.073:.097;horn.connect(echo);
    const t=ac.currentTime;
    horn.start(t);control.start(t);
    return {control,horn,output,pan,air,last:t,nodes:[control,modulator,horn,output,pan,air,echo,echoGain,echoFilter].filter(Boolean)};
  }
  function stopSiren(v){
    if(!v)return;
    const t=ac.currentTime;
    v.output.gain.cancelScheduledValues(t);
    v.output.gain.setTargetAtTime(0,t,.025);
    v.control.stop(t+.16);v.horn.stop(t+.16);
    v.horn.onended=()=>{for(const n of v.nodes)n.disconnect()};
  }
  // Mix only the closest active source of each kind, even in a large chase.
  function updateSiren(g,listener,ems,t,dt){
    const key=ems?'ambulance':'police';
    let source,range=120,right=0;
    if(g.roam){
      const service=g.life?.trafficPolice?.unit;
      const units=ems?g.life.rescues:service?.phase==='arriving'&&!g.patrol.units.length?[service]:g.patrol.units;
      for(const unit of units){
        if(ems?unit.phase!=='approach'&&unit.phase!=='transport':!unit.visible||unit.officer)continue;
        const dx=unit.x-listener.x,dz=unit.z-listener.z,d=Math.hypot(dx,dz);
        if(d>=range)continue;
        source=unit;range=d;
        right=(dx*Math.cos(g.cam)-dz*Math.sin(g.cam))/Math.max(4,d);
      }
    }else if(!ems){
      for(const unit of g.pursuers||[]){
        if(unit.distance<range){source=unit;range=Math.max(4,unit.distance);right=Math.max(-1,Math.min(1,(unit.lane-g.lane)*.4))}
      }
    }
    let v=engine[key];
    if(!source){
      if(v&&t-v.last>.45){stopSiren(v);engine[key]=null}
      else if(v&&!v.quiet){
        v.output.gain.cancelScheduledValues(t);fade(v.output.gain,0,.072);v.quiet=true;
      }
      return;
    }
    if(!v)v=engine[key]=startSiren(ems);
    const approach=v.source===source&&dt<.24?(v.range-range)/dt:0;
    v.source=source;v.range=range;v.last=t;v.quiet=false;
    const level=(ems?.094:.076)*Math.min(1,(120-range)/30)/(1+(range/27)**1.55);
    const volume=v.output.gain;
    volume.cancelScheduledValues(t);
    volume.setTargetAtTime(level,t,.075);
    // A stalled renderer must not leave a continuous siren behind.
    volume.setTargetAtTime(0,t+.33,.075);
    fade(v.horn.detune,Math.max(-155,Math.min(155,approach*5)),.125);
    fade(v.air.frequency,1350+4500/(1+range/19),.11);
    if(v.pan)fade(v.pan.pan,.76*right,.08);
  }
  function emergency(g){
    if(!engine||ac.state!=='running')return;
    const t=ac.currentTime,dt=t-engine.lastListen;
    if(dt<.04)return;
    engine.lastListen=t;
    const listener=g.roam&&g.onFoot?g.walker:g;
    updateSiren(g,listener,false,t,dt);
    updateSiren(g,listener,true,t,dt);
  }
  // Render 16 four-stroke cycles once. Slight differences in firing
  // time and cylinder pressure keep the exhaust from sounding like a note.
  let exhaust;
  const targets=new WeakMap();
  function exhaustLoop(){
    const b=ac.createBuffer(1,48000,48000), data=b.getChannelData(0);
    for(let i=0;i<64;i++){
      const at=i*750+Math.floor(Math.random()*24);
      const pressure=[1,.82,.94,.76][i%4]*(.88+.22*Math.random());
      for(let j=0;j<1250;j++){
        const a=j*2*Math.PI/750;
        const pulse=Math.sin(a)+.52*Math.sin(2.34*a)+.24*Math.sin(5.1*a);
        data[(at+j)%48000]+=pressure*(1-Math.exp(-j/12))*Math.exp(-j/310)*
          (.79*pulse+.32*(Math.random()-.5));
      }
    }
    return b;
  }
  // Keep at most one warning oscillator, regardless of how many sensors fire.
  // The same clock that drives the mixer gates the pulses. A stalled frame
  // silences even the closest zone without relying on a JavaScript timer.
  const periods=[0,.96,.63,.38,.19,0];
  function stopProximity(e,t){
    const a=e.parking;
    if(!a)return;
    e.parking=null;
    a.out.gain.cancelScheduledValues(t);
    a.out.gain.setTargetAtTime(0,t,.005);
    a.osc.stop(t+.03);
  }
  function proximity(e,g,t){
    const p=g?.proximity,o=g?.settings?.vehicleRealism?.parkingSensors;
    const volume=clamp((o?.volume??75)/100);
    if(!p?.active||!g.seated||g.over||!o?.enabled||!o.soundEnabled||!volume||!(p.zone>=1&&p.zone<=5)){
      stopProximity(e,t);return;
    }
    let a=e.parking;
    const hz=p.rear?645:975;
    if(!a){
      const out=gain(e.output,0);
      const pan=ac.createStereoPanner?node(ac.createStereoPanner(),out):null;
      const voice=osc(pan||out,'sine',hz);
      voice.onended=()=>{voice.disconnect();pan?.disconnect();out.disconnect()};
      voice.start(t);
      a=e.parking={osc:voice,out,pan,zone:0,next:0,rear:p.rear};
    }
    if(a.rear!==p.rear){fade(a.osc.frequency,hz,.008);a.rear=p.rear}
    if(a.pan&&p.index>=0&&a.nearest!==p.index){
      a.nearest=p.index;
      fade(a.pan.pan,((p.index%4)-1.5)*.27,.035);
    }
    if(p.zone===a.zone&&a.volume===volume&&t<a.next)return;
    const period=periods[p.zone];
    a.zone=p.zone;a.volume=volume;a.next=t+(period||.12);
    a.out.gain.cancelScheduledValues(t);
    a.out.gain.setTargetAtTime(volume*.075,t,.006);
    a.out.gain.setTargetAtTime(0,t+(period ? .09 : .34),.011);
  }
  function silence(voice){
    if(voice&&transient.has(voice))voice.stop(ac.currentTime);
  }
  // Render short mechanical events once per transition. The crank slows
  // on compression, and firing pulses excite exhaust and block resonances.
  function mechanical(e,name,t,pitch,duration,volume){
    const crank=name==='starter',stop=name==='shutdown';
    const rate=24000,n=Math.ceil(rate*duration),tau=2*Math.PI;
    const buffer=ac.createBuffer(1,n,rate),out=buffer.getChannelData(0);
    let cycle=.96,gear=0,age=1,seed=57,air=0,pressure=0;
    for(let i=0;i<n;i++){
      const time=i/rate,u=time/duration;
      const load=.5+.5*Math.cos(tau*cycle);
      const hz=crank?(4+4*(1-Math.exp(-time*12)))*(1-.33*load):
        stop?27*(1-u)**1.45:28+19*Math.sin(Math.PI*u)*(1-u);
      cycle+=pitch*hz/rate;
      if(cycle>=1){
        cycle-=1;age=0;
        pressure=.85+.15*Math.sin(83*time);
      }
      seed=(Math.imul(1664525,seed)+1013904223)>>>0;
      const noise=seed/2147483648-1;
      air+=.25*(noise-air);
      gear+=tau*hz*pitch*27/rate;
      const a=tau*age*pitch;
      const thump=pressure*Math.exp(-age*(crank?56:71))*
        (Math.sin(88*a)+.52*Math.sin(157*a)+.24*Math.sin(319*a)+.64*air);
      const mesh=(.34+.66*load)*(.26*Math.sin(gear)+.12*Math.sin(gear*2)+
        .065*Math.sin(gear*5)+.36*air);
      const env=Math.min(1,time*240,(duration-time)*40);
      out[i]=env*(crank?(.52*thump+mesh):thump*(stop?1-u:1-u*.9));
      age+=1/rate;
    }
    const envelope=gain(e.output,volume*(crank?.14:.21));
    const voice=node(ac.createBufferSource(),envelope);
    voice.buffer=buffer;transient.add(voice);
    voice.onended=()=>{transient.delete(voice);voice.disconnect();envelope.disconnect()};
    voice.start(t);
    return {voice,envelope};
  }
  function releaseMotor(e){
    if(!e.starter)return;
    const {voice,envelope}=e.starter;e.starter=null;
    if(!transient.has(voice))return;
    envelope.gain.setTargetAtTime(0,ac.currentTime,.004);
    voice.stop(ac.currentTime+.022);
  }
  function cabinCue(name,data,t){
    const e=engine;
    if(!e||ac.state!=='running')return;
    const motorCue=['starter','engineStarted','shutdown','ignitionClick'].includes(name);
    const v=clamp(data?.volume??.75)*(motorCue?levels.engineVolume/100:1);
    if(!v)return;
    const pitch=data?.bodyType==='bus'?.61:data?.bodyType==='van'?.76:
      data?.car===1?1.24:data?.car===3?1.13:data?.car===2?.77:1.06;
    // Use fixed offsets in the shared noise bed so cab controls don't draw
    // random numbers from the game's simulation.
    switch(name){
      case 'ignitionClick':
        burst(e.output,t,.046,.073*v,1040,1.2,370,.003,.35);
        break;
      case 'starter':{
        if(e.starter)return;
        const duration=Math.min(3,Math.max(.15,data?.duration||.9));
        burst(e.output,t,.072,.09*v,1480,.8,370,.003,.1);
        e.starter=mechanical(e,name,t+.018,pitch,duration-.018,v);
        break;
      }
      case 'engineStarted':
        releaseMotor(e);
        e.catchAt=t;
        mechanical(e,name,t,pitch,.28,v);
        break;
      case 'shutdown':
        releaseMotor(e);
        e.catchAt=null;
        mechanical(e,name,t,pitch,.5,v);
        burst(e.output,t+.36,.105,.044*v,850,.8,210,.004,.25);
        break;
      case 'buckle':case 'unbuckle':{
        silence(e.warning);
        const fasten=name==='buckle';
        burst(e.output,t,.052,.118*v,fasten?2700:1700,1,1100,.003,.73);
        tone(e.output,t+.016,fasten?735:375,.066,.048*v,'triangle',fasten?195:930);
        break;
      }
      case 'beltWarning':
        if(!e.parking&&!transient.has(e.warning))
          e.warning=tone(e.output,t,1210,.24,.066*v,'sine',0,.012,.46);
        break;
    }
  }
  // Each engine owns its output so a rapid restart cannot reopen an old loop.
  function setEngine(on) {
    if (!on && engine) {
      const old=engine, t=ac.currentTime;
      engine=null;
      stopProximity(old,t);
      releaseMotor(old);silence(old.warning);
      stopSiren(old.police);stopSiren(old.ambulance);
      old.output.gain.cancelScheduledValues(t);
      old.output.gain.setTargetAtTime(0,t,.009);
      for(const source of old.sources)source.stop(t+.065);
      old.sources[0].onended=()=>{for(const n of old.nodes)n.disconnect()};
    }
    if (!on || engine) return;
    const output=gain(motor,0), sources=[],nodes=[output];
    const own=n=>(nodes.push(n),n);
    function loop(buffer,dest){
      const s=node(ac.createBufferSource(),dest);
      s.buffer=buffer;s.loop=true;sources.push(s);nodes.push(s);s.start();
      return s;
    }
    const intake=own(filter(output,'lowpass',620));
    const rev=own(gain(intake,0));
    const bass=loop(exhaust ||= exhaustLoop(),rev);
    const air=own(gain(output,0)),tire=own(gain(output,0));
    loop(hiss,own(filter(air,'bandpass',690,.8)));
    const slip=own(filter(tire,'bandpass',1150,4));
    loop(hiss,slip);
    // Shared low-level beds avoid one audio graph per city object.
    const ambient=own(gain(output,0)),ambientColor=own(filter(ambient,'bandpass',480,.65));
    const airBed=loop(hiss,ambientColor);
    // The rain filter shares the same noise source and engine lifetime.
    const rain=own(gain(output,0)),rainColor=own(filter(rain,'bandpass',2600,.58));
    airBed.connect(rainColor);
    const traffic=own(gain(output,0));
    const trafficPan=ac.createStereoPanner?own(node(ac.createStereoPanner(),traffic)):null;
    const trafficColor=own(filter(trafficPan||traffic,'lowpass',520));
    const trafficMotor=loop(exhaust,trafficColor);trafficMotor.playbackRate.value=.63;
    const echoGain=own(gain(output,0)),echoColor=own(filter(echoGain,'lowpass',1450));
    const echo=own(node(ac.createDelay(.25),echoColor));echo.delayTime.value=.14;rev.connect(echo);
    gear=0;rpm=0;shiftAt=-2;
    engine={sources,nodes,output,intake,rev,bass,air,tire,slip,ambient,ambientColor,rain,rainColor,traffic,trafficPan,trafficMotor,echoGain,
      lastUpdate:-1,lastListen:-1,lastEnvironment:-1,nextAmbient:0,load:0};
  }
  function drive(speed, drift, boosting, airborne, game) {
    if (!engine || ac.state !== 'running') return;
    const e=engine,t=ac.currentTime,v=clamp(speed);
    const dt=t-e.lastUpdate;
    if(dt<.032)return;
    const ignition=game?.ignition,settings=ignition?.mode==='Classic'?null:ignition?.engine;
    if(game?.proximity||e.parking)proximity(e,game,t);
    if(e.starter&&ignition?.state!=='STARTING')releaseMotor(e);
    if(e.warning&&(!ignition?.warning||e.parking||!game.seated)){silence(e.warning);e.warning=null}
    // Schedule the release on the audio clock, even if drawing stops entirely.
    const volume=e.output.gain;
    volume.cancelScheduledValues(t);
    if(dt>=.32)volume.setTargetAtTime(1,t,.038);
    volume.setTargetAtTime(0,t+.32,.064);
    if(dt>=.32){rpm=0;e.load=0}
    const accelerating=dt>=.32?0:clamp((v-e.speed)/dt*2.8);
    const demand=game?(game.gas&&!game.stopping?.28+accelerating*.72:accelerating*.15):accelerating;
    e.load+=(demand-e.load)*(1-Math.exp(-dt/.11));
    const load=e.load;
    e.speed=v;e.lastUpdate=t;
    const nextGear=game?.tx?game.tx.gear:game?.reverse?0:Math.min(5,Math.floor(v*5.6+(v*5.6<gear?.09:0)));
    if(!rpm)gear=nextGear;
    if (nextGear !== gear && t-shiftAt > .29 && !airborne) {
      if (nextGear>gear&&!game?.tx) {
        shiftAt=t;
        burst(e.output,t,.135,.065,230,.65,105);
      }
      gear=nextGear;
    }
    const shift=Math.max(0,1-(t-shiftAt)*6);
    const profile=game?.bodyType==='bus'?[.61,1.15,.72]:game?.bodyType==='van'?[.76,1.06,.83]:
      [[1.06,1,1.1],[1.24,.8,1.29],[.77,1.21,.76],[1.13,.9,1.2]][game?.car??0]||[1,1,1];
    const idle=game&&!game.seated?.5/(1+Math.hypot(game.footX||0,game.footY||0)/5):1;
    rpm = game?.tx?.rpm??920+v*2650+clamp(v*5.6-gear)*1830+load*340+(boosting?520:0)+(airborne?680:0);
    const flare=e.catchAt==null?0:.48*Math.exp(-Math.max(0,t-e.catchAt)/.19);
    const pitch=(1+flare)*rpm/1920*profile[0]*(1-.13*shift);
    const skid=airborne?0:game?clamp(game.motion?.slip||0):clamp(drift)*v;
    // Steady cruising needs no repeated parameter events.
    function target(param,value,epsilon,tau){
      const prev=targets.get(param);
      if(prev!==undefined && Math.abs(prev-value)<epsilon && value!==0)return;
      if(prev===value)return;
      targets.set(param,value);
      param.setTargetAtTime(value,t,tau);
    }
    let level=1;
    if(settings){
      const atIdle=rpm<=(game.tx?.idle??850)+65&&!boosting;
      if(settings.soundEnabled===false||ignition.state!=='RUNNING'||(atIdle&&settings.idleSound===false))level=0;
      else level=clamp((settings.volume??75)/100)/.75;
    }
    if(!settings||pitch>0)target(e.bass.playbackRate,pitch,.003,.105);
    target(e.rev.gain,(.055+.039*flare+.045*v+.066*load+(boosting?.032:0))*profile[1]*idle*(1-.42*shift)*level*levels.engineVolume/100,.002,level ? .085 : .018);
    target(e.intake.frequency,(320+v*380+load*650+(boosting?420:0))*profile[2],12,.09);
    target(e.air.gain,(v*v*(.105+.085*(game?.cityLife?.window||0))+(boosting?.05:0))*idle*levels.engineVolume/100,.002,.095);
    target(e.tire.gain,skid*.29*levels.engineVolume/100,.002,.065);
    if(skid>.01)target(e.slip.frequency,1350-skid*410,15,.055);
  }

  function environment(g){
    if(!engine||!ac||ac.state!=='running')return;
    const e=engine,t=ac.currentTime;if(t-e.lastEnvironment<.12)return;
    e.lastEnvironment=t;
    const place=g.environment||(g.roam?'city':g.city===0?'waterfront':g.city===1?'park':g.city===2?'highway':'city');
    const palette={city:[.011,530],market:[.018,920],waterfront:[.027,330],tunnel:[.012,205],highway:[.022,470],park:[.014,1250]};
    const [level,color]=palette[place]||palette.city;
    const motion=.82+.18*Math.sin(t*(place==='waterfront'?.64:.23));
    const env=levels.environmentVolume/100;
    fade(e.ambient.gain,level*motion*env,.32);fade(e.ambientColor.frequency,color,.5);
    fade(e.echoGain.gain,place==='tunnel'?.19:0,.22);
    const raining=g.roam&&g.settings?.rain,underCover=place==='tunnel';
    const spray=g.onFoot?0:clamp(g.speed/36);
    fade(e.rain.gain,raining?(underCover?.005:.034+.012*spray+.003*Math.sin(t*2.2))*env:0,.24);
    fade(e.rainColor.frequency,underCover?520:2350+950*spray,.22);
    let nearby=clamp(g.nearTraffic),pan=0,range=42,nearest;
    if(g.roam&&g.life){
      const listener=g.onFoot?g.walker:g;
      for(const car of g.life.cars){
        const dx=car.x-listener.x,dz=car.z-listener.z,d=Math.hypot(dx,dz);
        if(d<range){range=d;nearest=car;pan=(dx*Math.cos(g.cam)-dz*Math.sin(g.cam))/Math.max(3,d)}
      }
      if(nearest)nearby=Math.max(nearby,Math.max(0,1-range/42));
    }else if(g.objects){
      for(const car of g.objects){
        if(car.kind!=='traffic'||car.ghost||Math.abs(car.z)>range)continue;
        range=Math.abs(car.z);nearby=Math.max(nearby,1-range/42);pan=Math.max(-1,Math.min(1,(car.lane-g.lane)*.45));
      }
    }
    fade(e.traffic.gain,nearby*nearby*.034*env,.14);
    if(e.trafficPan)fade(e.trafficPan.pan,Math.max(-.8,Math.min(.8,pan*.8)),.15);
    fade(e.trafficMotor.playbackRate,.5+(nearest?Math.min(1,nearest.speed/35):g.speed/90)*.55,.18);
    if(!e.nextAmbient)e.nextAmbient=t+5;
    if(t<e.nextAmbient)return;
    e.nextAmbient=t+9+Math.random()*9;
    if(env<=0)return;
    if(g.weatherKind==='Storm'){burst(e.output,t+.02,1.8,.09*env,65,.5,38,.14);return}
    if(place==='park'&&!(g.darkness>.5)){
      tone(e.output,t+.01,1750,.12,.015*env,'sine',2650,.01);
      tone(e.output,t+.19,2450,.14,.01*env,'sine',1850,.01);
    }else if(place==='waterfront'){
      tone(e.output,t+.01,780,.45,.012*env,'sine',1180,.08);
    }else if(nearby>.35&&(place==='city'||place==='market')){
      const strength=.012*nearby*env;
      tone(e.output,t+.01,349,.18,strength,'triangle',0,.025,.3);
      tone(e.output,t+.01,440,.18,strength*.7,'triangle',0,.025,.3);
    }
  }

  function sync() {
    if (!ac) return;
    const visible = !document.hidden && !away;
    const race = scene === 'race';

    fade(master.gain,visible?.84:0,.011);
    fade(fx.gain,fxOn?.86*levels.effectsVolume/100:0,.012);
    fade(motor.gain,fxOn && race?.87:0,.014);
    setEngine(visible && fxOn && race);

    if(!visible||!fxOn){
      for(const source of transient)try{source.stop(ac.currentTime+.012)}catch{}
    }

    if (!visible && ac.state === 'running') ac.suspend().catch(()=>{});
    if (visible && ac.state==='suspended') ac.resume().catch(()=>{});
  }
  const recent=new Map();
  function play(name,data) {
    if (!ac || !fxOn || away || document.hidden) return;
    const t = ac.currentTime+.012;
    // Coalesce duplicate effects arriving in the same catch-up frame.
    if(t-(recent.get(name)??-1)<(name==='horn'?.28:.055))return;
    recent.set(name,t);
    const strength=Math.max(.12,clamp(data?.strength??.7));
    switch(name) {
      case 'ignitionClick':case 'starter':case 'engineStarted':case 'shutdown':
      case 'buckle':case 'unbuckle':case 'beltWarning':
        cabinCue(name,data,t);break;
      case 'horn': {
        const note=data?.bodyType==='bus'?220:data?.bodyType==='van'?303:396;
        tone(fx,t,note,.36,.105,keys,note*.99,.012,.66);
        tone(fx,t+.009,note*1.21,.34,.086,keys,note*1.20,.009,.68);
        break;
      }
      case 'click':
        tone(fx,t,650,.069,.105,'triangle',850);
        burst(fx,t,.039,.063,2400,.64); break;
      case 'start':
        burst(fx,t,.38,.19,115,.9,285,.02);
        burst(fx,t,.62,.22,250,.6,1300,.18); break;
      case 'trafficWhistle': tone(fx,t,2370,.12,.045,'sine',2650);tone(fx,t+.16,2580,.13,.035,'sine',2270);break;
      case 'trafficRadio': burst(fx,t,.14,.035,1650,.6);tone(fx,t+.16,780,.08,.027,'triangle',630);break;
      case 'beep': tone(fx,t,554,.17,.135,keys); break;
      case 'go': burst(fx,t,.23,.16,320,.75,1100); break;
      case 'city-radio':tone(fx,t,1080,.06,.027,'sine',1080);burst(fx,t+.06,.15,.035,1800,1,1100);break;
      case 'reverseTone':tone(fx,t,790,.16,.048,'sine',790);break;
      case 'upshift':case 'downshift':
        tone(fx,t,name==='upshift'?175:105,.08,.028,'triangle',name==='upshift'?95:205);break;
      case 'selectP':case 'selectR':case 'selectN':case 'selectD':case 'selectM':
        tone(fx,t,({selectP:108,selectR:268,selectN:195,selectD:155,selectM:180})[name],.09,.04,'triangle',94);
        burst(fx,t,.045,.026,350,.55,155);break;
      case 'relayOn':case 'relayOff':{
        const on=name==='relayOn',gain=data/100;
        tone(fx,t,on?1150:795,.033,.064*gain,'triangle',on?540:360);
        burst(fx,t,.021,.045*gain,on?3100:1900,.55);break;
      }
      case 'gear':
        tone(fx,t,145,.06,.035,'triangle',90);
        burst(fx,t,.055,.035,380,.65,180);break;
      case 'door':
        burst(fx,t,.075,.075,1650,.8,520);
        tone(fx,t+.035,104,.19,.12,'sine',45);
        burst(fx,t+.045,.15,.08,390,.7,190);break;
      case 'scrape':
        burst(fx,t,.22+strength*.18,.055+strength*.12,1950,.75,750,.013);
        tone(fx,t,155,.13,.022+strength*.025,'triangle',92);break;
      case 'curb':
        tone(fx,t,86,.15,.07+strength*.08,'sine',37);
        burst(fx,t,.12,.045+strength*.09,430,.6,180);break;
      case 'bump':
        tone(fx,t,111,.22,.09+strength*.13,'triangle',40);
        burst(fx,t,.23,.12+strength*.2,620,.55,150);break;
      case 'coin': burst(fx,t,.085,.15,3900,3,2900); break;
      case 'repair': burst(fx,t,.18,.16,730,.8,1800); break;
      case 'buy': burst(fx,t,.12,.19,2400,2,810); break;
      case 'near':
        burst(fx,t,.28,.19,2300,.45,350,.042);
        tone(fx,t,413,.21,.044,'sine',191); break;
      case 'jump':
        burst(fx,t,.51,.19,535,.7,1900,.034);
        tone(fx,t,148,.37,.062,'triangle',623); break;
      case 'land':
        tone(fx,t,97,.24,.205,'sine',38);
        burst(fx,t,.18,.234,520,.51,150); break;
      case 'boost':
        burst(fx,t,.75,.33,364,.69,3950,.044);
        tone(fx,t,84,.69,.093,pickup,420,.031,.17);
        tone(fx,t,87,.44,.146,'sine',32); break;
      case 'crash':tone(fx,t,96,.17,.13,'triangle',42);burst(fx,t,.20,.12,480,.5,110);break;
      case 'win': burst(fx,t,.44,.21,490,.62,2400,.04); break;
      case 'fail': burst(fx,t,.38,.24,510,.7,95); break;
    }
  }
  window.motorSound = Object.freeze({
    unlock() {
      try {
        if (!ac) create();
        if (ac && ac.state !== 'running' && !document.hidden) ac.resume().catch(()=>{});
      } catch { /* Audio is optional in restricted players. */ }
    },
    mix(_unused,fxBool) {
      if (fxOn===!!fxBool) return;
      fxOn=!!fxBool; sync();
    },
    scene(name) {
      if (scene===name) return;
      scene=name; sync();
    },
    levels(o){levels=o;sync()},
    drive,emergency,environment,play
  });
  document.addEventListener('visibilitychange',sync);
  window.addEventListener('pagehide',()=>{away=true;sync()});
  window.addEventListener('pageshow',()=>{away=false;sync()});
})();

;
// Escape City — original projected bodywork. Dimensions are in units of 1/200 car width.
// Each vertex is [across, up, longitudinal parallax] relative to the rear bumper.
(() => {
  'use strict';
  const paints = [
    // sunlit, main, shaded, deep, rim, roof height, roof half-width
    ['#ff9160','#ff3922','#c01029','#690b2d','#ffc794',115,50],
    ['#90faff','#00ccf7','#0070b8','#113484','#c8ffff',129,56],
    ['#fff477','#ffba12','#d3670c','#753115','#fffbc0',123,57],
    ['#efabff','#aa48ff','#6920ca','#330472','#f6cfff',113,49],
    ['#55678d','#213054','#10152d','#090c20','#bbd4f6',130,55],
    ['#8dceff','#3682e7','#2147ad','#112263','#bde4ff',135,53],
    ['#fff37c','#ffb309','#cd5b0b','#833914','#fff7ce',130,55],
    ['#ffffff','#e5e6fb','#9fafd5','#64698c','#fff',186,77],
    ['#6df0df','#09b9a6','#027780','#064464','#acfff2',145,59],
    ['#d2fcf5','#47bcb2','#287e89','#1b4059','#ebfff1',186,77]
  ];
  const ink='#08091e', tire='#090918', black='#111328', grey='#373855', chrome='#9ba5c6';
  const sides=[-1,1];
  const finishes=new Map();
  function respray(color){
    if(finishes.has(color))return finishes.get(color);
    const rgb=color.slice(1).match(/../g).map(x=>parseInt(x,16));
    const tint=(amount,r,g,b)=>'#'+[r,g,b].map((channel,i)=>
      Math.round(rgb[i]+(channel-rgb[i])*amount).toString(16).padStart(2,'0')).join('');
    const palette=[tint(.39,255,249,227),color,tint(.39,15,18,67),tint(.72,6,6,34),tint(.72,255,255,245)];
    finishes.set(color,palette);
    return palette;
  }
  window.carArt = function carArt(c, model, x, y, width, yaw=0, time=0, boost=false, brake=false, damage=0, bodyType='car', paint, indicator=0, headlights=false, occupant=null) {
    if (!(width>0)) return;
    const n=bodyType==='bus'?9:bodyType==='van'?7:paints[model]?Number(model):0;
    const custom=typeof paint==='string'&&/^#[0-9a-f]{6}$/i.test(paint);
    const [hi,main,shade,deep,rim]=custom?respray(paint):paints[n];
    const H=paints[n][5],R=paints[n][6];
    const cop=n===4, truck=n===8, bus=n===9, van=n===7||bus, sport=n<4, fast=n===0||n===3, detail=width>73;
    const spin=Math.max(-1,Math.min(1,yaw)), turn=Math.abs(spin);
    const lift=fast?66:truck?81:76;
    const scale=width/200;
    c.save();
    c.translate(x,y);c.scale(scale/(1+.21*turn),-scale);
    c.lineJoin='round';c.lineCap='round';
    // Drawing the near side and the far side from one set of body panels.
    let m=1;
    function pts(v) {
      const a=v[0]*m, depth=v[2]||0;
      return [a+(depth-17)*spin,v[1]+(v[1]>2?a*spin*.041:0)];
    }
    function path(poly) {
      c.beginPath();
      for(let i=0;i<poly.length;i++){
        const a=poly[i][0]*m, depth=poly[i][2]||0, h=poly[i][1];
        const xx=a+(depth-17)*spin, yy=h+(h>2?a*spin*.041:0);
        if(!i)c.moveTo(xx,yy);else c.lineTo(xx,yy);
      }
    }
    function p(fill,poly,stroke,line=1.45) {
      path(poly);c.closePath();
      c.fillStyle=fill;c.fill();
      if(stroke){c.strokeStyle=stroke;c.lineWidth=line;c.stroke()}
    }
    function l(col,line,...poly){
      path(poly);c.lineWidth=line;c.strokeStyle=col;c.stroke();
    }
    function rect(col,x1,y1,x2,y2,z=0){
      p(col,[[x1,y1,z],[x1,y2,z],[x2,y2,z],[x2,y1,z]]);
    }
    function disc(col,u,v,rx,ry,z=0) {
      const a=pts([u,v,z]);
      c.beginPath();c.ellipse(a[0],a[1],rx,ry,0,0,6.284);
      c.fillStyle=col;c.fill();
    }
    function bloom(col,u,v,r,stretch=1,z=0) {
      const a=pts([u,v,z]); c.save();c.translate(...a);c.scale(1,stretch);
      const g=c.createRadialGradient(0,0,.1,0,0,r);
      g.addColorStop(0,col+'e0');g.addColorStop(.3,col+'78');g.addColorStop(1,col+'00');
      c.fillStyle=g;c.fillRect(-r,-r,2*r,2*r);c.restore();
    }
    function grad(y1,y2,...colors) {
      const g=c.createLinearGradient(0,y1,0,y2);
      colors.forEach((col,i)=>g.addColorStop(i/(colors.length-1),col));return g;
    }
    const enamel=grad(18,lift,deep,shade,main,main,hi);
    const glass=grad(lift,H-5,'#0a0d24','#121529','#201c49','#595284');
    const top=grad(lift,H,shade,main,hi);
    const lamp=brake?'#fff':'#ffdfaf';
    const light=(col,w,...nodes)=>{l('#4a001b',w+4,...nodes);l('#ff002c',w+2,...nodes);l(col,w,...nodes)};
    function each(fn){for(m of sides)fn();m=1}
    function rearLights(){
      if(!indicator&&!headlights)return;
      each(()=>{
        const u=van?84:truck?86:80,v=van?60:truck?48:fast?54:58;
        if(headlights&&!brake)bloom('#ff1835',u,v,van?19:25,van?.94:.39);
        if(indicator!==2&&m!==indicator)return;
        bloom('#ffac13',u,v,36,.72);
        rect('#ff9708',u-(van?5:10),v-4,u+(van?5:10),v+4);
        rect('#fff5a7',u-(van?4:9),v-2,u+(van?4:9),v+2);
      });
    }
    function scuffs(){
      const amount=Math.max(0,Math.min(3,Number(damage)||0));
      if(amount<.2)return;
      // Three inexpensive, stable damage states move with the bodywork.
      m=1;
      l('#38223cd9',3.1,[-81,35],[-60,30],[-38,32]);
      l('#c2b4b09e',1.1,[-80,36],[-61,32],[-42,34]);
      l('#4b3447',2,[-77,41],[-63,37],[-51,38]);
      if(amount>=1.2){
        p('#1c182a',[[-93,20],[-87,31],[-75,26],[-64,25],[-71,18]]);
        l('#b5a6a8',1,[-88,31],[-79,27],[-64,25]);
        l('#162035',1.8,[20,H-23,31],[30,H-30,28],[24,H-40,24],[42,H-45,23]);
      }
      if(amount>=2.2){
        p('#3d243d',[[-92,lift-7],[-84,lift-5],[-74,lift-9],[-83,lift-17],[-91,lift-15]]);
        l('#b4a5b0',1.2,[-84,lift-5],[-83,lift-13],[-74,lift-9]);
        l('#34223e',2.7,[36,42],[48,35],[70,37],[85,28]);
      }
    }
    function flame(u,v,size=1) {
      if(!boost)return;
      const f=Math.sin(36*time+u*m)*6, t=v-(34+f)*size;
      bloom('#2b80ff',u,v-6,19*size,1.1);
      p('#463cffae',[[u-10,v],[u,t-9],[u+10,v]]);
      p('#07cfff',[[u-7,v],[u,t],[u+7,v]]);
      p('#efffff',[[u-4,v],[u,t+11],[u+4,v]]);
    }
    function pipe(u,v,size=1) {
      disc(ink,u,v,10*size,8*size);disc(chrome,u,v,9*size,7*size);
      disc('#303654',u,v-.6,8*size,6.3*size);disc('#030314',u,v,6.6*size,5.2*size);
      disc('#ff6746',u,v,4.5*size,3.6*size);disc('#481336',u,v+.6,4*size,3.1*size);
      flame(u,v,size);
    }
    function plate(u,v,w=14) {
      rect(ink,u-w-2,v-6,u+w+2,v+7);
      rect('#cbc8e0',u-w,v-4,u+w,v+5);
      if(detail){
        rect('#525b85',u-w,v+2,u+w,v+5);
        for(let i=-w+4;i<w-3;i+=3)rect('#353151',u+i,v-3,u+i+1.6,v+1);
      }
    }
    // Running gear. The far axle is visible as the vehicle turns.
    each(()=>{
      if(turn>.08){
        disc(tire,77,35,7+11*turn,23,50);
        disc('#343653',80,35,2+6*turn,18,50);
        disc(ink,81,35,1+4*turn,14,50);
        if(detail)l(chrome,1.2,[82,49,50],[83,35,51],[82,22,50]);
      }
      const w=sport?23:19;
      p(tire,[[90-w,0],[93,0],[95,4],[95,34],[89,49],[94-w,49],[87-w,32],[87-w,5]],ink,1.5);
      if(detail){
        rect('#1d1b30',91-w,1,94-w,34);
        rect('#202039',87,1,89,26);
        for(let i=4;i<27;i+=6)l('#24223a',1.1,[92-w,i],[101-w,i+2],[87,i]);
      }
      if(m*spin>.29){
        disc('#0b0b1c',93,23,8*turn,22,7);
        disc('#404360',94,23,6*turn,17,8);
        disc('#161931',94,23,4*turn,14,9);
      }
    });
    // Projected quarter panels, door cut lines and glass.
    each(()=>{
      p(grad(10,lift,deep,shade,main,hi),[[73,12,10],[78,9,44],[83,15,46],[84,44,46],[88,55,53],[84,lift-4,55],[70,lift+5,49],[54,H-12,39],[41,H-2,33],[67,lift,8],[83,15,6]],ink);
      if(!van){
        p(glass,[[57,H-8,33],[65,H-21,49],[75,lift+4,52],[61,lift+3,20],[50,H-5,29]],ink);
        l(hi,1.6,[80,lift,54],[73,lift-4,36],[84,lift-7,15]);
        p('#121222',[[79,17,38],[78,22,17],[84,26,18],[83,32,22],[82,18,42]]);
      }
      if(m*spin>.18){
        p(deep,[[88,41,12],[81,49,40],[82,35,41],[89,24,13]]);
        p('#15102c',[[85,40,18],[82,46,35],[83,40,35],[88,30,15]]);
        l(main,2,[85,27,16],[78,21,42]);
        if(cop)p('#e2f2ff',[[83,64,42],[86,58,15],[86,31,15],[84,35,42]]);
      }
      if(!van){
        const b=lift+6;
        p(black,[[62,b-7,41],[78,b-1,44],[83,b+5,44],[96,b+4,44],[94,b-3,44],[81,b-4,44],[72,b-9,41]],ink,1.5);
        p(cop?'#d8edff':main,[[80,b+1,44],[84,b+6,44],[95,b+5,44],[94,b,44]]);
        l(rim,1,[83,b+5,44],[94,b+4,44]);
      }
    });
    if(van){
      p(custom?grad(20,184,deep,shade,main,hi):grad(20,184,'#7581a9','#c0c7e4','#e9f3ff','#fff'),[[-92,19],[-92,145],[-87,179],[-79,186],[79,186],[87,179],[92,145],[92,19]],ink,2);
      each(()=>{
        rect('#5b647d',86,55,97,104);rect(ink,89,92,102,111);
        p('#99a4bb',[[76,25],[88,52],[85,168],[80,179],[74,162]]);
        l('#5d648c',2,[0,28],[0,175],[70,175],[74,168],[74,29],[3,29]);
        p(glass,[[7,93],[7,164],[65,164],[69,160],[69,93]],ink);
        p('#394467',[[12,146],[12,160],[60,160],[66,154],[66,121]]);
        rect('#484e75',8,75,21,81);
        rect(ink,78,34,90,88);rect('#ff313a',80,36,88,85);rect('#fff1b9',80,56,88,64);
        l('#f9fcff',2,[3,92],[70,92]);
      });
      rect('#222442',-94,14,94,31);rect(ink,-92,12,92,19);plate(-36,47);
      rect(brake?'#fff1c0':'#e81c3e',-16,175,16,182);
      if(bus){
        rect(main,-90,83,90,91);rect(deep,-88,88,88,145);
        rect('#162f44',-83,93,83,150);rect('#50868f',-76,100,76,143);
        rect('#162736',-73,158,73,176);
        for(let k=-57;k<60;k+=7)rect('#ffe896',k,164,k+4,170);
        rect('#e6f4db',-20,41,20,55);rect('#174a54',-88,60,88,77);
        for(let k=-66;k<=66;k+=13)l('#102f43',3,[k,64],[k,73]);
        each(()=>{rect(brake?'#fff2bb':'#ff3a4e',80,38,89,76);if(brake)bloom('#ff1c39',84,57,30,.7)});
      }else if(brake)each(()=>bloom('#ff1c39',84,59,24,.8));
      scuffs();rearLights();c.restore();return;
    }
    const Z=truck?45:31;
    const roof=[[-84,lift-2,8],[-R-7,H-8,Z],[-R,H-2,Z],[-R+13,H,Z+7],[R-13,H,Z+7],[R,H-2,Z],[R+7,H-8,Z],[84,lift-2,8]];
    p(top,roof,ink,2);
    p(rim,[[-R-4,H-6,Z],[-R,H-2,Z],[-R+11,H-1,Z+6],[R-15,H-1,Z+6],[R,H-3,Z],[0,H-4,Z+6]]);
    if(n===2)each(()=>rect(black,2,H-13,16,H-1,Z));
    const glassH=H-(fast?15:11), B=truck?lift+10:lift+4;
    p(glass,[[-R+1,glassH,Z],[-R+8,glassH+3,Z],[R-8,glassH+3,Z],[R-1,glassH,Z],[68,B,14],[-68,B,14]],ink,2);
    p('#514b7a',[[-R+2,glassH,Z],[-R+10,glassH+2,Z],[R-8,glassH+2,Z],[R-2,glassH,Z],[56,B+8,17],[1,B+12,22]]);
    p('#847ba3',[[-R+2,glassH,Z],[-R+20,glassH+1,Z],[R-7,glassH+1,Z],[R-7,glassH-2,Z],[-R+26,glassH-2,Z]]);
    p('#ffacbd50',[[-R,glassH-3,Z],[-R+15,glassH-5,Z],[-42,B+2,14],[-64,B+2,14]]);
    // Optional player-only seated silhouette, clipped by the existing rear
    // window. Traffic, garage art and all existing call sites default to none.
    if(occupant&&detail&&!truck){
      const cabin=[[-R+1,glassH,Z],[-R+8,glassH+3,Z],[R-8,glassH+3,Z],[R-1,glassH,Z],[68,B,14],[-68,B,14]];
      c.save();path(cabin);c.closePath();c.clip();
      const cx=-R*.48,gh=glassH-B,head=B+gh*.63;
      const suit=({Jade:'#345b55',Indigo:'#41486a',Coral:'#77564f'})[occupant]||'#3d4b5a';
      p('#151e2b',[[cx-13,B+1,21],[cx-10,B+gh*.44,23],[cx+10,B+gh*.44,23],[cx+13,B+1,21]]);
      p(suit,[[cx-11,B+2,21],[cx-8,B+gh*.40,23],[cx+8,B+gh*.40,23],[cx+11,B+2,21]]);
      disc('#886b5a',cx,head-1,5.2,gh*.23,24);
      disc('#28232a',cx,head+gh*.045,6.3,gh*.25,24);
      disc('#a48270',cx-5.5,head-1,1.2,2.1,24);
      disc('#a48270',cx+5.5,head-1,1.2,2.1,24);
      l('#7c8a9b50',1,[cx-8,B+gh*.30,23],[cx+8,B+gh*.30,23]);
      c.restore();
    }
    each(()=>{
      p('#0a1024',[[24,B+1,14],[26,B+12,19],[39,B+14,20],[44,B+2,14]]);
      p(hi,[[R+3,H-6,Z],[R+8,H-10,Z],[84,lift,8],[74,lift+3,11]]);
      l(rim,1.8,[R+7,H-11,Z],[79,lift+4,10]);
    });
    if(fast){
      for(let j=0;j<4;j++){
        const lft=54-j*5, z=13+j*3, h=B+j*5;
        rect(ink,-lft,h,lft,h+4,z);
        l('#56576f',1,[-lft,h+4,z],[lft,h+4,z]);
      }
    }else if(!cop)rect('#ff3335',-14,B+2,14,B+5,15);
    if(n===6 || cop){
      const w=cop?44:24, z=34, h=H-2;
      p(ink,[[-w-2,h,z],[-w,h+13,z],[w,h+13,z],[w+2,h,z]]);
      if(cop){
        each(()=>{
          const col=m<0?'#ff203d':'#2e9aff',hot=m* Math.sin(time*19)>0;
          rect(col,3,h+3,w-1,h+11,z);
          if(hot){
            bloom(col,22,h+7,47,.7,z);bloom(col,27,H-19,37,1,z);
            rect('#fff',8,h+5,39,h+10,z);
            l(col,1.5,[0,h+6,z],[68,h+6,z]);
          }
        });
      } else {
        rect('#ffd629',-w+2,h+3,w-2,h+11,z);
        for(let i=-18;i<18;i+=6)rect(ink,i,h+4,i+4,h+9,z);
      }
    }
    if(truck){
      p(ink,[[-85,72],[-71,96,30],[71,96,30],[85,72]]);
      p('#252c44',[[-82,70],[-70,90,27],[70,90,27],[82,70]]);
      for(let i=-64;i<72;i+=14)l(ink,4,[i,72],[i*.85,88,25]);
      each(()=>p(hi,[[82,70],[94,76],[79,97,28],[70,97,28]]));
    }
    const d=lift;
    p(enamel,[[-93,15],[-97,23],[-98,d-9],[-91,d+2,5],[-77,d+7,12],[-56,d+4,15],[56,d+4,15],[77,d+7,12],[91,d+2,5],[98,d-9],[97,23],[93,15]],ink,2.2);
    each(()=>{
      p(hi,[[60,d+2,10],[75,d+7,12],[91,d+2,5],[96,d-6],[84,d-1],[63,d-2]]);
      p('#fff0d9',[[73,d+6,12],[83,d+4,9],[94,d-2,2],[83,d+2,5]]);
      p(shade,[[91,18],[97,24],[97,d-8],[93,d-3],[89,d-12]]);
      p(deep,[[83,20],[90,27],[94,43],[95,19]]);
    });
    p(black,[[-94,15],[-94,20],[-51,24],[-37,33],[37,33],[51,24],[94,20],[94,15],[82,11],[34,9],[-34,9],[-82,11]],ink);
    rect(ink,-85,9,85,13);
    if(n===0){
      // Vector — floating rear wing, slotted deck, split arrow LEDs.
      p('#0a0b1b',[[-95,61],[-76,63],[-43,56],[43,56],[76,63],[95,61],[87,42],[42,37],[-42,37],[-87,42]]);
      p(deep,[[-61,65,5],[61,65,5],[46,56],[-46,56]]);
      p(black,[[-43,62,4],[43,62,4],[34,56],[-34,56]]);
      each(()=>{
        p('#303047',[[13,53],[54,53],[80,52],[78,44],[39,41],[16,42]]);
        if(detail)for(let i=0;i<10;i++)l(ink,2,[22+i*5,43],[27+i*5,53]);
        p('#ff002a',[[12,51],[43,55],[77,61],[94,60],[88,52],[78,51],[81,55],[43,50]]);
        light(lamp,2.4,[16,52],[44,53],[77,59],[91,59],[86,54]);
        l('#ff4141',2.2,[42,47],[72,50]);
        bloom('#ff1645',71,56,brake?47:25,brake?.5:.27);
        if(brake)l('#fffcb3',3.5,[17,52],[44,53],[77,59],[90,59]);
        p('#08091d',[[91,45],[85,36],[65,31],[52,31],[45,21],[89,21],[94,27]]);
        p('#3f4057',[[80,35],[90,40],[88,27],[69,27]]);
        l('#121126',2,[73,30],[89,34]);
        p(main,[[42,34],[68,35],[91,43],[80,36],[57,31],[45,19],[36,16]]);
        l(hi,1.8,[44,34],[73,36],[87,41]);
        l('#fd2e32',2,[47,16],[91,17],[96,20]);
        l('#595771',2,[18,25],[17,13],[15,10]);l('#414462',2,[8,25],[7,11]);
        pipe(32,22);
        p(ink,[[51,63],[58,63],[60,79],[54,79]]);
        p(grey,[[54,73],[57,74],[56,67]]);
      });
      p(black,[[-90,82,5],[-76,85,5],[-44,81,5],[44,81,5],[76,85,5],[90,82,5],[87,77,3],[41,75,3],[-41,75,3],[-87,77,3]],ink,1.4);
      l(hi,2,[-88,82,5],[-76,84,5],[-44,80,5],[44,80,5],[76,84,5],[88,82,5]);
      each(()=>p(main,[[82,75,3],[90,74,3],[91,86,5],[86,86,5]],ink));
      p(rim,[[-6,48],[6,48],[0,42]]);
      rect('#a4a6be',-11,27,11,32);
    }else if(n===1){
      p(ink,[[-96,68],[-47,70],[-36,62],[36,62],[47,70],[96,68],[90,43],[43,43],[34,50],[-34,50],[-43,43],[-90,43]]);
      rect('#363551',-32,52,32,59);
      l(hi,2,[-91,71],[-53,73],[53,73],[91,71]);
      plate(0,40,17);
      each(()=>{
        for(const i of [54,78]){
          disc('#621733',i,56,11,11);disc('#ff023c',i,56,9.8,9.8);
          disc(lamp,i,56,8.3,8.3);disc('#ff0c42',i,56,6.2,6.2);disc(brake?'#ffd2a2':'#771337',i,56,4,4);
          bloom('#ff2140',i,56,brake?27:14,.82);
        }
        p(ink,[[94,41],[79,37],[71,27],[90,24]]);
        l('#e4faff',1.5,[89,39],[56,36],[35,33]);
        p(black,[[38,22],[57,34],[74,34],[65,19]]);
        l('#15e2fd',2,[72,15],[89,15],[95,20]);
        pipe(55,21,1.11);
        p(ink,[[50,73],[61,72],[63,99],[56,99]]);
        p(chrome,[[55,75],[57,78],[60,95]]);
      });
      p(ink,[[-88,93,6],[-92,106,7],[-81,107,7],[-80,103,6],[80,103,6],[81,107,7],[92,106,7],[88,93,6],[80,92,6],[79,96,6],[-79,96,6],[-80,92,6]]);
      rect(main,-86,99,86,103,6);
      rect(rim,-82,102,82,103,6);
    }else if(n===2){
      each(()=>p(black,[[2,27],[16,27],[16,80,15],[2,80,15]]));
      rect(ink,-88,73,88,80,5);
      p(ink,[[-94,69],[94,69],[91,40],[40,40],[31,44],[-31,44],[-40,40],[-91,40]]);
      rect('#25253e',-40,49,40,62);
      each(()=>{
        for(let i=0;i<3;i++){
          const u=48+14*i;
          p('#ff0737',[[u,44],[u+7,44],[u+12,65],[u+3,65]]);
          l(lamp,3,[u+4,48],[u+7,62]);
          if(brake)bloom('#ff2418',u,54,19,.8);
        }
        p(deep,[[38,33],[91,37],[88,28],[78,25],[46,25]]);
        rect('#f5a214',55,31,85,34);
        pipe(60,20,.84);pipe(76,20,.84);
        l(hi,2,[28,37],[88,38]);
      });
      plate(0,31,14);
    }else if(n===3){
      p(ink,[[-97,62],[-73,67],[-35,61],[35,61],[73,67],[97,62],[90,39],[65,28],[31,31],[17,44],[-17,44],[-31,31],[-65,28],[-90,39]]);
      each(()=>{
        p('#37304f',[[14,55],[66,56],[76,50],[64,42],[31,42]]);
        p('#0c0e24',[[19,54],[65,49],[50,44],[33,45]]);
        light(brake?'#ffffd2':'#ffbcff',2.8,[0,55],[37,56],[78,62],[92,59],[77,48]);
        l('#fc31b1',3,[31,38],[56,35],[80,42]);
        l('#5cfaff',2.4,[35,16],[67,18],[93,38]);
        p(main,[[97,51],[88,47],[72,30],[31,33],[39,24],[77,25],[93,36]]);
        p(rim,[[71,30],[96,50],[91,42]]);
        bloom('#ff14a1',73,59,brake?43:24,.4);
        pipe(12,24,.91);
      });
      p(ink,[[-13,43],[13,43],[6,34],[-6,34]]);
      rect('#05edff',-8,37,8,40);
    }else if(cop){
      p('#dfe6fc',[[-92,74],[92,74],[98,67],[97,30],[81,23],[-81,23],[-97,30],[-98,67]]);
      p(black,[[-76,78,13],[76,78,13],[50,64],[-50,64]]);
      p('#51526e',[[-66,78,13],[66,78,13],[47,73],[12,73]]);
      p(ink,[[-93,64],[93,64],[88,44],[52,42],[41,32],[-41,32],[-52,42],[-88,44]]);
      rect('#28273e',-41,36,41,59);
      for(let i=0;i<4;i++)rect(ink,-41,37+i*6,41,40+i*6);
      each(()=>{
        p('#a3c7dd',[[48,59],[89,60],[85,48],[57,48]]);
        l('#fff',5,[53,56],[85,57],[82,52]);
        bloom('#cbfcff',70,54,25,.48);
        rect(black,59,25,92,38);rect('#fffed8',66,30,81,34);
        const col=m* Math.sin(time*19)>0?'#e0f3ff':m<0?'#f71434':'#028aff';
        rect(col,14,46,34,54);
        l('#555870',7,[41,17],[39,61]);
        l(ink,5,[43,17],[41,61]);
      });
      rect(ink,-54,23,54,29);
    }else{
      if(truck){
        rect(shade,-77,29,77,78);rect(enamel,-75,31,75,76);
        rect(ink,-16,64,16,71);
        each(()=>{rect(ink,78,31,95,73);rect('#e22c40',80,33,93,71);rect('#ffdec6',81,45,92,49)});
        rect(chrome,-93,18,93,29);plate(0,22,15);
      }else{
        each(()=>{
          p('#960d2b',[[37,62],[87,69],[96,66],[93,47],[69,47],[45,52]],ink);
          l('#ff3448',5,[42,60],[87,66],[92,64],[89,54]);
          l('#ffcfad',2,[42,60],[88,65]);
          l('#deebff',3,[50,56],[70,54]);
          p(shade,[[36,40],[85,43],[94,38],[45,31]]);
          rect('#fb3140',68,27,89,32);
          if(n===6)for(let i=0;i<5;i++)rect(ink,39+i*10,35+(i%2)*5,44+i*10,40+(i%2)*5);
        });
        rect(deep,-27,35,27,55);plate(0,45,16);
        l(chrome,3,[-26,61],[26,61]);
      }
    }
    scuffs();rearLights();c.restore();
  };
})();

;
// Original panoramic backdrops for Escape City. All coordinates in a 300-unit sky.
(() => {
  'use strict';
  const scenes = new Map();
  function paint(index,width,height,density) {
    const bitmap = document.createElement('canvas');
    const H = 300, W = H * width / height, lo = -W/4, hi = W-lo;
    bitmap.width = Math.ceil(width * density * 1.5);
    bitmap.height = Math.ceil(height * density);
    const c = bitmap.getContext('2d');
    c.scale(bitmap.width / (hi-lo), bitmap.height / H);
    c.translate(-lo,0);
    const final=index===4;
    if(final)index=3;
    let seed = (final?909:401) + 163 * index;
    const R = (a=0,b=1) => {
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      return a+(b-a)*seed/4294967296;
    };
    const bay=index===0, coast=index===1, dust=index===2, night=index===3;
    const fill=(color,x,y,w,h)=>{ c.fillStyle=color; c.fillRect(x,y,w,h) };
    const path=(p,color,thickness)=>{
      c.beginPath(); c.moveTo(p[0],p[1]);
      for(let i=2;i<p.length;i+=2)c.lineTo(p[i],p[i+1]);
      if(thickness) {c.strokeStyle=color; c.lineWidth=thickness; c.stroke()}
      else {c.fillStyle=color; c.fill()}
    };
    const tint=(top,bottom,...colors)=>{
      const g=c.createLinearGradient(0,top,0,bottom);
      colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));
      return g;
    };
    function glow(x,y,r,color) {
      const g=c.createRadialGradient(x,y,0,x,y,r);
      g.addColorStop(0,color); g.addColorStop(.45,color+'70'); g.addColorStop(1,color+'00');
      fill(g,x-r,y-r,r*2,r*2);
    }
    function circle(x,y,r,color) {
      c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=color;c.fill();
    }
    const sx=W*[.595,.59,.39,final?.46:.62][index], sy=[162,109,157,121][index], rad=[86,39,68,final?88:68][index];
    fill(tint(0,H,...[
      ['#281066','#8020b0','#f63386','#ff784b','#ffcd61','#ff9569'],
      ['#1266e6','#039eff','#48dcff','#b2ffff','#fff9df'],
      ['#662462','#ce4264','#ff6b3e','#ffbf57','#ffec93'],
      final?['#141337','#732351','#df4141','#ff943e','#ffdc7a']:['#070939','#170c63','#4e1b95','#ae1ea1','#ff5f97']
    ][index]),lo,0,hi-lo,H);
    if(night||bay){
      for(let i=0;i<W*.36;i++){
        const x=R(lo,hi),y=R(0,night?150:85),a=R(.2,1.2);
        circle(x,y,a,'#d9f9ff9a');
        if(a>1.12&&night){fill('#ffffff88',x-3,y-.28,6,.56);fill('#ffffff88',x-.3,y-4,.6,8);glow(x,y,5,'#58cbff')}
      }
    }
    // Sunlight washes the horizon. One warm disc gets reflected by nearby facades.
    glow(sx,sy,rad*(coast?4.5:3),final?'#ff9a35':night?'#23bbfa':coast?'#fbffff':'#ffad23');
    c.save();c.beginPath();c.arc(sx,sy,rad,0,Math.PI*2);c.clip();
    const sun=final?tint(sy-rad,sy+rad,'#ffffe5','#ffdf63','#ff6936'):coast?tint(sy-rad,sy+rad,'#fff','#fffcd4','#ffe284'):night?tint(sy-rad,sy+rad,'#ffffff','#a5faff','#38a7fc'):tint(sy-rad,sy+rad,coast?'#fff':'#fffcb6','#ffeb41','#ff8716');
    if(bay){
      fill(sun,sx-rad,sy-rad,rad*2,rad+4);
      for(let k=0;k<7;k++)fill(sun,sx-rad,sy+6+k*13,rad*2,11-k*1.36);
    }else{
      fill(sun,sx-rad,sy-rad,rad*2,rad*2);
      if(night)for(let i=0;i<40;i++)circle(sx+R(-70,70),sy+R(-70,70),R(2,14),'#628aff1c');
    }
    c.restore();
    // Hard-edged, layered vapor streaks.
    for(let i=0;i<W/12;i++){
      const x=R(lo-80,hi+30),y=R(14,226),l=R(25,236),z=R(1,17);
      if(Math.abs(x-sx)<rad*1.65&&Math.abs(y-sy)<rad*.9)continue;
      const a=coast?'#ffffffbd':night?'#7d52ff40':dust?'#ffe48555':y<95?'#ff449484':'#fff48f7d';
      path([x-l*.7,y,x-l*.3,y-z*.35,x-l*.16,y-z*.45,x+l*.02,y-z,x+l*.14,y-z*.69,x+l*.36,y-z*.65,x+l*.4,y-z*.3,x+l*.62,y-z*.26,x+l*.7,y-2,x+l,y,x+l*.4,y+1,x+l*.5,y+z*.16,x-l*.2,y+1],a);
      fill(a,x-l*.4,y+4,l*.49,.95);
    }
    function ridge(y,amp,step,color) {
      const p=[lo,H];
      for(let x=lo;x<hi+step;x+=step)p.push(x,y+Math.sin(x*.014)*amp*.55+R(-amp,amp));
      p.push(hi,H);path(p,color);
    }
    if(coast) {
      ridge(207,34,35,'#78d5e5');ridge(218,21,23,'#48a2c7');
      ridge(243,21,12,'#288ca7');
    }
    if(dust){
      ridge(199,23,50,'#ea6e37');ridge(223,35,31,'#c55338');
    }
    const street=coast?259:300;
    // Building layers. Lights, facade ribs and windows grow with proximity.
    function tower(x,y,b,sz,depth) {
      let k=depth;
      const cols = [
        ['#bc4680','#812d83','#411b71','#1d124e'],
        ['#5dc6de','#3186bb','#155799','#103777'],
        ['#d05637','#933639','#66203c','#341a34'],
        ['#8e2aba','#501689','#211466','#0c0b3f']
      ][index],accent=[['#ffa358','#ff4d99','#ffdb76','#9781ff'],['#fff','#59e1ff','#b2ebff','#81ffff'],['#ffab56','#fa7b39','#ffd564','#ffac88'],final?['#ffe6a4','#ff7840','#ffd54f','#fd4e6d']:['#00f6ff','#ff1487','#f75aff','#17a1ff']][index];
      const light=accent[Math.floor(R(0,4))], h=b-y, facing=x<sx;
      c.save();c.translate(facing?x:x+sz,y);c.scale(facing?1:-1,1);
      const high=h>98&&sz>24;
      if(high||R()<.38){
        const cap=R(3,high?18:6);
        fill(cols[k],sz*.2,-cap,sz*.67,cap+.5);
        fill(cols[Math.min(k+1,3)],sz*.2,-cap,sz*.25,cap);
        if(high) {
          fill(light,sz*.83,-cap,1.35,cap);
          const m=R(6,22);fill(cols[k],sz*.55,-m-cap,1.2,m);
          circle(sz*.55,-m-cap,1.35,night?'#ff4781':'#ffdbb1');
        }
      }
      fill(cols[k],0,0,sz,h);
      fill('#02073851',0,0,sz*.3,h);
      fill(k===0?'#ffefd948':light+'6a',sz*.86,0,sz*.14,h);
      if(depth>0){
        const stripe=R()<.45;
        const pitch=Math.max(4,sz*.125), count=Math.max(1,Math.floor(sz*.56/pitch));
        if(R()<.55)fill(light,sz-1.35,0,1.35,h*.93);
        if(high&&night) {
          fill(light,0,0,sz,2);fill(light,0,0,1.6,h);
          fill(light+'55',-2,0,5,h);
        }
        for(let yy=5;yy<h;yy+=pitch*1.33) {
          if(stripe){
            if(R()<.68)fill(R()<.4?light:'#7286ff5c',sz*.08,yy,sz*.84,pitch*.39);
          } else for(let i=0;i<count;i++) {
            if(R()<.55)fill(R()<.43?light:'#93dfff61',sz*.36+pitch*i,yy,pitch*.53,pitch*.51);
          }
        }
        if(!stripe)fill('#00002260',sz*.18,0,sz*.06,h);
        if(night&&depth>=2&&high){
          const top=R(14,h*.44);
          fill('#070d47',sz*.23,top,sz*.54,sz*.95);
          fill(light,sz*.28,top+1,sz*.42,sz*.8);
          const variant=Math.floor(Math.abs(x))%3;
          if(variant===0){
            for(let j=0;j<3;j++)fill('#181452',sz*.28,top+4+j*sz*.23,sz*.32,sz*.085);
          }else if(variant===1){
            circle(sz*.49,top+sz*.31,sz*.16,'#181452');
            circle(sz*.49,top+sz*.31,sz*.072,light);
            fill('#181452',sz*.35,top+sz*.58,sz*.28,sz*.1);
          }else{
            for(let j=0;j<3;j++)path([sz*.29,top+sz*(.2+j*.24),sz*.48,top+sz*(.07+j*.24),sz*.69,top+sz*(.2+j*.24)],'#181452',sz*.07);
          }
        }
      }
      c.restore();
    }
    for(let d=0;d<(dust?2:3);d++){
      for(let x=lo-40;x<hi;){
        const sz=R(8,19)+d*R(5,14), gap=Math.abs(x+sz*.5-sx);
        const side=Math.abs((x+sz*.5)/W-.5);
        const alpha=Math.min(1,side*4.2)*Math.min(1,Math.max(0,(gap-45)/90));
        const h=(coast?.65:dust?.46:1)*(R(22,60)+d*7+alpha*R(4,75+d*20));
        if(d===0||R()<(d===1?.68:.22)+alpha*.41)tower(x,street-h,street,sz,d);
        x+=sz+R(-3,5);
      }
    }
    function palm(x,y,l,lean) {
      const cap=x+lean,top=y-l,ink='#180e46';
      path([x-l*.042,y,x+l*.05,y,x+lean*.37+l*.05,y-l*.54,cap+2,top,cap-2,top,x+lean*.37-2,y-l*.54],ink);
      for(let j=0;j<11;j++) {
        c.save();c.translate(cap,top);c.scale((j%2?1:-1)*l/90,l/90);
        c.rotate(-1.25+2.18*Math.floor(j/2)/5+R(-.18,.18));
        const r=R(28,49);
        c.beginPath();c.moveTo(-2,2);c.quadraticCurveTo(r*.58,-r*.76,r,r*.22);
        for(let i=9;i>=1;i--){
          const t=i*.1,yp=-r*1.32*t*(1-t)+r*.22*t*t;
          c.lineTo(t*r,yp+R(5,11));c.lineTo(t*r-2,yp+1);
        }
        c.fillStyle=ink;c.fill();c.restore();
      }
    }
    if(bay) {
      for(const p of [.06,.105,.205,.71,.84,.94,1.07,-.08]){
        const x=W*p;
        palm(x,302,R(50,96),R(-19,19));
      }
    }
    if(coast) {
      fill(tint(259,300,'#8df6ff','#0aa9e7','#0568b3'),lo,259,hi-lo,41);
      for(let i=0;i<W/2;i++)fill('#ffffff72',R(lo,hi),R(259,300),R(2,39),R(.5,2));
      const s=W*.51,span=Math.min(W*.48,W*.28+130),a=s-span*.5,b=s+span*.5,py=237;
      for(const x of [a,b]) {
        fill('#8b2867',x-8,103,16,178);fill('#fc5851',x-4,103,12,177);
        for(let y=112;y<226;y+=28)fill('#742462',x-8,y,9,14);
        fill('#ffc278',x+6,103,2,177);
        fill('#854071',x-12,275,24,8);
      }
      const cable=[];
      for(let i=-20;i<=52;i++){
        const x=a+i*span/32,y=i<0?111-i*6.3:i>32?111+(i-32)*6.3:111+(1-Math.pow(i/16-1,2))*99;
        cable.push(x,y);
        if(i%2)fill('#94537e',x,y,1.7,py-y);
      }
      path(cable,'#c7374d',4);
      fill('#62225c',lo,py,hi-lo,10);fill('#ff5735',lo,py,hi-lo,4);
      for(const [u,v] of [[0,1],[W,-1]]) {
        c.save(); c.translate(u,0); c.scale(v,1);
        const r=W*.17;
        path([lo,300,lo,128,0,161,r*.48,147,r*.74,204,r,227,r*.97,270,r*1.4,300],'#0b536e');
        path([0,151,r*.51,163,r*.79,216,r*.59,202,r*.4,194,r*.21,211,r*.29,243,r*.1,264,r*.34,300,0,300],'#1c8291');
        path([r*.6,204,r,227,r*.97,270,r*1.4,H,r*.79,H,r*.7,265,r*.84,236],'#236e89');
        path([0,238,r*.29,250,r*.34,241,r*.57,269,r*.72,270,r*.92,300,0,300],'#0c405c');
        path([lo,116,0,138,r*.48,140,r*.77,203,r*.4,166,0,162,lo,152],'#16985a');
        path([lo,114,0,128,r*.49,136,r*.65,166,0,143,lo,149],'#b9f55f');
        for(let j=0;j<26;j++)circle(R(-r*.1,r*.41),R(112,141),R(5,17),R()>.5?'#048559':'#25b762');
        c.restore();
      }
    }
    if(dust){
      function mesa(x,y,r) {
        const u=H-y;
        c.save(); c.translate(x,y); c.scale(r/100,u/100);
        path([-156,100,-112,85,-81,63,-70,38,-59,37,-44,4,-29,0,28,0,48,4,60,29,80,32,87,61,139,100],tint(0,100,'#f37226','#ae3235','#6f223d'));
        path([-120,100,-77,64,-68,44,-46,38,-35,10,-4,9,-22,20,-17,52,-42,60,-58,89,-3,100],'#f69638');
        path([-50,100,11,57,18,22,39,11,55,41,76,34,80,61,139,100],'#89283b');
        path([5,100,49,77,53,43,75,44,90,73,156,100],'#521d36');
        fill('#ffb64c',-50,6,89,3);fill('#d8552e',-66,42,104,4);fill('#d8552e',-78,69,89,5);
        c.restore();
      }
      mesa(.15*W,148,Math.min(106,.125*W));mesa(.932*W,76,Math.min(118,.14*W));
      mesa(.75*W,97,Math.min(37,.043*W));mesa(.68*W,149,Math.min(21,.024*W));mesa(-.004*W,64,Math.min(49,.095*W));
      ridge(289,13,19,'#6a1b39');
      for(const x of [.164*W,.23*W,.83*W,.945*W]){
        const l=R(28,73);
        c.lineCap='round';c.lineJoin='round';
        path([x,H,x,H-l],'#3f1834',l*.14);
        path([x-l*.22,H-l*.59,x-l*.22,H-l*.41,x,H-l*.33,x+l*.21,H-l*.48,x+l*.21,H-l*.74],'#3f1834',l*.104);
      }
    }
    if(night) {
      const x=W*.283;
      glow(x,148,104,'#f140b9');
      path([x-35,H,x-6,119,x,80,x+6,119,x+35,H,x+24,H,x,152,x-24,H],'#ff2e71');
      path([x,134,x,29],'#ff789e',4);
      for(let i=0;i<7;i++) {
        const y=145+i*19,r=(y-117)*.16;
        path([x-r,y,x+r+3,y+19,x-r-3,y+19,x+r,y,x-r,y],'#ffd898',1.8);
      }
      for(let y=37;y<80;y+=11)fill('#ffffea',x-2,y,4,4);
      for(const [y,d] of [[88,8],[121,18],[209,24]]){
        fill('#170853',x-d,y,d*2,13);fill('#ffd476',x-d,y,d*2,3);
        fill('#ff008a',x-d,y+9,d*2,2);
      }
      glow(x,28,12,'#ff355a');circle(x,28,2,'#fff');
      for(const i of [.04,.153,.78,.89,.99]){
        tower(i*W-20,R(89,188),H,Math.min(.105*W,65),3);
      }
    }
    return bitmap;
  }
  window.citySky = (ctx,city,w,h,pan=0,renderHeight=h) => {
    if(!(w>0&&h>0&&renderHeight>0))return;
    // A moving horizon scales the panorama instead of repainting all buildings.
    const target=h;h=renderHeight;
    const d=Math.min(2,devicePixelRatio||1,4096/(w*1.5),1400/h);
    const id=city+'-'+Math.round(w*d)+'-'+Math.round(h*d);
    let sky=scenes.get(id);
    if(!sky) {
      if(scenes.size>=4)scenes.delete(scenes.keys().next().value);
      sky=paint(city,w,h,d);scenes.set(id,sky);
    }
    const offset=Math.max(-.25,Math.min(.25,pan/w));
    ctx.drawImage(sky,(.25-offset)*sky.width/1.5,0,sky.width/1.5,sky.height,0,0,w,target);
  };
})();

;
// Road distances are metres. Horizontal positions are lane centres 0 to 3.
((root)=>{
'use strict';
const routes=[
 {name:'Sunset Bay',km:1.6,speed:43,space:93,bonus:45},
 {name:'Azure Heights',km:2.1,speed:48,space:84,bonus:60},
 {name:'Ember Canyon',km:2.5,speed:52,space:78,bonus:75},
 {name:'Neon Core',km:3.1,speed:56,space:74,bonus:100},
 {name:'Solar Run',km:3.6,speed:60,space:68,bonus:200,final:true}
];
const cars=[
 {name:'Vortex GT',power:'Nitro',info:'Blast through traffic for 3 seconds.',cost:0,time:3,color:'#ff3754'},
 {name:'Ion RS',power:'Phase',info:'Slip through obstacles for 5 seconds.',cost:80,time:5,color:'#23ecff'},
 {name:'Outlaw V8',power:'Magnet',info:'Pull in every coin with a 4-second shield.',cost:155,time:4,color:'#ffca33'},
 {name:'Nova X',power:'Warp',info:'Slow traffic and change lanes twice as fast for 6 seconds.',cost:240,time:6,color:'#ce82ff'}
];
// A light arcade vehicle model: shared units, distinct character, predictable controls.
const handling=[
 {acceleration:14.2,braking:27.5,grip:1,weight:1,character:'Balanced sports coupe'},
 {acceleration:15,braking:29,grip:1.12,weight:.88,character:'Light and responsive'},
 {acceleration:13.4,braking:25.5,grip:.94,weight:1.22,character:'Heavy V8 muscle'},
 {acceleration:15.6,braking:28,grip:1.06,weight:.94,character:'Fast grand tourer'}
];
cars.forEach((car,i)=>car.handling=handling[i]);
const flight=.9;
class Chase{
 constructor(city=0,car=0,endless=false,seed=45,emit=()=>{}){
   Object.assign(this,{city,car,seed,emit,endless,lane:1,target:1,steer:0,slide:0,t:0,dist:0,speed:0,pace:0,gas:false,reverse:false,wheel:0,heading:0,furthest:0,driver:"in",door:0,side:1,footX:0,footY:0,walkX:0,walkY:0,stride:0,walking:false,facing:1,back:false,movingTime:0,
    score:0,coins:0,damage:0,hits:0,air:0,jumps:0,passes:0,charge:100,power:0,guard:0,
    stopping:false,brake:0,finish:false,busted:false,objects:[],combo:0,chain:0,row:0,gapLane:1,next:160,
    goal:endless?Infinity:Math.round(routes[city].km*1000)});
   this.motion={accel:0,slip:0,pitch:0,roll:0,bounce:0,brake:0,impact:0};
   this.cosmeticDamage=0;this.suspensionVelocity=0;this.scrapeAt=-2;
   this.pursuers=[]; // Race has no pursuing units. Cruise owns its separate Patrol.
   // The opening shows a row of coins leading you into the first safe lane.
   for(const d of [55,75,95])this.add(1,d,'coin');
   this.build();
 }
 random(){
   let x=this.seed=(this.seed*1664525+1013904223)>>>0;
   return x/4294967296;
 }
 get finale(){return !this.endless&&!!routes[this.city].final}
 get handling(){return handling[this.car]||handling[0]}
 updateMotion(dt,previousSpeed){
   const m=this.motion,blend=1-Math.exp(-dt*8);
   const acceleration=Math.max(-55,Math.min(65,(this.speed-previousSpeed)/Math.max(dt,.001)));
   m.accel+=(acceleration-m.accel)*blend;
   m.brake+=((this.stopping&&this.seated?1:this.brake>.1?.7:0)-m.brake)*(1-Math.exp(-dt*15));
   const grip=this.handling.grip;
   const slip=this.air?0:Math.min(1,Math.max(0,Math.abs(this.steer)*this.speed/(43*grip)-.26));
   m.slip+=(slip-m.slip)*(1-Math.exp(-dt*(slip>m.slip?6:3.4)));
   m.pitch+=((Math.max(-1,Math.min(1,m.accel/22))*.034)-m.pitch)*blend;
   m.roll+=((-this.steer*Math.min(1,this.speed/32)*.038*this.handling.weight)-m.roll)*blend;
   this.suspensionVelocity+=(-m.bounce*94-this.suspensionVelocity*12)*dt;
   m.bounce+=this.suspensionVelocity*dt;
   m.impact=Math.max(0,m.impact-dt*2.4);
 }
 updatePursuit(dt){
   // Pursuit is a continuous relative state, shared by the mirror and siren mix.
   // Heat increases pressure; a clean acceleration or power burst opens a gap.
   for(let i=0;i<this.pursuers.length;i++){
     const p=this.pursuers[i],offset=i===2?0:i===0?-1.1:1.1;
     const desiredGap=39+i*7-this.damage*7+(this.power>0?24:0);
     const wanted=this.speed+(p.distance-desiredGap)*.46;
     p.speed+=Math.max(-26*dt,Math.min(12*dt,wanted-p.speed));
     p.speed=Math.max(0,Math.min(75,p.speed));
     p.distance=Math.max(7+i*2,Math.min(145,p.distance+(this.speed-p.speed)*dt));
     const lane=Math.max(.05,Math.min(2.95,this.lane+offset));
     p.lane+=(lane-p.lane)*(1-Math.exp(-dt*(.8+i*.17)));
   }
 }
 get reverseLimit(){return this.endless?Math.max(-30,this.furthest-350):-30}
 shift(){
   if(!this.stopped||!this.seated||this.over)return false;
   this.reverse=!this.reverse;
   this.pace=this.wheel=this.heading=0;
   this.target=this.lane;
   return true;
 }
 get stopped(){return this.speed===0&&!this.air}
 get seated(){return this.driver==='in'}
 get onFoot(){return this.driver==='out'||this.driver==='approach'}
 get nearCar(){return Math.hypot(Math.max(0,Math.abs(this.footX)-.55),this.footY+.18)<.83}
 get changing(){return this.driver==='approach'||this.driver==='enter'||this.driver==='exit'}
 get canExit(){return (this.seated||this.nearCar)&&this.stopped&&!this.over&&!this.changing&&this.lane===this.target&&Math.abs(this.steer)<.05}
 toggleDriver(){
   if(!this.canExit)return false;
   if(this.seated){
     this.side=this.lane<1.5?1:-1;
     this.footX=.85*this.side;this.footY=0;
     this.facing=this.side;this.back=false;this.driver='exit';
   }else{
     this.side=Math.sign(this.footX)||this.side;
     this.driver='approach';
   }
   this.walkX=this.walkY=0;this.walking=false;
   this.gas=this.stopping=this.reverse=false;this.heading=this.wheel=0;
   this.pace=this.power=this.slide=this.brake=0;
   this.emit('door',{entering:this.driver==='approach'});
   return true;
 }
 // Coordinates are relative to the rear bumper, in car widths.
 walk(dt){
   const returning=this.driver==='approach';
   let dx=this.walkX,dy=this.walkY;
   if(returning){
     dx=this.side*.85-this.footX;
     // Clear the bumper before turning towards the door.
     dy=Math.abs(this.footX)<.68?0:-this.footY;
     if(Math.hypot(dx,dy)<.001){
       this.driver='enter';this.walking=false;return;
     }
   }
   const length=Math.hypot(dx,dy);
   const step=returning?Math.min(length,dt*2.8):Math.min(1,length)*dt*1.65;
   const factor=length?step/length:0;
   const x=this.footX,y=this.footY;
   const blocked=(a,b)=>Math.abs(a)<.64&&b>-.96&&b<.16;
   const nx=Math.max(-3.15,Math.min(3.15,x+dx*factor));
   const ny=Math.max(-3.3,Math.min(1.55,y+dy*factor));
   if(!blocked(nx,y))this.footX=nx;
   if(!blocked(this.footX,ny))this.footY=ny;
   const moved=Math.hypot(x-this.footX,y-this.footY);
   this.walking=moved>.00001;
   if(this.walking){
     this.stride+=moved*9;
     if(Math.abs(dx)>.08)this.facing=Math.sign(dx);
     this.back=dy<0&&Math.abs(dy)>Math.abs(dx);
   }
 }
 get level(){return this.endless?Math.min(5,Math.floor(this.furthest/950)):this.city}
 get over(){return this.finish||this.busted}
 get height(){const fraction=this.air/flight;return 4*fraction*(1-fraction)}
 get invulnerable(){return this.guard>0||this.height>.22||this.power>0&&this.car!==3}
 get points(){return Math.floor(this.furthest/2)+this.score}
 add(lane,mark,kind,model=0){
   const rate=kind==='traffic'?.68:1;
   this.objects.push({lane,mark,kind,model,rate,z:(mark-this.dist)*rate,done:false});
 }
 build(){
   while(this.next<this.dist+620&&this.next<this.goal-62){
     const n=this.row++,l=this.level;
     const gap=this.gapLane;
     // Each row has a reachable clear lane. Alternate the first pair of actions.
     const move=this.random()<.5?-1:1;
     let safe=n===0?2:n===1?2:n===2?1:gap+move;
     if(safe>3||safe<0)safe=gap-move;
     if(!this.finale&&n>3&&this.random()<.23)safe=gap;
     this.gapLane=safe;
     // Linked gates lead through adjacent lanes, with more turns near the finish.
     if(this.finale&&n>=3&&n%4===3){
       const firstGap=safe;
       const length=this.next>2400?3:2;
       for(let k=0;k<length && this.next<this.goal-62;k++){
         if(k){
           safe=k===1?gap:firstGap;
         }
         for(let lane=0;lane<4;lane++)if(lane!==safe)this.add(lane,this.next,'gate',Math.sign(safe-lane));
         this.add(safe,this.next-11,'coin');
         this.add(safe,this.next,'coin');
         this.gapLane=safe;
         this.next+=k===length-1?76:42;
       }
       continue;
     }
     const ramp=n===1||n>3&&n%5===1;
     const traffic=n>1&&(n%3===2||this.random()<.27);
     const count=this.finale&&n>1?3:n===0?1:n===1?2:n<5&&l===0?1:l===0?2:l===1?(this.random()<.23?3:2):this.random()<.44+.09*(l-2)?3:2;
     const slots=[0,1,2,3].filter(i=>i!==safe);
     // Start with the old lane, then choose unique neighbours.
     if(gap!==safe)slots.splice(slots.indexOf(gap),1),slots.unshift(gap);
     if(this.random()<.5)[slots[1],slots[2]]=[slots[2],slots[1]];
     for(let j=0;j<count;j++){
       const model=5+Math.floor(this.random()*4);
       this.add(slots[j],this.next,traffic?'traffic':'block',model);
     }
     if(ramp){
       this.add(safe,this.next,'ramp');
       for(let j=1;j<=3;j++)this.add(safe,this.next+10*j,'skycoin');
     }else if(this.finale?n%12===8:n%8===5){
       this.add(safe,this.next,'repair');
     }else{
       this.add(safe,this.next,n%5===4?'energy':'coin');
       if(n%5!==4)this.add(safe,this.next-14,'coin');
     }
     this.next+=Math.round((this.endless?Math.max(65,93-7*l):routes[l].space)*(.93+.16*this.random())+(n<2&&l===0?20:0));
   }
 }
 turn(dir){
   if(this.over||!this.seated||this.tx?.pos==="P")return;
   // Reverse from the car's current position if several moves are queued.
   const sign=Math.sign(dir);
   const origin=(this.target-this.lane)*sign<0?(sign<0?Math.ceil(this.lane):Math.floor(this.lane)):this.target;
   const next=Math.max(0,Math.min(3,sign<0?Math.ceil(origin-.001)-1:Math.floor(origin+.001)+1));
   if(next===this.target)return;
   this.target=next;
   if(!this.stopped){this.slide=.43;this.emit('drift',dir)}
 }
 activate(){
   if(this.tx?.pos==="P"||this.tx?.pos==="N"||this.over||!this.seated||this.reverse||this.stopped||this.stopping||this.charge<100||this.power>0)return false;
   this.power=cars[this.car].time;this.charge=0;this.brake=0;this.emit('boost');return true;
 }
 award(pts){this.score+=pts}
 pickup(o){
   switch(o.kind){
    case 'coin':case 'skycoin':
     if(o.kind==='skycoin'&&this.height<=.1&&!(this.car===2&&this.power>0))return;
     this.coins+=2;this.award(40);this.charge=Math.min(100,this.charge+4);this.emit('coin',o);break;
    case 'energy':
     this.charge=100;this.award(75);this.emit('energy',o);break;
    case 'repair':
     this.cosmeticDamage=Math.max(0,this.cosmeticDamage-1);
     if(this.damage>0){this.damage--;this.emit('repair',o)}
     else{this.coins+=5;this.emit('bonus',o)}
     this.award(100);break;
    case 'ramp':
     this.air=flight;this.jumps++;this.award(180);this.emit('jump',o);break;
   }
 }
 hit(o){
   const speed=this.speed,overlap=Math.abs(this.lane-o.lane);
   const glancing=overlap>(o.kind==='traffic'?.38:.46);
   const strength=Math.min(1,Math.max(.18,speed/(o.kind==='traffic'?52:42)));
   if(glancing&&speed<38){
     this.guard=.8;this.speed*=.82;this.pace=Math.min(this.pace,this.speed+4);
     this.cosmeticDamage=Math.min(3,this.cosmeticDamage+.28);
     this.motion.impact=.22;this.suspensionVelocity=-.08;
     this.emit('scrape',{strength:.28,speed});return;
   }
   this.damage++;this.hits++;this.combo=0;this.brake=.82;this.guard=1.65;
   this.cosmeticDamage=Math.min(3,this.cosmeticDamage+.55+strength*.35);
   this.motion.impact=strength;this.suspensionVelocity=-.24*strength;
   this.speed*=.65-strength*.22;this.pace=Math.min(this.pace,this.speed+6);
   this.emit('crash',{...o,strength,speed});
   if(this.damage>=4){this.air=0;this.busted=true;this.emit('fail')}
 }
 step(dt){
   if(this.over)return;
   dt=Math.max(0,Math.min(.05,Number.isFinite(dt)?dt:0));
   if(!dt)return;
   const previousSpeed=this.speed;
   const slow=this.power>0&&this.car===3,warp=this.power>0&&this.car===0;
   this.t+=dt;
   if(!this.seated){
     if(this.onFoot){this.walk(dt);this.updateMotion(dt,previousSpeed);return}
     if(this.changing){
       this.door=Math.max(0,Math.min(1,this.door+(this.driver==='exit'?1:-1)*dt/1.45));
       if(this.door===1)this.driver='out';
       if(this.door===0)this.driver='in';
     }
     this.updateMotion(dt,previousSpeed);return;
   }
   if(!this.stopped)this.movingTime+=dt;
   if(this.air>0){
     this.air=Math.max(0,this.air-dt);
     if(this.air<1e-8||this.dist+this.speed*dt>=this.goal){this.air=0;this.suspensionVelocity=-.4;this.motion.impact=.32;this.emit('land')}
   }
   for(const k of ['slide','brake','power','guard','chain'])this[k]=Math.max(0,this[k]-dt);
   if(!this.chain)this.combo=0;
   if(!this.reverse&&!this.power&&!this.stopping&&!this.stopped)this.charge=Math.min(100,this.charge+dt*5.3);
   const cruise=this.endless?Math.min(66,43+this.dist*.0037):routes[this.city].speed;
   // Pedals set the cruising speed. Braking always takes priority.
   if(!this.air){
     if(this.tx?.pos==='N'&&!this.stopping){
       const drag=this.reverse?7:2.4+this.speed*this.speed*.0015;
       this.speed=Math.max(0,this.speed-drag*dt);
       this.pace=this.reverse?0:this.speed;
     }else if(this.reverse){
       this.speed=this.stopping?Math.max(0,this.speed-this.handling.braking*dt):this.gas?Math.min(10,this.speed+6*dt*(this.tx?.torque??1)):Math.max(0,this.speed-7*dt);
       this.pace=0;
     }else if(this.stopping){
       this.power=0;
       this.speed=Math.max(0,this.speed-this.handling.braking*dt);
       this.pace=Math.min(cruise,this.speed);
     }else{
       if(this.gas)this.pace=Math.min(cruise,this.tx?.limit??Infinity,this.pace+this.handling.acceleration*(1-.2*this.speed/cruise)*dt*(this.tx?.torque??1));
       else this.pace=Math.max(0,Math.min(this.pace,this.speed)-(2.4+this.speed*this.speed*.0015)*dt);
       const desired=slow?this.pace*.55:warp?cruise*1.52:this.brake>0?this.pace*.62:this.pace;
       const rate=warp?36:slow?37:desired<this.speed?this.handling.braking:this.handling.acceleration;
       this.speed+=Math.sign(desired-this.speed)*Math.min(Math.abs(desired-this.speed),rate*dt);
     }
   }
   if(this.speed<.045&&!this.gas){this.speed=0;this.pace=0}
   const delta=this.target-this.lane;
   const direction=this.reverse?-1:1;
   if(this.stopped){
     this.heading=0;
     const dx=Math.sign(delta)*Math.min(Math.abs(delta),dt*4.2,Math.abs(delta)*dt*22);
     this.lane+=dx;
     if(Math.abs(this.target-this.lane)<.006)this.lane=this.target;
     this.steer+=(Math.max(-1,Math.min(1,dx/dt*.28))-this.steer)*Math.min(1,dt*13);
     this.updateMotion(dt,previousSpeed);
     return;
   }
   // Integrate a curved path in road coordinates. Lanes are 3.5 metres wide.
   const steering=this.analogSteer||this.wheel;
   const manual=steering!==0;
   const maxYaw=Math.asin(Math.min(.78,(slow?29:15.6*this.handling.grip)/this.speed));
   const wanted=manual?steering*(this.steeringSensitivity||1)*maxYaw:direction*Math.max(-1,Math.min(1,delta*3.8))*maxYaw;
   this.heading+=(wanted-this.heading)*(1-Math.exp(-dt*(manual?8.2:14)/this.handling.weight));
   const lateral=direction*Math.sin(this.heading)*this.speed*dt/3.5;
   this.lane=Math.max(0,Math.min(3,this.lane+lateral));
   if(manual||delta===0)this.target=this.lane;
   else if(delta*(this.target-this.lane)<=0||Math.abs(this.target-this.lane)<.004){
     this.lane=this.target;this.heading=0;
   }
   if(this.lane===0&&lateral<0||this.lane===3&&lateral>0)this.heading=0;
   this.steer+=(this.heading/maxYaw-this.steer)*(1-Math.exp(-dt*17));
   this.dist=Math.min(this.goal,Math.max(this.reverseLimit,this.dist+direction*Math.cos(this.heading)*this.speed*dt));
   if(this.reverse&&this.dist<=this.reverseLimit){this.speed=0;this.heading=0}
   this.furthest=Math.max(this.dist,this.furthest);
   this.updateMotion(dt,previousSpeed);
   for(const o of this.objects){
     o.z=(o.mark-this.dist)*o.rate;
     if(o.ghost)continue;
     const obstacle=o.kind==='traffic'||o.kind==='block'||o.kind==='gate';
     if(this.reverse){
       if(!obstacle)continue;
       if(o.z>4)o.done=false;
       if(o.z>=-2.3&&o.z<=4&&Math.abs(this.lane-o.lane)<(o.kind==='traffic'?.54:.6)){
         o.done=o.ghost=true;
         if(!this.invulnerable){this.hit(o);this.speed=0;}
         if(this.busted)return;
       }
       continue;
     }
     if(o.done||o.z>4)continue;
     const gap=Math.abs(this.lane-o.lane);
     if(obstacle){
       if(gap<(o.kind==='traffic'?.54:.6)&&o.z> -2.3){
         o.done=true;o.ghost=true;
         if(this.invulnerable){
           if(this.power>0||this.air>0){this.award(95);this.emit('smash',o)}
         }else this.hit(o);
       }else if(o.z<=-2.3){
         o.done=true;
         if(!o.rewarded&&gap<=1.07&&this.guard<=0&&this.chain<2){
           o.rewarded=true;
           this.combo=Math.min(5,this.combo+1);this.chain=3.6;this.passes++;
           this.charge=Math.min(100,this.charge+5);this.award(25*this.combo);this.emit('near',o);
         }
       }
     }else if(o.z< -2){o.done=true}
     else if(gap<.65||this.power>0&&this.car===2&&o.kind.includes('coin')){
        o.done=true;this.pickup(o);
     }
     if(this.busted)return;
   }
   // Keep cleared obstacles available for backing up, without duplicating pickups.
   this.objects=this.objects.filter(o=>!o.ghost&&o.mark>=this.reverseLimit-12&&(!o.done||o.kind==='traffic'||o.kind==='block'||o.kind==='gate'));
   this.build();
   if(this.dist>=this.goal){
     if(this.air>0){this.air=0;this.emit('land')}
     this.speed=0;this.finish=true;this.coins+=routes[this.city].bonus;this.award(500+150*(4-this.damage));this.emit('win');
   }
 }
}
Chase.routes=routes;Chase.cars=cars;
if(typeof module!=='undefined')module.exports=Chase;
else root.Chase=Chase;
})(globalThis);

;
// Optional 2.4.0 visual enhancements. No map, input, vehicle or ownership mutations.
globalThis.LivingCity=(()=>{
 'use strict';
 const defaults={version:1,buildings:true,shadows:true,reflections:true,weatherFX:true,wetPhysics:true,lightning:false,events:false,engineVolume:100,environmentVolume:100,effectsVolume:100,trafficDensity:100,pedestrianDensity:100};
 const toggles=['buildings','shadows','reflections','weatherFX','wetPhysics','lightning','events'];
 const volumes=['engineVolume','environmentVolume','effectsVolume'];
 const densities=['trafficDensity','pedestrianDensity'];
 const clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,n));
 const smooth=(a,b,x)=>{const u=clamp((x-a)/(b-a));return u*u*(3-2*u)};
 const read=o=>{
  if(o&&o.version!==1)return {...defaults,buildings:false,shadows:false,reflections:false,events:false};
  const out={...defaults};
  for(const k of toggles)if(typeof o?.[k]==='boolean')out[k]=o[k];
  for(const k of volumes)if([0,25,50,75,100].includes(o?.[k]))out[k]=o[k];
  for(const k of densities)if([60,80,100].includes(o?.[k]))out[k]=o[k];
  return out;
 };
 const config=g=>read(g?.settings?.living);
 function edit(s,key){
  if(s.living&&s.living.version!==1)return false;
  const o=read(s.living);
  if(toggles.includes(key))o[key]=!o[key];
  else if(volumes.includes(key))o[key]=(o[key]+25)%125;
  else if(densities.includes(key))o[key]=o[key]===100?60:o[key]+20;
  else return false;
  s.living=o;return true;
 }
 const labels={buildings:'2.5D city details',shadows:'Building shadows',reflections:'Wet-road reflections',weatherFX:'Weather particles and fog',wetPhysics:'Wet-road handling',lightning:'Lightning flashes',events:'Living city events',engineVolume:'Engine volume',environmentVolume:'Environment volume',effectsVolume:'Effects volume',trafficDensity:'Traffic density',pedestrianDensity:'Pedestrian density'};
 const help={buildings:'Detailed rooftops, facades and road surfaces. Original map geometry is unchanged.',shadows:'Directional shadows move with simulated time.',reflections:'Lightweight wet-road reflections and puddles.',weatherFX:'Rain, fog and storm visuals. Weather selection is in Open World.',wetPhysics:'Wet surfaces affect braking and tyre grip; dry handling is unchanged.',lightning:'Optional subtle flashes. Reduced motion always suppresses flashes.',events:'Occasional festival, market, road works or power-outage notices in Free Roam only; routes stay open.',engineVolume:'Engine, exhaust and tyre friction.',environmentVolume:'Rain, city ambience and nearby traffic.',effectsVolume:'Horn, impacts and interface effects.',trafficDensity:'Applied when starting or continuing a drive. Buses, emergency and service routes remain.',pedestrianDensity:'Applied to ordinary sidewalk walkers on the next drive. Crossings and activity participants remain.'};
 function rows(s,choice,stats){
  const o=read(s.living);
  let html='<p class="groupLabel">Visual realism · 2.4</p>';
  for(const k of [...toggles,...densities,...volumes]){
   const t=toggles.includes(k);
   html+=choice('lr-'+k,labels[k]+' · '+(t?(o[k]?'On':'Off'):o[k]+'%'),help[k],t?o[k]:undefined);
  }
  if(stats?.version===1&&Number.isFinite(stats.jobs))html+='<p class="groupLabel">Driving records</p><small>Jobs '+Math.min(1e9,Math.max(0,stats.jobs))+' · Clean streak '+Math.min(1e9,Math.max(0,stats.streak||0))+' · Best '+Math.min(1e9,Math.max(0,stats.best||0))+'</small>';
  return html;
 }
 function clock(t,mode,minutes,manual){
  const hour=mode==='Cycle'?((6+t/(60*minutes)*24)%24+24)%24:mode==='Day'?12:mode==='Night'?0:manual==='night'?22:18;
  const solar=Math.sin((hour-6)*Math.PI/12),dark=1-smooth(-.20,.32,solar);
  const dawn=1-smooth(.08,.43,Math.abs(solar)),angle=(hour-6)*Math.PI/12;
  const phase=hour<4?'Midnight':hour<6?'Early morning':hour<8?'Sunrise':hour<12?'Morning':hour<16?'Afternoon':hour<18?'Evening':hour<20?'Sunset':'Night';
  const time=Math.floor(hour*60+1e-6)%1440;
  return {hour,dark:mode==='Manual'?+(manual==='night'):dark,dawn,angle,phase,text:String(Math.floor(time/60)).padStart(2,'0')+':'+String(time%60).padStart(2,'0')};
 }
 const climates={
  Clear:[0,0,0],Sunny:[0,0,0],Cloudy:[0,0,.7],'Light rain':[.48,0,.5],'Heavy rain':[.82,.12,.8],Fog:[0,.75,.35],Storm:[1,.20,.9],'Post-rain':[.30,.06,.30]
 };
 const sequence=['Sunny','Cloudy','Light rain','Heavy rain','Storm','Post-rain','Fog','Clear'];
 function climate(t,mode,interval,manual){
  if(mode==='Manual')return {kind:manual?'Light rain':'Clear',wet:manual?.48:0,fog:0,cloud:manual?.5:0,rain:manual?.48:0};
  let kind=mode,from=mode,mix=1;
  if(mode==='Changing'){
   const span=60*interval,index=Math.floor(t/span);kind=sequence[index%sequence.length];
   from=index?sequence[(index-1)%sequence.length]:kind;mix=smooth(0,Math.min(12,span*.2),t%span);
  }
  const a=climates[from]||climates.Clear,b=climates[kind]||climates.Clear;
  const lerp=i=>a[i]+(b[i]-a[i])*mix;
  const precipitation=k=>k==='Post-rain'?0:climates[k]?.[0]||0;
  return {kind:mix<.5?from:kind,wet:lerp(0),fog:lerp(1),cloud:lerp(2),rain:precipitation(from)+(precipitation(kind)-precipitation(from))*mix};
 }
 function update(g){
  if(!g.roam)return;
  const o=g.living||(g.living=config(g)),w=g.world;
  if(!w)g.cityClock=clock(g.t,'Manual',12,g.settings?.timeOfDay);
  if(!w)g.climate=climate(g.t,'Manual',3,g.settings?.rain);
  if(!o.events){g.cityEvent=null;return}
  const index=Math.floor(g.t/120);
  if(g.t%120<75){g.cityEvent=null;return}
  // Nonblocking ambience only. Activity uses existing roads and never changes route data.
  const events=['Festival','Market day','Road works','Power outage','Busy district'];
  const centers=[[-126,-126],[-126,126],[126,-126],[126,126],[210,42]];
  const [x,z]=centers[index%centers.length];
  if(!g.cityEvent||g.cityEvent.index!==index)g.cityEvent={index,label:events[index%events.length],x,z};
 }
 function density(life,o){
  const keep=(i,percent)=>((i*37+19)%100)<percent;
  if(o.trafficDensity<100)life.cars=life.cars.filter((v,i)=>v.service||v.highway||v.loop||keep(i,o.trafficDensity));
  if(o.pedestrianDensity<100)life.people=life.people.filter((p,i)=>p.node||p.routine||keep(i,o.pedestrianDensity));
 }
 function detail(g){return (g.living||config(g)).buildings}
 function localEvent(g,x,z){const e=g.cityEvent;return e&&Math.hypot(e.x-x,e.z-z)<58?e:null}
 const quality=g=>g.settings?.quality==='low'?'low':g.settings?.quality==='high'?'high':'medium';
 function building(c,b,g,label,scale){
  const o=g.living||config(g),q=quality(g),night=g.darkness??+(g.settings?.timeOfDay==='night');
  const {x,z,w,d,h}=b,hash=Math.abs(Math.round(x*17+z*31)),id=hash%11;
  const daylight=g.cityClock||clock(g.t,'Manual',12,g.settings?.timeOfDay);
  const shift=Math.min(6,h*.12)*(1-night*.72);
  if(o.shadows){
   const sx=Math.cos(daylight.angle)*shift,sz=-Math.sin(daylight.angle)*shift;
   c.fillStyle='#18252f55';c.fillRect(x-w+sx,z-d+sz,w*2,d*2);
  }
  // Extrusion is drawn inward: roofs and walls never cross the existing collision footprint.
  const inset=Math.min(3.3,1.0+h*.047),a=x-w,bx=x+w,l=z-d,r=z+d;
  const wall=['#7e7367','#687f89','#8a8076','#857462','#6e7d86','#8e8d81'][id%6];
  c.fillStyle=wall;c.fillRect(a,l,w*2,d*2);
  c.fillStyle='#394753';c.fillRect(a,l,inset,d*2);c.fillRect(a,l,w*2,inset);
  const rx=a+inset,rz=l+inset,rw=w*2-inset-.55,rd=d*2-inset-.55;
  c.fillStyle=['#a8a79d','#9caaa9','#bdad92','#a9a18f','#84959b','#b6b5a9'][id%6];c.fillRect(rx,rz,rw,rd);
  c.strokeStyle='#e2ded080';c.lineWidth=.18;c.strokeRect(rx+.22,rz+.22,rw-.44,rd-.44);
  c.fillStyle='#58636a';c.fillRect(rx+.6,rz+.6,rw-1.2,.35);c.fillRect(rx+.6,rz+.6,.35,rd-1.2);
  const outage=localEvent(g,x,z)?.label==='Power outage';
  for(let u=a+1.2;u<bx-1;u+=q==='low'?4.4:2.45){
   c.fillStyle=night>.35&&!outage&&(Math.round(u*11+hash)%4)!==0?'#fbd794':'#7798a6';
   c.fillRect(u,l+.33,1.22,Math.max(.28,inset*.42));
   if(q!=='low'&&h>28){c.fillStyle='#c1beb0';c.fillRect(u-.1,l+inset*.72,1.42,.19)}
  }
  c.fillStyle='#263746';c.fillRect(x-.85,l+.09,1.7,Math.min(inset,1.2));
  if(q!=='low'){
   c.fillStyle='#616d74';c.fillRect(x-3,z-1,3.1,2.6);
   c.fillStyle='#c4cdce';c.fillRect(x-2.7,z-.75,2.55,2.05);
   c.strokeStyle='#69777c';c.lineWidth=.12;
   for(let i=0;i<5;i++){c.beginPath();c.moveTo(x-2.5+i*.49,z-.57);c.lineTo(x-2.5+i*.49,z+1.1);c.stroke()}
   if(hash%3===0){c.fillStyle='#455662';c.beginPath();c.arc(x+3,z+2.3,1.38,0,Math.PI*2);c.fill();c.fillStyle='#b2c0c0';c.beginPath();c.arc(x+2.83,z+2.5,1.1,0,Math.PI*2);c.fill()}
   if(q==='high'&&h>32){c.strokeStyle='#596c78';c.strokeRect(x-3,z-3,6,6)}
  }
  const names=['HOMES','APARTMENTS','OFFICES','MARKET','HOTEL','CAFE','WAREHOUSE','GARAGE','MALL','PARKING','WORKSHOP'];
  if(q!=='low'&&scale>=4.5&&hash%3===0)label(x,z+4,names[id],1.25,night>.35?'#ffe6af':'#293e44');
 }
 function roads(c,g,visible){
  if(!detail(g))return;
  const o=g.living||config(g),q=quality(g);
  if(q==='low')return;
  // Deterministic details, limited to visible grid lanes; no objects or collision changes.
  for(let n=-336;n<=336;n+=84)for(let p=-320;p<=320;p+=23){
   if(Math.abs(p-Math.round(p/84)*84)<18)continue;
   for(const axis of [0,1]){
    const x=axis?p:n,z=axis?n:p;if(!visible(x,z,11))continue;
    c.save();c.translate(x,z);if(axis)c.rotate(Math.PI/2);
    const h=(n+336)*37+(p+320)*13,u=(h%15)-7;
    c.fillStyle='#303843';c.fillRect(u-1,-1.15,2.1,2.3);
    c.strokeStyle='#151d285f';c.lineWidth=.065;c.beginPath();c.moveTo(u-2,-2.5);c.lineTo(u-.5,-1);c.lineTo(u+.1,-.1);c.lineTo(u+1.4,.4);c.stroke();
    c.fillStyle='#232b32';c.beginPath();c.arc(-8,3,.5,0,Math.PI*2);c.fill();
    c.strokeStyle='#7a8281';c.lineWidth=.07;c.beginPath();c.arc(-8,3,.37,0,Math.PI*2);c.stroke();
    if(o.reflections&&(g.climate?.wet||0)>.1){c.fillStyle='#9ab6c52b';c.beginPath();c.ellipse(8,-2,.62,2.2,0,0,Math.PI*2);c.fill()}
    if(h%3===0){c.strokeStyle='#e1e3d7b0';c.lineWidth=.18;c.beginPath();c.moveTo(3.6,-2);c.lineTo(3.6,1);c.lineTo(2.9,.2);c.moveTo(3.6,1);c.lineTo(4.3,.2);c.stroke()}
    c.restore();
   }
  }
 }
 function eventDecor(c,g,visible,label){
  const e=g.cityEvent;if(!e||!visible(e.x,e.z,22))return;
  if(e.label==='Festival'||e.label==='Market day'){
   for(let n=-3;n<=3;n++){c.fillStyle=['#d69c4a','#58a8ac','#cf7a87'][(n+3)%3];c.fillRect(e.x+n*2,e.z,1.5,.5)}
  }else if(e.label==='Road works'){
   // Signs sit inside the block, not on the drivable road.
   c.fillStyle='#e2a74b';c.fillRect(e.x-2,e.z-1,4,2);
  }
  label(e.x,e.z+6,e.label.toUpperCase(),1.35,'#fff4ca');
 }
 function pedestrian(c,p,g){
  if(p.fall||p.kneel>.25)return;
  const o=g.living||config(g),step=p.idle||g.settings?.reducedMotion?0:Math.sin((p.stride||0)*1.6)*.17;
  c.strokeStyle='#2c3742';c.lineWidth=.14;c.beginPath();c.moveTo(-.11,-.24);c.lineTo(-.13,-.44+step);c.moveTo(.11,-.24);c.lineTo(.13,-.44-step);c.stroke();
  if(o.weatherFX&&g.settings?.rain&&Number.isFinite(p.tint)&&p.tint%3!==0){
   c.fillStyle=['#335c72','#c09a60','#5e7170'][p.tint%3];c.beginPath();c.arc(.04,.10,.53,0,Math.PI*2);c.fill();
   c.strokeStyle='#c0cbd280';c.lineWidth=.07;c.beginPath();c.moveTo(-.32,-.25);c.lineTo(.04,.10);c.lineTo(.37,.37);c.stroke();
  }
 }
 function vehicle(c,v,time,width,length,settings){
  if(!settings?.buildings)return;
  for(const side of [-1,1]){
   c.fillStyle='#303d49';c.fillRect(side*width*.5-.12,length*.16,.24,.27);
   c.fillStyle='#8dabb8';c.fillRect(side*width*.5-.07,length*.16+.03,.14,.07);
  }
  const shine=c.createLinearGradient(-width*.5,0,width*.5,0);
  shine.addColorStop(0,'#ffffff00');shine.addColorStop(.28,'#ffffff27');shine.addColorStop(.65,'#ffffff00');shine.addColorStop(1,'#15233039');
  c.fillStyle=shine;c.fillRect(-width*.43,-length*.35,width*.86,length*.7);
 }
 function nextStats(old,clean,elapsed){
  if(old&&old.version!==1)return old;
  const n=k=>Number.isFinite(old?.[k])?clamp(Math.floor(old[k]),0,1e9):0;
  const streak=clean?n('streak')+1:0;
  return {version:1,jobs:n('jobs')+1,streak,best:Math.max(n('best'),streak),bestSeconds:Math.min(n('bestSeconds')||Infinity,Math.max(1,Math.round(elapsed)))};
 }
 return {read,edit,rows,config,density,clock,climate,update,detail,localEvent,building,roads,eventDecor,pedestrian,vehicle,nextStats,quality};
})();
