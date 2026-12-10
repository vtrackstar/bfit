// Real native browser capture, private generated closure, no browser globals.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
assert(process.env.CI==="true"&&process.env.BFIT_SERVER_NATIVE_REVIEW==="1");
const dir=process.env.RUNNER_TEMP,raw=readFileSync(join(dir,"bfit-native-qa-rows.json"));assert(raw.length<=262144);
const packet=JSON.parse(readFileSync(join(dir,"bfit-native-qa-source.json"),"utf8")),rows=JSON.parse(raw);
const RealDate=Date,now=packet.fixtureNow;
assert(Number.isSafeInteger(now)&&Math.abs(now-RealDate.now())<=2*86400000);
globalThis.Date=new Proxy(RealDate,{construct(t,a){return Reflect.construct(t,a.length?a:[now]);},apply(){return new RealDate(now).toString();},get(t,k,r){return k==="now"?()=>now:Reflect.get(t,k,r);}});
try{
 const {reviewNativeRows}=await import(pathToFileURL(join(dir,"bfit-portable-native-review","review.mjs")).href);
 assert.equal(reviewNativeRows(rows,1),true,"exact browser-generated native rows");
 let denied=0;
 for(let i=0;i<9;i++){const bad=structuredClone(rows);bad[i][1]="null";assert.equal(reviewNativeRows(bad,1),false);denied++;}
 for(const bad of [rows.slice(1),[...rows.slice(0,8),rows[0]],rows.slice().reverse()]){assert.equal(reviewNativeRows(bad,1),false);denied++;}
 assert.equal(reviewNativeRows(rows,0),false);denied++;
 assert.equal(JSON.stringify(rows),raw.toString("utf8"),"no source mutation");
 console.log(JSON.stringify({audit:"portable-native-review-pass",families:9,denied,releaseAdmission:false,uploadAuthorized:false}));
}finally{globalThis.Date=RealDate;}
