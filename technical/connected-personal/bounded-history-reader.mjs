// Default-off process-local admission limiter for the existing restricted
// history reader. Not a distributed rate limit, entitlement or identity check.
// No queue or retry; a saturated request must return to explicit review.
const uid=v=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const cap=v=>Number.isSafeInteger(v)&&v>=1&&v<=64;
export function createBoundedHistoryReader({enabled=false,readHistory,maxConcurrent=8,maxPerSubject=2}={}){
 if(enabled!==true)return async()=>null;
 if(typeof readHistory!=="function"||!cap(maxConcurrent)||!cap(maxPerSubject)||maxPerSubject>maxConcurrent)throw Error("history admission configuration");
 let total=0;const subjects=new Map();
 return async(binding,claims,domain,mode)=>{
  if(!binding||!claims||!uid(binding.subject)||binding.subject!==claims.sub||!uid(binding.accountId)||!uid(binding.sessionId)||binding.sessionId!==claims.session_id||!["training","nutrition"].includes(domain)||!["head","chain"].includes(mode))return null;
  const subject=binding.subject,active=subjects.get(subject)??0;
  if(total>=maxConcurrent||active>=maxPerSubject)return null;
  total++;subjects.set(subject,active+1);
  try{return await readHistory(structuredClone(binding),structuredClone(claims),domain,mode);}
  catch{return null;}
  finally{
   total--;const remaining=(subjects.get(subject)??1)-1;
   if(remaining===0)subjects.delete(subject);else subjects.set(subject,remaining);
  }
 };
}
