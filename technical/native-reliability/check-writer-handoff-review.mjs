import assert from "node:assert/strict";
import {routes,reviewHandoff} from "./writer-handoff-review.mjs";
const c={commit:"a".repeat(40),artifact:"b".repeat(64),authority:"bfit-local-public-authority-v1",legacyBaseline:"c".repeat(64)};
const base={commit:c.commit,artifact:c.artifact,baseline:c.legacyBaseline,verified:true};
const e={routes:routes.map(route=>({route,commit:c.commit,artifact:c.artifact,authority:c.authority,mode:"canonical-only",verified:true})),oldTab:{...base,mode:"no-independent-writes"},offlineCache:{...base,mode:"legacy-writer-excluded"},migration:{...base,mode:"history-and-holds-preserved"},rollback:{...base,mode:"same-authority-or-readonly"}};
const check=x=>{const r=reviewHandoff(c,x);assert.equal(r.status,"blocked");assert.equal(r.writeAuthorized,false)};
assert.equal(reviewHandoff(c,e).status,"ready-for-owner-review");
assert.equal(reviewHandoff(c,e).writeAuthorized,false);
for(const key of ["oldTab","offlineCache","migration","rollback"]){
 for(const patch of [{verified:false},{artifact:"d".repeat(64)},{baseline:"d".repeat(64)},{mode:"unknown"}])check({...e,[key]:{...e[key],...patch}});
}
for(let i=0;i<routes.length;i++){check({...e,routes:e.routes.filter((_,j)=>i!==j)});check({...e,routes:e.routes.map((r,j)=>i===j?{...r,mode:"legacy-writer"}:r)});}
check({...e,routes:[e.routes[0],e.routes[0],...e.routes.slice(2)]});
console.log(JSON.stringify({scope:"synthetic handoff evidence review",releaseAdmission:false}));
