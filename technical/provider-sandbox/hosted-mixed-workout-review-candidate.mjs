// Server-side QA-only review candidate. No route, signer or storage writer.
// Caller cannot supply history, account authorization, scope, or trusted clock.
import {createHostedMixedAccountContext} from "./hosted-mixed-account-context-candidate.mjs";
import {replayWorkspace} from "../advanced-tracking/durable-workspace-replay.fixture.mjs";
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const HEX=/^[0-9a-f]{64}$/;
const ID=/^fixture-[a-z0-9-]{1,62}$/;
const exact=(v,k)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const int=n=>Number.isSafeInteger(n)&&n>=0;
const utf8=s=>new TextEncoder().encode(s);
const bytes=v=>utf8(JSON.stringify(v));
const hashRaw=async s=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",utf8(s))),x=>x.toString(16).padStart(2,"0")).join("");
const hash=v=>hashRaw(JSON.stringify(v));
function safe(v,depth=0){
 if(depth>64)return false;
 if(v===null||typeof v==="boolean"||typeof v==="string")return true;
 if(typeof v==="number")return Number.isFinite(v)&&(!Number.isInteger(v)||Number.isSafeInteger(v));
 if(Array.isArray(v))return v.every(x=>safe(x,depth+1));
 return v!==null&&typeof v==="object"&&Object.values(v).every(x=>safe(x,depth+1));
}
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const HOLD=()=>({status:"review-required",writeAuthorized:false,releaseAdmission:false});
const PIN="35793e5feb085106e4875ae6acee93d96a650d5e";
export function createHostedMixedWorkoutReview({publishableKey,fetcher=fetch,clock=Date.now,qaAccount,qaSubject,loadVerifiedHead,encodeCandidate,build=PIN}={}){
 // Explicit server-owned disposable QA allowlist. Never expose this module
 // to real member data or let a request select any adapter or configuration.
 if(!UUID.test(qaAccount??"")||!UUID.test(qaSubject??"")||typeof loadVerifiedHead!=="function"||typeof encodeCandidate!=="function"||build!==PIN)throw Error("review configuration");
 const getContext=createHostedMixedAccountContext({publishableKey,fetcher,clock});
 return async (authorization,request)=>{
  try{
   if(!exact(request,["batchId","baseRevision","baseDigest","commands"])||!ID.test(request.batchId??"")||!int(request.baseRevision)||!HEX.test(request.baseDigest??"")||!Array.isArray(request.commands)||request.commands.length<1||request.commands.length>100||bytes(request).length>1048576)return HOLD();
   request=structuredClone(request);if(!safe(request))return HOLD();
   const bound=await getContext(authorization,qaAccount);if(!bound||bound.context.subject!==qaSubject)return HOLD();
   const first=bound.context;
   const snapshot=await loadVerifiedHead({account:qaAccount,subject:qaSubject,session:first.session,identityRevision:first.identityRevision,consentRevision:first.consentRevision,consentEpoch:first.consentEpoch});
   if(!exact(snapshot,["account","subject","generation","revision","digest","stateRaw"])||snapshot.account!==qaAccount||snapshot.subject!==qaSubject||!int(snapshot.generation)||snapshot.revision!==request.baseRevision||snapshot.digest!==request.baseDigest)return HOLD();
   if(typeof snapshot.stateRaw!=="string"||utf8(snapshot.stateRaw).length>4194304||await hashRaw(snapshot.stateRaw)!==snapshot.digest)return HOLD();
   const s=JSON.parse(snapshot.stateRaw);if(!safe(s))return HOLD();
   if(!exact(s,["format","scope","generation","revision","native","advanced"])||s.format!==1||s.revision!==snapshot.revision||s.generation!==snapshot.generation||!Array.isArray(s.native)||!Array.isArray(s.advanced)||s.advanced.length+request.commands.length>1000||bytes(s).length>4194304)return HOLD();
   const scope={tenant:"fixture-bfit-personal",subject:"fixture-"+(await hash(["bfit-workspace-scope-v1",qaAccount,s.generation])).slice(0,48),epoch:1};
   if(!same(s.scope,scope))return HOLD();
   // Rebuild actual engine state from the verified history and replay each
   // candidate command. No client-computed report or self-declared safety.
   const history=structuredClone(s.advanced),prior=replayWorkspace({scope,history});
   if(prior.status!=="fixture-workspace-report"||prior.trainingAuthorized!==false||prior.version!==history.length)return HOLD();
   for(const command of request.commands){
    const result=replayWorkspace({scope,history,command});
    if(!same(result,{status:"fixture-validated",version:history.length+1}))return HOLD();
    history.push(structuredClone(command));
   }
   const report=replayWorkspace({scope,history});
   if(report.status!=="fixture-workspace-report"||report.trainingAuthorized!==false||report.version!==history.length)return HOLD();
   const next={...s,revision:s.revision+request.commands.length,advanced:history};
   if(!int(next.revision)||bytes(next).length>4194304)return HOLD();
   // Existing Python history format is not JS JSON.stringify. The private
   // storage codec preserves prior raw numeric lexemes and original order.
   // Independently compare parsed candidate meaning and exact byte digests.
   const commandsRaw=JSON.stringify(request.commands);
   const encoded=await encodeCandidate({stateRaw:snapshot.stateRaw,commandsRaw});
   if(!exact(encoded,["stateRaw","digest","commandDigest"])||typeof encoded.stateRaw!=="string"||utf8(encoded.stateRaw).length>4194304||!HEX.test(encoded.digest??"")||!HEX.test(encoded.commandDigest??""))return HOLD();
   const parsed=JSON.parse(encoded.stateRaw);
   if(!safe(parsed)||!same(parsed,next)||await hashRaw(encoded.stateRaw)!==encoded.digest||await hashRaw(commandsRaw)!==encoded.commandDigest)return HOLD();
   const candidateDigest=encoded.digest,commandDigest=encoded.commandDigest;
   const after=await bound.recheck();
   if(!after||["account","subject","session","identityRevision","consentRevision","consentEpoch"].some(k=>first[k]!==after[k])||clock()>=after.expiresAt)return HOLD();
   // This is preparation evidence ONLY. The storage adapter still needs a
   // locked head and provider session check, safety policy and signed admission.
   return {status:"qa-workout-reviewed",batchId:request.batchId,baseRevision:s.revision,baseDigest:snapshot.digest,candidateDigest,commandDigest,build:PIN,writeAuthorized:false,releaseAdmission:false};
  }catch{return HOLD();}
 };
}
