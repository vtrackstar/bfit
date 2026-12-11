// Private edge review preparation; no provider route, authorization or writes.
// Review callbacks and clock are configured exclusively by trusted runtime.
// Preserve raw native strings. Exact review callbacks are short-lived and
// must never be accepted from a client or reused for another request.
import {strict,canonical,sha,digest} from "./customer-edge-native-replay.mjs";
import {nativeKeys} from "../app-integration/connected-family-coverage.mjs";
const KEYS=new Set(nativeKeys),enc=new TextEncoder();
const CLAIMS=["sub","session_id","iss","aud","role","is_anonymous","iat","exp"];
export const CONSENT=["subject","session","account","request","identityRevision","consentRevision","epoch","sourceRevision","sourceDigest","nextDigest","explicit"];
const EXTRA=["operation","baseRevision","baseDigest"];
const exact=(v,k)=>v!==null&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const need=v=>{if(!v)throw Error("customer review held");};
const uid=v=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const uint=v=>Number.isSafeInteger(v)&&v>=0;
const order=(a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0;
const raw=JSON.stringify;
function claimsOk(c,t){return exact(c,CLAIMS)&&uid(c.sub)&&uid(c.session_id)&&c.iss==="https://plymigufepnnlzgybpuh.supabase.co/auth/v1"&&c.aud==="authenticated"&&c.role==="authenticated"&&c.is_anonymous===false&&uint(c.iat)&&uint(c.exp)&&Number.isFinite(t)&&c.iat<=t&&t<c.exp&&t-c.iat<=300&&c.exp>c.iat&&c.exp-c.iat<=3600;}
function matches(v,w){if(v===w)return true;if(v===null||w===null||typeof v!=="object"||typeof w!=="object"||Array.isArray(v)!==Array.isArray(w))return false;const keys=Object.keys(w);return Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k)&&matches(v[k],w[k]));}
export async function prepareInitialLink({claims,consent,sourceJson,reviewNative,clock=()=>Date.now()/1000}){
 need(typeof reviewNative==="function"&&typeof clock==="function");
 const start=clock();claims=structuredClone(claims);consent=structuredClone(consent);
 need(claimsOk(claims,start)&&exact(consent,CONSENT)&&consent.subject===claims.sub&&consent.session===claims.session_id&&uid(consent.account)&&uid(consent.request)&&consent.account!==claims.sub&&consent.explicit===true);
 need([consent.identityRevision,consent.consentRevision,consent.epoch,consent.sourceRevision].every(uint)&&Math.min(consent.identityRevision,consent.epoch,consent.sourceRevision)>=1);
 need(typeof sourceJson==="string"&&enc.encode(sourceJson).length<=8000000);
 const source=strict(sourceJson);need(exact(source,["schema","revision","quarantined","rows"])&&source.schema===1&&source.revision===consent.sourceRevision&&uint(source.revision)&&source.quarantined===false&&Array.isArray(source.rows)&&source.rows.length>=1&&source.rows.length<=10000);
 const seen=new Set(),revisions=new Set(),native=[];let baseline=0,receipts=0;
 const empty=await sha("[]");
 for(const pair of source.rows){
  need(Array.isArray(pair)&&pair.length===2&&pair.every(x=>typeof x==="string"));
  const [k,v]=pair;need(!seen.has(k));seen.add(k);const parsed=strict(v);
  if(KEYS.has(k))native.push(pair);
  else if(k==="bfit-fixture-cutover-baseline-v1"){need(exact(parsed,["version","sha256"])&&parsed.version===1&&parsed.sha256===empty);baseline++;}
  else if(k.startsWith("bfit-fixture-receipt:")){
   const id=k.slice("bfit-fixture-receipt:".length);need(uid(id)&&exact(parsed,["id","action","revision"])&&parsed.id===id&&typeof parsed.action==="string"&&parsed.action.length<=32000&&uint(parsed.revision)&&parsed.revision>=1&&parsed.revision<=source.revision&&!revisions.has(parsed.revision));revisions.add(parsed.revision);receipts++;
  }else need(false);
 }
 need(baseline===1&&native.length>0);
 const nextRaw=canonical(native.sort(order)),sourceRaw=raw({schema:1,revision:source.revision,quarantined:false,rows:source.rows.slice().sort(order)});
 const sd=await sha(sourceRaw),nd=await sha(nextRaw);
 need(digest(consent.sourceDigest)&&digest(consent.nextDigest)&&consent.sourceDigest===sd&&consent.nextDigest===nd);
 const proof=await reviewNative(claims.sub,sourceRaw);
 need(matches(proof,{status:"source-subset-reviewed",subject:claims.sub,sourceRevision:source.revision,sourceDigest:sd,nextRaw,nextDigest:nd,recordCount:native.length,retainedLocal:{baseline,receipts},uploadAuthorized:false,restoreAuthorized:false,releaseAdmission:false}));
 const p={operation:"initial-link",account:consent.account,request:consent.request,identityRevision:consent.identityRevision,consentRevision:consent.consentRevision,epoch:consent.epoch,explicit:true,sourceDigest:sd,nextRaw,nextDigest:nd};
 const bound=raw({subject:claims.sub,session:claims.session_id,review:p}),deadline=Math.min(start+60,claims.iat+300,claims.exp);
 need(start<=clock()&&clock()<deadline);
 return {command:{claims,review:p},reviewExact:e=>{try{const now=clock();return typeof e==="string"&&e===bound&&start<=now&&now<deadline;}catch{return false;}}};
}
export async function prepareIncrement({claims,consent,sourceJson,readHistory,reviewNative,reviewTransition,clock=()=>Date.now()/1000}){
 need(typeof readHistory==="function"&&typeof reviewTransition==="function"&&typeof clock==="function");
 const start=clock();claims=structuredClone(claims);consent=structuredClone(consent);
 need(exact(consent,[...CONSENT,...EXTRA])&&["increment","add-family"].includes(consent.operation)&&uint(consent.baseRevision)&&consent.baseRevision>=1&&consent.baseRevision<1025);
 const initial=await prepareInitialLink({claims,consent:Object.fromEntries(CONSENT.map(k=>[k,consent[k]])),sourceJson,reviewNative,clock});
 const p=initial.command.review,h=await readHistory({claims:structuredClone(claims),account:p.account});
 need(exact(h,["status","revision","digest","rows","semanticVerified","restoreAuthorized","releaseAdmission"])&&h.status==="history-integrity-verified"&&h.revision===consent.baseRevision&&h.digest===consent.baseDigest&&h.semanticVerified===false&&h.restoreAuthorized===false&&h.releaseAdmission===false);
 const priorRaw=canonical(h.rows);need(await sha(priorRaw)===consent.baseDigest);
 const old=new Map(strict(priorRaw)),next=new Map(strict(p.nextRaw));let key;
 if(consent.operation==="add-family"){
  need(next.size===old.size+1&&[...old].every(([k,v])=>next.get(k)===v));key=[...next.keys()].find(k=>!old.has(k));
 }else{
  need(old.size===next.size&&[...old.keys()].every(k=>next.has(k)));const changed=[...old].filter(([k,v])=>next.get(k)!==v);need(changed.length===1);key=changed[0][0];
 }
 const initialEvidence=raw({subject:claims.sub,session:claims.session_id,review:p});
 const transition={subject:claims.sub,session:claims.session_id,account:p.account,operation:consent.operation,key,baseRevision:consent.baseRevision,baseDigest:consent.baseDigest,priorRaw,nextRaw:p.nextRaw,nextDigest:p.nextDigest,sourceDigest:p.sourceDigest};
 need(await reviewTransition(raw(transition),sourceJson)===true&&initial.reviewExact(initialEvidence));
 const payload={...p,operation:consent.operation,baseRevision:consent.baseRevision,baseDigest:consent.baseDigest,priorRaw};
 const bound=raw({subject:claims.sub,session:claims.session_id,review:payload}),deadline=Math.min(start+60,claims.iat+300,claims.exp);
 need(start<=clock()&&clock()<deadline);
 return {command:{claims,review:payload},reviewExact:e=>{try{const now=clock();return typeof e==="string"&&e===bound&&start<=now&&now<deadline&&initial.reviewExact(initialEvidence);}catch{return false;}}};
}
