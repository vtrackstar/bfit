// Exact local consent evidence. Legacy fixtures can omit the reader only
// for epoch-one intents. A restored intent always needs current evidence.
const exact=(v,k)=>v!==null&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
// Restored grants use a new odd epoch; an old receipt must not authorize a later consent episode.
export const restoredScopeEpoch=v=>Number.isSafeInteger(v)&&v>=3&&v<Number.MAX_SAFE_INTEGER&&v%2===1;
export const scopeEpochFields=i=>Object.hasOwn(i,"scopeEpoch")?["scopeEpoch"]:[];
export const validIntentEpoch=i=>!Object.hasOwn(i,"scopeEpoch")||restoredScopeEpoch(i.scopeEpoch);
// Legacy intents omit the scope epoch; restored intents require an exact receipt epoch match.
export const matchingReceiptEpoch=(r,i)=>!Object.hasOwn(i,"scopeEpoch")||r.scopeEpoch===i.scopeEpoch;
export async function readCurrentLocalConsent(reader,scope,intent){
 if(!validIntentEpoch(intent))throw Error("consent held");
 // Allow the omitted reader only for the legacy epoch-one contract, never a restored intent.
 if(typeof reader!=="function"){if(Object.hasOwn(intent,"scopeEpoch"))throw Error("current consent required");return null;}
 // Read independent current scope evidence for the selected domain and match the full identity and active consent episode.
 const c=structuredClone(await reader(intent.domain)),epoch=intent.scopeEpoch??1;
 if(!exact(c,["status","accountId","subject","domain","identityRevision","revision","epoch","enabled","lifecycle","releaseAdmission"])||c.status!=="scope-consent-verified"||c.accountId!==scope.accountId||c.subject!==scope.subject||c.identityRevision!==scope.identityRevision||c.domain!==intent.domain||c.revision!==epoch||c.epoch!==epoch||c.enabled!==true||c.lifecycle!=="active"||c.releaseAdmission!==false)throw Error("consent held");
 return c;
}
export function scopedLocalAction(i,revision,digest){
 const prefix=i.domain==="nutrition"?"bfit-scoped-local-nutrition-apply-v1":"bfit-scoped-local-apply-v1";
 return JSON.stringify([prefix,i.account,i.subject,i.request,i.identityRevision,i.consentRevision,i.epoch,revision,digest,i.sourceDigest,...(Object.hasOwn(i,"scopeEpoch")?[i.scopeEpoch]:[])]);
}
