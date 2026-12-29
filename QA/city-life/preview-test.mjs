import { createServer } from 'node:http';
import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../../api/room.mjs';
test('preview room adapter accepts streamed and parsed input',async()=>{
 const s=createServer(async(req,res)=>{
   if(req.url.includes('parsed')){
     let body='';for await(const part of req)body+=part;
     req.body=JSON.parse(body);
   }
   handler(req,res)
 });
 await new Promise(r=>s.listen(0,'127.0.0.1',r));
 try {
   const call=async(op,path='')=>(await fetch('http://127.0.0.1:'+s.address().port+'/api/room'+path,
    {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(op)})).json();
   const one=await call({op:'create'});assert.ok(one.host);
   const two=await call({op:'join',code:one.code},'?parsed');assert.equal(two.players.length,2);
 } finally{s.close()}
});
