// Restricted sandbox endpoint candidate. No deployment entrypoint, no secrets,
// no database access, no enrollment, no training reads/writes.
// Trusted server adapters are required; an HTTP caller cannot supply them.
const ISSUER="https://plymigufepnnlzgybpuh.supabase.co/auth/v1";
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const HEADERS={"content-type":"application/json; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff","referrer-policy":"no-referrer","content-security-policy":"default-src 'none'; frame-ancestors 'none'"};
const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers:HEADERS});
const hold=(status=401)=>reply(status,{status:"review-required",releaseAdmission:false,trainingWrites:false});
export function handler({verifyToken,checkSession,clock,fictional=false}={}){
 return async req=>{
  if(fictional!==true||typeof verifyToken!=="function"||typeof checkSession!=="function"||typeof clock!=="function")return hold(503);
  try{
   const u=new URL(req.url);
   if(req.method!=="POST")return hold(405);
   if(u.search||u.hash||req.body!==null||req.headers.has("cookie"))return hold(400);
   // No cross-origin browser access in this initial server-side rehearsal.
   if(req.headers.has("origin"))return hold(403);
   const authorization=req.headers.get("authorization")||"";
   if(authorization.length>8200||!/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(authorization))return hold();
   const now=clock();
   if(!Number.isSafeInteger(now)||now<0)return hold(503);
   const p=await verifyToken(authorization.slice(7));
   if(!p||p.verified!==true||p.iss!==ISSUER||p.aud!=="authenticated"||p.alg!=="ES256"||typeof p.sub!=="string"||!UUID.test(p.sub)||typeof p.session_id!=="string"||!UUID.test(p.session_id)||!Number.isSafeInteger(p.iat)||!Number.isSafeInteger(p.exp)||p.iat<0||now-p.iat<0||now-p.iat>300||p.exp<=now||p.exp-p.iat>3600)return hold();
   const s=await checkSession(p,now);
   if(!s||s.subject!==p.sub||s.sessionId!==p.session_id||s.active!==true||s.checkedAt!==now||!Number.isSafeInteger(s.expires)||s.expires<=now||s.expires>p.exp)return hold();
   return reply(200,{status:"fictional-session-reviewed",releaseAdmission:false,trainingWrites:false});
  }catch{return hold(503);}
 };
}
