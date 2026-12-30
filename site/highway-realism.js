/* Escape City Drift — isolated Highway Realism preview.
 * Loaded after highway-police-stop.js, which retains the original police chase.
 * Additive only: no changes to vehicle movement, toll gate ownership/payment,
 * existing police dispatch, HUD layout, renderer quality, or saved profiles.
 */
'use strict';
(()=>{
  if(typeof Cruise==='undefined'||typeof TollArm==='undefined'||
     typeof Highway==='undefined'||typeof CityDetails==='undefined'||
     typeof Patrol==='undefined')return;
  if(globalThis.HighwayRealism)return;

  const CHECK_SECONDS=4.5;
  const EXIT_APPROACH_MIN=335, EXIT_APPROACH_MAX=372;
  const STOP_ZONE_MIN=335, STOP_ZONE_MAX=351;
  const sessions=new WeakMap();
  const labelFor=gate=>(gate.side<0?'WEST':'EAST')+'-'+gate.z;

  // Use the game's EXISTING sign geometry and materials; no new shaders,
  // texture loads, collision bodies, UI controls or large meshes.
  for(const side of [-1,1]){
    for(const [z,name] of [[-252,'SOUTH EXIT'],[0,'CITY EXIT'],[252,'NORTH EXIT']]){
      const id='highway-exit-'+side+'-'+z;
      if(!CityDetails.signs.some(p=>p.highwayRealism===id))
        CityDetails.signs.push({x:side*421,z:z-27,text:name,toward:side>0?3:1,highwayRealism:id});
    }
    for(const z of [-170,170]){
      const id='highway-limit-'+side+'-'+z;
      if(!CityDetails.signs.some(p=>p.highwayRealism===id))
        CityDetails.signs.push({x:side*421,z,text:'120 KM/H',toward:side>0?3:1,highwayRealism:id});
    }
    const id='highway-help-'+side;
    if(!CityDetails.signs.some(p=>p.highwayRealism===id))
      CityDetails.signs.push({x:side*421,z:285,text:'HELP 130',toward:side>0?3:1,highwayRealism:id});
  }

  // These are distinct motorway-post officers, attached to EXIT lanes only.
  // City TrafficResponse and city intersection crews are not reused here.
  const originalTollUpdate=TollArm.prototype.update;
  TollArm.prototype.update=function(g,cars,dt){
    if(!this.entry){
      // Render only the nearby exit officer; distant NPCs cost GPU time
      // and can trigger adaptive downscaling on lower-end Android devices.
      const near=!!(g?.roam&&g.seated&&Number.isFinite(g.x)&&Number.isFinite(g.z)&&
        Math.abs(g.x-this.x)<82&&Math.abs(g.z-this.z)<27);
      if(near&&!this.officer){
        this.officer={x:this.side*344,z:this.z+this.side*9.15,
          yaw:-this.side*Math.PI/2,tint:6,traffic:true,idle:true,
          stride:0,go:false,inspecting:false,scan:false,department:'highway'};
      }else if(!near&&this.officer)this.officer=null;
    }
    return originalTollUpdate.call(this,g,cars,dt);
  };
  const originalTollWalk=TollArm.prototype.walk;
  TollArm.prototype.walk=function(g,dt){
    if(this.entry)return originalTollWalk.call(this,g,dt);
    // Keep the exit officer at the shoulder, not in the driveable lane.
    const p=this.officer;
    if(!p)return;
    p.x=this.side*344;
    p.z=this.z+this.side*9.15;
    p.idle=!p.inspecting;
    const target=g&&this.aligned(g)&&Math.abs(this.x-g.x)<35?g:null;
    p.yaw=target?Math.atan2(target.x-p.x,target.z-p.z):-this.side*Math.PI/2;
    p.readFrame=p.scan?Math.round(4+4*Math.sin((g?.t||0)*5)):4;
  };

  // The existing pursuit car still handles speeding; a department marker keeps
  // its highway jurisdiction distinct from city red-light/accident incidents.
  // The mark is metadata only, so the saved state and pursuit physics are intact.
  const originalBegin=Patrol.prototype.beginPursuit;
  Patrol.prototype.beginPursuit=function(g,reason){
    const result=originalBegin.call(this,g,reason);
    if(this.active){
      this.department=reason==='Highway speeding'?'highway':'city';
      for(const u of this.units)u.department=this.department;
    }
    return result;
  };
  const originalEnd=Patrol.prototype.end;
  Patrol.prototype.end=function(g,message){
    const result=originalEnd.call(this,g,message);
    this.department=null;
    return result;
  };

  const atExitApproach=g=>{
    if(!g?.roam||!g.seated||g.reverse||!Number.isFinite(g.x)||
       !Number.isFinite(g.z)||!Number.isFinite(g.yaw))return null;
    const side=Math.sign(g.x),distance=Math.abs(g.x);
    if(!side||distance<EXIT_APPROACH_MIN||distance>EXIT_APPROACH_MAX||
       side*Math.sin(g.yaw)>-.6)return null;
    return g.life?.gates?.find(gate=>!gate.entry&&gate.side===side&&
      gate.aligned(g)&&Math.abs(g.z-(gate.z+side*3.6))<=6.3)||null;
  };
  function notify(g,message){
    if(g.patrol&&!g.patrol.active&&!g.duty){
      g.patrol.message=message;
      g.patrol.until=(g.t||0)+.28;
    }
  }
  function clearScan(g){
    for(const gate of g.life?.gates||[])if(!gate.entry&&gate.officer){
      gate.officer.scan=false;
      gate.officer.inspecting=false;
      gate.officer.go=false;
    }
  }
  const sampledAt=new WeakMap();
  const originalStep=Cruise.prototype.step;
  Cruise.prototype.step=function(dt){
    const result=originalStep.call(this,dt);
    if(!this.roam||!this.life?.gates)return result;
    // Five checkpoint updates per second, instead of work every render frame.
    const now=Number.isFinite(this.t)?this.t:0,last=sampledAt.get(this);
    if(Number.isFinite(last)&&now>=last&&now-last<.19)return result;
    sampledAt.set(this,now);
    const sampleDt=Number.isFinite(last)&&now>=last?Math.min(.4,now-last):
      Math.max(0,Math.min(Number.isFinite(dt)?dt:0,.05));
    const gate=atExitApproach(this);
    const previous=sessions.get(this);
    clearScan(this);
    if(!gate){
      if(previous){
        const beyond=Math.abs(this.x)<330;
        if(beyond&&previous.phase!=='completed'&&previous.phase!=='missed'){
          previous.phase='missed';
          notify(this,'Highway police · Exit document inspection not completed');
        }
        if(beyond||Math.abs(this.x)>410||Math.abs(this.z-previous.gate.z)>40)
          sessions.delete(this);
      }
      return result;
    }
    const id=labelFor(gate);
    let state=previous;
    if(!state||state.id!==id){
      state={id,gate,phase:'approach',elapsed:0};
      sessions.set(this,state);
    }
    // Pursuit, duty, on-foot and reverse driving take precedence. Never
    // steal control from city police or interrupt the player's vehicle.
    if(this.patrol?.active||this.duty||!this.seated||this.reverse)return result;
    if(state.phase==='completed'){
      if(gate.officer)gate.officer.go=true;
      return result;
    }
    const x=Math.abs(this.x),stopped=this.stopped||this.speed<.45;
    const inStopZone=x>=STOP_ZONE_MIN&&x<=STOP_ZONE_MAX;
    if(!inStopZone){
      if(state.phase==='checking'){state.phase='approach';state.elapsed=0;}
      notify(this,'HIGHWAY POLICE · Stop safely after toll exit for document inspection');
      return result;
    }
    if(!stopped){
      if(state.phase==='checking'){state.phase='approach';state.elapsed=0;}
      notify(this,'HIGHWAY POLICE · Stop for driving licence and registration check');
      return result;
    }
    state.phase='checking';
    state.elapsed+=sampleDt;
    if(gate.officer){gate.officer.scan=true;gate.officer.inspecting=true;}
    if(state.elapsed<CHECK_SECONDS){
      notify(this,'HIGHWAY POLICE · Checking licence and registration · '+Math.ceil(CHECK_SECONDS-state.elapsed)+'s');
    }else{
      state.phase='completed';
      if(gate.officer){gate.officer.inspecting=false;gate.officer.scan=false;gate.officer.go=true;}
      notify(this,'HIGHWAY POLICE · Document inspection complete · Proceed safely');
    }
    return result;
  };

  // Read-only instrumentation for controlled tests; never written to storage.
  Object.defineProperty(globalThis,'HighwayRealism',{
    configurable:false,
    value:Object.freeze({CHECK_SECONDS,atExitApproach,checkpoint:g=>{
      const s=sessions.get(g);return s?Object.freeze({id:s.id,phase:s.phase,elapsed:s.elapsed}):null;
    },signCount:CityDetails.signs.filter(s=>!!s.highwayRealism).length})
  });
})();
