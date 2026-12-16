// Same-origin cooperating-writer experiment only. No production keys, data, migration or training clearance.
// A single global lock coordinates fixture mutations. It cannot coordinate legacy writers or other origins.
export function createFixtureWriter({storage,locks,inspectSafety,validate,admitted,contextVerified}){
 const keyOK=k=>typeof k==="string"&&/^bfit-fixture-write:[a-z0-9-]{1,60}$/.test(k);
 const rawOK=x=>x===null||typeof x==="string"&&x.length<=300000;
 let unusable=false;
 const safe=()=>{const q=inspectSafety();return q?.ok===true&&q.blocked===false;};
 const reject=reason=>({status:"held",reason});
 async function commit({key,expected,next,kind,confirmed=false,freshVerified=false}={}){
  if(unusable||admitted!==true||contextVerified!==true||typeof locks?.request!=="function")return reject("writer unavailable");
  if(!keyOK(key)||!rawOK(expected)||!rawOK(next)||next===null||!["native-save","restore"].includes(kind)||confirmed!==true)return reject("invalid fixture request");
  try{
   return await locks.request("bfit-fixture-write:global",{mode:"exclusive"},()=>{
    if(unusable||!safe())return reject("safety requires review");
    const current=storage.getItem(key);
    if(current!==expected)return reject("record changed");
    if(kind==="restore"&&(current!==null||freshVerified!==true))return reject("preserve existing or unverified record");
    if(kind==="native-save"&&current===null&&freshVerified!==true)return reject("initial record not verified");
    if(validate(current,next,kind)!==true)return reject("native validation failed");
    if(!safe()||storage.getItem(key)!==current)return reject("records or safety changed");
    try{storage.setItem(key,next);if(storage.getItem(key)!==next){unusable=true;return reject("write uncertain; preserve records");}}
    catch{unusable=true;return reject("write uncertain; preserve records");}
    if(!safe()){unusable=true;return reject("write recorded but safety changed; review required");}
    return {status:"fixture-acknowledged",raw:next};
   });
  }catch{unusable=true;return reject("writer failure; review required");}
 }
 return Object.freeze({commit});
}
