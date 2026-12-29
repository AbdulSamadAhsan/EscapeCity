// Run with "node --test QA/city-life/network-test.mjs". Uses only loopback and built-ins.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {createCityServer} from '../../tools/city-life-server.mjs';

async function setup(t) {
  let time = 50000;
  const server=createCityServer({clock:()=>time});
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>server.close());
  const root='http://127.0.0.1:'+server.address().port;
  async function send(msg, status=200, headers={}) {
    const r=await fetch(root+'/_city/v1',{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(msg)});
    assert.equal(r.status,status, JSON.stringify(msg));
    if(status===200)return r.json();
  }
  function client(room) {
    return (op,data={},status)=>send({code:room.code,token:room.token,op,...data},status);
  }
  const host=await send({op:'create'});
  const first=client(host);
  const peer=await send({op:'join',code:host.code});
  const second=client(peer);
  return {host,peer,first,second,send,add:ms=>{time+=ms;}};
}
const pose=(x=0,speed=0,a=0)=>({x,y:0,a,speed});

test('invite, positions, host handover, isolation and expiration',async t=>{
  const {first,second,host,peer,send,add}=await setup(t);
  assert.notEqual(host.token,peer.token);
  assert.notEqual(host.name,peer.name);
  assert.equal(host.code.length,8);
  const sync=await first('sync',{pose:pose(10)});
  assert.equal(sync.token,undefined);
  const theirs=await second('sync',{pose:pose(30)});
  assert.deepEqual(theirs.peers,[{name:host.name,...pose(10)}]);
  assert.deepEqual((await first('sync')).peers,[{name:peer.name,...pose(30)}]);
  const other=await send({op:'create'});
  assert.deepEqual(other.players,[other.name]);
  assert.deepEqual(other.peers,[]);
  await send({op:'sync',token:host.token,code:other.code},401);
  await second('mark',{pose:pose()},403);
  await second('ping',{choice:0});
  assert.equal((await first('sync')).ping.text,peer.name+' · Ready!');
  await second('ping',{choice:1},409);
  await first('ping',{choice:'anything'},400);
  add(6500);
  assert.equal((await first('sync')).ping,undefined);
  await first('leave',{},204);
  assert.equal((await second('sync')).host,true);
  await first('sync',{},401);
  add(61000);
  await second('sync',{},401);
});

test('gates, competitive time trial, parking alignment and cooperative relay', async t=>{
  const {first,second,host,add}=await setup(t);
  await first('start',{mode:'race'},409);
  await first('mark',{pose:pose()});
  await first('mark',{pose:pose(2)},409);
  await first('mark',{pose:pose(25)});
  await first('start',{mode:'race'});
  assert.equal((await first('sync',{pose:pose(25)})).progress,0);
  assert.equal((await first('sync',{pose:pose()})).progress,1);
  add(2300);
  const done=await first('sync',{pose:pose(25)});
  assert.equal(done.progress,2);
  assert.deepEqual(done.scores,[{name:host.name,ms:2300}]);
  assert.equal((await second('sync')).progress,0);
  assert.equal((await second('sync')).scores[0].ms,2300);
  await first('start',{mode:'park'});
  await first('sync',{pose:pose()});
  add(1200);
  assert.equal((await first('sync',{pose:pose(0,0,Math.PI/2)})).progress,0);
  await first('sync',{pose:pose()});
  add(1200);
  assert.equal((await first('sync',{pose:pose()})).progress,1);
  await first('sync',{pose:pose(25)});
  add(1200);
  assert.equal((await first('sync',{pose:pose(25)})).progress,2);
  await first('start',{mode:'relay'});
  await first('sync',{pose:pose()});
  add(1300);
  const waiting=await first('sync',{pose:pose(25)});
  assert.equal(waiting.pass,true);
  assert.equal(waiting.progress,1);
  assert.equal((await second('sync',{pose:pose(25,10)})).progress,1);
  assert.equal((await second('sync',{pose:pose(25)})).elapsed,1300);
  await first('start',{mode:'drive'});
  assert.equal((await first('undo')).gates.length,1);
  assert.equal((await first('clear')).gates.length,0);
});

test('six-driver limit, origin, size, input and rate controls',async t=>{
  const {first,host,send}=await setup(t);
  await first('sync',{pose:pose(20000)},400);
  await first('sync',{pose:pose('100')},400);
  await first('start',{mode:'unknown'},400);
  await send({op:'create'},403,{Origin:'https://invalid.example'});
  await send({op:'JOIN'},405,{'Content-Type':'text/plain'});
  await send({op:'create',extra:'x'.repeat(1100)},413);
  const join={op:'join',code:host.code};
  for(let i=0;i<4;i++)await send(join);
  for(let i=0;i<14;i++)await send(join,409);
  await send(join,429);
});
