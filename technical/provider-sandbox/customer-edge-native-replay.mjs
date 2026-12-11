// Independent edge-compatible history byte-integrity review. Not native
// semantic review, device provenance, restore permission or authentication.
const KEYS=new Set(["bfit-first-pushup-v1","bfit-first-pullup-v1","bfit-first-pistol-squat-v1","bfit-first-5k-dev-v1","bfit-glutes-v1","bfit-mobility-draft-v1","bfit.conditioning.public.v1","bfit-50plus-v1","bfit-weekend-warrior-v1"]);
const enc=new TextEncoder();
export const digest=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const uid=v=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const need=v=>{if(!v)throw Error("native integrity review held");};
const fields=(v,k)=>need(v!==null&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x)));
export const sha=async v=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",enc.encode(v))),x=>x.toString(16).padStart(2,"0")).join("");
// A bounded strict JSON parser checks duplicate object keys (including
// escaped aliases) before returning the parsed value. No normalization of
// original raw native bytes; lone surrogate characters fail closed.
export function strict(raw){
 need(typeof raw==="string"&&enc.encode(raw).length<=10485760);
 let i=0;const ws=()=>{while(i<raw.length&&/[ \r\n\t]/.test(raw[i]))i++;};
 function str(){
  need(raw[i]==='"');const start=i++;
  while(i<raw.length){const c=raw[i++];if(c==='"'){const s=JSON.parse(raw.slice(start,i));need(!/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(s));return s;}if(c==="\\"){need(i<raw.length);i++;}}
  throw Error("string");
 }
 function val(depth){
  need(depth<=96);ws();const c=raw[i];
  if(c==='"'){str();return;}
  if(c==="{"||c==="["){
   i++;ws();const close=c==="{"?"}":"]",seen=new Set();
   if(raw[i]===close){i++;return;}
   for(;;){
    if(c==="{"){ws();const k=str();need(!seen.has(k));seen.add(k);ws();need(raw[i++]===":");}
    val(depth+1);ws();if(raw[i]===close){i++;return;}need(raw[i++]===",");
   }
  }
  const m=/^(?:true|false|null|-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?)/.exec(raw.slice(i));
  need(m);i+=m[0].length;if(!["true","false","null"].includes(m[0]))need(Number.isFinite(Number(m[0])));
 }
 val(0);ws();need(i===raw.length);return JSON.parse(raw);
}
export function canonical(rows){
 need(Array.isArray(rows)&&rows.length>=1&&rows.length<=9);
 let prev="";
 for(const row of rows){
  need(Array.isArray(row)&&row.length===2&&row.every(x=>typeof x==="string"));
  const [key,raw]=row;need(KEYS.has(key)&&key>prev);prev=key;
  const v=strict(raw);need(v!==null&&typeof v==="object"&&(!Array.isArray(v)||key==="bfit-mobility-draft-v1"));
 }
 const raw=JSON.stringify(rows);need(enc.encode(raw).length<=262144);return raw;
}
function intent(v,p){need(typeof v==="string"&&v.startsWith(p)&&uid(v.slice(p.length)));}
export async function replay(head,anchors,events,receipt,trustedRevision,trustedDigest){
 fields(head,["revision","generation","digest"]);
 const rev=head.revision;need(Number.isSafeInteger(rev)&&rev>=1&&rev<=1025&&rev===trustedRevision&&head.generation===0&&digest(trustedDigest)&&head.digest===trustedDigest);
 need(Array.isArray(anchors)&&Array.isArray(events)&&events.length===rev-1&&anchors.length===1+Math.floor((rev-1)/16));
 const byRev=new Map();
 for(const a of anchors){fields(a,["revision","digest","body"]);need(Number.isSafeInteger(a.revision)&&a.revision>=1&&a.revision<=rev&&(a.revision-1)%16===0&&!byRev.has(a.revision)&&digest(a.digest));byRev.set(a.revision,a);}
 const initial=byRev.get(1),body=initial.body;fields(body,["domain","revision","digest","rows"]);
 need(body.domain==="customer-native-initial-v1"&&body.revision===1);
 let raw=canonical(body.rows),current=await sha(raw);need(current===body.digest&&current===initial.digest);
 fields(receipt,["revision","intent","fingerprint","digest"]);need(receipt.revision===1&&receipt.digest===current&&digest(receipt.fingerprint));intent(receipt.intent,"customer-native-link-v1:");
 const rows=new Map(body.rows),seen=new Set();
 for(let j=0;j<events.length;j++){
  const e=events[j],r=j+2;fields(e,["revision","intent","base_digest","next_digest","fingerprint","body"]);
  need(e.revision===r&&e.base_digest===current&&digest(e.next_digest)&&digest(e.fingerprint));intent(e.intent,"customer-native-append-v1:");need(!seen.has(e.intent));seen.add(e.intent);
  const b=e.body,add=b?.domain==="customer-native-family-addition-v1";
  need(add||b?.domain==="customer-native-row-replacement-v1");
  fields(b,add?["domain","revision","key","newBlobDigest","newRaw","sourceDigest"]:["domain","revision","key","oldBlobDigest","newBlobDigest","newRaw","sourceDigest"]);
  need(b.revision===r&&KEYS.has(b.key)&&typeof b.newRaw==="string"&&digest(b.sourceDigest)&&await sha(b.newRaw)===b.newBlobDigest);
  if(add)need(!rows.has(b.key)&&rows.size<9);else need(rows.has(b.key)&&rows.get(b.key)!==b.newRaw&&await sha(rows.get(b.key))===b.oldBlobDigest);
  rows.set(b.key,b.newRaw);const ordered=[...rows].sort((a,b)=>a[0]<b[0]?-1:1);
  raw=canonical(ordered);current=await sha(raw);need(current===e.next_digest&&current!==e.base_digest);
  if((r-1)%16===0){const a=byRev.get(r);need(a.digest===current);fields(a.body,["revision","digest","rows"]);need(a.body.revision===r&&a.body.digest===current&&canonical(a.body.rows)===raw);}
 }
 need(current===trustedDigest);return raw;
}
