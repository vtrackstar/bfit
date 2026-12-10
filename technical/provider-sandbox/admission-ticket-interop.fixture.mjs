// Isolated cross-runtime cryptographic contract rehearsal. Never deploy or import
// into a browser/Edge Function. Only synthetic fixture identifiers and keys.
import {readFileSync} from "node:fs";
import {webcrypto} from "node:crypto";
import assert from "node:assert/strict";
const FIELDS=["subject","session","account","intent","expectedRevision","baseDigest","candidateDigest","scope","identityRevision","consentRevision","epoch","validatorSeal","issuedAt","expiresAt"];
const SCOPES=new Set(["restored-conditioning-outside-append-v1","restored-50plus-review-append-v1","restored-glutes-review-append-v1","restored-weekend-completed-append-v1","restored-mobility-stable-practice-v1","restored-pushup-session-v1","restored-pullup-session-v1","restored-pistol-journal-v1","restored-5k-finalized-session-v1"]);
const exact=(e,fields)=>e!==null&&typeof e==="object"&&!Array.isArray(e)&&Object.keys(e).length===fields.length&&fields.every(k=>Object.hasOwn(e,k));
const hex64=s=>typeof s==="string"&&/^[0-9a-f]{64}$/.test(s);
const integer=n=>Number.isSafeInteger(n)&&n>=0;
// Exact identifiers from the rollback-only provider-history fixture; no arbitrary UUIDs.
const fixtureUUIDs=new Set(["11111111-1111-4111-8111-111111111111","22222222-2222-4222-8222-222222222222","44444444-4444-4444-8444-444444444444","aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"]);
const synthetic=s=>typeof s==="string"&&(/^fixture-[A-Za-z0-9_-]{1,120}$/.test(s)||fixtureUUIDs.has(s));
function valid(e,now){
 return exact(e,FIELDS)&&["subject","session","account","intent"].every(k=>synthetic(e[k]))&&["baseDigest","candidateDigest","validatorSeal"].every(k=>hex64(e[k]))&&SCOPES.has(e.scope)&&["expectedRevision","identityRevision","consentRevision","epoch","issuedAt","expiresAt"].every(k=>integer(e[k]))&&e.expectedRevision>=1&&e.identityRevision>=1&&e.epoch>=1&&integer(now)&&e.expiresAt>e.issuedAt&&e.expiresAt-e.issuedAt<=120000&&e.issuedAt<=now&&now<e.expiresAt;
}
// Python fixture uses sort_keys, compact separators and ensure_ascii. Restrict
// identifiers to ASCII synthetic tokens to avoid ambiguous Unicode encodings.
const bytes=e=>new TextEncoder().encode("bfit-fixture-hosted-increment-admission-v1\x00"+JSON.stringify(Object.fromEntries([...FIELDS].sort().map(k=>[k,e[k]]))));
assert(process.env.CI==="true"&&process.env.BFIT_TICKET_INTEROP==="1","fixture only");
const raw=readFileSync(0);assert(raw.length<=16384,"bounded fixture");
const q=JSON.parse(raw);assert(exact(q,["operation","key","envelope","observed","now","ticket"])&&hex64(q.key),"fixture shape");
const k=await webcrypto.subtle.importKey("raw",Buffer.from(q.key,"hex"),{name:"HMAC",hash:"SHA-256"},false,["sign","verify"]);
if(q.operation==="issue"){
 assert(q.ticket===null&&valid(q.envelope,q.now)&&valid(q.observed,q.now)&&FIELDS.every(f=>q.envelope[f]===q.observed[f]),"fixture context mismatch");
 const tag=Buffer.from(await webcrypto.subtle.sign("HMAC",k,bytes(q.envelope))).toString("hex");
 console.log(JSON.stringify({envelope:q.envelope,tag}));
}else if(q.operation==="verify"){
 assert(q.envelope===null,"verification shape");
 const t=q.ticket;
 const verified=exact(t,["envelope","tag"])&&valid(t.envelope,q.now)&&valid(q.observed,q.now)&&hex64(t.tag)&&FIELDS.every(f=>t.envelope[f]===q.observed[f])&&await webcrypto.subtle.verify("HMAC",k,Buffer.from(t.tag,"hex"),bytes(t.envelope));
 console.log(JSON.stringify({verified:verified===true}));
}else throw Error("fixture operation");
