import assert from "node:assert/strict";
import {createGuestMigrationPreview} from "./guest-migration-preview.mjs";
import {createGuestAuthoritySnapshotValidator} from "../workout-import/guest-authority-snapshot-validator.mjs";
import {validateNutritionRow} from "../nutrition/nutrition-authority-bridge.mjs";
import {emptyBundle,encodeBundle} from "../nutrition/nutrition-local-adapter.mjs";
// Production validator + actual Personal/nutrition schema validation; native
// and routine semantic reviewers are fixture doubles. No browser storage yet.
const native=[["first-push-up","bfit-first-pushup-v1"],["first-pull-up","bfit-first-pullup-v1"],["first-pistol-squat","bfit-first-pistol-squat-v1"],["first-5k","bfit-first-5k-dev-v1"]];
const routines=["bfit-glutes-v1","bfit-mobility-draft-v1","bfit.conditioning.public.v1","bfit-50plus-v1","bfit-weekend-warrior-v1"];
const validator=createGuestAuthoritySnapshotValidator({validateNutritionRow,reviewNativeSnapshot:s=>({guides:native.map(([guide,key])=>({guide,status:s.rows.some(r=>r[0]===key)?"native-valid":"absent"})),attempt:"absent"}),reviewRoutineSemantics:s=>({records:routines.map(key=>({key,semanticStatus:s.rows.some(r=>r[0]===key)?"semantic-checks-passed":"absent"}))}),validateSafetyRows:()=>true});
const account="11111111-1111-4111-8111-111111111111",other="22222222-2222-4222-8222-222222222222";
const nutrition=owner=>["bfit-nutrition-v1:"+owner,encodeBundle(emptyBundle(owner),owner)];
const receipt=["bfit-fixture-receipt:00000000-0000-4000-8000-000000000001",JSON.stringify({id:"00000000-0000-4000-8000-000000000001",action:"test",revision:1})];
const initial=()=>({schema:1,revision:1,quarantined:false,rows:[["bfit-personal-programs-v1",'{"schema":1,"programs":[]}'],["bfit-personal-session-history-v1",'{"schema":1,"attempts":[]}'],nutrition("fixture-guest"),receipt,["bfit-safety-v1:hold:abcdefghijklmnop","{}"]]});
const target=()=>({status:"identity-inspected",accountId:account,identityRevision:1,lifecycle:"active",uploadAuthorized:false,releaseAdmission:false});
const flags=v=>{assert.equal(v.uploadAuthorized,false);assert.equal(v.releaseAdmission,false);assert.equal(v.localWriteAuthorized,false);};
function fixture(o={}){
 let source=initial(),dest=target(),status="ready",time=1800000000000,reads=0,dests=0;
 const p=createGuestMigrationPreview({enabled:o.enabled??true,guestNutritionOwner:o.owner===undefined?"fixture-guest":o.owner,validateSnapshot:validator,clock:()=>time,readAuthority:async()=>{reads++;if(o.read)await o.read(reads);return {status,snapshot:source};},readDestination:async()=>{dests++;if(o.dest)await o.dest(dests);return dest;}});
 return {p,source:()=>source,change:f=>source=f(source),dest:f=>dest=f(dest),setStatus:s=>status=s,advance:n=>time+=n,reads:()=>reads,dests:()=>dests};
}
let count=0;const check=async(name,fn)=>{await fn();count++;console.log("PASS "+name);};
const preview=async f=>{const p=await f.p.preview();assert.equal(p.status,"preview-ready");flags(p);return p;};
const review=(f,p,selection={training:true,nutrition:false})=>f.p.review({ticket:p.ticket,selection,explicit:true});
const held=v=>{assert.equal(v.status,"review-required");flags(v);};
await check("disabled preview never reads authority or destination",async()=>{const f=fixture({enabled:false});held(await f.p.preview());assert.equal(f.reads(),0);assert.equal(f.dests(),0);});
await check("mixed inventory and local-only evidence preserved",async()=>{const f=fixture(),before=JSON.stringify(f.source()),p=await preview(f);assert.equal(p.counts.programRows,1);assert.equal(p.counts.historyRows,1);assert.equal(p.counts.nutritionRows,1);assert.equal(p.counts.internalEvidenceRows,1);assert.equal(p.counts.safetyRows,1);assert.equal(p.training.rows,2);assert.equal(p.cloudHistory,"not-inspected");assert.equal(JSON.stringify(f.source()),before);assert(!JSON.stringify(p).includes("fixture-guest"));});
await check("explicit training only review never grants upload",async()=>{const f=fixture(),p=await preview(f),before=JSON.stringify(f.source()),v=await review(f,p);assert.equal(v.status,"reviewed-local-only");assert.deepEqual(v.selection,{training:true,nutrition:false});flags(v);assert.equal(v.checkpoint,"not-created");assert.equal(JSON.stringify(f.source()),before);held(await review(f,p));});
await check("nutrition independently selected",async()=>{const f=fixture(),p=await preview(f),v=await review(f,p,{training:false,nutrition:true});assert.equal(v.status,"reviewed-local-only");flags(v);});
await check("both domains explicitly selected",async()=>{const f=fixture(),p=await preview(f),v=await review(f,p,{training:true,nutrition:true});assert.equal(v.status,"reviewed-local-only");flags(v);});
await check("implicit, empty and extra selection rejected",async()=>{const f=fixture(),p=await preview(f);held(await f.p.review({ticket:p.ticket,selection:{training:true,nutrition:false},explicit:false}));held(await review(f,p,{training:false,nutrition:false}));held(await review(f,p,{training:true,nutrition:false,upload:true}));});
await check("source revision change requires new preview",async()=>{const f=fixture(),p=await preview(f);f.change(s=>({...s,revision:2}));held(await review(f,p));});
await check("same revision changed bytes detected",async()=>{const f=fixture(),p=await preview(f);f.change(s=>({...s,rows:s.rows.map(([k,v])=>[k,k===receipt[0]?v.replace("test","changed"):v])}));held(await review(f,p));});
await check("account switch and identity revision require new preview",async()=>{for(const dest of [v=>({...v,accountId:other}),v=>({...v,identityRevision:2}),v=>({...v,lifecycle:"paused"})]){const f=fixture(),p=await preview(f);f.dest(dest);held(await review(f,p));}});
await check("wrong destination ticket held",async()=>{const f=fixture(),p=await preview(f);held(await review(f,{...p,ticket:{...p.ticket,accountId:other}}));});
await check("missing invalid quarantined authority held",async()=>{for(const status of ["missing","unavailable","invalid","quarantined"]){const f=fixture();f.setStatus(status);held(await f.p.preview());}const f=fixture();f.change(s=>({...s,quarantined:true}));held(await f.p.preview());});
await check("unknown and duplicate keys fail validation",async()=>{for(const row of [["unknown","{}"],receipt]){const f=fixture();f.change(s=>({...s,rows:[...s.rows,row]}));held(await f.p.preview());}});
await check("malformed Personal and nutrition rows held",async()=>{for(const key of ["bfit-personal-programs-v1","bfit-nutrition-v1:fixture-guest"]){const f=fixture();f.change(s=>({...s,rows:s.rows.map(r=>r[0]===key?[key,"{}"]:r)}));held(await f.p.preview());}});
await check("multiple nutrition namespaces cannot be merged",async()=>{const f=fixture();f.change(s=>({...s,rows:[...s.rows,nutrition("other-owner")]}));const p=await preview(f);assert.equal(p.nutrition.status,"held-for-owner-review");held(await review(f,p,{training:false,nutrition:true}));assert.equal((await review(f,p)).status,"reviewed-local-only");});
await check("unknown local nutrition namespace held",async()=>{for(const owner of [null,"different"]){const f=fixture({owner}),p=await preview(f);assert.equal(p.nutrition.status,"held-for-owner-review");held(await review(f,p,{training:false,nutrition:true}));}});
await check("legacy attempt held without dropping local rows",async()=>{const f=fixture();f.change(s=>({...s,rows:[...s.rows,["bfit-fixture-5k-attempt","{}"]]}));const p=await preview(f);assert.equal(p.training.status,"held-for-review");assert.equal(p.counts.legacyAttemptRows,1);held(await review(f,p));assert.equal((await review(f,p,{training:false,nutrition:true})).status,"reviewed-local-only");});
await check("expired review and clock rollback denied",async()=>{for(const ms of [300000,-1]){const f=fixture(),p=await preview(f);f.advance(ms);held(await review(f,p));}});
await check("cancel prevents review and preserves source",async()=>{const f=fixture(),p=await preview(f),before=JSON.stringify(f.source());flags(f.p.cancel());held(await review(f,p));assert.equal(JSON.stringify(f.source()),before);});
await check("parallel review allows at most one local approval",async()=>{const f=fixture(),p=await preview(f),v=await Promise.all([review(f,p),review(f,p)]);assert.equal(v.filter(x=>x.status==="reviewed-local-only").length,1);});
await check("second preview invalidates earlier review",async()=>{const f=fixture(),a=await preview(f),b=await preview(f);held(await review(f,a));assert.equal((await review(f,b)).status,"reviewed-local-only");});
await check("cancellation during async source reread fails closed",async()=>{let enter,release;const waiting=new Promise(r=>enter=r),resume=new Promise(r=>release=r);const f=fixture({read:async n=>{if(n===3){enter();await resume;}}});const p=await preview(f),pending=review(f,p);await waiting;f.p.cancel();release();held(await pending);});
console.log("PASS "+count+" local guest migration preview scenarios; fixture reader and native/safety reviewer doubles, actual Personal/nutrition validation; no IndexedDB or upload");
