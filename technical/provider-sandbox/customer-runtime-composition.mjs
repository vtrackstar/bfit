// Shared customer runtime composition. The host supplies the qualified native
// reviewers and explicit admission policy. Importing never activates routes.
import {createHostedState} from "./customer-hosted-state-store.mjs";
import {createCustomerEdgeTransactions} from "./customer-edge-transaction-candidate.mjs";
import {createEstablishedSignIn} from "./customer-established-signin-candidate.mjs";
import {createCustomerSessionResolver} from "./customer-session-resolver-candidate.mjs";
import {createCustomerRenewal} from "./customer-session-renewal-candidate.mjs";
import {createCustomerProviderAuth} from "./customer-provider-auth-adapter.mjs";
import {createCustomerAuthRoutes} from "./customer-auth-routes-candidate.mjs";
import {createCustomerEdgeService} from "./customer-edge-service-candidate.mjs";
import {createCustomerEdgeHttp} from "./customer-edge-http-candidate.mjs";
import {sha,strict} from "./customer-edge-native-replay.mjs";
const ORIGIN="https://bfit-connected-qa.trainwithbfit.workers.dev";
const hold=()=>new Response(JSON.stringify({status:"review-required",releaseAdmission:false}),{status:503,headers:{"content-type":"application/json","cache-control":"private, no-store","referrer-policy":"no-referrer"}});
export function createCustomerRuntime({enabled=false,connectLane,trialApprovalDigest,key,flowKey,publishableKey,admit,reviewNative,reviewTransition,fetcher=fetch,admitSubject=async()=>true,admitEmail=async()=>true,admitAccount=async()=>true,admitServiceOperation=async()=>true,allowFirstEnrollment=true,allowProviderCreation=true,allowAccountExport=false,allowTrainingConfirmation=false,allowHistoryHead=false,allowReceiptRecovery=false,allowMixedInitialRecovery=false,allowMixedLink=false,reviewMixedLink,allowMixedDiary=false,reviewMixedDiary,allowMixedFamily=false,reviewMixedFamily,allowMixedWorkout=false,reviewMixedWorkout,allowJournal=false,allowCombinedExport=false,replayWorkspace,allowWorkoutPull=false,replayWorkoutPull,allowDiaryPull=false,replayDiaryPull,allowFamilyPull=false,readMixedOrigin,readMixedOriginFromHistory=false,allowTrainingWrites=allowAccountExport!==true&&allowReceiptRecovery!==true,createPartitionExport}={}){
 if(enabled!==true)return async()=>hold();
 if(![connectLane,admit,reviewNative,reviewTransition,fetcher,admitSubject,admitEmail,admitAccount,admitServiceOperation].every(f=>typeof f==="function"))throw Error("private runtime configuration");
 const {vault,confirmations,flows}=createHostedState({connectLane,key,flowKey});
 // A private host must provide the reviewed export implementation. The
 // account pilot and ordinary training services do not import it or opt in.
 const canExport=allowAccountExport===true&&typeof createPartitionExport==="function";
 const canReadMixed=allowReceiptRecovery===true&&allowMixedInitialRecovery===true;
 // Only resolved server claims are accepted; no browser-supplied origin.
 // Use the existing dedicated history lane; never a second writer.
 if(readMixedOriginFromHistory===true){
  if(!canReadMixed)throw Error("mixed history reader unavailable");
  readMixedOrigin=async ({subject,session,account,claims})=>{
   if(claims?.sub!==subject||claims?.session_id!==session)return null;
   const origin=await transactions.mixedOrigin({claims,account});
   return origin?.operation==="mixed-initial-receipt"?origin:null;
  };
 }
 const canLink=allowMixedLink===true&&canReadMixed&&allowTrainingConfirmation===true&&allowTrainingWrites===true&&typeof reviewMixedLink==="function";
 const workoutRead=allowMixedWorkout===true&&canReadMixed&&typeof readMixedOrigin==="function";
 const workoutWrite=workoutRead&&allowTrainingWrites===true&&allowTrainingConfirmation===true&&typeof reviewMixedWorkout==="function";
 const familyRead=allowMixedFamily===true&&canReadMixed&&typeof readMixedOrigin==="function";
 const familyWrite=familyRead&&allowTrainingWrites===true&&allowTrainingConfirmation===true&&typeof reviewMixedFamily==="function";
 const diaryRead=allowMixedDiary===true&&canReadMixed&&typeof readMixedOrigin==="function";
 const diaryWrite=diaryRead&&allowTrainingWrites===true&&allowTrainingConfirmation===true&&typeof reviewMixedDiary==="function";
 const canConfirm=allowTrainingWrites===true&&allowTrainingConfirmation===true&&allowReceiptRecovery===true;
 const journal=allowJournal===true&&canReadMixed&&canConfirm&&typeof readMixedOrigin==="function"&&typeof replayWorkspace==="function";
 const combinedExport=allowCombinedExport===true&&canReadMixed&&allowTrainingConfirmation===true&&typeof readMixedOrigin==="function"&&typeof replayWorkspace==="function";
 const workoutPull=allowWorkoutPull===true&&canReadMixed&&allowTrainingConfirmation===true&&
  typeof readMixedOrigin==="function"&&typeof replayWorkoutPull==="function";
 const diaryPull=allowDiaryPull===true&&canReadMixed&&allowTrainingConfirmation===true&&
  typeof readMixedOrigin==="function"&&typeof replayDiaryPull==="function";
 const familyPull=allowFamilyPull===true&&canReadMixed&&allowTrainingConfirmation===true&&typeof readMixedOrigin==="function";
 const transactions=createCustomerEdgeTransactions({enabled:true,journal:journal||combinedExport,journalExport:combinedExport,replayExportWorkspace:combinedExport?replayWorkspace:undefined,workoutPull,diaryPull,familyPull,workoutRead,workoutWrite,familyRead,familyWrite,diaryRead,diaryWrite,mixedLinkEnabled:canLink,connectLane,trialApprovalDigest,partitionExportEnabled:canExport,mixedInitialReadEnabled:canReadMixed});
 const accountForSubject=async claims=>{
  if(await admitSubject(claims.sub)!==true)return null;
  const r=await transactions.control({claims,name:"own-account",args:[]});
  return r.status==="own-account-verified"&&await admitAccount({subject:claims.sub,account:r.accountId})===true?r.accountId:null;
 };
 const verifyLive=async(binding,claims)=>{
  if(binding.subject!==claims.sub||await admitSubject(claims.sub)!==true||await admitAccount({subject:claims.sub,account:binding.account})!==true)return false;
  const r=await transactions.control({claims,name:"control",args:[binding.account,"inspect",null,null,null,false]});
  return r.status==="account-state"&&["active","paused"].includes(r.lifecycle);
 };
 const provider=createCustomerProviderAuth({enabled:true,publishableKey,fetcher});
 const signIn=createEstablishedSignIn({enabled:true,publishableKey,vault,accountForSubject,verifyLive,consumeFlow:flows.consume,allowFirstEnrollment:allowFirstEnrollment===true,
  enrollFirst:async claims=>{if(await admitSubject(claims.sub)!==true)return null;const r=await transactions.control({claims,name:"enroll",args:[true]});return r.status==="account-ready"&&await admitAccount({subject:claims.sub,account:r.accountId})===true?r.accountId:null;},fetcher});
 const resolve=createCustomerSessionResolver({enabled:true,vault,publishableKey,verifyLive,fetcher});
 const renew=createCustomerRenewal({enabled:true,vault,publishableKey,verifyLive,fetcher});
 const auth=createCustomerAuthRoutes({enabled:true,signIn,vault,confirmations,flows,revokeProvider:provider.revoke,beginProvider:async v=>await admitEmail(v.email,v.kind)===true&&(allowFirstEnrollment===true||v.kind==="established-sign-in")&&await provider.begin(allowProviderCreation===true?v:{...v,kind:"established-sign-in"}),admit});
 // Explicit same-origin foreground requests may renew only an existing
 // server-owned binding. Never use caller-provided tokens or account IDs.
 const resolveSession=async ref=>{
  const binding=await vault.binding(ref);
  if(!binding)return null;
  const status=await renew(binding,{foreground:true,online:true});
  if(!["renewed","renewal-not-needed"].includes(status.status))return null;
  return resolve(ref);
 };
 // Account discovery is read-only. The browser never supplies a subject or
 // chooses an account; the current server binding is authoritative.
 const accountStatus=async (req,receiptScope=false)=>{
  if(req.method!=="POST"||req.headers.get("origin")!==ORIGIN||req.headers.get("sec-fetch-site")!=="same-origin"||req.headers.has("authorization")||new URL(req.url).search||req.body!==null)return hold();
  const cookies=(req.headers.get("cookie")??"").split(";").map(x=>x.trim()).filter(x=>x.startsWith("__Host-bfit-customer="));
  if(cookies.length!==1||! /^__Host-bfit-customer=[a-f0-9]{64}$/.test(cookies[0]))return hold();
  const ref=await sha(cookies[0].split("=")[1]),session=await resolveSession(ref);
  if(!session?.account)return hold();
  const state=await transactions.control({claims:session.claims,name:"control",args:[session.account,"inspect",null,null,null,false]});
  if(state.status!=="account-state")return hold();
  // Receipt recovery requires the exact current subject and account. This
  // separate response is private, read-only and explicitly opted in; do
  // not change the existing status contract or return session credentials.
  if(receiptScope){
   if(!["active","paused"].includes(state.lifecycle))return hold();
   return new Response(JSON.stringify({status:"receipt-scope-verified",scope:{subject:session.claims.sub,account:session.account},releaseAdmission:false}),{headers:{"content-type":"application/json","cache-control":"private, no-store","vary":"Cookie","referrer-policy":"no-referrer"}});
  }
  return new Response(JSON.stringify({status:"account-state",account:session.account,lifecycle:state.lifecycle,enabled:state.enabled,identityRevision:state.identityRevision,consentRevision:state.consentRevision,epoch:state.epoch,releaseAdmission:false}),{headers:{"content-type":"application/json","cache-control":"private, no-store","vary":"Cookie","referrer-policy":"no-referrer"}});
 };
 // Separate confirmation routes never admit user records or caller claims.
 const controlConfirmation=async (req,download=false)=>{
  if(req.method!=="POST"||req.headers.get("origin")!==ORIGIN||req.headers.get("sec-fetch-site")!=="same-origin"||req.headers.has("authorization")||new URL(req.url).search||req.headers.get("content-type")!=="application/json"||!req.body)return hold();
  const cookie=(req.headers.get("cookie")??"").split(";").map(x=>x.trim()).filter(x=>x.split("=")[0].trim()==="__Host-bfit-customer");
  if(cookie.length!==1||! /^__Host-bfit-customer=[a-f0-9]{64}$/.test(cookie[0]))return hold();
  const reader=req.body.getReader();let bytes=0,raw="",timer;const decoder=new TextDecoder("utf-8",{fatal:true});
  const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error("deadline")),1000);});
  try{for(;;){const p=await Promise.race([reader.read(),deadline]);if(p.done)break;bytes+=p.value.length;if(bytes>1024)return hold();raw+=decoder.decode(p.value,{stream:true});}raw+=decoder.decode();}finally{clearTimeout(timer);void reader.cancel().catch(()=>{});reader.releaseLock();}
  const v=strict(raw),keys=download?["operation","account","explicit"]:["operation","account","identityRevision","consentRevision","epoch","explicit"];
  if(!v||Object.keys(v).length!==keys.length||!keys.every(k=>Object.hasOwn(v,k))||v.explicit!==true||(download?v.operation!=="current-training-export":!["enable-sync","pause","resume"].includes(v.operation)))return hold();
  const ref=await sha(cookie[0].split("=")[1]),session=await resolveSession(ref);
  if(!session?.account||v.account!==session.account)return hold();
  const current=await transactions.control({claims:session.claims,name:"control",args:[session.account,"inspect",null,null,null,false]});
  if(current.status!=="account-state")return hold();
  if(download){
   if(!["active","paused"].includes(current.lifecycle))return hold();
  }else if(!["identityRevision","consentRevision","epoch"].every(k=>v[k]===current[k]))return hold();
  if(v.operation==="enable-sync"&&(current.lifecycle!=="active"||current.enabled)||v.operation==="pause"&&current.lifecycle!=="active"||v.operation==="resume"&&current.lifecycle!=="paused")return hold();
  const token=await confirmations.issue({sessionRef:ref,subject:session.claims.sub,session:session.claims.session_id,account:session.account,operation:v.operation,requestDigest:await sha(JSON.stringify(download?{operation:v.operation,account:v.account,explicit:true}:v))},{explicit:true,ttl:60});
  if(!token)return hold();
  return new Response(JSON.stringify({status:"confirmation-ready",confirmation:token,releaseAdmission:false}),{headers:{"content-type":"application/json","cache-control":"private, no-store","vary":"Cookie","referrer-policy":"no-referrer"}});
 };
 const canReadHead=allowReceiptRecovery===true&&allowHistoryHead===true;
 const service=createCustomerEdgeService({enabled:true,combinedExport,replayWorkspace:journal?replayWorkspace:undefined,replayWorkoutPull:workoutPull?replayWorkoutPull:undefined,replayDiaryPull:diaryPull?replayDiaryPull:undefined,familyPull,workoutRead,reviewMixedWorkout:workoutWrite?reviewMixedWorkout:undefined,familyRead,diaryRead,reviewMixedFamily:familyWrite?reviewMixedFamily:undefined,reviewMixedDiary:diaryWrite?reviewMixedDiary:undefined,readMixedOrigin:(journal||combinedExport||workoutPull||diaryPull||familyPull||diaryRead||familyRead||workoutRead)?readMixedOrigin:undefined,reviewMixedLink:canLink?reviewMixedLink:undefined,allowHeadRead:canReadHead,allowMixedInitialRead:canReadMixed,
  issueTrainingConfirmation:canConfirm||combinedExport||workoutPull||diaryPull||familyPull?confirmations.issue:undefined,transactions,resolveSession,consumeConfirmation:confirmations.consume,reviewNative,reviewTransition,
  createPartitionExport:canExport?createPartitionExport:undefined});
 const http=createCustomerEdgeHttp({enabled:true,journal,combinedExport,workoutPull,diaryPull,familyPull,partitionExportEnabled:canExport,
  workoutRead,workoutWrite,familyRead,familyWrite,diaryRead,diaryWrite,trainingConfirmationEnabled:canConfirm||combinedExport||workoutPull||diaryPull||familyPull,headReadEnabled:canReadHead,mixedInitialReadEnabled:canReadMixed,
  service:async(ref,body)=>{
   const envelope=strict(body),operation=envelope?.operation,targetOperation=operation==="confirm-training"?envelope.payload?.operation:operation;
   if(await admitServiceOperation(targetOperation,operation)!==true)return {status:"review-required",releaseAdmission:false};
   if(allowTrainingWrites!==true){
    const request=strict(body),op=request?.operation;
    const target=op==="confirm-training"?request.payload?.operation:op;
    const pull=diaryPull&&target==="mixed-diary-pull"||workoutPull&&target==="mixed-workout-pull"||familyPull&&target==="mixed-family-pull";
    const receipt=allowReceiptRecovery===true&&(["initial-receipt","increment-receipt"].includes(op)||canReadHead&&op==="current-training-head"||workoutRead&&["mixed-workout-receipt","current-mixed-workout-head"].includes(op)||familyRead&&["mixed-family-receipt","current-mixed-family-head"].includes(op)||diaryRead&&["mixed-diary-receipt","current-mixed-diary-head"].includes(op)||canReadMixed&&["mixed-initial-receipt","current-mixed-initial-head"].includes(op));
    if(!pull&&!receipt&&!(combinedExport&&["mixed-journal-export","mixed-journal-export-preview"].includes(target))&&!(canExport&&op==="current-training-export"))return {status:"review-required",releaseAdmission:false};
   }
   return service(ref,body);
  }});
 return async req=>{
  try{
   const u=new URL(req.url);
   if(u.origin!==ORIGIN||u.hash||u.username||u.password)return hold();
   if(u.pathname==="/bfit/api/customer-auth/logout")return auth(req);
   if(await admit(req)!==true)return hold();
   if(["/bfit/api/customer-auth/start","/bfit/api/customer-auth/callback"].includes(u.pathname))return auth(req);
   if(u.pathname==="/bfit/api/customer-auth/status")return accountStatus(req);
   if(u.pathname==="/bfit/api/customer-auth/receipt-scope")return allowReceiptRecovery===true?accountStatus(req,true):hold();
   if(u.pathname==="/bfit/api/customer-auth/confirm-control")return allowTrainingWrites===true?controlConfirmation(req):hold();
   if(u.pathname==="/bfit/api/customer-auth/confirm-export")return canExport?await controlConfirmation(req,true):hold();
   if(u.pathname==="/bfit/api/customer-service")return allowTrainingWrites===true||canExport||allowReceiptRecovery===true?http(req):hold();
   return hold();
  }catch{return hold();}
 };
}
