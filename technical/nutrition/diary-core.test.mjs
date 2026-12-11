import * as api from './diary-core.mjs';
import {scaleServing,recipe,note,summarize} from './nutrition-core.mjs';
function testDiary(api,scaleServing,recipe,note,summarize){
 const {empty,apply,day,normalize}=api;
 let n=0;const check=(x,l)=>{if(!x)throw Error(l);n++};const throws=(fn,l)=>{let hit=false;try{fn()}catch{hit=true}check(hit,l)};
 const f={id:"fixture-drink",version:"v1",name:"Sample drink",state:"as-sold",source:{kind:"fixture",record:"synthetic",revision:"1"},basis:{unit:"mL",amount:240,label:"240 mL"},nutrients:{kcal:120,protein_g:4,carbs_g:20,fat_g:2}};
 const a=scaleServing(f,120,"mL");check(a.nutrients.kcal===60,"volume");check(a.grams===null,"no inferred grams");throws(()=>scaleServing(f,120,"g"),"mass mismatch");check(a.nutrients.fiber_g===null,"unknown");const b=scaleServing({...f,basis:{unit:"serving",amount:1,label:"1 sample order"}},0.5,"serving");check(b.nutrients.kcal===60,"fractional serving");throws(()=>scaleServing(f,0,"mL"),"zero");
 check(recipe([a,b],2,1).nutrients.kcal===60,"mixed native recipe");check(summarize([{...a,nutrients:{kcal:1}}]).nutrients.kcal.total===60,"recomputed");
 let s=empty();const original=s;const e={id:"a",date:"2026-12-11",meal:"Pre-workout",item:a};
 const run=action=>{s=apply(s,s.revision,action)};
 run({type:"add",entry:e});check(original.entries.length===0,"pure");check(s.revision===1,"revision");check(day(s,e.date).summary===null,"numbers hidden");throws(()=>apply(s,0,{type:"delete",id:"a"}),"stale revision");
 throws(()=>apply(s,s.revision,{type:"add",entry:e}),"duplicate");throws(()=>apply(s,s.revision,{type:"add",entry:{...e,id:"invalid",date:"2026-02-29"}}),"invalid date");throws(()=>apply(s,s.revision,{type:"add",entry:{...e,id:"invalid",meal:"Other"}}),"meal invalid");
 run({type:"add",entry:{...e,id:"b",meal:"Unassigned",item:note("Sample meal","one plate")}});run({type:"show-numbers",value:true});check(day(s,e.date).summary.nutrients.kcal.total===null,"partial day");check(day(s,e.date).summary.nutrients.kcal.knownSubtotal===60,"known subtotal");
 run({type:"save-meal",id:"m",name:"Sample breakfast",entryIds:["a","b"]});run({type:"copy-meal",id:"m",newIds:["c","d"],date:"2026-12-12",meal:"Breakfast"});check(day(s,"2026-12-12").groups[0].entries.length===2,"copy date");check(day(s,e.date).groups.find(g=>g.meal==="Pre-workout").entries.length===1,"preserve source");
 throws(()=>apply(s,s.revision,{type:"copy-meal",id:"m",newIds:["e","a"],date:e.date,meal:"Dinner"}),"collision atomic");
 run({type:"edit",entry:{...e,item:scaleServing(f,240,"mL")}});check(day(s,e.date).summary.nutrients.kcal.knownSubtotal===120,"edit");check(s.savedMeals[0].items[0].nutrients.kcal===60,"saved snapshot");
 run({type:"delete",id:"b"});check(day(s,e.date).summary.nutrients.kcal.total===120,"delete");check(day(s,"2026-12-12").summary.nutrients.kcal.total===null,"other day preserved");
 run({type:"delete-meal",id:"m"});check(s.savedMeals.length===0&&s.entries.length===3,"delete template only");check(normalize(s).revision===s.revision,"normalize");throws(()=>normalize({...s,entries:[...s.entries,s.entries[0]]}),"malformed duplicate");
 const named=recipe([a,b],4,1,"Sample recipe");check(named.name==="Sample recipe","recipe name");throws(()=>recipe([a,b],4,1," "),"blank recipe name");run({type:"add",entry:{id:"r",date:e.date,meal:"Lunch",item:named}});check(normalize(s).entries.find(x=>x.id==="r").item.name==="Sample recipe","recipe name preserved on reload");run({type:"save-meal",id:"rmeal",name:"Recipe meal",entryIds:["r"]});run({type:"copy-meal",id:"rmeal",newIds:["r2"],date:"2026-12-12",meal:"Lunch"});check(s.entries.find(x=>x.id==="r2").item.name==="Sample recipe","recipe name preserved on copy");check(recipe([a,note("Unknown sauce")],2,1,"Incomplete").nutrients.kcal===null,"unknown ingredient propagates");
 return n;
}
console.log(testDiary(api,scaleServing,recipe,note,summarize)+' assertions passed');
