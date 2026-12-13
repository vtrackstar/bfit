// Fictional scale scenario, not latency, production capacity or usability qualification.
function organizationSelectorTests(deps){
 const tenant="fixture-center",actor="fixture-coach",from="2027-01-01";
 const m=(dimension,key,label)=>({dimension,id:"fixture-"+key,label,from,through:null});
 const f=()=>{
  const athletes=Array.from({length:1000},(_,i)=>({tenant,id:"fixture-athlete-"+String(i).padStart(4,"0"),name:"Athlete "+String(i).padStart(4,"0"),active:true,memberships:[m("sport",i%2?"basketball":"track",i%2?"Basketball":"Track"),m("level",i%4<2?"varsity":"jv",i%4<2?"Varsity":"JV"),m("location",i%4<2?"east":"west",i%4<2?"East":"West"),m("group","development","Development"),...(i%5===0?[m("group","speed","Speed")]:[])]}));
  // Assistant is authorized for first 800; the 200 other records must not affect output.
  const roster={tenant,actor,action:"assign",asOf:"2027-01-04",rosterRevision:1,permissionRevision:1,athletes,grants:athletes.slice(0,800).map(a=>({tenant,actor,athlete:a.id,actions:["assign"],from,through:null}))};
  const selection={filters:[{dimension:"sport",mode:"any",ids:["fixture-track"]}],search:"",selected:[],operation:{kind:"select-filtered",ids:[]},page:1,pageSize:25,selectedOnly:false};
  return {roster,selection};
 };
 const select=x=>deps.rosterSelector(x.selection,x.roster);
 const fixture=()=>{
  const x=f(),r=select(x);x.selection.selected=r.selected;x.selection.operation={kind:"none",ids:[]};
  const rosterApproval={challenge:select(x).challenge,confirm:true};
  const input={selection:x.selection,rosterApproval,program:"fixture-plan",revision:1,locationChoices:r.selected.map(athlete=>({athlete,location:x.roster.athletes.find(a=>a.id===athlete).memberships.find(m=>m.dimension==="location").id})),alternatives:[]};
  const context={roster:x.roster,facilityRevision:1,program:"fixture-plan",revision:1,requirements:[{id:"fixture-test",capability:"fixture-gates",alternatives:[{id:"fixture-manual",capability:"fixture-stopwatch"}]}],locations:[{tenant,id:"fixture-east",capabilities:[{id:"fixture-gates",state:"available",capacity:8}]},{tenant,id:"fixture-west",capabilities:[{id:"fixture-gates",state:"unavailable",capacity:null},{id:"fixture-stopwatch",state:"available",capacity:null}]}],protections:[]};
  return {input,context};
 };
 const review=x=>deps.facilityAssignmentPreview(x.input,x.context,null,deps);
 const cases=[
 ["1000 records 800 authorized 400 track selected",()=>{const r=select(f());return r.counts.eligible===800&&r.selected.length===400&&r.rows.length===25&&r.counts.selectedOutsidePage===375}],
 ["later page preserves all selected identities",()=>{const x=f(),r=select(x);x.selection.selected=r.selected;x.selection.operation={kind:"none",ids:[]};x.selection.page=16;const v=select(x);return v.rows.length===25&&v.rows.every(a=>a.selected)&&v.selected.length===400}],
 ["overlapping cohort deduplicates 800",()=>{const x=f();x.selection.filters=[{dimension:"group",mode:"any",ids:["fixture-development","fixture-speed"]}];return select(x).selected.length===800}],
 ["track varsity speed intersection 40",()=>{const x=f();x.selection.filters.push({dimension:"level",mode:"any",ids:["fixture-varsity"]},{dimension:"group",mode:"any",ids:["fixture-speed"]});return select(x).selected.length===40}],
 ["unauthorized athlete does not appear even in search",()=>{const x=f();x.selection.filters=[];x.selection.search="Athlete 0999";return select(x).counts.filtered===0}],
 ["400 selected split across two facility inventories",()=>{const r=review(fixture());return r.counts.selected===400&&r.counts.reviewable===200&&r.counts.held===200&&r.capacityWarnings[0].selectedDemand===200}],
 ["explicit alternatives for west cohort only",()=>{const x=fixture();x.input.alternatives=x.input.locationChoices.filter(c=>c.location==="fixture-west").map(c=>({athlete:c.athlete,requirement:"fixture-test",alternative:"fixture-manual"}));const r=review(x);return r.counts.reviewable===400&&r.rows.filter(a=>a.checks[0].alternative==="fixture-manual").length===200}],
 ["protected athlete excluded from reviewable subset",()=>{const x=fixture();x.context.protections=[{athlete:x.input.locationChoices[0].athlete,reason:"completed"}];const r=review(x);return r.counts.reviewable===199&&r.rows[0].status==="HELD_PROTECTED"}],
 ["bulk review exact selected subset and exclusions",()=>{const x=fixture(),r=review(x),include=r.rows.filter(a=>a.status==="REVIEWABLE").map(a=>a.athlete),p=deps.facilityAssignmentPreview(x.input,x.context,{challenge:r.challenge,confirm:true,include,acknowledgeCapacityWarnings:true},deps);return p.draft.selected.length===200&&p.draft.excluded.length===200&&!p.assignmentAuthorized}],
 ["revoked single athlete invalidates bulk review",()=>{const x=fixture(),r=review(x);x.context.roster.grants.shift();return deps.facilityAssignmentPreview(x.input,x.context,{challenge:r.challenge,confirm:true,include:[x.input.locationChoices[0].athlete],acknowledgeCapacityWarnings:true},deps).status==="HOLD"}]
 ];return cases.map(([name,fn])=>{try{return{name,pass:!!fn()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {organizationSelectorTests};
