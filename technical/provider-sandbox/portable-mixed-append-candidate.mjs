// QA-only server preparation, not a route or live write authority.
// A trusted server supplies verified context, independently loaded head and
// actual engine review. Keys are nonextractable WebCrypto HMAC keys.
import {encodeCandidate,parse,render,sha} from "./portable-mixed-codec-candidate.mjs";
import {replayWorkspace} from "../advanced-tracking/durable-workspace-replay.fixture.mjs";
const PIN="35793e5feb085106e4875ae6acee93d96a650d5e",DOMAIN="bfit-qa-portable-advanced-append-v1\n";
const HEX=/^[a-f0-9]{64}$/,ID=/^fixture-provider-[a-z0-9-]{1,63}$/;
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const nat=n=>Number.isSafeInteger(n)&&n>=0;
const exact=(v,k)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const check=v=>{if(!v)throw Error("append preparation held");};
const json=JSON.stringify,utf=s=>new TextEncoder().encode(s);
const same=(a,b)=>json(a)===json(b);
export async function prepareAppend({snapshot,review,commandsRaw}){
 check(exact(snapshot,["account","subject","generation","revision","digest","stateRaw"])&&UUID.test(snapshot.account)&&UUID.test(snapshot.subject)&&nat(snapshot.generation)&&nat(snapshot.revision)&&HEX.test(snapshot.digest)&&await sha(snapshot.stateRaw)===snapshot.digest);
 check(exact(review,["status","batchId","baseRevision","baseDigest","candidateDigest","commandDigest","build","writeAuthorized","releaseAdmission"])&&review.status==="qa-workout-reviewed"&&review.build===PIN&&review.writeAuthorized===false&&review.releaseAdmission===false&&ID.test(review.batchId)&&review.baseRevision===snapshot.revision&&review.baseDigest===snapshot.digest&&review.commandDigest===await sha(commandsRaw));
 const commands=JSON.parse(commandsRaw),state=JSON.parse(snapshot.stateRaw),expected=await encodeCandidate({stateRaw:snapshot.stateRaw,commandsRaw});
 check(expected.digest===review.candidateDigest&&state.revision===snapshot.revision&&state.generation===snapshot.generation&&state.scope.tenant==="fixture-bfit-personal"&&state.scope.epoch===1&&state.scope.subject==="fixture-"+(await sha(json(["bfit-workspace-scope-v1",snapshot.account,snapshot.generation]))).slice(0,48));
 const history=structuredClone(state.advanced),records=[],digests=[];
 let currentRaw=snapshot.stateRaw,currentDigest=snapshot.digest;
 for(const [i,c] of commands.entries()){
  const verdict=replayWorkspace({scope:state.scope,history,command:c});
  check(same(verdict,{status:"fixture-validated",version:history.length+1}));
  history.push(c);
  const next=await encodeCandidate({stateRaw:currentRaw,commandsRaw:json([c])});
  const revision=snapshot.revision+i+1,raw=json({format:1,domain:"advanced-command",build:PIN,scope:state.scope,generation:state.generation,revision,baseDigest:currentDigest,nextDigest:next.digest}).slice(0,-1)+',"command":'+render(parse(json(c),{stored:false}))+"}";
  digests.push(await sha(raw));records.push({revision,intent:"fixture-mixed-advanced-command:"+c.id,baseDigest:currentDigest,nextDigest:next.digest,eventRaw:raw});
  currentRaw=next.stateRaw;currentDigest=next.digest;
 }
 check(currentRaw===expected.stateRaw&&currentDigest===review.candidateDigest&&snapshot.revision+commands.length<=401);
 const receipt={batchId:review.batchId,firstRevision:records[0].revision,finalRevision:records.at(-1).revision,eventDigests:digests,baseDigest:snapshot.digest};
 const events=[];
 for(const [i,e] of records.entries()){
  const raw='{"event":'+e.eventRaw+',"receipt":'+json(i===records.length-1?receipt:null)+"}";
  events.push({revision:e.revision,intent:e.intent,baseDigest:e.baseDigest,nextDigest:e.nextDigest,fingerprint:await sha(raw),body:{format:"mixed-history-v1",raw}});
 }
 const bundleRaw=json(events);check(utf(bundleRaw).length<=4194304);
 return {bundleRaw,bundleDigest:await sha(bundleRaw),finalRevision:receipt.finalRevision,finalDigest:currentDigest,receipt};
}
export async function signAppend({snapshot,review,commandsRaw,context,recheck,key,kid,clock=Date.now}){
 // Not a public signer. Caller must be the private server orchestration layer.
 check(typeof recheck==="function"&&key?.type==="secret"&&key.extractable===false&&key.algorithm?.name==="HMAC"&&key.algorithm?.hash?.name==="SHA-256"&&key.algorithm?.length===256&&key.usages.length===1&&key.usages[0]==="sign"&&/^fixture-[a-z0-9-]{1,48}$/.test(kid));
 const fields=["account","subject","session","identityRevision","consentRevision","consentEpoch"];
 check(context?.qaSessionVerified===true&&context.writeAuthorized===false&&context.releaseAdmission===false&&context.account===snapshot.account&&context.subject===snapshot.subject&&UUID.test(context.session)&&["identityRevision","consentRevision","consentEpoch","issuedAt","expiresAt"].every(k=>nat(context[k])));
 const bundle=await prepareAppend({snapshot,review,commandsRaw}),fresh=await recheck(),now=clock();
 check(fresh?.qaSessionVerified===true&&fresh.writeAuthorized===false&&fresh.releaseAdmission===false&&fields.every(k=>context[k]===fresh[k])&&nat(now)&&nat(fresh.issuedAt)&&nat(fresh.expiresAt)&&context.issuedAt<=now&&fresh.issuedAt<=now&&now<Math.min(context.expiresAt,fresh.expiresAt));
 const expiresAt=Math.min(now+30000,context.expiresAt,fresh.expiresAt);
 const envelope={purpose:"advanced-append",build:PIN,kid,...Object.fromEntries(fields.map(k=>[k,context[k]])),generation:snapshot.generation,baseRevision:snapshot.revision,baseDigest:snapshot.digest,finalRevision:bundle.finalRevision,finalDigest:bundle.finalDigest,batchId:review.batchId,bundleDigest:bundle.bundleDigest,issuedAt:now,expiresAt};
 const envelopeRaw=json(envelope),tag=Array.from(new Uint8Array(await crypto.subtle.sign("HMAC",key,utf(DOMAIN+envelopeRaw))),v=>v.toString(16).padStart(2,"0")).join("");
 check(clock()<expiresAt);
 return {envelopeRaw,tag,bundleRaw:bundle.bundleRaw,releaseAdmission:false};
}
