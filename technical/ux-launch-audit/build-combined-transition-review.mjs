// Reuse the existing combined account/offline builder; patch only its output shell
// BEFORE the sealed offline cohort is generated. Disposable CI only; never deploy.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
assert.equal(process.env.CI,'true');
const path='technical/combined-qualification/build-combined-mobile-release2.mjs';
const original=readFileSync(path,'utf8'),digest=b=>createHash('sha256').update(b).digest('hex');
const anchor='replace(shellPath,shell);';
assert.equal(original.split(anchor).length,2);
const changes=[
 ['if(busy||!known.checked)return;','if(busy||!known.checked)return;let admissionAttempted=false;'],
 ['await admitFreshFixture(indexedDB,{confirmed:true,existingRecordsDeclaration:"no-known-previous-bfit-training",initialRows:seed});','admissionAttempted=true;await admitFreshFixture(indexedDB,{confirmed:true,existingRecordsDeclaration:"no-known-previous-bfit-training",initialRows:seed});'],
 ['finally{busy=false;if(!lean||epoch===viewEpoch)await refresh();}','finally{busy=false;if(!lean||epoch===viewEpoch||admissionAttempted)await refresh();}']
];
const overlay='for(const [a,b] of '+JSON.stringify(changes)+')shell=once(shell,a,b);\n'+anchor;
try{
 writeFileSync(path,original.replace(anchor,overlay));
 execFileSync(process.execPath,[path],{stdio:'inherit'});
}finally{writeFileSync(path,original);}
assert.equal(readFileSync(path,'utf8'),original);
const r=JSON.parse(readFileSync('combined-mobile-candidate/review.json'));
assert.equal(r.sourceSeal,'b2a083d0b52b1794d534d1e40021d163b26bf464d6e8736e0f13c435d20fa564');
assert.equal(r.releaseAdmission,false);assert.equal(r.deploy,false);assert.equal(r.offlineTrainingAuthorized,false);
const shell=readFileSync('combined-mobile-candidate/candidate/app/shell.mjs','utf8');
for(const [a,b] of changes)assert(shell.includes(b));
const cohortShell=r.cohort.entries.find(e=>e.path==='app/shell.mjs');assert(cohortShell);assert.equal(cohortShell.sha256,digest(shell));
console.log('BFIT_COMBINED_TRANSITION_REVIEW_BUILD_PASS '+JSON.stringify({source:r.sourceSeal,candidate:r.candidateSeal,cohortShell:cohortShell.sha256,sourceBuilderRestored:true,releaseAdmission:false,deploy:false}));
