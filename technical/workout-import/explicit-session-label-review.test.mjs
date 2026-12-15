import assert from "node:assert/strict";
import { normalizeBrowserXlsxSheet } from "./browser-xlsx-review-bridge.mjs";
import { normalizeBrowserDocxReviewBlocks } from "./browser-docx-review-bridge.mjs";
import { assembleXlsxReviewDraft } from "./assemble-xlsx-review-draft.mjs";
import { assembleDocxReviewDraft } from "./assemble-docx-review-draft.mjs";

const xlsx={name:"Strength",hidden:false,rows:[
 {row:1,hidden:false,cells:[
  {address:"A1",column:1,value:"Exercise",rawType:"inlineStr",formula:null},
  {address:"B1",column:2,value:"Sets",rawType:"inlineStr",formula:null},
  {address:"C1",column:3,value:"Reps",rawType:"inlineStr",formula:null}
 ]},
 {row:2,hidden:false,cells:[
  {address:"A2",column:1,value:"Back squat",rawType:"inlineStr",formula:null},
  {address:"B2",column:2,value:"3",rawType:"n",formula:null},
  {address:"C2",column:3,value:"5",rawType:"n",formula:null}
 ]}
],hiddenColumns:[],mergedRanges:[]};
const xlsxUnassigned=normalizeBrowserXlsxSheet(xlsx);
assert.equal(xlsxUnassigned.disposition,"REVIEW_REQUIRED");
const xlsxUnassignedDraft=assembleXlsxReviewDraft(xlsxUnassigned);
assert.equal(xlsxUnassignedDraft.status,"REVIEW_REQUIRED");
assert.equal(xlsxUnassignedDraft.draft.sessions.length,0);
assert.equal(xlsxUnassignedDraft.draft.unassignedRows.length,1);
assert.equal(xlsxUnassignedDraft.draft.requiresSessionBoundaryReview,true);
const xlsxRowAssigned=assembleXlsxReviewDraft(xlsxUnassigned,{sessionBySourceRow:{"2":"Full Body A"}});
assert.equal(xlsxRowAssigned.status,"REVIEW_REQUIRED");
assert.equal(xlsxRowAssigned.draft.sessions[0].sourceSessionLabel,"Full Body A");
const xlsxMapped=normalizeBrowserXlsxSheet(xlsx,{defaultSessionLabel:"Full Body A"});
assert.equal(xlsxMapped.disposition,"REVIEW_REQUIRED");
const xlsxDraft=assembleXlsxReviewDraft(xlsxMapped,{defaultSessionLabel:"Full Body A"});
assert.equal(xlsxDraft.status,"REVIEW_REQUIRED");
assert.equal(xlsxDraft.draft.sessions[0].sourceSessionLabel,"Full Body A");
assert.equal(xlsxDraft.draft.sessions[0].movements[0].exercise,"Back squat");

const docx={sourceKind:"docx",blocks:[{kind:"table",order:0,table:{rows:[
 {cells:[{text:"Exercise"},{text:"Sets"},{text:"Reps"}]},
 {cells:[{text:"Goblet squat"},{text:"3"},{text:"10"}]}
]}}]};
const docxUnassigned=normalizeBrowserDocxReviewBlocks(docx);
assert.equal(docxUnassigned.disposition,"REVIEW_REQUIRED");
const docxUnassignedDraft=assembleDocxReviewDraft(docxUnassigned);
assert.equal(docxUnassignedDraft.status,"REVIEW_REQUIRED");
assert.equal(docxUnassignedDraft.draft.sessions.length,0);
assert.equal(docxUnassignedDraft.draft.unassignedRows.length,1);
const docxRowAssigned=assembleDocxReviewDraft(docxUnassigned,{sessionBySourceRow:{"2":"Wednesday"}});
assert.equal(docxRowAssigned.status,"REVIEW_REQUIRED");
assert.equal(docxRowAssigned.draft.sessions[0].sourceSessionLabel,"Wednesday");
const docxMapped=normalizeBrowserDocxReviewBlocks(docx,{defaultSessionLabel:"Wednesday"});
assert.equal(docxMapped.disposition,"REVIEW_REQUIRED");
const docxDraft=assembleDocxReviewDraft(docxMapped,{defaultSessionLabel:"Wednesday"});
assert.equal(docxDraft.status,"REVIEW_REQUIRED");
assert.equal(docxDraft.draft.sessions[0].sourceSessionLabel,"Wednesday");
assert.equal(docxDraft.draft.sessions[0].movements[0].exercise,"Goblet squat");

console.log(JSON.stringify({xlsx:"pass",docx:"pass",explicitSessionBoundary:"pass",authority:"none"}));
