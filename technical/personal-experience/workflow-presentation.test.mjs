import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {presentWorkouts,presentImport,presentRunner,presentNutritionDiary} from "./workflow-presentation.mjs";
const files=[["programs",presentWorkouts],["import",presentImport]];
for(const [name,transform] of files){
 const before=readFileSync(".github/bfit-private-app/"+name+".html","utf8"),after=transform(before);
 const extract=(s,re)=>[...s.matchAll(re)].map(m=>m[1]);
 for(const re of [/\bid="([^"]+)"/g,/\bname="([^"]+)"/g,/<script[^>]*src="([^"]+)"/g]){
   const original=extract(before,re),changed=extract(after,re);assert(original.every(x=>changed.includes(x)),name+" preserved hooks");
   assert.equal(new Set(extract(after,/\bid="([^"]+)"/g)).size,extract(after,/\bid="([^"]+)"/g).length);
 }
 for(const target of extract(before,/\bhref="([^"]+)"/g))assert(after.includes('href="'+target+'"'));
 assert.throws(()=>transform(after));
 if(name==="programs"){for(const target of ["library","create-workout","quick-timer","history"])assert(after.includes('href="#'+target+'"'));}
 else{assert(after.includes('<details class="panel bfit-import-help"'));assert(after.includes("Nothing is saved to your workout library until you confirm."));assert(after.includes("Up to 500 sessions"));assert(after.includes("VBA macros are not run."));}
}
console.log("Workflow presentation source preservation checks passed");

const runner=readFileSync(".github/bfit-private-app/programs.mjs","utf8"),updated=presentRunner(runner);
assert.throws(()=>presentRunner(updated));
assert(updated.includes('extras.append(effortLabel)')&&updated.includes('extras.append(notesLabel)'));
assert(updated.includes('skipDetails.append(skip)'));
for(const anchor of ['actual.effort=effort.value.trim()||null;actual.notes=notes.value.trim()||null;','await recordPersonalEngineResult(run,actual,{recordedAt:now()})','await skipPersonalEngineWorkItem(run,reason,{recordedAt:now()})','if(!input.value.trim()||!Number.isFinite(Number(input.value))||Number(input.value)<0)','panel.append(save);','reasonLabel.append(reason);panel.append(reasonLabel);']){
 assert(runner.includes(anchor)&&updated.includes(anchor),"preserved "+anchor);
}
console.log("Active runner presentation preservation checks passed");

const diary=readFileSync("technical/nutrition/diary-preview.html","utf8"),presented=presentNutritionDiary(diary);
const ids=s=>[...s.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
assert(ids(diary).every(id=>ids(presented).includes(id)));
assert.equal(new Set(ids(presented)).size,ids(presented).length);
assert.throws(()=>presentNutritionDiary(presented));
for(const anchor of ['<form id="log-form">','id="draft-navigation"','id="confirm-day"','id="daily-total"','id="save-entry"','id="undo-remove"','id="food-history-section"','src="./diary-preview.mjs"'])assert(presented.includes(anchor));
console.log("Diary presentation source preservation checks passed");
