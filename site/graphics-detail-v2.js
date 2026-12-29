/* Escape City Drift - stylized 3D graphics refinement.
   WebGL fragment-shader only: no meshes, AI, physics, controls or saves touched.
   Designed for WebGL 1 / low-power Android (no derivatives, texture fetches or extensions).
   Exact shader anchors fail closed on unrelated WebGL canvases. */
(function(){
 'use strict';
 if(typeof WebGLRenderingContext==='undefined')return;
 const gl=WebGLRenderingContext.prototype;
 const next=gl.shaderSource;
 const roadAnchor='    if(patrolLight.w!=0.)color+=reflected(patrolLight';
 const roadDetail=`
    // 3D art pass: filtered pavement micro-detail and subtle vehicle contact shade.
    if(kind<-.5&&dist<95.){
      float pavementNoise=fract(sin(dot(floor(p*6.0),vec2(127.1,311.7)))*43758.5453);
      float detailFade=1.-smoothstep(25.,95.,dist);
      color*=1.0+(pavementNoise-.5)*.085*detailFade;
      float contact=1.-smoothstep(.7,3.9,length(p-car));
      color*=1.-.10*contact;
    }
    // Architectural glazing: thin window mullions and layered glass reflection.
    if(kind>.5&&kind<2.5){
      float u=kind<1.5?p.x:p.y;
      vec2 glassUV=fract(vec2(u/2.35,world.y/3.1));
      if(glassUV.x>.16&&glassUV.y>.23&&glassUV.y<.85){
        float glaze=pow(1.-abs(glassUV.x-.35)*1.9,3.);
        color+=vec3(.028,.047,.071)*glaze;
        float streak=smoothstep(.59,.62,glassUV.x)*(1.-smoothstep(.66,.69,glassUV.x));
        color+=vec3(.055,.10,.13)*streak;
      }
      if(glassUV.x<.023)color*=.80;
    }
    // Player-car paint sheen: inexpensive screen-independent gradient.
    if(kind>2.5&&kind<3.5&&length(p-car)<5.2&&world.y>.38&&world.y<2.45){
      float gloss=1.-smoothstep(.25,.75,abs(world.y-1.36));
      color+=vec3(.09,.063,.038)*gloss;
    }
`;
 gl.shaderSource=function(shader,source){
   if(typeof source==='string' && source.includes(roadAnchor)
      && source.includes('if(kind<-.5)')
      && source.includes('vec2 grid=fract(cell)')){
     source=source.replace(roadAnchor,roadDetail+roadAnchor);
     window.__ecdGraphicsDetailApplied=(window.__ecdGraphicsDetailApplied||0)+1;
   }
   return next.call(this,shader,source);
 };
})();
