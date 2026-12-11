// Durable single-disposable-QA PKCE state, composed with actual exchange and
// review admission contracts. No public route, email dispatch, customer signup,
// provider config change or refresh-token persistence. A separate qualified
// server must initiate the provider flow and expose a protected callback.
// Separate nonextractable HMAC key (not the credential encryption key).
const hex=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const uuid=x=>typeof x==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);
const enc=new TextEncoder();
const toHex=b=>Array.from(new Uint8Array(b),v=>v.toString(16).padStart(2,"0")).join("");
const random=()=>toHex(crypto.getRandomValues(new Uint8Array(32)));
const digest=async x=>toHex(await crypto.subtle.digest("SHA-256",enc.encode(x)));
const b64=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
const FLOW="__Host-bfit-flow",review="__Host-bfit-review";
function cookies(req){
 const raw=req.headers.get("cookie")??"";
 if(raw.length>8192)return null;
 const entries=raw.split(";").map(x=>x.trim()).filter(Boolean);
 const related=entries.filter(x=>[FLOW,review].includes(x.split("=")[0].trim()));
 if(related.some(x=>x.split("=")[0].trim()===review))return null;
 if(related.length!==1||!related[0].startsWith(FLOW+"="))return null;
 const value=related[0].slice(FLOW.length+1);return hex(value)?value:null;
}
export function createQaPkceFlow({storage,flowKey,origin,exchange,service,clock=Date.now}={}){
 if(new URL(origin).origin!==origin||new URL(origin).protocol!=="https:"||typeof storage?.sql?.exec!=="function"||typeof storage.transactionSync!=="function"||typeof exchange!=="function"||typeof service?.admitVerifiedQaSession!=="function"||typeof service?.handle!=="function"||typeof clock!=="function"||flowKey?.type!=="secret"||flowKey.extractable!==false||flowKey.algorithm?.name!=="HMAC"||flowKey.algorithm?.hash?.name!=="SHA-256"||flowKey.algorithm?.length!==256||!flowKey.usages.includes("sign"))throw Error("private flow configuration required");
 const q=(s,...a)=>storage.sql.exec(s,...a).toArray(),txn=f=>storage.transactionSync(f);
 const now=()=>{const t=clock();if(!Number.isSafeInteger(t)||t<0)throw Error("clock");return t;};
 const verifier=async(state,browser)=>toHex(await crypto.subtle.sign("HMAC",flowKey,enc.encode(JSON.stringify(["bfit-qa-pkce-v1",origin,state,browser]))));
 txn(()=>q("CREATE TABLE IF NOT EXISTS qa_pkce_pending (slot INTEGER PRIMARY KEY CHECK(slot=1),state_digest TEXT NOT NULL,browser_digest TEXT NOT NULL,created INTEGER NOT NULL,expires INTEGER NOT NULL,phase TEXT NOT NULL CHECK(phase IN ('pending','exchanging','cancelled'))) STRICT"));
 const find=(s,b)=>q("SELECT created,expires,phase FROM qa_pkce_pending WHERE slot=1 AND state_digest=? AND browser_digest=?",s,b)[0]??null;
 const valid=(row,t)=>row&&row.created<=t&&t<row.expires;
 const clean=(s,b)=>txn(()=>q("DELETE FROM qa_pkce_pending WHERE state_digest=? AND browser_digest=?",s,b));
 async function begin(req,{attended=false}={}){
  try{
   if(attended!==true||new URL(req.url).origin!==origin||req.headers.has("authorization")||req.headers.has("cookie"))return null;
   const state=random(),browser=random(),s=await digest(state),b=await digest(browser),v=await verifier(state,browser),challenge=b64(await crypto.subtle.digest("SHA-256",enc.encode(v)));
   const end=txn(()=>{
    const t=now();q("DELETE FROM qa_pkce_pending WHERE expires<=?",t);
    if(q("SELECT slot FROM qa_pkce_pending").length)return null;
    q("INSERT INTO qa_pkce_pending VALUES(1,?,?,?,?,'pending')",s,b,t,t+300000);return t+300000;
   });
   if(end===null)return null;
   // Server-only result. Initiation adapter must not expose state/challenge
   // except in the intended provider redirect. Browser receives opaque cookie.
   return {state,challenge,method:"S256",expiresAtMs:end,cookie:FLOW+"="+browser+"; Max-Age=300; Path=/; Secure; HttpOnly; SameSite=Lax"};
  }catch{return null;}
 }
 async function cancel(req){
  try{
   if(new URL(req.url).origin!==origin||req.headers.has("authorization"))return false;
   const browser=cookies(req);if(!browser)return false;
   const b=await digest(browser);
   return txn(()=>q("UPDATE qa_pkce_pending SET phase='cancelled' WHERE browser_digest=? AND phase IN ('pending','exchanging') AND expires>? RETURNING slot",b,now()).length===1);
  }catch{return false;}
 }
 async function complete(req,{attended=false}={}){
  let s,b,claimed=false,issued=null;
  try{
   if(attended!==true||req.method!=="GET"||req.headers.has("authorization"))return null;
   const url=new URL(req.url);
   if(url.origin!==origin||url.pathname!=="/bfit/account/callback"||url.hash||[...url.searchParams.keys()].length!==2||url.searchParams.getAll("state").length!==1||url.searchParams.getAll("code").length!==1)return null;
   const state=url.searchParams.get("state"),code=url.searchParams.get("code"),browser=cookies(req);
   if(!hex(state)||!uuid(code)||!browser)return null;
   s=await digest(state);b=await digest(browser);
   const lease=txn(()=>{
    const row=find(s,b),t=now();
    if(!valid(row,t)||row.phase!=="pending")return null;
    return q("UPDATE qa_pkce_pending SET phase='exchanging' WHERE state_digest=? AND browser_digest=? AND phase='pending' RETURNING expires",s,b)[0]?.expires??null;
   });
   if(lease===null)return null;
   claimed=true;
   const input=await exchange({code,verifier:await verifier(state,browser),kind:"sign-in",expiresAtMs:lease});
   if(!input||!txn(()=>{const r=find(s,b);return valid(r,now())&&r.phase==="exchanging";}))return null;
   // Only the verified callback state can enter admission; no cookie, query or
   // browser-supplied identity is forwarded to the internal admission method.
   issued=await service.admitVerifiedQaSession(new Request(origin+"/bfit/account/context"),input,{attended:true});
   if(typeof issued!=="string")return null;
   const ready=txn(()=>{
    const r=find(s,b);
    if(!valid(r,now())||r.phase!=="exchanging")return false;
    return q("DELETE FROM qa_pkce_pending WHERE state_digest=? AND browser_digest=? AND phase='exchanging' RETURNING slot",s,b).length===1;
   });
   if(!ready)return null;
   const cookie=issued;issued=null;return {reviewCookie:cookie,clearFlowCookie:FLOW+"=; Max-Age=0; Path=/; Secure; HttpOnly; SameSite=Lax",releaseAdmission:false};
  }catch{return null;}
  finally{
   if(claimed)try{clean(s,b);}catch{}
   // If cancellation/expiry occurred during admission, never publish cookie.
   // Close local review via the same service. Remote logout may be uncertain.
   if(issued)try{await service.handle(new Request(origin+"/bfit/account/sign-out",{method:"POST",headers:{origin,"sec-fetch-site":"same-origin","content-type":"application/json",cookie:issued.split(";")[0]},body:'{"explicit":true}'}));}catch{}
  }
 }
 return Object.freeze({begin,cancel,complete,releaseAdmission:false,trainingAuthorized:false});
}
