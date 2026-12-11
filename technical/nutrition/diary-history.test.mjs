import assert from "node:assert/strict";
import {empty,apply} from "./diary-core.mjs";
import {note,scaleServing} from "./nutrition-core.mjs";
import {history} from "./diary-history.mjs";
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
