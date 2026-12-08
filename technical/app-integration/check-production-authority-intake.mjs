import assert from "node:assert/strict";
import {proposedBoundary as p,reviewProposedBoundary as review,matchesProposedPage as match} from "./production-authority-intake.mjs";
let checks=0;
const ck=(v,m)=>{assert(v,m);checks++;};
const fields=Object.keys(p);
const r=review({...p});
ck(r.status==="proposal-ready-for-owner-review"&&r.reasons.length===6,"exact proposal still blocked");
for(const k of ["productionWrites","trainingAuthorized","restoreAuthorized","releaseAdmission","deploy","legacyWriterExclusionProven"])ck(r[k]===false,k);
for(const k of fields){for(const value of [undefined,null,"different"]){const q=review({...p,[k]:value});ck(q.status==="blocked"&&!q.releaseAdmission&&!q.trainingAuthorized,k);}}
for(const q of [null,{}, {...p,approved:true},{...p,origin:p.sourceOrigin},{...p,origin:p.rehearsalOrigin}])ck(review(q).status==="blocked","unreviewed input");
for(const pathname of ["/bfit/app/","/bfit/app/app/index.html","/bfit/app/milestones/first-5k/index.html"])ck(match({origin:p.origin,pathname},true),pathname);
for(const pathname of ["/bfit/app","/bfit/app-other/","/bfit/app/../","/bfit/app/./index.html","/bfit/app//index.html","/bfit/app/%2e%2e/","/bfit/app/\\index.html","/bfit/app/?x","/bfit/app/#x","/"])ck(!match({origin:p.origin,pathname},true),pathname);
for(const origin of [p.sourceOrigin,p.rehearsalOrigin,"http://bfit-app.trainwithbfit.workers.dev","https://bfit-app.trainwithbfit.workers.dev.evil.invalid"])ck(!match({origin,pathname:p.basePath},true),origin);
ck(!match({origin:p.origin,pathname:p.basePath},false),"insecure context");
ck(Object.isFrozen(p),"proposal frozen");
console.log(JSON.stringify({checks,scope:"review-only proposal and path validation; no actual hostname existence, security or authority admission proven",releaseAdmission:false}));
