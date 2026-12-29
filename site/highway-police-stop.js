/* Escape City Drift 2.4.24 — additive highway/toll police stop signal.
 * Does not change acceleration, steering, toll payments, or the existing patrol
 * and roadside-stop state machines. Loaded after roam.js and game.js.
 */
'use strict';
(()=>{
  if(typeof Patrol==='undefined'||typeof Highway==='undefined')return;
  if(Patrol.prototype.highwayStopSignalInstalled)return;
  Patrol.prototype.highwayStopSignalInstalled=true;
  const TOLL_LIMIT_KMH=20;
  const TOLL_MARGIN_KMH=3;
  const TOLL_CONFIRM_SECONDS=.9;

  // Check only the six actual entry/exit connectors, not nearby city streets.
  function atTollPlaza(g){
    if(!g||g.reverse||!Number.isFinite(g.x)||!Number.isFinite(g.z)||!Number.isFinite(g.yaw))return false;
    const x=Math.abs(g.x),nearest=Math.round(g.z/252)*252;
    return x>=318&&x<=371&&Math.abs(nearest)<=252&&Math.abs(g.z-nearest)<=9.5&&
      Math.abs(Math.sin(g.yaw))>.65;
  }
  function tollSpeeding(g){
    const gate=g.tollGate;
    return !!(g.roam&&g.seated&&!g.reverse&&atTollPlaza(g)&&
      !gate?.checking&&g.speed>(TOLL_LIMIT_KMH+TOLL_MARGIN_KMH)/3.6);
  }

  let panel=null,headline=null,detail=null,gesture=null;
  function ensurePanel(){
    if(panel)return panel;
    const race=document.getElementById('race');
    if(!race)return null;
    const css=document.createElement('style');
    css.textContent=`
      #highwayPoliceStopSignal[hidden]{display:none!important}
      #highwayPoliceStopSignal{position:fixed;left:50%;top:max(12%,44px);transform:translateX(-50%);
        z-index:11;display:flex;align-items:center;gap:10px;box-sizing:border-box;
        max-width:min(340px,76vw);min-width:215px;padding:9px 12px;border:2px solid #ffeb91;
        border-radius:12px;background:#181326ed;color:#fff;box-shadow:0 5px 23px #0009;
        pointer-events:none;font:700 13px/1.23 system-ui,sans-serif;letter-spacing:.02em}
      #highwayPoliceStopSignal .hp-hand{flex:none;display:grid;place-items:center;width:46px;height:46px;
        border-radius:50%;background:#ffda72;color:#200e17;font-size:29px;
        box-shadow:0 0 0 3px #f8f2d542}
      #highwayPoliceStopSignal .hp-copy{min-width:0}
      #highwayPoliceStopSignal strong{display:block;color:#ffe17d;font-size:13px;letter-spacing:.085em}
      #highwayPoliceStopSignal span.hp-detail{display:block;margin-top:4px;font-size:12px;font-weight:600}
      #highwayPoliceStopSignal[data-mode=stop] .hp-hand{animation:hpHalt 1.3s ease-in-out infinite}
      #highwayPoliceStopSignal[data-mode=warning]{border-color:#f2c75a;background:#211b22df}
      #highwayPoliceStopSignal[data-mode=warning] .hp-hand{background:#f5c85e}
      @keyframes hpHalt{50%{transform:rotate(-14deg) scale(1.05)}}
      @media (prefers-reduced-motion:reduce){#highwayPoliceStopSignal .hp-hand{animation:none!important}}
      @media(max-height:480px){#highwayPoliceStopSignal{top:46px;max-width:72vw;padding:5px 9px;min-width:0}
        #highwayPoliceStopSignal .hp-hand{width:34px;height:34px;font-size:21px}
        #highwayPoliceStopSignal strong{font-size:11px}
        #highwayPoliceStopSignal span.hp-detail{font-size:11px;margin-top:2px}}
    `;
    document.head.appendChild(css);
    panel=document.createElement('aside');panel.id='highwayPoliceStopSignal';panel.hidden=true;
    panel.setAttribute('role','status');panel.setAttribute('aria-live','polite');
    panel.innerHTML='<span class="hp-hand" aria-hidden="true">✋</span><span class="hp-copy"><strong></strong><span class="hp-detail"></span></span>';
    race.appendChild(panel);
    headline=panel.querySelector('strong');detail=panel.querySelector('.hp-detail');gesture=panel.querySelector('.hp-hand');
    return panel;
  }
  function paint(g,p,warning){
    const el=ensurePanel();if(!el)return;
    const enforcement=p.active&&p.reason==='Highway speeding';
    const show=g.roam&&g.seated&&(enforcement||warning);
    el.hidden=!show;
    if(!show)return;
    const zone=(p.highwayStopZone==='toll'||warning)?'TOLL PLAZA':'HIGHWAY';
    const stopped=!!(g.stopped||g.speed<.45),checked=!!p.stop;
    const mode=enforcement?'stop':'warning';
    el.dataset.mode=mode;
    const h=enforcement?zone+' POLICE · STOP':`TOLL PLAZA · ${TOLL_LIMIT_KMH} KM/H`;
    const d=enforcement?(checked?'Officer checking documents · Stay parked':
      stopped?'Keep stopped · Wait for the officer':'Pull over safely · Stop your vehicle'):
      'Reduce speed before the toll booths';
    if(headline.textContent!==h)headline.textContent=h;
    if(detail.textContent!==d)detail.textContent=d;
    const icon=enforcement?'✋':'⚠';if(gesture.textContent!==icon)gesture.textContent=icon;
  }
  const begin=Patrol.prototype.beginPursuit;
  Patrol.prototype.beginPursuit=function(g,reason){
    const newlyDispatched=!this.active;
    const result=begin.call(this,g,reason);
    if(reason==='Highway speeding'&&this.active){
      this.highwayStopZone=atTollPlaza(g)?'toll':'highway';
      if(newlyDispatched&&typeof g.emit==='function')g.emit('patrol-voice');
    }else if(reason!=='Highway speeding')this.highwayStopZone=null;
    return result;
  };
  const originalTick=Patrol.prototype.tick;
  Patrol.prototype.tick=function(g,dt,crossedSignal){
    const speeding=tollSpeeding(g);
    if(!speeding){this.tollSpeedDuration=0;this.tollSpeedReported=false}
    else if(!this.tollSpeedReported){
      this.tollSpeedDuration=(this.tollSpeedDuration||0)+Math.max(0,dt||0);
      if(this.tollSpeedDuration+1e-8>=TOLL_CONFIRM_SECONDS){
        this.tollSpeedReported=true;
        if(!this.active)this.beginPursuit(g,'Highway speeding');
      }
    }
    const result=originalTick.call(this,g,dt,crossedSignal);
    paint(g,this,speeding&&!this.active);
    return result;
  };
  // Expose read-only diagnostics for regression tests, not for game logic.
  Object.defineProperty(globalThis,'HighwayStopSignal',{value:Object.freeze({atTollPlaza,tollSpeeding,TOLL_LIMIT_KMH}),configurable:false});
})();
