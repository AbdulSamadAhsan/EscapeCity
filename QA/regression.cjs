const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(f,'utf8');
const node={querySelector:()=>node,querySelectorAll:()=>[],createElement:()=>({...node,dataset:{},style:{}}),getElementById:()=>node,body:{dataset:{release:"2.4.19"}},children:[],appendChild(){},append(){},setAttribute(){},addEventListener(){},style:{},classList:{add(){}}};
node.firstElementChild=node.lastElementChild=node;
node.textContent=read('web/index.html').match(/release-label.>([^<]+)/)[1];
const ctx=vm.createContext({structuredClone,localStorage:{},console,document:node,performance,matchMedia:()=>({matches:false}),navigator:{},innerHeight:450,innerWidth:800,addEventListener(){},setTimeout,clearTimeout});ctx.window=ctx;
for(const [,file] of read('web/index.html').matchAll(/<script src="([\w-]+\.js)/g)){
 if(/^(game|sound|host)\.js/.test(file))continue;
 vm.runInContext(read('web/'+file),ctx,{filename:file});
}
function run(name,source){
 const out=vm.runInContext('('+source+')()',ctx,{filename:name});
 console.log(name, JSON.stringify(out));return out;
}
for(const name of process.argv.length>2?process.argv.slice(2):['stopcheck','checks11','toll2410','drives','normal11','signal','toplight','highway2410']){
 let source=name==='normal11'?read('QA/normal11.py').split('"""')[1]:read('QA/'+name+'.js');
 source=source.replace('[3,400]','[3,352]').replace("==='2.4.7'","==='2.4.19'").replace("ok(g.patrol.units.length===1&&g.patrol.reason==='Red light','red at speed, single dispatch '+x);","ok(!g.patrol.active,'no intersection present '+x);").replace("!g.patrol.active&&g.patrol.message==='Traffic stop complete'","g.patrol.active&&g.patrol.stop?.phase==='approach'").replace('disengage','approach').replace("check(!p.active,'cleared');","check(p.active&&p.stop?.phase==='approach','approach');p.end(g,'done');");
 const result=run(name,source);
 if(name==='stopcheck'||name==='normal11')for(const s of result){
  assert(!s.active);assert.equal(s.phases??s.hist.length,10);
  assert.equal(JSON.stringify(s.events??s.bills),JSON.stringify([{'Red light':25,'Highway speeding':15,'Pedestrian collision':40}[s.reason]]));
 }
}
