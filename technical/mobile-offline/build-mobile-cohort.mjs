// Build-time only. No runtime storage, account or provider access.
import {createHash} from "node:crypto";
const digest=b=>createHash("sha256").update(b).digest("hex");
const safePath=p=>typeof p==="string"&&/^[a-zA-Z0-9_-]+(?:[./-][a-zA-Z0-9_-]+)*$/.test(p)&&!/(^|\/)(?:private|paid|technical|secrets|credentials|offline|account|auth|provider)(?:[./-]|$)/i.test(p)&&!/^app\/(?:personalized|coaching|video-review|migration|package-inventory)(?:[./-]|$)/i.test(p)&&(/\.(?:html|m?js|css|json|webmanifest|png|svg|webp|woff2?)$/.test(p)||p==="guides/understanding-macros/BFit_Reader_Estimator_Starter.xlsx");
export function buildMobileCohort({inventory,inventorySha256,review,readBytes,maxBytes=5_000_000}){
 if(!Buffer.isBuffer(inventory)||digest(inventory)!==inventorySha256||review?.inventorySha256!==inventorySha256||review.releaseAdmission!==false)throw Error("Unreviewed inventory");
 const parsed=JSON.parse(inventory);
 if(parsed.releaseAdmission!==false||!Array.isArray(parsed.entries)||!Array.isArray(review.paths)||!Number.isSafeInteger(maxBytes)||maxBytes<=0)throw Error("Invalid boundary");
 const index=new Map();
 for(const e of parsed.entries){if(typeof e.path!=="string"||index.has(e.path))throw Error("Duplicate or invalid inventory path");index.set(e.path,e);}
 const seen=new Set(),entries=[];let bytes=0;
 for(const path of review.paths){
  if(!safePath(path)||seen.has(path))throw Error("Unreviewed or duplicate cohort path: "+path);
  seen.add(path);const e=index.get(path);
  if(!e||!Number.isSafeInteger(e.bytes)||e.bytes<=0||!/^[a-f0-9]{64}$/.test(e.sha256))throw Error("Invalid cohort entry: "+path);
  const raw=readBytes(path);
  if(!Buffer.isBuffer(raw)||raw.length!==e.bytes||digest(raw)!==e.sha256)throw Error("Cohort integrity mismatch: "+path);
  bytes+=e.bytes;if(!Number.isSafeInteger(bytes)||bytes>maxBytes)throw Error("Cohort exceeds reviewed byte budget");
  entries.push({path,bytes:e.bytes,sha256:e.sha256});
 }
 for(const p of ["app/index.html","app/shell.mjs","app/empty-records.json"])if(!seen.has(p))throw Error("Missing required entry: "+p);
 const authorityPaths=["runtime/common-transaction.fixture.mjs","runtime/guest-local-authority.mjs"].filter(path=>seen.has(path));
 if(authorityPaths.length!==1)throw Error("Cohort must contain exactly one recognized local guest authority module");
 entries.sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0);
 return {id:digest(JSON.stringify(entries)),entries,bytes,inventorySha256,releaseAdmission:false};
}
