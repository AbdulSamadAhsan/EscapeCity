// City Life invite rooms. Run "node tools/server.mjs" from a trusted machine.
// Sessions are deliberately ephemeral. No career progress or chat is accepted here.
import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { stat, realpath } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { randomBytes, randomInt } from 'node:crypto';

const names = ['Falcon', 'Coral', 'Nimbus', 'Comet', 'Atlas', 'Tango'];
const messages = ['Ready!', 'Follow me', 'Your turn', 'Good drive!', 'Taking a break'];
const validModes = ['drive', 'race', 'relay', 'park'];
const interval = 60_000;
const key = () => Array.from({length: 8}, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[randomInt(32)]).join('');
const distance = (a,b) => Math.hypot(a.x - b.x, a.y - b.y);
const poseOK = p => p && ['x','y','a','speed'].every(k => Number.isFinite(p[k]))
  && Math.max(Math.abs(p.x),Math.abs(p.y)) <= 10000 && Math.abs(p.a) <= 1e5 && Math.abs(p.speed) <= 500;
const point = ({x,y}) => ({x,y});
const mime = {
  '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.css':'text/css',
  '.svg':'image/svg+xml', '.json':'application/json', '.txt':'text/plain', '.mp3':'audio/mpeg',
  '.ttf':'font/ttf', '.woff2':'font/woff2', '.webp':'image/webp', '.png':'image/png',
  '.jpg':'image/jpeg', '.ico':'image/x-icon', '.wasm':'application/wasm', '.mp4':'video/mp4',
  '.webmanifest':'application/manifest+json'
};
function reset(room, mode='drive') {
  room.mode = mode;
  room.round++;
  room.progress = 0;
  room.lastDriver = null;
  room.started = 0;
  room.elapsed = 0;
  room.standings = [];
  for (const p of room.users.values()) Object.assign(p, {started:0, gate:0, parked:0});
}

function depart(room, token) {
  room.users.delete(token);
  if (room.owner === token) room.owner = room.users.keys().next().value;
  if (room.lastDriver === token) room.lastDriver = null;
  if (room.mode === 'relay' && room.users.size < 2 && !room.elapsed) reset(room);
}

function advance(room, token, p, now) {
  const {mode, gates} = room;
  if (mode === 'drive') return;
  const relay = mode === 'relay';
  const gate = gates[relay ? room.progress : p.gate];
  if (!gate || (relay && token === room.lastDriver)) return;
  const d = distance(p.pose,gate);
  if (mode === 'park') {
    const aligned = Math.abs(Math.cos(p.pose.a - gate.a)) > .945;
    if (d > 2.5 || Math.abs(p.pose.speed) > .45 || !aligned) { p.parked=0; return; }
    if (!p.parked) p.parked = now;
    if (now - p.parked < 1100) return;
    p.parked = 0;
  } else if (d > (relay ? 6 : 9) || (relay && Math.abs(p.pose.speed) > 1)) return;
  if (relay) {
    if (!room.started) room.started = now;
    room.progress++;
    room.lastDriver = token;
    if (room.progress === gates.length) room.elapsed = now - room.started;
    return;
  }
  if (!p.started) p.started = mode === 'park' ? now - 1100 : now;
  if (++p.gate === gates.length) {
    room.standings.push({name:p.name, ms:now-p.started});
    room.standings.sort((a,b)=>a.ms-b.ms);
    if (room.standings.length > 6) room.standings.length=6;
  }
}

export function createCityServer({root=fileURLToPath(new URL('../web/',import.meta.url)), clock=Date.now}={}) {
  const rooms = new Map(), rates = new Map();
  const rootPath = realpath(root).catch(()=>null);

  function sweep() {
    const now = clock();
    for (const [code,room] of rooms) {
      for (const [token,p] of room.users) if (now-p.last>interval) depart(room,token);
      if (!room.users.size) rooms.delete(code);
    }
    for (const [ip,r] of rates) if (now-r.at > interval) rates.delete(ip);
  }
  const cleaner = setInterval(sweep, 10_000);
  cleaner.unref();

  async function serve(req,res) {
    res.setHeader('X-Content-Type-Options','nosniff');
    const fail = (status,message) => {
      res.writeHead(status, {'Content-Type':'application/json','Cache-Control':'no-store'});
      res.end(JSON.stringify({error:message}));
    };
    const path = new URL(req.url,'http://localhost').pathname;
    if (path !== '/_city/v1') {
      if (!['GET','HEAD'].includes(req.method)) return fail(405,'GET required');
      const base = await rootPath;
      let file = decodeURIComponent(path === '/' ? '/index.html':path);
      if (!base || file.includes('\\') || file.includes('\0') || file.split('/').some(s=>s.startsWith('.')))
        return fail(404,'Not found');
      const actual = await realpath(resolve(base,'.'+file)).catch(()=>null);
      if (!actual || !actual.startsWith(base+sep) || !mime[extname(actual)]) return fail(404,'Not found');
      const stats = await stat(actual);
      if (!stats.isFile()) return fail(404,'Not found');
      res.writeHead(200, {'Content-Length':stats.size,'Content-Type':mime[extname(actual)],'Cache-Control':'no-cache'});
      if (req.method === 'HEAD') return res.end();
      return createReadStream(actual).on('error',()=>res.destroy()).pipe(res);
    }

    if (req.method !== 'POST' || req.headers['content-type']?.split(';')[0] !== 'application/json')
      return fail(405,'POST JSON required');
    if (req.headers.origin && !['https://'+req.headers.host,'http://'+req.headers.host].includes(req.headers.origin))
      return fail(403,'Invalid origin');
    if (req.headers['sec-fetch-site'] && !['same-origin','none'].includes(req.headers['sec-fetch-site']))
      return fail(403,'Invalid origin');
    if (+req.headers['content-length'] > 1024) return fail(413,'Request too large');
    const ip = req.socket.remoteAddress, now = clock();
    let bucket = rates.get(ip);
    if (!bucket || now-bucket.at >= 10_000) {
      if (!bucket && rates.size >= 4096) return fail(503,'Busy');
      rates.set(ip,bucket={at:now,count:0,entries:0});
    }
    if (++bucket.count>750) return fail(429,'Please wait a few seconds');
    let body = '';
    for await (const chunk of req) {
      body += chunk;
      if (body.length > 1024) return fail(413,'Request too large');
    }
    const m = JSON.parse(body);
    if (!m || typeof m.op!=='string') return fail(400,'Unknown operation');
    const entering = m.op==='create'||m.op==='join';
    let code = m.code, token = m.token;
    if (entering && ++bucket.entries > 20) return fail(429,'Please wait before joining another room');
    if (m.pose !== undefined && !poseOK(m.pose)) return fail(400,'Invalid pose');
    if (m.op==='create') {
      if (rooms.size>=250) return fail(503,'Room limit reached');
      do {code=key();} while(rooms.has(code));
      const room = {users:new Map(), gates:[], round:0};
      reset(room);
      rooms.set(code,room);
    }
    const room = rooms.get(code);
    if (!room) return fail(404,'Room not found or expired');
    if (entering) {
      const name = names.find(n=>![...room.users.values()].some(p=>p.name===n));
      if (!name) return fail(409,'Room is full');
      token = randomBytes(24).toString('hex');
      if (!room.users.size) room.owner = token;
      room.users.set(token,{name,last:now,started:0,gate:0,parked:0});
    }
    const p = room.users.get(token);
    if (!p || now-p.last > interval) return fail(401,'Session expired');
    const host = room.owner===token;
    if (m.op==='leave') {
      depart(room,token);
      if (!room.users.size) rooms.delete(code);
      res.writeHead(204);
      return res.end();
    }
    if (!entering && !['sync','mark','clear','start','undo','ping'].includes(m.op))
      return fail(400,'Unknown operation');
    if (!host && !entering && !['sync','ping'].includes(m.op)) return fail(403,'Host only');
    const at = clock();
    p.last=at;
    if (m.pose) {
      const {x,y,a,speed}=m.pose;
      // A large discontinuity can be a legitimate garage spawn. Do not let it
      // advance a competitive run, and wait for a stable position before scoring.
      if (p.pose && distance(m.pose,p.pose) > 35 + .18 * Math.min(at-p.posAt,1500)) {
        p.gate=0; p.started=0; p.parked=0; p.stableAt=at+1800;
      }
      p.pose={x,y,a,speed};
      p.posAt=at;
    }
    if (m.op==='ping') {
      if (!Number.isInteger(m.choice) || !messages[m.choice]) return fail(400,'Use a preset message');
      if (p.pingAt && at-p.pingAt<3000) return fail(409,'Wait three seconds between messages');
      p.pingAt=at;
      room.ping={at, text:p.name+' · '+messages[m.choice]};
    } else if (m.op==='start') {
      if (!validModes.includes(m.mode)) return fail(400,'Invalid event');
      if (m.mode!=='drive' && room.gates.length<2) return fail(409,'Record at least two stops first');
      if (m.mode==='relay' && room.users.size<2) return fail(409,'Delivery needs two drivers');
      reset(room,m.mode);
    } else if (['mark','clear','undo'].includes(m.op)) {
      if (room.mode!=='drive') return fail(409,'Finish this event first');
      if (m.op==='clear') room.gates=[];
      if (m.op==='undo') room.gates.pop();
      if (m.op==='mark') {
        if (!p.pose || !m.pose) return fail(409,'Drive in the city first');
        if (room.gates.length>=8) return fail(409,'All eight stops recorded');
        const last = room.gates.at(-1);
        if (last && distance(p.pose,last)<20) return fail(409,'Drive at least 20 m from the previous stop');
        room.gates.push({...point(p.pose),a:p.pose.a});
      }
    } else if (m.pose && !(p.stableAt>at)) advance(room,token,p,at);
    const drivers = [...room.users.values()];
    const response = {
      code, token:entering?token:undefined, host, name:p.name,
      players:drivers.map(driver=>driver.name),
      peers:drivers.filter(driver=>driver!==p && driver.pose && at-driver.posAt<7500)
        .map(driver=>({name:driver.name,...driver.pose})),
      gates:room.gates, round:room.round, mode:room.mode, scores:room.standings,
      progress:room.mode==='relay'?room.progress:p.gate, elapsed:room.elapsed,
      pass:room.mode==='relay' && room.lastDriver===token,
      last:room.users.get(room.lastDriver)?.name,
      ping:room.ping && at-room.ping.at<6000 ? room.ping : undefined
    };
    res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});
    res.end(JSON.stringify(response));
  }
  const server = createServer({requestTimeout:10000,headersTimeout:10000},(req,res)=>{
    serve(req,res).catch(()=>{
      if (!res.headersSent) res.writeHead(400);
      res.end();
    });
  });
  server.once('close',()=>clearInterval(cleaner));
  return server;
}
// Optional Node function for hosted play. Each instance has its own short-lived rooms.
// Use tools/city-life-server.mjs on one long-running Node instance for multiplayer sessions.
import { Readable } from 'node:stream';
const rooms = createCityServer();
export default function room(req,res) {
  // Some preview hosts pre-parse JSON, others give Node the raw request stream.
  const data=req.body;
  const source=data===undefined?req:Readable.from([typeof data==='string'||Buffer.isBuffer(data)?data:JSON.stringify(data)]);
  if(source!==req)Object.assign(source,{headers:req.headers,method:req.method,socket:req.socket});
  source.url='/_city/v1';
  rooms.emit('request',source,res);
}
