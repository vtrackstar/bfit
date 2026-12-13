// Research-only three-way merge of bounded canonical prescriptions; no provider sync, authentication, actual history or write authority.
function roundtripMerge(input,normalizeTyped=null){
 const hold=reason=>({status:"HOLD",reason,authority:"none",writeAuthorized:false});
 const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
 const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,80}$/.test(x);
 const date=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
 const ver=x=>Number.isSafeInteger(x)&&x>=1&&x<=1e9;
 const str=(x,n)=>typeof x==="string"&&x.length<=n&&!x.includes("\0");
 const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 try{
 if(!exact(input,["scope","base","app","sheet","editableFrom","locks","review"])||!exact(input.scope,["tenant","program","lineage"])||!Object.values(input.scope).every(id)||!date(input.editableFrom)||!Array.isArray(input.locks)||input.locks.length>10000)return hold("explicit bounded program scope required");
 const normalize=(s)=>{
  if(!exact(s,["scope","revision","baseRevision","rows"])||!exact(s.scope,["tenant","program","lineage"])||Object.keys(input.scope).some(k=>s.scope[k]!==input.scope[k])||!ver(s.revision)||!ver(s.baseRevision)||!Array.isArray(s.rows)||s.rows.length>10000)throw Error("scope or revision mismatch");
  const rows=new Map();
  for(const r of s.rows){
   if(!exact(r,["id","state","prescription"])||!id(r.id)||rows.has(r.id)||!["active","deleted"].includes(r.state))throw Error("invalid row");
   if(r.state==="deleted"){if(r.prescription!==null)throw Error("invalid tombstone");rows.set(r.id,{id:r.id,state:r.state,prescription:null});continue;}
   const p=r.prescription;
   if(normalizeTyped!==null){const normalized=normalizeTyped(p);if(!normalized||!date(normalized.date))throw Error("unsupported typed prescription");rows.set(r.id,{id:r.id,state:r.state,prescription:normalized});continue;}
   if(!exact(p,["date","session","exercise","sets","reps","sideBasis","notes"])||!date(p.date)||!id(p.session)||!str(p.exercise,500)||!p.exercise.trim()||!Number.isSafeInteger(p.sets)||p.sets<1||p.sets>999||!Number.isSafeInteger(p.reps)||p.reps<1||p.reps>999||!["total","per-side"].includes(p.sideBasis)||!str(p.notes,2000))throw Error("unsupported prescription");
   rows.set(r.id,{id:r.id,state:r.state,prescription:{date:p.date,session:p.session,exercise:p.exercise,sets:p.sets,reps:p.reps,sideBasis:p.sideBasis,notes:p.notes}});
  }
  return rows;
 };
 const base=normalize(input.base),app=normalize(input.app),sheet=normalize(input.sheet);
 if(input.base.baseRevision!==input.base.revision||input.app.baseRevision!==input.base.revision||input.sheet.baseRevision!==input.base.revision||input.app.revision<input.base.revision||input.sheet.revision<input.base.revision)return hold("last shared base mismatch");
 for(const [k,v] of base){if(!app.has(k)||!sheet.has(k))return hold("missing base row; absence is not deletion");if(v.state==="deleted"&&(app.get(k).state!=="deleted"||sheet.get(k).state!=="deleted"))return hold("deleted identity cannot be reused");}
 for(const m of [app,sheet])for(const [k,v] of m)if(!base.has(k)&&v.state==="deleted")return hold("unknown tombstone");
 const locks=new Map();
 for(const l of input.locks){
  if(!exact(l,["id","reason"])||!app.has(l.id)||locks.has(l.id)||!["started","completed","pending-offline","individual-override"].includes(l.reason))return hold("invalid protected record");
  locks.set(l.id,l.reason);
 }
 const all=[...new Set([...base.keys(),...app.keys(),...sheet.keys()])].sort();
 if(all.length>10000)return hold("merged row limit");
 const snapshot=JSON.stringify([input.scope.tenant,input.scope.program,input.scope.lineage,input.base.revision,input.app.revision,input.sheet.revision,input.editableFrom,[...locks].sort(),...([base,app,sheet].map(m=>[...m.values()].sort((a,b)=>a.id.localeCompare(b.id))))]);
 const decisions=new Map();
 if(input.review!==null){
  const r=input.review;if(!exact(r,["snapshot","choices"])||r.snapshot!==snapshot||!Array.isArray(r.choices)||r.choices.length>10000)return hold("stale review");
  for(const c of r.choices){if(!exact(c,["id","choice"])||decisions.has(c.id)||!["app","sheet"].includes(c.choice))return hold("invalid review decision");decisions.set(c.id,c.choice);}
 }
 const rows=[],changes=[],conflicts=[],used=new Set();
 for(const k of all){
  const b=base.get(k)??null,a=app.get(k)??null,s=sheet.get(k)??null;
  const changedApp=!eq(a,b),changedSheet=!eq(s,b);
  const past=[b,a,s].some(x=>x?.prescription?.date<input.editableFrom);
  const locked=locks.get(k)??(past?"past-prescription":null);
  let selected=a,kind="unchanged";
  if(locked&&!eq(s,a)&&changedSheet){
   conflicts.push({id:k,kind:"protected",reason:locked,base:b,app:a,sheet:s,allowed:["app"]});
   if(decisions.has(k)){if(decisions.get(k)!=="app")return hold("protected prescription cannot be replaced");used.add(k);}
   kind="protected-app";
  }else if(eq(a,s)){kind=changedApp?"same-change":"unchanged";}
  else if(!changedSheet){kind="app-only";}
  else if(!changedApp){selected=s;kind="sheet-only";}
  else{
   conflicts.push({id:k,kind:"concurrent-prescription",base:b,app:a,sheet:s,allowed:["app","sheet"]});
   if(decisions.has(k)){selected=decisions.get(k)==="app"?a:s;used.add(k);kind="resolved-"+decisions.get(k);}
   else kind="unresolved";
  }
  // No independent field-wise merge of sets/reps/date: keep the full prescription atomic.
  if(selected!==null)rows.push(selected);
  changes.push({id:k,kind,changesApp:!eq(selected,a)});
 }
 if(used.size!==decisions.size)return hold("decision does not match a current conflict");
 const unresolved=conflicts.filter(c=>!used.has(c.id));
 const resolved=unresolved.length===0;
 return {status:"REVIEW_REQUIRED",authority:"none",snapshot,changes,conflicts,unresolved:unresolved.map(c=>c.id),draft:resolved?{scope:{...input.scope},revision:input.app.revision,baseRevision:input.base.revision,rows}:null,appNoop:resolved&&changes.every(c=>!c.changesApp),actualHistoryChanged:false,assignmentAuthorized:false,writeAuthorized:false};
 }catch{return hold("invalid or unsupported interchange record")}
}
function roundtripTests(){
 const scope={tenant:"fixture-team",program:"fixture-plan",lineage:"fixture-export"},p={date:"2027-01-10",session:"fixture-am",exercise:"Pogo",sets:2,reps:5,sideBasis:"per-side",notes:"Controlled"};
 const a={id:"fixture-a",state:"active",prescription:p},b={id:"fixture-b",state:"active",prescription:{...p,exercise:"Squat",sideBasis:"total"}};
 const row=(r,v)=>({...r,prescription:{...r.prescription,...v}});
 const state=(rows,revision=1)=>({scope,revision,baseRevision:1,rows});
 const original={scope,base:state([a,b]),app:state([row(a,{reps:6}),b],2),sheet:state([a,row(b,{sets:3})],2),editableFrom:"2027-01-01",locks:[],review:null};
 const run=(extra={})=>roundtripMerge({...original,...extra});
 const conflict={sheet:state([row(a,{sets:3}),b],2)};
 const resolve=(extra,choices)=>{const r=run(extra);return run({...extra,review:{snapshot:r.snapshot,choices}});};
 const tests=[
 ["nonoverlapping row changes merge",()=>{const r=run();return r.draft.rows[0].prescription.reps===6&&r.draft.rows[1].prescription.sets===3}],
 ["unchanged sheet does not undo app edit",()=>run({sheet:state([a,b])}).appNoop],
 ["identical change idempotent",()=>run({sheet:original.app}).appNoop],
 ["concurrent dose fields not hybridized",()=>run(conflict).draft===null&&run(conflict).conflicts[0].kind==="concurrent-prescription"],
 ["explicit sheet conflict resolution",()=>resolve(conflict,[{id:a.id,choice:"sheet"}]).draft.rows[0].prescription.sets===3],
 ["explicit app conflict resolution",()=>resolve(conflict,[{id:a.id,choice:"app"}]).appNoop],
 ["stale resolution held",()=>run({...conflict,review:{snapshot:"old",choices:[]}}).status==="HOLD"],
 ["nonconflict choice rejected",()=>resolve({},[{id:b.id,choice:"sheet"}]).status==="HOLD"],
 ["missing row never deleted",()=>run({sheet:state([a])}).status==="HOLD"],
 ["explicit future deletion proposed",()=>run({sheet:state([a,{id:b.id,state:"deleted",prescription:null}],2)}).draft.rows[1].state==="deleted"],
 ["delete versus edit is conflict",()=>run({sheet:state([{id:a.id,state:"deleted",prescription:null},b],2)}).conflicts[0].kind==="concurrent-prescription"],
 ["independent new rows preserved",()=>{const c={...a,id:"fixture-c"},d={...b,id:"fixture-d"};return run({app:state([a,b,c],2),sheet:state([a,b,d],2)}).draft.rows.length===4}],
 ["new ID collision held for review",()=>{const c={...a,id:"fixture-c"};return run({app:state([a,b,c],2),sheet:state([a,b,row(c,{reps:9})],2)}).draft===null}],
 ["similar workbook different lineage rejected",()=>run({sheet:{...original.sheet,scope:{...scope,lineage:"fixture-other"}}}).status==="HOLD"],
 ["different tenant rejected",()=>run({sheet:{...original.sheet,scope:{...scope,tenant:"fixture-other"}}}).status==="HOLD"],
 ["base revision mismatch rejected",()=>run({sheet:{...original.sheet,baseRevision:2}}).status==="HOLD"],
 ["completed row held",()=>run({locks:[{id:b.id,reason:"completed"}]}).conflicts[0].reason==="completed"],
 ["pending offline row held",()=>run({locks:[{id:b.id,reason:"pending-offline"}]}).draft===null],
 ["individual override protected",()=>resolve({locks:[{id:b.id,reason:"individual-override"}]},[{id:b.id,choice:"sheet"}]).status==="HOLD"],
 ["protected app retained on review",()=>resolve({locks:[{id:b.id,reason:"started"}]},[{id:b.id,choice:"app"}]).appNoop],
 ["past source modification held",()=>run({editableFrom:"2027-01-11"}).conflicts.some(c=>c.reason==="past-prescription")],
 ["new sheet row moved into past held",()=>{const c={...a,id:"fixture-c",prescription:{...p,date:"2026-12-31"}};return run({sheet:state([a,b,c],2)}).conflicts.some(c=>c.id==="fixture-c"&&c.reason==="past-prescription")}],
 ["row reorder no new exposures",()=>run({sheet:state([b,a])}).appNoop],
 ["duplicate ID held",()=>run({sheet:state([a,a,b])}).status==="HOLD"],
 ["unknown tombstone held",()=>run({sheet:state([a,b,{id:"fixture-missing",state:"deleted",prescription:null}])}).status==="HOLD"],
 ["deleted identity cannot be reused",()=>{const dead={id:a.id,state:"deleted",prescription:null};return run({base:state([dead,b]),app:state([dead,b]),sheet:state([a,b],2)}).status==="HOLD"}],
 ["unsupported actual field rejected",()=>run({sheet:state([{...a,actual:4},b])}).status==="HOLD"],
 ["no history write or authority",()=>!run().actualHistoryChanged&&!run().writeAuthorized&&!run().assignmentAuthorized]
 ];return tests.map(([name,f])=>{try{return{name,pass:!!f()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {roundtripMerge,roundtripTests};
