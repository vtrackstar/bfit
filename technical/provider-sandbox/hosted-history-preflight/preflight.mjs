// Read-only QA hosted validator entry qualification. No signing, privileged key,
// enrollment, write, raw-data response, or production admission.
const base="https://plymigufepnnlzgybpuh.supabase.co/rest/v1/rpc/";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const keys=["bfit-first-5k-dev-v1","bfit-first-pistol-squat-v1","bfit-first-pullup-v1","bfit-first-pushup-v1","bfit-glutes-v1","bfit-mobility-draft-v1","bfit-weekend-warrior-v1","bfit-50plus-v1","bfit.conditioning.public.v1"].sort();
const headers={"content-type":"application/json","cache-control":"no-store","x-content-type-options":"nosniff","referrer-policy":"no-referrer"};
const reply=(status,ok=false,native=false)=>new Response(JSON.stringify({status:ok?"hosted-preflight-reviewed":"review-required",sessionVerified:ok,historyVerified:ok,nativeSemanticsVerified:ok&&native,uploadAuthorized:false,releaseAdmission:false}),{status,headers});
const exact=(x,k)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(y=>Object.hasOwn(x,y));
async function readBounded(res,limit){
 const reader=res.body?.getReader();if(!reader)throw Error("body");
 const chunks=[];let n=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>limit){await reader.cancel();throw Error("limit");}chunks.push(value);}}finally{reader.releaseLock();}
 const raw=new Uint8Array(n);let o=0;for(const c of chunks){raw.set(c,o);o+=c.byteLength;}
 return JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(raw));
}
const sha=async s=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s))),x=>x.toString(16).padStart(2,"0")).join("");
export function preflight({publishableKey,authenticate,fetcher=fetch,reviewNative=null}){
 return async req=>{
  try{
   const u=new URL(req.url);
   if(req.method!=="POST")return reply(405);
   if(u.search||u.hash||req.headers.has("origin")||req.headers.has("cookie")||!req.headers.get("content-type")?.startsWith("application/json"))return reply(400);
   const auth=req.headers.get("authorization")||"";
   const check=await authenticate(new Request(req.url,{method:"POST",headers:{authorization:auth}}));
   if(check.status!==200)return reply(check.status===503?503:401);
   const q=await readBounded(req,2048);
   if(!exact(q,["account","revision","digest"])||!uuid.test(q.account)||!Number.isSafeInteger(q.revision)||q.revision<1||q.revision>16||typeof q.digest!=="string"||!/^[0-9a-f]{64}$/.test(q.digest))return reply(400);
   async function rpc(name,data,limit=32768){
    const r=await fetcher(base+name,{method:"POST",headers:{apikey:publishableKey,authorization:auth,"content-type":"application/json",accept:"application/json"},body:JSON.stringify(data),redirect:"error",cache:"no-store",signal:AbortSignal.timeout(5000)});
    if(!r.ok)throw Error("rpc");return readBounded(r,limit);
   }
   if(await rpc("bfit_qa_session_active",{})!==true)return reply(403);
   const args={p_account:q.account,p_operation:"inspect",p_identity_revision:null,p_consent_revision:null,p_epoch:null,p_explicit:false};
   const before=await rpc("bfit_account_control",args);
   if(before?.status!=="account-state"||before.lifecycle!=="active"||before.enabled!==true)return reply(409);
   const h=await rpc("bfit_qa_history_read",{p_account:q.account},1048576);
   if(h?.status!=="readback"||h.revision!==q.revision||h.digest!==q.digest||typeof h.payload!=="string"||new TextEncoder().encode(h.payload).length>262144||await sha(h.payload)!==q.digest)return reply(409);
   const rows=JSON.parse(h.payload);
   if(!Array.isArray(rows)||rows.length!==9||!rows.every((r,i)=>Array.isArray(r)&&r.length===2&&r[0]===keys[i]&&typeof r[1]==="string")||JSON.stringify(rows)!==h.payload)return reply(409);
   // Only a deployment-owned native reviewer, never a request-supplied flag.
   if(reviewNative!==null&&(typeof reviewNative!=="function"||await reviewNative(rows,h.revision)!==true))return reply(409);
   // Re-read the head as well as consent after review; a concurrent append
   // must not make a stale review look current. This remains read-only.
   const latest=await rpc("bfit_qa_history_read",{p_account:q.account},1048576);
   if(latest?.status!=="readback"||latest.revision!==h.revision||latest.digest!==h.digest||latest.payload!==h.payload)return reply(409);
   const after=await rpc("bfit_account_control",args);
   if(JSON.stringify(before)!==JSON.stringify(after)||await rpc("bfit_qa_session_active",{})!==true)return reply(409);
   return reply(200,true,reviewNative!==null);
  }catch{return reply(503);}
 };
}
