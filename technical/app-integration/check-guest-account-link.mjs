import assert from "node:assert/strict";
import {createAccountLinkReview} from "./guest-account-link.fixture.mjs";
const subject="fixture-owner",key="bfit-first-pushup-v1";
let account={subject,tenant:"fixture-tenant",epoch:1,verified:true,fresh:true,destination:"verified-empty"};
let local={status:"ready",snapshot:{schema:1,revision:1,quarantined:false,rows:[[key,JSON.stringify({history:[1]})]]}};
const good=()=>({guides:Array.from({length:4},()=>({status:"native-valid",safety:"no-recorded-hold",interrupted:false})),attempt:"absent"});
const link=createAccountLinkReview({inspectLocal:()=>local,resolveAccount:()=>account,reviewNativeSnapshot:good});
const preview=async()=>{const r=await link.review();assert.equal(r.status,"consent-preview");assert.equal(r.uploadAuthorized,false);return {...r.preview,explicit:true};};
const deny=r=>{assert.equal(r.status,"review-required");assert.equal(r.uploadAuthorized,false);assert.equal(r.applyAuthorized,false);};
deny(await link.confirm({}));
let c=await preview();deny(await link.confirm({...c,explicit:false}));
c=await preview();const ok=await link.confirm(c);assert.equal(ok.status,"link-evidence-reviewed");assert.equal(ok.uploadAuthorized,false);
deny(await link.confirm(c));
c=await preview();account={...account,subject:"fixture-other"};deny(await link.confirm(c));account={...account,subject};
c=await preview();local.snapshot.revision++;deny(await link.confirm(c));
c=await preview();local.snapshot.rows[0][1]=JSON.stringify({history:[2]});deny(await link.confirm(c));
c=await preview();account.epoch++;deny(await link.confirm(c));
c=await preview();link.reset();deny(await link.confirm(c));
account.destination="existing";deny(await link.review());account.destination="verified-empty";
account.fresh=false;deny(await link.review());account.fresh=true;
local.snapshot.quarantined=true;deny(await link.review());local.snapshot.quarantined=false;
local.snapshot.rows.push(["bfit-fixture-5k-attempt","{}"]);deny(await link.review());local.snapshot.rows.pop();
const held=createAccountLinkReview({inspectLocal:()=>local,resolveAccount:()=>account,reviewNativeSnapshot:()=>({...good(),guides:[{status:"native-valid",safety:"held"},...good().guides.slice(1)]})});deny(await held.review());
for(const key of ["bfit-glutes-v1","bfit-mobility-draft-v1","bfit.conditioning.public.v1","bfit-50plus-v1","bfit-weekend-warrior-v1"]){
 const old=local.snapshot.rows;local.snapshot.rows=[...old,[key,"{}"]];deny(await link.review());local.snapshot.rows=old;
 const pending=await preview();local.snapshot.rows=[...old,[key,"{}"]];deny(await link.confirm(pending));local.snapshot.rows=old;
}
console.log(JSON.stringify({cases:24,scope:"isolated guest account review, injected native and account adapters; no upload",releaseAdmission:false}));
