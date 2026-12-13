// Native entrypoint for the full pure Live Practice regression, not database qualification.
import {practiceHeatPreview,practiceHeatTests} from './practice-heat-preview.mjs';
import {fieldAttemptPreview,fieldAttemptTests} from './field-attempt-preview.mjs';
import {practiceQueuePreview,practiceQueueTests} from './practice-queue-preview.mjs';
import {practicePilotTests} from './practice-pilot-qualification.mjs';
import {technicalPracticeTests} from './technical-practice-qualification.mjs';
import {livePracticeSession,livePracticeSessionTests} from './live-practice-session.mjs';
import {practiceFlow,practiceFlowTests} from './practice-flow-preview.mjs';
import {teamPracticeOverview,teamPracticeOverviewTests} from './team-practice-overview.mjs';
import {stationPracticeResponse,stationPracticeTests} from './station-practice-response.mjs';
import {recordAndNext,recordAndNextTests} from './record-and-next-preview.mjs';
const deps={practiceHeatPreview,fieldAttemptPreview,practiceQueuePreview,livePracticeSession,practiceFlow,teamPracticeOverview,stationPracticeResponse,recordAndNext};
const tests=[...practiceHeatTests(),...fieldAttemptTests(),...practiceQueueTests(),...practicePilotTests(deps),...technicalPracticeTests(deps),...livePracticeSessionTests(deps),...practiceFlowTests(),...teamPracticeOverviewTests(deps),...stationPracticeTests(deps),...recordAndNextTests(deps)];
for(const t of tests)console.log((t.pass?'PASS ':'FAIL ')+t.name);
console.log(tests.filter(t=>t.pass).length+'/'+tests.length);
if(tests.some(t=>!t.pass))process.exitCode=1;
