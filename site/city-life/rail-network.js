// Escape City Drift — Citywide Elevated Rail Network.
// Opt-in through the existing Railway Hub toggle. Decorative geometry and
// independent train animation: no collision boxes, physics or road state writes.
'use strict';
globalThis.RailNetwork=(()=>{
 const PI=Math.PI,deck=18;
 const tracks=[
  {id:'harbor',label:'Harbor Line',color:0x3bc7bc,
   points:[
    [106,505,.2],[106,489,.2],[104,473,2.4],[97,446,8.4],
    [82,421,15],[56,405,18],[33,396,18],[13,385,18],
    [0,367,18],[0,336,18],[0,-336,18]
   ]},
  {id:'crosstown',label:'Crosstown Line',color:0xdf7948,points:[[-336,0,deck],[336,0,deck]]},
  {id:'northern',label:'Northern Loop',color:0x9a84d9,
   points:[[-252,0,deck],[-252,7,deck],[-252,84,22],[-252,168,26],[-252,252,26],[252,252,26],[252,168,26],[252,84,22],[252,7,deck],[252,0,deck]]}
 ];
 const stations=[
  {id:'rail-sunset-central',name:'Sunset Central Rail',x:0,z:84,axis:0,line:'harbor'},
  {id:'rail-market',name:'South Market Rail',x:0,z:-252,axis:0,line:'harbor'},
  {id:'rail-harbor-north',name:'North Harbour Rail',x:0,z:192,axis:0,line:'harbor'},
  {id:'rail-west-end',name:'West End Rail',x:-252,z:0,axis:1,line:'crosstown'},
  {id:'rail-east-point',name:'East Point Rail',x:252,z:0,axis:1,line:'crosstown'},
  {id:'rail-westline',name:'Westline Exchange',x:-252,z:252,axis:0,line:'northern'},
  {id:'rail-eastgate',name:'Eastgate Exchange',x:252,z:252,axis:0,line:'northern'},
  {id:'rail-north-exchange',name:'North Exchange',x:-48,z:252,axis:1,line:'northern'}
 ];
 // A curb and a lift belong to one station, with the door facing its curb.
 const offsets=[[12,-7.6,0,-1],[12,-7.6,0,-1],[-7.5,0,-1,0],
  [7.6,13,1,0],[-7.6,13,-1,0],[13,-7.6,0,-1],[-13,-7.6,0,-1],[0,7.6,0,1]];
 stations.forEach((s,i)=>{
  const [dx,dz,nx,nz]=offsets[i],depth=i===2?3:4.6;
  s.accessX=s.x+dx;s.accessZ=s.z+dz;
  s.lift={x:s.accessX+nx*depth,z:s.accessZ+nz*depth,nx,nz,yaw:Math.atan2(nx,nz)};
  // Position along the platform and side in the platform mesh's local frame.
  s.landing=s.axis?s.lift.x-s.x:s.lift.z-s.z;
  s.gateSide=Math.sign(s.axis?s.z-s.lift.z:s.lift.x-s.x);
  s.door={x:s.lift.x-2*nx,z:s.lift.z-2*nz};
 });
 const gpsStops=stations.map(s=>({id:s.id,name:s.name,railAccess:true,door:s.door,info:tracks.find(t=>t.id===s.line).label+' · Lift entrance',yaw:s.lift.yaw,w:4.2,l:4.6,x:s.accessX,z:s.accessZ}));
 const adjacent=(a,b)=>Math.hypot(b.x-a.x,b.z-a.z);
 function route(points){
  let length=0;
  const n=points.map(([x,z,y])=>({x,z,y,d:0}));
  for(let i=1;i<n.length;i++){length+=adjacent(n[i-1],n[i]);n[i].d=length}
  return {nodes:n,length};
 }
 const paths=tracks.map(t=>({...t,...route(t.points)}));
 const sample=(path,d)=>{
  const nodes=path.nodes,length=path.length,dist=Math.max(0,Math.min(length,d));
  let i=1;while(i<nodes.length-1&&nodes[i].d<dist)i++;
  const a=nodes[i-1],b=nodes[i],diff=b.d-a.d||1,t=(dist-a.d)/diff;
  return {x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,
   y:a.y+(b.y-a.y)*t,yaw:Math.atan2(b.x-a.x,b.z-a.z),distance:dist};
 };
 // Segment into compact cached meshes: no whole-city mesh in one frame.
 const segments=[];
 for(const line of paths){
  let count=0;
  for(let i=1;i<line.nodes.length;i++){
   const a=line.nodes[i-1],b=line.nodes[i],len=adjacent(a,b),steps=Math.ceil(len/16);
   for(let k=0;k<steps;k++){
    const t0=k/steps,t1=(k+1)/steps;
    const begin={x:a.x+(b.x-a.x)*t0,z:a.z+(b.z-a.z)*t0,y:a.y+(b.y-a.y)*t0};
    const end={x:a.x+(b.x-a.x)*t1,z:a.z+(b.z-a.z)*t1,y:a.y+(b.y-a.y)*t1};
    const size=adjacent(begin,end),mid={x:(begin.x+end.x)/2,z:(begin.z+end.z)/2};
    segments.push({
     id:line.id+'-'+count,x:mid.x,z:mid.z,
     y:(begin.y+end.y)/2,len:size,yaw:Math.atan2(end.x-begin.x,end.z-begin.z),
     pitch:(end.y-begin.y)/size,color:line.color,
     supported:count%4===0&&begin.y>11,
     ramp:begin.y<16
    });
    count++;
   }
  }
 }
 // Elevated service runs independently of the original level crossing.
 const trainPaths=[
  {id:'harbor',line:'harbor',color:0x29afa5,speed:14,
   ...route([[0,-323,18],[0,324,18]]),stops:[71,407,515]},
  {id:'crosstown',line:'crosstown',color:0xe18752,speed:13,
   ...route([[-323,0,18],[323,0,18]]),stops:[71,575]},
  {id:'northern',line:'northern',color:0xa697e9,speed:12,
   ...route([[-252,18,18.86],[-252,84,22],[-252,168,26],[-252,252,26],[252,252,26],[252,168,26],[252,84,22],[252,18,18.86]]),stops:[234,438,738]}
 ];
 const makeTimetable=path=>{
  const legs=[],list=[0,...path.stops.filter(v=>v>1&&v<path.length-1),path.length];
  for(const dir of [1,-1]){
   const order=dir===1?list:[...list].reverse();
   for(let i=1;i<order.length;i++){
    const from=order[i-1],to=order[i];
    legs.push({from,to,dir,seconds:Math.abs(to-from)/path.speed});
    if(i<order.length-1)legs.push({from:to,to,dir,seconds:4});
   }
   legs.push({from:order.at(-1),to:order.at(-1),dir,seconds:7});
  }
  path.legs=legs;path.period=legs.reduce((s,l)=>s+l.seconds,0);
 };
 trainPaths.forEach(makeTimetable);
 function trainPosition(line,t){
  const offset={harbor:12,crosstown:57,northern:104}[line.id];
  let elapsed=((Number(t)||0)+offset)%line.period;
  for(const leg of line.legs){
   if(elapsed<=leg.seconds){
    const ratio=leg.seconds?elapsed/leg.seconds:0;
    const d=leg.from+(leg.to-leg.from)*ratio;
    const p=sample(line,d);
    return {...p,yaw:p.yaw+(leg.dir<0?PI:0),dir:leg.dir,
     stopped:leg.from===leg.to,progress:d,line:line.id};
   }
   elapsed-=leg.seconds;
  }
  return {...sample(line,0),dir:1,stopped:true,line:line.id};
 }
 const enabled=g=>!!g?.roam&&g.railwayHub?.enabled!==false;
 function draw(b,g,add,range){
  if(!enabled(g)||!g.life)return;
  const low=g.settings?.quality==='low';
  // Suppress distant track cells; never add invisible geometry.
  for(const seg of segments){
   if(range(seg)> (low?108:150)**2)continue;
   const key='metro-track-'+seg.id+'-'+(low?'l':'f');
   const pose={x:seg.x,z:seg.z,yaw:seg.yaw,lower:true,motion:{pitch:seg.pitch}};
   add(pose,b.mesh(key,box=>{
    const L=seg.len+0.24,y=seg.y,iron=0xb5c8cd,tie=0x6d5647;
    box(0,y-.27,0,3.1,.21,L,0x4a5964);
    box(0,y-.48,0,3.8,.16,L,0x45586a);
    for(const x of [-.81,.81]){
     box(x,y+.03,0,.13,.13,L,iron);
     if(!low)box(x,y-.025,0,.26,.08,L,0x586978);
    }
    const gap=low?4:2.5;
    for(let z=-seg.len*.5+gap/2;z<seg.len*.5;z+=gap)
     box(0,y-.10,z,2.9,.12,.28,tie);
    if(!low)for(const side of [-1,1]){
     // Keep the crossing guard below the platform surface at junctions.
     const crossing=stations.some(s=>Math.abs(Math.sin(seg.yaw))!==s.axis&&Math.hypot(seg.x-s.x,seg.z-s.z)<14);
     box(side*1.77,y-.1,0,.12,crossing?.22:.48,L,0x4b7280);
    }
   }));
   // Support is separate, without pitch, so the columns remain upright.
   if(seg.supported){
    add({x:seg.x,z:seg.z,yaw:seg.yaw,lower:true},b.mesh('metro-support-'+seg.id,box=>{
     const H=Math.max(0,seg.y-.65);
     if(H<7)return;
     for(const side of [-1,1]){
      box(side*12.4,0,0,.48,H,.64,0x576c77);
      box(side*12.4,H-.4,0,.9,.65,1.05,0x788b98);
     }
     box(0,H-.35,0,25.6,.52,.86,0x667e8f);
     box(0,H+.06,0,4.4,.22,1.25,0x728898);
    }));
   }
  }
  // Compact elevated platform and canopy, placed beside the tracks.
  for(const station of stations){
   if(range(station)> (low?86:115)**2)continue;
   StationEntry.mesh(b,g,add,station);
   const angle=station.axis?PI/2:0;
   add({x:station.x,z:station.z,yaw:angle,lower:true},b.mesh('metro-stop-'+station.id+'-'+(low?'l':'h'),box=>{
    const A=0x365164,light=0xf2e8b7,platform=(station.line==='northern'?26:deck)-.1;
    for(const side of [-1,1]){
     box(side*4.17,platform,0,3.25,.39,27,0x8b9da1);
     box(side*2.7,platform+.4,0,.14,.055,26,0xffd65c);
     const gate=side===station.gateSide?station.landing:null;
     const wall=(a,b)=>{if(b>a)box(side*5.51,platform+.4,(a+b)/2,.24,1.08,b-a,0x708995)};
     if(gate===null)wall(-13.5,13.5);
     else{
      wall(-13.5,gate-1.23);wall(gate+1.23,13.5);
      for(const edge of [-1,1])box(side*5.51,platform+.39,gate+1.23*edge,.21,2.7,.13,0x26425a);
      box(side*5.51,platform+3.08,gate,.28,.18,2.6,0x52e6cb);
      box(side*5,platform+.4,gate,1.45,.045,2.18,0x52e6cb);
     }
     for(const z of [-10,0,10]){
      if(gate!==null&&Math.abs(z-gate)<1.45)continue;
      box(side*5.7,platform+.45,z,.22,3.07,.22,A);
      box(side*4.35,platform+3.55,z,3.05,.16,.4,0x9eb7b8);
     }
     box(side*4.42,platform+3.68,0,4.0,.23,23,A);
     box(side*4.42,platform+3.9,0,4.2,.12,23,0x6a8394);
     box(side*4.4,platform+3.56,0,2.45,.07,14,light);
     // Keep signs clear of the opening.
     if(gate!==0){
     box(side*5.43,platform+2.42,0,.16,.82,4.8,0x1d3f53);
     box(side*5.37,platform+2.55,0,.18,.17,3.6,0xffd68c);
     }
     if(!low){
      for(const z of [-7,7]){
       box(side*4.55,platform+.42,z,1.6,.22,2.1,0x9a7857);
       box(side*5.27,platform+.64,z,.18,.73,2.1,0x756352);
       box(side*4.5,platform+.42,z-.68,.2,.6,.18,A);
       box(side*4.5,platform+.42,z+.68,.2,.6,.18,A);
      }
     }
    }
    // Supports on sidewalks, beyond the original driving lanes.
    for(const side of [-1,1]){
     box(side*12.4,0,-11,.58,platform,.67,A);
     box(side*12.4,0,11,.58,platform,.67,A);
    }
    for(const z of [-11,11])box(0,platform-.42,z,25,.62,1.06,A);
   }));
   if(!low){
    for(const [j,side] of [-1,1].entries()){
     const lateral=side*4.5,offset=(station.axis?{x:station.x+3.6,z:station.z-lateral}:{x:station.x+lateral,z:station.z+3.6});
     if(range(offset)>7500)continue;
     const p={...offset,yaw:side>0?-PI/2:PI/2,tint:j*3+1,stride:0,idle:true,traffic:true,
      lower:true,lift:(station.line==='northern'?26:deck)+.4};
     add(p,b.human(p,false));
    }
   }
  }
  if(g.passengerView&&!g.coach)return;
  // Scheduled trains are rendered outside the on-board view.
  for(const line of trainPaths){
   if(g.coach&&g.coach.line!==line.id)continue;
   const pos=g.coach||trainPosition(line,StationEntry.clock(g));
   if(range(pos)>185**2)continue;
   const coaches=low||g.coach?1:2;
   for(let i=0;i<coaches;i++){
    // Both coaches stay on the rails at a reversal. Ease back to the
    // published lead position before the first stop in either direction.
    const spacing=13.4,dir=pos.dir||1;
    const fromEnd=dir>0?pos.progress:line.length-pos.progress;
    const shift=coaches===2?Math.max(0,spacing-fromEnd*.5):0;
    const rear=g.coach||sample(line,pos.progress+dir*(shift-i*spacing));
    const p={x:rear.x,z:rear.z,yaw:rear.yaw+(dir<0?PI:0),lower:true,lift:rear.y+.09};
    if(!g.coach&&line.id==='northern'){
     const a=sample(line,rear.distance-3.8),b=sample(line,rear.distance+3.8);
     p.motion={pitch:dir*(b.y-a.y)/(b.distance-a.distance)};
    }
    if(range(p)>150**2)continue;
    add(p,b.mesh('metro-coach-'+line.id+'-'+(pos.stopped?'halt':'move'),box=>{
     const glass=0x276078,frame=0x314453,white=0xe9e5d7;
     box(0,.43,0,2.84,2.76,11.8,white);
     box(0,1.6,0,2.92,.26,11.9,line.color);
     box(0,3.19,0,2.58,.2,11.45,0x617c90);
     box(0,.25,0,2.9,.22,11.94,frame);
     for(const side of [-1,1]){
      for(const z of [-3.8,3.8]){
       box(side*1.26,.04,z,.38,.62,.95,frame);
       box(side*1.45,.31,z,.17,.3,.36,0x748795);
      }
      for(let z=-4.65;z<5;z+=1.55)
       box(side*1.44,1.99,z,.07,.82,1.06,glass);
      for(const z of [-2.8,2.8]){
       if(pos.stopped){
        box(side*1.5,.45,z,.1,2.46,1.23,0x112835);
        box(side*1.57,.45,z,.33,.1,1.29,0xffcf4a);
        box(side*1.57,2.89,z,.1,.1,1.25,0x4bf0bd);continue;
       }
       box(side*1.48,.45,z,.09,2.45,1.13,0xc8d3d2);
       box(side*1.52,1.44,z,.045,1.08,.91,pos.stopped?0x336e87:glass);
      }
      box(side*1.47,.72,0,.07,.17,10.9,line.color);
     }
     for(const front of [-1,1]){
      box(0,1.81,front*5.98,2.45,.95,.09,glass);
      box(0,.85,front*6,2.4,.25,.12,line.color);
      for(const side of [-1,1])box(side*.92,.62,front*6.03,.31,.22,.12,0xffe4a4);
     }
    }));
   }
  }
 }
 function map(c,g,visible){
  if(!enabled(g))return;
  c.save();
  c.lineCap='round';c.lineJoin='round';
  for(const line of paths){
   const nodes=line.nodes;
   c.strokeStyle='#283c48';c.lineWidth=3.2;c.beginPath();
   nodes.forEach((p,i)=>i?c.lineTo(p.x,p.z):c.moveTo(p.x,p.z));c.stroke();
   c.strokeStyle=line.id==='harbor'?'#4fdac4':line.id==='crosstown'?'#ffbb72':'#c5adf0';
   c.lineWidth=.85;c.stroke();
  }
  for(const s of stations){
   if(visible(s.accessX,s.accessZ)){
    c.fillStyle='#162439';c.fillRect(s.accessX-2.6,s.accessZ-2.6,5.2,5.2);
    c.fillStyle='#61ffe1';c.fillRect(s.accessX-1.6,s.accessZ-1.6,3.2,3.2);
   }
   if(!visible(s.x,s.z))continue;
   c.fillStyle='#263e50';c.fillRect(s.x-3.4,s.z-3.4,6.8,6.8);
   c.fillStyle='#ffde9b';c.fillRect(s.x-2.3,s.z-2.3,4.6,4.6);
  }
  for(const line of trainPaths){
   const p=trainPosition(line,StationEntry.clock(g));
   if(!visible(p.x,p.z))continue;
   c.fillStyle='#edf7f3';c.fillRect(p.x-2,p.z-3,4,6);
   c.fillStyle='#163b4a';c.fillRect(p.x-.8,p.z-2,.9,4);
  }
  c.restore();
 }
 return {paths,stations,gpsStops,segments,trainPaths,trainPosition,draw,map};
})();