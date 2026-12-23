import assert from "node:assert/strict";
import {requiredGates,evaluateReleaseFixture,checkPublicManifest} from "./release-boundary.fixture.mjs";
let checks=0;const t=(v,n)=>{assert(v,n);checks++};
const c={commit:"a".repeat(40),artifact:"b".repeat(64),scope:"fictional"};
const rows=requiredGates.map(gate=>({gate,commit:c.commit,artifact:c.artifact,status:"pass",source:"fixture-evidence-"+gate,verified:true}));
t(evaluateReleaseFixture(c,[]).outstanding.length===requiredGates.length,"nothing inferred");
for(const gate of requiredGates){const r=evaluateReleaseFixture(c,rows.filter(x=>x.gate!==gate));t(r.status==="blocked"&&r.outstanding.includes(gate),"missing "+gate);}
t(evaluateReleaseFixture(c,rows).status==="fictional-gates-satisfied"&&!evaluateReleaseFixture(c,rows).releaseAdmission,"never deploys");
for(const p of [{status:"pending"},{status:"fail"},{verified:false},{status:"not-run"}])t(evaluateReleaseFixture(c,[{...rows[0],...p},...rows.slice(1)]).status==="blocked","nonpass");
for(const p of [{commit:"c".repeat(40)},{artifact:"d".repeat(64)},{gate:"unknown"},{source:"not-verified"}])t(evaluateReleaseFixture(c,[{...rows[0],...p},...rows.slice(1)]).status==="blocked","unbound evidence");
t(evaluateReleaseFixture(c,[rows[0],rows[0]]).status==="blocked","duplicate");
t(evaluateReleaseFixture({...c,scope:"production"},rows).status==="blocked","not release authority");
const a=[{path:"index.html",digest:c.artifact,classification:"public-reviewed"},{path:"assets/site.js",digest:"c".repeat(64),classification:"public-reviewed"}];
t(checkPublicManifest(a,a),"exact reviewed public package");
t(!checkPublicManifest(a.slice(0,1),a),"missing file");
t(!checkPublicManifest([...a,{...a[0],path:"other.js"}],a),"unreviewed extra");
t(!checkPublicManifest([{...a[0],digest:"d".repeat(64)},a[1]],a),"changed bytes");
t(!checkPublicManifest([a[0],a[0]],a),"duplicate");
for(const p of ["technical/private.js","app-assembled/index.html","assets/../private.js","assets//site.js",".env","credentials/key.json","assets/snapshot.xlsx","assets/diagnostic.mjs","assets/secret.pem","assets/%2e%2e/file.js","assets\\file.js"]){const x=[{...a[0],path:p}];t(!checkPublicManifest(x,x),"unsafe path");}
const privateEntry=[{...a[0],classification:"private"}];t(!checkPublicManifest(privateEntry,privateEntry),"classification");
console.log(JSON.stringify({checks,scope:"fictional release and public package gate",releaseAdmission:false}));