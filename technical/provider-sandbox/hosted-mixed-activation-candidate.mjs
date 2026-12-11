// Controlled QA only. Separate from hard-disabled baseline; never deploy from CI.
// Only the runtime owns configuration. No service-role key, no provider writes at startup.
import {createMixedHttp} from "./hosted-mixed-http-candidate.mjs";
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const KID=/^fixture-[a-z0-9-]{1,48}$/;
const HEX=/^[a-f0-9]{64}$/;
const PREFIX="BFIT_MIXED_QA_";
const MAX_WRITE_WINDOW_MS=15*60*1000;
const disabled=()=>createMixedHttp({enabled:false});
function int(s){if(typeof s!=="string"||!/^[0-9]{13}$/.test(s))throw Error("time");const n=Number(s);if(!Number.isSafeInteger(n))throw Error("time");return n;}
async function importSign(raw){
 const bytes=Uint8Array.from(raw.match(/../g),s=>parseInt(s,16));
 try{return await crypto.subtle.importKey("raw",bytes,{name:"HMAC",hash:"SHA-256"},false,["sign"]);}finally{bytes.fill(0);}
}
/** @param {{readEnv?:(name:string)=>string|undefined,fetcher?:typeof fetch,clock?:()=>number}} [options] */
export async function createControlledMixedRuntime({readEnv=()=>undefined,fetcher=fetch,clock=Date.now}={}){
 try{
  const get=name=>readEnv(PREFIX+name);
  // No credentials are read in disabled mode. Invalid values fail closed.
  const mode=get("MODE");
  if(mode!=="read-only"&&mode!=="qa-write")return disabled();
  const publishableKey=get("PUBLISHABLE_KEY"),qaAccount=get("ACCOUNT"),qaSubject=get("SUBJECT");
  if(!/^sb_publishable_[A-Za-z0-9_-]{8,200}$/.test(publishableKey??"")||!UUID.test(qaAccount??"")||!UUID.test(qaSubject??""))return disabled();
  const privacy=get("PRIVACY_REVIEW");
  if(privacy!==undefined&&privacy!==""&&privacy!=="disabled"&&privacy!=="enabled")return disabled();
  // Independent opt-in for metadata review; staged SQL must separately admit it.
  const config={enabled:true,publishableKey,qaAccount,qaSubject,fetcher,clock,writeEnabled:false,restoreAllowed:()=>privacy==="enabled"};
  // Read-only retains receipt/export routes after write shutdown. Optional
  // privacy-review mode changes only bounded metadata, never training history.
  if(mode==="read-only")return createMixedHttp(config);
  const start=int(get("WRITE_FROM_MS")),end=int(get("WRITE_UNTIL_MS")),now=clock();
  if(!Number.isSafeInteger(now)||start>now||now>=end||end-start>MAX_WRITE_WINDOW_MS)return disabled();
  const appendKid=get("APPEND_KID"),transitionKid=get("TRANSITION_KID");
  const a=get("APPEND_KEY_HEX"),t=get("TRANSITION_KEY_HEX");
  if(!KID.test(appendKid??"")||!KID.test(transitionKid??"")||appendKid===transitionKid||!HEX.test(a??"")||!HEX.test(t??"")||a===t||a==="0".repeat(64)||t==="0".repeat(64))return disabled();
  const appendKey=Object.freeze({kid:appendKid,key:await importSign(a)}),transitionKey=Object.freeze({kid:transitionKid,key:await importSign(t)});
  let last=now,closed=false;
  const writeAllowed=()=>{
   const current=clock();
   if(!Number.isSafeInteger(current)||current<last||current<start||current>=end)closed=true;
   if(!closed)last=current;
   return !closed;
  };
  if(!writeAllowed())return disabled();
  // The SQL gate/key windows remain independently authoritative, including an in-flight request.
  return createMixedHttp({...config,writeEnabled:true,writeAllowed,appendKey,transitionKey});
 }catch{return disabled();}
}
