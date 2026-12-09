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
// Deferred adapter promises exercise cancellation while asynchronous work is in flight.
const deferred=()=>{let release;const promise=new Promise(r=>{release=r;});return {promise,release};};
let pending=null;
const asyncLink=createAccountLinkReview({inspectLocal:()=>pending?pending.promise:local,resolveAccount:()=>account,reviewNativeSnapshot:good});
pending=deferred();const gate1=pending,late=asyncLink.review();await Promise.resolve();asyncLink.reset();gate1.release(local);pending=null;deny(await late);
const p1=await asyncLink.review(),old={...p1.preview,explicit:true};const p2=await asyncLink.review();deny(await asyncLink.confirm(old));
const fresh=await asyncLink.review();pending=deferred();const gate2=pending,confirming=asyncLink.confirm({...fresh.preview,explicit:true});await Promise.resolve();asyncLink.reset();gate2.release(local);pending=null;deny(await confirming);
pending=deferred();const gate3=pending,older=asyncLink.review();await Promise.resolve();pending=null;const newer=await asyncLink.review();gate3.release(local);deny(await older);assert.equal((await asyncLink.confirm({...newer.preview,explicit:true})).status,"link-evidence-reviewed");
for(const row of [[key,"{}"],["bfit-unclassified-native-record","{}"],[null,"{}"],["external","x".repeat(8000001)]]){
 local.snapshot.rows.push(row);deny(await asyncLink.review());local.snapshot.rows.pop();
}
console.log(JSON.stringify({cases:32,scope:"isolated guest account review, injected native and account adapters; no upload",releaseAdmission:false}));
