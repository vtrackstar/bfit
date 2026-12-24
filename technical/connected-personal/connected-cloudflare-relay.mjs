// Reuse existing Worker secrets. Forward only enumerated account routes
// and preserve the same-origin cookie boundary; no provider keys in responses.
const origin="https://bfit-app.trainwithbfit.workers.dev",target="https://plymigufepnnlzgybpuh.supabase.co/functions/v1/bfit-connected-personal";
const routes=new Map([["/bfit/api/connected-account","GET"],["/bfit/api/customer-auth/browser","POST"],["/bfit/api/customer-auth/start","POST"],["/bfit/api/customer-auth/callback","GET"],["/bfit/api/customer-auth/renew","POST"],["/bfit/api/customer-auth/logout","POST"]]);
const hold=(status=503)=>new Response(JSON.stringify({status:"unavailable"}),{status,headers:{"content-type":"application/json","cache-control":"private, no-store","referrer-policy":"no-referrer","x-content-type-options":"nosniff"}});
// Cap auth input before forwarding to the private provider. Reject truncated,
// stalled and oversized streams even when Content-Length is absent.
async function readStartBody(req){
 if(req.headers.get("content-type")!=="application/json"||!req.body)return null;
 const declared=req.headers.get("content-length");
 if(declared!==null&&(!/^[1-9][0-9]{0,2}$/.test(declared)||Number(declared)>512))return null;
 const reader=req.body.getReader(),bytes=new Uint8Array(512);let length=0,timer;
 const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error("body held")),1000)});
 try{
  for(;;){const {done,value}=await Promise.race([reader.read(),deadline]);if(done)break;
   if(!(value instanceof Uint8Array)||length+value.byteLength>512)return null;
   bytes.set(value,length);length+=value.byteLength;
  }
  return length>0&&(declared===null||Number(declared)===length)?bytes.slice(0,length):null;
 }catch{return null;}finally{clearTimeout(timer);void reader.cancel().catch(()=>{});try{reader.releaseLock();}catch{}}
}
export function isConnectedRelayRoute(req){const u=new URL(req.url);return u.origin===origin&&routes.has(u.pathname);}
export async function relayConnectedAccount(req,env,fetcher=fetch){
 try{
  const u=new URL(req.url),secret=env?.BFIT_PROXY_SECRET,key=env?.BFIT_CUSTOMER_PUBLISHABLE_KEY;
  if(u.origin!==origin||routes.get(u.pathname)!==req.method||req.headers.has("authorization")||u.pathname+u.search!==decodeURI(u.pathname)+u.search||u.pathname.length+u.search.length>1024||u.search&&u.pathname!=="/bfit/api/customer-auth/callback")return hold(400);
  if(!/^[a-f0-9]{64}$/.test(secret??"")||!/^sb_publishable_[A-Za-z0-9_-]{8,200}$/.test(key??""))return hold();
  if(req.method==="POST"&&(req.headers.get("origin")!==origin||req.headers.get("sec-fetch-site")!=="same-origin"))return hold(403);
  const headers=new Headers({"apikey":key,"x-bfit-proxy-secret":secret,"x-bfit-request-origin":origin,"x-bfit-request-path":u.pathname+u.search});
  for(const k of ["cookie","origin","sec-fetch-site","content-type"]){const v=req.headers.get(k);if(v!==null){if(v.length>8192)return hold(400);headers.set(k,v);}}
  let body=null;
  if(u.pathname==="/bfit/api/customer-auth/start"){
   body=await readStartBody(req);if(!body)return hold(400);
  }else if(req.body||req.headers.has("content-length")&&req.headers.get("content-length")!=="0")return hold(400);
  const res=await fetcher(target,{method:req.method,headers,body,redirect:"manual",signal:AbortSignal.timeout(25000)});
  if(![200,202,204,303,400,401,403,404,405,409,413,429,500,503].includes(res.status))return hold();
  const out=new Headers({"cache-control":"private, no-store","referrer-policy":"no-referrer","x-content-type-options":"nosniff","vary":"Cookie","content-security-policy":"default-src 'none'; frame-ancestors 'none'"});
  const location=res.headers.get("location");if(res.status===303){if(location!==origin+"/bfit/app/app/account.html")return hold();out.set("location",location);}else if(location)return hold();
  const cookies=typeof res.headers.getSetCookie==="function"?res.headers.getSetCookie():typeof res.headers.getAll==="function"?res.headers.getAll("Set-Cookie"):res.headers.has("set-cookie")?[res.headers.get("set-cookie")]:[];
  // Browser initialization uses the existing 30-day fence cookie. Keep its
  // positive lifetime exclusive to the successful bootstrap route.
  const names=new Set();
  if(cookies.length>3||cookies.some(c=>{
   const m=/^__Host-bfit-(flow|customer|browser)=([a-f0-9]{64})?; Max-Age=(0|300|3600|86400|604800|2592000); Path=\/; Secure; HttpOnly; SameSite=Lax$/.exec(c);
   if(!m||names.has(m[1]))return true;
   names.add(m[1]);
   if(m[3]==="0")return Boolean(m[2]);
   if(!m[2])return true;
   if(m[1]==="browser")return !(m[3]==="2592000"&&u.pathname==="/bfit/api/customer-auth/browser"&&res.status===204);
   return m[1]==="flow"?m[3]!=="300":!["3600","86400","604800"].includes(m[3]);
  }))return hold();
  for(const c of cookies)out.append("set-cookie",c);
  const contentType=res.headers.get("content-type");if(contentType?.startsWith("application/json"))out.set("content-type","application/json; charset=utf-8");
  else if(res.body!==null)return hold();
  return new Response(res.body,{status:res.status,headers:out});
 }catch{return hold();}
}
