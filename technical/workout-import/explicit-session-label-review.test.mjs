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
const xlsxMissingExercise=JSON.parse(JSON.stringify(xlsx));xlsxMissingExercise.rows[1].cells[0].value="";
const xlsxMissingExerciseNormalized=normalizeBrowserXlsxSheet(xlsxMissingExercise);
assert.equal(xlsxMissingExerciseNormalized.disposition,"REVIEW_REQUIRED");
const xlsxMissingExerciseDraft=assembleXlsxReviewDraft(xlsxMissingExerciseNormalized);
if(xlsxMissingExerciseDraft.draft.unassignedRows[0].item.dayType!=="incomplete")throw new Error(JSON.stringify({normalized:xlsxMissingExerciseNormalized.rows[0],unassigned:xlsxMissingExerciseDraft.draft.unassignedRows[0]}));
assert.equal(xlsxMissingExerciseDraft.draft.unassignedRows[0].item.reviewIssues[0].code,"MISSING_EXERCISE");
const xlsxCorrectedExercise=assembleXlsxReviewDraft(xlsxMissingExerciseNormalized,{exerciseBySourceRow:{"2":"Goblet squat"},sessionBySourceRow:{"2":"Full Body A"}});
assert.equal(xlsxCorrectedExercise.draft.sessions[0].movements[0].exercise,"Goblet squat");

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
const missingExerciseSideBySide=JSON.parse(JSON.stringify(sideBySide));missingExerciseSideBySide.rows[2].cells.find(cell=>cell.address==="D3").value="";
const missingExerciseNormalized=normalizeBrowserXlsxSheet(missingExerciseSideBySide);
assert.equal(missingExerciseNormalized.disposition,"REVIEW_REQUIRED");
const missingExerciseDraft=assembleXlsxReviewDraft(missingExerciseNormalized);
assert.equal(missingExerciseDraft.status,"REVIEW_REQUIRED");
if(missingExerciseDraft.draft.sessions[0].dayType!=="incomplete")throw new Error(JSON.stringify({normalized:missingExerciseNormalized.rows,draft:missingExerciseDraft.draft.sessions}));
assert.equal(missingExerciseDraft.draft.sessions[0].movements.length,0);
const correctedExerciseDraft=assembleXlsxReviewDraft(missingExerciseNormalized,{exerciseBySourceRow:{"2":"Goblet squat"}});
assert.equal(correctedExerciseDraft.status,"REVIEW_REQUIRED");
assert.equal(correctedExerciseDraft.draft.sessions[0].movements[0].exercise,"Goblet squat");
assert.ok(!correctedExerciseDraft.draft.sessions[0].sourceRows[0].reviewIssues.some(issue=>issue.code==="MISSING_EXERCISE"));
assert.ok(correctedExerciseDraft.draft.sessions[0].sourceRows[0].reviewIssues.some(issue=>issue.code==="UNMAPPED_SOURCE_CELL_REQUIRES_REVIEW"));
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
const docxMissingExercise=JSON.parse(JSON.stringify(docx));docxMissingExercise.blocks[0].table.rows[1].cells[0].text="";
const docxMissingExerciseNormalized=normalizeBrowserDocxReviewBlocks(docxMissingExercise);
assert.equal(docxMissingExerciseNormalized.disposition,"REVIEW_REQUIRED");
const docxMissingExerciseDraft=assembleDocxReviewDraft(docxMissingExerciseNormalized,{defaultSessionLabel:"Wednesday"});
assert.equal(docxMissingExerciseDraft.draft.sessions[0].sourceRows[0].dayType,"incomplete");
assert.equal(docxMissingExerciseDraft.draft.sessions[0].sourceRows[0].reviewIssues[0].code,"MISSING_EXERCISE");
const docxCorrectedExercise=assembleDocxReviewDraft(docxMissingExerciseNormalized,{defaultSessionLabel:"Wednesday",exerciseBySourceRow:{"2":"Goblet squat"}});
assert.equal(docxCorrectedExercise.draft.sessions[0].movements[0].exercise,"Goblet squat");

// Real-program DOCX fixtures transcribed from the user's M.C. and L.P. training documents.
const docxCell=text=>({text,paragraphs:[],gridSpan:1,verticalMerge:null,hasNestedTable:false});
const mcDocument={sourceKind:"docx",blocks:[
 {kind:"paragraph",order:0,paragraph:{index:0,text:"GPP - Phase I",style:"Heading 1"}},
 {kind:"table",order:1,table:{rows:[
  {cells:["D","Monday","Tuesday","Thursday","Friday","Wednesday/Saturday"].map(docxCell)},
  {cells:["W","Warm up / static and dynamic mobility / isometrics / core / jump rope / jump drills", "Warm up / static and dynamic mobility / isometrics / core / jump rope / jump drills / strength", "Warm up / mobility / reactive jumps", "Warm up / strength", "Warm up / hip mobility"].map(docxCell)},
  {cells:["","Explosive Plyo Circuit - 2x Ascending Plyo Ladder", "Barbell Deadlift from Elevated Platform 3x6 @ 80% / Barbell Split Squat 3x6 per leg", "Multi-directional Single Leg Pogos 10 meters", "Single arm Dumbbell power snatch 6x2 per arm @ 60lb", "Hip Mobility - Fire Hydrant Lifts 3x10 per leg"].map(docxCell)}
 ]}}
]};
const mcNormalized=normalizeBrowserDocxReviewBlocks(mcDocument);
const mcDraft=assembleDocxReviewDraft(mcNormalized);
assert.equal(mcNormalized.disposition,"REVIEW_REQUIRED");
assert.equal(mcDraft.status,"REVIEW_REQUIRED");
assert.equal(mcDraft.draft.sessions.length,0);
assert.equal(mcDraft.draft.unassignedRows.length,10);
assert.ok(mcDraft.draft.sourceNotes.some(note=>note.text==="GPP - Phase I"));
assert.ok(mcDraft.draft.unassignedRows.some(row=>row.item.source.some(cell=>cell.raw.includes("3x6 @ 80%"))));
assert.ok(mcDraft.draft.unassignedRows.every(row=>row.item.reviewIssues.some(issue=>issue.code==="MANUAL_COLUMN_MAPPING_REQUIRED")));

const lpDocument={sourceKind:"docx",blocks:[
 {kind:"paragraph",order:0,paragraph:{index:0,text:"Sample workout for college freshman female former athlete",style:"Normal"}},
 {kind:"table",order:1,table:{rows:[
  {cells:["","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"].map(docxCell)},
  {cells:["","AM: Full Body / PM: Running","AM: Running / PM: Upper Body","AM: Running / PM: Active Recovery","AM: Cardio / PM: Active Recovery","AM: Legs / PM: Active Recovery","AM: Full Body / PM: Running","AM: Long Run / PM: Active Recovery"].map(docxCell)},
  {cells:["Week 1","AM: Landmine Squat to Press (4x8) / Dumbbell Bent Over Row (3x8 per arm) / Dumbbell Reverse Lunges (3x5 per leg)","AM(1): Fartlek intervals / AM(2): Tempo Run","AM: Easy Run / PM: Yoga, Pilates, Swimming, etc","35 seconds work / 15 seconds rest / 3 sets per station / 2 laps","Heavy Sumo Squats (5x5) / Single Leg RDL (3x8 per leg)","Dumbbell Clean (6x3 per arm) / Dumbbell Upright Row (3x10)","AM: Long Run / PM: Active Recovery"].map(docxCell)}
 ]}}
]};
const lpNormalized=normalizeBrowserDocxReviewBlocks(lpDocument);
const lpDraft=assembleDocxReviewDraft(lpNormalized);
assert.equal(lpNormalized.disposition,"REVIEW_REQUIRED");
assert.equal(lpDraft.status,"REVIEW_REQUIRED");
assert.equal(lpDraft.draft.sessions.length,0);
assert.equal(lpDraft.draft.unassignedRows.length,14);
assert.ok(lpDraft.draft.sourceNotes.some(note=>note.text.includes("Sample workout for college freshman")));
assert.ok(lpDraft.draft.unassignedRows.some(row=>row.item.source.some(cell=>cell.raw.includes("Fartlek"))));
assert.ok(lpDraft.draft.unassignedRows.some(row=>row.item.source.some(cell=>cell.raw.includes("5x5"))));
assert.ok(lpDraft.draft.unassignedRows.every(row=>row.item.reviewIssues.some(issue=>issue.code==="MANUAL_COLUMN_MAPPING_REQUIRED")));

console.log(JSON.stringify({xlsx:"pass",docx:"pass",sideBySideXlsx:"pass",explicitSessionBoundary:"pass",realMCWideTable:"reviewable-unassigned",realLPWeeklyGrid:"reviewable-unassigned",authority:"none"}));
