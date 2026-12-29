// City Life profile. Original Free Roam and Driver Career saves have their own keys.
(() => {
 'use strict';
 const key='escape-city.life.profile.1', mirror=key+'.backup';
 const isObject=v=>v&&typeof v==='object'&&!Array.isArray(v);
 const amount=n=>Number.isSafeInteger(n)&&n>=0;
 const week=()=>Math.floor((Date.now()+259200000)/604800000);
 function blank(){
   return {version:1,cash:900,xp:0,bank:0,owned:[0],car:0,city:{},jobs:{},tours:{},cars:{},ledger:[],badges:[],
     completed:0,metres:0,weekly:{id:week(),count:0,metres:0,paid:false},last:'home'};
 }
 function parse(raw){
   const v=JSON.parse(raw);
   if(!isObject(v)||v.version!==1||![v.cash,v.xp,v.bank,v.completed].every(amount)||
      !Array.isArray(v.owned)||!v.owned.includes(0)||!v.owned.includes(v.car)||
      !v.owned.every(x=>amount(x)&&x<=3)||!Array.isArray(v.ledger)||!Array.isArray(v.badges)||
      ![v.city,v.jobs,v.cars,v.tours,v.weekly].every(isObject)||!Number.isFinite(v.metres))throw Error('Invalid profile');
   return {...blank(),...v};
 }
 function load(notice){
   let s=blank(),raw=null,locked=false,recovered=false,lastWarning='';
   function warn(text){if(lastWarning!==text){lastWarning=text;notice(text)}}
   try{
     raw=localStorage.getItem(key);
     if(raw!==null || localStorage.getItem(mirror)!==null){
       try{s=parse(raw)}
       catch{
         let prior;
         try{prior=JSON.parse(raw)}catch{}
         if(prior?.version>1)throw Error('Newer profile');
         s=parse(localStorage.getItem(mirror));recovered=true;
       }
     }
   }catch{locked=true;warn('Profile unavailable. Playing as a guest. Original data left intact.')}
   if(recovered)notice('Career recovered from the backup.');
   function persist(){
     if(locked)return false;
     try{
       if(localStorage.getItem(key)!==raw){locked=true;warn('Progress changed in another tab. Reload before continuing.');return false}
       const next=JSON.stringify(s);
       if(next===raw)return true;
       parse(next);
       localStorage.setItem(key,next);
       raw=next;
       try{localStorage.setItem(mirror,next)}catch{warn('Backup unavailable. Check free storage.')}
       return true;
     }catch{warn('Career could not be saved. Check storage.');return false}
   }
   function rotate(){
     if(s.weekly.id!==week())s.weekly={id:week(),count:0,metres:0,paid:false};
     return s.weekly;
   }
   const challenge=()=>['Finish 3 activities','Drive 2 km','Finish 4 activities'][rotate().id%3];
   function record(delta,label){
     s.ledger.unshift({delta,label:String(label).slice(0,80),time:Date.now()});
     s.ledger.length=Math.min(24,s.ledger.length);
   }
   function badge(name){
     if(s.badges.includes(name))return false;
     s.badges.push(name);return true;
   }
   function milestones(){
     const w=rotate(),i=w.id%3;
     if(s.completed)badge('First payday');
     if(s.metres>=1000)badge('City explorer');
     if(s.xp>=500)badge('Seasoned driver');
     if(s.owned.length>1)badge('Collector');
     if(s.tours.licence)badge('Licensed driver');
     if(s.tours.photos?.length>=3)badge('City photographer');
     if(s.tours.found?.length>=3)badge('Treasure seeker');
     if(!w.paid && (i===1?w.metres>=2000:w.count>=(i===0?3:4))){
       w.paid=true;s.cash+=250;s.xp+=80;record(250,'Weekly challenge');badge('Weekly winner');persist();
       notice('Weekly challenge complete · +250 cr · +80 XP');
     }
   }
   function earn(cash,xp,label){
     if(!amount(cash)||!amount(xp)||!amount(s.cash+cash)||!amount(s.xp+xp))return false;
     s.cash+=cash;s.xp+=xp;record(cash,label);
     if(xp>0){s.completed++;rotate().count++}
     notice(label+' · +'+cash+' cr'+(xp?' · +'+xp+' XP':''));
     milestones();persist();return true;
   }
   function spend(n,label){
     if(!amount(n)||n>s.cash){notice('Insufficient credits. Try a free activity.');return false}
     s.cash-=n;record(-n,label);persist();return true;
   }
   function transfer(n){
     if(!Number.isSafeInteger(n)||n>s.cash||-n>s.bank)return false;
     s.cash-=n;s.bank+=n;record(-n,n>0?'Deposit':'Withdrawal');persist();return true;
   }
   function travel(m){
     if(m>0&&m<12){s.metres+=m;rotate().metres+=m}
   }
   return {save:s,persist,earn,spend,transfer,travel,milestones,challenge,badge,
     status:()=>locked?'Guest session':lastWarning?'Check storage':'Autosave on'};
 }
 window.LifeProfiles={load};
})();
