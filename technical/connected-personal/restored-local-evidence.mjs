// Private server-side evidence bridge for restored-scope local recovery.
// Trusted binding and claims must be supplied by the authenticated host.
// Does not mount a route, mutate records, issue credentials or authorize upload.
import {validateScopedSnapshot} from "./scoped-conflict-review.mjs";
import {scopedUpdateAtConsentReviewDigest} from "./scoped-update-at-consent.mjs";
import {canonicalJson} from "../personal-migration/portable-migration.mjs";
const exact=(v,k)=>v!==null&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const need=v=>{if(!v)throw Error("local evidence held");};
const uid=v=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const hex=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const same=(a,b)=>canonicalJson(a)===canonicalJson(b);
export function createRestoredLocalEvidence({enabled=false,domain,readBinding,readClaims,readHistory,readReceipt}={}){
 const off=Object.freeze({readScope:async()=>null,readConsent:async()=>null,readReceipt:async()=>null,readCloudRevision:async()=>null});
 if(enabled!==true)return off;
 if(typeof window!=="undefined"||!["training","nutrition"].includes(domain)||![readBinding,readClaims,readHistory,readReceipt].every(v=>typeof v==="function"))throw Error("private evidence configuration");
 const capture=async()=>{
  const [b,c]=structuredClone(await Promise.all([readBinding(),readClaims()]));
  need(exact(b,["subject","sessionId","accountId","identityRevision","scopeRevision","scopeEpoch"])&&uid(b.subject)&&uid(b.accountId)&&b.subject!==b.accountId&&uid(b.sessionId)&&b.subject===c?.sub&&b.sessionId===c?.session_id&&Number.isSafeInteger(b.identityRevision)&&b.identityRevision>=1&&Number.isSafeInteger(b.scopeEpoch)&&b.scopeEpoch>=3&&b.scopeEpoch<Number.MAX_SAFE_INTEGER&&b.scopeEpoch%2===1&&b.scopeRevision===b.scopeEpoch);
  return {b,c};
 };
 const matches=(v,b,mode)=>exact(v,["status","accountId","subject","domain","identityRevision","scopeRevision","scopeEpoch","revision","digest","releaseAdmission",mode==="head"?"complete":"history"])&&v.status===(mode==="head"?"head-verified":"chain-verified")&&v.accountId===b.accountId&&v.subject===b.subject&&v.domain===domain&&v.identityRevision===b.identityRevision&&v.scopeRevision===b.scopeRevision&&v.scopeEpoch===b.scopeEpoch&&Number.isSafeInteger(v.revision)&&v.revision>=1&&v.revision<=64&&hex(v.digest)&&v.releaseAdmission===false&&(mode==="head"?v.complete===true:Array.isArray(v.history)&&v.history.length===v.revision);
 const observe=async()=>{
  const x=await capture(),h=structuredClone(await readHistory(x.b,x.c,domain,"head"));
  need(matches(h,x.b,"head")&&same(x,await capture()));return {...x,h};
 };
 const check=async x=>need(same(x,await observe()));
 const scope=b=>({status:"scope-verified",accountId:b.accountId,subject:b.subject,identityRevision:b.identityRevision,releaseAdmission:false});
 const safe=fn=>async(...args)=>{try{return await fn(...args);}catch{return null;}};
 return Object.freeze({
  readScope:safe(async()=>scope((await observe()).b)),
  readConsent:safe(async d=>{need(d===domain);const {b}=await observe();return {status:"scope-consent-verified",accountId:b.accountId,subject:b.subject,domain,identityRevision:b.identityRevision,revision:b.scopeRevision,epoch:b.scopeEpoch,enabled:true,lifecycle:"active",releaseAdmission:false};}),
  readReceipt:safe(async i=>{
   i=structuredClone(i);const x=await observe(),b=x.b;
   need(await scopedUpdateAtConsentReviewDigest(i)&&i.account===b.accountId&&i.subject===b.subject&&i.domain===domain&&i.identityRevision===b.identityRevision&&i.scopeEpoch===b.scopeEpoch);
   const v=structuredClone(await readReceipt(x.c,i));
   need(exact(v,["status","subject","account","domain","request","sourceDigest","baseDigest","revision","digest","scopeEpoch","uploadAuthorized","releaseAdmission"])&&v.status==="receipt-verified"&&v.subject===i.subject&&v.account===i.account&&v.domain===domain&&v.request===i.request&&v.sourceDigest===i.sourceDigest&&v.baseDigest===i.baseDigest&&v.revision===i.baseRevision+1&&v.digest===i.nextDigest&&v.scopeEpoch===i.scopeEpoch&&v.uploadAuthorized===false&&v.releaseAdmission===false);
   await check(x);return v;
  }),
  readCloudRevision:safe(async req=>{
   req=structuredClone(req);const x=await observe(),b=x.b;
   // Hold advanced cloud heads for a fresh conflict review rather than
   // applying an earlier receipt over new cloud changes.
   need(exact(req,["accountId","subject","domain","revision","digest","scopeEpoch"])&&req.accountId===b.accountId&&req.subject===b.subject&&req.domain===domain&&req.scopeEpoch===b.scopeEpoch&&req.revision===x.h.revision&&req.digest===x.h.digest);
   const chain=structuredClone(await readHistory(b,x.c,domain,"chain"));need(matches(chain,b,"chain")&&chain.revision===req.revision&&chain.digest===req.digest);
   const row=chain.history.at(-1);need(exact(row,["accountId","subject","domain","revision","digest","raw","baseDigest"])&&row.revision===req.revision&&row.digest===req.digest);
   const {baseDigest,...snapshot}=row;await validateScopedSnapshot(snapshot,scope(b),domain);await check(x);
   return {...snapshot,scopeRevision:b.scopeRevision,scopeEpoch:b.scopeEpoch};
  })
 });
}
