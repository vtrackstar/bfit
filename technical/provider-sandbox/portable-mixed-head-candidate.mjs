// Private QA review-only codec. Input must be obtained from a restricted,
// independently authenticated database reader, NOT from client JSON.
// Only existing hosted Weekend Warrior blank-visit completion is supported.
// No RPC, SQL permissions, key, signer or hosted mutation.
import {parse,render,field,shape,validateState,encodeCandidate,sha} from "./portable-mixed-codec-candidate.mjs";
import {replayWorkspace} from "../advanced-tracking/durable-workspace-replay.fixture.mjs";
const LIMIT=4194304,PIN="35793e5feb085106e4875ae6acee93d96a650d5e";
const HEX=/^[a-f0-9]{64}$/,ID=/^fixture-[a-z0-9-]{1,80}$/;
const require=v=>{if(!v)throw Error("mixed history requires review");};
const exact=(v,k)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const nat=n=>Number.isSafeInteger(n)&&n>=0;
const json=JSON.stringify,bytes=s=>new TextEncoder().encode(s).length;
const same=(a,b)=>json(a)===json(b);
const value=n=>JSON.parse(render(n));
const set=(n,key,v)=>({t:"o",v:n.v.map(([k,x])=>[k,k===key?v:x])});
const rawHash=n=>sha(render(n));
const DELTA=["revision","scope","key","baseDigest","nextDigest","oldBlob","newBlob","prefix","remove","insert"];
const WW="bfit-weekend-warrior-v1";
async function nativeDelta(prior,e,r){
 require(exact(e,DELTA)&&e.revision===r&&e.key===WW&&e.scope==="restored-weekend-completed-append-v1"&&[e.baseDigest,e.nextDigest,e.oldBlob,e.newBlob].every(x=>HEX.test(x??""))&&nat(e.prefix)&&nat(e.remove)&&typeof e.insert==="string");
 require(await sha(json(prior))===e.baseDigest);
 const ix=prior.findIndex(p=>p[0]===WW);require(ix>=0);
 const old=prior[ix][1],chars=Array.from(old);require(await sha(old)===e.oldBlob&&e.prefix<=chars.length&&e.remove<=chars.length-e.prefix);
 const next=chars.slice(0,e.prefix).join("")+e.insert+chars.slice(e.prefix+e.remove).join("");
 require(await sha(next)===e.newBlob);
 const x=JSON.parse(old),y=JSON.parse(next);
 require(x&&y&&x.logs&&y.logs&&typeof x.logs==="object"&&!Array.isArray(x.logs)&&!x.timerAttempt&&Object.keys(x.logs).length===Object.keys(y.logs).length);
 const changed=Object.keys(x.logs).filter(k=>!same(x.logs[k],y.logs[k]));
 require(changed.length===1&&/^[1-4]-[0-2]$/.test(changed[0]));
 const k=changed[0],v=x.logs[k];
 require(v&&v.done===false&&v.note===""&&!v.interrupted&&!Object.hasOwn(v,"interruptedSeconds")&&["Cardio","Biking","Swimming","HIIT","Strength"].includes(v.mode));
 require(same({...x,logs:{...x.logs,[k]:{...v,done:true}}},y));
 const out=prior.map((p,i)=>i===ix?[WW,next]:p);
 require(await sha(json(out))===e.nextDigest);
 return out;
}
async function unwrap(body,fp){
 require(exact(body,["format","raw"])&&body.format==="mixed-history-v1"&&typeof body.raw==="string"&&HEX.test(fp??"")&&await sha(body.raw)===fp);
 return parse(body.raw);
}
export async function verifyInventory({account,subject,scope,head,anchors,events}){
 require(exact(head,["revision","generation","digest"])&&nat(head.revision)&&head.revision>=2&&head.revision<=401&&nat(head.generation)&&HEX.test(head.digest??""));
 require(Array.isArray(anchors)&&anchors.length>=1&&anchors.length<=26&&Array.isArray(events)&&events.length===head.revision-1&&bytes(json([anchors,events]))<=LIMIT);
 const amap=new Map(),used=new Set([1]);
 for(const a of anchors){require(exact(a,["revision","digest","body"])&&nat(a.revision)&&a.revision>=1&&!amap.has(a.revision));amap.set(a.revision,a);}
 const first=amap.get(1);require(first&&exact(first.body,["revision","digest","rows"])&&first.body.revision===1&&first.digest===first.body.digest&&await sha(json(first.body.rows))===first.digest);
 let prior=first.body.rows,legacyDigest=first.digest,current=null,pending=[],receipts={},seen=new Set();
 for(let j=0;j<events.length;j++){
  const e=events[j],r=j+2;require(exact(e,["revision","intent","baseDigest","nextDigest","fingerprint","body"])&&e.revision===r&&typeof e.intent==="string"&&e.intent.length>0&&!seen.has(e.intent)&&[e.baseDigest,e.nextDigest,e.fingerprint].every(x=>HEX.test(x??"")));seen.add(e.intent);
  if(!current&&e.body?.format!=="mixed-history-v1"){
   require(exact(e.body,DELTA)&&e.baseDigest===legacyDigest&&e.body.baseDigest===e.baseDigest&&e.body.nextDigest===e.nextDigest&&await sha(json(Object.fromEntries([...DELTA].sort().map(k=>[k,e.body[k]]))))===e.fingerprint);
   prior=await nativeDelta(prior,e.body,r);legacyDigest=e.nextDigest;
   if((r-1)%16===0){const a=amap.get(r);require(a&&a.digest===legacyDigest&&a.body.revision===r&&a.body.digest===legacyDigest&&same(a.body.rows,prior));used.add(r);}
   continue;
  }
  const payload=await unwrap(e.body,e.fingerprint);
  if(!current){
   require(shape(payload,["domain","revision","baseDigest","nextDigest","state"]));
   const v=value(payload);current=validateState(field(payload,"state"));
   const s=value(current);require(v.domain==="mixed-format-transition"&&e.intent==="fixture-format-transition"&&v.revision===r&&v.baseDigest===legacyDigest&&e.baseDigest===legacyDigest&&v.nextDigest===e.nextDigest&&await rawHash(current)===e.nextDigest&&s.revision===r&&s.generation===head.generation&&same(s.scope,scope)&&same(s.native,prior)&&s.advanced.length===0);
   continue;
  }
  require(shape(payload,["event","receipt"]));const event=field(payload,"event"),v=value(event),s=value(current);
  require(v.format===1&&v.revision===r&&v.generation===head.generation&&same(v.scope,scope)&&v.baseDigest===e.baseDigest&&v.nextDigest===e.nextDigest&&await rawHash(current)===e.baseDigest);
  if(v.domain==="advanced-command"){
   require(shape(event,["format","domain","build","scope","generation","revision","baseDigest","nextDigest","command"])&&v.build===PIN&&e.intent==="fixture-mixed-advanced-command:"+v.command.id&&ID.test(v.command.id));
   // Append the original exact stored command AST, not reserialized JS.
   current=set(set(current,"revision",{t:"n",v:String(r)}),"advanced",{t:"a",v:[...field(current,"advanced").v,field(event,"command")]});
  }else if(v.domain==="native-delta"){
   require(shape(event,["format","domain","scope","generation","revision","baseDigest","nextDigest","intent","delta"])&&ID.test(v.intent)&&e.intent==="fixture-mixed-native-delta:"+v.intent);
   const next=await nativeDelta(s.native,v.delta,r);
   current=set(set(current,"revision",{t:"n",v:String(r)}),"native",parse(json(next)));
  }else require(false);
  validateState(current);require(await rawHash(current)===e.nextDigest);
  pending.push({revision:r,digest:await rawHash(event),baseDigest:e.baseDigest});require(pending.length<=100);
  const receipt=value(field(payload,"receipt"));
  if(receipt!==null){
   require(exact(receipt,["batchId","firstRevision","finalRevision","eventDigests","baseDigest"])&&typeof receipt.batchId==="string"&&receipt.batchId.startsWith("fixture-provider-")&&receipt.batchId.length<=100&&!Object.hasOwn(receipts,receipt.batchId)&&receipt.firstRevision===pending[0].revision&&receipt.finalRevision===r&&receipt.baseDigest===pending[0].baseDigest&&same(receipt.eventDigests,pending.map(x=>x.digest)));
   receipts[receipt.batchId]=receipt;pending=[];
  }
 }
 require(current&&pending.length===0&&Object.keys(receipts).length>0&&used.size===amap.size);
 const state=value(current),stateRaw=render(current);
 require(state.revision===head.revision&&state.generation===head.generation&&await sha(stateRaw)===head.digest);
 const report=replayWorkspace({scope,history:state.advanced});require(report.status==="fixture-workspace-report"&&report.version===state.advanced.length&&report.trainingAuthorized===false);
 return {snapshot:{account,subject,generation:head.generation,revision:head.revision,digest:head.digest,stateRaw},receipts};
}

// Existing hosted legacy scope is generation zero, revision 1..16,
// exact initial anchor and Weekend Warrior blank-visit completion only.
// Do not allow a mixed head to be reinterpreted as legacy.
export async function verifyLegacyInventory({account,subject,head,anchors,events}){
 const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
 require(uuid.test(account??"")&&uuid.test(subject??"")&&exact(head,["revision","generation","digest"])&&nat(head.revision)&&head.revision>=1&&head.revision<=16&&head.generation===0&&HEX.test(head.digest??""));
 require(Array.isArray(anchors)&&anchors.length===1&&Array.isArray(events)&&events.length===head.revision-1&&bytes(json([anchors,events]))<=LIMIT);
 const a=anchors[0];require(exact(a,["revision","digest","body"])&&a.revision===1&&exact(a.body,["revision","digest","rows"])&&a.body.revision===1&&a.digest===a.body.digest&&await sha(json(a.body.rows))===a.digest);
 let prior=a.body.rows,d=a.digest;const seen=new Set();
 const scope={tenant:"fixture-bfit-personal",subject:"fixture-"+(await sha(json(["bfit-workspace-scope-v1",account,0]))).slice(0,48),epoch:1};
 for(const [i,e] of events.entries()){
  const rev=i+2;
  require(exact(e,["revision","intent","baseDigest","nextDigest","fingerprint","body"])&&e.revision===rev&&typeof e.intent==="string"&&e.intent.length>0&&!seen.has(e.intent)&&e.baseDigest===d&&exact(e.body,DELTA)&&e.body.baseDigest===d&&e.body.nextDigest===e.nextDigest&&e.fingerprint===await sha(json(Object.fromEntries([...DELTA].sort().map(k=>[k,e.body[k]])))));
  seen.add(e.intent);prior=await nativeDelta(prior,e.body,rev);d=e.nextDigest;
 }
 require(d===head.digest);
 const state={format:1,scope,generation:0,revision:head.revision+1,native:prior,advanced:[]};
 const stateRaw=json(state);validateState(parse(stateRaw));
 const transition={domain:"mixed-format-transition",revision:state.revision,baseDigest:d,nextDigest:await sha(stateRaw),state};
 const raw=json(transition);
 return {snapshot:{account,subject,generation:0,revision:state.revision,digest:transition.nextDigest,stateRaw},transition:{revision:state.revision,intent:"fixture-format-transition",baseDigest:d,nextDigest:transition.nextDigest,fingerprint:await sha(raw),body:{format:"mixed-history-v1",raw}},legacyHead:structuredClone(head)};
}
