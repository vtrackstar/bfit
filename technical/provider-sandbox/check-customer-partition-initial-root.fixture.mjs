// Independent generation-one root verification, not restoration permission.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canonicalMixed,reviewInitialMixedHistory} from "./customer-mixed-history-review.mjs";
import {canonical,sha,strict} from "./customer-edge-native-replay.mjs";
import {reconstructStableNativeDiary} from "./customer-partitioned-diary.mjs";
assert(process.env.CI==="true"&&process.env.BFIT_CUSTOMER_SUBSET_SQL==="1");
const x=JSON.parse(readFileSync(0,"utf8"));
async function verify({subject,account,rootDigest,manifestDigest,legacyDigest,legacySourceDigest,legacyRequest,packet,pages}){
 try{
  assert.equal(packet.status,"partition-root-ready");assert.equal(packet.revision,2);assert.equal(packet.generation,1);assert.equal(packet.releaseAdmission,false);
  assert.equal(await sha(packet.rootRaw),rootDigest);assert.equal(await sha(packet.manifestRaw),manifestDigest);
  const root=strict(packet.rootRaw);assert.deepEqual(Object.keys(root),["domain","subject","account","revision","generation","legacyRevision","legacyDigest","workouts","workoutDigest","nutritionManifestDigest"]);
  assert.equal(root.domain,"customer-partition-root-v3");assert.equal(root.subject,subject);assert.equal(root.account,account);assert.equal(root.revision,2);assert.equal(root.generation,1);
  assert.equal(root.legacyRevision,1);assert.equal(root.legacyDigest,legacyDigest);assert.equal(root.nutritionManifestDigest,manifestDigest);
  const result=await reviewInitialMixedHistory({subject,packet:{status:"snapshot-ready",head:{revision:1,generation:0,digest:legacyDigest},anchors:[packet.legacyAnchor],events:[],initialReceipt:packet.initialReceipt,releaseAdmission:false},trustedDigest:legacyDigest,trustedSourceDigest:legacySourceDigest,trustedRequest:legacyRequest});
  assert.equal(result.status,"mixed-initial-history-integrity-verified");
  const rows=packet.legacyAnchor.body.rows;assert.equal(await sha(canonicalMixed(rows,subject)),legacyDigest);
  const key="bfit-nutrition-v1:"+subject,workouts=rows.filter(([k])=>k!==key);
  assert.deepEqual(root.workouts,workouts);assert.equal(await sha(canonical(workouts)),root.workoutDigest);
  assert.equal(await reconstructStableNativeDiary({subject,manifestRaw:packet.manifestRaw,pages,trustedManifestDigest:manifestDigest}),new Map(rows).get(key));
  return true;
 }catch{return false;}
}
assert(await verify(x));
for(const invalid of [{...x,legacyDigest:"0".repeat(64)},{...x,legacyRequest:x.subject},{...x,account:x.subject},{...x,rootDigest:"0".repeat(64)},{...x,pages:[]},{...x,packet:{...x.packet,manifestRaw:x.packet.manifestRaw+" "}}])assert.equal(await verify(invalid),false);
console.log("BFIT_INITIAL_PARTITION_ROOT_INTEGRITY_PASS; independent legacy receipt and byte-preserving generation-one recovery; six denials; no restore");
