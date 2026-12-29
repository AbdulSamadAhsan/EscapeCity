/* Escape City Drift 2.4.27: scoped, reversible WebGL haze refinement.
 * Only modifies fragment shader source containing the exact production
 * haze expression; preserves the weather and day/night GLSL additions. */
(function(){
  'use strict';
  if(typeof WebGLRenderingContext==='undefined')return;
  const gl=WebGLRenderingContext.prototype;
  const original=gl.shaderSource;
  const from='float haze=smoothstep(25.,320.,dist);';
  gl.shaderSource=function(shader,source){
    if(typeof source==='string'&&source.includes(from)&&source.includes('haze*.94')){
      source=source.replace(from,'float haze=smoothstep(45.,350.,dist);').replace('haze*.94','haze*.78');
      window.__ecdGraphicsHazeApplied=(window.__ecdGraphicsHazeApplied||0)+1;
    }
    return original.call(this,shader,source);
  };
})();