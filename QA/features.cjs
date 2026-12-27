const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
require('../web/missions.js');
const Chase=require('../web/engine.js'),D=DriftGoals;
const profile={money:42,owned:[0],settings:{useWheel:true},car:0,fineDue:3,cleared:2,best:[100,320],world:{records:[15]}};
assert.equal(D.next(profile,Chase.cars).left,38);
assert.equal(D.next({...profile,owned:[0,1,2,3]},Chase.cars),null);
const r={coins:0,damage:1},seen=new Set();
for(let day=20800;day<20816;++day){
 const goals=D.tasks(profile,day);
 assert.equal(goals.length,3);assert.equal(new Set(goals.map(t=>t.key)).size,3);
 for(let goal of goals)assert.equal(goal.count,0);
 const initial=r.coins;
 for(const key of ['jump','coin','boost','near','smash','win']){
  for(let i=0;i<18;i++)D.event(profile,r,key,{kind:'skycoin'},day);
 }
 for(const t of D.tasks(profile,day)){assert.equal(t.count,t.target);seen.add(t.key)}
 assert.equal(r.coins-initial,goals.reduce((s,t)=>s+t.credits,0)+(day===20800?7:0));
 assert.equal(D.tasks(profile,day-1)[0].count,goals[0].target);
}
assert.equal(seen.size,8);
assert.equal(D.event({}, {roam:true},'coin').length,0);
console.log('PASS 16 rotations, 8 objectives, unique rewards, clock rollback, Free Roam isolation, car targets');
const source=fs.readFileSync('web/game.js','utf8');
const bank=fs.readFileSync('web/precinct.js','utf8')+'\n'+source.slice(source.indexOf('function bank()'),source.indexOf('function stop()'));
const base={g:{coins:4},save:{money:4,fineDue:3},paid:0,persist(){}};
vm.runInNewContext(bank+';bank();bank()',base);assert.equal(base.save.money,5);assert.equal(base.save.fineDue,0);assert.equal(base.save.precinct.entries.length,1);
console.log('PASS normal banking and fines, no double payment');
function storage(){const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)}}
function adapter(db,portal=false,SDK){
 let load,timer;const o={document:{querySelector:()=>portal,createElement:()=>({}),head:{appendChild(s){load=s.onload}},readyState:'complete'},location:{href:'https://example.org/',search:''},CrazyGames:{SDK},localStorage:db,Event,URL,URLSearchParams,setTimeout:(f,ms)=>{timer=f;return 5},clearTimeout(){},dispatchEvent(){},addEventListener(){}};
 o.window=o.parent=o;
 vm.runInNewContext(fs.readFileSync('web/host.js','utf8'),o);
 return {host:o.cityHost,load:()=>load(),timeout:()=>timer(),o};
}
(async()=>{
 const key='escape-city.save.1',local=storage(),remote=storage(),calls=[];
 const old={money:49,owned:[0,2],car:2,fineDue:15,cleared:3,record:890,world:{gears:'Manual'},settings:{quality:'medium',useWheel:true}};
 local.setItem(key,JSON.stringify(old));
 let h=adapter(local).host;await h.ready;
 const save=h.load();assert.deepEqual(JSON.parse(JSON.stringify(save)),old);
 // Extract boot's profile migration independently of whitespace/Prettier formatting.
 const initStart=source.search(/const previous\s*=\s*host\.load\(\)/);
 const initEnd=source.indexOf('applySettings();',initStart);
 assert(initStart>=0&&initEnd>initStart,'Could not locate startup migration');
 const gameInit=source.slice(initStart,initEnd);
 function migrate(host){
  const read=x=>x??{},ctx={host,matchMedia:()=>({matches:false}),routes:Chase.routes,VehicleRealism:{read},CityIndicators:{read},Transmission:{read},CityWheel:{read}};
  vm.runInNewContext(gameInit,ctx);return ctx.save;
 }
 assert.equal(migrate(h).settings.arcade,false);assert.equal(migrate(adapter(storage()).host).settings.arcade,true);
 assert.equal(migrate(h).settings.useWheel,true);
 save.money+=5;assert(h.save(save));
 local.setItem(key,'{');h=adapter(local).host;assert.equal(h.load().money,54);assert(h.recovered);assert(h.save(save));
 local.setItem(key,JSON.stringify(old));assert.equal(h.save(save),false);
 const sdk={environment:'crazygames',data:remote,init:async()=>{},game:{gameplayStart(){calls.push('play')},gameplayStop(){calls.push('stop')},settings:{muteAudio:true}}};
 remote.setItem(key,JSON.stringify({...old,money:95}));
 const real=adapter(local,true,sdk);await real.host.ready;assert.equal(real.host.load().money,95);assert.equal(real.host.muted,true);
 real.host.play(true);real.host.play(true);real.host.play(false);assert.deepEqual(calls,['play','stop']);
 const delayed=adapter(local,true);delayed.timeout();await delayed.host.ready;assert.equal(delayed.host.load().money,49);delayed.host.play(true);delayed.o.CrazyGames.SDK=sdk;await delayed.load();assert.equal(calls.at(-1),'play');assert.equal(delayed.host.load().money,49);
 const disabled=adapter(local,true,{...sdk,data:{getItem(){throw Error('dataModuleDisabled')}}});await disabled.host.ready;assert.equal(disabled.host.load().money,49);
 console.log('PASS 2.4.11 save fixture migration, Arcade default, backup recovery, concurrent save guard, SDK data, mute, lifecycle, late and disabled SDK simulation');
})().catch(e=>{console.error(e);process.exitCode=1});
