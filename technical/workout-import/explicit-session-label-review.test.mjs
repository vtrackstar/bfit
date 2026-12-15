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

const makeCell=(address,column,value,rawType="inlineStr",formula=null)=>({address,column,value,rawType,formula});
const sideBySide={
 name:"Two sessions side by side",hidden:false,hiddenColumns:[],mergedRanges:[],
 rows:[
  {row:1,hidden:false,cells:[makeCell("B1",2,"Monday AM"),makeCell("H1",8,"Monday PM")]},
  {row:2,hidden:false,cells:[
   makeCell("B2",2,"Day"),makeCell("C2",3,"Session"),makeCell("D2",4,"Exercise"),makeCell("E2",5,"Sets"),makeCell("F2",6,"Reps"),
   makeCell("H2",8,"Day"),makeCell("I2",9,"Session"),makeCell("J2",10,"Exercise"),makeCell("K2",11,"Sets"),makeCell("L2",12,"Reps")
  ]},
  {row:3,hidden:false,cells:[
   makeCell("A3",1,"A1"),makeCell("B3",2,"Monday"),makeCell("C3",3,"AM"),makeCell("D3",4,"Back squat"),makeCell("E3",5,"3","n"),makeCell("F3",6,"5","n"),
   makeCell("G3",7,"A2"),makeCell("H3",8,"Monday"),makeCell("I3",9,"PM"),makeCell("J3",10,"Bench press"),makeCell("K3",11,"3","n"),makeCell("L3",12,"5","n")
  ]}
 ]
};
const sideBySideNormalized=normalizeBrowserXlsxSheet(sideBySide);
assert.equal(sideBySideNormalized.disposition,"REVIEW_REQUIRED");
assert.equal(sideBySideNormalized.rows.length,2);
assert.equal(sideBySideNormalized.rows[0].fields.session,"Monday AM");
assert.equal(sideBySideNormalized.rows[1].fields.session,"Monday PM");
assert.equal(sideBySideNormalized.rows[0].fields.group,"A1");
assert.equal(sideBySideNormalized.rows[1].fields.group,"A2");
const sideBySideDraft=assembleXlsxReviewDraft(sideBySideNormalized);
assert.equal(sideBySideDraft.status,"REVIEW_REQUIRED");
assert.equal(sideBySideDraft.draft.sessions.length,2);
assert.equal(sideBySideDraft.draft.sessions[0].movements[0].exercise,"Back squat");
assert.equal(sideBySideDraft.draft.sessions[1].movements[0].exercise,"Bench press");
assert.deepEqual(sideBySideDraft.draft.sourceNotes.map(note=>note.text),["Monday AM","Monday PM"]);
const combinedTitleSideBySide=JSON.parse(JSON.stringify(sideBySide));combinedTitleSideBySide.rows[0].cells[0].value="Monday";combinedTitleSideBySide.rows[0].cells[1].value="Monday";
const combinedTitleNormalized=normalizeBrowserXlsxSheet(combinedTitleSideBySide);
assert.equal(combinedTitleNormalized.rows[0].fields.session,"Monday AM");
assert.equal(combinedTitleNormalized.rows[1].fields.session,"Monday PM");
const hiddenSideBySide=JSON.parse(JSON.stringify(sideBySide));hiddenSideBySide.rows[2].hidden=true;
assert.equal(normalizeBrowserXlsxSheet(hiddenSideBySide).disposition,"HOLD");
const hiddenColumnSideBySide=JSON.parse(JSON.stringify(sideBySide));hiddenColumnSideBySide.hiddenColumns=[{min:7,max:7}];
assert.equal(normalizeBrowserXlsxSheet(hiddenColumnSideBySide).disposition,"HOLD");
const mergedSideBySide=JSON.parse(JSON.stringify(sideBySide));mergedSideBySide.mergedRanges=["D2:E2"];
assert.equal(normalizeBrowserXlsxSheet(mergedSideBySide).disposition,"HOLD");
const formulaSideBySide=JSON.parse(JSON.stringify(sideBySide));formulaSideBySide.rows[2].cells.find(cell=>cell.address==="E3").formula="SUM(E4:E6)";formulaSideBySide.rows[2].cells.find(cell=>cell.address==="E3").value=null;
const formulaNormalized=normalizeBrowserXlsxSheet(formulaSideBySide);
assert.equal(formulaNormalized.disposition,"REVIEW_REQUIRED");
assert.ok(formulaNormalized.rows.some(row=>row.issues?.some(issue=>issue.code==="FORMULA_OR_ERROR_REQUIRES_REVIEW")));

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

console.log(JSON.stringify({xlsx:"pass",docx:"pass",sideBySideXlsx:"pass",explicitSessionBoundary:"pass",authority:"none"}));
