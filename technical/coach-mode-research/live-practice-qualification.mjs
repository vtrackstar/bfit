// Native entrypoint for synthetic Live Practice qualification.
import {practiceHeatPreview,practiceHeatTests} from './practice-heat-preview.mjs';
import {fieldAttemptPreview,fieldAttemptTests} from './field-attempt-preview.mjs';
import {practicePilotTests} from './practice-pilot-qualification.mjs';
const deps={practiceHeatPreview,fieldAttemptPreview};
const checks=[...practiceHeatTests(),...fieldAttemptTests(),...practicePilotTests(deps)];
for(const t of checks)console.log((t.pass?'PASS ':'FAIL ')+t.name);
console.log(checks.filter(t=>t.pass).length+'/'+checks.length);
if(checks.some(t=>!t.pass))process.exitCode=1;
