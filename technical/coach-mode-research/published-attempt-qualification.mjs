// Native entrypoint; research-only, no live assignments or results.
import {typedDose} from './typed-plan-interchange.mjs';
import {groupedDose} from './grouped-plan-interchange.mjs';
import {modalityManifest} from './modality-manifest-preview.mjs';
import {multimodalManifest} from './multimodal-ledger-preview.mjs';
import {sidedManifest} from './sided-execution-preview.mjs';
import {publishedAttemptTests} from './published-attempt-preview.mjs';
const checks=publishedAttemptTests({typedDose,groupedDose,modalityManifest,multimodalManifest,sidedManifest});
for(const t of checks)console.log((t.pass?'PASS ':'FAIL ')+t.name);
console.log(checks.filter(t=>t.pass).length+'/'+checks.length);
if(checks.some(t=>!t.pass))process.exitCode=1;
