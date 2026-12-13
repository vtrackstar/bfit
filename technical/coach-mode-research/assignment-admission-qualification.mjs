// Native entrypoint for organizational selection, recurring review and admission proposals.
import {rosterSelector,rosterConfirmation,rosterTests} from './roster-selector-preview.mjs';
import {facilityAssignmentPreview,facilityTests} from './facility-assignment-preview.mjs';
import {organizationSelectorTests} from './organization-selector-qualification.mjs';
import {recurringRosterPreview,recurringRosterTests} from './recurring-roster-preview.mjs';
import {recurringFacilityPreview,recurringFacilityTests} from './recurring-facility-preview.mjs';
import {assignmentAdmission,assignmentAdmissionTests} from './assignment-admission-preview.mjs';
const deps={rosterSelector,rosterConfirmation,facilityAssignmentPreview,recurringRosterPreview,recurringFacilityPreview,assignmentAdmission};
const tests=[...rosterTests(),...facilityTests(deps),...organizationSelectorTests(deps),...recurringRosterTests(deps),...recurringFacilityTests(deps),...assignmentAdmissionTests(deps)];
for(const t of tests)console.log((t.pass?'PASS ':'FAIL ')+t.name);
console.log(tests.filter(t=>t.pass).length+'/'+tests.length);
if(tests.some(t=>!t.pass))process.exitCode=1;
