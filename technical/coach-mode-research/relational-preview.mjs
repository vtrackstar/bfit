// Research only: no formula evaluation, identity authority, or writes. Exact headers required; semantic validation and conflict reconciliation remain deferred.
function relationalPreview(calendar,plan,log){
  const required=[["Date","Session ID"],["Session ID","Exercise ID","Exercise / activity"],["Exercise ID","Set / bout #","Actual dose"]];
  const data=[calendar,plan,log];const issues=[];
  const present=v=>v!==undefined&&v!==null&&v!=="";
  if(data.some((t,i)=>!Array.isArray(t)||!Array.isArray(t[0])||t.length>5001||new Set(t[0]).size!==t[0].length||required[i].some(h=>!t[0].includes(h))))return {disposition:"HOLD",authority:"none",reason:"schema"};
  const rows=t=>t.slice(1).map((r,i)=>({row:i+2,fields:Object.fromEntries(t[0].map((h,j)=>[h,r[j]??null]))})).filter(r=>Object.values(r.fields).some(present));
  const id=v=>typeof v==="string"&&v.trim()?v.trim():null;
  const sessions=new Map(),exercises=new Map(),observations=[],scaffolds={sessions:0,exercises:0,sets:0};
  const add=(table,row,code)=>issues.push({table,row,code});
  for(const r of rows(calendar)){
    const x=r.fields,k=id(x["Session ID"]);
    if(!k||sessions.has(k)){add("calendar",r.row,"MISSING_OR_DUPLICATE_SESSION_ID");continue;}
    const actual=["Actual status","Actual minutes","Sleep hours","Body weight (lb)","Readiness / notes","Session feedback"].some(h=>present(x[h]));
    const prescribed=["Session name (planned)","Primary quality","Intent","Target minutes"].some(h=>present(x[h]));
    sessions.set(k,{row:r.row,fields:x,prescribed,actual,exercises:[]});
  }
  for(const r of rows(plan)){
    const x=r.fields,k=id(x["Exercise ID"]),s=id(x["Session ID"]);
    const actual=["Actual sets / bouts","Actual dose / set details","Actual load","Actual RPE","Actual notes"].some(h=>present(x[h]));
    const meaningful=Object.entries(x).some(([h,v])=>!["Date","Week","Session ID","Exercise ID","Order"].includes(h)&&present(v));
    if(!meaningful){scaffolds.exercises++;continue;}
    if(!k||exercises.has(k)){add("plan",r.row,"MISSING_OR_DUPLICATE_EXERCISE_ID");continue;}
    if(!s||!sessions.has(s)){add("plan",r.row,"ORPHAN_SESSION");continue;}
    if(!present(x["Exercise / activity"])){add("plan",r.row,"MISSING_EXERCISE");continue;}
    const item={row:r.row,fields:x,actual,sets:[]};exercises.set(k,item);sessions.get(s).exercises.push(item);
  }
  const seen=new Set();
  for(const r of rows(log)){
    const x=r.fields,k=id(x["Exercise ID"]),n=x["Set / bout #"];
    if(!Object.entries(x).some(([h,v])=>!["Exercise ID","Set / bout #"].includes(h)&&present(v))){scaffolds.sets++;continue;}
    if(!k||!exercises.has(k)){add("log",r.row,"ORPHAN_EXERCISE");continue;}
    if(!present(n)){add("log",r.row,"MISSING_SET_NUMBER");continue;}
    const key=JSON.stringify([k,String(n)]);if(seen.has(key)){add("log",r.row,"DUPLICATE_SET");continue;}seen.add(key);
    if(!present(x["Actual dose"])){add("log",r.row,"MISSING_ACTUAL_DOSE");continue;}
    if(!present(x["Dose unit"])){add("log",r.row,"MISSING_DOSE_UNIT");continue;}
    const item={row:r.row,fields:x,provenance:"imported-unverified"};observations.push(item);exercises.get(k).sets.push(item);
  }
  const candidates=[];for(const s of sessions.values()){if(!s.prescribed&&!s.actual&&!s.exercises.length){scaffolds.sessions++;continue;}candidates.push(s);}
  return {disposition:issues.length?"HOLD":"REVIEW_REQUIRED",authority:"none",candidates,scaffolds,issues,observations:observations.length};
}
function tests(fn){
  const C=["Date","Session ID","Session name (planned)","Actual status"],P=["Session ID","Exercise ID","Order","Exercise / activity","Actual load"],L=["Exercise ID","Set / bout #","Actual dose","Dose unit"];
  const cases=[
    ["blank scaffold",[C,["2026-01-01","s",null,null]],[P,["s","e",1,null,null]],[L],r=>r.candidates.length===0&&r.scaffolds.sessions===1&&r.scaffolds.exercises===1],
    ["linked zero observation",[C,["2026-01-01","s","Training",null]],[P,["s","e",1,"Jump",null]],[L,["e",1,0,"m"]],r=>r.observations===1&&r.candidates[0].exercises[0].sets[0].fields["Actual dose"]===0&&r.candidates[0].fields["Actual status"]===null],
    ["orphan plan",[C],[P,["s","e",1,"Jump",null]],[L],r=>r.issues.some(i=>i.code==="ORPHAN_SESSION")],
    ["orphan log",[C],[P],[L,["e",1,3,"m"]],r=>r.issues.some(i=>i.code==="ORPHAN_EXERCISE")],
    ["duplicate set",[C,["2026-01-01","s","Training",null]],[P,["s","e",1,"Jump",null]],[L,["e",1,3,"m"],["e","1",4,"m"]],r=>r.observations===1&&r.issues.some(i=>i.code==="DUPLICATE_SET")],
    ["no actual inference",[C,["2026-01-01","s","Training",null]],[P,["s","e",1,"Jump",null]],[L,["e",1,null,null]],r=>r.observations===0&&!r.candidates[0].exercises[0].actual],
    ["missing exercise",[C,["2026-01-01","s","Training",null]],[P,["s","e",1,null,10]],[L],r=>r.issues.some(i=>i.code==="MISSING_EXERCISE")],
    ["missing unit",[C,["2026-01-01","s","Training",null]],[P,["s","e",1,"Jump",null]],[L,["e",1,3,null]],r=>r.issues.some(i=>i.code==="MISSING_DOSE_UNIT")],
    ["multiple sessions same date",[C,["2026-01-01","a","Run",null],["2026-01-01","b","Lift",null]],[P,["a","x",1,"Run",null],["b","y",1,"Lift",null]],[L],r=>r.candidates.length===2&&r.candidates[1].exercises[0].fields["Exercise ID"]==="y"],
    ["schema hold",[["Date"]],[P],[L],r=>r.disposition==="HOLD"&&r.authority==="none"]
  ];return cases.map(([name,c,p,l,check])=>({name,pass:check(fn(c,p,l))}));
}
export {relationalPreview,tests};
if(typeof process!=='undefined'&&process.argv[1]&&new URL(import.meta.url).pathname.endsWith('/'+process.argv[1].split('/').pop())){const r=tests(relationalPreview);console.log(JSON.stringify(r,null,2));if(r.some(t=>!t.pass))process.exitCode=1;}
