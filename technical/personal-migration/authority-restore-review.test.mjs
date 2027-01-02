import assert from "node:assert/strict";
import {createPortableMigrationBundle} from "./portable-migration.mjs";
import {encryptPortableMigrationBundle} from "./encrypted-portable-migration.mjs";
import {reviewAuthorityBackup,reviewEncryptedAuthorityBackup,prepareAuthorityRestore} from "./authority-restore-review.mjs";
import {createGuestAuthoritySnapshotValidator,GUEST_AUTHORITY_ROW_KEYS} from "../workout-import/guest-authority-snapshot-validator.mjs";
const origin="https://bfit-app.trainwithbfit.workers.dev";
const AUTH="legacy.indexeddb.bfit-guest-records-v1.authority";
const stamp="2026-12-22T00:00:00.000Z";
const snap=(rows=[],revision=0)=>({schema:1,revision,quarantined:false,rows});
const row=(key,value)=>({collection:AUTH,id:"s:"+key,schemaVersion:1,updatedAt:stamp,payload:{key,value}});
// These injected validators are synthetic seams; they do not qualify the installed runtime or real storage.
const validate=createGuestAuthoritySnapshotValidator({
  validateNutritionRow(key,value){if(value!=="valid")throw Error("synthetic invalid nutrition row");},
  reviewNativeSnapshot(s){return {guides:["first-push-up","first-pull-up","first-pistol-squat","first-5k"].map((guide,i)=>({guide,status:s.rows.some(([key])=>key===GUEST_AUTHORITY_ROW_KEYS.native[i])?"native-valid":"absent"})),attempt:"absent"};},
  reviewRoutineSemantics(s){return {records:GUEST_AUTHORITY_ROW_KEYS.routines.map(key=>({key,semanticStatus:s.rows.some(([k])=>k===key)?"semantic-checks-passed":"absent"}))};},
  validateSafetyRows(rows){return rows.length===0;}
});
const bundle=(source,extra=[],opts={})=>createPortableMigrationBundle({sourceOrigin:origin,sourceRevision:source.revision,exportedAt:stamp,records:[row("snapshot",source),...extra],...opts});
const nutrition=["bfit-nutrition-v1:synthetic","valid"];
const check=async(b,destination=snap(),opts={})=>reviewAuthorityBackup(b,{targetOrigin:origin,destination,validateSnapshot:validate,...opts});
const source=snap([nutrition],1);
const destination=snap();
const b=await bundle(source);
const sourceBefore=JSON.stringify(b),destBefore=JSON.stringify(destination);
let result=await check(b,destination);
assert.equal(result.ready,true);assert.equal(result.restoreAuthorized,false);assert.equal(result.insertCount,1);assert.match(result.reviewDigest,/^[a-f0-9]{64}$/);
// Review must leave both the original backup and the current destination unchanged.
assert.equal(JSON.stringify(b),sourceBefore);assert.equal(JSON.stringify(destination),destBefore);
assert.equal((await check(b,destination)).reviewDigest,result.reviewDigest);
assert.notEqual((await check(b,snap([],1))).reviewDigest,result.reviewDigest);
assert.equal((await check(b,snap([nutrition],2))).unchangedCount,1);
// Different content under the same identity blocks insert-only review.
let conflict=await check(await bundle(snap([["bfit-first-pushup-v1","{\"a\":1}"]],1)),snap([["bfit-first-pushup-v1","{\"a\":2}"]],2));
assert.equal(conflict.reason,"conflicts");assert.equal(conflict.conflicts.length,1);assert.equal(conflict.ready,false);
assert.equal((await check(await bundle(snap([["unknown","{}"]],1)))).reason,"invalid-source-snapshot");
assert.equal((await check(await bundle(snap([["bfit-nutrition-v1:synthetic","bad"]],1)))).reason,"invalid-source-snapshot");
assert.equal((await check(b,{...destination,quarantined:true})).reason,"destination-not-ready");
assert.equal((await check(b,snap([["unknown","{}"]]))).reason,"invalid-destination");
assert.equal((await check(await bundle({...source,quarantined:true}))).reason,"quarantined-source");
assert.equal((await check(await bundle(source,[],{sourceRevision:2}))).reason,"source-revision-mismatch");
assert.equal((await check(b,destination,{targetOrigin:"https://example.com"})).reason,"cross-origin-review-not-admitted");
assert.equal((await check(await bundle(source,[row("unknown-sidecar",{})]))).reason,"unknown-authority-sidecar");
assert.equal((await check(await bundle(source,[row("authority-external-conflict-v1",{})]))).reason,"source-external-conflict");
// Destination admission metadata is deliberately excluded from the restoration candidate.
const sidecar=await check(await bundle(source,[row("authority-admission-v1",{destinationObservation:"old"})]));
assert.equal(sidecar.ready,true);assert.equal(sidecar.insertCount,1);assert.equal(sidecar.excludedAdmissionCount,1);
const other={collection:"legacy.localStorage",id:"bfit-library-filters-v1",schemaVersion:1,updatedAt:stamp,payload:{encoding:"utf-8-string",value:"{}"}};
let deferred=await check(await bundle(source,[other]));assert.equal(deferred.ready,false);assert.equal(deferred.reason,"deferred-records");assert.equal(deferred.deferred.length,1);
const id="00000000-0000-4000-8000-000000000000";
deferred=await check(await bundle(snap([nutrition,["bfit-fixture-receipt:"+id,JSON.stringify({id,action:"synthetic",revision:1})]],1)));
assert.equal(deferred.ready,true);assert.equal(deferred.deferred.length,0);assert.equal(deferred.insertedReceiptCount,1);assert.equal(deferred.proposedRevision,2);
// An older destination must retain the restored receipt lineage by advancing beyond both revisions.
const receiptSource=snap([nutrition,["bfit-fixture-receipt:"+id,JSON.stringify({id,action:"synthetic",revision:9})]],9);
const preserved=await check(await bundle(receiptSource),snap([],2));
assert.equal(preserved.ready,true);assert.equal(preserved.proposedRevision,10);assert.equal(preserved.insertedReceiptCount,1);
const receiptConflict=await check(await bundle(receiptSource),snap([["bfit-fixture-receipt:"+id,JSON.stringify({id,action:"different",revision:1})]],2));
assert.equal(receiptConflict.ready,false);assert.equal(receiptConflict.reason,"conflicts");
// Changing a retained payload without its digest must invalidate the file.
const tampered=structuredClone(b);tampered.records[0].payload.value.rows=[];
assert.equal((await check(tampered)).reason,"invalid-backup");
assert.equal((await check(b,snap([],Number.MAX_SAFE_INTEGER))).reason,"destination-revision-exhausted");
const passphrase="synthetic qualification passphrase";
const encrypted=await encryptPortableMigrationBundle(b,passphrase);
const opts={targetOrigin:origin,destination,validateSnapshot:validate};
assert.equal((await reviewEncryptedAuthorityBackup(encrypted,passphrase,opts)).ready,true);
await assert.rejects(()=>reviewEncryptedAuthorityBackup(encrypted,"wrong qualification passphrase",opts));
const damaged={...encrypted,ciphertext:(encrypted.ciphertext[0]==="A"?"B":"A")+encrypted.ciphertext.slice(1)};
await assert.rejects(()=>reviewEncryptedAuthorityBackup(damaged,passphrase,opts));
assert.equal(JSON.stringify(destination),destBefore);
console.log("BFIT_AUTHORITY_RESTORE_REVIEW_PASS synthetic validator seams; no writes or restore admission");

const checkpoint=await encryptPortableMigrationBundle(await bundle(destination),passphrase);
// Exercise explicit approval, two independent encrypted inputs and the exact destination review.
const preparation={incomingEnvelope:encrypted,incomingPassphrase:passphrase,preRestoreEnvelope:checkpoint,preRestorePassphrase:passphrase,destination,targetOrigin:origin,validateSnapshot:validate,approvedReviewDigest:result.reviewDigest,confirmed:true};
const prepared=await prepareAuthorityRestore(preparation);
assert.equal(prepared.restoreAuthorized,false);
assert.equal(prepared.expectedRevision,0);
assert.deepEqual(prepared.expectedSnapshot,destination);
assert.deepEqual(prepared.candidate,snap([nutrition],2));
assert.equal(prepared.insertCount,1);
assert.equal(prepared.noOp,false);
assert.equal(JSON.stringify(destination),destBefore);
for(const change of [
 {confirmed:false},{approvedReviewDigest:"a".repeat(64)},
 {destination:snap([],1)},{preRestoreEnvelope:encrypted},
 {incomingEnvelope:damaged},{preRestorePassphrase:"wrong qualification passphrase"}
]) await assert.rejects(()=>prepareAuthorityRestore({...preparation,...change}));
// A checkpoint with the same numeric revision but different record bytes is not sufficient.
const otherDest=snap([["bfit-first-pushup-v1","{}"]],0);
const otherCheckpoint=await encryptPortableMigrationBundle(await bundle(otherDest),passphrase);
await assert.rejects(()=>prepareAuthorityRestore({...preparation,preRestoreEnvelope:otherCheckpoint}));
// A fully matching backup requires no inserts; review and preparation still confer no restore authority.
const noOpReview=await check(b,source);
const noOp=await prepareAuthorityRestore({...preparation,destination:source,preRestoreEnvelope:encrypted,approvedReviewDigest:noOpReview.reviewDigest});
assert.equal(noOp.noOp,true);
assert.equal(noOp.insertCount,0);
assert.equal(noOp.restoreAuthorized,false);
console.log("BFIT_AUTHORITY_RESTORE_PREPARATION_PASS exact checkpoint, explicit approval, stale review and no-op guards");
