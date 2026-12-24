async ()=>{
 const a=motorSound,events=[],g=new Cruise(0,()=>{}),meter=ctx.createAnalyser();
 meter.fftSize=2048;window.masterGain.connect(meter);
 const buffer=new Float32Array(2048),stats={};
 a.scene('race');a.mix(true,true);await ctx.resume();
 g.settings={};g.stopping=true;
 Transmission.configure(g,Transmission.read({}),a.play,()=>{});
 Ignition.configure(g,{engine:{mode:'Realistic'}},(n,d)=>{events.push(n);a.play(n,d)},()=>{});
 async function sample(label,secs){
  let t=ctx.currentTime,last=t,peak=0,sum=0,n=0;
  while(ctx.currentTime-t<secs){
   let now=ctx.currentTime;
   g.t+=now-last;Ignition.tick(g,now-last);last=now;
   a.drive(g.speed/69,0,false,false,g);a.emergency(g);
   meter.getFloatTimeDomainData(buffer);
   for(const x of buffer){peak=Math.max(peak,Math.abs(x));sum+=x*x;n++}
   await new Promise(r=>setTimeout(r,16));
  }
  stats[label]=[peak,Math.sqrt(sum/n)].map(x=>+x.toFixed(5))
 }
 await sample('off',.16);
 Ignition.press(g);Ignition.press(g);
 await sample('crank',.64);await sample('catch',.56);await sample('idle',.52);
 g.gas=true;g.stopping=false;g.speed=25;g.tx.rpm=4200;
 await sample('gas',.54);
 g.patrol.record(g);g.patrol.offense(g,'Speeding');g.patrol.tick(g,.016);
 await sample('siren',.48);g.patrol.end(g,'done');
 g.gas=false;g.speed=0;g.tx.rpm=850;g.stopping=true;
 await sample('settle',.6);
 Ignition.press(g);Ignition.press(g);
 await sample('shutdown',.58);await sample('silent',.49);
 return {events,stats,state:g.ignition.state}
}
