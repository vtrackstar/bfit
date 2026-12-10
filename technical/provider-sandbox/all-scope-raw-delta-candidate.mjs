// Transport-only prototype. No authorization, native semantics or database access.
// Exact raw string codec matching the existing Python/PostgreSQL delta shape.
// Do not replace the hosted QA reader until independent native and writer gates pass.
const LIMIT=262144;
export const scopes=Object.freeze({
 "bfit.conditioning.public.v1":"restored-conditioning-outside-append-v1",
 "bfit-50plus-v1":"restored-50plus-review-append-v1",
 "bfit-glutes-v1":"restored-glutes-review-append-v1",
 "bfit-weekend-warrior-v1":"restored-weekend-completed-append-v1",
 "bfit-mobility-draft-v1":"restored-mobility-stable-practice-v1",
 "bfit-first-pushup-v1":"restored-pushup-session-v1",
 "bfit-first-pullup-v1":"restored-pullup-session-v1",
 "bfit-first-pistol-squat-v1":"restored-pistol-journal-v1",
 "bfit-first-5k-dev-v1":"restored-5k-finalized-session-v1"
});
const keys=Object.keys(scopes).sort(),enc=new TextEncoder(),hex=s=>typeof s==="string"&&/^[0-9a-f]{64}$/.test(s);
const exact=(v,k)=>v!==null&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const require=(v)=>{if(!v)throw Error("transport review required");};
const integer=n=>Number.isSafeInteger(n)&&n>=0;
const validString=s=>typeof s==="string"&&!s.includes("\u0000")&&Array.from(s).every(c=>c.length!==1||c.charCodeAt(0)<0xd800||c.charCodeAt(0)>0xdfff);
const sha=async s=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",enc.encode(s))),b=>b.toString(16).padStart(2,"0")).join("");
export function canonicalRows(raw){
 require(typeof raw==="string"&&enc.encode(raw).length<=LIMIT);
 const p=JSON.parse(raw);
 require(Array.isArray(p)&&p.length===9&&p.every((r,i)=>Array.isArray(r)&&r.length===2&&r[0]===keys[i]&&validString(r[1]))&&JSON.stringify(p)===raw);
 for(const [k,s] of p){const v=JSON.parse(s);require(v!==null&&typeof v==="object"&&(!Array.isArray(v)||k==="bfit-mobility-draft-v1"));}
 return p;
}
const FIELDS=["revision","scope","key","baseDigest","nextDigest","oldBlob","newBlob","prefix","remove","insert"];
export async function deriveDelta(oldRaw,newRaw,revision){
 require(integer(revision)&&revision>=2&&revision<=16);
 const a=canonicalRows(oldRaw),b=canonicalRows(newRaw);
 const changes=a.map(([k,v],i)=>v===b[i][1]?null:i).filter(i=>i!==null);
 require(changes.length===1);
 const i=changes[0],key=a[i][0],x=Array.from(a[i][1]),y=Array.from(b[i][1]);let prefix=0,suffix=0;
 while(prefix<Math.min(x.length,y.length)&&x[prefix]===y[prefix])prefix++;
 while(suffix<Math.min(x.length,y.length)-prefix&&x[x.length-1-suffix]===y[y.length-1-suffix])suffix++;
 return {revision,scope:scopes[key],key,baseDigest:await sha(oldRaw),nextDigest:await sha(newRaw),oldBlob:await sha(a[i][1]),newBlob:await sha(b[i][1]),prefix,remove:x.length-prefix-suffix,insert:y.slice(prefix,y.length-suffix).join("")};
}
export async function fingerprintDelta(e){
 require(exact(e,FIELDS));
 return sha(JSON.stringify(Object.fromEntries([...FIELDS].sort().map(k=>[k,e[k]]))));
}
export async function applyDelta(raw,e,revision){
 require(exact(e,FIELDS)&&integer(revision)&&revision>=2&&revision<=16&&e.revision===revision&&keys.includes(e.key)&&e.scope===scopes[e.key]&&["baseDigest","nextDigest","oldBlob","newBlob"].every(k=>hex(e[k]))&&integer(e.prefix)&&integer(e.remove)&&validString(e.insert)&&enc.encode(e.insert).length<=LIMIT);
 const a=canonicalRows(raw),i=keys.indexOf(e.key),x=Array.from(a[i][1]);
 require(await sha(raw)===e.baseDigest&&await sha(a[i][1])===e.oldBlob&&e.prefix<=x.length&&e.remove<=x.length-e.prefix);
 const y=x.slice(0,e.prefix).join("")+e.insert+x.slice(e.prefix+e.remove).join("");
 require(await sha(y)===e.newBlob);a[i][1]=y;const next=JSON.stringify(a);
 const expected=await deriveDelta(raw,next,revision);
 require(FIELDS.every(k=>e[k]===expected[k]));
 return next;
}
export async function recoverTransport(anchor,events,target){
 // The caller must authenticate the anchor, each immutable event receipt,
 // account ownership and native semantics separately. Never accept client history.
 require(exact(anchor,["revision","digest","rows"])&&anchor.revision===1&&hex(anchor.digest)&&integer(target)&&target>=1&&target<=16&&Array.isArray(events)&&events.length===target-1);
 let raw=JSON.stringify(anchor.rows);canonicalRows(raw);require(await sha(raw)===anchor.digest);
 for(let i=0;i<events.length;i++){
  const record=events[i];require(exact(record,["revision","baseDigest","nextDigest","fingerprint","body"])&&record.revision===i+2&&record.baseDigest===record.body?.baseDigest&&record.nextDigest===record.body?.nextDigest&&record.fingerprint===await fingerprintDelta(record.body));
  raw=await applyDelta(raw,record.body,i+2);
 }
 return raw;
}
