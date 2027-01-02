import assert from "node:assert/strict";
import {prepareScopedReconsent} from "./scoped-reconsent-review.mjs";
import {sha256} from "../personal-migration/portable-migration.mjs";
// Fictional distinct account and subject identities exercise scope binding without using real account records.
const accountId="11111111-1111-4111-8111-111111111111",subject="33333333-3333-4333-8333-333333333333",domain="training",h="a".repeat(64),scope={status:"scope-verified",accountId,subject,identityRevision:3,releaseAdmission:false},bound={accountId,subject,domain};
const raw=JSON.stringify([["bfit-personal-programs-v1",'{"schema":1,"programs":[]}'],["bfit-personal-session-history-v1",'{"schema":1,"attempts":[]}']]),digest=await sha256(raw),snapshot={...bound,revision:1,digest,raw},checkpoint={...bound,revision:1,digest},head={status:"head-verified",...bound,identityRevision:3,revision:1,digest,complete:true,releaseAdmission:false};
const consent={status:"scope-consent-verified",...bound,identityRevision:3,revision:2,epoch:2,enabled:false,lifecycle:"active",releaseAdmission:false};
const attachment={status:"recovery-attachment-verified",...bound,identityRevision:1,attachmentDigest:h,backupVerified:true,releaseAdmission:false},backup={status:"recovery-backup-verified",...bound,localDigest:digest,backupDigest:h,releaseAdmission:false};
const run=(x={})=>prepareScopedReconsent({enabled:true,explicit:true,domain,readScope:async()=>scope,readConsent:async()=>consent,readAttachment:async()=>attachment,readBackup:async()=>backup,readHead:async()=>head,readHistory:async()=>[{...snapshot,baseDigest:null}],readCheckpoint:async()=>checkpoint,readLocal:async()=>snapshot,...x});
let n=0;const test=async(name,fn)=>{await fn();n++;console.log("PASS "+name);},held=v=>assert.equal(v.status,"review-required");
// Disabled review must not even read scoped evidence; explicit choice is a separate prerequisite.
await test("reconsent default off and requires explicit choice",async()=>{held(await run({enabled:false,readScope:()=>{throw Error("read");}}));held(await run({explicit:false}));});
// A valid review is descriptive and must retain every consent, upload and write hold.
await test("same account recovery review preserves all authorization holds",async()=>{const v=await run();assert.equal(v.status,"reconsent-reviewed");assert.equal(v.consentAuthorized,false);assert.equal(v.uploadAuthorized,false);assert.equal(v.localWriteAuthorized,false);assert.equal(v.releaseAdmission,false);});
await test("paused deleted or already enabled scope held",async()=>{for(const x of [{lifecycle:"paused"},{lifecycle:"deletion-review"},{enabled:true}])held(await run({readConsent:async()=>({...consent,...x})}));});
// Cross-account evidence and a backup of different local bytes cannot support recovery.
await test("foreign attachment stale backup and absent recovery history held",async()=>{held(await run({readAttachment:async()=>({...attachment,subject:accountId})}));held(await run({readBackup:async()=>({...backup,localDigest:h})}));held(await run({readHead:async()=>null}));});
// Rechecking the outer consent epoch protects against changes while preparing the review.
await test("changed consent after review held",async()=>{let n=0;held(await run({readConsent:async()=>++n===1?consent:{...consent,epoch:3}}));});
// Even a temporary identity change that later reverts must invalidate the nested proof.
await test("transient account revision replacement during nested review held",async()=>{let n=0;held(await run({readScope:async()=>{n++;return n===1||n>=5?scope:{...scope,identityRevision:4};},readHead:async()=>({...head,identityRevision:4})}));});
// A transient local or checkpoint change must not be reconciled against the original verified backup.
await test("transient local snapshot replacement cannot be reconciled against original backup",async()=>{let n=0;held(await run({readLocal:async()=>++n===1||n>=5?snapshot:{...snapshot,digest:h}}));});
await test("transient checkpoint replacement held even if later restored",async()=>{let n=0;held(await run({readCheckpoint:async()=>++n===1||n>=5?checkpoint:{...checkpoint,digest:h}}));});
console.log("PASS "+n+" scoped reconsent review contract cases; no data or consent mutation");
