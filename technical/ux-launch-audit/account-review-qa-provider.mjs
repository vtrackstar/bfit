// Private QA provider connector for the existing account-review session boundary.
// Uses the existing live-endpoint contracts; never deployed by this module.
// The caller supplies an independently qualified server-only credential vault.
// No sign-in, customer admission, credential logging, or workout write route.
// QA account and subject are fixed configuration; the provider enforces its own
// disposable-account admission. Do not substitute a customer identity.
import {createHostedSessionContext} from "../provider-sandbox/hosted-session-context-candidate.mjs";
import {createHostedMixedAccountContext} from "../provider-sandbox/hosted-mixed-account-context-candidate.mjs";
import {createMixedInventoryLoader} from "../provider-sandbox/hosted-mixed-inventory-candidate.mjs";
import {createMixedExport} from "../provider-sandbox/hosted-mixed-export-candidate.mjs";
const BASE="https://plymigufepnnlzgybpuh.supabase.co";
const uuid=x=>typeof x==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);
const hex=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const exact=(v,k)=>v!==null&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const ms=x=>Number.isSafeInteger(x)&&x>=0;
const authOk=x=>typeof x==="string"&&x.length<=8200&&/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(x);
const sameHead=(a,b)=>a&&b&&a.revision===b.revision&&a.generation===b.generation&&a.digest===b.digest;
const F=["account","subject","session","identityRevision","consentRevision","consentEpoch"];
export function createQaReviewProvider({publishableKey,qaAccount,qaSubject,vault,fetcher=fetch,clock=Date.now}={}){
 if(!/^sb_publishable_[A-Za-z0-9_-]{8,200}$/.test(publishableKey??"")||!uuid(qaAccount)||!uuid(qaSubject)||qaAccount===qaSubject||![vault?.get,vault?.consume,fetcher,clock].every(f=>typeof f==="function"))throw Error("QA-only provider configuration required");
 const sessionCheck=createHostedSessionContext({publishableKey,fetcher,clock:()=>Math.floor(clock()/1000)});
 const accountCheck=createHostedMixedAccountContext({publishableKey,fetcher,clock});
 const readExport=createMixedExport({publishableKey,qaAccount,qaSubject,fetcher,clock});
 const bindingOk=b=>exact(b,["providerRef","account","subject","session","expiresAtMs"])&&hex(b.providerRef)&&b.account===qaAccount&&b.subject===qaSubject&&uuid(b.session)&&ms(b.expiresAtMs);
 const entryOk=(v,b)=>exact(v,["authorization","account","subject","session"])&&authOk(v.authorization)&&v.account===b.account&&v.subject===b.subject&&v.session===b.session;
 const sameEntry=(a,b)=>a.authorization===b.authorization&&a.account===b.account&&a.subject===b.subject&&a.session===b.session;
 const match=(c,b)=>c?.subject===b.subject&&c.session===b.session;
 async function current(b){
  if(!bindingOk(b)||!ms(clock())||clock()>=b.expiresAtMs)return null;
  const entry=await vault.get(b.providerRef);if(!entryOk(entry,b))return null;
  const bound=await accountCheck(entry.authorization,qaAccount);
  if(!bound||!match(bound.context,b))return null;
  const context=Object.fromEntries(F.map(k=>[k,bound.context[k]]));
  const load=createMixedInventoryLoader({publishableKey,authorization:entry.authorization,qaAccount,qaSubject,fetcher});
  const snapshot=await load(context);
  if(!snapshot||snapshot.account!==qaAccount||snapshot.subject!==qaSubject)return null;
  const head={revision:snapshot.revision,generation:snapshot.generation,digest:snapshot.digest};
  const fresh=await bound.recheck(),t=clock();
  const stored=await vault.get(b.providerRef);
  if(!fresh||!F.every(k=>fresh[k]===context[k])||!entryOk(stored,b)||!sameEntry(entry,stored)||!ms(t)||t<fresh.issuedAt||t>=Math.min(b.expiresAtMs,fresh.expiresAt,bound.context.expiresAt))return null;
  return {entry,context:{account:qaAccount,subject:qaSubject,session:b.session,head,checkedAtMs:t,validUntilMs:Math.min(b.expiresAtMs,fresh.expiresAt,bound.context.expiresAt),releaseAdmission:false}};
 }
 return Object.freeze({
  async resolveContext(binding){try{return (await current(binding))?.context??null;}catch{return null;}},
  async loadVerifiedExport(binding,expected){
   const first=await current(binding);
   if(!first||expected?.account!==qaAccount||expected.subject!==qaSubject||expected.session!==binding.session||!sameHead(first.context.head,expected.head))throw Error("QA history unavailable");
   const packet=await readExport(first.entry.authorization,{explicit:true});
   const after=await current(binding);
   if(!after||!sameEntry(first.entry,after.entry)||packet.status!=="training-export-reviewed"||packet.export?.format!=="mixed-history-v1"||!sameHead(packet.export.head,first.context.head)||!sameHead(after.context.head,first.context.head))throw Error("QA history unavailable");
   return packet;
  },
  async revoke(binding){
   try{
    if(!bindingOk(binding))return false;
    // Consume only the exact stored session reference once; local access is
    // already removed by the session boundary. Never retry remote logout.
    const entry=await vault.consume(binding.providerRef);
    if(!entryOk(entry,binding))return false;
    const check=await sessionCheck(entry.authorization);
    if(!check||!match(check.context,binding))return false;
    const out=await fetcher(BASE+"/auth/v1/logout?scope=local",{method:"POST",headers:{apikey:publishableKey,authorization:entry.authorization,accept:"application/json"},redirect:"error",cache:"no-store",signal:AbortSignal.timeout(5000)});
    if(out.status!==204)return false;
    // A transport error is NOT evidence of a revoked session. Require the
    // existing independently scoped QA RPC to return the literal false.
    const proof=await fetcher(BASE+"/rest/v1/rpc/bfit_qa_session_active",{method:"POST",headers:{apikey:publishableKey,authorization:entry.authorization,"content-type":"application/json",accept:"application/json"},body:"{}",redirect:"error",cache:"no-store",signal:AbortSignal.timeout(5000)});
    if(!proof.ok||!proof.body||!proof.headers.get("content-type")?.includes("application/json"))return false;
    const reader=proof.body.getReader();let raw="",n=0;
    try{for(;;){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>16){void reader.cancel().catch(()=>{});return false;}raw+=new TextDecoder().decode(value);}}finally{reader.releaseLock();}
    return raw.trim()==="false"&&await vault.get(binding.providerRef)===null;
   }catch{return false;}
  }
 });
}
