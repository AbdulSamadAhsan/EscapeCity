'use strict';
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const assert=require('node:assert/strict');
const script=fs.readFileSync(path.join(__dirname,'../site/highway-realism.js'),'utf8');
class TollArm {
  constructor(side,z,entry){Object.assign(this,{side,z,entry,x:356*side,lane:entry?1:-1,paid:!entry,open:0});}
  aligned(g){const d=(this.z-g.z)*this.side*this.lane;return d>=0&&d<=11;}
  update(){this.calls=(this.calls||0)+1;return 41;}
  walk(){this.originalWalk=true;}
}
class Patrol {
  constructor(){Object.assign(this,{units:[],active:false,message:'',until:0});}
  beginPursuit(_g,reason){this.active=true;this.units.push({car:4});return reason;}
  end(){this.active=false;this.units=[];return 99;}
}
class Cruise {
  constructor(){Object.assign(this,{roam:true,seated:true,reverse:false,x:362,z:3.6,yaw:-Math.PI/2,speed:5,
    stopped:false,life:{gates:[new TollArm(1,0,false),new TollArm(1,0,true),new TollArm(-1,0,false)]},
    patrol:new Patrol(),t:0,save:{money:100},steer:0,tx:{pos:'D'}});}
  step(dt){this.t+=dt;return 'stepped';}
}
const signs=[{x:13.2,z:30,text:'HOSPITAL'}];
const ctx=vm.createContext({Cruise,TollArm,Patrol,Highway:{},CityDetails:{signs},Math,Number,Object,WeakMap});
vm.runInContext(script,ctx,{filename:'site/highway-realism.js'});
const api=ctx.HighwayRealism;
assert.equal(api.signCount,12);
assert.equal(signs.length,13);
const g=new Cruise(),exit=g.life.gates[0],entry=g.life.gates[1];
assert.equal(exit.update(g,[],.05),41);
assert.equal(entry.update(g,[],.05),41);
assert.equal(g.life.gates[2].update(g,[],.05),41);
assert.equal(g.life.gates.filter(a=>a.officer).length,1,'only nearby exit officer may be rendered');
assert.equal(exit.officer.department,'highway');
assert.equal(entry.officer,undefined);
assert.equal(api.atExitApproach(g),exit);
assert.equal(g.step(.05),'stepped');
assert.equal(api.checkpoint(g).phase,'approach');
assert.equal(exit.paid,true,'existing free exit barrier remains open');
g.x=344;g.speed=0;g.stopped=true;
for(let i=0;i<120;i++){
  g.life.gates.forEach(a=>a.update(g,[],.05));
  g.step(.05);
}
assert.equal(api.checkpoint(g).phase,'completed');
assert.equal(exit.officer.go,true);
assert.match(g.patrol.message,/Document inspection complete/);
assert.equal(g.save.money,100);
assert.equal(g.steer,0);
assert.equal(g.tx.pos,'D');
assert.equal(g.patrol.beginPursuit(g,'Highway speeding'),'Highway speeding');
assert.equal(g.patrol.department,'highway');
assert.equal(g.patrol.units[0].department,'highway');
assert.equal(g.patrol.end(g,'x'),99);
assert.equal(g.patrol.department,null);
assert.equal(g.patrol.beginPursuit(g,'Red light'),'Red light');
assert.equal(g.patrol.department,'city');
g.x=0;
g.life.gates.forEach(a=>a.update(g,[],.05));
assert.equal(g.life.gates.filter(a=>a.officer).length,0,'out-of-range officers must be unloaded');
const wrong=new Cruise();wrong.yaw=Math.PI/2;
assert.equal(api.atExitApproach(wrong),null);
wrong.x=270;assert.equal(api.atExitApproach(wrong),null);
assert.equal(api.checkpoint(new Cruise()),null,'exit inspections do not persist into other games');
console.log('Highway preview checks passed: 12 signs, 1 nearby officer, distant officer culling, stop inspection, city/highway labels, unchanged vehicle/save state.');
