// Native Pull-Up setup draft is retained even after successful assessment.
// Treat it as historical setup only when every stored field agrees with the
// confirmed profile, and no current assessment/workout is outstanding.
export function pullInterruption(v){
 if(!v||v.paused||v.pending||v.firstSet||v.appCheckRetry||v.previous||v.recovery?.done===false)return true;
 const d=v.drafts;
 if(!d||typeof d!=="object"||Array.isArray(d))return true;
 if(Object.keys(d).some(k=>!["setup","check","workout","certificate"].includes(k)))return true;
 if(["check","workout","certificate"].some(k=>Object.keys(d[k]||{}).length))return true;
 const setup=d.setup;
 if(!setup||Object.keys(setup).length===0)return false;
 const p=v.profile;
 if(!p||!Array.isArray(v.attempts)||!v.attempts.some(a=>a.pain==="no"&&a.reps>=1&&["easy","steady"].includes(a.effort)&&JSON.stringify(a.profile)===JSON.stringify(p)))return true;
 const allowed=["method","setting","mode","days","pain"];
 if(Object.keys(setup).some(k=>!allowed.includes(k)))return true;
 return !(setup.method===p.method&&typeof setup.setting==="string"&&setup.setting.trim()===p.setting&&setup.mode===p.mode&&setup.days===p.days&&setup.pain==="no");
}
