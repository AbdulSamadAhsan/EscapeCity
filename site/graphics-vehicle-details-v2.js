/* Reversible 3D vehicle cosmetic details for Escape City Drift.
   Pure vertex-buffer decoration; geometry never enters collision/physics systems.
   Only player orbit vehicle, so no traffic-AI or performance cost elsewhere. */
(function(){
 'use strict';
 if(typeof StreetBatch==='undefined'||!StreetBatch.prototype.auto)return;
 const original=StreetBatch.prototype.auto;
 const cache=new WeakMap();
 function decorate(base){
   const verts=[];
   function quad(a,b,c,d,hex,light=1){
     const rgb=[(hex>>>16)&255,(hex>>>8)&255,hex&255].map(x=>x*light/255);
     for(const p of [a,b,c,a,c,d])verts.push(p[0],p[1],p[2],...rgb,3);
   }
   function box(x,y,z,w,h,d,col){
     const L=x-w*.5,R=x+w*.5,D=z-d*.5,F=z+d*.5,B=y+h;
     quad([L,y,D],[R,y,D],[R,B,D],[L,B,D],col,.88);
     quad([R,y,F],[L,y,F],[L,B,F],[R,B,F],col,.93);
     quad([L,y,F],[L,y,D],[L,B,D],[L,B,F],col,.68);
     quad([R,y,D],[R,y,F],[R,B,F],[R,B,D],col,.87);
     quad([L,B,D],[R,B,D],[R,B,F],[L,B,F],col,1.08);
   }
   // Roofline glass trim, rear diffuser and side sill highlights.
   for(const s of [-1,1]){
     box(s*.84,.38,0,.035,.065,3.55,0xb9d0db);
     box(s*.86,.84,-.15,.032,.075,2.38,0x9fbdcc);
     box(s*.66,.28,-2.13,.22,.095,.06,0x667381);
     box(s*.76,.22,2.12,.28,.065,.045,0x717e8d);
     box(s*.83,.68,-.49,.13,.036,.045,0xd5e1e2);
   }
   // Central radiator / rear diffuser accents.
   box(0,.28,2.155,.81,.18,.035,0x101f28);
   box(0,.22,-2.148,1.18,.11,.035,0x425264);
   const added=new Float32Array(verts);
   const all=new Float32Array(base.length+added.length);
   all.set(base); all.set(added,base.length);return all;
 }
 StreetBatch.prototype.auto=function(v,mark){
   const base=original.call(this,v,mark);
   if(!base||!v||!v.roam||v.bodyType&&v.bodyType!=='car')return base;
   if(cache.has(base))return cache.get(base);
   const out=decorate(base);cache.set(base,out);
   window.__ecdVehicleDetailBuilds=(window.__ecdVehicleDetailBuilds||0)+1;
   return out;
 };
 window.__ecdVehicleDetailHook=true;
})();
