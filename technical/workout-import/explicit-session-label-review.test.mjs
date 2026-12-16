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
const xlsxHeld=normalizeBrowserXlsxSheet(xlsx);
assert.equal(xlsxHeld.disposition,"HOLD");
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
const docxHeld=normalizeBrowserDocxReviewBlocks(docx);
assert.equal(docxHeld.disposition,"HOLD");
const docxMapped=normalizeBrowserDocxReviewBlocks(docx,{defaultSessionLabel:"Wednesday"});
assert.equal(docxMapped.disposition,"REVIEW_REQUIRED");
const docxDraft=assembleDocxReviewDraft(docxMapped,{defaultSessionLabel:"Wednesday"});
assert.equal(docxDraft.status,"REVIEW_REQUIRED");
assert.equal(docxDraft.draft.sessions[0].sourceSessionLabel,"Wednesday");
assert.equal(docxDraft.draft.sessions[0].movements[0].exercise,"Goblet squat");

console.log(JSON.stringify({xlsx:"pass",docx:"pass",explicitSessionBoundary:"pass",authority:"none"}));
