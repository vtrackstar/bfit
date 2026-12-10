// Fixed timezone for the already-qualified synthetic native fixture only.
// Live per-account timezone and observation chronology need independent policy.
const formatter=new Intl.DateTimeFormat("en-US",{timeZone:"America/New_York",year:"numeric",month:"2-digit",day:"2-digit",calendar:"gregory",numberingSystem:"latn"});
export function makeReviewClock(epochMs){
 if(!Number.isSafeInteger(epochMs)||epochMs<0||epochMs>253402300799999)throw Error("bounded fixture clock required");
 const p=Object.fromEntries(formatter.formatToParts(new Date(epochMs)).map(x=>[x.type,x.value]));
 const day=p.year.padStart(4,"0")+"-"+p.month+"-"+p.day,dayId=Math.floor(Date.parse(day+"T00:00:00Z")/86400000);
 if(!Number.isSafeInteger(dayId))throw Error("invalid fixture day");
 return Object.freeze({epochMs,day,dayId});
}
