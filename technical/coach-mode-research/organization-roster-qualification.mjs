// Native entrypoint for the fictional organizational selection research.
import {rosterSelector,rosterConfirmation,rosterTests} from './roster-selector-preview.mjs';
import {facilityAssignmentPreview,facilityTests} from './facility-assignment-preview.mjs';
import {organizationSelectorTests} from './organization-selector-qualification.mjs';
const deps={rosterSelector,rosterConfirmation,facilityAssignmentPreview};
const tests=[...rosterTests(),...facilityTests(deps),...organizationSelectorTests(deps)];
for(const t of tests)console.log((t.pass?'PASS ':'FAIL ')+t.name);
console.log(tests.filter(t=>t.pass).length+'/'+tests.length);
if(tests.some(t=>!t.pass))process.exitCode=1;
