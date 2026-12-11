// Dedicated QA transport check. Never imports a signer, invokes a write RPC,
// or exposes secret bytes, hashes, identities or a partial match.
import {createHostedSessionContext} from "./hosted-session-context-candidate.mjs";
const NS=/^[0-9a-f]{24}$/,HEX=/^[0-9a-f]{64}$/,UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const KEY=/^sb_publishable_[A-Za-z0-9_-]{8,200}$/;
const enc=new TextEncoder();
const hold=()=>new Response('{"status":"review-required","releaseAdmission":false}',{status:409,headers:{"content-type":"application/json","cache-control":"no-store","x-content-type-options":"nosniff"}});
const pass=()=>new Response('{"status":"transport-import-verified","releaseAdmission":false,"trainingWrites":false}',{status:200,headers:{"content-type":"application/json","cache-control":"no-store","x-content-type-options":"nosniff"}});
const same=(a,b)=>{let diff=0;for(let i=0;i<64;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);return diff===0;};
const digest=async hex=>{
 const b=Uint8Array.from(hex.match(/../g),v=>parseInt(v,16));
 try{return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",b)),v=>v.toString(16).padStart(2,"0")).join("");}finally{b.fill(0);}
};
/** @param {{readEnv?:(name:string)=>string|undefined,fetcher?:typeof fetch,clock?:()=>number}} [options] */
export function createNonSigningCanary({readEnv=()=>undefined,fetcher=fetch,clock=Date.now}={}){
 const authenticate=authorization=>{
  const key=readEnv("BFIT_MIXED_TRANSPORT_PUBLIC_KEY");
  if(!KEY.test(key??""))return null;
  return createHostedSessionContext({publishableKey:key,fetcher,clock:()=>Math.floor(clock()/1000)})(authorization);
 };
 return async req=>{
  try{
   const u=new URL(req.url);
   if(req.method!=="POST"||u.search||u.hash||req.headers.has("origin")||req.headers.has("cookie")||req.headers.get("content-type")?.split(";")[0].trim()!=="application/json")return hold();
   const auth=req.headers.get("authorization");
   if(!auth||auth.length>8200||!/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(auth))return hold();
   // A fixed 40-byte request schema. No arbitrary env names or body buffering.
   const len=req.headers.get("content-length");
   if(len!==null&&(!/^\d{1,3}$/.test(len)||Number(len)>80))return hold();
   if(!req.body)return hold();
   const reader=req.body.getReader();let timer,raw="",n=0,done=false;
   const td=new TextDecoder("utf-8",{fatal:true});
   const timeout=new Promise(resolve=>{timer=setTimeout(()=>resolve(null),1000);});
   try{for(;;){const next=await Promise.race([reader.read(),timeout]);if(!next)return hold();if(next.done){done=true;break;}n+=next.value.byteLength;if(n>80)return hold();raw+=td.decode(next.value,{stream:true});}raw+=td.decode();}
   finally{clearTimeout(timer);if(!done)void reader.cancel().catch(()=>{});reader.releaseLock();}
   if(len!==null&&Number(len)!==n)return hold();
   const match=/^\{"namespace":"([0-9a-f]{24})"\}$/.exec(raw);
   if(!match||!NS.test(match[1]))return hold();
   const bound=await authenticate(auth);if(!bound||bound.context.qaSessionVerified!==true)return hold();
   const prefix="BFIT_MIXED_TRANSPORT_TEST_"+match[1].toUpperCase()+"_";
   const configRaw=readEnv(prefix+"COMMITMENT");
   if(typeof configRaw!=="string"||configRaw.length>512)return hold();
   const c=JSON.parse(configRaw),now=clock();
   if(!c||Object.keys(c).length!==5||!["subject","from","until","append","transition"].every(k=>Object.hasOwn(c,k))||!UUID.test(c.subject??"")||c.subject!==bound.context.subject||!Number.isSafeInteger(c.from)||!Number.isSafeInteger(c.until)||!Number.isSafeInteger(now)||c.from>now||now>=c.until||c.until-c.from>90000||!HEX.test(c.append??"")||!HEX.test(c.transition??"")||c.append===c.transition)return hold();
   const a=readEnv(prefix+"APPEND"),t=readEnv(prefix+"TRANSITION");
   if(!HEX.test(a??"")||!HEX.test(t??"")||a===t||a==="0".repeat(64)||t==="0".repeat(64))return hold();
   const [ad,tdig]=await Promise.all([digest(a),digest(t)]);
   // Only an aggregate boolean; no returned commitments, keys or per-key result.
   if(!(same(ad,c.append)&same(tdig,c.transition)))return hold();
   const again=await bound.recheck(),after=clock();
   if(!again||again.subject!==c.subject||again.session!==bound.context.session||!Number.isSafeInteger(after)||after<now||after>=c.until)return hold();
   return pass();
  }catch{return hold();}
 };
}
