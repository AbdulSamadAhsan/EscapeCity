const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(f,'utf8');
const node={querySelector:()=>node,querySelectorAll:()=>[],createElement:()=>({...node,dataset:{},style:{}}),getElementById:()=>node,body:{dataset:{release:"2.4.19"}},children:[],appendChild(){},append(){},setAttribute(){},addEventListener(){},style:{},classList:{add(){}}};
node.firstElementChild=node.lastElementChild=node;
node.textContent=read('web/index.html').match(/release-label.>([^<]+)/)[1];
const ctx=vm.createContext({localStorage:{},console,document:node,performance,matchMedia:()=>({matches:false}),navigator:{},innerHeight:450,innerWidth:800,addEventListener(){},setTimeout,clearTimeout});ctx.window=ctx;
for(const [,file] of read('web/index.html').matchAll(/<script src="([\w-]+\.js)/g)){
 if(/^(game|sound|host)\.js/.test(file))continue;
 vm.runInContext(read('web/'+file),ctx,{filename:file});
}
let data;
ctx.gl=new Proxy({bufferData:(target,buf)=>data=buf},{get:(t,k)=>t[k]||(()=>true)});
vm.runInContext("new CityMesh({getContext:()=>gl})",ctx);
assert(data.every(Number.isFinite));
console.log(data.byteLength, data.length/7);
fs.writeFileSync(process.argv[2],Buffer.from(data.buffer));
