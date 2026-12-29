/* Escape City 2.4.5 • Multi-incident traffic assistance.
 * Extends the 2.4.1 shoulder dispatch, walking, signal and bypass routines.
 * The controller never writes player position, transmission, Heat or credits.
 */
'use strict';
const TrafficResponseConfig=Object.freeze({
 scanInterval:.75,slowSpeed:1.3,queueGap:15,confirmGreen:2.25,confirmYoung:6,confirmFault:2.25,confirmBlock:3.75,
 confirmPair:12,clearStable:4.5,assistAfter:6,approachLimit:9,stalledFor:5,majorQueue:7,criticalQueue:12,
 maxVehicleCrews:5,maxAssistance:2,notifyInterval:3,breakdownInterval:175
});
const TrafficResponseStates=Object.freeze({
 PATROLLING:'PATROLLING',DETECTING_CONGESTION:'DETECTING_CONGESTION',DISPATCHED:'DISPATCHED',
 TRAVELLING_TO_INCIDENT:'TRAVELLING_TO_INCIDENT',ARRIVING:'ARRIVING',INVESTIGATING:'INVESTIGATING',
 IDENTIFYING_CAUSE:'IDENTIFYING_CAUSE',CONTROLLING_TRAFFIC:'CONTROLLING_TRAFFIC',
 REMOVING_OBSTRUCTION:'REMOVING_OBSTRUCTION',REQUESTING_ASSISTANCE:'REQUESTING_ASSISTANCE',
 WAITING_FOR_ASSISTANCE:'WAITING_FOR_ASSISTANCE',COORDINATING_RESPONSE:'COORDINATING_RESPONSE',
 MONITORING_RECOVERY:'MONITORING_RECOVERY',VERIFYING_NORMAL_TRAFFIC:'VERIFYING_NORMAL_TRAFFIC',
 INCIDENT_RESOLVED:'INCIDENT_RESOLVED',RETURNING_TO_PATROL:'RETURNING_TO_PATROL'
});
const TRS=TrafficResponseStates;
const trDistance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const trNear=(a,b,r)=>Math.abs(a.x-b.x)<r&&Math.abs(a.z-b.z)<r&&trDistance(a,b)<r;
const trDisabled=v=>!!v?.trafficFault;
const trRepair=c=>c==='breakdown'||c==='accident'||c==='signal'||c==='obstruction';
const trNormalStop=v=>v.flagged||v.departing||v.service?.state==='stop'||v.serviceShoulder||v.yielding;
class IncidentCrew extends TrafficPoliceCrew{
 constructor(manager,incident,role='lead'){
  super(manager.life);this.manager=manager;this.incident=incident;this.role=role;this.state=TRS.DISPATCHED;
  this.nextScan=Infinity;this.lastWhistle=-Infinity;this.lastControl=0;this.lastGuide=0;this.nextInspect=0;
 }
 // The parent scan was single-incident. The department samples all lanes once.
 scan(){}
 notice(g,text){this.manager.notice(g,this.incident,text)}
 phase(next){
  super.phase(next);
  if(next==='arriving')this.state=TRS.ARRIVING;
  else if(next==='walk')this.state=TRS.TRAVELLING_TO_INCIDENT;
  else if(next==='directing')this.state=TRS.INVESTIGATING;
  else if(next==='return'||next==='leaving')this.state=TRS.RETURNING_TO_PATROL;
 }
 footClear(g,u,x,z){
  if(u.vehicle!==false){if(!super.footClear(g,u,x,z))return false}
  else{
   if(District.solid(x,z,.28,u.lower))return false;
   const l=this.life,hit=v=>insideVehicle(v,x,z,.29,u.lower);
   if(hit(g)||l.cars.some(hit)||l.parked.some(hit)||l.rescues.some(hit)||(g.patrol?.units||[]).some(hit))return false;
  }
  if(this.manager.barriers.some(b=>trNear(b,{x,z},1.9)))return false;
  return !this.manager.units.some(v=>v!==u&&((v.vehicle!==false&&insideVehicle(v,x,z,.29,u.lower))||
    v.officer&&Math.hypot(v.officer.x-x,v.officer.z-z)<.48));
 }
 obstacle(g,x,z,yaw){
  if(super.obstacle(g,x,z,yaw))return true;
  const car={x,z,yaw,lower:false,bodyType:this.unit?.bodyType};
  return this.manager.units.some(v=>v!==this.unit&&((v.vehicle!==false&&vehiclesOverlap(v,car))||
    v.officer&&insideVehicle(car,v.officer.x,v.officer.z,.45)));
 }
 start(g,patrol){
  this.state=TRS.DISPATCHED;
  const q=this.incident;
  if(patrol){
   const officer=patrol.officer;patrol.assigned=this;
   this.reserve=patrol;
   this.unit={...q,role:this.role,investigated:false,vehicle:false,visible:false,x:officer.x,z:officer.z,yaw:officer.yaw,
    speed:0,age:0,elapsed:0,phase:'walk',officer,clearFor:0,greenAxis:null};
   officer.route=[];officer.plan=0;officer.idle=false;officer.radio=false;officer.go=false;officer.directing=false;officer.kneel=0;
   this.setPost(g);
   this.manager.notice(g,q,this.role==='lead'?'Traffic police dispatched':this.role==='recovery'?(q.cause==='signal'?'Signal technician dispatched':q.cause==='obstruction'?'Road crew dispatched':'Roadside assistance dispatched'):'Additional traffic officer dispatched');
   this.state=TRS.TRAVELLING_TO_INCIDENT;
   return true;
  }
  // The inherited checked shoulder approach is used only beyond both render
  // distances; a visible incident instead receives a pre-existing foot patrol.
  if(trDistance(q.site,g)<225||!['lead','recovery'].includes(this.role))return false;
  super.dispatch(g,q);
  if(!this.unit)return false;
  this.unit.vehicle=true;this.unit.role=this.role;this.unit.investigated=false;
  if(this.role==='recovery'){this.unit.bodyType='van';this.unit.towTruck=q.cause!=='signal';this.unit.car=8;}
  this.state=TRS.TRAVELLING_TO_INCIDENT;return true;
 }
 walkOfficer(g,u,goal,dt){
  if(u.vehicle!==false&&!u.fleetType)return super.walkOfficer(g,u,goal,dt);
  const o=u.officer;
  if(!goal)return false;
  if(trDistance(goal,o)<.16)return true;
  if(g.t>=o.plan){
   o.plan=g.t+1.2;
   if(this.footPath(g,u,o,goal))o.route=[goal];
   else{
    const near=this.life.cars.filter(v=>trNear(v,o,36));
    for(const b of this.manager.barriers)if(trNear(b,o,36))near.push(b);
    for(const v of this.manager.units){
     if(v===u){if(u.fleetType)near.push(u);continue}
     if(v.vehicle!==false&&trNear(v,o,36))near.push(v);
     if(v.officer&&trNear(v.officer,o,22))near.push({x:v.officer.x,z:v.officer.z,footObstacle:true});
    }
    o.route=officerRoute(g,o,goal,near,true);
    const last=o.route[o.route.length-1]||o;
    if(this.footPath(g,u,last,goal))o.route.push(goal);
   }
  }
  const next=o.route[0];if(!next)return false;
  const dx=next.x-o.x,dz=next.z-o.z,len=Math.hypot(dx,dz),step=Math.min(len,dt*(this.incident.severity>=3||trDistance(o,goal)>18?3.75:2.5));
  if(len<.001){o.route.shift();return false}
  const x=o.x+dx*step/len,z=o.z+dz*step/len;
  if(!this.footClear(g,u,x,z)){o.route=[];o.plan=Math.min(o.plan,g.t+.2);return false}
  o.x=x;o.z=z;o.yaw=Math.atan2(dx,dz);o.stride+=step*4.7;
  if(len<=step+.002)o.route.shift();
  return trDistance(goal,o)<.16;
 }
 recoveryPost(g,u,from){
  const q=this.incident,v=q.cause==='signal'?q.node:q.blocker;
  if(this.role!=='recovery'||!v||v===g)return null;
  if(q.cause==='signal'){
   let best=null,cost=Infinity;
   for(const sx of [-1,1])for(const sz of [-1,1]){
    const a={x:v.x+sx*12.7,z:v.z+sz*12.7};
    if(this.footClear(g,u,a.x,a.z)&&trDistance(a,from)<cost){best=a;cost=trDistance(a,from)}
   }
   return best;
  }
  if(!trDisabled(v)&&!v.roadBarrier&&q.cause!=='accident')return null;
  const side=relativeTo(v,from.x,from.z).right>=0?1:-1;
  let best=null,rank=Infinity;
  // Use a safe working position beside the front or rear bumper; never put
  // the operator in the lateral winch corridor.
  for(const lateral of [side*4.8,side*7.2,-side*4.8,-side*7.2])for(const forward of [5,-5,7,-7]){
   const a=localPoint(v,lateral,forward);
   if(!this.footClear(g,u,a.x,a.z))continue;
   if(!v.highway&&Math.abs(a.x)<345&&a.z<346){
    const lane=x=>Math.abs(Math.abs(x-84*Math.round(x/84))-3.6)<2.25;
    if(lane(a.x)||lane(a.z))continue;
   }
   const score=trDistance(from,a)+Math.abs(lateral)*.2+(u.failedPost&&trNear(u.failedPost,a,3)?30:0);
   if(score<rank){rank=score;best=a}
  }
  return best;
 }
 postFor(g,u,side){
  const p=this.recoveryPost(g,u,localPoint(u,side*1.48,.65));
  return p||super.postFor(g,u,side);
 }
 setPost(g){
  const u=this.unit,q=this.incident,o=u.officer;if(!o)return false;
  const repair=this.recoveryPost(g,u,o);
  if(repair){u.post=repair;o.route=[];o.plan=0;return true}
  const focus=q.blocker&&trNear(q.blocker,q.site,55)?q.blocker:q.site;
  const cross=this.role==='support'&&q.node&&q.assist?.every(c=>c.role!=='support'||!c.unit?.atCrossStreet);
  const axis=cross?1-q.axis:q.axis,sign=q.approaches?.find(a=>a.axis===axis)?.sign||q.sign;
  u.atCrossStreet=!!cross;u.controlAxis=axis;
  const line=cross?(axis?q.node.z:q.node.x):q.line;
  const base=q.node?q.site:{x:focus.x,z:focus.z};
  let best=null,rank=Infinity;
  // Sidewalk/shoulder positions, rather than a marker inside the junction.
  const offsets=this.role==='lead'?[11.8,13.3,9.8]:[13.3,11.8,15.2];
  const distances=q.node?[17,23,30,12,37]:[0,5,10,15];
  for(const side of [-1,1])for(const d of distances)for(const off of offsets){
   const a=axis?{x:base.x-sign*d,z:line+side*off}:{x:line+side*off,z:base.z-sign*d};
   if(q.highway)a[axis?'z':'x']=q.line+side*5;
   if(!this.footClear(g,u,a.x,a.z))continue;
   const avoid=u.failedPost&&trNear(a,u.failedPost,3)?35:0;
   const s=avoid+trDistance(o,a)+trDistance(focus,a)*.65+(this.role==='lead'?0:this.manager.units.some(v=>v.officer&&trNear(v.officer,a,4))?70:0);
   if(s<rank){rank=s;best=a}
  }
  if(best){u.post=best;o.route=[];o.plan=0;return true}
  return false;
 }
 switchTo(g,axis){
  // Only the lead controls a junction; all support roles follow that controller.
  if(this.role!=='lead'||!this.unit.node)return;
  super.switchTo(g,axis);
  this.light.key=this.incident.key;
 }
 investigate(g,dt){
  const q=this.incident,u=this.unit,o=u.officer;
  if(u.phase!=='directing')return;
  o.inspecting=!u.investigated;o.repairing=false;
  if(!u.investigated){
   o.go=false;o.directing=false;o.wave=0;o.idle=true;
   const target=q.blocker||q.head||q.site;
   o.yaw=turnToward(o.yaw,Math.atan2(target.x-o.x,target.z-o.z),dt*3);
   if(!u.investigationStart){
    u.investigationStart=g.t;this.state=TRS.INVESTIGATING;
    if(this.role==='lead')this.manager.notice(g,q,'Officer investigating the cause');
   }
   if(g.t-u.investigationStart<1.2)return;
   o.inspecting=false;u.investigated=true;this.state=TRS.IDENTIFYING_CAUSE;
   if(this.role==='lead'){
    q.investigated=true;this.manager.diagnose(g,q);
    this.manager.notice(g,q,'Cause: '+this.manager.causeLabel(q.cause));
    q.arrivedAt=g.t;
    if(trRepair(q.cause))this.manager.request(g,q);
   }
  }
  if(q.resolved){
   if(u.vehicle===false){
    this.phase('return');o.idle=false;o.radio=false;o.go=false;o.route=[];o.plan=0;return;
   }
   this.finish(g);return;
  }
  if(this.role!=='lead'){
   this.state=TRS.COORDINATING_RESPONSE;o.idle=true;
   const lead=q.lead?.unit;
   o.directing=this.role==='support'&&!!lead?.investigated&&!q.clearFor;
   const axis=u.controlAxis??(q.node?1-q.axis:q.axis);
   o.go=o.directing&&lead.greenAxis===axis&&!(u.holdUntil>g.t);o.wave=o.go?.55+.35*Math.sin(u.elapsed*4):0;
   if(o.directing){
    const v=q.approaches?.find(a=>a.axis===axis)?.head;
    o.yaw=turnToward(o.yaw,v?Math.atan2(v.x-o.x,v.z-o.z):axis?-Math.PI/2:Math.PI,dt*3);
   }
   if(this.role==='recovery')this.state=TRS.REMOVING_OBSTRUCTION;
   const target=q.blocker||q.site;if(!o.directing)o.yaw=turnToward(o.yaw,Math.atan2(target.x-o.x,target.z-o.z),dt*2);
   if(this.role==='recovery')this.manager.repair(g,q,this,dt);
   return;
  }
  if(!q.assistanceRequested&&q.clearSince==null&&g.t-q.arrivedAt>=this.manager.config.assistAfter&&
     (q.count||q.unresolved||q.unfinished||q.stuckBox))this.manager.request(g,q);
  this.direct(g,dt);
 }
 direct(g,dt){
  const u=this.unit,q=this.incident,l=this.life,t=g.t,n=u.node,o=u.officer;
  const emergency=l.priority.has(q.key)||l.rescues.some(a=>trNear(a,q.site,36));
  u.greenAxis=null;
  if(emergency){this.light=null;q.clearFor=0}
  else if(n){
   if(!this.light)this.switchTo(g,q.axis);
   const p=this.light;
   const crossing=l.people.some(w=>w.node===n&&w.crossing&&!w.fall);
   if(crossing&&t<=p.greenAt+.1)p.greenAt=Math.max(p.greenAt,t+.3);
   if(p.axis==null){
    if(!q.handoffAt&&t>=p.greenAt+2&&!crossing){this.switchTo(g,this.manager.busierAxis(q));}
   }else if(t>=p.greenAt+(p.axis===q.axis?9:6)){
    // Cycle an occasional all-red pedestrian interval, respecting existing crosswalk checks.
    if(t-this.lastControl>=29){this.switchTo(g,null);this.lastControl=t}
    else this.switchTo(g,1-p.axis);
   }
   if(this.light.axis!=null&&t>=this.light.greenAt&&!crossing)u.greenAxis=this.light.axis;
  }else u.greenAxis=u.axis;
  this.state=q.clearFor>0?TRS.VERIFYING_NORMAL_TRAFFIC:q.assistanceRequested?TRS.COORDINATING_RESPONSE:TRS.CONTROLLING_TRAFFIC;
  if(q.assistanceRequested&&!q.assistanceArrived)this.state=TRS.WAITING_FOR_ASSISTANCE;
  if(!emergency&&u.greenAxis!=null&&u.nextPass<=t){this.guidePast(g);u.nextPass=t+.5}
  o.idle=true;o.directing=!emergency&&!q.clearFor;o.go=o.directing&&u.greenAxis===q.axis;o.wave=o.go?(g.settings?.reducedMotion?.7:.5+.5*Math.sin(u.elapsed*4.8)):0;
  o.yaw=turnToward(o.yaw,q.axis===1?(u.sign>0?-Math.PI/2:Math.PI/2):u.sign>0?Math.PI:0,dt*4);
  const guided=q.junctionMove?.car||this.passing.keys().next().value;
  o.guideSide=u.guideSide=guided&&guided.axis===u.greenAxis?Math.sign(guided.policeOffset):0;
  o.radio=t<(q.radioUntil||0);
  if(o.radio){this.state=TRS.REQUESTING_ASSISTANCE;o.go=false;o.directing=false;o.guideSide=u.guideSide=0}
  if(t-this.lastWhistle>13&&o.go&&!o.radio&&trDistance(o,g)<35){
   this.lastWhistle=t;g.emit?.('traffic-whistle');
  }
 }
 guidePast(g){
  const u=this.unit,q=this.incident,l=this.life;
  if(this.passing.size||q.resolved||q.junctionMove||q.cause==='wrongway')return;
  // Let the technician work beside a disabled car before threading cars past it.
  if(q.blocker&&trDisabled(q.blocker)&&q.node&&trNear(q.blocker,q.node,25))return;
  // A bus or delivery van that already completed its stop may still be
  // held in the parking strip by a second vehicle. Reserve its old lane.
  for(const v of q.progress.keys()){
   if(!v.service||trNormalStop(v)||!v.pull||v.policeOffset||v.speed>.5||trDisabled(v))continue;
   if(!v.controlledMerge){
    v.policeOffset=v.pull;(q.merging??=new Set()).add(v);v.controlledMerge=q.id;
    this.manager.notice(g,q,'Officer assisting curbside merge');
   }
  }
  for(const [v,until] of this.passRetry)if(until<=g.t||!l.cars.includes(v))this.passRetry.delete(v);
  const candidates=l.cars.filter(v=>v!==q.blocker&&!trDisabled(v)&&!this.passRetry.has(v)&&v.speed<1.3&&
   v.axis===u.greenAxis&&!trNormalStop(v)&&!v.arc&&!v.change&&!v.pull&&!below(v)&&trNear(v,q.site,68));
  for(const v of candidates){
   const ahead=b=>{const p=relativeTo(v,b.x,b.z);return p.front>0&&p.front<12&&Math.abs(p.right)<2.65&&!separated(v,b)};
   const blocker=(g.speed<.6&&ahead(g)?g:null)||l.parked.find(ahead)||
    // A moving queue leader inside the junction needs right of way, not
    // an overtaking manoeuvre through a turning arc.
    (q.blocker&&q.blocker!==v&&(trDisabled(q.blocker)||q.cause==='wrongway')&&ahead(q.blocker)?q.blocker:null);
   if(!blocker||Highway.connector(v))continue;
   // A behind-the-player repair and the blocked lane can coexist. Do not
   // send a follower between the recovery operator and a disabled vehicle.
   if(trDisabled(blocker)){
    const player=relativeTo(blocker,g.x,g.z);
    if(g.speed<1&&player.front>0&&player.front<16&&Math.abs(player.right)<3&&!separated(blocker,g))continue;
    if(q.assist.some(c=>c.role==='recovery'&&c.unit?.phase==='directing'))continue;
   }
   const rel=relativeTo(v,blocker.x,blocker.z);
   // Do not wave a follower out before the first car in that lane. It can
   // otherwise hold the only passing slot while its own leader blocks it.
   if(l.cars.some(other=>other!==v&&other!==blocker&&ahead(other)&&relativeTo(v,other.x,other.z).front<rel.front))continue;
   for(const move of v.highway?[5,-5]:[-3.55,3.55,-6.2,6.2]){
    if(Math.abs(rel.right-move)<3||v.highway&&(v.highway.r+move<3||v.highway.r+move>14))continue;
    let safe=true;
    for(let d=0;d<=rel.front+6;d+=1.5){
     const a=localPoint(v,move,d);
     if(District.solid(a.x,a.z,1.4)||l.cars.some(b=>v!==b&&insideVehicle(b,a.x,a.z,1.55))||
        l.parked.some(b=>insideVehicle(b,a.x,a.z,1.55))||insideVehicle(g,a.x,a.z,1.55,g.lower)||
        this.manager.occupied(a.x,a.z,1.5,false)||l.crossing.some(b=>trNear(a,b,2.2))){safe=false;break}
    }
    if(!safe)continue;
    // A turn starting while abreast of a parked car would cancel the lane
    // shift. Continue straight through this junction when its exit is clear.
    if(!v.service&&!v.loop&&q.node&&trNear(blocker,q.node,18)&&trafficTurn(v,22)){
     const exit=localPoint(v,move,relativeTo(v,q.node.x,q.node.z).front+16);
     if(District.solid(exit.x,exit.z,1.3)||l.parked.some(a=>insideVehicle(a,exit.x,exit.z,1.5)))continue;
     v.policeDiversion={x:q.node.x,z:q.node.z,dir:0,key:q.key};
    }
    v.policeOffset=move;this.passing.set(v,{x:blocker.x,z:blocker.z,blocker,until:g.t+12,front:rel.front});
    q.bypass=true;q.lastAction=g.t;this.manager.notice(g,q,'Traffic diversion established');return;
   }
  }
 }
 finish(g){
  // The department, not a crew timeout, decides whether a site is restored.
  if(!this.incident.resolved)return;
  if(this.unit?.officer)Object.assign(this.unit.officer,{radio:false,go:false,directing:false,kneel:0});
  if(this.light){this.light=null}
  for(const v of this.passing.keys())v.policeOffset=0;
  this.passing.clear();
  if(this.unit?.vehicle===false){
   this.phase('return');this.unit.officer.idle=false;this.unit.officer.radio=false;
   this.unit.officer.route=[];this.unit.officer.plan=0;return;
  }
  super.finish(g);
 }
 tick(g,dt){
  const u=this.unit;if(!u)return;
  const q=this.incident;
  if(u.officer&&u.phase!=='directing'){
   u.officer.go=false;u.officer.directing=false;u.officer.kneel=0;
   u.officer.inspecting=false;u.officer.repairing=false;u.officer.guideSide=u.guideSide=0;u.winchTarget=null;
   u.officer.radio=this.role==='lead'&&g.t<(q.radioUntil||0);
  }
  if(q.resolved&&u.phase==='walk')this.finish(g);
  if(u.vehicle!==false){
   if(u.phase==='directing'){
    u.age+=dt;u.elapsed+=dt;beacons(u,u.age);this.cleanPassing(g);this.investigate(g,dt);
   }else super.tick(g,dt);
   return;
  }
  u.age+=dt;u.elapsed+=dt;this.cleanPassing(g);
  const o=u.officer;
  if(u.phase==='walk'||u.phase==='return'){
   const back=u.phase==='return';
   const goal=back?this.reserve.home:u.post;
   o.idle=false;
   if(!goal){if(g.t>=this.nextInspect){this.setPost(g);this.nextInspect=g.t+2}return}
   const left=trDistance(o,goal);
   if(u.bestLeft==null||left<u.bestLeft-.65){u.bestLeft=left;u.progressAt=g.t}
   const stalled=g.t-u.progressAt>=this.manager.config.stalledFor;
   // Any accessible roadside post with sight of the queue is valid. Never let
   // a blocked final metre prevent inspection, or service from across a block.
   const target=q.blocker&&trNear(q.blocker,q.site,54)?q.blocker:q.site;
   const nearby=stalled&&left<8&&trDistance(o,target)<(this.role==='recovery'?11:24)&&
    !this.life.cars.some(v=>insideVehicle(v,o.x,o.z,.8))&&
    !Array.from({length:8},(_,i)=>i+1).some(i=>District.solid(o.x+(target.x-o.x)*i/9,o.z+(target.z-o.z)*i/9,.08));
   if((!back&&nearby)||this.walkOfficer(g,u,goal,dt)){
    if(back){o.idle=true;this.reserve.assigned=null;this.unit=null;this.state=TRS.PATROLLING;return}
    this.phase('directing');u.nextPass=0;
   }else if(stalled&&g.t>=this.nextInspect){
    this.nextInspect=g.t+3;o.plan=0;u.bestLeft=null;
    if(!back){
     u.replans=(u.replans||0)+1;
     if(u.replans>=4&&this.manager.patrols.some(p=>!p.assigned&&trDistance(p.officer,target)<Math.max(40,trDistance(o,target)))){
      // Reserve a different available officer before releasing a stranded one.
      const alternate=this.manager.dispatch(g,q,this.role);
      if(alternate){
       if(this.role==='lead'){q.lead=alternate;this.light=null}
       else q.assist=q.assist.map(a=>a===this?alternate:a);
       this.phase('return');o.route=[];o.plan=0;u.bestLeft=null;return;
      }
     }
     u.failedPost=goal;this.setPost(g);u.elapsed=0;
     if(this.role==='lead'&&q.count)this.manager.request(g,q);
    }else if(u.elapsed>15&&CityDetails.surface(o.x,o.z)!=='road'){
     // Resume patrol from the reached sidewalk when a parked car blocks home.
     this.reserve.home={x:o.x,z:o.z};Object.assign(this.reserve.actor,this.reserve.home);
    }
   }
  }else this.investigate(g,dt);
 }
 cleanPassing(g){
  for(const [v,p] of this.passing){
   const f=relativeTo(v,p.x,p.z).front;
   if(f<p.front-.7){p.front=f;p.until=g.t+10}
   // A red phase can last longer than the passing timeout. Returning to the
   // original lane while still abreast of the obstacle traps the driver.
   const centre={x:v.x-(v.shiftX||0),z:v.z-(v.shiftZ||0),yaw:v.yaw,bodyType:v.bodyType};
   const beside=trNear(p.blocker,p,3.5)&&vehiclesOverlap(centre,p.blocker);
   if(!this.life.cars.includes(v)||v.flagged||v.arc||v.yielding||f< -5.6||p.until<g.t&&!beside){
    if(f< -5.6)this.incident.bypassCompleted=true;
    v.policeOffset=0;this.passing.delete(v);if(p.until<g.t)this.passRetry.set(v,g.t+3);
   }
  }
 }
}

class TrafficPolice{
 constructor(life,config={}){
  this.life=life;this.config={...TrafficResponseConfig,...config};this.incidents=new Map();
  this.waiting=new Map();this.signalFaults=new Map();this.cleared=[];this.crews=[];
  this.units=[];this.patrols=[];this.nextScan=0;this.nextFault=this.config.breakdownInterval;
  this.nextDispatch=0;this.lastNotice=-Infinity;this.notices=[];this.lastFaultEvent=-1;this.serial=0;this.stats={confirmed:0,resolved:0,assistance:0,repairs:0};
  this.barriers=[];this.lastWorks=-1;this.lastRadio=-Infinity;
  this.createPatrols();
 }
 get unit(){return this.units.find(u=>u.vehicle!==false)||this.units.find(u=>u.phase!=='patrol')||null}
 get light(){return this.crews.some(c=>c.light)}
 nearestLead(g){
  let best=null,distance=58;
  for(const c of this.crews){
   if(!c.unit||c.role!=='lead'||c.incident.resolved)continue;
   const d=trDistance(c.unit.officer||c.unit,g);
   if(d<distance){distance=d;best=c.unit}
  }
  return best;
 }
 createPatrols(){
  // Pre-existing personnel are placed during world creation, not on dispatch.
  for(const n of Signals.nodes){
   let found=false;
   for(const side of [-1,1]){
    for(const d of [19,27,35]){
     const p={x:n.x+side*13.3,z:n.z+side*d};
     if(District.solid(p.x,p.z,.3)||this.life.parked.some(v=>insideVehicle(v,p.x,p.z,.5))||
      this.life.cars.some(v=>insideVehicle(v,p.x,p.z,.5))||trNear(p,{x:0,z:-15},12))continue;
     const officer={...p,tint:6,traffic:true,yaw:side>0?Math.PI:0,stride:0,idle:true,route:[],plan:0};
     const reserve={home:p,officer,assigned:null,actor:{vehicle:false,visible:false,phase:'patrol',x:p.x,z:p.z,officer,yaw:officer.yaw}};
     this.patrols.push(reserve);found=true;break;
    }
    if(found)break;
   }
  }
  this.refresh();
 }
 refresh(){
  this.units.length=0;
  for(const p of this.patrols)if(!p.assigned)this.units.push(p.actor);
  for(const c of this.crews)if(c.unit)this.units.push(c.unit);
 }
 controls(x,z){const q=this.incidents.get(Signals.key(x,z));return !!q?.lead?.light}
 color(axis,t,x,z){const c=this.incidents.get(Signals.key(x,z))?.lead;return c?.light?c.color(axis,t):'red'}
 held(v,t){return this.crews.some(c=>c.light&&c.held(v,t))}
 crossingWindow(x,z,t){
  const p=this.incidents.get(Signals.key(x,z))?.lead?.light;
  if(!p||p.axis!=null||t<p.greenAt)return false;
  // Admit each group once. Pedestrians already walking have unlimited
  // clearance time, but a new leg must wait for the next all-red phase.
  p.entryOpened??=t;
  return t-p.entryOpened<1;
 }
 occupied(x,z,r,lower){
  return this.units.some(u=>(u.vehicle!==false&&Math.abs(u.x-x)<8&&Math.abs(u.z-z)<8&&insideVehicle(u,x,z,r,lower))||
    u.officer&&!lower&&Math.abs(u.officer.x-x)<r+.45&&Math.hypot(u.officer.x-x,u.officer.z-z)<r+.42);
 }
 notice(g,q,message){
  if(q.messages.has(message))return;
  if(trDistance(g,q.site)>105)return;
  q.messages.set(message,g.t);
  if(q.resolved)this.notices=this.notices.filter(n=>n.q!==q);
  this.notices.push({q,message,at:g.t});
  if(this.notices.length>32)this.notices.shift();
 }
 flushNotices(g){
  // Never present a delayed dispatch or a request after the corresponding work has finished.
  while(this.notices.length){
   const {q,at,message}=this.notices[0];
   if(g.t-at<22&&trDistance(g,q.site)<115&&(!q.resolved||message==='Traffic restored to normal')&&
     (message!=='Traffic flow improving'||q.clearFor>0)&&(!q.assistanceArrived||!message.includes('dispatched')))break;
   this.notices.shift();
  }
  if(g.patrol?.active||g.t-this.lastNotice<this.config.notifyInterval||!this.notices.length)return;
  const n=this.notices.shift();this.lastNotice=g.t;g.emit?.('traffic-control',n.message);
 }
 causeLabel(c){return ({player:'player vehicle obstructing the lane — please move when safe',parking:'parked vehicle blocking the lane',breakdown:'disabled vehicle',accident:'vehicle collision',signal:'traffic signal failure',intersection:'blocked intersection',deadlock:'conflicting vehicle paths',construction:'road works slowing a confirmed queue',wrongway:'vehicle facing against the lane',overflow:'heavy traffic',obstruction:'road works barrier blocking a lane',lane:'blocked lane'}[c]||'traffic accumulation')}
 classify(g,q){
  const h=q.head;if(!h)return 'overflow';
  const ahead=v=>{const r=relativeTo(h,v.x,v.z);return r.front>-.2&&r.front<15&&Math.abs(r.right)<3.1&&!separated(h,v)};
  q.blocker=null;
  if(trDisabled(h)){q.blocker=h;return h.trafficFault==='accident'?'accident':'breakdown'}
  const disabled=this.life.cars.find(v=>v!==h&&trDisabled(v)&&ahead(v));
  if(disabled){q.blocker=disabled;return disabled.trafficFault==='accident'?'accident':'breakdown'}
  const barrier=this.barriers.find(ahead);
  if(barrier){q.blocker=barrier;return 'obstruction'}
  if(g.speed<1&&ahead(g)){q.blocker=g;return 'player'}
  const parked=this.life.parked.find(ahead);
  if(parked){q.blocker=parked;return 'parking'}
  if(q.node&&this.signalFaults.has(q.key))return 'signal';
  const opposing=!h.arc&&!h.loop&&this.life.cars.find(v=>v!==h&&!v.arc&&!v.loop&&v.speed<.6&&ahead(v)&&
    v.axis===h.axis&&v.sign===-h.sign&&Math.cos(h.yaw-v.yaw)<-.65);
  if(opposing){q.blocker=opposing;return 'wrongway'}
  const collided=!(h.recoveredUntil>g.t)&&this.life.cars.find(v=>v!==h&&v.speed<.5&&!trNormalStop(v)&&trNear(v,h,5)&&
    vehiclesOverlap(v,h)&&!v.arc&&!h.arc&&!v.loop&&!h.loop&&v.sign===h.sign&&v.axis===h.axis);
  if(collided){q.blocker=h;return 'accident'}
  if(q.node){
   const box=this.life.cars.find(v=>v.speed<.7&&!trNormalStop(v)&&trNear(v,q.node,13));
   if(box){q.blocker=box;return 'intersection'}
  }
  if(h.yieldAt<3&&h.gap<2)return 'deadlock';

  if(q.count>=5)return 'overflow';
  return 'lane';
 }
 severity(q,t){
  const age=q.clearSince!=null?0:t-q.created;
  return q.count>=this.config.criticalQueue||q.count>=8&&age>80?4:
   q.count>=this.config.majorQueue||age>65?3:q.count>=4||age>this.config.assistAfter?2:1;
 }
 busierAxis(q){return (q.axes?.[1]||0)>(q.axes?.[0]||0)?1:0}
 sample(g){
  const cfg=this.config,t=g.t,lanes=new Map(),groups=new Map();
  for(const v of this.life.cars){
   if(v.speed>cfg.slowSpeed||trNormalStop(v)||v.change||below(v)||Highway.connector(v))continue;
   const axis=v.axis,sign=v.sign;if(!Number.isFinite(axis)||!sign)continue;
   const along=axis?v.x:v.z,across=axis?v.z:v.x;
   const line=v.highway?v.highway.mid+sign*v.highway.r:Math.round(across/84)*84;
   if(!v.highway&&Math.abs(across-line)>13&&!v.arc&&!v.loop)continue;
   const key=[axis,sign,line,v.highway?'h':'s'].join('/');
   if(!lanes.has(key))lanes.set(key,[]);
   lanes.get(key).push({v,line,s:along*sign});
  }
  for(const [lane,arr] of lanes){
   arr.sort((a,b)=>b.s-a.s);
   for(let i=0,j;i<arr.length;i=j){
    j=i+1;while(j<arr.length&&arr[j-1].s-arr[j].s<cfg.queueGap)j++;
    const count=j-i,{v:head,line,s}=arr[i],{axis,sign,highway}=head;
    const cross=Math.round((s+18)/84)*84*sign;
    const x=axis?cross:line,z=axis?line:cross;
    const node=!highway&&Math.abs(cross*sign-s)<52?Signals.nodes.find(n=>n.x===x&&n.z===z):null;
    const site=node||{x:head.x,z:head.z};
    const key=node?Signals.key(x,z):lane+'/'+Math.round(s/50);
    if(count<2&&!this.incidents.size)continue;
    const group={key,node,site,axis,sign,head,line,highway,count,axes:[0,0],largest:count};
    group.cause=this.classify(g,group);
    // A single faulty vehicle is an obstruction, not automatically a jam.
    if(count<2){
     // A single vehicle never opens a new incident. Keep tracking the final
     // follower of an existing queue if the original lane is still blocked.
     let active=this.incidents.get(key);
     if(!active)for(const incident of this.incidents.values()){
      if(incident.members.has(head)&&trNear(incident.site,head,56)){active=incident;break}
     }
     if(!active||active.resolved||!active.members.has(head)||!(group.blocker||group.cause==='deadlock'||group.cause==='signal'))continue;
     group.key=active.key;
    }
    group.members=new Set();for(let m=i;m<j;m++)group.members.add(arr[m].v);
    if(this.life.priority.has(key)||this.life.rescues.some(a=>trNear(a,site,34)))continue;
    const approach={axis,sign,line,head,count,cause:group.cause,blocker:group.blocker};
    // A cross street waiting at its own stop line cannot obscure a fault
    // on the other arm. Use the cause, then queue length, to pick a lead.
    const atLight=node&&Signals.approach(head.x,head.z,axis,sign,t,this.life);
    const held=atLight&&atLight.color!=='green'&&atLight.distance<6;
    const crossing=node&&this.life.people.some(w=>w.node===node&&w.crossing&&!w.fall);
    const hard=trRepair(group.cause)||group.cause==='parking'||group.cause==='wrongway';
    const active=this.incidents.get(group.key);
    const tracked=active&&!active.resolved&&active.progress.has(head);
    if(!hard&&!tracked&&(held||crossing)&&!group.blocker)continue;
    if(group.cause==='player'&&node&&g.seated&&!tracked){
     const playerSignal=Signals.approach(g.x,g.z,axis,sign,t,this.life);
     if(playerSignal?.color==='red'&&playerSignal.distance<6)continue;
    }
    group.rank=(trRepair(group.cause)?1000:group.blocker?500:0)+count;
    const prev=groups.get(group.key);
    if(prev){
     const axes=prev.axes;axes[axis]+=count;
     for(const member of group.members)prev.members.add(member);group.members=prev.members;
     prev.approaches.push(approach);
     if(group.rank>prev.rank)Object.assign(prev,group,{largest:count,axes,count:prev.count+count});
     else prev.count+=count;
    }else{group.approaches=[approach];group.axes[axis]=count;groups.set(group.key,group)}
   }
  }
  const pending=new Map();
  for(const [k,q] of groups){
   const existing=this.incidents.get(k)||[...this.incidents.values()].find(x=>!x.resolved&&!x.node&&!q.node&&x.axis===q.axis&&x.sign===q.sign&&trNear(x.site,q.site,32));
   if(existing&&!existing.resolved){
    existing.approaches=q.approaches;existing.count=q.count;existing.axes=q.axes;existing.head=q.head;
    if(!trDisabled(existing.blocker)){
     existing.axis=q.axis;existing.sign=q.sign;existing.line=q.line;
     const u=existing.lead?.unit;
     if(u){u.axis=q.axis;u.sign=q.sign;u.line=q.line}
    }
    for(const v of q.members)if(!existing.members.has(v)){
     existing.members.add(v);
     existing.progress.set(v,this.startingPoint(v));
    }
    this.rememberBlockers(existing,q.approaches);
    existing.handoffAt=0;existing.clearSince=null;
    existing.lastSeen=t;existing.clearFor=0;continue;
   }
   // An officer returning to patrol cannot suppress a new queue at this site.
   if(existing?.resolved)this.incidents.delete(k);
   const prev=this.waiting.get(k);
   const unchanged=prev&&prev.head===q.head&&trDistance(prev,q.head)<2.5;
   const age=unchanged?prev.age+cfg.scanInterval:0;
   const green=!q.node||this.signalFaults.has(k)||Signals.phase(t,q.axis,q.site.x,q.site.z,this.life)==='green';
   const blocked=!!q.blocker||q.cause==='signal'||q.cause==='deadlock';
   const greenAge=unchanged?(prev.greenAge+(green?cfg.scanInterval:0)):0;
   pending.set(k,{head:q.head,x:q.head.x,z:q.head.z,age,greenAge});
   const pedestrian=q.node&&this.life.people.some(p=>p.node===q.node&&p.crossing&&!p.fall);
   if(pedestrian&&!blocked)continue;
   // Fast-track physical faults. Ordinary light queues keep the original observation period.
   const minimum=trRepair(q.cause)?cfg.confirmFault:blocked?cfg.confirmBlock:q.count>=3?cfg.confirmYoung:cfg.confirmPair;
   if(age<minimum||(!trRepair(q.cause)&&greenAge<cfg.confirmGreen))continue;
   // Red phases, routine stops, and emergency preemption alone never trigger dispatch.
   const incident={...q,id:++this.serial,created:t,lastSeen:t,clearFor:0,messages:new Map(),severity:1,
    state:TRS.DETECTING_CONGESTION,assist:[],resolved:false,investigated:false};
   incident.progress=new Map();
   for(const v of incident.members)incident.progress.set(v,this.startingPoint(v));
   this.rememberBlockers(incident,q.approaches);
   incident.severity=this.severity(incident,t);
   this.incidents.set(k,incident);this.stats.confirmed++;
   this.notice(g,incident,'Traffic congestion detected');
  }
  this.waiting=pending;
  for(const q of this.incidents.values()){
   if(q.resolved)continue;
   // Refresh the actual cause on each inspection; do not clear just because
   // the original front car changed, or because a police phase turned red.
   if(q.count&&t-q.lastSeen>cfg.scanInterval*1.5){q.count=0;q.axes=[0,0]}
   q.severity=this.severity(q,t);
   if(!q.investigated){
    if(q.count)q.cause=this.classify(g,q);
    continue;
   }
   this.diagnose(g,q);
   q.unfinished=this.checkProgress(g,q);
   if(q.blocker===g&&!q.count&&!q.unfinished)q.bypassCompleted=true;
   q.unresolved=this.signalFaults.has(q.key)||trDisabled(q.blocker)||
     q.blocker?.roadBarrier&&this.barriers.includes(q.blocker)||
     q.blocker===g&&q.cause==='player'&&!q.bypassCompleted&&g.speed<1&&trNear(g,q.site,60);
   q.stuckBox=q.node&&this.life.cars.some(v=>v.speed<.7&&!trNormalStop(v)&&trNear(v,q.node,11));
   const emergency=this.life.priority.has(q.key)||this.life.rescues.some(a=>trNear(a,q.site,36));
   const clear=!q.count&&!q.unresolved&&!q.unfinished&&!q.stuckBox&&!emergency&&!q.lead?.passing.size&&!q.junctionMove&&!q.merging?.size;
   if(clear){
    // Measure elapsed simulation time from the first clean observation.
    q.clearSince??=t;
    q.clearFor=t-q.clearSince;
    if(q.clearFor+1e-6>=cfg.clearStable){
     // Hold all-red for the normal safe handoff, then release signal ownership.
     const lead=q.lead;
     if(lead?.light&&lead.light.axis!==null){lead.switchTo(g,null);q.handoffAt=lead.light.greenAt+1}
     if(lead?.light?.axis===null&&!q.handoffAt)q.handoffAt=lead.light.greenAt+1;
     if(!lead?.light||q.handoffAt&&t>=q.handoffAt){
      q.resolved=true;q.state=TRS.INCIDENT_RESOLVED;q.resolvedAt=t;
      for(const v of this.life.cars)if(v.policeDiversion?.key===q.key)delete v.policeDiversion;
      this.stats.resolved++;this.cleared.push({x:q.site.x,z:q.site.z,until:t+45});
      if(lead)lead.light=null;this.notice(g,q,'Traffic restored to normal');
     }
    }
   }else{q.clearSince=null;q.clearFor=0;q.handoffAt=0}
   if(!q.resolved&&q.clearFor>=3)this.notice(g,q,'Traffic flow improving');
   if(!q.resolved&&g.trip?.alternative&&trNear(g,q.site,105))this.notice(g,q,'GPS · Amber dashes show an alternate route');
  }
 }
 rememberBlockers(q,approaches){
  // Remember each driver's own obstruction through red lights, changes of
  // lead vehicle and queues from other directions sharing the same junction.
  for(const arm of approaches){
   const b=arm.blocker;
   if(!b||arm.cause!=='player'&&arm.cause!=='parking')continue;
   for(const [v,a] of q.progress){
    if(a.axis!==arm.axis||a.sign!==arm.sign||v.arc||v.loop)continue;
    const r=relativeTo(v,b.x,b.z);
    if(r.front>0&&Math.abs(r.right)<2.7)a.pass={x:b.x,z:b.z,target:b};
   }
  }
 }
 startingPoint(v){
  return {x:v.x,z:v.z,axis:v.axis,sign:v.sign,turns:v.turns||0};
 }
 checkProgress(g,q){
  // Count real longitudinal progress. A sideways winch, signal change, a
  // different queue leader or missing a scan cannot release an incident.
  for(const [v,a] of q.progress){
   if(v.flagged||!this.life.cars.includes(v)){q.progress.delete(v);continue}
   if(trDisabled(v)||v.policeOffset||Math.abs(v.pull||0)>.25&&!trNormalStop(v))continue;
   const forward=(a.axis?v.x-a.x:v.z-a.z)*a.sign;
   const moved=forward>10||((v.turns||0)!==a.turns||v.loop||v.axis!==a.axis)&&trDistance(v,a)>10;
   const blocker=q.blocker;
   if(!moved&&trDistance(v,a)<90)continue;
   if(a.pass&&trNear(a.pass,a.pass.target,2.8)&&trNear(v,a.pass,85)&&
     a.axis===v.axis&&a.sign===v.sign&&relativeTo(v,a.pass.x,a.pass.z).front>=-5.4)continue;
   if(blocker&&blocker!==v&&(blocker===g||q.cause==='parking')&&trNear(v,blocker,32)&&
     a.axis===v.axis&&a.sign===v.sign&&relativeTo(v,blocker.x,blocker.z).front>=-5.4)continue;
   if(v.speed<.7&&trNear(v,q.site,26)&&!trNormalStop(v)){
    const signal=Signals.approach(v.x,v.z,v.axis,v.sign,g.t,this.life);
    if(!signal||signal.color==='green')continue;
   }
   q.progress.delete(v);
  }
  return q.progress.size>0;
 }
 diagnose(g,q){
  const old=q.blocker;
  // Complete one job before assigning the same crew to another arm.
  if(old?.roadBarrier&&this.barriers.includes(old))return;
  if(old&&trDisabled(old)&&this.life.cars.includes(old)&&!old.flagged)return;
  if(q.cause==='signal'&&this.signalFaults.has(q.key))return;
  const next=this.classify(g,q);
  if(!q.count&&old===g&&g.speed<1&&trNear(g,q.site,60)&&!q.bypassCompleted&&!trRepair(next)){q.blocker=g;q.cause='player';return}
  if(q.count||trRepair(next))q.cause=next;
  else q.blocker=null;
  if(q.blocker&&old!==q.blocker)q.bypassCompleted=false;
  // Geometric contacts also need a repair order, even when a scripted
  // mechanical fault was never set. Never take over a player or hailed car.
  const hit=q.blocker;
  if(q.investigated&&q.cause==='accident'&&hit&&hit!==g&&!hit.flagged&&!trDisabled(hit)&&
     this.life.cars.includes(hit)&&hit.speed<.5){
   hit.trafficFault='accident';hit.activitySignal=0;
  }
  if(q.workTarget!==q.blocker&&q.cause!=='signal'){
   q.workTarget=q.blocker;q.work=0;q.winchAttempted=false;q.winchTime=0;q.winchOffset=0;
  }
 }
 entryGap(g,v,signal){
  if(signal.color!=='green'||v.arc||v.loop||v.highway||v.policeOffset||v.junctionOffset)return Infinity;
  const q=this.incidents.get(Signals.key(signal.x,signal.z));
  if(!q?.investigated||q.resolved||!q.lead?.light||q.handoffAt||q.clearSince!=null||signal.distance>15)return Infinity;
  const support=q.assist.find(c=>c.role==='support'&&c.unit?.phase==='directing'&&c.unit.investigated&&
   (c.unit.controlAxis??1-q.axis)===v.axis)?.unit;
  // A second officer meters the next platoon, without ever taking over
  // the lead's traffic light or granting permission against a red phase.
  if(support&&q.severity>=3&&!q.junctionMove&&!this.life.priority.has(q.key)){
   if(support.holdUntil>g.t&&support.lastReleased!==v)return Math.max(0,signal.distance-1);
   if(signal.distance<5&&v.speed>1&&support.lastReleased!==v){
    support.lastReleased=v;
    support.released=(support.released||0)+1;
    if(support.released>=4){
     support.released=0;support.holdUntil=g.t+1.4;
    }
   }
  }
  const dir=trafficTurn(v,signal.distance+6)?.dir||0;
  const exitBlocked=turn=>{
  const axis=turn?1-v.axis:v.axis;
  const sign=turn?turn*v.sign*(v.axis?-1:1):v.sign;
  const occupied=o=>{
   if(v===o||o.speed>1||separated(v,o))return false;
   const dx=o.x-signal.x,dz=o.z-signal.z,along=(axis?dx:dz)*sign;
   return along>10&&along<21&&Math.abs((axis?-dz:dx)*sign-3.6)<2.65;
  };
  return this.life.cars.some(occupied)||this.barriers.some(occupied)||this.life.parked.some(occupied)||occupied(g);
  };
  // Hold only inbound vehicles. Anything already in the junction can leave.
  if(exitBlocked(dir)){
   if(!v.service&&v.speed<.5&&signal.distance<9){
    for(const alt of [0,1,-1]){
     if(alt===dir||exitBlocked(alt))continue;
     const step=alt?1-v.axis:v.axis,sign=alt?alt*v.sign*(v.axis?-1:1):v.sign;
     const x=signal.x+(step?84*sign:0),z=signal.z+(step?0:84*sign);
     if(!Signals.valid(x,z)||this.incidents.has(Signals.key(x,z)))continue;
     v.policeDiversion={x:signal.x,z:signal.z,dir:alt,key:q.key};
     q.diversion={x,z};this.notice(g,q,'Traffic diversion established · Alternate road available');
     // Apply the new route after the next forecast pass.
     return 0;
    }
   }
   const approaching=q.blocker&&(q.blocker===g||q.cause==='parking')&&trNear(q.blocker,v,15);
   if(!approaching)return Math.max(0,signal.distance-1);
  }
  return Infinity;
 }
 dispatch(g,q,role='lead'){
  const target=q.cause==='signal'?q.site:q.blocker||q.head||q.site;
  const free=this.patrols.filter(p=>!p.assigned).sort((a,b)=>trDistance(a.officer,target)-trDistance(b.officer,target));
  const fleet=typeof FleetCrew==='function';
  // Nearby roadside staff can handle minor faults on foot. Keep tow crews for crashes and long queues.
  const local=role==='recovery'&&free.length&&!q.highway&&q.count<5&&q.cause!=='accident'&&trNear(free[0].officer,target,75);
  const c=(fleet&&!local&&FleetCrew.dispatch(this,g,q,role,free))||new IncidentCrew(this,q,role);
  let started=!!c.unit;
  if(!fleet&&trDistance(q.site,g)>225&&this.crews.filter(c=>c.unit?.vehicle!==false).length<this.config.maxVehicleCrews)
   started=c.start(g,null);
  if(!started&&free.length)started=c.start(g,free[0]);
  if(!started)return null;
  if(!fleet&&role==='recovery'&&c.unit.towTruck)this.notice(g,q,'Recovery vehicle dispatched');
  this.crews.push(c);this.refresh();return c;
 }
 request(g,q){
  if(q.resolved||q.assistanceRequested)return;
  q.assistanceRequested=true;q.radioUntil=g.t+1.2;q.assistAt=g.t+1.5;
  this.stats.assistance++;this.notice(g,q,'Officer requesting departmental assistance');
  if(trNear(g,q.site,65)&&g.t-this.lastRadio>5){this.lastRadio=g.t;g.emit?.('traffic-radio')}
 }
 repair(g,q,c,dt){
  const u=c.unit,o=u.officer;
  o.repairing=false;o.kneel=0;u.winchTarget=null;
  if(!q.investigated||!o||q.resolved)return;
  if(q.cause==='signal'&&this.signalFaults.has(q.key)){
   if(trDistance(o,q.node)>21){this.relocate(g,c);return}
   o.repairing=true;
   q.work=(q.work||0)+dt;
   if(q.work>=4){this.signalFaults.delete(q.key);q.work=0;this.stats.repairs++;this.notice(g,q,'Signal maintenance completed')}
   return;
  }
  const v=q.blocker;
  if(v?.roadBarrier&&this.barriers.includes(v)){
   if(trDistance(o,v)>11){this.relocate(g,c);return}
   o.repairing=true;o.kneel=.35;
   v.progress=Math.min(1,v.progress+dt/4);
   if(v.progress>=1){
    this.barriers.splice(this.barriers.indexOf(v),1);q.blocker=null;q.work=0;
    this.stats.repairs++;this.notice(g,q,'Road crew cleared the lane');this.diagnose(g,q);
   }
   return;
  }
  if(v&&v!==g&&trDisabled(v)&&!v.flagged&&this.life.cars.includes(v)){
   if(trDistance(o,v)>12){this.relocate(g,c);return}
   o.repairing=true;o.kneel=.35;
   if(c.unit.towTruck&&!v.arc&&!v.loop&&!v.highway&&!v.service&&trDistance(c.unit,v)<27){
    if(!q.winchAttempted){
     q.winchAttempted=true;
     const side=relativeTo(v,c.unit.x,c.unit.z).right>0?1:-1;
     for(const offset of [side*6.2,-side*6.2]){
      const dst=localPoint(v,offset,0);
      if(District.solid(dst.x,dst.z,1.45)||insideVehicle(g,dst.x,dst.z,1.65,g.lower)||
       this.occupied(dst.x,dst.z,1.45,false)||this.life.parked.some(o=>insideVehicle(o,dst.x,dst.z,1.5))||
       this.life.cars.some(o=>o!==v&&insideVehicle(o,dst.x,dst.z,1.5)))continue;
      q.winchOffset=offset;v.policeOffset=offset;this.notice(g,q,'Recovery truck winching disabled vehicle to shoulder');break;
     }
    }
    if(q.winchOffset&&Math.abs((v.pull||0)-q.winchOffset)>.3){
     // The existing checked lateral motion applies the winch increment;
     // a blocked shoulder causes a safe fallback to roadside repair.
     u.winchTarget=v;
     q.winchTime=(q.winchTime||0)+dt;
     if(q.winchTime<6)return;
     u.winchTarget=null;q.winchOffset=0;v.policeOffset=0;
    }
   }
   q.work=(q.work||0)+dt;
   if(q.work>=5){
    delete v.trafficFault;v.restart=1;v.activitySignal=0;q.work=0;
    // Drop the old obstacle immediately. The next pass can run between
    // scans and must never direct a follower around a just-repaired car.
    q.blocker=null;q.cause='lane';q.workTarget=null;
    // Let a contact pair physically separate before another survey.
    if(!v.arc&&!v.loop)v.recoveredUntil=g.t+10;
    if(q.winchOffset){
     // Keep the repaired driver on the shoulder until there is a full gap.
     // Rejoining between moving bumpers can otherwise lock the entire queue.
     (q.merging??=new Set()).add(v);
     v.policeCapUntil=g.t+.3;v.policeCap=0;
     q.winchOffset=0;
    }
    c.unit.officer.kneel=0;this.stats.repairs++;this.notice(g,q,'Roadside repair complete · Vehicle can move');
   }
  }
 }
 rejoin(g,q){
  for(const v of q.merging){
   if(!this.life.cars.includes(v)||v.flagged||!v.pull){v.policeOffset=0;delete v.controlledMerge;q.merging.delete(v);continue}
   v.controlledMerge=q.id;
   const origin={x:v.x-v.shiftX,z:v.z-v.shiftZ,yaw:v.yaw};
   let busy=false;
   for(const other of this.life.cars){
    if(v===other||!trNear(other,origin,30)||separated(v,other))continue;
    const {right,front}=relativeTo(origin,other.x,other.z);
    if(Math.abs(right)>2.9)continue;
    const reserve=(other.bodyType==='bus'?3.7:other.bodyType==='van'?2.6:2.05)+(v.bodyType==='bus'?3.7:v.bodyType==='van'?2.6:2.05)+.65;
    if(Math.abs(front)<reserve){busy=true;continue}
    if(front<0&&v.axis===other.axis&&v.sign===other.sign){
     other.policeCapUntil=g.t+.25;
     other.policeCap=Math.max(0,(-front-reserve)*.6-1);
     if(other.speed>2&&-front<other.speed*1.1+reserve)busy=true;
    }
   }
   v.policeCapUntil=g.t+.25;v.policeCap=0;
   if(!busy)v.policeOffset=0;
   v.recoveredUntil=g.t+8;
  }
 }
 relocate(g,c){
  if(g.t<c.nextInspect)return;
  c.nextInspect=g.t+2;
  const u=c.unit;
  u.failedPost=u.post;
  if(c.setPost(g)){
   u.officer.idle=false;u.bestLeft=null;u.investigated=false;u.investigationStart=0;
   c.phase('walk');
  }
 }
 divert(q,g){
  if(!q.node||q.severity<3||q.resolved||g.t<(q.nextDiversion||0))return;
  q.nextDiversion=g.t+3;
  const n=q.node,up={x:n.x-(q.axis?q.sign*84:0),z:n.z-(q.axis?0:q.sign*84)};
  if(!Signals.valid(up.x,up.z)||this.incidents.has(Signals.key(up.x,up.z)))return;
  for(const dir of [-1,1]){
   const alt={x:up.x+(q.axis?0:dir*q.sign*84),z:up.z+(q.axis?-dir*q.sign*84:0)};
   if(!Signals.valid(alt.x,alt.z)||this.incidents.has(Signals.key(alt.x,alt.z)))continue;
   let assigned=0;
   for(const v of this.life.cars){
    if(v.service||v.highway||v.loop||v.arc||v.flagged||v.axis!==q.axis||v.sign!==q.sign)continue;
    const d=(q.axis?up.x-v.x:up.z-v.z)*v.sign;
    if(d>13&&d<39&&Math.abs(q.axis?up.z-v.z:up.x-v.x)<7){
     v.policeDiversion={x:up.x,z:up.z,dir,key:q.key};assigned++;
    }
   }
   if(assigned){q.diversion=alt;this.notice(g,q,'Traffic diversion established · Alternate road available');return}
  }
 }
 priority(a,b){
  // Only break forecast ties when an officer has investigated a stationary
  // conflicted junction. Physical collision, following, signals and pedestrians
  // retain their original checks.
  // A following car never receives precedence over its own leader.
  if(!this.incidents.size)return 0;
  if(a.axis===b.axis&&a.sign===b.sign&&!a.arc&&!b.arc&&!a.loop&&!b.loop){
   const rel=relativeTo(a,b.x,b.z);
   // When the tail of a diversion is still two abreast at a merge,
   // allow the front car to travel clear of the waiting rear bumper.
   if((a.pull&&a.policeOffset===0||b.pull&&b.policeOffset===0)&&
      Math.abs(rel.front)>.1&&Math.abs(rel.front)<8&&Math.abs(rel.right)<4.5&&
      !a.controlledMerge&&!b.controlledMerge&&!a.yielding&&!b.yielding)return Math.sign(-rel.front);
   // A driver held safely on the shoulder must not win a route forecast
   // against the through driver whose departure creates the merge gap.
   if(Math.abs(rel.right)>=2.5&&Math.abs(rel.front)<12){
    if(a.controlledMerge&&!b.controlledMerge&&a.pull)return -1;
    if(b.controlledMerge&&!a.controlledMerge&&b.pull)return 1;
   }
   if(Math.abs(rel.right)<2.5&&Math.abs(rel.front)<7&&(a.recoveredUntil>this.now||b.recoveredUntil>this.now))return Math.sign(-rel.front);
  }
  if(typeof JunctionRecovery==='function')for(const q of this.incidents.values()){
   if(q.investigated&&!q.resolved&&trNear(q.site,a,45)){
    const giveWay=JunctionRecovery.priority(q,a,b);if(giveWay)return giveWay;
   }
  }
  if(a.arc||b.arc||a.loop||b.loop||a.axis===b.axis&&a.sign===b.sign&&Math.abs(relativeTo(a,b.x,b.z).right)<2.5)return 0;
  for(const q of this.incidents.values()){
   if(q.resolved||!q.investigated||!q.node||!['intersection','deadlock','wrongway'].includes(q.cause))continue;
   const v=q.blocker||q.head;
   if(v===a&&trNear(b,q.site,32)&&!trDisabled(a))return 1;
   if(v===b&&trNear(a,q.site,32)&&!trDisabled(b))return -1;
  }
  return 0;
 }
 faultTick(g){
  // Rare real NPC mechanical faults create a stationary vehicle, independent
  // of player behaviour. Do not stop a service vehicle, emergency unit or car
  // inside the intersection, and avoid changing live traffic on initial load.
  if(g.t>=this.nextFault){
   this.nextFault=g.t+this.config.breakdownInterval;
   const eligible=v=>!v.service&&!v.highway&&!v.loop&&!v.arc&&!v.flagged&&!v.change&&!trDisabled(v)&&v.speed>4&&
    trDistance(v,g)>70&&trDistance(v,g)<200&&Math.abs((v.axis?v.x:v.z)-Math.round((v.axis?v.x:v.z)/84)*84)>25;
   // Randomize the affected vehicle only at the existing fault interval.
   const pool=g.settings?.city23?this.life.cars.filter(eligible):null;
   const v=pool?pool[Math.floor(Math.random()*pool.length)]:this.life.cars.find(eligible);
   if(v)v.trafficFault='breakdown';
  }
  const e=g.cityEvent;
  // Road works close one NPC lane only where a real marked site can be
  // placed safely outside the view. Maintenance must reach a queued site.
  if(e?.label==='Road works'&&e.index!==this.lastWorks&&!this.barriers.length){
   this.lastWorks=e.index;
   for(const sign of [1,-1]){
    const b={roadBarrier:true,x:Math.round(e.x/84)*84+3.6*sign,z:e.z,axis:0,sign,
     yaw:sign>0?0:Math.PI,progress:0,placed:g.t};
    if(trNear(b,g,185)||District.solid(b.x,b.z,2)||this.life.cars.some(v=>trNear(b,v,24))||
       this.life.parked.some(v=>trNear(b,v,3.5))||this.occupied(b.x,b.z,3,false))continue;
    this.barriers.push(b);break;
   }
  }
  if(this.barriers.length&&g.t>=this.nextScan){
   this.barriers=this.barriers.filter(b=>g.t-b.placed<50||trNear(b,g,185)||
    this.life.cars.some(v=>trNear(v,b,25))||Array.from(this.incidents.values()).some(q=>!q.resolved&&q.blocker===b));
  }
  if(e?.label==='Power outage'&&e.index!==this.lastFaultEvent){
   this.lastFaultEvent=e.index;
   const node=[...Signals.nodes].sort((a,b)=>trDistance(a,e)-trDistance(b,e))[0];
   if(node)this.signalFaults.set(Signals.key(node.x,node.z),{node,started:g.t});
  }
 }
 tick(g,dt){
  this.now=g.t;this.faultTick(g);this.flushNotices(g);
  if(g.t>=this.nextScan){
   this.nextScan=g.t+this.config.scanInterval;this.sample(g);
   this.cleared=this.cleared.filter(c=>g.t<c.until);
  }
  for(const c of this.crews){
   const q=c.incident;
   // Off-screen dispatch logic still advances; walking replans are throttled.
   c.tick(g,dt);
   if(!c.unit&&c.role==='lead'&&!q.resolved&&q.lead===c){q.lead=null;q.nextRetry=g.t+1}
  }
  for(const q of this.incidents.values())if(q.merging?.size&&!q.resolved)this.rejoin(g,q);
  if(typeof JunctionRecovery==='function')for(const q of this.incidents.values()){
   if(q.investigated&&!q.resolved)JunctionRecovery.tick(this,g,q,dt);
  }
  this.crews=this.crews.filter(c=>c.unit);
  this.refresh();
  if(g.t>=this.nextDispatch){
   this.nextDispatch=g.t+.5;
   const ordered=[...this.incidents.values()].sort((a,b)=>a.created-b.created);
   for(const q of ordered){
    if(q.resolved){
     if(!this.crews.some(c=>c.incident===q)&&this.incidents.get(q.key)===q)this.incidents.delete(q.key);
     continue;
    }
    if(!q.lead&&g.t>=(q.nextRetry||0)){
     q.lead=this.dispatch(g,q);q.state=q.lead?TRS.DISPATCHED:TRS.DETECTING_CONGESTION;q.nextRetry=g.t+2;
    }
    if(q.lead?.unit)q.state=q.lead.state;
    if(q.lead?.unit){
     if(q.investigated){
      this.divert(q,g);
      if(q.cause==='player'&&q.blocker===g&&!q.bypassCompleted&&!q.messages.has('Cause: '+this.causeLabel('player')))this.notice(g,q,'Please move your vehicle when safe');
     }
     const needsRepair=trRepair(q.cause);
     const waiting=(q.count>0||q.unfinished||q.stuckBox||q.unresolved)&&q.clearSince==null;
     const delayed=waiting&&g.t-q.created>=this.config.approachLimit;
     // Send recovery alongside the lead. repair() still requires on-site inspection.
     const knownFault=needsRepair&&(trDisabled(q.blocker)||q.blocker?.roadBarrier||this.signalFaults.has(q.key));
     if(needsRepair&&(q.investigated||delayed||knownFault)||waiting&&(q.severity>=3||
        (!q.investigated?delayed:g.t-q.arrivedAt>=this.config.assistAfter)))this.request(g,q);
     q.assist=q.assist.filter(c=>c.unit&&c.unit.phase!=='return'&&c.unit.phase!=='leaving');
     const needed=q.assistanceRequested&&g.t>=q.assistAt&&(waiting||needsRepair)?
       Math.min(this.config.maxAssistance,q.severity>=3?2:1):0;
     if(needed){
      const repairMissing=needsRepair&&!q.assist.some(c=>c.role==='recovery');
      if(repairMissing&&q.assist.length>=needed){
       // A newly discovered fault takes priority over a duplicate support post.
       const c=q.assist.find(c=>c.role==='support');
       if(c){
        c.role=c.unit.role='recovery';c.unit.investigated=false;c.unit.investigationStart=0;
        c.unit.bestLeft=null;if(c.unit.officer){c.setPost(g);c.phase('walk')}
        this.notice(g,q,'Backup reassigned to roadside assistance');
       }
      }else if(q.assist.length<needed){
       const c=this.dispatch(g,q,repairMissing?'recovery':'support');if(c)q.assist.push(c);
      }
     }
     q.assistanceArrived=q.assist.some(c=>c.unit?.phase==='directing'&&c.unit.investigated);
     if(q.assistanceArrived)this.notice(g,q,'Departmental assistance on site');
    }
   }
  }
 }
}

;
// Resolve a locked junction by giving one checked exit path priority.
// All vehicle motion, indicator changes and collision checks stay in the traffic engine.
'use strict';
class JunctionRecovery {
 static priority(q,a,b){
  const move=q.junctionMove;
  if(!move || move.back || move.correctLane || (a!==move.car && b!==move.car))return 0;
  const pilot=move.car,other=pilot===a?b:a;
  if(!move.hold.has(other)||trDisabled(other)||other.yielding)return 0;
  const pos=relativeTo(pilot,other.x,other.z);
  if(!pilot.arc&&pilot.axis===other.axis&&pilot.sign===other.sign&&pos.front>0&&Math.abs(pos.right)<2.55)return 0;
  return pilot===a?1:-1;
 }
 static cap(v,t,speed){
  v.policeCapUntil=t+.22;v.policeCap=speed;
 }
 static rejoin(g,p,v){
  const center={x:v.x-(v.shiftX||0),z:v.z-(v.shiftZ||0),bodyType:v.bodyType,yaw:v.yaw};
  // Hold the bypass until the original lane is clear of the vehicle's rear.
  const obstacle=b=>{
   if(v===b||!trNear(center,b,9)||separated(v,b))return false;
   const rel=relativeTo(center,b.x,b.z);
   return Math.abs(rel.right)<2.65&&Math.abs(rel.front)<6;
  };
  return !obstacle(g)&&!p.life.cars.some(obstacle)&&!p.life.parked.some(obstacle);
 }
 static stop(q){
  const m=q.junctionMove;
  if(!m)return;
  if(m.car.junctionOffset===q.id){
   m.car.junctionOffset=0;m.car.policeOffset=0;
  }
  q.junctionMove=null;
 }
 static eligible(v){
  return !v.highway&&!v.change&&!v.pull&&!v.policeOffset&&!v.junctionOffset&&
   !trDisabled(v)&&!trNormalStop(v)&&!below(v)&&!Highway.connector(v);
 }
 static clear(g,p,car,at,near){
  if(District.solid(at.x,at.z,1.25)||vehiclesOverlap(at,g)||insideVehicle(at,g.x,g.z,1.2,g.lower))return false;
  if(g.onFoot&&g.walker&&insideVehicle(at,g.walker.x,g.walker.z,.65))return false;
  if(p.occupied(at.x,at.z,1.7,false)||p.life.crossing.some(w=>insideVehicle(at,w.x,w.z,.65)))return false;
  for(const b of near){
   if(b===car||Math.abs(at.x-b.x)>9||Math.abs(at.z-b.z)>9)continue;
   const d=(at.x-b.x)**2+(at.z-b.z)**2;
   if((d<13.08||vehiclesOverlap(at,b))&&
      (d<=(car.x-b.x)**2+(car.z-b.z)**2||!vehiclesOverlap(car,b)))return false;
  }
  return true;
 }
 static path(g,p,v,move,near,lateralOnly=false){
  const base={x:v.x,z:v.z,yaw:v.yaw,axis:v.axis,sign:v.sign,angle:v.angle,arc:v.arc,loop:v.loop,
    route:v.route,turns:v.turns,car:v.car,service:v.service,policeDiversion:v.policeDiversion};
  const at={bodyType:v.bodyType};
  const check=(offset,driving)=>{
   at.x=base.x+Math.cos(base.yaw)*offset;at.z=base.z-Math.sin(base.yaw)*offset;at.yaw=base.yaw;
   if(driving){
    for(const w of near){
     if(v===w||w.axis!==base.axis||w.sign!==base.sign||!trNear(w,at,7))continue;
     const gap=relativeTo(at,w.x,w.z);
     if(gap.front>0&&gap.front<5.85&&Math.abs(gap.right)<2.55)return false;
    }
    const player=relativeTo(at,g.x,g.z);
    if(player.front>0&&player.front<5.55&&Math.abs(player.right)<2.65&&!separated(at,g))return false;
   }
   return this.clear(g,p,v,at,near);
  };
  const steps=Math.ceil(Math.abs(move)/.45);
  for(let i=1;i<=steps;i++)if(!check(move*i/steps))return false;
  if(lateralOnly)return true;
  if(!check(move,true))return false;
  for(let i=0;i<22;i++){
   advanceTraffic(base,.6);
   if(!check(move,true))return false;
  }
  // The chosen lane must have room at the far end to rejoin safely.
  if(move&&g.speed<1){
   const end=relativeTo(at,g.x,g.z);
   if(end.front>0&&end.front<12&&Math.abs(end.right)<2.65&&!separated(at,g))return false;
  }
  return true;
 }
 static tick(p,g,q,dt){
  const l=p.life,t=g.t;
  if(q.resolved||!q.investigated||l.priority.has(q.key)||l.rescues.some(a=>trNear(a,q.site,36))||!q.lead?.unit||q.lead.passing.size){
   this.stop(q);return;
  }
  const m=q.junctionMove;
  if(m){
   const v=m.car;
   // In a fully boxed junction, allow a single stopped NPC to reverse
   // up to 1.6 units. Check each small step against moving obstacles.
   if(m.back){
    for(const car of m.hold)if(!trNormalStop(car))this.cap(car,t,0);
    this.cap(v,t,0);
    const step=Math.min(dt*1.05,m.back);
    const pose={x:v.x,z:v.z,yaw:v.yaw,axis:v.axis,sign:v.sign,route:v.route,car:v.car,bodyType:v.bodyType};
    advanceTraffic(pose,-step);
    if(t>m.deadline||!l.cars.includes(v)||!this.eligible(v)||v.arc||v.loop||v.speed>.05||
       !this.clear(g,p,v,pose,l.cars.concat(l.parked,p.barriers,l.rescues,g.patrol?.units||[]))){
      this.stop(q);return;
    }
    advanceTraffic(v,-step);m.back-=step;v.braking=true;
    if(!m.reversing){m.reversing=true;p.notice(g,q,'Officer directing drivers to make room')}
    if(m.back<.001)this.stop(q);
    return;
   }
   if(m.correctLane&&Math.abs(v.pull-m.offset)<.001){
    // Rebase only once the lateral animation has completed. The car retains
    // its exact world position and continues on the corrected side of the road.
    v.shiftX=v.shiftZ=v.pull=0;
    this.stop(q);q.nextJunction=t+.5;return;
   }
   // Try a different opening when another driver blocked the planned exit.
   if(t>m.deadline&&trDistance(v,m.start)<8){
    q.failedJunction={car:v,offset:m.offset,until:t+11};
   }
   const clear=trDistance(v,m.start)>12.5&&(!m.offset||this.rejoin(g,p,v));
   if(t>m.deadline||trDisabled(v)||trNormalStop(v)||!l.cars.includes(v)||clear){
    this.stop(q);q.nextJunction=t+.5;return;
   }
   if(t>(m.nextHold||0)){
    m.nextHold=t+.5;
    for(const car of l.cars)if(car!==v&&car.speed<1.5&&trNear(v,car,21)&&!trNormalStop(car))m.hold.add(car);
   }
   for(const car of m.hold)if(!trNormalStop(car))this.cap(car,t,0);
   this.cap(v,t,m.correctLane||Math.abs((v.pull||0)-m.offset)>.15?0:3.6);
   return;
  }
  if(t<(q.nextJunction||0)||q.clearFor||!q.count)return;
  q.nextJunction=t+1;
  if((!q.node&&q.cause!=='wrongway')||['breakdown','accident','signal','obstruction'].includes(q.cause))return;
  const center=q.node||q.site;
  const near=l.cars.filter(v=>trNear(v,center,47));
  const stopped=near.filter(v=>v.speed<.35&&this.eligible(v));
  if(!stopped.length)return;
  const obstacles=near.concat(l.parked.filter(v=>trNear(v,center,47)),p.barriers||[],l.rescues,g.patrol?.units||[]);
  // A circular route can cross the same queue twice. At a tangent,
  // guide one stopped driver onto a checked straight exit. Keep its actual
  // position, signal the change and turn the wheels toward the new lane.
  if(q.node&&t-q.created>20&&q.severity>=3&&onLoop(center.x,center.z)){
   for(const v of stopped){
    if(!v.loop||v.speed>.1||v.service||!trNear(v,center,33))continue;
    const yaw=v.axis?v.sign*Math.PI/2:v.sign===1?0:Math.PI;
    if(Math.cos(v.yaw-yaw)<.91)continue;
    const lateral=((v.axis?center.z-v.z:v.x-center.x)*v.sign)-3.6;
    if(Math.abs(lateral)>6.4||Math.abs(lateral)<.05)continue;
    const test={...v,loop:null,yaw};
    if(!this.path(g,p,test,-lateral,obstacles.filter(b=>b!==v)))continue;
    v.loop=null;v.exitYaw=yaw;v.policeOffset=0;
    v.pull=lateral;v.shiftX=v.axis?0:v.sign*lateral;v.shiftZ=v.axis?-v.sign*lateral:0;
    v.recoveredUntil=t+8;v.exitIndicator=-Math.sign(lateral);
    q.diversion={x:center.x+(v.axis?84*v.sign:0),z:center.z+(v.axis?0:84*v.sign)};
    p.notice(g,q,'Officer directing traffic off the roundabout');
    return;
   }
  }
  let car,offset=0,correctLane=false;
  for(const v of stopped){
   if(v.arc||v.loop||!stopped.some(w=>w!==v&&!w.arc&&!w.loop&&w.axis===v.axis&&w.sign!==v.sign&&trNear(v,w,10)&&Math.abs(relativeTo(v,w.x,w.z).right)<2))continue;
   const cross=v.axis?v.z:v.x,right=(cross-Math.round(cross/84)*84)*v.sign*(v.axis?-1:1);
   if(right< -1&&right> -6&&this.path(g,p,v,3.6-right,obstacles,true)){
    car=v;offset=3.6-right;correctLane=true;break;
   }
  }
  // A locked roundabout can have its first conflicting pair just beyond
  // the stop line. Clear the outward driver first, then drain the box.
  // Only use an existing, unobstructed forward path outside the junction.
  if(!car&&q.node&&q.assistanceArrived&&t-q.created>75&&q.stuckBox){
   const edge=stopped.filter(v=>{
    const d=trDistance(v,center);
    return d>14&&d<32&&relativeTo(v,center.x,center.z).front<0&&v.yieldAt<3;
   }).sort((a,b)=>trDistance(b,center)-trDistance(a,center));
   for(const v of edge.slice(0,6)){
    if(q.failedJunction?.car===v&&q.failedJunction.until>t)continue;
    if(this.path(g,p,v,0,obstacles)){car=v;break}
   }
  }
  if(!car&&q.node){
   const box=stopped.filter(v=>trNear(v,center,15)).sort((a,b)=>trDistance(a,center)-trDistance(b,center)).slice(0,8);
   if(!box.length||!box.some(v=>v.arc||v.loop)&&!box.some(v=>box.some(w=>v.axis!==w.axis)))return;
   // Prefer an unobstructed turn. If forecasts form a cycle, inspect a
   // bounded set of temporary offsets on the same road.
   search:for(const side of [0,3.65,-3.65,3,-3,5.7,-5.7]){
    for(const v of box){
     if(v.service&&side)continue;
     if(!v.loop&&!v.arc&&box.some(other=>{
      if(v===other||v.axis!==other.axis||v.sign!==other.sign)return false;
      const r=relativeTo(v,other.x,other.z);
      return r.front>0&&r.front<10&&Math.abs(r.right)<2.5;
     }))continue;
     const failed=q.failedJunction;
     if(failed?.car===v&&failed.offset===side&&failed.until>t)continue;
     if(!this.path(g,p,v,side,obstacles))continue;
     car=v;offset=side;break search;
    }
   }
  }
  if(!car&&q.node&&stopped.length>=4){
   const v=stopped.find(v=>!v.loop&&!v.arc&&!v.service&&v.speed<.01&&trDistance(v,center)>8&&trDistance(v,center)<13&&
      !(v.policeBackoff>t)&&stopped.some(w=>w!==v&&w.axis===v.axis&&w.sign===v.sign&&trNear(w,v,8)&&relativeTo(v,w.x,w.z).front>0));
   if(v){
    v.policeBackoff=t+20;
    const hold=new Set(stopped.filter(w=>w!==v&&trNear(v,w,25)));
    q.junctionMove={car:v,hold,back:1.6,deadline:t+2.5};
   }
  }
  if(!car)return;
  const hold=new Set(stopped.filter(v=>v!==car&&trNear(car,v,23)));
  q.junctionMove={car,start:{x:car.x,z:car.z},hold,offset,correctLane,deadline:t+(offset?12:8)};
  if(offset){car.policeOffset=offset;car.junctionOffset=q.id}
  for(const v of hold)this.cap(v,t,0);
  this.cap(car,t,offset?0:3.6);
  p.notice(g,q,correctLane?'Officer guiding driver back into lane':'Officer directing vehicles through junction');
 }
}

;
/* Escape City Drift 2.4.5 • Roadside response units.
 * Vehicles follow the outer edge of an existing street, with a
 * separate stopping bay. Only enter or retire beyond the camera envelope.
 */
'use strict';
class FleetCrew extends IncidentCrew{
 static horizon(g){
  const w=globalThis.innerWidth||1280,h=globalThis.innerHeight||720;
  const scale=100/(g.world?.zoom||100);
  return Math.max(180,Math.hypot(w,h)/Math.max(1,Math.min(w,h))*49*scale+23);
 }
 static dispatch(manager,g,q,role,free){
  if(manager.crews.filter(c=>c.unit?.vehicle!==false).length>=manager.config.maxVehicleCrews)return null;
  const far=trDistance(q.site,g)>225;
  const foot=free.length?trDistance(free[0].officer,q.cause==='signal'?q.site:q.blocker||q.head||q.site):Infinity;
  // Keep short assignments on foot. Reserve trucks for crashes, longer
  // queues and off-screen highway work. The operator still walks to inspect.
  if(role==='lead'&&foot<75||role==='support'&&foot<51&&q.severity<3)return null;
  if(g.t<(q.fleetRetry?.[role]||0))return null;
  const type=role==='recovery'?
   (q.cause==='signal'||q.cause==='obstruction'?'maintenance':
     q.cause==='accident'||q.count>=5||far?'tow':'roadside'):
   role==='support'||q.severity<3&&!far?'motorcycle':'patrol';
  const c=new FleetCrew(manager,q,role);
  if(!c.plan(g,type))return null;
  c.notice(g,({motorcycle:'Traffic motorcycle dispatched',patrol:'Traffic police car dispatched',
   tow:'Tow truck dispatched',maintenance:'Maintenance van dispatched',roadside:'Roadside assistance dispatched'})[type]);
  c.state=TRS.TRAVELLING_TO_INCIDENT;return c;
 }
 target(){
  const q=this.incident;
  return q.cause==='signal'&&q.node?q.node:(q.blocker||q.head||q.site);
 }
 // Use the full oriented footprint, including long van ends, when checking
 // moving vehicles, signal approaches, crossing pedestrians and buildings.
 open(g,x,z,yaw){
  const u=this.unit,l=this.life,v={x,z,yaw,lower:false,bodyType:u.bodyType};
  if(District.solid(x,z,1.25)||vehiclesOverlap(v,g))return false;
  const hit=b=>Math.abs(b.x-x)<8&&Math.abs(b.z-z)<8&&vehiclesOverlap(v,b);
  if(l.parked.some(hit)||l.cars.some(hit)||l.rescues.some(hit)||(g.patrol?.units||[]).some(hit))return false;
  const foot=p=>insideVehicle(v,p.x,p.z,.58);
  if(g.onFoot&&g.walker&&foot(g.walker)||l.people.some(p=>!p.hidden&&foot(p)))return false;
  if(this.manager.barriers.some(hit))return false;
  return !this.manager.units.some(b=>b!==u&&(b.vehicle!==false&&hit(b)||b.officer&&foot(b.officer)));
 }
 // Signed street coordinates avoid corner-cutting across buildings. Try both
 // approaches and a perpendicular access road at junctions if necessary.
 point(s,r){
  const {road,dir,mid}=this.unit;
  return road?{x:dir*s,z:mid-dir*r}:{x:mid+dir*r,z:dir*s};
 }
 plan(g,type){
  const q=this.incident,t=this.target(),horizon=FleetCrew.horizon(g);
  const service=this.role==='recovery',highway=q.highway;
  this.unit={...q,role:this.role,vehicle:true,visible:true,investigated:false,fleetType:type,
   bodyType:service?'van':'car',towTruck:type==='tow',car:service?8:4,lower:false,
   speed:0,flash:0,pulse:false,phase:'arriving',officer:null,greenAxis:null,age:0,elapsed:0,clearFor:0,blockedFor:0};
  const u=this.unit;
  for(const road of q.node?[q.axis,1-q.axis]:[q.axis]){
   if(road!==q.axis&&trDistance(t,q.node)>38)continue;
   const mid=road===q.axis?(highway?highway.mid:q.line):(road?q.node.z:q.node.x);
   const along=road?t.x:t.z,opposite=!!q.alternateApproach;
   // The normal shoulder has clearance to the moving lane at 3.6 m
   // and the parked lane at 9 m. Stay outside the central divider.
   const narrow=!road&&t.z>346&&t.z<505;
   const track=highway?15.72:6.38,bay=highway?15.72:narrow?7.65:8.85;
   for(const sign of highway?[q.sign]:opposite?[-q.sign,q.sign]:[q.sign,-q.sign]){
    const yaw=road?sign*Math.PI/2:sign>0?0:Math.PI;
    Object.assign(u,{road,dir:sign,mid,yaw,track,bay});
    const at=along*sign;
    // Never park within a junction, across a crossing or inside the queue.
    for(const lead of [7,12,18,23,-7,-13,-20,31]){
     const stop=at-lead,p=this.point(stop,bay);
     const gap=Math.abs(stop-Math.round(stop/84)*84);
     if(!highway&&gap<19||highway&&Math.abs(stop)>307||trDistance(t,p)>37)continue;
     if(!this.open(g,p.x,p.z,yaw)||this.manager.units.some(v=>v.vehicle!==false&&trNear(p,v.stop||v,8)))continue;
     const startAt=stop-26;
     let origin=null;
     for(let s=startAt;s>stop-450;s-=6){
      const a=this.point(s,track);
      if(District.solid(a.x,a.z,1.25)||highway&&Math.abs(s)>306)break;
      if(trDistance(a,g)<horizon||Math.abs(s-Math.round(s/84)*84)<18)continue;
      if(this.open(g,a.x,a.z,yaw)){origin={...a,s};break}
     }
     if(!origin)continue;
     Object.assign(u,origin,{r:track,end:stop,stop:p,heading:yaw,origin:origin.s});
     return true;
    }
   }
  }
  this.unit=null;return false;
 }
 leave(g,retry=false){
  const u=this.unit,q=this.incident;
  this.phase('leaving');this.light=null;u.doorOpen=0;u.officer=null;u.greenAxis=null;
  u.reverse=false;u.blockedFor=0;u.avoidTo=0;u.passEnd=null;
  // Back out on the arrival shoulder if the road terminates in camera.
  const destination=this.point(u.s+FleetCrew.horizon(g)+trDistance(g,u)+12,u.track);
  if(District.solid(destination.x,destination.z,1.25))u.reverse=true;
  if(retry&&!q.resolved){
   q.alternateApproach=!q.alternateApproach;
   (q.fleetRetry??={})[this.role]=g.t+25;
   if(this.role==='lead'&&q.lead===this){q.lead=null;q.nextRetry=g.t+.5}
   q.assist=q.assist.filter(c=>c!==this);
  }
 }
 finish(g){
  const u=this.unit;if(!u||u.phase==='return'||u.phase==='leaving')return;
  this.light=null;u.greenAxis=null;
  for(const v of this.passing.keys())v.policeOffset=0;
  this.passing.clear();
  if(!u.officer){this.leave(g);return}
  u.guideSide=0;u.winchTarget=null;u.bestLeft=null;
  Object.assign(u.officer,{radio:false,directing:false,go:false,kneel:0,route:[],plan:0,idle:false,
   repairing:false,inspecting:false,guideSide:0});
  this.phase('return');
 }
 deployOfficer(g,u){
  if(!super.deployOfficer(g,u))return false;
  u.bestLeft=null;u.officer.idle=false;
  // Choose a safe door facing the work area before the officer first
  // appears. A second truck can otherwise trap them between parked units.
  const other=localPoint(u,-u.doorSide*1.48,.65);
  if(this.footClear(g,u,other.x,other.z)&&this.footPath(g,u,other,u.post)&&
     (!this.footPath(g,u,u.door,u.post)||trDistance(u.post,other)<trDistance(u.post,u.door))){
   Object.assign(u.officer,other);u.door=other;u.doorOpen=u.doorSide=-u.doorSide;
  }
  return true;
 }
 // Scan ahead only a few times a second. Use a parallel paved strip
 // when a parked object blocks the shoulder. Recheck each actual step.
 bypass(g,direction){
  const u=this.unit;
  if(u.highway)return;
  if(u.passEnd!=null){
   if((u.passEnd-u.s)*direction>0)return;
   u.passEnd=null;
  }
  if(g.t<(u.probeAt||0))return;
  u.probeAt=g.t+.32;
  const ahead=b=>{
   const d=((u.road?b.x:b.z)*u.dir-u.s)*direction;
   if(d<6||d>26)return false;
   const across=(u.road?u.mid-b.z:b.x-u.mid)*u.dir;
   return Math.abs(across-u.track)<2.5;
  };
  const b=(!g.speed&&ahead(g)?g:null)||this.life.parked.find(ahead)||this.manager.barriers.find(ahead);
  if(!b)return;
  const s=(u.road?b.x:b.z)*u.dir;
  for(const r of [9.45,3.55]){
   let safe=true;
   for(let k=-6;k<=6;k+=3){
    const a=this.point(s+k,r);
    if(!this.open(g,a.x,a.z,u.heading)){safe=false;break}
   }
   if(safe){
    u.siding=r;u.passEnd=s+direction*6.25;
    u.detours=(u.detours||0)+1;return;
   }
  }
 }
 drive(g,dt){
  const u=this.unit,arriving=u.phase==='arriving',direction=u.reverse?-1:1;
  if(!arriving&&trDistance(g,u)>FleetCrew.horizon(g)&&u.elapsed>.5){this.unit=null;return}
  const remaining=arriving?u.end-u.s:Infinity;
  if(arriving&&remaining<.01){
   u.speed=0;
   if(this.deployOfficer(g,u))return;
   if((u.blockedFor+=dt)>4)this.leave(g,true);
   return;
  }
  // Yield before the stop line. A driver already inside the junction
  // continues to its clear side using the per-step collision checks.
  const signal=!u.highway&&Signals.approach(u.x,u.z,u.road,u.dir*direction,g.t,this.life);
  const stop=signal&&signal.color!=='green'?Math.max(0,signal.distance-1):Infinity;
  const aim=Math.min(remaining,stop);
  const limit=Math.min(u.reverse?7:14.35,Math.sqrt(11*aim));
  const delta=Math.min(aim,dt*Math.min(limit,u.speed+dt*4));
  if(delta<.00001&&stop<.01){
   u.speed=0;u.signalWait=(u.signalWait||0)+dt;
   if(u.signalWait>21){
    u.signalWait=0;
    if(!arriving){u.reverse=!u.reverse;u.passEnd=null}
    else if(remaining>20||!this.deployOfficer(g,u))this.leave(g,true);
   }
   return;
  }
  u.signalWait=0;
  this.bypass(g,direction);
  const s=u.s+delta*direction;
  const rGoal=arriving&&remaining<11?u.bay:u.passEnd!=null||u.avoidTo>g.t?u.siding:u.track;
  const r=u.r+Math.max(-delta*.30,Math.min(delta*.30,rGoal-u.r));
  const a=this.point(s,r),yaw=turnToward(u.yaw,u.heading+Math.atan2(r-u.r,Math.max(.0001,delta))*direction,dt*1.4);
  if(this.open(g,a.x,a.z,yaw)){
   u.x=a.x;u.z=a.z;u.s=s;u.r=r;u.yaw=yaw;u.speed=delta/dt;u.blockedFor=0;
  }else{
   u.speed=0;u.blockedFor+=dt;
   if(u.blockedFor>2&&arriving&&remaining<22&&Math.abs(u.s-Math.round(u.s/84)*84)>18&&this.deployOfficer(g,u))return;
   if(u.blockedFor>4&&g.t>=(u.nextCheck||0)){
    u.nextCheck=g.t+2;
    if(arriving&&u.blockedFor>8){this.leave(g,true);return}
    if(!arriving&&u.blockedFor>7){u.reverse=!u.reverse;u.passEnd=null;u.blockedFor=0;return}
    // A changing shoulder can become occupied between dispatch and arrival.
    // Slide across only via checked incremental movement.
    const next=this.point(u.s+direction*3,u.bay);
    if(this.open(g,next.x,next.z,u.heading)){u.siding=u.bay;u.avoidTo=g.t+3}
   }
  }
 }
 tick(g,dt){
  const u=this.unit;if(!u)return;
  const q=this.incident;
  if(q.resolved)this.finish(g);
  if(u.phase==='directing'){super.tick(g,dt);return}
  u.age+=dt;u.elapsed+=dt;beacons(u,u.age);
  if(u.phase==='arriving'||u.phase==='leaving'){
   this.drive(g,dt);return;
  }
  const back=u.phase==='return',o=u.officer,goal=back?u.door:u.post;
  if(u.elapsed>.65)u.doorOpen=0;
  o.radio=!back&&this.role==='lead'&&g.t<(q.radioUntil||0);
  o.idle=false;o.directing=false;o.repairing=false;o.inspecting=false;o.kneel=0;u.winchTarget=null;
  const left=trDistance(o,goal);
  if(u.bestLeft==null||left<u.bestLeft-.5){u.bestLeft=left;u.progressAt=g.t}
  if(this.walkOfficer(g,u,goal,dt)){
   if(back){this.leave(g,u.retryDispatch);return}
   this.phase('directing');u.nextPass=0;u.bestLeft=null;return;
  }
  if(g.t-u.progressAt>this.manager.config.stalledFor){
   o.route=[];o.plan=0;u.bestLeft=null;
   if(back){
    if(trDistance(o,u)<3.6){
     const side=relativeTo(u,o.x,o.z).right<0?-1:1;
     const door=localPoint(u,side*1.55,0);
     if(this.footClear(g,u,door.x,door.z)&&this.footPath(g,u,o,door)){u.door=door;return}
    }
    for(const side of [u.doorSide,-u.doorSide]){
     const door=localPoint(u,side*1.48,.65);
     if(this.footClear(g,u,door.x,door.z)){u.door=door;break}
    }
   }else if((u.retries=(u.retries||0)+1)<=2){
    u.failedPost=goal;this.setPost(g);
   }else{
    u.retryDispatch=true;this.finish(g);
   }
  }
 }
}
