'use strict';
// Preview-only QA. The original release snapshot and its strict verifier remain untouched.
// Run from the repository root. No network, browser profiles or dependencies.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const assert=require('node:assert/strict'),{createHash}=require('node:crypto');
const site=path.resolve(__dirname,'../site');
const read=f=>fs.readFileSync(path.join(site,f),'utf8');
const changed=new Set(['index.html','stage.js','ecd-roam-93e9e35ed2a0.js','ecd-host-pack-305ca41dd6cd-2590e0052777.js','weather-pack-c4f0963726a6.js']);
const original=JSON.parse(fs.readFileSync(path.join(__dirname,'site-2.4.27.json'),'utf8'));
const actual=fs.readdirSync(site,{recursive:true}).filter(n=>{
 const stat=fs.lstatSync(path.join(site,n));assert(!stat.isSymbolicLink(),'Unexpected symlink '+n);return stat.isFile();
}).map(n=>n.split(path.sep).join('/')).sort();
assert.deepEqual(actual,Object.keys(original).sort(),'Deployment paths changed');
assert.equal(actual.filter(n=>n.endsWith('.apk')).length,30);
assert.equal(actual.filter(n=>n.endsWith('.zip')).length,8);
let identical=0;
for(const n of actual){
 const digest=createHash('sha1').update(fs.readFileSync(path.join(site,n))).digest('hex');
 if(n==='ecd-game-mobile-horn-20440.js'){
  const source=read(n);
  new vm.Script(source,{filename:n});
  const guards=[["document.addEventListener('fullscreenchange',()=>{$('[data-go=fullscreen]').innerHTML=icon(document.fullscreenElement?'shrink':'expand')});","document.addEventListener('fullscreenchange',()=>{const button=$('[data-go=fullscreen]');if(button)button.innerHTML=icon(document.fullscreenElement?'shrink':'expand')});"],[" $('[data-go=fullscreen]').hidden=host.portal||!document.fullscreenEnabled;"," const fullscreenButton=$('[data-go=fullscreen]');if(fullscreenButton)fullscreenButton.hidden=host.portal||!document.fullscreenEnabled;"]];
  let restored=source;
  for(const [before,after] of guards){
   if(restored.includes(after))restored=restored.replace(after,before);
  }
  assert.equal(createHash('sha1').update(restored).digest('hex'),original[n],'Unexpected core JS change outside optional fullscreen guards');
 }else if(!changed.has(n)&&n!=='api/room.mjs')assert.equal(digest,original[n],'Unexpected change '+n);
 if(digest===original[n])identical++;
}
for(const n of changed)if(n.endsWith('.js'))new vm.Script(read(n),{filename:n});
console.log('PASS: unchanged baseline assets, 30 APKs, 8 ZIPs, modified JS parses; '+identical+' exact baseline hashes');
const html=read('index.html'),css=html.split('<style id="realism-preview-ui">')[1].split('</style>')[0];
assert(css.includes('#race #gear.reverse')&&css.includes('#race #power:not(.ready)'));
assert(css.includes('background:var(--lamp,#d5e5dc)'));
assert(html.includes('id="gear" data-go="gear" aria-keyshortcuts="R Shift+R"'));
assert(html.includes('id="gas" class="pedal" data-go="gas"'));
assert(html.includes('id="brake" class="pedal" data-go="brake"'));
assert(html.includes('data-release="2.4.27"'));
function between(src,a,b){
 const i=src.indexOf(a),j=src.indexOf(b,i+a.length);
 assert(i>=0&&j>i,'Source anchor missing: '+a);return src.slice(i,j);
}
const roam=read('ecd-roam-93e9e35ed2a0.js');
const ctx=vm.createContext({console,trafficService:()=>false});
vm.runInContext(between(roam,'class StreetBatch{','// The city and nearby actors each use one draw call per camera.')+'\nglobalThis.TestBatch=StreetBatch;',ctx);
const batch=new ctx.TestBatch();
for(let car=0;car<5;car++){
 const originalCar={roam:true,orbitMode:false,seated:true,car,bodyType:'car',steer:0,speed:10,world:{driver:'Classic'}};
 const baseline=batch.auto(originalCar,true);
 assert.equal(baseline,batch.auto({...originalCar,roam:false,orbitMode:true},true),'NPC receives different mesh');
 assert.equal(baseline,batch.auto({...originalCar,seated:false,orbitMode:true},true),'Empty car receives driver');
 let last;
 for(const steer of [-1,-.5,0,.5,1]){
  const carState=Object.freeze({...originalCar,orbitMode:true,steer});
  const mesh=batch.auto(carState,true);
  assert(mesh.length>baseline.length&&mesh.length-baseline.length<7*1800,'Unexpected player mesh size');
  assert.equal(mesh.length%7,0);assert(mesh.every(Number.isFinite),'Non-finite vertex');
  assert.equal(mesh,batch.auto(carState,true),'Mesh must be cached');
  if(last)assert.notEqual(mesh,last,'Distinct steering poses should have distinct cached mesh');
  last=mesh;
 }
}
assert(batch.cache.size<=640);
console.log('PASS: all five car models, five cached steering poses, finite vertices, NPC/empty cars retain base mesh');
function mockCanvas(){
 let depth=0,clips=0;const translations=[];
 const finite=(...v)=>{for(const x of v)if(typeof x==='number')assert(Number.isFinite(x),'Invalid canvas coordinate')};
 const grad=()=>({addColorStop:finite});
 const c={save(){depth++},restore(){assert(depth>0);depth--},translate(...v){finite(...v);translations.push(v)},clip(){clips++},createLinearGradient:grad,createRadialGradient:grad};
 const proxy=new Proxy(c,{get:(o,k)=>k in o?o[k]:finite});
 return {c:proxy,balanced:()=>assert.equal(depth,0),clips:()=>clips,translations};
}
const host=read('ecd-host-pack-305ca41dd6cd-2590e0052777.js');
const art=vm.createContext({window:{}});
vm.runInContext(between(host,'// Escape City — original projected bodywork.','// Original panoramic backdrops for Escape City.'),art);
for(let car=0;car<5;car++){
 for(const yaw of [-.8,0,.8]){
  const plain=mockCanvas(),player=mockCanvas();
  art.window.carArt(plain.c,car,0,0,180,yaw,0,false,false,0,'car',undefined,0,false);
  art.window.carArt(player.c,car,0,0,180,yaw,0,false,false,0,'car',undefined,0,false,'Classic');
  plain.balanced();player.balanced();assert.equal(player.clips(),plain.clips()+1);
 }
}
const stage=read('stage.js');
assert(stage.includes("g.headlights,occupant].join(':')")&&stage.match(/g\.headlights,occupant\);/g)?.length===2);
console.log('PASS: rear-window player artwork stays clipped; cached and moving player paths use occupant state');
const weather=read('weather-pack-c4f0963726a6.js');
const cockpit=vm.createContext({CityWeather:{wipe:()=>0}});
vm.runInContext(between(weather,'globalThis.Cockpit=(()=>{','// North Beacon'),cockpit);
for(const [w,h] of [[1280,720],[844,390],[390,844]]){
 const hands=[];
 for(const steer of [-1,0,1]){
  const mock=mockCanvas(),g=Object.freeze({steer,speed:10,settings:Object.freeze({effects:true}),world:Object.freeze({driver:'Jade'})});
  cockpit.Cockpit.draw({w,h,c:mock.c},g);mock.balanced();
  hands.push(mock.translations.slice(-2));assert.equal(hands.at(-1).length,2);
 }
 assert.notDeepEqual(hands[0],hands[2]);
}
console.log('PASS: cockpit grip coordinates follow steering at desktop and mobile viewport sizes (mock canvas, not a browser)');
console.log('NOTE: screenshots, physical-device input, Android compatibility, FPS and real WebGL visuals require separate browser/device testing.');
