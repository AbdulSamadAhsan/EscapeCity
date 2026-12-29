const FILES={"1":"01-arcade-highway-3d.png","2":"02-arcade-ramp-road-3d.png","3":"03-free-roam-city-3d.png","4":"04-free-roam-360-car-camera.png","5":"05-walking-360-third-person.png","6":"06-walking-360-rotated.png"};
const BASE="https://oorkgpe7vvrbkp97.public.blob.vercel-storage.com/escape-city-drift/actual-3d-screenshots/3dshots/";
export default async function handler(req,res){
 if(req.method!=="GET")return res.status(405).json({error:"Method not allowed"});
 const id=String(req.query?.image||"");
 if(!Object.prototype.hasOwnProperty.call(FILES,id))return res.status(404).json({error:"Unknown screenshot"});
 const filename=FILES[id];
 try{
  const response=await fetch(BASE+filename,{redirect:"error",signal:AbortSignal.timeout(25000)});
  if(!response.ok)return res.status(502).json({error:"Screenshot unavailable"});
  const bytes=Buffer.from(await response.arrayBuffer());
  if(bytes.length<1000||bytes.length>3000000||bytes.subarray(0,8).toString("hex")!=="89504e470d0a1a0a")
    return res.status(502).json({error:"Invalid PNG"});
  res.setHeader("Content-Type","image/png");
  res.setHeader("Content-Disposition", 'attachment; filename="'+filename+'"');
  res.setHeader("Cache-Control","public, max-age=3600");
  res.setHeader("Content-Length",String(bytes.length));
  return res.status(200).end(bytes);
 }catch(e){console.error("3D screenshot download failed",e?.name);return res.status(502).json({error:"Download temporarily unavailable"})}
}