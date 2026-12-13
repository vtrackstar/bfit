// Research-only source outline consolidation: reuse exact instructions, not inferred exercises.
// Overlapping suggestions cannot both claim a source line; keep every original line reconstructable.
function outlineRoutineReview(input,approval,deps){
 const hold=reason=>({status:"HOLD",reason,authority:"none",routines:[],draft:null,writeAuthorized:false,assignmentAuthorized:false});
 const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
 const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,80}$/.test(x);
 try{
 if(!exact(input,["source","tenant","library"])||![input.tenant,input.library].every(id))return hold("explicit review scope required");
 const doc=deps.weekdayDocumentReview(input.source);
 if(doc.status!=="REVIEW_REQUIRED")return hold("source held");
 const cells=doc.cells.filter(c=>c.context==="session-outline"),map=new Map(cells.map(c=>[c.row+":"+c.column,c]));
 const suggestions=doc.sharedOutlineBlocks.map((b,i)=>({id:"suggestion-"+(i+1),lineCount:b.lineCount,occurrences:b.occurrences.map((o,j)=>({...o,id:"occ-"+(j+1),weekdays:map.get(o.row+":"+o.column).weekdays}))}));
 const challenge=JSON.stringify(["bfit-outline-routine-v1",input,suggestions]);
 const common={status:"REVIEW_REQUIRED",authority:"none",challenge,suggestions,routines:[],draft:null,writeAuthorized:false,assignmentAuthorized:false,executionAuthorized:false};
 if(approval===null)return common;
 if(!exact(approval,["challenge","selections"])||approval.challenge!==challenge||!Array.isArray(approval.selections)||approval.selections.length>100)return hold("stale or invalid selection");
 const picked=new Set(),names=new Set(),usedSuggestions=new Set(),claimed=new Map(),routines=[];
 for(const s of approval.selections){
  if(!exact(s,["suggestion","routine","name","occurrences"])||!id(s.routine)||picked.has(s.routine)||typeof s.name!=="string"||!s.name.trim()||s.name.length>300||/[\u0000-\u001f\u007f]/.test(s.name)||names.has(s.name.trim().toLowerCase())||usedSuggestions.has(s.suggestion)||!Array.isArray(s.occurrences)||s.occurrences.length<2||new Set(s.occurrences).size!==s.occurrences.length)return hold("invalid routine selection");
  const b=suggestions.find(x=>x.id===s.suggestion);if(!b)return hold("unknown suggestion");
  const selected=b.occurrences.filter(o=>s.occurrences.includes(o.id));
  if(selected.length!==s.occurrences.length)return hold("unknown source occurrence");
  let bodies=null;const occurrences=[];
  for(const o of selected){
   const c=map.get(o.row+":"+o.column),lines=c.lines.slice(o.firstLine-1,o.lastLine),raw=lines.map(l=>l.raw).join("");
   if(lines.length!==b.lineCount||raw.length!==o.length||lines[0].offset!==o.offset)return hold("source range mismatch");
   const body=lines.map(l=>l.raw.replace(/(?:\r\n|\r|\n)$/,""));
   if(bodies!==null&&JSON.stringify(body)!==JSON.stringify(bodies))return hold("source bodies diverge");
   bodies=body;
   for(let n=o.firstLine;n<=o.lastLine;n++){
    const key=[o.row,o.column,n].join(":");
    if(claimed.has(key))return hold("overlapping selected routine occurrences");
    claimed.set(key,s.routine);
   }
   occurrences.push({row:o.row,column:o.column,firstLine:o.firstLine,lastLine:o.lastLine,sourceSpan:[c.sourceSpan[0]+o.offset,c.sourceSpan[0]+o.offset+o.length],raw,weekdays:o.weekdays,sharedDayReviewRequired:o.weekdays.length>1});
  }
  picked.add(s.routine);names.add(s.name.trim().toLowerCase());usedSuggestions.add(s.suggestion);
  routines.push({tenant:input.tenant,library:input.library,id:s.routine,name:s.name,version:1,kind:"instruction-outline",lines:bodies,occurrences,executionAuthorized:false});
 }
 const coverage=cells.map(c=>({row:c.row,column:c.column,lines:c.lines.map((l,i)=>({line:i+1,raw:l.raw,routine:claimed.get([c.row,c.column,i+1].join(":"))??null}))}));
 if(coverage.some((c,i)=>c.lines.map(l=>l.raw).join("")!==cells[i].raw))return hold("source reconstruction mismatch");
 const material=cells.reduce((n,c)=>n+c.lines.filter(l=>l.material).length,0);
 return {...common,status:"REVIEWED_DRAFT_ONLY",routines,draft:{coverage,counts:{material,claimed:claimed.size,unclaimed:material-claimed.size,routines:routines.length,occurrences:routines.reduce((n,r)=>n+r.occurrences.length,0)}},actualHistoryChanged:false};
 }catch{return hold("invalid outline review");}
}
function outlineRoutineTests(deps){
 const texts=["D","Monday","Tuesday","Wednesday/Saturday","W","A\nB\nC\nD\nX","A\nB\nC\nD\nY","B\nC\nD\nZ"];
 const f=()=>({tenant:"fixture-org",library:"fixture-library",source:{table:{number:1,rows:2,columns:4,cells:texts.map((text,i)=>({row:Math.floor(i/4)+1,column:i%4+1,text,start:i*100,end:i*100+text.length}))},headerRow:1,labelColumn:1,columns:[{column:2,weekdays:["monday"],reviewed:true},{column:3,weekdays:["tuesday"],reviewed:true},{column:4,weekdays:["wednesday","saturday"],reviewed:true}],rowRoles:[{row:2,role:"session-outline",reviewed:true}]}});
 const run=(x,a=null)=>outlineRoutineReview(x,a,deps);
 const pick=(s,n,occurrences=s.occurrences.map(o=>o.id))=>({suggestion:s.id,routine:"fixture-routine-"+n,name:"Routine "+n,occurrences});
 const approve=(x,selections)=>run(x,{challenge:run(x).challenge,selections});
 const cases=[
 ["two overlapping length suggestions",()=>run(f()).suggestions.length===2],
 ["longer two-occurrence suggestion exact",()=>{const x=f(),s=run(x).suggestions[0],r=approve(x,[pick(s,1)]);return r.routines[0].lines.join()==="A,B,C,D"&&r.draft.counts.claimed===8}],
 ["shorter three-occurrence suggestion exact",()=>{const x=f(),s=run(x).suggestions[1],r=approve(x,[pick(s,1)]);return r.routines[0].lines.join()==="B,C,D"&&r.draft.counts.claimed===9}],
 ["overlap held",()=>{const x=f(),s=run(x).suggestions;return approve(x,[pick(s[0],1),pick(s[1],2)]).status==="HOLD"}],
 ["explicit subset only",()=>{const x=f(),s=run(x).suggestions[1],r=approve(x,[pick(s,1,s.occurrences.slice(0,2).map(o=>o.id))]);return r.draft.counts.occurrences===2&&r.draft.counts.claimed===6}],
 ["single occurrence is not shared routine",()=>{const x=f(),s=run(x).suggestions[0];return approve(x,[pick(s,1,[s.occurrences[0].id])]).status==="HOLD"}],
 ["shared weekday remains unresolved",()=>{const x=f(),s=run(x).suggestions[1],r=approve(x,[pick(s,1)]);return r.routines[0].occurrences.filter(o=>o.sharedDayReviewRequired).length===1}],
 ["all outline text reconstructs",()=>{const x=f(),r=approve(x,[pick(run(x).suggestions[1],1)]);return r.draft.coverage.every(c=>c.lines.map(l=>l.raw).join("")===x.source.table.cells.find(t=>t.row===c.row&&t.column===c.column).text)}],
 ["source change invalidates selection",()=>{const x=f(),p=run(x);x.source.table.cells[5].text="A\nB\nC\nD\nQ";return run(x,{challenge:p.challenge,selections:[]}).status==="HOLD"}],
 ["unknown suggestion held",()=>{const x=f(),s=pick(run(x).suggestions[0],1);s.suggestion="unknown";return approve(x,[s]).status==="HOLD"}],
 ["no implicit automatic approval",()=>run(f()).routines.length===0&&run(f()).draft===null],
 ["no executable routine claimed",()=>{const x=f(),r=approve(x,[pick(run(x).suggestions[0],1)]);return r.routines[0].kind==="instruction-outline"&&!r.executionAuthorized&&!r.assignmentAuthorized&&!r.writeAuthorized}],
 ["input immutable",()=>{const x=f(),s=JSON.stringify(x);approve(x,[pick(run(x).suggestions[0],1)]);return JSON.stringify(x)===s}]
 ];return cases.map(([name,fn])=>{try{return{name,pass:!!fn()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {outlineRoutineReview,outlineRoutineTests};
