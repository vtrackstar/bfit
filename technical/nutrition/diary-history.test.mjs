import assert from "node:assert/strict";
import {empty,apply} from "./diary-core.mjs";
import {note,scaleServing} from "./nutrition-core.mjs";
import {history,periodOverview} from "./diary-history.mjs";
const day="2026-12-11";
let s=empty();
const f={id:"sample",version:"1",name:"Sample food",state:"unknown",source:{kind:"fixture",record:"sample",revision:"1"},basis:{amount:1,unit:"serving",label:"1 serving"},nutrients:{kcal:100,protein_g:5}};
const item=scaleServing(f,1,"serving");
for(const entry of [{id:"a",date:day,meal:"Lunch",item},{id:"b",date:day,meal:"Lunch",item:note("Unknown food")},{id:"c",date:"2026-12-09",meal:"Breakfast",item}]){
 s=apply(s,s.revision,{type:"add",entry});
}
let h=history(s,day,day);
assert.equal(h.rows.length,7);assert.equal(h.start,"2026-12-05");assert.equal(h.daysWithEntries,2);assert.equal(h.rows.at(-1).entryCount,2);assert.equal(h.rows.at(-1).summary,null);
s=apply(s,s.revision,{type:"show-numbers",value:true});h=history(s,day,day);
assert.equal(h.rows.at(-1).summary.nutrients.kcal.total,null);
assert.equal(h.rows.at(-1).summary.nutrients.kcal.knownSubtotal,100);
assert.equal(h.rows.find(r=>r.date==="2026-12-09").summary.nutrients.kcal.total,100);
assert.equal(h.rows.find(r=>r.date==="2026-12-10").summary,null);
assert.throws(()=>history(s,"2026-12-12",day));assert.throws(()=>history(s,day,day,32));assert.throws(()=>history(s,"2026-02-30",day));assert.equal(history(empty(),day,day).daysWithEntries,0);
console.log("13 nutrition history assertions passed");

// Synthetic irregular 120-day diary; validates every returned day, not just totals.
{
 const rows=[],expected=new Map();
 for(let d=0;d<120;d++){
  if(d%7===2||d%11===0)continue;
  const date=new Date(Date.UTC(2026,7,1+d)).toISOString().slice(0,10);
  const e={count:0,kcal:0,missing:0};
  for(let j=0;j<4+d%8;j++){
   const qty=(j%5+1)/4,unknown=(d+j)%29===0;
   rows.push({id:`stress-${d}-${j}`,date,meal:["Breakfast","Lunch","Dinner","Snack"][j%4],item:unknown?note("Unknown"):scaleServing(f,qty,"serving")});
   e.count++;e.kcal+=unknown?0:100*qty;e.missing+=Number(unknown);
  }
  expected.set(date,e);
 }
 const state={...empty(),showNumbers:true,entries:rows};
 assert.equal(rows.length,701);assert.equal(expected.size,93);
 for(let d=0;d<120;d+=30){
  const end=new Date(Date.UTC(2026,7,1+d+29)).toISOString().slice(0,10);
  const report=history(state,end,end,30);
  assert.equal(report.rows.length,30);
  for(const row of report.rows){
   const e=expected.get(row.date);
   if(!e){assert.equal(row.entryCount,0);assert.equal(row.summary,null);continue;}
   assert.equal(row.entryCount,e.count);
   assert.equal(row.summary.nutrients.kcal.knownSubtotal,e.kcal);
   assert.equal(row.summary.nutrients.kcal.total,e.missing?null:e.kcal);
  }
  assert.equal(report.daysWithEntries,report.rows.filter(r=>r.entryCount>0).length);
  assert.ok(history({...state,showNumbers:false},end,end,30).rows.every(r=>r.summary===null));
 }
 console.log("120-day synthetic nutrition history passed");
}

const overview=periodOverview(h);
assert.equal(overview.loggedDays,2);assert.equal(overview.entryCount,3);assert.deepEqual(overview.metrics.kcal,{days:1,average:100});assert.deepEqual(overview.metrics.carbs_g,{days:0,average:null});
assert.equal(periodOverview(history({...s,showNumbers:false},day,day)).metrics,null);
assert.deepEqual(periodOverview(history(empty(),day,day,30)),{days:30,loggedDays:0,confirmedDays:0,entryCount:0,metrics:null,confirmedMetrics:null});
console.log("Period coverage and hidden numeric preference passed");
