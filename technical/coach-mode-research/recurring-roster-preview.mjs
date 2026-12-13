// Research-only future membership review. No scheduler, grants, assignment or history writes.
// The authorized service must independently retrieve the accepted rule and existing occurrence records.
function recurringRosterPreview(input,context,approval,deps){
 const hold=()=>({status:"HOLD",authority:"none",draft:null,writeAuthorized:false,assignmentAuthorized:false});
 const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
 const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,80}$/.test(x);
 const date=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
 const rev=x=>Number.isSafeInteger(x)&&x>=1&&x<=1e9;
 const ids=x=>Array.isArray(x)&&x.length<=1000&&new Set(x).size===x.length&&x.every(id);
 const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 try{
 if(!exact(input,["rule","occurrence","occurrenceDate"])||!id(input.occurrence)||!date(input.occurrenceDate)||!exact(context,["roster","acceptedRule","occurrence","occurrenceDate","programRevision","existing"])||context.roster.action!=="assign"||context.occurrence!==input.occurrence||context.occurrenceDate!==input.occurrenceDate||!rev(context.programRevision)||!Array.isArray(context.existing)||context.existing.length>1000||!eq(input.rule,context.acceptedRule))return hold();
 const r=input.rule;
 if(!exact(r,["tenant","id","version","program","mode","fixed","filters","excluded","effectiveFrom","effectiveThrough","recurringOptIn"])||r.tenant!==context.roster.tenant||!id(r.id)||!id(r.program)||!rev(r.version)||!["fixed","dynamic"].includes(r.mode)||!ids(r.fixed)||!ids(r.excluded)||!Array.isArray(r.filters)||!date(r.effectiveFrom)||!(r.effectiveThrough===null||date(r.effectiveThrough)&&r.effectiveThrough>=r.effectiveFrom)||typeof r.recurringOptIn!=="boolean"||input.occurrenceDate<context.roster.asOf||input.occurrenceDate<r.effectiveFrom||r.effectiveThrough!==null&&input.occurrenceDate>r.effectiveThrough)return hold();
 if(r.mode==="fixed"&&(!r.fixed.length||r.filters.length||r.excluded.length||r.recurringOptIn)||r.mode==="dynamic"&&(r.fixed.length||!r.filters.length||!r.recurringOptIn))return hold();
 const selector={filters:[],search:"",selected:[],operation:{kind:"select-filtered",ids:[]},page:1,pageSize:1,selectedOnly:false};
 const all=deps.rosterSelector(selector,context.roster);
 if(all.status!=="REVIEW_REQUIRED")return hold();
 const eligible=new Set(all.selected);
 // A fixed recipient who is no longer authorized requires a new review, not silent dropping.
 if(r.fixed.some(x=>!eligible.has(x)))return hold();
 const candidate=r.mode==="fixed"?r.fixed:deps.rosterSelector({...selector,filters:r.filters},context.roster).selected;
 if(!Array.isArray(candidate)||candidate.length>1000)return hold();
 const desired=new Set(candidate.filter(x=>!r.excluded.includes(x))),existing=new Map();
 for(const a of context.existing){
  if(!exact(a,["athlete","assignment","programRevision","state"])||!eligible.has(a.athlete)||existing.has(a.athlete)||!id(a.assignment)||!rev(a.programRevision)||!["scheduled","started","completed","pending-offline","individual-override"].includes(a.state))return hold();
  existing.set(a.athlete,a);
 }
 if(new Set([...existing.values()].map(x=>x.assignment)).size!==existing.size)return hold();
 const retained=[...existing.values()].sort((a,b)=>a.athlete.localeCompare(b.athlete)).map(a=>({...a,currentRuleMatch:desired.has(a.athlete),disposition:"retain-existing"}));
 const additions=[...desired].filter(x=>!existing.has(x)).sort().map(athlete=>({athlete,programRevision:context.programRevision,disposition:"review-new"}));
 const challenge=JSON.stringify(["bfit-recurring-roster-v1",all.challenge,r,input.occurrence,input.occurrenceDate,context.programRevision,retained,additions]);
 const common={status:"REVIEW_REQUIRED",authority:"none",challenge,retained,additions,counts:{matches:desired.size,new:additions.length,existing:retained.length,existingOutsideRule:retained.filter(x=>!x.currentRuleMatch).length},draft:null,writeAuthorized:false,assignmentAuthorized:false};
 if(approval===null)return common;
 if(!exact(approval,["challenge","confirm","include"])||approval.challenge!==challenge||approval.confirm!==true||!ids(approval.include)||approval.include.some(x=>!additions.some(a=>a.athlete===x)))return hold();
 return {...common,status:"REVIEWED_DRAFT_ONLY",draft:{tenant:r.tenant,rule:r.id,ruleVersion:r.version,occurrence:input.occurrence,occurrenceDate:input.occurrenceDate,program:r.program,retained,additions:additions.filter(a=>approval.include.includes(a.athlete)),excludedNew:additions.filter(a=>!approval.include.includes(a.athlete)).map(a=>a.athlete)}};
 }catch{return hold();}
}
function recurringRosterTests(deps){
 const tenant="fixture-org",actor="fixture-coach",from="2027-01-01",a=["fixture-a","fixture-b","fixture-c","fixture-d"];
 const f=()=>{
 const roster={tenant,actor,action:"assign",asOf:"2027-01-04",rosterRevision:1,permissionRevision:1,athletes:a.map((id,i)=>({tenant,id,name:"Athlete "+i,active:true,memberships:i<2?[{dimension:"group",id:"fixture-speed",label:"Speed",from,through:null}]:[]})),grants:a.map(athlete=>({tenant,actor,athlete,actions:["assign"],from,through:null}))};
 const rule={tenant,id:"fixture-rule",version:1,program:"fixture-plan",mode:"dynamic",fixed:[],filters:[{dimension:"group",mode:"any",ids:["fixture-speed"]}],excluded:[],effectiveFrom:from,effectiveThrough:null,recurringOptIn:true};
 const input={rule,occurrence:"fixture-day",occurrenceDate:"2027-01-05"};
 return {input,context:{roster,acceptedRule:JSON.parse(JSON.stringify(rule)),occurrence:input.occurrence,occurrenceDate:input.occurrenceDate,programRevision:2,existing:[]}};
 };
 const sync=x=>{x.context.acceptedRule=JSON.parse(JSON.stringify(x.input.rule));return x;};
 const run=(x,p=null)=>recurringRosterPreview(x.input,x.context,p,deps);
 const confirm=(x,include=run(x).additions.map(a=>a.athlete))=>run(x,{challenge:run(x).challenge,confirm:true,include});
 const existing=(i,state="scheduled")=>({athlete:a[i],assignment:"fixture-assignment-"+i,programRevision:1,state});
 const join=(x,i)=>x.context.roster.athletes[i].memberships.push({...x.context.roster.athletes[0].memberships[0]});
 const cases=[
 ["current group resolves two future candidates",()=>run(f()).counts.new===2],
 ["entrant reviewed for future occurrence only",()=>{const x=f();join(x,2);return run(x).counts.new===3}],
 ["explicit fixed rule never picks entrant",()=>{const x=f();x.input.rule.mode="fixed";x.input.rule.fixed=[a[0]];x.input.rule.filters=[];x.input.rule.recurringOptIn=false;join(x,2);return run(sync(x)).additions.map(r=>r.athlete).join()===a[0]}],
 ["leaver existing retained unchanged",()=>{const x=f();x.context.existing=[existing(0,"completed")];x.context.roster.athletes[0].memberships=[];const r=run(x);return r.retained[0].state==="completed"&&r.retained[0].programRevision===1&&!r.retained[0].currentRuleMatch&&r.additions.length===1}],
 ["existing started matched athlete not duplicated",()=>{const x=f();x.context.existing=[existing(0,"started")];return run(x).additions.length===1&&run(x).retained[0].state==="started"}],
 ["pending offline and override retained",()=>{const x=f();x.context.existing=[existing(0,"pending-offline"),existing(1,"individual-override")];return run(x).counts.new===0&&run(x).retained.length===2}],
 ["explicit recurring exclusion applies only to new",()=>{const x=f();x.input.rule.excluded=[a[0]];x.context.existing=[existing(0)];const r=run(sync(x));return r.retained.length===1&&!r.retained[0].currentRuleMatch&&r.additions.length===1}],
 ["dynamic requires explicit opt in",()=>{const x=f();x.input.rule.recurringOptIn=false;return run(sync(x)).status==="HOLD"}],
 ["past occurrence held",()=>{const x=f();x.input.occurrenceDate=x.context.occurrenceDate="2027-01-03";return run(x).status==="HOLD"}],
 ["expired rule held",()=>{const x=f();x.input.rule.effectiveThrough="2027-01-04";return run(sync(x)).status==="HOLD"}],
 ["unaccepted rule edit held",()=>{const x=f();x.input.rule.version++;return run(x).status==="HOLD"}],
 ["changed membership after preview invalidates approval",()=>{const x=f(),r=run(x);join(x,2);return run(x,{challenge:r.challenge,confirm:true,include:[a[0]]}).status==="HOLD"}],
 ["permission revoked between review and confirm",()=>{const x=f(),r=run(x);x.context.roster.grants.shift();return run(x,{challenge:r.challenge,confirm:true,include:[a[0]]}).status==="HOLD"}],
 ["revoked prior record fails closed without disclosure",()=>{const x=f();x.context.existing=[existing(0)];x.context.roster.grants.shift();const r=run(x);return r.status==="HOLD"&&!JSON.stringify(r).includes(a[0])}],
 ["explicit reviewed subset",()=>{const x=f(),r=confirm(x,[a[1]]);return r.draft.additions.length===1&&r.draft.excludedNew[0]===a[0]}],
 ["unreviewed entrant not confirmable",()=>confirm(f(),[a[2]]).status==="HOLD"],
 ["changed program version invalidates confirmation",()=>{const x=f(),r=run(x);x.context.programRevision++;return run(x,{challenge:r.challenge,confirm:true,include:[a[0]]}).status==="HOLD"}],
 ["no automatic assignments",()=>{const r=confirm(f());return !r.assignmentAuthorized&&!r.writeAuthorized}],
 ["unknown group held instead of silent clearing",()=>{const x=f();x.context.roster.athletes.forEach(a=>a.memberships=[]);return run(x).status==="HOLD"}],
 ["input unchanged",()=>{const x=f(),s=JSON.stringify(x);confirm(x);return JSON.stringify(x)===s}]
 ];return cases.map(([name,fn])=>{try{return{name,pass:!!fn()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {recurringRosterPreview,recurringRosterTests};
