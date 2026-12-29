/* Optional CrazyGames UX and on-foot 360-degree default. Do not alter existing game saves. */
(function review(){
  'use strict';
  const KEY='ecd_review_2427_first_drive';
  const walkingHistory=new WeakMap();
  const TWO_D=new Set(['Top down','Angled map','North map']);
  let tip=null,shown=false,tipTimer=null,activations=0;
  function applyWalkingDefault(vehicle){
    if(!vehicle?.roam)return false;
    const onFoot=vehicle.driver==='out';
    const before=walkingHistory.get(vehicle)===true;
    if(onFoot&&!before&&!vehicle.mapView&&!TWO_D.has(vehicle.world?.camera)){
      vehicle.orbitMode=true;vehicle.orbitAngle=0;vehicle.cam=vehicle.yaw;
      activations++;
    }
    walkingHistory.set(vehicle,onFoot);
    return onFoot&&!before;
  }
  function installCamera(){
    if(typeof Cruise!=='function'||typeof Cruise.prototype.step!=='function')return false;
    if(Cruise.prototype.__ecdWalkDefault2427)return true;
    const original=Cruise.prototype.step;
    Object.defineProperty(Cruise.prototype,'__ecdWalkDefault2427',{value:true});
    Cruise.prototype.step=function(...args){
      const result=original.apply(this,args);
      applyWalkingDefault(this);
      return result;
    };
    return true;
  }
  const dismissed=()=>{try{return sessionStorage.getItem(KEY)==='yes'}catch{return false}};
  const markDismissed=()=>{try{sessionStorage.setItem(KEY,'yes')}catch{}};
  function dismiss(){
    if(tip)tip.hidden=true;
    if(tipTimer)clearTimeout(tipTimer);
    tipTimer=null;
    markDismissed();
  }
  function showGameplayHint(){
    const race=document.getElementById('race');
    if(!race||!tip)return;
    // Never leave the previous mode's instructions over the next drive.
    if(race.hidden){if(!tip.hidden)dismiss();return}
    if(shown||dismissed())return;
    const roam=race.classList.contains('cruise'),touch=matchMedia('(pointer:coarse)').matches;
    const goal=tip.querySelector('b'),keys=tip.querySelector('small');
    goal.textContent=roam?'Explore city · Follow GPS':race.classList.contains('endless')?'Endless · Dodge traffic':'Dodge traffic · Reach the exit';
    keys.textContent=touch?(roam?'Hold Gas · Steer with arrows · Pause for GPS':'Hold Gas · Tap arrows · Reach the exit'):
      (roam?'↑ / W Drive · ← → Steer · On foot drag to look 360°':'↑ / W Accelerate · ← → Steer · Space to boost');
    shown=true;tip.hidden=false;tipTimer=setTimeout(dismiss,9500);
  }
  function initHint(){
    const race=document.getElementById('race');if(!race||tip)return;
    tip=document.createElement('aside');
    tip.id='ecd-review-hint';
    tip.hidden=true;
    tip.setAttribute('aria-label','Quick driving instructions');
    tip.innerHTML='<div class="ecd-review-content"><b>Reach the exit</b><small>↑ Accelerate · ← → Steer</small></div><button type="button" aria-label="Skip driving tips">Skip ×</button>';
    race.appendChild(tip);
    tip.querySelector('button').addEventListener('click',dismiss);
    const observer=new MutationObserver(showGameplayHint);
    observer.observe(race,{attributes:true,attributeFilter:['hidden','class']});
    showGameplayHint();
  }
  function installCSS(){
    if(document.getElementById('ecd-review-style'))return;
    const css=document.createElement('style');css.id='ecd-review-style';
    css.textContent=`
      #ecd-review-hint[hidden]{display:none!important}
      #ecd-review-hint{position:absolute;z-index:22;left:50%;top:18%;transform:translateX(-50%);
        width:min(460px,85%);min-height:52px;padding:10px 12px;display:flex;align-items:center;
        justify-content:space-between;gap:10px;border:1px solid #a8f4da;border-radius:13px;
        background:rgba(8,31,48,.91);box-shadow:0 8px 24px #071b2d88;color:#fff;
        pointer-events:none;text-align:left;font:700 14px/1.35 system-ui,sans-serif}
      #ecd-review-hint .ecd-review-content{display:flex;flex-direction:column;gap:4px;min-width:0}
      #ecd-review-hint b{color:#ffdc84;font-size:14px;line-height:1.25}
      #ecd-review-hint small{color:#d7f7f2;font-size:12px;line-height:1.35}
      #ecd-review-hint button{border:1px solid #83bbbd;background:#193e50;color:#fff;
        font:700 12px/1 system-ui,sans-serif;min-width:58px;min-height:34px;border-radius:9px;
        padding:7px;pointer-events:auto;cursor:pointer;touch-action:manipulation}
      #ecd-review-hint button:focus-visible{outline:3px solid #ffdf89;outline-offset:3px}
      @media(max-width:720px){#ecd-review-hint{top:13%;padding:6px 8px;min-height:42px}
        #ecd-review-hint b{font-size:12px}#ecd-review-hint small{font-size:11px}
        #ecd-review-hint button{font-size:11px;min-width:50px;min-height:32px}}
      @media(max-height:490px) and (orientation:landscape){
        #ecd-review-hint{top:calc(var(--inset) + var(--size) + 6px);width:min(390px,62%);padding:5px 7px;min-height:40px}
      }
      @media(prefers-reduced-motion:reduce){#ecd-review-hint{transition:none}}
    `;
    document.head.appendChild(css);
  }
  function initialize(){
    if(!document.documentElement.lang)document.documentElement.lang='en';
    installCamera();installCSS();initHint();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',initialize,{once:true});
  else initialize();
  window.ECDReview2427=Object.freeze({
    version:'2.4.27',
    status:()=>({cameraPatched:typeof Cruise==='function'&&!!Cruise.prototype.__ecdWalkDefault2427,
      walkActivations:activations,hintVisible:!!tip&&!tip.hidden,hintShown:shown,
      language:document.documentElement.lang,release:document.body?.dataset.release}),
    testWalkingTransition:applyWalkingDefault
  });
})();
