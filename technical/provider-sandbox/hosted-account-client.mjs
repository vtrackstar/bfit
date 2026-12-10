// Actual provider browser adapter. Dedicated QA account only; no public signup,
// training upload, restore, or local-authority mutation. Credentials in memory only.
const BASE="https://plymigufepnnlzgybpuh.supabase.co",KEY="sb_publishable_Yxmfhv1caCkF68bmulXYEA_jkvaxCuA";
const EMAIL="bfit-qa-test@example.com",MAX=1048576;
const endpoints=Object.freeze({login:"/auth/v1/token?grant_type=password",user:"/auth/v1/user",logout:"/auth/v1/logout?scope=local",session:"/rest/v1/rpc/bfit_qa_session_active",enroll:"/rest/v1/rpc/bfit_account_enroll",control:"/rest/v1/rpc/bfit_account_control",history:"/rest/v1/rpc/bfit_qa_history_read",exportHistory:"/rest/v1/rpc/bfit_qa_history_export",restoreReview:"/rest/v1/rpc/bfit_qa_restore_review",initializeConsent:"/rest/v1/rpc/bfit_account_initialize_consent"});
const uuid=x=>typeof x==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);
const token=x=>typeof x==="string"&&x.length>=20&&x.length<=8192&&/^[A-Za-z0-9_.-]+$/.test(x);
const int=x=>Number.isSafeInteger(x)&&x>=0;
const exact=(x,keys)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const check=(x)=>{if(!x)throw Error("Account request needs review");};
const digest=async raw=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(raw))),x=>x.toString(16).padStart(2,"0")).join("");
const known=new Set(["bfit-first-pushup-v1","bfit-first-pullup-v1","bfit-first-pistol-squat-v1","bfit-first-5k-dev-v1","bfit-glutes-v1","bfit-mobility-draft-v1","bfit.conditioning.public.v1","bfit-50plus-v1","bfit-weekend-warrior-v1"]);
export function createHostedAccountClient(transport=fetch){
 let access=null,account=null,state=null,pendingRecovery=null,busy=false,uncertainLogout=false;
 async function call(name,body,method="POST",authenticated=true){
  check(Object.hasOwn(endpoints,name)&&(!authenticated||token(access)));
  const url=BASE+endpoints[name],headers={apikey:KEY,Accept:"application/json"};
  if(authenticated)headers.Authorization="Bearer "+access;
  if(body!==undefined)headers["Content-Type"]="application/json";
  const r=await transport(url,{method,headers,body:body===undefined?undefined:JSON.stringify(body),cache:"no-store",credentials:"omit",redirect:"error",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(12000)});
  check(r.url===url&&!r.redirected);
  if(name==="logout")return {code:r.status,value:null};
  if(r.status!==200)return {code:r.status,value:null};
  check(r.headers.get("content-type")?.toLowerCase().includes("application/json")&&r.body);
  const reader=r.body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true});
  let raw="",size=0;try{
   for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX){await reader.cancel();throw Error("Response limit");}raw+=decoder.decode(value,{stream:true});}
   raw+=decoder.decode();
  }finally{reader.releaseLock();}
  return {code:r.status,value:JSON.parse(raw)};
 }
 function clear(){access=null;account=null;state=null;pendingRecovery=null;}
 async function signout(){
  const had=!!access;let confirmed=!had&&!uncertainLogout;
  try{if(had){const r=await call("logout",undefined);confirmed=[200,204].includes(r.code);}}
  catch{confirmed=false;}
  finally{clear();uncertainLogout=!confirmed;}
  return {status:confirmed?"signed-out":"logout-unconfirmed"};
 }
 async function session(){const r=await call("session",{});check(r.code===200&&r.value===true);}
 function controlShape(v,status){
  return exact(v,["status","lifecycle","identityRevision","consentRevision","epoch","enabled","uploadAuthorized","releaseAdmission"])&&v.status===status&&["active","paused","deletion-review"].includes(v.lifecycle)&&int(v.identityRevision)&&v.identityRevision>=1&&int(v.consentRevision)&&int(v.epoch)&&typeof v.enabled==="boolean"&&(!v.enabled||v.lifecycle==="active")&&v.uploadAuthorized===false&&v.releaseAdmission===false;
 }
 async function inspect(){
  check(uuid(account));await session();
  const r=await call("control",{p_account:account,p_operation:"inspect",p_identity_revision:null,p_consent_revision:null,p_epoch:null,p_explicit:false});
  check(r.code===200&&controlShape(r.value,"account-state"));state=structuredClone(r.value);return {...state};
 }
 async function guarded(fn){
  if(busy)return {status:"busy"};
  busy=true;try{return await fn();}catch{state=null;pendingRecovery=null;return {status:"review-required"};}finally{busy=false;}
 }
 return Object.freeze({
  signIn(email,password){return guarded(async()=>{
   check(!access&&!uncertainLogout&&email===EMAIL&&typeof password==="string"&&password.length>=16&&password.length<=1024);
   try{
    const r=await call("login",{email,password},"POST",false);
    if(r.code===200&&token(r.value?.access_token))access=r.value.access_token;
    check(r.code===200&&token(access)&&r.value?.token_type?.toLowerCase()==="bearer"&&uuid(r.value?.user?.id));
    const u=await call("user",undefined,"GET");
    check(u.code===200&&u.value?.id===r.value.user.id&&u.value.email===EMAIL&&u.value.role==="authenticated"&&u.value.is_anonymous===false&&typeof u.value.email_confirmed_at==="string"&&!!u.value.email_confirmed_at);
    await session();return {status:"signed-in"};
   }catch{const out=await signout();return {status:out.status==="logout-unconfirmed"?out.status:"review-required"};}
  });},
  connect(explicit){return guarded(async()=>{
   check(access&&explicit===true);await session();
   const r=await call("enroll",{p_explicit:true});
   check(r.code===200&&exact(r.value,["status","accountId","revision","uploadAuthorized","releaseAdmission"])&&r.value.status==="account-ready"&&uuid(r.value.accountId)&&int(r.value.revision)&&r.value.revision>=1&&r.value.uploadAuthorized===false&&r.value.releaseAdmission===false);
   account=r.value.accountId;
   if(r.value.revision===1){const q=await call("initializeConsent",{p_account:account});check(q.code===200&&exact(q.value,["status","enabled","revision","epoch","releaseAdmission"])&&q.value.status==="consent-initialized"&&q.value.enabled===false&&q.value.revision===0&&q.value.epoch===1&&q.value.releaseAdmission===false);}
   return await inspect();
  });},
  inspect(){return guarded(async()=>{pendingRecovery=null;return await inspect();});},
  change(operation,explicit){return guarded(async()=>{
   pendingRecovery=null;check(explicit===true&&state&&["enable-sync","pause","resume"].includes(operation));await session();
   const before=structuredClone(state),r=await call("control",{p_account:account,p_operation:operation,p_identity_revision:before.identityRevision,p_consent_revision:before.consentRevision,p_epoch:before.epoch,p_explicit:true});
   state=null;check(r.code===200&&controlShape(r.value,"control-applied"));
   check(r.value.identityRevision===before.identityRevision+1&&r.value.consentRevision===before.consentRevision+1&&r.value.epoch===before.epoch+1&&r.value.lifecycle===(operation==="pause"?"paused":"active")&&r.value.enabled===(operation==="enable-sync"));
   const verified=await inspect();check(Object.keys(verified).every(k=>k==="status"||verified[k]===r.value[k]));return verified;
  });},
  readHistory(){return guarded(async()=>{
   check(state?.enabled===true&&state.lifecycle==="active"&&uuid(account));await session();
   const r=await call("history",{p_account:account});check(r.code===200);
   if(exact(r.value,["status","releaseAdmission"])&&r.value.status==="no-history"&&r.value.releaseAdmission===false)return {status:"no-history"};
   const v=r.value;check(exact(v,["status","revision","digest","payload","releaseAdmission"])&&v.status==="readback"&&int(v.revision)&&v.revision>=1&&v.releaseAdmission===false&&typeof v.payload==="string"&&/^[a-f0-9]{64}$/.test(v.digest)&&await digest(v.payload)===v.digest);
   const rows=JSON.parse(v.payload);check(Array.isArray(rows)&&rows.length===9&&new Set(rows.map(x=>x[0])).size===9&&rows.every(x=>Array.isArray(x)&&x.length===2&&known.has(x[0])&&typeof x[1]==="string"));
   // Return only metadata; no raw workout records, device writes, or recovery authority.
   return {status:"history-checked",revision:v.revision,recordCount:rows.length};
  });},
  exportHistory(explicit){return guarded(async()=>{
   check(explicit===true&&state&&["active","paused"].includes(state.lifecycle)&&uuid(account));await session();
   const before=structuredClone(state),r=await call("exportHistory",{p_account:account,p_identity_revision:before.identityRevision,p_consent_revision:before.consentRevision,p_epoch:before.epoch,p_explicit:true});
   check(r.code===200);
   if(exact(r.value,["status","releaseAdmission"])&&r.value.status==="no-history"&&r.value.releaseAdmission===false)return {status:"no-history"};
   const v=r.value;check(exact(v,["status","format","scope","highWater","records","completeAccountExport","localRecordsChanged","releaseAdmission"])&&v.status==="export-ready"&&v.format==="bfit-qa-training-history-v1"&&v.scope==="synchronized-training-history-only"&&v.completeAccountExport===false&&v.localRecordsChanged===false&&v.releaseAdmission===false&&int(v.highWater)&&v.highWater>=1&&v.highWater<=16&&Array.isArray(v.records)&&v.records.length===v.highWater);
   for(const [i,e] of v.records.entries()){
    check(exact(e,["revision","digest","payload"])&&e.revision===i+1&&typeof e.payload==="string"&&/^[a-f0-9]{64}$/.test(e.digest)&&await digest(e.payload)===e.digest);
    const rows=JSON.parse(e.payload);check(Array.isArray(rows)&&rows.length===9&&new Set(rows.map(x=>x[0])).size===9&&rows.every(x=>Array.isArray(x)&&x.length===2&&known.has(x[0])&&typeof x[1]==="string"));
   }
   const after=await inspect();check(Object.keys(before).every(k=>before[k]===after[k]));
   return {status:"export-ready",data:v};
  });},
  previewRecovery(){return guarded(async()=>{
   pendingRecovery=null;check(state?.enabled===true&&state.lifecycle==="active"&&uuid(account));await session();
   const before=structuredClone(state),r=await call("history",{p_account:account});check(r.code===200);
   const v=r.value;check(exact(v,["status","revision","digest","payload","releaseAdmission"])&&v.status==="readback"&&int(v.revision)&&v.revision>=1&&v.releaseAdmission===false&&typeof v.payload==="string"&&/^[a-f0-9]{64}$/.test(v.digest)&&await digest(v.payload)===v.digest);
   const rows=JSON.parse(v.payload);check(Array.isArray(rows)&&rows.length===9&&new Set(rows.map(x=>x[0])).size===9&&rows.every(x=>Array.isArray(x)&&x.length===2&&known.has(x[0])&&typeof x[1]==="string"));
   // This page is NOT the active training device. Bind an explicitly unverified
   // review-only observation; do not claim an empty device or local admission.
   const device=crypto.randomUUID(),observation=await digest(JSON.stringify({scope:"qa-copy-review-only",device,emptyDeviceVerified:false}));
   const packet={p_account:account,p_identity_revision:before.identityRevision,p_consent_revision:before.consentRevision,p_epoch:before.epoch,p_revision:v.revision,p_digest:v.digest,p_device:device,p_observation_digest:observation};
   const q=await call("restoreReview",{...packet,p_operation:"preview",p_handle:null,p_explicit:false});
   const p=q.value;check(q.code===200&&exact(p,["status","reviewDigest","revision","digest","recordCount","expiresInSeconds","destinationVerified","restoreAuthorized","releaseAdmission"])&&p.status==="restore-preview"&&/^[a-f0-9]{64}$/.test(p.reviewDigest)&&p.revision===v.revision&&p.digest===v.digest&&p.recordCount===9&&p.expiresInSeconds===120&&p.destinationVerified===false&&p.restoreAuthorized===false&&p.releaseAdmission===false);
   const after=await inspect();check(Object.keys(before).every(k=>before[k]===after[k]));
   pendingRecovery={packet,handle:p.reviewDigest,expires:Date.now()+115000};
   return {status:"recovery-preview",revision:p.revision,recordCount:9};
  });},
  finishRecovery(operation,explicit){return guarded(async()=>{
   const p=pendingRecovery;pendingRecovery=null;
   check(p&&explicit===true&&["confirm","cancel"].includes(operation)&&Date.now()<=p.expires&&state?.enabled===true&&state.lifecycle==="active");await session();
   const q=await call("restoreReview",{...p.packet,p_operation:operation,p_handle:p.handle,p_explicit:true});check(q.code===200);
   const v=q.value;
   if(operation==="cancel"){check(exact(v,["status","releaseAdmission"])&&v.status==="restore-review-cancelled"&&v.releaseAdmission===false);return {status:"recovery-cancelled"};}
   check(exact(v,["status","record","destinationVerified","localRecordsChanged","restoreAuthorized","applyAuthorized","trainingAuthorized","releaseAdmission"])&&v.status==="restore-copy-reviewed"&&["destinationVerified","localRecordsChanged","restoreAuthorized","applyAuthorized","trainingAuthorized","releaseAdmission"].every(k=>v[k]===false));
   const r=v.record;check(exact(r,["revision","digest","payload"])&&r.revision===p.packet.p_revision&&r.digest===p.packet.p_digest&&typeof r.payload==="string"&&await digest(r.payload)===r.digest);
   const rows=JSON.parse(r.payload);check(Array.isArray(rows)&&rows.length===9&&new Set(rows.map(x=>x[0])).size===9&&rows.every(x=>Array.isArray(x)&&x.length===2&&known.has(x[0])&&typeof x[1]==="string"));
   return {status:"recovery-copy-checked",revision:r.revision,recordCount:rows.length};
  });},
  signOut(){return guarded(signout);},
  forget(){clear();}
 });
}
