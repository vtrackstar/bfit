// Research-only context-scoped exact-repeat suggestions. Caller metadata untrusted; grouping never approves or assigns a workout.
function suggestRoutineGroups(input){
 const hold=reason=>({status:"HOLD",reason,authority:"none",groups:[],individual:[]});
 const exact=(x,k)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(a=>Object.hasOwn(x,a));
 const id=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,80}$/.test(x);
 const date=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
 const addr=x=>typeof x==="string"&&/^[A-Z]{1,3}[1-9]\d{0,6}$/.test(x)&&Number(x.match(/\d+$/)[0])<=1048576&&[...x.match(/^[A-Z]+/)[0]].reduce((a,b)=>a*26+b.charCodeAt(0)-64,0)<=16384;
 if(!exact(input,["fingerprint","occurrences"])||typeof input.fingerprint!=="string"||!/^[a-f0-9]{64}$/.test(input.fingerprint)||!Array.isArray(input.occurrences)||input.occurrences.length>20000)return hold("invalid source scope");
 const seen=new Set(),buckets=new Map(),individual=[],texts=new Map();
 let total=0;
 for(const x of input.occurrences){
  if(!exact(x,["id","part","address","date","raw","phaseAnchor","microcycleAnchor","kind","contextReviewed","visible","literal","merged"])||!id(x.id)||!id(x.part)||!addr(x.address)||!date(x.date)||typeof x.raw!=="string"||x.raw.length>8192||!(x.phaseAnchor===null||addr(x.phaseAnchor))||!(x.microcycleAnchor===null||addr(x.microcycleAnchor))||!["training","rest","calendar-note","unknown"].includes(x.kind)||[x.contextReviewed,x.visible,x.literal,x.merged].some(v=>typeof v!=="boolean"))return hold("invalid occurrence");
  const key=JSON.stringify([x.part,x.address]);if(seen.has(key)||seen.has("id:"+x.id))return hold("duplicate occurrence");
  seen.add(key);seen.add("id:"+x.id);total+=x.raw.length;if(total>4000000)return hold("text limit");
  const ref={id:x.id,part:x.part,address:x.address,date:x.date};
  if(!x.visible||!x.literal){individual.push({...ref,reason:"source-not-eligible"});continue;}
  if(!x.raw.trim()){individual.push({...ref,reason:"blank-or-whitespace"});continue;}
  if(x.kind!=="training"||x.merged||!x.contextReviewed||!x.phaseAnchor||!x.microcycleAnchor){individual.push({...ref,reason:"separate-context-or-role-review"});continue;}
  // Exact text only, same source part and explicit hierarchy anchors. No trimming, case folding or fuzzy matching.
  const context=JSON.stringify([x.part,x.phaseAnchor,x.microcycleAnchor]);
  const gkey=JSON.stringify([context,x.raw]);if(!buckets.has(gkey))buckets.set(gkey,{context:{part:x.part,phaseAnchor:x.phaseAnchor,microcycleAnchor:x.microcycleAnchor},raw:x.raw,occurrences:[]});
  buckets.get(gkey).occurrences.push(ref);
  if(!texts.has(x.raw))texts.set(x.raw,new Set());texts.get(x.raw).add(context);
 }
 const groups=[];
 for(const b of buckets.values()){
  if(b.occurrences.length===1){individual.push({...b.occurrences[0],reason:"unique-in-context"});continue;}
  groups.push({...b,crossContext:texts.get(b.raw).size>1,reviewRequired:true,reuseAuthorized:false});
 }
 return {status:"REVIEW_REQUIRED",authority:"none",fingerprint:input.fingerprint,groups,individual,counts:{input:input.occurrences.length,grouped:groups.reduce((n,g)=>n+g.occurrences.length,0),individual:individual.length},assignmentAuthorized:false,persistenceAuthorized:false};
}
function groupTests(){
 const x=(n,extra={})=>({id:"row-"+n,part:"sheet-a",address:"F"+n,date:"2027-01-04",raw:"Acceleration",phaseAnchor:"A2",microcycleAnchor:"B2",kind:"training",contextReviewed:true,visible:true,literal:true,merged:false,...extra});
 const go=(occurrences)=>suggestRoutineGroups({fingerprint:"a".repeat(64),occurrences});
 const cases=[
 ["exact repeat group",()=>go([x(2),x(3)]).groups[0].occurrences.length===2],
 ["occurrence dates independent",()=>go([x(2),x(3,{date:"2027-01-11"})]).groups[0].occurrences[1].date==="2027-01-11"],
 ["different phase separate",()=>go([x(2),x(3,{phaseAnchor:"A3"})]).groups.length===0],
 ["different microcycle separate",()=>go([x(2),x(3,{microcycleAnchor:"B3"})]).groups.length===0],
 ["cross-context signal",()=>go([x(2),x(3),x(4,{phaseAnchor:"A4"})]).groups[0].crossContext],
 ["different sheet separate",()=>go([x(2),x(3,{part:"sheet-b"})]).groups.length===0],
 ["no fuzzy match",()=>go([x(2),x(3,{raw:"acceleration"})]).groups.length===0],
 ["no whitespace normalization",()=>go([x(2),x(3,{raw:"Acceleration "})]).groups.length===0],
 ["whitespace not workout",()=>go([x(2,{raw:" "})]).individual[0].reason==="blank-or-whitespace"],
 ["explicit rest not grouped",()=>go([x(2,{kind:"rest"}),x(3,{kind:"rest"})]).groups.length===0],
 ["calendar notes not grouped",()=>go([x(2,{kind:"calendar-note"}),x(3,{kind:"calendar-note"})]).groups.length===0],
 ["unknown kind held individually",()=>go([x(2,{kind:"unknown"}),x(3,{kind:"unknown"})]).groups.length===0],
 ["merged scope held",()=>go([x(2),x(3,{merged:true})]).groups.length===0],
 ["missing phase held",()=>go([x(2),x(3,{phaseAnchor:null})]).groups.length===0],
 ["unreviewed context held",()=>go([x(2),x(3,{contextReviewed:false})]).groups.length===0],
 ["hidden text not returned",()=>!JSON.stringify(go([x(2,{visible:false,raw:"private-token"})])).includes("private-token")],
 ["formula text not returned",()=>!JSON.stringify(go([x(2,{literal:false,raw:"private-token"})])).includes("private-token")],
 ["duplicates denied",()=>go([x(2),x(2)]).status==="HOLD"],
 ["all accounted",()=>{const y=go([x(2),x(3),x(4,{kind:"rest"})]);return y.counts.input===y.counts.grouped+y.counts.individual}],
 ["no reuse authority",()=>{const y=go([x(2),x(3)]);return !y.groups[0].reuseAuthorized&&!y.assignmentAuthorized&&!y.persistenceAuthorized}],
 ["malformed date denied",()=>go([x(2,{date:"2027-02-30"})]).status==="HOLD"]
 ];return cases.map(([name,f])=>({name,pass:!!f()}));
}
export {suggestRoutineGroups,groupTests};
