// Default-off browser fence: shares the existing state lane transaction.
// The caller must bind every connected operation to allows() or stronger
// same-transaction admission. This is not a guest data authority.
export function createBrowserFence({tx,sha,random,read,sec,ms,capacity,atomicPublication=false}){
 const hex=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
 const epoch=v=>Number.isSafeInteger(v)&&v>=0&&v<Number.MAX_SAFE_INTEGER-1;
 const one=r=>Array.isArray(r)&&r.length===1?r[0]:null;
 const row=async(q,b)=>one(await q("SELECT epoch::text,phase,flow_hash,credential_ref FROM bfit_customer_state.browser_fence WHERE browser_hash=$1 FOR UPDATE",[b]));
 const guarded=async(fn,otherwise=null)=>{try{return await fn();}catch{return otherwise;}};
 const retire=async(q,ref)=>{
  const r=await read(q,ref,true);if(!r)throw Error("browser credential missing");
  if(r.state!=="retired"&&!one(await q("UPDATE bfit_customer_state.credential SET state='retired',nonce=NULL,ciphertext=NULL WHERE ref=$1 AND state<>'retired' RETURNING ref",[ref])))throw Error("browser retirement held");
  const after=await read(q,ref);if(after?.state!=="retired"||after.nonce!==null||after.ciphertext!==null)throw Error("browser retirement unconfirmed");
  const sh=await sha(ref);
  await q("DELETE FROM bfit_customer_state.confirmation WHERE session_hash=$1",[sh]);
  if(one(await q("SELECT NOT EXISTS(SELECT 1 FROM bfit_customer_state.confirmation WHERE session_hash=$1) AS absent",[sh]))?.absent!==true)throw Error("confirmation cleanup held");
 };
 const idle=async(q,b,r)=>{
  if(!epoch(Number(r.epoch)))throw Error("epoch limit");
  if(r.flow_hash)await q("DELETE FROM bfit_customer_state.pkce_flow WHERE browser_hash=$1",[r.flow_hash]);
  if(r.credential_ref)await retire(q,r.credential_ref);
  if(!one(await q("UPDATE bfit_customer_state.browser_fence SET epoch=epoch+1,phase='idle',flow_hash=NULL,credential_ref=NULL WHERE browser_hash=$1 AND epoch=$2 RETURNING epoch::text",[b,Number(r.epoch)])))throw Error("browser invalidation held");
 };
 const lockRenewal=async(q,token,ref)=>{
  if(!hex(token)||!hex(ref))return null;
  const r=await row(q,await sha(token));
  if(!r||r.phase!=="active"||r.credential_ref!==ref||!epoch(Number(r.epoch)))return null;
  const v=await read(q,ref,true),t=sec();
  if(!v||!["ready","pending"].includes(v.state)||t<v.binding.issuedAt||t>=v.binding.localUntil)return null;
  return {epoch:Number(r.epoch),binding:v.binding,state:v.state};
 };
 const lockAdmission=async(q,token,ref)=>{
  const x=await lockRenewal(q,token,ref),t=sec();
  if(!x||x.state!=="ready"||t>=x.binding.expiresAt||t-x.binding.issuedAt>300)return null;
  return {epoch:x.epoch,binding:x.binding};
 };
 // Trusted state-lane operation; callback context comes from the claimed route,
 // never a client JSON body. Insert and pointer publication share this transaction.
 const lockClaim=async(q,context)=>{
  if(!context||Object.keys(context).length!==3||!hex(context.browserToken)||!hex(context.flowToken)||!epoch(context.epoch))return null;
  const b=await sha(context.browserToken),f=await sha(context.flowToken),r=await row(q,b);
  if(!r||r.phase!=="claimed"||Number(r.epoch)!==context.epoch||r.flow_hash!==f)return null;
  const now=ms();
  const proof=one(await q("SELECT browser_hash FROM bfit_customer_state.pkce_flow WHERE browser_hash=$1 AND consumed AND created<=$2 AND expires>$2 FOR UPDATE",[f,now]));
  if(!proof)return null;
  return {b,f,epoch:context.epoch};
 };
 const publishInserted=async(q,claim,ref)=>{
  if(!claim||!hex(ref)||!hex(claim.f))throw Error("publication held");
  if(!one(await q("DELETE FROM bfit_customer_state.pkce_flow WHERE browser_hash=$1 AND consumed AND created<=$2 AND expires>$2 RETURNING browser_hash",[claim.f,ms()])))throw Error("consumed flow proof held");
  if(!one(await q("UPDATE bfit_customer_state.browser_fence SET phase='active',flow_hash=NULL,credential_ref=$2 WHERE browser_hash=$1 AND epoch=$3 AND phase='claimed' RETURNING epoch::text",[claim.b,ref,claim.epoch])))throw Error("publication held");
  const r=await row(q,claim.b);
  if(r?.phase!=="active"||Number(r.epoch)!==claim.epoch||r.credential_ref!==ref)throw Error("publication readback held");
 };
 return Object.freeze({
  atomicPublication,lockClaim,publishInserted,lockRenewal,
  async renewalSnapshot(token,ref){return guarded(()=>tx(async q=>{const x=await lockRenewal(q,token,ref);return x?.state==="ready"?{epoch:x.epoch,binding:x.binding}:null;}));},
  async verifyPublication(token,generation,ref){return guarded(async()=>{
   if(!epoch(generation))return false;
   return await tx(async q=>{const snap=await lockAdmission(q,token,ref);return !!snap&&snap.epoch===generation&&snap.binding.generation===0;});
  },false);},
  async abortPublication(token,generation){return guarded(async()=>{
   if(!atomicPublication||!hex(token)||!epoch(generation))return false;const b=await sha(token);
   return await tx(async q=>{const r=await row(q,b);if(!r||Number(r.epoch)!==generation||!["pending","claimed","active"].includes(r.phase))return false;await idle(q,b,r);return true;});
  },false);},
  // Trusted state-lane callers only; q is the existing restricted transaction.
  lockAdmission,
  async snapshot(token,ref){return guarded(()=>tx(q=>lockAdmission(q,token,ref)));},
  async initialize(){return guarded(async()=>{
   const token=random(),b=await sha(token);
   return await tx(async q=>{
    await q("SELECT pg_advisory_xact_lock($1::bigint)",[58241034]);
    const n=one(await q("SELECT count(*)::text AS n FROM bfit_customer_state.browser_fence"));
    if(!n||Number(n.n)>=capacity)return null;
    return one(await q("INSERT INTO bfit_customer_state.browser_fence(browser_hash,phase) VALUES($1,'idle') ON CONFLICT DO NOTHING RETURNING browser_hash",[b]))?token:null;
   });
  });},
  async begin(token,flow){return guarded(async()=>{
   if(!hex(token)||!hex(flow))return null;const b=await sha(token),f=await sha(flow);
   return await tx(async q=>{const r=await row(q,b);if(!r||r.phase!=="idle"||!epoch(Number(r.epoch)))return null;
    const live=one(await q(atomicPublication?"SELECT browser_hash FROM bfit_customer_state.pkce_flow WHERE browser_hash=$1 AND NOT consumed AND created<=$2 AND expires>$2":"SELECT browser_hash FROM bfit_customer_state.pkce_flow WHERE browser_hash=$1",atomicPublication?[f,ms()]:[f]));if(!live)return null;
    const a=one(await q("UPDATE bfit_customer_state.browser_fence SET epoch=epoch+1,phase='pending',flow_hash=$2 WHERE browser_hash=$1 AND epoch=$3 RETURNING epoch::text",[b,f,Number(r.epoch)]));
    return a?Number(a.epoch):null;});
  });},
  async claim(token,flow){return guarded(async()=>{
   if(!hex(token)||!hex(flow))return null;const b=await sha(token),f=await sha(flow);
   return await tx(async q=>{const r=await row(q,b);if(!r||r.phase!=="pending"||r.flow_hash!==f||!epoch(Number(r.epoch)))return null;
    if(atomicPublication&&!one(await q("SELECT browser_hash FROM bfit_customer_state.pkce_flow WHERE browser_hash=$1 AND NOT consumed AND created<=$2 AND expires>$2",[f,ms()])))return null;
    return one(await q("UPDATE bfit_customer_state.browser_fence SET phase='claimed' WHERE browser_hash=$1 AND epoch=$2 RETURNING epoch::text",[b,Number(r.epoch)]))?Number(r.epoch):null;});
  });},
  async publish(token,generation,ref){return guarded(async()=>{
   if(atomicPublication||!hex(token)||!hex(ref)||!epoch(generation))return false;const b=await sha(token);
   return await tx(async q=>{const r=await row(q,b);if(!r||r.phase!=="claimed"||Number(r.epoch)!==generation)return false;
    // Flow must have been consumed by the one-use credential lifecycle.
    if(one(await q("SELECT browser_hash FROM bfit_customer_state.pkce_flow WHERE browser_hash=$1",[r.flow_hash])))return false;
    const v=await read(q,ref,true),t=sec();if(!v||v.state!=="ready"||v.binding.generation!==0||t<v.binding.issuedAt||t>=Math.min(v.binding.expiresAt,v.binding.localUntil)||t-v.binding.issuedAt>60)return false;
    return !!one(await q("UPDATE bfit_customer_state.browser_fence SET phase='active',flow_hash=NULL,credential_ref=$2 WHERE browser_hash=$1 AND epoch=$3 RETURNING epoch::text",[b,ref,generation]));});
  },false);},
  async abort(token,generation){return guarded(async()=>{
   if(!hex(token)||!epoch(generation))return false;const b=await sha(token);
   return await tx(async q=>{const r=await row(q,b);if(!r||Number(r.epoch)!==generation||!["pending","claimed"].includes(r.phase))return false;await idle(q,b,r);return true;});
  },false);},
  async logout(token){return guarded(async()=>{
   if(!hex(token))return null;const b=await sha(token);
   return await tx(async q=>{const r=await row(q,b);if(!r)return null;
    const ref=r.credential_ref;await idle(q,b,r);return {ref};});
  });},
  async allows(token,ref){return guarded(async()=>{
   if(!hex(token)||!hex(ref))return false;const b=await sha(token);
   return await tx(async q=>!!await lockAdmission(q,token,ref));
  },false);}
 });
}
