// Real gameplay recorder for Escape City Drift. Never reads an existing video.
import {chromium} from 'playwright';
import fs from 'node:fs/promises';
await fs.mkdir('trailer-output',{recursive:true});
const browser=await chromium.launch({headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--ignore-gpu-blocklist','--disable-dev-shm-usage']});
const ctx=await browser.newContext({viewport:{width:1280,height:720},recordVideo:{dir:'trailer-output',size:{width:1280,height:720}}});
const page=await ctx.newPage();
const pause=ms=>new Promise(r=>setTimeout(r,ms));
const checks=[];
async function click(sel) {const b=page.locator(sel).first();if(!await b.isVisible().catch(()=>false))return false;await b.click({timeout:4000}).catch(()=>{});return true;}
async function setup() {
 await page.goto('https://escape-city-drift.vercel.app/',{waitUntil:'domcontentloaded',timeout:60000});
 await page.locator('#home').waitFor({timeout:25000});await pause(1400);
 await page.evaluate(()=>{
  const e=document.createElement('div');e.setAttribute('aria-hidden','true');
  e.innerHTML='<div style="position:absolute;top:14px;left:20px;font-size:23px;font-weight:bold">ESCAPE CITY DRIFT <span style="color:#70edff;font-size:15px"> · TRAILER PART 1</span></div><div style="position:absolute;bottom:10px;left:2%;width:96%;padding:10px 18px;box-sizing:border-box;background:#07152bdd;border:1px solid #75f0ff88;border-radius:8px;display:flex;justify-content:space-between;gap:15px;font-size:16px"><strong>Developed by Syed Abdul Samad Ahsan</strong><strong style="color:#ffe096">Launch Date Coming Soon</strong></div>';
  e.style.cssText='position:fixed;z-index:2147483647;inset:0;pointer-events:none;font:700 18px Arial,sans-serif;color:white;text-shadow:0 2px 7px black';
  document.body.appendChild(e);
 });
}
async function enter(mode) {
 await setup();
 if(!await click('#home [data-go="'+mode+'"]'))throw Error('Cannot find '+mode);
 if(mode==='roam'){await pause(600);await click('button[data-go="fresh"]');}
 await page.locator('#race:not([hidden])').waitFor({timeout:20000});
}
async function drive(ms,turns=false) {
 const end=Date.now()+ms;
 while(Date.now()<end) {
  await click('#overlay:not([hidden]) [data-go="retry"]');
  await click('#overlay:not([hidden]) [data-go="resume"]');
  await click('#overlay:not([hidden]) [data-go="start"]');
  await page.keyboard.down('ArrowUp');
  const n=Math.min(5000,Math.max(1,end-Date.now()));
  if(turns) {
   await page.keyboard.down('ArrowLeft');await pause(n*.13);await page.keyboard.up('ArrowLeft');await pause(n*.36);
   await page.keyboard.down('ArrowRight');await pause(n*.12);await page.keyboard.up('ArrowRight');await pause(n*.39);
  }else await pause(n);
  await page.keyboard.up('ArrowUp');
 }
}
async function check(label) {
 const o=await page.evaluate(()=>({shown:!document.querySelector('#race')?.hidden,width:document.querySelector('#street')?.width||0,height:document.querySelector('#street')?.height||0}));
 checks.push({label,...o});console.log(label,JSON.stringify(o));
}
let file;
try {
 await enter('start');await drive(60000,true);await check('arcade driving');
 await enter('roam');await drive(65000,true);await check('free roam');
 await enter('roam');await click('#cab');await drive(18000);
 await page.keyboard.press('g').catch(()=>{});await pause(5000);await click('#overlay:not([hidden]) [data-go="back"]');
 await click('#overlay:not([hidden]) [data-go="resume"]');await drive(25000,true);await check('taxi and GPS');
 await setup();await click('#home [data-go="garage"]');await pause(1500);
 for(const i of [0,1,2,3,4]){await click('button[data-go="model-'+i+'"]');await pause(2500);}
 await pause(2500);
 await enter('start');await drive(31000,true);await check('final arcade section');
 if(checks.filter(x=>x.shown&&x.width>0&&x.height>0).length<3)throw Error('Did not verify gameplay in 3 scenes. Refusing to publish.');
 await fs.writeFile('trailer-output/capture-report.json',JSON.stringify({gameUrl:'https://escape-city-drift.vercel.app/',checks},null,2));
}finally{await page.close().catch(()=>{});await ctx.close().catch(()=>{});await browser.close().catch(()=>{});}
const list=(await fs.readdir('trailer-output')).filter(x=>x.endsWith('.webm'));
if(!list.length)throw Error('No video produced');
await fs.copyFile('trailer-output/'+list[0],'trailer-output/raw-gameplay.webm');
console.log('New gameplay capture complete');
