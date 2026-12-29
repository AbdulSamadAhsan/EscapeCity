window.CityGarage=(()=>{
 'use strict';
 const colors=['#f06348','#49dbce','#f5c34d','#bf8cfa','#426aff','#ff416a','#f2eee3','#2c3047','#5efbb9'];
 const names=['Tangerine','Lagoon','Saffron','Lilac','Cobalt','Cherry','Pearl','Graphite','Aurora'];
 const trim=['Stock','Snow stripes','Onyx stripes','Race wing','Neon pack'];
 const season=['Winter lights','Spring garden','Summer festival','Autumn rally'][Math.floor(((new Date().getMonth()+1)%12)/3)];
 const fest={'Winter lights':0x95eeff,'Spring garden':0xf193cf,'Summer festival':0xffe350,'Autumn rally':0xf17528}[season];
 let c,g,car,draft,target=null,wash=null,last=0,renderArt,cruiseOn=0;
 const b=(act,label,desc,hot)=>c.button('shop:'+act,label,desc,hot);
 const grid=(...items)=>'<div class="cl-grid">'+items.filter(Boolean).join('')+'</div>';
 const valid=(n,max=1)=>Number.isFinite(n)?Math.min(max,Math.max(0,n)):0;
 const near=()=>Trips.places.find(p=>p.service&&Math.hypot(g.x-p.x,g.z-p.z)<9);
 const own=()=>g.bodyType==='car'&&g.car===c.save.car&&!CityJobs.active();
 function init(api){
   c=api;g=c.g;renderArt=window.carArt;
   // Custom paints stay in this isolated document and reuse the original car renderer.
   colors.forEach((col,i)=>Trips.colors[i]=col);
   window.carArt=function(...args){
     const result=renderArt(...args);
     const [ctx,model,x,y,w,yaw]=args;
     if(own()&&args[10]==="car"&&model===g.car&&w>=68&&args[11]===colors[car.paint]){
       trimArt(ctx,x,y,w,yaw,car);
     }
     return result;
   };
   select();
 }
 function select(){
   const data=c.save.cars[c.save.car]||{};
   car=c.save.cars[c.save.car]={
     dirt:valid(data.dirt),damage:valid(data.damage,3),wear:valid(data.wear),flat:!!data.flat,
     paint:Number.isInteger(data.paint)&&colors[data.paint]?data.paint:null,
     style:Number.isInteger(data.style)&&trim[data.style]?data.style:0,protected:valid(data.protected,2500)
   };
   g.paint=car.paint??undefined;g.cosmeticDamage=car.damage;g.wear=car.wear;
   g.cityLife.flat=car.flat;
   draft={...car};last=g.dist;g.cluster=null;invalidate();
 }
 function invalidate(){c.view.driverModel=null;c.view.driver=c.view.litDriver=null}
 function storeCar(){
   if(!own())return;
   car.damage=valid(g.cosmeticDamage,3);car.flat=!!g.cityLife.flat;
   car.wear=Math.max(car.wear,valid(g.wear));car.dirt=Math.max(car.dirt,valid(g.cluster?.record?.dirt));
 }
 function trimArt(ctx,x,y,w,yaw,obj){
   ctx.save();ctx.translate(x,y);ctx.scale(w/200,w/200);
   const n=obj.style;
   if(n===1||n===2){
     ctx.fillStyle=n===1?'#fbf7eb':'#131632';
     for(const i of [-1,1])ctx.fillRect(i*11-4,-51,8,11);
   }
   if(n===3||n===4){
     ctx.fillStyle='#1a1b27';
     for(const i of [-1,1])ctx.fillRect(56*i,-66,5,24);
     ctx.fillRect(-89,-68,178,7);ctx.fillStyle=n===4?'#4efff3':'#a9aabc';ctx.fillRect(-88,-68,176,2.2);
     if(n===4){ctx.fillStyle='#52edff99';ctx.fillRect(-70,-5,140,3)}
   }
   if(obj.dirt>.04){
     ctx.fillStyle='rgba(120,82,47,'+Math.min(.7,obj.dirt)+')';
     for(let i=1;i<60;i++){ctx.beginPath();ctx.arc(Math.sin(i*4.1)*78,-15-(i*7%21),1+i%3,0,7);ctx.fill()}
   }
   ctx.restore();
 }
 function preview(canvas,obj=car){
   const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height,unit=Math.min(w*.85,h*1.44);
   ctx.clearRect(0,0,w,h);
   renderArt(ctx,c.save.car,w/2,h*.91,unit,.18,0,false,false,obj.damage,'car',colors[obj.paint],0,false);
   trimArt(ctx,w/2,h*.91,unit,.18,obj);
 }
 const cost=()=> (draft.paint!==car.paint?45:0)+(draft.style!==car.style?35:0);
 function menu(){
   storeCar();
   const disabled=!own();
   const canWash=near();
   const wipers=['Auto','Low','High','Off'][g.settings.wipers||0];
   const camera=g.world?.camera;
   const location=canWash?'At '+canWash.name:'Choose a location, then park in the bay.';
   return '<div class="cl-preview"><canvas id="cl-preview" width="470" height="250"></canvas><div><h3>'+Chase.cars[c.save.car].name+'</h3><p>Body '+Math.round(100-car.damage*100/3)+'% · Dirt '+Math.round(car.dirt*100)+'%<br>Tyres '+(car.flat?'Flat':Math.round(100-car.wear*100)+'%')+' · '+(car.protected>0?Math.ceil(car.protected)+' m wax':'No wax')+'</p></div></div>'+
    (disabled?'<p>Return to your own car to customize or service it.</p>':
      '<h3>Paint & trim</h3><div class="cl-swatches">'+colors.map((col,i)=>'<button title="'+names[i]+'" aria-label="'+names[i]+'" aria-pressed="'+(draft.paint===i)+'" data-action="shop:paint:'+i+'" style="background:'+col+'"></button>').join('')+'</div>'+
      grid(b('trim','Trim · '+trim[draft.style],'Tap to cycle through five finishes'),b('buy','Apply · '+cost()+' cr','Pay once for the selected changes','hot'),b('restore','Restore factory finish','Free · Reverts paint and trim'))+
      '<h3>Car wash & service</h3><p>'+location+'</p>'+
      grid(...Trips.places.filter(p=>p.service).map(p=>b('route:'+p.id,p.name,'Set a route to this wash bay')),
        canWash&&b('basic','Basic wash · 8 cr','Soap and rinse'),canWash&&b('wax','Wash & wax · 16 cr','Protect for 2.5 km'),
        b('spare','Fit spare tyre','Free roadside repair'),b('service','Service vehicle · 28 cr','Repair damage, check tyres and cool engine'),
        b('care','Wear & punctures · '+(c.save.wear?'On':'Off'),'Optional · Worn tyres can go flat'),b('damage','Body damage · '+(c.save.noDamage?'Off':'On'),'Cosmetic only')))+
      '<h3>Driver assistance</h3>'+grid(b('camera','Camera · '+camera,'Switch cockpit and chase views'),b('wipers','Cockpit wipers · '+wipers,'Auto, low, high or off'),b('cruise','Cruise control','Hold current speed above 11 km/h. Brake to cancel. Shortcut V.'),
      b('season',season+' · '+(c.save.festival===false?'Off':'On'),'Seasonal lights at each wash bay'));
 }
 function click(a){
   const [,cmd,id]=a.split(':'),i=Number(id);
   if(cmd==='camera'){
     const next=g.world.camera==='Cockpit'?'Auto':'Cockpit';g.world.camera=c.drive.world.camera=next;return;
   }
   if(cmd==='wipers'){
     g.settings.dashboard=c.drive.settings.dashboard=true;
     g.settings.wipers=c.drive.settings.wipers=((g.settings.wipers||0)+1)%4;return;
   }
   if(cmd==='season'){c.save.festival=c.save.festival===false;c.persist();return}
   if(cmd==='cruise'){
     if(!Drive.advanced(g)||!g.seated||g.reverse||g.speed<3)return c.notice('Drive forward above 11 km/h in Normal or Realistic handling.');
     cruiseOn=g.speed;c.close();g.cruise=cruiseOn;c.notice('Cruise set · '+Math.round(cruiseOn*3.6)+' km/h');return
   }
   if(!own())return;
   if(cmd==='paint'&&colors[i]){
     if(i===8&&c.save.tours.found.length<3)return c.notice('Collect three treasures to unlock Aurora.');
     draft.paint=i;return;
   }
   if(cmd==='trim'){draft.style=(draft.style+1)%trim.length;return}
   if(cmd==='route'){
     if(wash)return;
     c.start('garage');target=Trips.places.find(p=>p.service&&p.id===id);c.close();return
   }
   if(!g.stopped||!g.seated||wash)return c.notice('Park and wait for service to finish.');
   switch(cmd){
     case 'buy':
       if(!cost()||!c.spend(cost(),'Customization'))return;
       car.paint=draft.paint;car.style=draft.style;break;
     case 'restore':car.paint=draft.paint=null;draft.style=car.style=0;break;
     case 'basic':case 'wax':return beginWash(cmd==='wax');
     case 'spare':
       if(!g.cityLife.flat)return c.notice('All tyres are inflated.');
       g.cityLife.flat=car.flat=false;g.wear=car.wear=0;break;
     case 'service':
       if(!c.spend(28,'Workshop repairs'))return;
       g.temp=g.wear=g.cosmeticDamage=car.damage=car.wear=draft.damage=0;
       g.cityLife.hot=g.cityLife.flat=car.flat=false;
       if(g.cluster){g.cluster.record.next=g.cluster.record.odo+10000;g.cluster.record.serviced=g.cluster.record.odo}
       break;
     case 'care':c.save.wear=!c.save.wear;break;
     case 'damage':c.save.noDamage=!c.save.noDamage;if(c.save.noDamage)g.cosmeticDamage=car.damage=draft.damage=0;break;
     default:return;
   }
   g.paint=car.paint??undefined;
   invalidate();c.persist();c.notice('Vehicle updated');
 }
 function beginWash(wax){
   if(wash||!near()||!g.stopped||!own())return;
   const price=wax?16:8;
   if(c.save.cash<price)return c.notice('Not enough credits for this wash.');
   c.start('garage');target=null;wash={wax,t:0,price};c.close();c.cue('click');c.notice('Stay parked · Drive away to cancel');
 }
 function cancel(){target=null;wash=null}
 function prompt(){return target&&near()===target&&g.stopped&&g.seated?'Choose wash':''}
 function action(){if(prompt())c.open('garage')}
 function hint(){return wash?(wash.t<1.6?'Soaping':wash.t<3?'Rinsing':'Drying')+' · Stay parked':target?'Park at the wash bay':''}
 function event(type,data){
   if(!own())return;
   if(type==='bump'||type==='scrape'){
     if(c.save.noDamage)g.cosmeticDamage=0;
     if(c.save.wear&&type==='bump'&&data?.strength>.55&&car.wear>.6)g.cityLife.flat=true;
     storeCar();
   }
 }
 function tick(dt){
   const metres=Math.max(0,Math.min(4,g.dist-last));last=g.dist;
   if(wash){
     if(!g.stopped||!g.seated||!near()||!own()){cancel();c.notice('Wash cancelled · No charge');return}
     if((wash.t+=dt)>4){
       const {price,wax}=wash;wash=null;
       if(c.spend(price,'Car wash')){
         invalidate();car.dirt=draft.dirt=0;car.protected=wax?2500:0;
         if(g.cluster)g.cluster.record.dirt=0;
         c.persist();c.notice('Ready to drive · Freshly washed');
       }
     }
   }
   if(!own())return;
   if(c.save.noDamage)g.cosmeticDamage=0;
   if(car.protected>0)car.protected=Math.max(0,car.protected-metres);
   else car.dirt=valid(car.dirt+metres*(g.settings.rain?.00045:.00018));
   if(g.cluster)g.cluster.record.dirt=car.dirt;
   if(c.save.wear&&g.cityLife.flat&&!g.cityLife.enabled&&g.speed>8)g.speed=Math.max(8,g.speed-12*dt);
   if(c.save.wear&&metres){
     car.wear=valid(car.wear+metres/18000);
     if(car.wear>=1&&!g.cityLife.flat){g.cityLife.flat=true;c.notice('Flat tyre · Park and fit a free spare at Workshop')}
   }
   car.flat=!!g.cityLife.flat;car.damage=valid(g.cosmeticDamage,3);
   if(Math.abs(draft.dirt-car.dirt)>.08){draft.dirt=car.dirt;invalidate()}
 }
 function draw(batch,add,cam){
   for(const p of Trips.places){
     if(!p.service||Math.hypot(p.x-cam.x,p.z-cam.z)>110)continue;
     add({x:p.x,z:p.z,yaw:0},batch.mesh('cl-wash'+(c.save.festival!==false),box=>{
       for(const side of [-1,1]){
         box(side*3.3,.08,0,.17,4,.17,0x486587);
         for(let i=0;i<5;i++)box(side*3.3,.35+i*.67,0,.2,.25,.2,0x7ffce0);
       }
       box(0,4,0,6.75,.35,.45,0x284771);
       if(c.save.festival!==false)for(let x=-3;x<=3;x+=.5)box(x,3.82,0,.16,.18,.16,x%1?fest:0xeeffba);
     }));
   }
   if(g.orbitMode&&own()&&car.style){
     add(g,batch.mesh('cl-tail-'+car.style,box=>{
       if(car.style<3)for(const n of [-1,1])box(.12*n,1.56,-.32,.09,.015,1.6,car.style===1?0xffffff:0x191c2a);
       else{
         for(const n of [-1,1])box(.7*n,.8,-1.85,.07,.31,.08,0x14162a);
         box(0,1.09,-1.85,1.95,.07,.25,car.style===4?0x60fafa:0x1b2233);
       }
     }));
   }
 }
 function overlay(g,v){
   if(!wash)return;
   const {w,h,c:ctx}=v,t=wash.t;
   ctx.save();ctx.globalAlpha=g.settings.reducedMotion?.15:.62;
   for(let i=0;i<80;i++){
     const x=(i*137%89)/89*w,y=((i*53%97)/97+t*.67)%1*h;
     ctx.fillStyle=t<1.6?'#eefaff':'#73ddff';
     if(t<1.6){ctx.beginPath();ctx.arc(x,y,3+i%14,0,7);ctx.fill()}
     else ctx.fillRect(x,y,1.8,t<3?27:6);
   }
   if(t<3)for(const side of [-1,1]){
     const cx=w*.5+side*(w*.28+Math.sin(t*4)*w*.1);
     for(let k=0;k<22;k++){ctx.fillStyle=k%2?'#378cdb':'#44e9ec';ctx.fillRect(cx+Math.sin(k+t*25)*9,h*(.17+k*.028),w*.06,h*.03)}
   }
   ctx.restore();
 }
 return {init,select,storeCar,preview,menu,click,goal:()=>target,prompt,action,hint,tick,event,draw,cancel,active:()=>!!wash,overlay,mounted:body=>preview(body.querySelector('#cl-preview'),draft),exit:storeCar};
})();
