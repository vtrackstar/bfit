// Research-only unresolved import envelope. Inventory and role choices are untrusted review metadata; no source authentication or persistence. Never use output as executable workout.
function preserveDraft(input, reviewManifest){
 const hold=reason=>({status:"HOLD",reason,authority:"none",items:[],assignmentAuthorized:false,persistenceAuthorized:false});
 const exact=(x,ks)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
 const ident=x=>typeof x==="string"&&/^[a-zA-Z0-9_-]{1,80}$/.test(x);
 const pos=x=>Array.isArray(x)&&x.length===2&&x.every(Number.isSafeInteger)&&x[0]>=1&&x[0]<=1048576&&x[1]>=1&&x[1]<=16384;
 const key=(part,position)=>JSON.stringify([part,...position]);
 const clone=x=>JSON.parse(JSON.stringify(x));
 try{
  if(!exact(input,["manifest","inventory","scopeConfirmed"])||input.scopeConfirmed!==true||!exact(input.inventory,["fingerprint","complete","coordinates"])||input.inventory.complete!==true||!Array.isArray(input.inventory.coordinates)||input.inventory.coordinates.length>20000)return hold("reviewed inventory required");
  const m=input.manifest;
  if(!m||!Array.isArray(m.requestedDomains)||m.requestedDomains.length!==1||m.requestedDomains[0]!=="training"||input.inventory.fingerprint!==m.source?.fingerprint)return hold("training-only scope or source mismatch");
  const validated=reviewManifest(m);
  if(validated.authority!=="none"||!validated.counts||!Array.isArray(validated.regions)||!Array.isArray(validated.candidates)||!Array.isArray(validated.excluded))return hold("invalid manifest");
  const regions=new Map(validated.regions.map(r=>[r.id,r]));
  const expected=new Set();
  for(const x of input.inventory.coordinates){
   if(!exact(x,["part","position"])||!ident(x.part)||!pos(x.position))return hold("invalid inventory coordinate");
   const k=key(x.part,x.position);if(expected.has(k))return hold("duplicate inventory coordinate");expected.add(k);
  }
  const seen=new Set(),accepted=new Map(validated.candidates.map(x=>[x.id,x])),excluded=new Map(validated.excluded.map(x=>[x.id,x])),items=[];
  for(const c of m.candidates){
   const r=regions.get(c.region);if(!r)return hold("unknown region");
   const k=key(r.part,c.position);
   if(!expected.has(k)||seen.has(k))return hold("missing or overlapping source accounting");
   seen.add(k);
   const base={id:c.id,region:c.region,part:r.part,position:[...c.position],sourceKind:c.kind};
   // Only explicit visible reviewed program/template prescriptions and instructions can enter an editable draft.
   // Never return raw for another domain, ambiguous visibility, overlapping scope, or nonliteral values.
   const eligible=r.flags.length===0&&["program","template"].includes(r.role)&&["prescription","instruction","unresolved"].includes(c.kind)&&c.valueOrigin==="literal"&&c.raw.trim()!=="";
   if(!eligible){
    items.push({...base,state:"excluded",reasons:excluded.get(c.id)?.flags??["outside editable programming scope"]});continue;
   }
   if(accepted.has(c.id)){
    items.push({...base,state:"needs-review",originalText:c.raw,draftText:c.raw,reasons:[],revision:1});continue;
   }
   const e=excluded.get(c.id);
   if(!e||e.flags.some(x=>!["unresolved or empty source","critical interpretation review"].includes(x)))return hold("unrecognized exclusion");
   items.push({...base,state:"unresolved",originalText:c.raw,draftText:c.raw,reasons:[...c.criticalIssues],revision:1});
  }
  if(seen.size!==expected.size||!seen.size)return hold("incomplete or empty source accounting");
  const counts={sourceCoordinates:expected.size,needsReview:0,unresolved:0,excluded:0};
  for(const i of items)counts[i.state==="needs-review"?"needsReview":i.state]++;
  return clone({status:"DRAFT_PREVIEW",authority:"none",source:validated.source,version:1,items,counts,assignmentAuthorized:false,persistenceAuthorized:false,sharingAuthorized:false});
 }catch{return hold("invalid or unbounded input")}
}
function draftTests(reviewManifest){
 const src={fingerprint:"a".repeat(64),format:"xlsx",parserVersion:"fixture-v1"};
 const r=(id,role,part="sheet-a",visibility="visible",roleReviewed=true)=>({id,part,range:[1,1,10,10],visibility,role,roleReviewed});
 const c=(id,region,position,kind,raw,criticalIssues=[],valueOrigin="literal")=>({id,region,position,kind,raw,criticalIssues,valueOrigin});
 const regions=[r("plan","program"),r("food","nutrition-diary","sheet-b"),r("actual","training-history","sheet-c")];
 const candidates=[c("a","plan",[2,1],"prescription","Squat 4x5 @100 kg total"),c("b","plan",[3,1],"unresolved","Sprint hard",["unknown-distance"]),c("c","food",[2,1],"observation","private-food-token"),c("d","actual",[2,1],"observation","private-history-token")];
 const make=(rs=regions,cs=candidates)=>({manifest:{version:1,source:src,requestedDomains:["training"],regions:rs,candidates:cs},inventory:{fingerprint:src.fingerprint,complete:true,coordinates:cs.map(x=>({part:rs.find(y=>y.id===x.region).part,position:x.position}))},scopeConfirmed:true});
 const go=x=>preserveDraft(x,reviewManifest);
 const cases=[
 ["valid plus unresolved source retained",()=>{const x=go(make());return x.status==="DRAFT_PREVIEW"&&x.counts.needsReview===1&&x.counts.unresolved===1&&x.items[1].draftText==="Sprint hard"}],
 ["source provenance preserved",()=>{const x=go(make());return x.items[1].part==="sheet-a"&&x.items[1].position[0]===3&&x.items[1].originalText==="Sprint hard"}],
 ["privacy scope excludes nutrition/history",()=>{const x=go(make());return x.counts.excluded===2&&!JSON.stringify(x).includes("private-food-token")&&!JSON.stringify(x).includes("private-history-token")}],
 ["no publication or sharing",()=>{const x=go(make());return x.authority==="none"&&!x.assignmentAuthorized&&!x.persistenceAuthorized&&!x.sharingAuthorized}],
 ["missing inventory cell holds",()=>{const x=make();x.inventory.coordinates.pop();return go(x).status==="HOLD"}],
 ["unaccounted inventory cell holds",()=>{const x=make();x.inventory.coordinates.push({part:"sheet-a",position:[9,1]});return go(x).status==="HOLD"}],
 ["duplicate coordinate holds even across kinds",()=>{const rs=[r("plan","program")],cs=[c("a","plan",[2,1],"prescription","a"),c("b","plan",[2,1],"instruction","b")];return go(make(rs,cs)).status==="HOLD"}],
 ["unknown visibility excludes raw",()=>{const x=go(make([r("plan","program","sheet-a","unknown")],[c("a","plan",[2,1],"unresolved","private-hidden-token")]));return x.counts.excluded===1&&!JSON.stringify(x).includes("private-hidden-token")}],
 ["unreviewed role excludes",()=>{const x=go(make([r("plan","program","sheet-a","visible",false)],[c("a","plan",[2,1],"unresolved","private-unreviewed-token")]));return x.counts.excluded===1&&!JSON.stringify(x).includes("private-unreviewed-token")}],
 ["formula cache not editable",()=>{const x=go(make([r("plan","program")],[c("a","plan",[2,1],"prescription","private-formula-token",[],"formula-cache")]));return x.counts.excluded===1&&!JSON.stringify(x).includes("private-formula-token")}],
 ["empty text not workout",()=>{const x=go(make([r("plan","program")],[c("a","plan",[2,1],"unresolved","")]));return x.counts.excluded===1&&x.counts.unresolved===0}],
 ["explicit rest text preserved for review",()=>{const x=go(make([r("plan","program")],[c("a","plan",[2,1],"instruction","Off")]));return x.items[0].state==="needs-review"&&x.items[0].originalText==="Off"}],
 ["overlapping regions raw excluded",()=>{const x=go(make([r("plan","program"),r("other","template")],[c("a","plan",[2,1],"prescription","overlap-secret"),c("b","other",[3,1],"prescription","other-secret")]));return x.counts.excluded===2&&!JSON.stringify(x).includes("overlap-secret")}],
 ["mismatched fingerprint held",()=>{const x=make();x.inventory.fingerprint="b".repeat(64);return go(x).status==="HOLD"}],
 ["incomplete inventory held",()=>{const x=make();x.inventory.complete=false;return go(x).status==="HOLD"}],
 ["nontraining selection held",()=>{const x=make();x.manifest.requestedDomains.push("nutrition");return go(x).status==="HOLD"}],
 ["unconfirmed scope held",()=>{const x=make();x.scopeConfirmed=false;return go(x).status==="HOLD"}],
 ["malformed manifest held",()=>{const x=make();x.manifest.candidates[0].position=[0,1];return go(x).status==="HOLD"}],
 ["library reference not workout",()=>{const x=go(make([r("plan","exercise-library")],[c("a","plan",[2,1],"reference","fictional library")]));return x.counts.excluded===1}],
 ["input not mutated",()=>{const x=make(),before=JSON.stringify(x);go(x);return JSON.stringify(x)===before}],
 ["observations in plan excluded",()=>{const x=go(make([r("plan","program")],[c("a","plan",[2,1],"observation","private-observation")]));return x.counts.excluded===1&&!JSON.stringify(x).includes("private-observation")}]
 ];return cases.map(([name,fn])=>{try{return{name,pass:!!fn()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {preserveDraft,draftTests};
