// Private authenticated bridge. No new endpoint or new workout engine.
// Caller owns the connected review lock throughout prepare or synchronization.
import {createAccountJournalTransport,readCustomerReceiptScope,createCustomerReceiptOutbox} from "./customer-browser-receipt-outbox-candidate.mjs";
import {prepareAccountComplexBinding,resumeAccountComplexBinding} from "/bfit/app/downloaded-workout/technical/provider-sandbox/account-complex-offline-binding-candidate.mjs";
import {createAccountComplexOfflineStore,discoverAccountComplexOffline} from "/bfit/app/downloaded-workout/technical/provider-sandbox/account-complex-offline-store.generated.mjs";
import {replayWorkspace} from "../advanced-tracking/durable-workspace-replay.fixture.mjs";
import {syncComplexPackage} from "../advanced-tracking/complex-offline-sync.fixture.mjs";
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const hold=()=>{throw Error("Keep the downloaded workout; account review is required");};
async function verifiedScope(scope,fetcher,active){
 if(!active()||!same(scope,await readCustomerReceiptScope({fetcher}))||!active())hold();
 if(await createCustomerReceiptOutbox(scope).read()||!active())hold();
}
export async function downloadAccountWorkout({scope,date,fetcher,active,explicit}){
 if(explicit!==true)hold();
 await verifiedScope(scope,fetcher,active);
 if(await discoverAccountComplexOffline())hold();
 const packageId="fixture-"+crypto.randomUUID();
 const {report,binding}=await prepareAccountComplexBinding({scope,createTransport:createAccountJournalTransport,replayWorkspace,fetcher,explicit:true,packageId,date});
 const sessionIds=report.day?.workout?.sessions?.map(s=>s.id);
 if(!sessionIds?.length)hold();
 await verifiedScope(scope,fetcher,active);
 const store=createAccountComplexOfflineStore({...report.scope,device:"fixture-browser"}),e=await store.read();
 if(e.package||!active())hold();
 await store.apply({type:"prepare",expectedRevision:e.revision,packageId,binding,report,sessionIds});
 return {status:"downloaded",date,sessionCount:sessionIds.length};
}
export async function synchronizeAccountWorkout({scope,fetcher,active,explicit}){
 if(explicit!==true)hold();
 await verifiedScope(scope,fetcher,active);
 const pointer=await discoverAccountComplexOffline();
 if(!pointer)hold();
 const store=createAccountComplexOfflineStore(pointer.scope),envelope=await store.read();
 if(!envelope.package?.entries.length||envelope.drafts.length||envelope.package.conflict)hold();
 // Verify the original account before changing local ownership or sealing.
 await resumeAccountComplexBinding({scope,binding:pointer.binding,envelope,createTransport:createAccountJournalTransport,replayWorkspace,fetcher,explicit:true});
 await verifiedScope(scope,fetcher,active);
 // Freeze the original local sequence before opening the send path; stale
 // offline tabs cannot append after this atomic CAS seal. No auto resend.
 if(!envelope.package.sealed)await store.apply({type:"seal",packageId:envelope.package.packageId,expectedRevision:envelope.revision,confirmed:true});
 const frozen=await store.read();
 const session=await resumeAccountComplexBinding({scope,binding:pointer.binding,envelope:frozen,createTransport:createAccountJournalTransport,replayWorkspace,fetcher,explicit:true});
 const guard=async fn=>{await verifiedScope(scope,fetcher,active);return fn();};
 return syncComplexPackage({store,confirmed:true,transport:{read:date=>guard(()=>session.transport.read(date)),append:command=>guard(()=>session.transport.append(command))}});
}
export {discoverAccountComplexOffline};
