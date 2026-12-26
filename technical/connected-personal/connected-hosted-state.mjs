import {createBrowserFence} from "./browser-fence.mjs";
// Private hosted PostgreSQL storage. Fixed statements only; no client SQL.
// Five-lane role isolation; all mutating operations use one transaction.
// Store plaintext neither in SQL parameters nor in result/log messages.
// Adapted historical blob eaa9602b0d35170dc775739326d952f8887d1434.
// Isolated candidate; existing hosted schema, no mount, no provider secrets.
const digest=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const sha=async v=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v))),x=>x.toString(16).padStart(2,"0")).join("");
const ROLE="bfit_customer_state_gateway",LOGIN="bfit_customer_state_login";
const F=["ref","account","subject","session","generation","issuedAt","expiresAt","localUntil"];
const CF=["sessionRef","subject","session","account","operation","requestDigest"];
const OPS=new Set(["current-training-export","enroll","enable-sync","pause","resume","request-deletion","initial-link","mixed-initial-link","scoped-initial-link","scoped-update","scoped-revoke","scoped-recovery-head","scoped-reconsent","mixed-diary-add","mixed-family-add","mixed-workout-edit","mixed-diary-pull","mixed-workout-pull","mixed-family-pull","journal-append","mixed-journal-export","increment","add-family"]);
const uid=v=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const exact=(v,k)=>v!==null&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const uint=x=>Number.isSafeInteger(x)&&x>=0;
const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,"0")).join("");
const unhex=s=>Uint8Array.from(s.match(/../g)??[],x=>parseInt(x,16));
const random=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
const enc=new TextEncoder(),dec=new TextDecoder("utf-8",{fatal:true});
const valid=b=>exact(b,F)&&digest(b.ref)&&[b.account,b.subject,b.session].every(uid)&&b.account!==b.subject&&[b.generation,b.issuedAt,b.expiresAt,b.localUntil].every(uint)&&b.generation<Number.MAX_SAFE_INTEGER&&b.expiresAt>b.issuedAt&&b.expiresAt-b.issuedAt<=3600&&b.localUntil>b.issuedAt;
const same=(a,b)=>valid(a)&&valid(b)&&F.every(k=>a[k]===b[k]);
const auth=x=>typeof x==="string"&&x.length<=8200&&/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(x);
const refresh=x=>typeof x==="string"&&/^(?:[a-z0-9]{12}|[A-Za-z0-9_-]{13,512})$/.test(x);
const pair=v=>exact(v,["binding","authorization","refreshToken"])&&valid(v.binding)&&auth(v.authorization)&&refresh(v.refreshToken);
const confirmOk=b=>exact(b,CF)&&digest(b.sessionRef)&&digest(b.requestDigest)&&uid(b.subject)&&uid(b.session)&&OPS.has(b.operation)&&(b.operation==="enroll"?b.account===null:uid(b.account)&&b.account!==b.subject);
const check=v=>{if(!v)throw Error("private state held");};
const SELECT="SELECT ref,account::text,subject::text,session::text,generation::text,issued_at::text AS \"issuedAt\",expires_at::text AS \"expiresAt\",local_until::text AS \"localUntil\",state,encode(nonce,'hex') AS nonce,encode(ciphertext,'hex') AS ciphertext FROM bfit_customer_state.credential WHERE ref=$1";
const aad=b=>enc.encode(JSON.stringify(["bfit-customer-credential-v1",...F.map(k=>b[k])]));
function decodeRow(rows){
 if(rows.length===0)return null;check(rows.length===1);
 const r=rows[0],binding=Object.fromEntries(F.map(k=>[k,["generation","issuedAt","expiresAt","localUntil"].includes(k)?Number(r[k]):r[k]]));
 check(valid(binding)&&["ready","pending","retired"].includes(r.state));
 if(r.state==="retired")check(r.nonce===null&&r.ciphertext===null);
 else check(/^[a-f0-9]{24}$/.test(r.nonce)&&/^(?:[a-f0-9]{2}){17,9000}$/.test(r.ciphertext));
 return {binding,state:r.state,nonce:r.nonce,ciphertext:r.ciphertext};
}
const matches=(r,b,state,t)=>r&&same(r.binding,b)&&r.state===state&&t>=b.issuedAt&&t<b.localUntil;
const b64=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
export function createConnectedHostedState({enabled=false,browserFenceEnabled=false,atomicBrowserPublication=false,enrollmentEnabled=false,origin,connectLane,key,flowKey,clock=Date.now,capacity=1000}={}){
 if(enabled!==true)return null;
 if(atomicBrowserPublication===true&&browserFenceEnabled!==true)throw Error("atomic browser publication requires browser fence");
 check(typeof origin==="string"&&/^https:\/\/[a-z0-9.-]+(?::[0-9]{1,5})?$/.test(origin)&&new URL(origin).origin===origin);
 check(typeof connectLane==="function"&&typeof clock==="function"&&uint(capacity)&&capacity>0&&capacity<=10000&&key?.type==="secret"&&key.extractable===false&&key.algorithm?.name==="AES-GCM"&&key.algorithm?.length===256&&key.usages.includes("encrypt")&&key.usages.includes("decrypt")&&flowKey?.type==="secret"&&flowKey.extractable===false&&flowKey.algorithm?.name==="HMAC"&&flowKey.algorithm?.hash?.name==="SHA-256"&&flowKey.algorithm?.length===256&&flowKey.usages.includes("sign"));
 const ms=()=>{const n=clock();check(uint(n)&&n<=Number.MAX_SAFE_INTEGER-300000);return n;},sec=()=>Math.floor(ms()/1000);
 async function tx(fn){
  let db,begun=false,committed=false;
  try{
   db=await connectLane("state");const q=(s,a=[])=>db.query(s,a);
   await q("BEGIN");begun=true;await q("SET LOCAL statement_timeout='5s'");await q("SET LOCAL lock_timeout='2s'");
   const [r]=await q("SELECT current_user=session_user AND current_user::text=$1 AND rolcanlogin AND NOT (rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls OR rolinherit) AS ok FROM pg_roles WHERE rolname=session_user",[LOGIN]);
   check(r?.ok===true);
   const members=await q("SELECT rolname::text AS role FROM pg_roles WHERE rolname<>session_user AND pg_has_role(session_user,oid,'MEMBER') ORDER BY rolname");check(members.length===1&&members[0].role===ROLE);
   const [m]=await q("SELECT pg_has_role(session_user,$1,'USAGE') AS inherited",[ROLE]);check(m?.inherited===false);
   await q("SET LOCAL ROLE "+ROLE);
   const [scope]=await q("SELECT current_user::text AS role");check(scope?.role===ROLE);
   const clean=async()=>{const rows=await q("SELECT coalesce(current_setting('request.jwt.claims',true),'')='' AND coalesce(current_setting('request.jwt.claim',true),'')='' AND coalesce(current_setting('request.jwt.claim.sub',true),'')='' AND coalesce(current_setting('request.jwt.claim.role',true),'')='' AS clean");check(rows.length===1&&rows[0].clean===true);};
   await clean();const result=await fn(q);await clean();
   await q("RESET ROLE");const [after]=await q("SELECT current_user::text AS role");check(after?.role===LOGIN);
   await q("COMMIT");committed=true;return result;
  }finally{if(db){if(begun&&!committed)try{await db.query("ROLLBACK",[]);}catch{}try{await db.close();}catch{}}}
 }
 const locked=async(q,n)=>{await q("SELECT pg_advisory_xact_lock($1::bigint)",[n]);};
 const count=async(q,table)=>Number((await q("SELECT count(*)::text AS n FROM "+table))[0].n);
 const read=async(q,ref,lock=false)=>decodeRow(await q(SELECT+(lock?" FOR UPDATE":""),[ref]));
 async function seal(v){const nonce=crypto.getRandomValues(new Uint8Array(12));const cipher=await crypto.subtle.encrypt({name:"AES-GCM",iv:nonce,additionalData:aad(v.binding),tagLength:128},key,enc.encode(JSON.stringify({authorization:v.authorization,refreshToken:v.refreshToken})));check(cipher.byteLength<=9000);return [hex(nonce),hex(cipher)];}
 async function open(r){const data=await crypto.subtle.decrypt({name:"AES-GCM",iv:unhex(r.nonce),additionalData:aad(r.binding),tagLength:128},key,unhex(r.ciphertext));const v=JSON.parse(dec.decode(data));check(exact(v,["authorization","refreshToken"])&&auth(v.authorization)&&refresh(v.refreshToken));return v;}
 const unchanged=(a,b)=>a&&b&&same(a.binding,b.binding)&&a.state===b.state&&a.nonce===b.nonce&&a.ciphertext===b.ciphertext;
 const retire=async b=>{try{if(!valid(b))return false;return await tx(async q=>{const r=await read(q,b.ref,true);if(!r||!same(r.binding,b)||r.state!=="pending")return false;return (await q("UPDATE bfit_customer_state.credential SET state='retired',nonce=NULL,ciphertext=NULL WHERE ref=$1 AND generation=$2 AND state='pending' RETURNING ref",[b.ref,b.generation])).length===1;});}catch{return false;}};
 // In strict atomic mode, reserve/commit must lock browser before credential.
 const renewalContext=c=>exact(c,["browserToken","epoch"])&&digest(c.browserToken)&&uint(c.epoch);
 const renewalLock=async(q,b,c,phase)=>{
  if(!renewalContext(c))return false;
  const x=await browserFence.lockRenewal(q,c.browserToken,b.ref);
  return !!x&&x.epoch===c.epoch&&x.state===phase&&same(x.binding,b);
 };
 const vault=Object.freeze({
  async create(v,context=null){try{if(!pair(v)||v.binding.generation!==0)return false;if(atomicBrowserPublication===true){if(!exact(context,["browserToken","flowToken","epoch"])||!digest(context.browserToken)||!digest(context.flowToken)||!uint(context.epoch))return false;context=structuredClone(context);}else if(context!==null)return false;v=structuredClone(v);const b=v.binding,start=sec();if(b.issuedAt>start||start-b.issuedAt>60||start>=Math.min(b.expiresAt,b.localUntil)||b.localUntil-start>86400)return false;const s=await seal(v);
   return await tx(async q=>{const claim=atomicBrowserPublication===true?await browserFence.lockClaim(q,context):null;if(atomicBrowserPublication===true&&!claim)return false;await locked(q,58241031);const t=sec();if(t<start||t>=Math.min(b.expiresAt,b.localUntil)||t-b.issuedAt>60||await count(q,"bfit_customer_state.credential")>=capacity)return false;
    const inserted=(await q("INSERT INTO bfit_customer_state.credential(ref,account,subject,session,generation,issued_at,expires_at,local_until,state,nonce,ciphertext) VALUES($1,$2::uuid,$3::uuid,$4::uuid,$5,$6,$7,$8,'ready',decode($9,'hex'),decode($10,'hex')) ON CONFLICT DO NOTHING RETURNING ref",[...F.map(k=>b[k]),...s])).length===1;
    if(!inserted)return false;if(claim)await browserFence.publishInserted(q,claim,b.ref);return true;});
  }catch{return false;}},
  async binding(ref){try{if(!digest(ref))return null;return await tx(async q=>{const r=await read(q,ref);return r&&matches(r,r.binding,"ready",sec())?r.binding:null;});}catch{return null;}},
  async get(ref){try{if(!digest(ref))return null;const r=await tx(q=>read(q,ref)),t=sec();if(!r||!matches(r,r.binding,"ready",t)||t>=r.binding.expiresAt||t-r.binding.issuedAt>300)return null;const v=await open(r);return await tx(async q=>{const n=await read(q,ref),after=sec();return after>=t&&unchanged(n,r)&&matches(n,r.binding,"ready",after)&&after<r.binding.expiresAt&&after-r.binding.issuedAt<=300?{binding:r.binding,authorization:v.authorization}:null;});}catch{return null;}},
  async reserve(b,context=null){let owned=false;try{if(!valid(b)||atomicBrowserPublication===true&&!renewalContext(context))return null;b=structuredClone(b);context=structuredClone(context);const r=await tx(async q=>{if(atomicBrowserPublication===true&&!await renewalLock(q,b,context,"ready"))return null;const r=await read(q,b.ref,true);if(!matches(r,b,"ready",sec()))return null;check((await q("UPDATE bfit_customer_state.credential SET state='pending' WHERE ref=$1 AND generation=$2 AND state='ready' RETURNING ref",[b.ref,b.generation])).length===1);return {...r,state:"pending"};});if(!r)return null;owned=true;const v=await open(r);if(!await tx(async q=>{if(atomicBrowserPublication===true&&!await renewalLock(q,b,context,"pending"))return false;const n=await read(q,b.ref);return unchanged(n,r)&&matches(n,b,"pending",sec());}))throw Error("held");return {binding:b,refreshToken:v.refreshToken};}catch{if(owned)await retire(b);return null;}},
  async commit(b,next,context=null){try{if(!valid(b)||!pair(next)||atomicBrowserPublication===true&&!renewalContext(context))return false;b=structuredClone(b);next=structuredClone(next);context=structuredClone(context);const n=next.binding,start=sec();if(!["ref","account","subject","session","localUntil"].every(k=>n[k]===b[k])||n.generation!==b.generation+1||n.issuedAt<=b.issuedAt||n.issuedAt>start||start-n.issuedAt>60||start>=Math.min(n.expiresAt,n.localUntil))return false;const r=await tx(q=>read(q,b.ref));if(!matches(r,b,"pending",start))return false;const old=await open(r);if(old.refreshToken===next.refreshToken)return false;const s=await seal(next);
   return await tx(async q=>{if(atomicBrowserPublication===true&&!await renewalLock(q,b,context,"pending"))return false;const cur=await read(q,b.ref,true),t=sec();if(t<start||!unchanged(cur,r)||!matches(cur,b,"pending",t)||t>=n.expiresAt||t-n.issuedAt>60)return false;return (await q("UPDATE bfit_customer_state.credential SET generation=$1,issued_at=$2,expires_at=$3,state='ready',nonce=decode($4,'hex'),ciphertext=decode($5,'hex') WHERE ref=$6 AND generation=$7 AND state='pending' RETURNING ref",[n.generation,n.issuedAt,n.expiresAt,...s,b.ref,b.generation])).length===1;});}catch{return false;}},
  retire,
  // Only called by the owner of a successful reservation, with its exact
  // attempted next binding. Never retire a different or later generation.
  async retireFailedRenewal(b,next,context){try{
   if(atomicBrowserPublication!==true||!valid(b)||!valid(next)||!renewalContext(context)||next.generation!==b.generation+1||!["ref","account","subject","session","localUntil"].every(k=>b[k]===next[k])||next.issuedAt<=b.issuedAt)return false;
   b=structuredClone(b);next=structuredClone(next);context=structuredClone(context);
   return await tx(async q=>{
    const x=await browserFence.lockRenewal(q,context.browserToken,b.ref);
    if(!x||x.epoch!==context.epoch)return false;
    if(!(x.state==="pending"&&same(x.binding,b)||x.state==="ready"&&same(x.binding,next)))return false;
    const rows=await q("UPDATE bfit_customer_state.credential SET state='retired',nonce=NULL,ciphertext=NULL WHERE ref=$1 AND generation=$2 AND state=$3 RETURNING ref",[b.ref,x.binding.generation,x.state]);
    if(rows.length!==1)throw Error("renewal retirement held");
    const r=await read(q,b.ref);return r?.state==="retired"&&r.nonce===null&&r.ciphertext===null;
   });
  }catch{return false;}},
  async verifyRenewal(next,context,authorization){try{
   if(!valid(next)||!renewalContext(context)||!auth(authorization))return false;
   const before=await browserFence.snapshot(context.browserToken,next.ref);
   if(before?.epoch!==context.epoch||!same(before.binding,next))return false;
   const current=await vault.get(next.ref),after=await browserFence.snapshot(context.browserToken,next.ref);
   return !!current&&same(current.binding,next)&&current.authorization===authorization&&after?.epoch===context.epoch&&same(after.binding,next);
  }catch{return false;}},
  async revoke(ref){try{if(!digest(ref))return false;return await tx(async q=>{const r=await read(q,ref,true);if(!r)return false;if(r.state!=="retired")check((await q("UPDATE bfit_customer_state.credential SET state='retired',nonce=NULL,ciphertext=NULL WHERE ref=$1 AND state<>'retired' RETURNING ref",[ref])).length===1);const after=await read(q,ref);return after?.state==="retired"&&after.nonce===null&&after.ciphertext===null;});}catch{return false;}},
  async verifyRetired(ref){try{if(!digest(ref))return false;return await tx(async q=>{const rows=await q("SELECT state='retired' AND nonce IS NULL AND ciphertext IS NULL AS retired FROM bfit_customer_state.credential WHERE ref=$1",[ref]);return rows.length===1&&rows[0].retired===true;});}catch{return false;}}
 });
 const bindingHash=b=>sha(JSON.stringify(["bfit-confirmation-v1",...CF.map(k=>b[k])]));
 const confirmations=Object.freeze({
  async issue(b,{explicit=false,ttl=60,browserToken=null}={}){try{if(explicit!==true||!confirmOk(b)||b.account===null||!uint(ttl)||ttl<1||ttl>120)return null;b=structuredClone(b);const token=random(),start=sec(),[th,bh,sh]=await Promise.all([sha(token),bindingHash(b),sha(b.sessionRef)]);
   return await tx(async q=>{await locked(q,58241032);
    if(browserFenceEnabled===true&&!await browserFence.lockAdmission(q,browserToken,b.sessionRef))return null;
    // Serialize account-bound grants against retirement of the same credential.
    if(b.account!==null){
     const row=await read(q,b.sessionRef,true),t=sec();
     if(!row||!matches(row,row.binding,"ready",t)||t>=row.binding.expiresAt||t-row.binding.issuedAt>300||
       row.binding.account!==b.account||row.binding.subject!==b.subject||row.binding.session!==b.session)return null;
    }
    const t=sec();if(t<start||t>=start+ttl)return null;await q("DELETE FROM bfit_customer_state.confirmation WHERE expires<=$1",[t]);if(await count(q,"bfit_customer_state.confirmation")>=capacity)return null;return (await q("INSERT INTO bfit_customer_state.confirmation VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING RETURNING token_hash",[th,bh,sh,start,start+ttl])).length===1?token:null;});}catch{return null;}},
  async consume(token,b,{browserToken=null}={}){try{if(!digest(token)||!confirmOk(b)||b.account===null)return false;b=structuredClone(b);const start=sec(),[th,bh,sh]=await Promise.all([sha(token),bindingHash(b),sha(b.sessionRef)]);return await tx(async q=>{
    if(browserFenceEnabled===true&&!await browserFence.lockAdmission(q,browserToken,b.sessionRef))return false;
    // Same credential row lock as issuance/retirement; never accept a grant
    // from a pending, expired, mismatched or retired credential.
    const r=await read(q,b.sessionRef,true),now=sec();
    if(!r||!matches(r,r.binding,"ready",now)||now>=r.binding.expiresAt||now-r.binding.issuedAt>300||r.binding.account!==b.account||r.binding.subject!==b.subject||r.binding.session!==b.session)return false;
    const rows=await q("DELETE FROM bfit_customer_state.confirmation WHERE token_hash=$1 RETURNING binding_hash,session_hash,issued::text,expires::text",[th]),t=sec();return rows.length===1&&t>=start&&rows[0].binding_hash===bh&&rows[0].session_hash===sh&&Number(rows[0].issued)<=t&&t<Number(rows[0].expires);});}catch{return false;}},
  async revokeSession(ref){try{if(!digest(ref))return false;const sh=await sha(ref);return await tx(async q=>{const r=await read(q,ref,true);if(!r||r.state!=="retired"||r.nonce!==null||r.ciphertext!==null)return false;await q("DELETE FROM bfit_customer_state.confirmation WHERE session_hash=$1",[sh]);const rows=await q("SELECT NOT EXISTS(SELECT 1 FROM bfit_customer_state.confirmation WHERE session_hash=$1) AS absent",[sh]);return rows.length===1&&rows[0].absent===true;});}catch{return false;}}
 });
 const verifier=async(s,b)=>hex(await crypto.subtle.sign("HMAC",flowKey,enc.encode(JSON.stringify(["bfit-customer-pkce-v1",origin,s,b]))));
 const kinds=new Set(enrollmentEnabled===true?["established-sign-in","first-enrollment"]:["established-sign-in"]);
 const flows=Object.freeze({
  async begin({explicit=false,kind}={}){try{if(explicit!==true||!kinds.has(kind))return null;const start=ms(),state=random(),browser=random(),[s,b,v]=await Promise.all([sha(state),sha(browser),verifier(state,browser)]),expiresAtMs=start+300000,challenge=b64(await crypto.subtle.digest("SHA-256",enc.encode(v)));return await tx(async q=>{await locked(q,58241033);const t=ms();if(t<start||t>=expiresAtMs)return null;await q("DELETE FROM bfit_customer_state.pkce_flow WHERE expires<=$1",[t]);if(await count(q,"bfit_customer_state.pkce_flow")>=capacity)return null;return (await q("INSERT INTO bfit_customer_state.pkce_flow(state_hash,browser_hash,kind,created,expires) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING RETURNING state_hash",[s,b,kind,start,expiresAtMs])).length===1?{state,challenge,method:"S256",expiresAtMs,cookie:"__Host-bfit-flow="+browser+"; Max-Age=300; Path=/; Secure; HttpOnly; SameSite=Lax"}:null;});}catch{return null;}},
  async consume(state,browser){try{if(!digest(state)||!digest(browser))return null;const start=ms(),[s,b,v]=await Promise.all([sha(state),sha(browser),verifier(state,browser)]);return await tx(async q=>{const t0=ms();if(t0<start)return null;const rows=atomicBrowserPublication===true?await q("UPDATE bfit_customer_state.pkce_flow SET consumed=true WHERE state_hash=$1 AND browser_hash=$2 AND NOT consumed AND created<=$3 AND expires>$3 RETURNING kind,created::text,expires::text",[s,b,t0]):await q("DELETE FROM bfit_customer_state.pkce_flow WHERE state_hash=$1 AND browser_hash=$2 RETURNING kind,created::text,expires::text",[s,b]),t=ms();if(rows.length!==1||t<start||t<Number(rows[0].created)||t>=Number(rows[0].expires)||!kinds.has(rows[0].kind))return null;return {kind:rows[0].kind,verifier:v,expiresAtMs:Number(rows[0].expires)};});}catch{return null;}},
  async cancel(browser){try{if(!digest(browser))return false;const b=await sha(browser);return await tx(async q=>(await q("DELETE FROM bfit_customer_state.pkce_flow WHERE browser_hash=$1 RETURNING state_hash",[b])).length===1);}catch{return false;}},
  async verifyAbsent(browser){try{if(!digest(browser))return false;const b=await sha(browser);return await tx(async q=>{const rows=await q("SELECT NOT EXISTS(SELECT 1 FROM bfit_customer_state.pkce_flow WHERE browser_hash=$1) AS absent",[b]);return rows.length===1&&rows[0].absent===true;});}catch{return false;}}
 });
 const browserFence=browserFenceEnabled===true?createBrowserFence({tx,sha,random,read,sec,ms,capacity,atomicPublication:atomicBrowserPublication===true}):null;
 return Object.freeze({vault,confirmations,flows,browserFence});
}
