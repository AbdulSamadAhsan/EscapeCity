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
  window.citySky = (ctx,city,w,h,pan=0) => {
    if(!(w>0&&h>0))return;
    const d=Math.min(2,devicePixelRatio||1,4096/(w*1.5),1400/h);
    const id=city+'-'+Math.round(w*d)+'-'+Math.round(h*d);
    let sky=scenes.get(id);
    if(!sky) {
      if(scenes.size>=4)scenes.delete(scenes.keys().next().value);
      sky=paint(city,w,h,d);scenes.set(id,sky);
    }
    const offset=Math.max(-.25,Math.min(.25,pan/w));
    ctx.drawImage(sky,(.25-offset)*sky.width/1.5,0,sky.width/1.5,sky.height,0,0,w,h);
  };
})();
