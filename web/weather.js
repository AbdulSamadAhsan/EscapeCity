/**
 * weather.js — Weather.
 * Simulates environmental weather effects.
 * Beginner guide: docs/CODE_GUIDE.md. Script load order is defined in web/index.html.
 */
// Free Roam lighting and rain. Use simulation time so pausing freezes the effects.
(() => {
  'use strict';
  const night = (g) => g.settings?.timeOfDay === 'night';
  const wet = (g) =>
    g.environment !== 'tunnel' && (g.climate?.wet ?? (g.settings?.rain ? 0.48 : 0));
  const lights = (g) => g.headlights ?? night(g);
  const grip = (g) =>
    g.living?.wetPhysics === false
      ? 1
      : !g.world || g.world.sky === 'Manual'
        ? wet(g)
          ? 0.92
          : 1
        : 1 - 0.27 * Math.pow(Math.max(0, Math.min(1, wet(g) || 0)), 1.7);
  function tick(g) {
    if (g.headlights === undefined) g.headlights = night(g);
  }

  // Install the lighting pass before the existing police and medical reflections.
  // conditions = night, wet, headlights, high detail. beam = position + heading.
  const lighting = `
    float dark=conditions.x, rain=conditions.y;
    color=mix(color,color*vec3(.87,.91,.97),cityMood.x*.42);
    if(cityMood.y>0.&&kind<-.5&&max(abs(p.x),abs(p.y))<347.){
      vec2 cell=abs(mod(p+42.,84.)-42.);
      float lane=min(cell.x,cell.y),along=max(cell.x,cell.y);
      if(lane>.42&&lane<10.&&abs(lane-5.2)>.2&&along>17.){
       float grit=fract(sin(dot(floor(p*15.),vec2(17.23,47.12)))*13973.1);
       color=mix(color,vec3(.17,.19,.21)+grit*.035,.33);
       float crack=abs(mod(p.x*.81+p.y*.33+sin(p.y*1.45)*.22,21.)-10.5);
       color*=1.-.20*(1.-smoothstep(.025,.08,crack));
      }
    }
    if(dark>0.){
     float bright=max(max(color.r,color.g),color.b);
     float lit=smoothstep(.74,.98,bright);
     vec3 shade=kind>2.5?vec3(.70,.76,.89):vec3(.40,.48,.69);
     if(kind>.5&&kind<2.5&&color.r>.66&&color.g>.57)lit=1.;
     color=mix(color,mix(shade*color,color,lit*.85),dark);
    }
    if(kind<-.5||kind>3.5&&kind<4.5){
     if(rain>0.){
      float slick=.55;
      if(conditions.w>0.&&dist<38.){
       float ripple=sin(p.x*2.56+sin(p.y*3.24))*sin(p.y*4.17+p.x*.73);
       slick+=.23*ripple*(1.-smoothstep(9.,38.,dist));
       vec2 tail=p-beam.xy;
       float behind=-dot(tail,beam.zw), offset=abs(dot(tail,vec2(beam.w,-beam.z)));
       float streak=(1.-smoothstep(.02,.32,abs(offset-.73)))*(1.-smoothstep(.3,2.,abs(behind-1.4)));
       color+=vec3(.25,.022,.028)*streak*(.5+.3*ripple);
      }
      vec3 sky=mix(vec3(.59,.48,.61),vec3(.27,.40,.67),dark);
      color=mix(color*.84,sky,slick*(.08+.23*smoothstep(3.,38.,dist)));
     }
     if(dark>0.&&dist<128.&&max(abs(p.x),abs(p.y))<349.){
      vec2 block=floor((p+42.)/84.);
      vec2 local=p-block*84.;
      if(dot(block,block)>.1&&dot(block,block)!=4.){
       vec2 d=local-sign(local.y)*vec2(11.,16.);
       float patchLight=1.-smoothstep(0.,105.,dot(d,d));
       color+=vec3(.26,.175,.085)*patchLight;
       if(rain>0.&&conditions.w>0.){
        float reflectLine=abs(dot(d,vec2(camera.w,-camera.z)));
        color+=vec3(.28,.18,.065)*(1.-smoothstep(.12,1.7,reflectLine))*patchLight;
       }
      }
     }
    }
    if(conditions.z>0.&&dist<54.){
     vec2 delta=p-beam.xy;
     float forward=max(0.,dot(delta,beam.zw));
     float across=abs(dot(delta,vec2(beam.w,-beam.z)));
     float cone=1.-smoothstep(.48+.12*forward,1.18+.27*forward,across);
     float range=smoothstep(.35,2.5,forward)*(1.-smoothstep(8.,conditions.z>1.5?52.:32.,forward));
     float aim=1.-smoothstep(1.4,3.1,world.y);
     color+=vec3(.42,.42,.33)*cone*range*aim;
    }
    `;
  function shader(src) {
    return src
      .replace(
        'uniform float clock;',
        'uniform float clock; uniform vec4 conditions,beam; uniform vec2 cityMood;',
      )
      .replace('if(patrolLight.w!=0.)', lighting + 'if(patrolLight.w!=0.)')
      .replace(
        'vec3(.99,.54,.52),haze*.94',
        'mix(mix(vec3(.99,.54,.52),vec3(.13,.18,.33),dark),vec3(.43,.54,.68),rain*.35),min(.98,haze*.94+rain*.14*smoothstep(6.,96.,dist))',
      );
  }
  function uniforms(mesh, g) {
    const { gl, program } = mesh;
    const loc = (mesh.weatherLocations ??= {
      conditions: gl.getUniformLocation(program, 'conditions'),
      beam: gl.getUniformLocation(program, 'beam'),
      mood: gl.getUniformLocation(program, 'cityMood'),
    });
    const v = g.parkedPlayer || g;
    gl.uniform4f(
      loc.conditions,
      g.darkness ?? +night(g),
      g.living?.weatherFX === false ? 0 : +wet(g),
      lights(v) ? (v.highBeam ? 2 : 1) : 0,
      +(g.settings?.quality !== 'low' && g.living?.reflections !== false),
    );
    gl.uniform4f(loc.beam, v.x, v.z, Math.sin(v.yaw), Math.cos(v.yaw));
    gl.uniform2f(
      loc.mood,
      g.living?.weatherFX === false ? 0 : g.climate?.cloud || 0,
      +(g.living?.buildings !== false && g.settings?.quality !== 'low'),
    );
  }

  function pool(c, x, z, r, color) {
    const glow = c.createRadialGradient(x, z, 0, x, z, r);
    glow.addColorStop(0, color);
    glow.addColorStop(1, 'rgba(255,189,110,0)');
    c.fillStyle = glow;
    c.fillRect(x - r, z - r, r * 2, r * 2);
  }
  function headlamps(c, v, driver) {
    const front = v.bodyType === 'bus' ? 3.7 : v.bodyType === 'van' ? 2.6 : 2.1;
    const distance = driver ? 25 : 13;
    c.save();
    c.translate(v.x, v.z);
    c.rotate(-v.yaw);
    c.translate(0, front);
    const light = c.createLinearGradient(0, 0, 0, distance);
    light.addColorStop(0, driver ? '#ffffd879' : '#fff1c842');
    light.addColorStop(0.55, driver ? '#fff2ba34' : '#fff1c818');
    light.addColorStop(1, '#f5f8ff00');
    for (let s = -1; s <= 1; s += 2) {
      c.fillStyle = light;
      c.beginPath();
      c.moveTo(s * 0.48, 0);
      c.lineTo(s * 0.94, 0);
      c.lineTo(s * distance * 0.27, distance);
      c.lineTo(-s * distance * 0.095, distance);
      c.closePath();
      c.fill();
    }
    c.restore();
  }
  function overhead(c, g, visible, scale) {
    const dark = g.darkness ?? night(g),
      rain = g.living?.weatherFX === false ? 0 : wet(g),
      v = g.parkedPlayer || g;
    if (!dark && !rain && !lights(v) && !v.indicator) return;
    c.save();
    if (dark || rain) {
      c.globalAlpha = dark || Math.min(1, rain * 1.5);
      c.fillStyle = dark ? (rain ? '#07143688' : '#05113b75') : '#24476245';
      c.fillRect(-900, -900, 1800, 1800);
      c.globalAlpha = 1;
    }
    if (dark) {
      for (let x = -336; x <= 336; x += 84)
        for (let z = -336; z <= 336; z += 84) {
          if (!visible(x, z, 34) || (x === 0 && z === 0) || x * x + z * z === 168 * 168) continue;
          for (let s = -1; s <= 1; s += 2) {
            const u = x + s * 11,
              w = z + s * 16;
            if (Math.abs(w) > 349) continue;
            pool(c, u, w, 11, rain ? '#ffd4838f' : '#ffca776a');
            c.fillStyle = '#ffe9b1';
            c.fillRect(u - 0.26, w - 0.18, 0.52, 0.36);
          }
        }
    }
    if ((dark || rain) && g.settings?.quality !== 'low' && g.living?.reflections !== false) {
      for (const car of g.life.cars)
        if (visible(car.x, car.z, 16) && car.headlights !== false) headlamps(c, car, false);
    }
    if (lights(v)) headlamps(c, v, true);
    if (v.indicator) {
      const x = v.bodyType === 'bus' ? 1.1 : 0.91,
        z = v.bodyType === 'bus' ? 3.1 : v.bodyType === 'van' ? 2.1 : 1.8;
      c.translate(v.x, v.z);
      c.rotate(-v.yaw);
      for (let side = -1; side <= 1; side += 2)
        if (v.indicator === 2 || v.indicator === side)
          for (let s = -1; s <= 1; s += 2)
            pool(c, side * x, s * z, Math.max(1.4, 12 / scale), '#ffb015f2');
    }
    c.restore();
  }

  // Two depth layers of deterministic drops, batched in two strokes.
  function finish(view, g) {
    if (g.living?.weatherFX === false || !wet(g) || (g.climate && g.climate.rain < 0.04)) return;
    const { c, w, h, ground, hor } = view;
    const moving = !g.settings?.reducedMotion,
      detail = g.settings?.effects !== false && g.settings?.quality !== 'low';
    const speed = Math.min(1, Math.abs(g.speed || 0) / 40),
      time = moving ? g.t : 0;
    c.save();
    if (view.cityMesh) {
      const mist = c.createLinearGradient(0, 0, 0, hor * 1.45);
      mist.addColorStop(0, night(g) ? '#0c1d42a1' : '#345171b0');
      mist.addColorStop(0.7, night(g) ? '#506d9033' : '#586f875f');
      mist.addColorStop(1, '#89a4b900');
      c.fillStyle = mist;
      c.fillRect(0, 0, w, hor * 1.45);
    }
    if (g.settings?.effects !== false) {
      const heavy = g.weatherKind === 'Storm' || g.weatherKind === 'Heavy rain';
      const count = Math.ceil(
        (detail ? Math.min(84, Math.max(32, Math.floor((w * h) / 12500))) : 17) *
          (heavy ? 2 : 1) *
          Math.max(0.15, g.climate?.rain || 0.48),
      );
      for (let layer = 0; layer < 2; layer++) {
        c.lineWidth = layer ? 0.96 : 0.68;
        c.strokeStyle = layer ? '#deefff54' : '#b6daff45';
        c.beginPath();
        for (let i = 1; i <= count; i++) {
          const k = i + layer * 107;
          const x = ((k * 0.61803399 + time * 0.048) % 1) * (w + 12) - 6;
          const y =
            ((k * k * 0.381012 + time * (0.83 + layer * 0.73 + speed * 0.25 + (k % 11) * 0.03)) %
              1) *
              (h + 28) -
            14;
          if (view.cockpit && moving) {
            const v = g.weatherKind === 'Storm' ? 8 : g.weatherKind === 'Heavy rain' ? 6 : 3;
            const angle = 0.09 + 1.04 * (1 - Math.cos(g.t * v));
            const dx = x - w * (x < w * 0.44 ? 0.4 : 0.84),
              dy = y - h * 0.82;
            if (
              Math.hypot(dx, dy) < Math.min(h * 0.55, w * 0.39) &&
              Math.abs(Math.atan2(-dy, -dx) - angle) < 0.48
            )
              continue;
          }
          const len = (moving ? 1 : 0.5) * (4 + 5 * layer + (k % 6));
          c.moveTo(x, y);
          c.lineTo(x + len * (0.16 + speed * 0.35 * (x / w - 0.5)), y + len);
        }
        c.stroke();
      }
      if (detail && moving && view.cityMesh && !view.cockpit && g.seated && speed > 0.2) {
        const width = view.lane * 0.715;
        c.strokeStyle = '#c4e8ff67';
        c.lineWidth = 1.2;
        c.beginPath();
        for (let side = -1; side <= 1; side += 2)
          for (let i = 0; i < 17; i++) {
            const d = (time * 2.5 + i * 0.32) % 1;
            const x = view.px + width * side * (0.37 + d * (0.1 + (i % 6) * 0.02));
            const y = ground + width * d * speed * (0.24 + 0.12 * Math.sin(i));
            c.moveTo(x, y);
            c.lineTo(x + side * 2, y + 4);
          }
        c.stroke();
      }
    }
    c.restore();
  }
  globalThis.CityWeather = Object.freeze({ tick, grip, shader, uniforms, overhead, finish });
})();
