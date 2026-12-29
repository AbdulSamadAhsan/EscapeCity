// Optional Node function for hosted play. Each instance has its own short-lived rooms.
// Use tools/city-life-server.mjs on one long-running Node instance for multiplayer sessions.
import { createCityServer } from '../tools/city-life-server.mjs';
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
