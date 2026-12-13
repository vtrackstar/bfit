// Native research qualification entrypoint; no writes or real athlete information.
import {weekdayDocumentReview,weekdayDocumentTests} from "./weekday-document-review.mjs";
import {documentDetailReview,documentDetailTests} from "./document-detail-review.mjs";
import {documentDecisionReview,documentDecisionTests} from "./document-decision-review.mjs";
import {typedDose,selectedStrengthLine,typedPlanTable,typedPlanMerge,typedDoseTests} from "./typed-plan-interchange.mjs";
import {documentTypedDraft,documentTypedTests} from "./document-typed-draft.mjs";
import {relativeLoadPreview,relativeLoadTests} from "./relative-load-preview.mjs";
import {documentRelativeDraft,documentRelativeTests} from "./document-relative-draft.mjs";
import {coachBlockDose,coachBlockProjection,coachBlockTests} from "./coach-block-preview.mjs";
import {coachProgram,coachProgramMerge,coachProgramTests} from "./coach-program-interchange.mjs";
import {documentGroupDraft,documentGroupTests} from "./document-group-draft.mjs";
import {coachBlockRevision,coachBlockRevisionTests} from "./coach-block-revision.mjs";
import {groupedDose,groupedSourceLine,groupedProjection,groupedPlan,groupedMerge,groupedTests} from "./grouped-plan-interchange.mjs";
import {roundtripMerge,roundtripTests} from "./roundtrip-merge-preview.mjs";
const deps={weekdayDocumentReview,documentDetailReview,documentDecisionReview,typedDose,selectedStrengthLine,typedPlanTable,typedPlanMerge,documentTypedDraft,relativeLoadPreview,documentRelativeDraft,coachBlockDose,coachBlockProjection,coachProgram,coachProgramMerge,documentGroupDraft,coachBlockRevision,groupedDose,groupedSourceLine,groupedProjection,groupedPlan,groupedMerge,roundtripMerge};
const checks=[...weekdayDocumentTests(),...documentDetailTests(weekdayDocumentReview),...documentDecisionTests(deps),...documentTypedTests(deps),...relativeLoadTests(),...documentRelativeTests(deps),...coachBlockTests(relativeLoadPreview),...coachProgramTests(deps),...documentGroupTests(deps),...coachBlockRevisionTests(deps),...groupedTests(roundtripMerge,typedDose),...roundtripTests(),...typedDoseTests(roundtripMerge)];
for(const t of checks)console.log((t.pass?"PASS ":"FAIL ")+t.name);
console.log(checks.filter(t=>t.pass).length+"/"+checks.length);
if(checks.some(t=>!t.pass))process.exitCode=1;
