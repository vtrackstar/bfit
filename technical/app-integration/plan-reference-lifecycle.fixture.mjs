// Synthetic reference-only lifecycle. Never use as production authentication, training clearance, entitlement or durable storage.
export function makeFixtureLifecycle(){
  const ID=/^fixture-[a-z0-9][a-z0-9-]{0,62}$/;
  const schemas=Object.freeze({
    free:"fixture-free-adapter",
    premade:"fixture-premade-adapter",
    personalized:"fixture-personalized-adapter",
    coached:"fixture-coached-adapter"
  });
  const fields=["schema","kind","planId","instanceId","revision","parentRevision","adapter"];
  const keysEqual=(o,ks)=>o!==null&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===ks.length&&ks.every(k=>Object.hasOwn(o,k));
  const clone=x=>JSON.parse(JSON.stringify(x));
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  const normalize=x=>{
    if(!keysEqual(x,fields)||x.schema!==1||!Object.hasOwn(schemas,x.kind)||x.adapter!==schemas[x.kind]||![x.planId,x.instanceId,x.revision].every(s=>typeof s==="string"&&ID.test(s))||!(x.parentRevision===null||typeof x.parentRevision==="string"&&ID.test(x.parentRevision))||x.parentRevision===x.revision)throw Error("invalid fixture reference");
    return Object.fromEntries(fields.map(k=>[k,x[k]]));
  };
  const parse=raw=>{
    if(typeof raw!=="string"||raw.length>2048)throw Error("invalid reference size");
    // The exact canonical serialization is required in this synthetic transport. This also rejects duplicate JSON keys.
    const x=normalize(JSON.parse(raw));
    if(JSON.stringify(x)!==raw)throw Error("noncanonical reference");
    return x;
  };
  const encode=x=>JSON.stringify(normalize(x));
  const empty=()=>({epoch:0,active:null,records:[]});
  const identity=x=>[x.kind,x.planId,x.instanceId].join(":");
  const validateState=s=>{
    if(!keysEqual(s,["epoch","active","records"])||!Number.isSafeInteger(s.epoch)||s.epoch<0||!Array.isArray(s.records)||s.records.length>1000||s.epoch!==s.records.length)throw Error("invalid fixture state");
    const tails=new Map(),ids=new Set();
    for(const record of s.records){
      const r=normalize(record);
      if(!same(r,record)||ids.has(r.revision)||r.parentRevision!==(tails.get(identity(r))??null))throw Error("invalid revision history");
      ids.add(r.revision);tails.set(identity(r),r.revision);
    }
    if(s.active!== (s.records.at(-1)?.revision??null))throw Error("invalid active pointer");
    return clone(s);
  };
  const review=(s,raw,context,resolver)=>{
    const state=validateState(s),ref=parse(raw);
    const fail=reason=>({status:"hold",reason});
    if(!context||context.storage!=="verified"||context.conflict!==false||context.activeAttempt!==false||context.safety?.ok!==true||context.safety.blocked!==false)return fail("review current training records");
    if(context.online!==true&&ref.kind!=="free")return fail("private verification unavailable");
    let resolved;
    try{resolved=resolver(ref);}catch{return fail("authoritative reference unavailable");}
    // Synthetic broker response is supplied separately from untrusted reference. In production this must be trusted, authenticated and current; a local boolean is not proof.
    if(!resolved||resolved.approvedFixture!==true||resolved.adapterAdmitted!==true||resolved.eligibility!=="active"||!same(resolved.reference,ref))return fail("unverified or unavailable plan");
    const existing=state.records.find(r=>r.revision===ref.revision);
    if(existing)return same(existing,ref)?{status:"already-recorded",active:state.active===ref.revision}:fail("revision collision");
    const previous=state.records.filter(r=>identity(r)===identity(ref)).at(-1);
    if(ref.parentRevision!==(previous?.revision??null))return fail("revision chain mismatch");
    if(state.records.length>=1000)return fail("review record capacity");
    return {status:"preview",reference:ref,expectedEpoch:state.epoch,expectedActive:state.active};
  };
  const activate=(s,preview,raw,context,resolver,confirmed)=>{
    const state=validateState(s);
    if(confirmed!==true||preview?.status!=="preview")return {status:"hold",reason:"explicit confirmation required",state};
    const fresh=review(state,raw,context,resolver);
    if(fresh.status!=="preview"||!same(fresh,preview))return {status:"hold",reason:"review changed; preview again",state};
    return {status:"activated-fixture",state:{epoch:state.epoch+1,active:fresh.reference.revision,records:[...state.records,fresh.reference]}};
  };
  return Object.freeze({encode,parse,empty,review,activate});
}
function runFixtureTests(){
 const a=makeFixtureLifecycle(),base={schema:1,kind:"premade",planId:"fixture-muscle",instanceId:"fixture-instance",revision:"fixture-rev-a",parentRevision:null,adapter:"fixture-premade-adapter"};
 const ctx={online:true,storage:"verified",conflict:false,activeAttempt:false,safety:{ok:true,blocked:false}};
 const trusted=r=>({approvedFixture:true,adapterAdmitted:true,eligibility:"active",reference:r});
 const raw=a.encode(base),initial=a.empty(),p=a.review(initial,raw,ctx,trusted),v=a.activate(initial,p,raw,ctx,trusted,true),s=v.state;
 const next={...base,revision:"fixture-rev-b",parentRevision:base.revision},raw2=a.encode(next),p2=a.review(s,raw2,ctx,trusted),v2=a.activate(s,p2,raw2,ctx,trusted,true);
 const cases=[];
 const t=(name,f)=>{try{if(f()!==true)throw Error("assertion");cases.push({name,pass:true});}catch(e){cases.push({name,pass:false,error:String(e)});}};
 const throws=f=>{try{f();return false;}catch{return true;}};
 t("canonical reference round trip",()=>JSON.stringify(a.parse(raw))===raw);
 for(const [name,r] of [["malformed","{"],["empty",""],["oversize"," ".repeat(2049)],["array","[]"],["null","null"],["duplicate key",raw.replace('"schema":1','"schema":1,"schema":1')],["extra field",raw.replace(/}$/ ,',"approvedFixture":true}')],["private field",raw.replace(/}$/ ,',"email":"fictional@example.invalid"}')],["unknown adapter",raw.replace("fixture-premade-adapter","fixture-unknown-adapter")],["prototype property",raw.replace(/}$/ ,',"__proto__":{}')],["unsupported schema",raw.replace('"schema":1','"schema":2')],["nonfixture ID",raw.replace("fixture-muscle","actual-plan")],["self parent",raw.replace('"parentRevision":null','"parentRevision":"fixture-rev-a"')],["noncanonical whitespace"," "+raw]])t(name,()=>throws(()=>a.parse(r)));
 t("preview no writes",()=>p.status==="preview"&&initial.records.length===0);
 t("explicit activation",()=>v.status==="activated-fixture"&&s.epoch===1&&s.active===base.revision);
 t("no confirmation",()=>a.activate(initial,p,raw,ctx,trusted,false).state.epoch===0);
 t("no preview",()=>a.activate(initial,null,raw,ctx,trusted,true).status==="hold");
 t("same revision idempotent",()=>a.review(s,raw,ctx,trusted).status==="already-recorded");
 t("revision preserves predecessor",()=>v2.state.records.length===2&&v2.state.records[0].revision===base.revision&&v2.state.active===next.revision);
 t("old revision cannot reactivate",()=>a.review(v2.state,raw,ctx,trusted).active===false);
 t("stale preview",()=>a.activate(v2.state,p2,raw2,ctx,trusted,true).status==="hold");
 t("revision chain mismatch",()=>a.review(s,a.encode({...next,parentRevision:null}),ctx,trusted).status==="hold");
 t("revision collision",()=>a.review(s,a.encode({...base,instanceId:"fixture-other"}),ctx,trusted).status==="hold");
 t("changed plan after preview",()=>a.activate(initial,p,a.encode({...base,revision:"fixture-other"}),ctx,trusted,true).status==="hold");
 t("no mutation of source state",()=>initial.epoch===0&&s.records.length===1);
 for(const [name,patch] of [["offline",{online:false}],["unknown network",{online:null}],["active workout",{activeAttempt:true}],["unknown workout",{activeAttempt:undefined}],["storage unavailable",{storage:"unknown"}],["conflict",{conflict:true}],["unknown conflict",{conflict:undefined}],["safety hold",{safety:{ok:true,blocked:true}}],["unknown safety",{safety:null}],["ambiguous safety",{safety:{ok:true}}]])t(name,()=>a.review(initial,raw,{...ctx,...patch},trusted).status==="hold");
 for(const [name,patch] of [["expired",{eligibility:"ended"}],["pending",{eligibility:"pending"}],["revoked",{eligibility:"revoked"}],["not approved",{approvedFixture:false}],["adapter not admitted",{adapterAdmitted:false}],["reference mismatch",{reference:next}]])t(name,()=>a.review(initial,raw,ctx,r=>({...trusted(r),...patch})).status==="hold");
 t("broker failure",()=>a.review(initial,raw,ctx,()=>{throw Error("unavailable")}).status==="hold");
 t("revoked after preview",()=>a.activate(initial,p,raw,ctx,r=>({...trusted(r),eligibility:"ended"}),true).status==="hold");
 t("hold after preview",()=>a.activate(initial,p,raw,{...ctx,safety:{ok:true,blocked:true}},trusted,true).status==="hold");
 t("workout started after preview",()=>a.activate(initial,p,raw,{...ctx,activeAttempt:true},trusted,true).status==="hold");
 t("corrupt state rejected",()=>throws(()=>a.review({...s,active:"fixture-other"},raw,ctx,trusted)));
 t("invalid epoch rejected",()=>throws(()=>a.review({...s,epoch:0},raw,ctx,trusted)));
 t("unknown state field rejected",()=>throws(()=>a.review({...s,secret:"fixture"},raw,ctx,trusted)));
 for(const kind of ["free","personalized","coached"]){
   const r={...base,kind,adapter:"fixture-"+kind+"-adapter"};
   t(kind+" approved synthetic preview",()=>a.review(initial,a.encode(r),ctx,trusted).status==="preview");
   t(kind+" wrong adapter",()=>throws(()=>a.encode({...r,adapter:"fixture-premade-adapter"})));
 }
 t("offline public reference only with verified fixture",()=>{const r={...base,kind:"free",adapter:"fixture-free-adapter"};return a.review(initial,a.encode(r),{...ctx,online:false},trusted).status==="preview"});
 t("new plan instance preserves history",()=>{const r={...base,instanceId:"fixture-instance-2",revision:"fixture-rev-c"};const q=a.review(v2.state,a.encode(r),ctx,trusted);const w=a.activate(v2.state,q,a.encode(r),ctx,trusted,true);return w.state.records.length===3&&w.state.records[1].revision===next.revision;});
 return {total:cases.length,passed:cases.filter(x=>x.pass).length,failed:cases.filter(x=>!x.pass)};
}
const result=runFixtureTests(); console.log(JSON.stringify(result,null,2)); if(result.failed.length) process.exitCode=1;
