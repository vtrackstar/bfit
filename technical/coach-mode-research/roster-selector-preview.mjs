// Research-only selector. Context must be independently supplied by an authorized service.
// No client-derived grants, persistent roster, actual assignment or youth/clinical activation.
function rosterSelector(input,context){
 const hold=()=>({status:"HOLD",authority:"none",writeAuthorized:false});
 const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
 const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,80}$/.test(x);
 const day=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
 const integer=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
 const label=x=>typeof x==="string"&&x.trim().length>0&&x.length<=120&&!/[\u0000-\u001f\u007f]/.test(x);
 const dimensions=["location","sport","team","level","group","phase","service"];
 const actions=["assign","attendance","analytics","message","competition"];
 const validList=(a,max)=>Array.isArray(a)&&a.length<=max&&new Set(a).size===a.length&&a.every(id);
 try{
 if(!exact(context,["tenant","actor","action","asOf","rosterRevision","permissionRevision","athletes","grants"])||![context.tenant,context.actor].every(id)||!actions.includes(context.action)||!day(context.asOf)||![context.rosterRevision,context.permissionRevision].every(x=>integer(x,1,1e9))||!Array.isArray(context.athletes)||context.athletes.length>10000||!Array.isArray(context.grants)||context.grants.length>10000)return hold();
 if(!exact(input,["filters","search","selected","operation","page","pageSize","selectedOnly"])||!Array.isArray(input.filters)||input.filters.length>7||typeof input.search!=="string"||input.search.length>120||!validList(input.selected,10000)||!exact(input.operation,["kind","ids"])||!validList(input.operation.ids,10000)||!integer(input.page,1,10001)||!integer(input.pageSize,1,100)||typeof input.selectedOnly!=="boolean")return hold();
 const authorized=new Set(),grantIds=new Set();
 for(const g of context.grants){
  if(!exact(g,["tenant","actor","athlete","actions","from","through"])||g.tenant!==context.tenant||g.actor!==context.actor||!id(g.athlete)||grantIds.has(g.athlete)||!Array.isArray(g.actions)||new Set(g.actions).size!==g.actions.length||g.actions.some(x=>!actions.includes(x))||!day(g.from)||!(g.through===null||day(g.through)&&g.through>=g.from))return hold();
  grantIds.add(g.athlete);
  if(g.actions.includes(context.action)&&g.from<=context.asOf&&(g.through===null||g.through>=context.asOf))authorized.add(g.athlete);
 }
 const all=new Set(),eligible=new Map(),facets=new Map(dimensions.map(d=>[d,new Map()]));
 for(const a of context.athletes){
  if(!exact(a,["tenant","id","name","active","memberships"])||a.tenant!==context.tenant||!id(a.id)||all.has(a.id)||!label(a.name)||typeof a.active!=="boolean"||!Array.isArray(a.memberships)||a.memberships.length>100)return hold();
  all.add(a.id);
  const ms=[],seen=new Set();
  for(const m of a.memberships){
   if(!exact(m,["dimension","id","label","from","through"])||!dimensions.includes(m.dimension)||!id(m.id)||!label(m.label)||!day(m.from)||!(m.through===null||day(m.through)&&m.through>=m.from))return hold();
   const key=JSON.stringify([m.dimension,m.id]);
   if(m.from<=context.asOf&&(m.through===null||m.through>=context.asOf)){
    if(seen.has(key))return hold();seen.add(key);ms.push({dimension:m.dimension,id:m.id,label:m.label});
   }
  }
  if(!a.active||!authorized.has(a.id))continue;
  ms.sort((x,y)=>x.dimension.localeCompare(y.dimension)||x.id.localeCompare(y.id));
  eligible.set(a.id,{id:a.id,name:a.name,memberships:ms});
  for(const m of ms){const f=facets.get(m.dimension);if(f.has(m.id)&&f.get(m.id)!==m.label)return hold();f.set(m.id,m.label);}
 }
 const filters=new Map();
 for(const f of input.filters){
  if(!exact(f,["dimension","mode","ids"])||!dimensions.includes(f.dimension)||filters.has(f.dimension)||!["any","all"].includes(f.mode)||!validList(f.ids,100)||!f.ids.length||f.ids.some(x=>!facets.get(f.dimension).has(x)))return hold();
  filters.set(f.dimension,f);
 }
 const selected=new Set(input.selected);
 if([...selected].some(x=>!eligible.has(x)))return hold();
 const q=input.search.trim().toLowerCase();
 const filtered=[...eligible.values()].filter(a=>a.name.toLowerCase().includes(q)&&[...filters.values()].every(f=>{
  const ids=new Set(a.memberships.filter(m=>m.dimension===f.dimension).map(m=>m.id));return f.mode==="all"?f.ids.every(x=>ids.has(x)):f.ids.some(x=>ids.has(x));
 })).sort((a,b)=>a.name.localeCompare(b.name)||a.id.localeCompare(b.id));
 const filteredIds=new Set(filtered.map(a=>a.id));
 // Bulk action targets the full filtered set, not the current page. Selected-only is a display filter.
 const op=input.operation;
 if(["select","deselect"].includes(op.kind)){
  if(!op.ids.length||op.ids.some(x=>!eligible.has(x)))return hold();
  for(const x of op.ids)op.kind==="select"?selected.add(x):selected.delete(x);
 }else{
  if(op.ids.length)return hold();
  if(op.kind==="select-filtered")for(const x of filteredIds)selected.add(x);
  else if(op.kind==="deselect-filtered")for(const x of filteredIds)selected.delete(x);
  else if(op.kind==="clear")selected.clear();
  else if(op.kind!=="none")return hold();
 }
 const view=input.selectedOnly?filtered.filter(a=>selected.has(a.id)):filtered;
 const ids=[...selected].sort(),rows=view.slice((input.page-1)*input.pageSize,input.page*input.pageSize).map(a=>({...a,selected:selected.has(a.id)}));
 const visibleSet=new Set(rows.map(a=>a.id));
 // Private review token binds only authorized selected identities and their effective memberships.
 // Never echo inaccessible athletes or facets. Global revisions supplied by service must be action-scoped.
 const challenge=JSON.stringify(["bfit-roster-v1",context.tenant,context.actor,context.action,context.asOf,context.rosterRevision,context.permissionRevision,ids.map(x=>eligible.get(x))]);
 return {status:"REVIEW_REQUIRED",authority:"none",rows,facets:[...facets].filter(([,m])=>m.size).map(([dimension,m])=>({dimension,values:[...m].sort((a,b)=>a[1].localeCompare(b[1])||a[0].localeCompare(b[0])).map(([id,label])=>({id,label}))})),selected:ids,counts:{eligible:eligible.size,filtered:filtered.length,view:view.length,selected:ids.length,selectedOutsideFilter:ids.filter(x=>!filteredIds.has(x)).length,selectedOutsidePage:ids.filter(x=>!visibleSet.has(x)).length},challenge,writeAuthorized:false,assignmentAuthorized:false};
 }catch{return hold();}
}
function rosterConfirmation(input,context,approval){
 const hold=()=>({status:"HOLD",authority:"none",draft:null,writeAuthorized:false,assignmentAuthorized:false});
 if(input?.operation?.kind!=="none")return hold();
 const r=rosterSelector(input,context);
 if(r.status!=="REVIEW_REQUIRED"||!r.selected.length||!approval||Object.keys(approval).length!==2||approval.confirm!==true||approval.challenge!==r.challenge)return hold();
 return {status:"REVIEWED_DRAFT_ONLY",authority:"none",draft:{tenant:context.tenant,actor:context.actor,action:context.action,asOf:context.asOf,athletes:r.selected},writeAuthorized:false,assignmentAuthorized:false};
}
function rosterTests(){
 const tenant="fixture-org",actor="fixture-coach",from="2027-01-01";
 const m=(dimension,id,label)=>({dimension,id:"fixture-"+id,label,from,through:null});
 const a=(n,name,memberships=[])=>({tenant,id:"fixture-a"+n,name,active:true,memberships});
 const g=n=>({tenant,actor,athlete:"fixture-a"+n,actions:["assign"],from,through:null});
 const f=()=>({context:{tenant,actor,action:"assign",asOf:"2027-01-04",rosterRevision:1,permissionRevision:1,athletes:[a(1,"Alex",[m("sport","track","Track"),m("level","varsity","Varsity"),m("group","sprint","Sprint"),m("group","jump","Jump")]),a(2,"Blair",[m("sport","track","Track"),m("level","jv","JV"),m("group","sprint","Sprint")]),a(3,"Casey",[m("sport","basketball","Basketball"),m("level","varsity","Varsity"),m("location","west","West")]),a(4,"Hidden",[m("group","private","Private")])],grants:[g(1),g(2),g(3)]},input:{filters:[],search:"",selected:[],operation:{kind:"none",ids:[]},page:1,pageSize:1,selectedOnly:false}});
 const run=x=>rosterSelector(x.input,x.context);
 const filter=(dimension,ids,mode="any")=>({dimension,mode,ids:ids.map(x=>"fixture-"+x)});
 const op=(x,kind,ids=[])=>{x.input.operation={kind,ids};return run(x);};
 const tests=[
 ["unauthorized names and facets absent",()=>{const r=run(f());return r.counts.eligible===3&&!JSON.stringify(r).includes("Hidden")&&!JSON.stringify(r).includes("Private")}],
 ["select all filtered across pages",()=>{const x=f();x.input.filters=[filter("sport",["track"])];const r=op(x,"select-filtered");return r.rows.length===1&&r.selected.length===2}],
 ["overlapping groups deduplicated any",()=>{const x=f();x.input.filters=[filter("group",["sprint","jump"])];return op(x,"select-filtered").selected.length===2}],
 ["all semantics within dimension",()=>{const x=f();x.input.filters=[filter("group",["sprint","jump"],"all")];return run(x).counts.filtered===1}],
 ["cross dimension intersection",()=>{const x=f();x.input.filters=[filter("sport",["track"]),filter("level",["varsity"])];return run(x).counts.filtered===1}],
 ["filter changes preserve hidden selections",()=>{const x=f();x.input.selected=["fixture-a1","fixture-a3"];x.input.filters=[filter("sport",["track"])];return run(x).counts.selectedOutsideFilter===1}],
 ["deselect filtered preserves outside",()=>{const x=f();x.input.selected=["fixture-a1","fixture-a2","fixture-a3"];x.input.filters=[filter("sport",["track"])];return op(x,"deselect-filtered").selected.join()==="fixture-a3"}],
 ["single selection and deselection",()=>{const x=f();x.input.selected=op(x,"select",["fixture-a2"]).selected;return op(x,"deselect",["fixture-a2"]).selected.length===0}],
 ["selected only view",()=>{const x=f();x.input.selected=["fixture-a3"];x.input.selectedOnly=true;return run(x).rows[0].id==="fixture-a3"}],
 ["clear explicit",()=>{const x=f();x.input.selected=["fixture-a1"];return op(x,"clear").selected.length===0}],
 ["search scoped",()=>{const x=f();x.input.search="hidden";return run(x).counts.filtered===0}],
 ["foreign selected held without identity",()=>{const x=f();x.input.selected=["fixture-a4"];return JSON.stringify(run(x))===JSON.stringify({status:"HOLD",authority:"none",writeAuthorized:false})}],
 ["unknown facet held without leaking label",()=>{const x=f();x.input.filters=[filter("group",["private"])];return run(x).status==="HOLD"}],
 ["action grants independent",()=>{const x=f();x.context.action="analytics";return run(x).counts.eligible===0}],
 ["expired membership not in filter facets",()=>{const x=f();x.context.athletes[0].memberships[3].through="2027-01-03";return !JSON.stringify(run(x).facets).includes("Jump")}],
 ["expired grant removes athlete",()=>{const x=f();x.context.grants[0].through="2027-01-03";return run(x).counts.eligible===2}],
 ["solo coach no mandatory group",()=>{const x=f();x.context.athletes=[a(1,"Solo")];x.context.grants=[g(1)];return op(x,"select-filtered").selected.length===1}],
 ["confirmation exact reviewed ids",()=>{const x=f();x.input.selected=["fixture-a1","fixture-a2"];const r=run(x);return rosterConfirmation(x.input,x.context,{challenge:r.challenge,confirm:true}).draft.athletes.length===2}],
 ["permission change invalidates confirmation",()=>{const x=f();x.input.selected=["fixture-a1"];const r=run(x);x.context.permissionRevision++;return rosterConfirmation(x.input,x.context,{challenge:r.challenge,confirm:true}).status==="HOLD"}],
 ["revocation invalidates even unchanged revision",()=>{const x=f();x.input.selected=["fixture-a1"];const r=run(x);x.context.grants.shift();return rosterConfirmation(x.input,x.context,{challenge:r.challenge,confirm:true}).status==="HOLD"}],
 ["membership change invalidates confirmation",()=>{const x=f();x.input.selected=["fixture-a1"];const r=run(x);x.context.athletes[0].memberships.pop();return rosterConfirmation(x.input,x.context,{challenge:r.challenge,confirm:true}).status==="HOLD"}],
 ["foreign tenant context held",()=>{const x=f();x.context.athletes[0].tenant="fixture-other";return run(x).status==="HOLD"}],
 ["no assignment authority",()=>!run(f()).assignmentAuthorized&&!run(f()).writeAuthorized],
 ["immutable input",()=>{const x=f(),s=JSON.stringify(x);run(x);return JSON.stringify(x)===s}]
 ];return tests.map(([name,fn])=>{try{return{name,pass:!!fn()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {rosterSelector,rosterConfirmation,rosterTests};
