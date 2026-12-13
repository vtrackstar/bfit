// Neutral read-only import review contract prototype. All role choices and requested domains are untrusted; no permission or write authority.
function reviewManifest(input){
 const hold=(reason)=>({status:"HOLD",reason,authority:"none",regions:[],candidates:[],excluded:[],issues:[]});
 const obj=(v,keys)=>v!==null&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
 const ident=x=>typeof x==="string"&&/^[a-zA-Z0-9_-]{1,80}$/.test(x);
 const int=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
 const roleDomains={"program":"training","template":"training","routine":"training","exercise-library":"training","training-history":"history","performance-test":"history","nutrition-diary":"nutrition","nutrition-habit":"nutrition","food-library":"nutrition","recovery-observation":"recovery","derived":null,"archive":null,"unknown":null};
 const rect=x=>Array.isArray(x)&&x.length===4&&int(x[0],1,1048576)&&int(x[2],x[0],1048576)&&int(x[1],1,16384)&&int(x[3],x[1],16384);
 const overlap=(a,b)=>a[0]<=b[2]&&b[0]<=a[2]&&a[1]<=b[3]&&b[1]<=a[3];
 const within=(p,r)=>p[0]>=r[0]&&p[0]<=r[2]&&p[1]>=r[1]&&p[1]<=r[3];
 const issues=[],regions=[],candidates=[],excluded=[];
 if(!obj(input,["version","source","requestedDomains","regions","candidates"])||input.version!==1||!obj(input.source,["fingerprint","format","parserVersion"])||typeof input.source.fingerprint!=="string"||!/^[a-f0-9]{64}$/.test(input.source.fingerprint)||!["xlsx","csv","tsv","docx","native-sheet"].includes(input.source.format)||!ident(input.source.parserVersion))return hold("invalid envelope or unsupported source format");
 const domains=["training","history","nutrition","recovery"];
 if(!Array.isArray(input.requestedDomains)||input.requestedDomains.length>4||new Set(input.requestedDomains).size!==input.requestedDomains.length||input.requestedDomains.some(d=>!domains.includes(d)))return hold("explicit separate scope selection required");
 if(!Array.isArray(input.regions)||input.regions.length>512||!Array.isArray(input.candidates)||input.candidates.length>20000)return hold("bounded region and candidate limits");
 const byId=new Map(),seen=new Set(),scopes=new Map(),sourceKeys=new Set();
 for(const r of input.regions){
  if(!obj(r,["id","part","range","visibility","role","roleReviewed"])||!ident(r.id)||!ident(r.part)||!rect(r.range)||!["visible","hidden","unknown"].includes(r.visibility)||!Object.hasOwn(roleDomains,r.role)||typeof r.roleReviewed!=="boolean"||byId.has(r.id))return hold("invalid or duplicate region");
  byId.set(r.id,r);const domain=roleDomains[r.role];
  const flags=[];
  if(!domain)flags.push("non-authoritative or unresolved region");
  if(!r.roleReviewed)flags.push("role review required");
  if(r.visibility!=="visible")flags.push("hidden or unknown visibility");
  if(domain&&!input.requestedDomains.includes(domain))flags.push("domain not selected");
  const entry={...r,domain,flags};regions.push(entry);scopes.set(r.id,entry);
 }
 for(let i=0;i<regions.length;i++)for(let j=i+1;j<regions.length;j++){const a=regions[i],b=regions[j];if(a.part===b.part&&overlap(a.range,b.range)){a.flags.push("overlapping source region");b.flags.push("overlapping source region");}}
 let total=0;
 for(const c of input.candidates){
  if(!obj(c,["id","region","position","kind","raw","valueOrigin","criticalIssues"])||!ident(c.id)||seen.has(c.id)||!byId.has(c.region)||!Array.isArray(c.position)||c.position.length!==2||!int(c.position[0],1,1048576)||!int(c.position[1],1,16384)||!within(c.position,byId.get(c.region).range)||!["instruction","prescription","observation","reference","unresolved"].includes(c.kind)||typeof c.raw!=="string"||c.raw.length>8192||!["literal","formula-cache","formula-missing","unknown"].includes(c.valueOrigin)||!Array.isArray(c.criticalIssues)||c.criticalIssues.length>20||c.criticalIssues.some(x=>!ident(x)))return hold("invalid candidate or source provenance");
  total+=c.raw.length;if(total>4000000)return hold("aggregate text limit");
  seen.add(c.id);const r=scopes.get(c.region),flags=[...r.flags];
  const key=JSON.stringify([r.part,c.position,c.kind]);if(sourceKeys.has(key))return hold("duplicate source coordinate and kind");sourceKeys.add(key);
  const actualRoles=["training-history","performance-test","nutrition-diary","nutrition-habit","recovery-observation"];
  if(c.kind==="observation"&&!actualRoles.includes(r.role))flags.push("observation outside explicit actual-data role");
  if(actualRoles.includes(r.role)&&c.kind!=="observation")flags.push("non-observation in actual-data role");
  if(c.valueOrigin!=="literal")flags.push("nonliteral value needs source verification");
  if(c.kind==="unresolved"||!c.raw.trim())flags.push("unresolved or empty source");
  if(c.criticalIssues.length)flags.push("critical interpretation review");
  if(flags.length){excluded.push({id:c.id,region:c.region,position:c.position,flags});continue;}
  candidates.push({id:c.id,region:c.region,position:c.position,kind:c.kind,domain:r.domain,raw:c.raw,valueOrigin:c.valueOrigin,reviewRequired:true});
 }
 for(const r of regions)if(r.flags.length)issues.push({region:r.id,flags:r.flags});
 return {status:issues.length||excluded.length?"HOLD":"REVIEW_REQUIRED",authority:"none",source:{...input.source},regions,candidates,excluded,issues,counts:{input:input.candidates.length,reviewable:candidates.length,excluded:excluded.length},sharingAuthorized:false,persistenceAuthorized:false,assignmentAuthorized:false};
}
function runTests(){
 const source={fingerprint:"a".repeat(64),format:"xlsx",parserVersion:"fixture-v1"};
 const r=(id,role,range=[1,1,10,10],visibility="visible",roleReviewed=true,part="sheet-a")=>({id,part,range,visibility,role,roleReviewed});
 const c=(id,region,position=[2,2],kind="prescription",raw="fictional lift",valueOrigin="literal",criticalIssues=[])=>({id,region,position,kind,raw,valueOrigin,criticalIssues});
 const make=(regions,candidates,requestedDomains=["training"])=>({version:1,source,requestedDomains,regions,candidates});
 const cases=[
 ["valid training review only",()=>{const x=reviewManifest(make([r("plan","program")],[c("a","plan")]));return x.status==="REVIEW_REQUIRED"&&x.candidates.length===1&&x.authority==="none"&&!x.assignmentAuthorized}],
 ["nutrition excluded by default",()=>{const x=reviewManifest(make([r("food","nutrition-diary")],[c("a","food",[2,2],"observation","fictional food")]));return x.candidates.length===0&&x.excluded.length===1&&!x.sharingAuthorized}],
 ["explicit nutrition still review only",()=>{const x=reviewManifest(make([r("food","nutrition-diary")],[c("a","food",[2,2],"observation","fictional food")],["nutrition"]));return x.candidates[0].domain==="nutrition"&&!x.persistenceAuthorized&&!x.sharingAuthorized}],
 ["recovery separate from nutrition",()=>reviewManifest(make([r("sleep","recovery-observation")],[c("a","sleep",[2,2],"observation")],["nutrition"])).candidates.length===0],
 ["historical data explicit separate domain",()=>reviewManifest(make([r("log","training-history")],[c("a","log",[2,2],"observation")])).candidates.length===0],
 ["prescription not history",()=>reviewManifest(make([r("plan","program")],[c("a","plan",[2,2],"observation")],["training","history"])).candidates.length===0],
 ["meal plan not observation",()=>reviewManifest(make([r("food","nutrition-diary")],[c("a","food",[2,2],"prescription")],["nutrition"])).candidates.length===0],
 ["derived excluded",()=>reviewManifest(make([r("dash","derived")],[c("a","dash")])).candidates.length===0],
 ["archive excluded",()=>reviewManifest(make([r("old","archive")],[c("a","old")])).candidates.length===0],
 ["unknown role excluded",()=>reviewManifest(make([r("unknown","unknown")],[c("a","unknown")])).candidates.length===0],
 ["unreviewed role excluded",()=>reviewManifest(make([r("plan","program",[1,1,10,10],"visible",false)],[c("a","plan")])).candidates.length===0],
 ["hidden region excluded",()=>reviewManifest(make([r("plan","program",[1,1,10,10],"hidden")],[c("a","plan")])).candidates.length===0],
 ["overlap excluded",()=>reviewManifest(make([r("one","program"),r("two","template")],[c("a","one"),c("b","two")])).candidates.length===0],
 ["same position different sheet valid",()=>reviewManifest(make([r("one","program"),r("two","program",[1,1,10,10],"visible",true,"sheet-b")],[c("a","one"),c("b","two")])).candidates.length===2],
 ["outside source bounds held",()=>reviewManifest(make([r("one","program")],[c("a","one",[11,2])])).reason==="invalid candidate or source provenance"],
 ["formula cache not actual",()=>reviewManifest(make([r("log","training-history")],[c("a","log",[2,2],"observation","0","formula-cache")],["history"])).candidates.length===0],
 ["literal zero retained",()=>reviewManifest(make([r("log","training-history")],[c("a","log",[2,2],"observation","0")],["history"])).candidates[0].raw==="0"],
 ["empty not zero",()=>reviewManifest(make([r("log","training-history")],[c("a","log",[2,2],"observation","")],["history"])).candidates.length===0],
 ["critical ambiguity held",()=>reviewManifest(make([r("plan","program")],[c("a","plan",[2,2],"prescription","fictional 80%","literal",["unknown-basis"])] )).candidates.length===0],
 ["duplicate coordinate held",()=>reviewManifest(make([r("plan","program")],[c("a","plan"),c("b","plan")])).reason==="duplicate source coordinate and kind"],
 ["duplicate id held",()=>reviewManifest(make([r("plan","program")],[c("a","plan"),c("a","plan",[3,3])])).status==="HOLD"],
 ["client injected authority rejected",()=>reviewManifest({...make([r("plan","program")],[c("a","plan")]),sharingAuthorized:true}).reason==="invalid envelope or unsupported source format"],
 ["unsupported xlsm held",()=>reviewManifest({...make([],[]),source:{...source,format:"xlsm"}}).status==="HOLD"],
 ["no sensitive default selection",()=>reviewManifest(make([r("food","nutrition-diary")],[c("a","food",[2,2],"observation")],[])).candidates.length===0],
 ["no raw excluded content",()=>!JSON.stringify(reviewManifest(make([r("food","nutrition-diary")],[c("a","food",[2,2],"observation","private-fictional-token")]))).includes("private-fictional-token")]
 ];return cases.map(([name,fn])=>({name,pass:!!fn()}));
}
export {reviewManifest,runTests};
