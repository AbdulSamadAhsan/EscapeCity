const fs=require('fs'),path=require('path'),vm=require('vm');
module.exports=(dir)=>{
const read=f=>fs.readFileSync(path.join(dir,f),'utf8');
const release=read('career.html').match(/data-release="([^"]+)"/)[1];
const node={querySelector:(s)=>s.includes("meta[")?null:node,querySelectorAll:()=>[],createElement:()=>({...node,dataset:{},style:{}}),getElementById:()=>node,body:{dataset:{release}},children:[],appendChild(){},append(){},setAttribute(){},addEventListener(){},insertAdjacentHTML(){},style:{setProperty(){}},classList:{add(){},contains(){return false},toggle(){},remove(){}},dataset:{}};
node.head=node.firstElementChild=node.lastElementChild=node;
node.textContent=release;node.documentElement={lang:'en'};node.readyState='loading';
const store=new Map(),storeApi={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)};
const ctx=vm.createContext(vm.constants.DONT_CONTEXTIFY);Object.assign(ctx,{structuredClone,localStorage:storeApi,sessionStorage:storeApi,console,document:node,performance,matchMedia:()=>({matches:false}),navigator:{},innerHeight:450,innerWidth:800,addEventListener(){},setTimeout,clearTimeout,URL,URLSearchParams,location:new URL('http://127.0.0.1/')});ctx.parent=ctx.window=ctx;
const run=(src,filename='QA')=>vm.runInContext(src,ctx,{filename,timeout:600000});
run('let rngSeed=43; Math.random=()=>((rngSeed=Math.imul(1664525,rngSeed)+1013904223>>>0)/4294967296)');
for(const [,file] of read('career.html').matchAll(/<script src="([\w.-]+\.js)/g)){
 if(/^(game|native|adventure-loader|optional-modes|fuel-experience|cl-drive)\.js/.test(file))continue;
 run(read(file),file);
}
return {run,ctx,read};
};
