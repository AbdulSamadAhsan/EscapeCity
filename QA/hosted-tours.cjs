'use strict';
// Place cars at stops. Use dummy canvas for postcard storage only. No screenshot or visual assertion.
const assert = require('node:assert/strict');
const { ctx, read, run } = require('./city-life/context.cjs')(process.argv[2] || 'site/city-life');
ctx.assert = assert;
for (const f of ['career-store.js', 'career-jobs.js', 'career-tours.js', 'career-garage.js'])
  run(read(f), f);
run(
  `{
const notes=[],g=new Cruise(0,()=>{}),t=CityTours,w=CityGarage;
g.settings={};g.world={};g.life.cars=[];g.life.parked=[];g.life.people=[];
const api={...LifeProfiles.load(s=>notes.push(s)),g,view:{},notice:s=>notes.push(s),button:(...a)=>a.join(' '),escape:String,start(){},close(){},cue(){},refresh(){},drive:{world:{},settings:{}}};
const s=api.save;
CityJobs.init(api);t.init(api);w.init(api);
assert.ok(t.menu().includes('Treasure hunt'));
const enter=(part)=>t.click('tour:'+part),at=p=>Object.assign(g,{x:p.x,z:p.z,speed:0,yaw:p.yaw||0});
const step=(seconds=1/60)=>{for(let n=0;n<Math.round(60*seconds);n++) t.tick(1/60)};
const go=()=>{assert.ok(t.goal());at(t.goal())};
enter('school');g.speed=15;step(.75);assert.ok(!t.goal());assert.ok(!s.tours.licence);
g.speed=0;enter('school');t.event('bump');assert.ok(!t.goal());
enter('school');for(let i=0;i<4;i++){go();step()}assert.ok(s.tours.licence);assert.equal(s.completed,1);
for(let n=0;n<7;n++){
 enter('ghost');go();assert.equal(t.prompt(),'Start run');t.action();
 for(let i=0;i<4;i++){go();step(.1+n/60)}
 assert.ok(!t.goal());
}
assert.equal(s.tours.times.length,5);assert.equal(s.tours.best,s.tours.times[0]);
for(let n=0;n<6;n++){enter('hunt');go();assert.equal(t.prompt(),'Collect treasure');t.action()}
assert.equal(s.tours.found.length,6);const old=s.completed;enter('hunt');go();t.action();assert.equal(s.completed,old);
for(let i=0;i<3;i++){
 enter('park:'+i);go();g.reverse=i===1;g.speed=1;step(.6);g.speed=0;step(1.25);assert.equal(s.tours.parking[i],3)
}
enter('clock');enter('park:0');step(91);assert.ok(!t.goal());assert.ok(notes.at(-1).includes('Time up'));
document.createElement=()=>({getContext:()=>({drawImage(){}}),toDataURL:()=> 'data:image/jpeg;base64,AAAA'});
document.getElementById=()=>({width:800,height:400});
for(let i=0;i<6;i++){enter('photo:'+i);go();assert.equal(t.prompt(),'Capture');t.action()}
assert.equal(s.tours.photos.length,6);
const previous=s.completed;enter('photo:0');go();t.action();assert.equal(s.completed,previous);
const shop=(k)=>w.click('shop:'+k);shop('paint:8');shop('trim');const cash=s.cash;shop('buy');shop('buy');
assert.equal(s.cash,cash-80);assert.equal(s.cars[0].paint,8);assert.equal(s.cars[0].style,1);
for(const p of Trips.places.filter(p=>p.service)){
 shop('route:'+p.id);assert.equal(w.goal(),p);at(p);assert.equal(w.prompt(),'Choose wash');
 const pre=s.cash;shop('basic');g.speed=3;w.tick(.1);assert.equal(s.cash,pre);
 g.speed=0;shop('wax');for(let n=0;n<255;n++)w.tick(1/60);
 assert.equal(s.cash,pre-16);assert.equal(s.cars[0].protected,2500);
}
g.cosmeticDamage=1;g.cityLife.flat=true;w.tick(1/60);const pre=s.cash;shop('service');assert.equal(s.cash,pre-28);
assert.equal(g.cosmeticDamage,0);assert.ok(!g.cityLife.flat);
const saved=LifeProfiles.load(()=>{}).save;assert.equal(saved.cash,s.cash);assert.equal(saved.cars[0].paint,8);
assert.equal(s.completed,23);
console.log(JSON.stringify({licence:s.tours.licence,leaderboard:s.tours.times.length,treasures:s.tours.found.length,parking:s.tours.parking,postcardFixtures:s.tours.photos.length,wash:Trips.places.filter(p=>p.service).map(p=>p.id),completed:s.completed}));
}`,
  'tours',
);
