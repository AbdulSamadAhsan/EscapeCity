const assert=require('node:assert/strict'),Chase=require('../web/engine.js');
require('../web/missions.js');
let count=0,actions=0,coins=0,jumps=0;
for(let city=0;city<5;city++)for(let car=0;car<4;car++){
 const profile={money:0},events=[];
 let g=new Chase(city,car,false,42,(type,data)=>{
   actions++;
   if(type==='coin')coins++;
   if(type==='jump')jumps++;
   events.push(...DriftGoals.event(profile,g,type,data,20800));
 });
 g.gas=true;
 for(let i=0;i<60*170&&!g.over;++i){
  if(g.speed>1&&g.charge>=100)g.activate();
  g.step(1/60);
  assert(Number.isFinite(g.points+g.coins+g.dist));
 }
 assert(g.over);assert.equal(g.goalBonus||0,events.reduce((n,[,r])=>n+r,0));count++;
}
assert(coins>0);
console.log('PASS',count,'race/vehicle combinations to finish or loss with',actions,'events and',coins,'coin pickups and',jumps,'jumps');
