globalThis.Cockpit=(()=>{
 function draw(view,g){
  const {w,h,c}=view;
  c.save();
  const r=Math.min(w*.25,h*.225),y=h*.82;
  const speed=CityWeather.wipe(g);
  const grime=g.settings.dashboard&&g.cluster?.record.dirt;
  if(grime>.02&&g.settings.effects!==false){
   c.fillStyle='rgba(166,130,80,'+grime*.34+')';
   for(let i=0;i<24;i++){
    const x=(i*41%97)/100;
    c.fillRect(w*(i%2?1-.11*x:.11*x),h*(.25+(i*17%51)/100),2+i%5,2+i%3)
   }
  }
  if(speed){
   const a=.09+1.04*(1-Math.cos(g.t*speed));
   c.lineCap='round';
   for(const origin of [.4,.84]){
    c.save();c.translate(w*origin,y);c.rotate(a);
    const d=Math.min(h*.55,w*.39);
    c.beginPath();c.moveTo(0,0);c.lineTo(-d*.96,0);
    c.strokeStyle='#080d1b';c.lineWidth=4;c.stroke();
    c.beginPath();c.moveTo(-d*.32,0);c.lineTo(-d,0);
    c.lineWidth=7;c.stroke();c.lineWidth=1;c.strokeStyle='#657083';c.stroke();
    c.restore();
   }
  }
  const dash=c.createLinearGradient(0,y-h*.07,0,h);
  dash.addColorStop(0,'#485066');dash.addColorStop(.25,'#21253a');dash.addColorStop(1,'#080b1b');
  c.fillStyle=dash;c.beginPath();c.moveTo(0,h);c.lineTo(0,y);c.quadraticCurveTo(w*.5,h*.69,w,y);c.lineTo(w,h);c.fill();
  c.fillStyle='#0d1424';
  for(const side of [0,1]){
   c.save();c.translate(w*side,0);c.scale(side?-1:1,1);
   c.beginPath();c.moveTo(0,0);c.lineTo(w*.055,0);c.lineTo(w*.014,y);c.lineTo(0,h);c.fill();
   c.fillStyle='#65eee2';c.fillRect(0,y+5,w*.28,2);c.restore();
  }
  c.translate(w*.5,h*.985);
  c.fillStyle='#080e20';c.beginPath();c.ellipse(0,0,r*.87,r*.77,0,0,Math.PI*2);c.fill();
  c.textAlign='center';c.fillStyle='#c4ffff';c.font='bold '+Math.round(r*.25)+'px Barlow,sans-serif';
  c.fillText(Math.round(g.speed*3.6)+' km/h',0,-r*.42);
  c.rotate(g.steer*.8);
  c.strokeStyle='#070a15';c.lineWidth=r*.19;c.beginPath();c.arc(0,0,r,0,Math.PI*2);c.stroke();
  c.strokeStyle='#404863';c.lineWidth=r*.09;c.stroke();
  c.fillStyle='#f5b739';c.fillRect(-r*.04,-r*1.09,r*.08,r*.18);
  c.fillStyle='#191e30';c.fillRect(-r,-r*.06,2*r,r*.16);
  c.beginPath();c.arc(0,0,r*.3,0,Math.PI*2);c.fill();
  c.restore();
 }
 return {draw};
})();
