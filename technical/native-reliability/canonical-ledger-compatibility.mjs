// Verify exact free/paid canonical safety source compatibility; no production replacement.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {createRequire} from "node:module";
import {resolve} from "node:path";
const [freeRoot,paidRoot]=process.argv.slice(2).map(x=>resolve(x));
const path="shared/safety-ledger.js";
const git=(root,...args)=>execFileSync("git",args,{cwd:root,encoding:"utf8"}).trim();
assert.equal(git(freeRoot,"rev-parse","HEAD"),"1e16e1543b690aa3860de78db666091b116d0ca7");
assert.equal(git(paidRoot,"rev-parse","HEAD"),"d7a55643a0b75eaac5685b8ae6ece1a5fbcaed63");
assert.equal(git(freeRoot,"hash-object",path),"c248702c351b7c883d5daea35eed4e2417f894e4");
assert.equal(git(paidRoot,"hash-object",path),"d057eff304eadd830d0c6828a9632b778447e73f");
const require=createRequire(import.meta.url),F=require(resolve(freeRoot,path)),P=require(resolve(paidRoot,path));
const makeStorage=()=>{const m=new Map();return {get length(){return m.size},key:i=>[...m.keys()][i]??null,getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)}};
let groups=0,counter=0;const check=(value,name)=>{assert(value,name);groups++};
const day1="2026-12-07",day2="2026-12-08";
const make=(L,s,day=day1)=>L.createStore(s,{makeId:()=>"synthetic-hold-"+String(++counter).padStart(10,"0"),today:()=>day});
const comparable=q=>({ok:q.ok,blocked:q.blocked,active:q.active??null});
check(F.SOURCES.every(s=>P.SOURCES.includes(s)),"all previous source identities retained");
check(P.SOURCES.length===F.SOURCES.length+3,"three added source identities");
for(const source of F.SOURCES)for(const scope of ["local","broad"]){
 const s=makeStorage(),free=make(F,s),paid=make(P,s);
 const reported=free.report(source,scope);check(reported.ok,"old report saved");
 for(const reader of F.SOURCES){
  check(JSON.stringify(comparable(free.inspect(reader)))===JSON.stringify(comparable(paid.inspect(reader))),"identical existing hold visibility "+source+"/"+scope+"/"+reader);
 }
 check(paid.inspect(source).history.includes(reported.hold.id),"new history contains old hold");
 check(!paid.resolve(source,reported.hold.id,{advice:true,safeNow:true}).ok,"same day prohibited");
 const later=make(P,s,day2);check(!later.resolve(source,reported.hold.id,{advice:true,safeNow:false}).ok,"explicit safety confirmation");
 check(!later.resolve(F.SOURCES.find(x=>x!==source),reported.hold.id,{advice:true,safeNow:true}).ok,"return only originating source");
 check(later.resolve(source,reported.hold.id,{advice:true,safeNow:true}).ok,"valid native originating return");
 for(const reader of F.SOURCES)check(JSON.stringify(comparable(make(F,s,day2).inspect(reader)))===JSON.stringify(comparable(later.inspect(reader))),"identical existing return visibility");
 check(later.inspect(source).history.includes(reported.hold.id)&&!later.inspect(source).blocked,"history retained after return");
}
for(const source of ["paid-hypertrophy","paid-body-recomposition","paid-tracker-preview"]){
 for(const scope of ["local","broad"]){
  const s=makeStorage(),p=make(P,s),f=make(F,s);
  const h=p.report(source,scope);check(h.ok,"paid hold recorded");
  check(p.inspect(source).blocked,"own paid hold blocks");
  check(F.SOURCES.every(k=>{const q=f.inspect(k);return !q.ok&&q.blocked;}),"old reader fails closed on new source, no silent clearing");
  check(F.SOURCES.every(k=>p.inspect(k).blocked===(scope==="broad")),"paid scope on existing sources");
  if(source!=="paid-tracker-preview"){
   const related=source==="paid-hypertrophy"?"paid-body-recomposition":"paid-hypertrophy";
   check(p.inspect(related).blocked,"related paid program sees hold");
   check(!make(P,s,day2).resolve(related,h.hold.id,{advice:true,safeNow:true}).ok,"related program cannot clear originating hold");
  }
  check(make(P,s,day2).resolve(source,h.hold.id,{advice:true,safeNow:true}).ok,"paid origin return");
  check(!make(P,s,day2).inspect(source).blocked,"return removes active hold only");
 }
}
console.log(JSON.stringify({groups,releaseAdmission:false,scope:"exact ledger compatibility; no live source replacement or common storage migration"}));
