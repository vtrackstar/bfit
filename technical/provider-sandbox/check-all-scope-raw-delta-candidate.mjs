// Synthetic transport checks only; deliberately not native semantic approval.
import assert from "node:assert/strict";
import {scopes,deriveDelta,applyDelta,fingerprintDelta,recoverTransport} from "./all-scope-raw-delta-candidate.mjs";
assert.equal(process.env.CI,"true");
const keys=Object.keys(scopes).sort();
const sha=async s=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,"0")).join("");
let rows=keys.map(k=>[k,JSON.stringify({note:"start 🏃 café",history:[]})]);
let raw=JSON.stringify(rows);
const initial={revision:1,digest:await sha(raw),rows:structuredClone(rows)},events=[],history=[raw];
for(let i=0;i<keys.length;i++){
 const next=structuredClone(rows);next[i][1]=JSON.stringify({note:"start 🏃 café",history:["🏋️ done"]});
 const candidate=JSON.stringify(next),revision=i+2,e=await deriveDelta(raw,candidate,revision);
 assert.equal(e.scope,scopes[keys[i]]);
 assert.equal(await applyDelta(raw,e,revision),candidate);
 for(const bad of [{...e,scope:"wrong"},{...e,prefix:e.prefix+1},{...e,nextDigest:"0".repeat(64)},{...e,insert:e.insert+" "},{...e,remove:e.remove+1}]){
  await assert.rejects(()=>applyDelta(raw,bad,revision));
 }
 events.push({revision,baseDigest:e.baseDigest,nextDigest:e.nextDigest,fingerprint:await fingerprintDelta(e),body:e});
 rows=next;raw=candidate;history.push(raw);
}
for(let i=0;i<history.length;i++)assert.equal(await recoverTransport(initial,events.slice(0,i),i+1),history[i]);
await assert.rejects(()=>recoverTransport(initial,events.slice(1),10));
await assert.rejects(()=>recoverTransport(initial,[{...events[0],fingerprint:"0".repeat(64)},...events.slice(1)],10));
await assert.rejects(()=>deriveDelta(raw,raw,11));
const multi=structuredClone(rows);multi[0][1]="{}";multi[1][1]="{}";await assert.rejects(()=>deriveDelta(raw,JSON.stringify(multi),11));
await assert.rejects(()=>deriveDelta(raw,JSON.stringify([...rows].reverse()),11));
await assert.rejects(()=>deriveDelta(raw,raw,17));
console.log(JSON.stringify({audit:"all-scope-raw-delta-transport-candidate",scopes:9,revisions:10,denials:51,unicodeCodepoints:true,nativeSemanticsVerified:false,hostedWriteEnabled:false,releaseAdmission:false}));
