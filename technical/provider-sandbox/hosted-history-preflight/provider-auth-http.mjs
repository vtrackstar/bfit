// Provider-backed authentication-only candidate, no database privileges or write paths.
// Auth server validates the bearer token; claims are inspected only after that succeeds.
// This is not a session-revocation check and never grants sync or enrollment authority.
const issuer="https://plymigufepnnlzgybpuh.supabase.co/auth/v1";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const headers={"content-type":"application/json","cache-control":"no-store","x-content-type-options":"nosniff","referrer-policy":"no-referrer"};
const reply=(status,authenticationVerified=false)=>new Response(JSON.stringify({authenticationVerified,sessionRevocationVerified:false,releaseAdmission:false,trainingWrites:false}),{status,headers});
function decode(part){
 if(!/^[A-Za-z0-9_-]+$/.test(part))throw Error("encoding");
 return JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(Uint8Array.from(atob(part.replace(/-/g,"+").replace(/_/g,"/")),c=>c.charCodeAt(0))));
}
export function providerAuth({publishableKey,fetcher=fetch,clock=()=>Math.floor(Date.now()/1000)}){
 return async req=>{
  try{
   if(!/^sb_publishable_[A-Za-z0-9_-]{8,200}$/.test(publishableKey))return reply(503);
   const u=new URL(req.url);
   if(req.method!=="POST")return reply(405);
   if(u.search||u.hash||req.headers.has("cookie")||req.headers.has("origin"))return reply(400);
   // Hosted runtimes may represent a zero-byte POST as a non-null stream.
   // Do not accept payload bytes or unbounded streaming requests.
   const length=req.headers.get("content-length");
   if(length!==null&&length!=="0")return reply(400);
   if(req.body!==null){
    const reader=req.body.getReader();let timer;
    try{
     const result=await Promise.race([reader.read(),new Promise(resolve=>{timer=setTimeout(()=>resolve(null),1000);})]);
     if(!result||!result.done){void reader.cancel().catch(()=>{});return reply(400);}
    }finally{clearTimeout(timer);reader.releaseLock();}
   }
   const auth=req.headers.get("authorization")||"";
   if(auth.length>8200||!/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(auth))return reply(401);
   const [h,p]=auth.slice(7).split("."),head=decode(h),claims=decode(p),now=clock();
   if(head.alg!=="ES256"||head.jku||head.x5u||head.crit||claims.iss!==issuer||claims.aud!=="authenticated"||claims.role!=="authenticated"||claims.is_anonymous!==false||!uuid.test(claims.sub??"")||!uuid.test(claims.session_id??"")||!Number.isSafeInteger(now)||!Number.isSafeInteger(claims.iat)||!Number.isSafeInteger(claims.exp)||claims.iat<0||now-claims.iat<0||now-claims.iat>300||claims.exp<=now||claims.exp-claims.iat>3600||"nbf" in claims)return reply(401);
   const response=await fetcher(issuer+"/user",{method:"GET",headers:{apikey:publishableKey,authorization:auth,accept:"application/json"},redirect:"error",cache:"no-store",signal:AbortSignal.timeout(5000)});
   if(response.status===401||response.status===403)return reply(401);
   if(!response.ok||!response.headers.get("content-type")?.includes("application/json"))return reply(503);
   const reader=response.body?.getReader();if(!reader)return reply(503);
   let size=0;const chunks=[];
   try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>32768){await reader.cancel();return reply(503);}chunks.push(value);}}finally{reader.releaseLock();}
   const data=new Uint8Array(size);let offset=0;for(const c of chunks){data.set(c,offset);offset+=c.byteLength;}
   const user=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(data));
   if(user.id!==claims.sub||user.role!=="authenticated"||user.is_anonymous!==false||typeof user.email_confirmed_at!=="string"||!user.email_confirmed_at||claims.exp<=clock())return reply(401);
   return reply(200,true);
  }catch{return reply(503);}
 };
}
