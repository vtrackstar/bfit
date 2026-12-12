// Independent partition history review. Trusted initial cutover and final head
// must come from separately verified receipts, not the history packet itself.
// Replays the deterministic partition mutation codec; not restore authority.
import {strict,sha,digest,canonical} from "./customer-edge-native-replay.mjs";
import {verifyStablePartitionDiary,reviewStablePartitionMutation,reviewStablePartitionMetadata} from "./customer-partitioned-diary.mjs";
const exact=(v,ks)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===ks.length&&ks.every(k=>Object.hasOwn(v,k));
const uid=v=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const need=v=>{if(!v)throw Error("partition history held");};
const flags={restoreAuthorized:false,applyAuthorized:false,releaseAdmission:false};
// Snapshot server-supplied review inputs before replay. Never populate these
// bindings from a browser or from the event pages being verified.
export function bindMetadataHistory({subject,account,records}){
 need(uid(subject)&&uid(account)&&subject!==account&&Array.isArray(records)&&records.length<=5000);
 const byRevision=new Map(),requests=new Set();
 for(const record of structuredClone(records)){
  need(exact(record,["subject","account","revision","request","commandDigest","context","contextDigest"]));
  const {revision,request,context}=record;
  need(record.subject===subject&&record.account===account&&uid(request)&&!requests.has(request));
  need(Number.isSafeInteger(revision)&&revision>=3&&revision<=5001&&!byRevision.has(revision));
  need(digest(record.commandDigest)&&digest(record.contextDigest)&&exact(context,["today","catalog","foodRefs"]));
  need(typeof context.today==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(context.today)&&new Date(context.today).toISOString().slice(0,10)===context.today);
  need(Array.isArray(context.catalog)&&Array.isArray(context.foodRefs));
  byRevision.set(revision,record);requests.add(request);
 }
 return async input=>{
  const r=byRevision.get(input.revision);
  if(!r||input.subject!==subject||input.account!==account||input.request!==r.request||
    await sha(JSON.stringify(input.command))!==r.commandDigest||
    await sha(JSON.stringify(r.context))!==r.contextDigest)return null;
  return structuredClone(r.context);
 };
}
export async function reviewPartitionHistory({subject,account,initial,trustedInitialDigest,trustedHead,readPage,resolveMetadataContext}={}){
 try{
  need(uid(subject)&&uid(account)&&subject!==account&&digest(trustedInitialDigest)&&typeof readPage==="function");
  need(exact(trustedHead,["subject","account","revision","generation","digest"])&&trustedHead.subject===subject&&trustedHead.account===account&&trustedHead.generation===1&&Number.isSafeInteger(trustedHead.revision)&&trustedHead.revision>=2&&trustedHead.revision<=5001&&digest(trustedHead.digest));
  let root=strict(initial.rootRaw),part={manifestRaw:initial.manifestRaw,manifestDigest:initial.manifestDigest,pages:initial.pages},rev=2,hash=trustedInitialDigest,pageCount=0;
  need(await sha(initial.rootRaw)===hash&&root.domain==="customer-partition-root-v3"&&root.subject===subject&&root.account===account&&root.revision===2&&root.generation===1&&root.legacyRevision===1&&digest(root.legacyDigest)&&root.nutritionManifestDigest===part.manifestDigest);
  need((await verifyStablePartitionDiary({subject,...part,trustedManifestDigest:part.manifestDigest})).status==="stable-partition-diary-reviewed");
  const intents=new Set();
  while(rev<trustedHead.revision){
   const page=await readPage(rev);
   need(exact(page,["status","revision","digest","generation","after","nextAfter","complete","events","releaseAdmission"])&&page.status==="partition-event-page-ready"&&page.revision===trustedHead.revision&&page.digest===trustedHead.digest&&page.generation===1&&page.after===rev&&page.releaseAdmission===false&&Array.isArray(page.events)&&page.events.length>=1&&page.events.length<=16&&new TextEncoder().encode(JSON.stringify(page)).length<=10485760);
   need(page.nextAfter===rev+page.events.length&&page.nextAfter<=trustedHead.revision&&page.complete===(page.nextAfter===trustedHead.revision));
   for(const e of page.events){
    need(exact(e,["revision","intent","base_digest","next_digest","fingerprint","body"])&&e.revision===rev+1&&e.base_digest===hash&&digest(e.next_digest)&&digest(e.fingerprint)&&typeof e.intent==="string");
    const b=e.body,update=b?.domain==="customer-partition-workout-update-v3",workout=update||b?.domain==="customer-partition-workout-add-v3";
    const metadata=b?.domain==="customer-partition-metadata-v3";
    const prefix=workout?"customer-partition-workout-v3:":metadata?"customer-partition-metadata-v3:":"customer-partition-diary-v3:",request=e.intent.slice(prefix.length);
    need(e.intent.startsWith(prefix)&&uid(request)&&!intents.has(request)&&b.revision===e.revision&&digest(b.manifestDigest)&&await sha(b.rootRaw)===e.next_digest);
    let next,newRoot;
    if(workout){
     need(exact(b,["domain","revision","rootRaw","manifestDigest","key","newBlobDigest","sourceDigest",...(update?["oldBlobDigest"]:[])])&&b.manifestDigest===part.manifestDigest&&digest(b.sourceDigest)&&digest(b.newBlobDigest));
     const claimed=strict(b.rootRaw),rows=claimed.workouts;
     need(Array.isArray(rows)&&rows.length===root.workouts.length+(update?0:1)&&canonical(rows)===JSON.stringify(rows)&&await sha(JSON.stringify(rows))===claimed.workoutDigest);
     const prior=new Map(root.workouts),updated=new Map(rows);
     need(updated.has(b.key)&&await sha(updated.get(b.key))===b.newBlobDigest&&[...prior].every(([k,v])=>k===b.key&&update?updated.get(k)!==v:updated.get(k)===v));
     if(update){need(prior.has(b.key)&&digest(b.oldBlobDigest)&&await sha(prior.get(b.key))===b.oldBlobDigest);}else need(!prior.has(b.key));
     next=part;newRoot={...root,revision:rev+1,workouts:rows,workoutDigest:claimed.workoutDigest};
    }else if(metadata){
     need(exact(b,["domain","revision","rootRaw","manifestDigest","commandRaw"])&&typeof resolveMetadataContext==="function");
     const command=strict(b.commandRaw);need(JSON.stringify(command)===b.commandRaw);
     // Trusted historical date and catalog context must be resolved externally,
     // not accepted from the event packet or current catalog by default.
     const context=await resolveMetadataContext({subject,account,revision:e.revision,request,command:structuredClone(command)});
     need(exact(context,["today","catalog","foodRefs"]));
     next=await reviewStablePartitionMetadata({subject,...part,trustedManifestDigest:part.manifestDigest,expectedRevision:strict(part.manifestRaw).revision,command,...context});
     need(next.status==="stable-partition-metadata-reviewed"&&next.manifestDigest===b.manifestDigest);
     newRoot={...root,revision:rev+1,nutritionManifestDigest:next.manifestDigest};
    }else{
     need(exact(b,["domain","revision","rootRaw","manifestDigest","actionRaw"])&&b.domain==="customer-partition-diary-v3");
     const action=strict(b.actionRaw);need(JSON.stringify(action)===b.actionRaw);
     next=await reviewStablePartitionMutation({subject,...part,trustedManifestDigest:part.manifestDigest,expectedRevision:strict(part.manifestRaw).revision,action});
     need(next.status==="stable-partition-mutation-reviewed"&&next.manifestDigest===b.manifestDigest);
     newRoot={...root,revision:rev+1,nutritionManifestDigest:next.manifestDigest};
    }
    need(JSON.stringify(newRoot)===b.rootRaw);
    root=newRoot;part=next;hash=e.next_digest;rev++;intents.add(request);
   }
   pageCount++;
  }
  need(hash===trustedHead.digest);
  return {status:"partition-complete-history-reviewed",revision:rev,digest:hash,eventCount:rev-2,pageCount,manifestDigest:part.manifestDigest,semanticVerified:false,...flags};
 }catch{return {status:"review-required",...flags};}
}
