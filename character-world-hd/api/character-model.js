// Optional Vercel Node function for K2 Character World.
// Set MESHY_API_KEY and K2_CHARACTER_TOKEN as private environment variables.
const {timingSafeEqual}=require('node:crypto');
const API='https://api.meshy.ai/openapi/v2';
const allowed=process.env.K2_ALLOWED_ORIGIN||'https://sportomax1.github.io';
function equal(a,b){const x=Buffer.from(a||''),y=Buffer.from(b||'');return x.length===y.length&&x.length>0&&timingSafeEqual(x,y)}
module.exports=async(req,res)=>{
 const origin=req.headers.origin;
 res.setHeader('Cache-Control','no-store');
 res.setHeader('Vary','Origin');
 if(origin&&origin!==allowed)return res.status(403).json({error:'Origin not allowed'});
 res.setHeader('Access-Control-Allow-Origin',allowed);
 res.setHeader('Access-Control-Allow-Methods','POST, OPTIONS');
 res.setHeader('Access-Control-Allow-Headers','Content-Type, X-Character-Token');
 if(req.method==='OPTIONS')return res.status(204).end();
 if(req.method!=='POST')return res.status(405).json({error:'Use POST'});
 if(!process.env.MESHY_API_KEY||!process.env.K2_CHARACTER_TOKEN||process.env.K2_CHARACTER_TOKEN.length<24)return res.status(503).json({error:'HD generator is not configured'});
 if(!equal(req.headers['x-character-token'],process.env.K2_CHARACTER_TOKEN))return res.status(401).json({error:'Invalid private connection token'});
 try{
  const body=typeof req.body==='string'?JSON.parse(req.body):req.body||{};
  const idOk=typeof body.id==='string'&&/^[a-zA-Z0-9-]{16,80}$/.test(body.id);
  let route, payload, method='POST';
  if(body.action==='generate'){
   if(typeof body.image!=='string'||!/^data:image\/(jpeg|png|webp);base64,[a-zA-Z0-9+/=]+$/.test(body.image)||body.image.length>3_000_000)return res.status(400).json({error:'Provide a JPEG, PNG, or WebP data URI smaller than 3 MB'});
   route='/image-to-3d';
   payload={image_url:body.image,ai_model:'meshy-7.5',texture_model:'meshy-7',should_texture:true,pose_mode:'t-pose',should_remesh:true,target_polycount:30000,enable_pbr:true,moderation:true,target_formats:['glb']};
  }else if(body.action==='rig'&&idOk){
   route='/rigging';payload={input_task_id:body.id,height_meters:Math.min(2.25,Math.max(1.25,Number(body.height)||1.8))};
  }else if(body.action==='status'&&idOk){route='/tasks/'+encodeURIComponent(body.id);method='GET'}
  else return res.status(400).json({error:'Invalid operation'});
  const upstream=await fetch(API+route,{method,headers:{Authorization:'Bearer '+process.env.MESHY_API_KEY,'Content-Type':'application/json'},...(payload?{body:JSON.stringify(payload)}:{}),signal:AbortSignal.timeout(25000)});
  const data=await upstream.json().catch(()=>({}));
  if(!upstream.ok){const msg=typeof data.message==='string'?data.message:typeof data.error==='string'?data.error:'Meshy request failed';return res.status(upstream.status).json({error:msg.slice(0,250)})}
  const out=data.output||{};
  return res.status(200).json({id:data.id,status:data.status,progress:data.progress??0,error:data.task_error?.message||null,output:{model:out.model_urls?.glb||null,rigged:out.rigged_character_glb_url||null,walk:out.basic_animations?.walking_glb_url||null,run:out.basic_animations?.running_glb_url||null}});
 }catch(e){return res.status(500).json({error:'HD generator request failed or timed out'})}
};
