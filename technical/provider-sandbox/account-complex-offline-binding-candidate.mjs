// Private offline binding candidate. No new training authority or network route.
// Persist this small binding alongside the existing complex package before exposing
// it offline. Missing, mismatched or orphaned binding MUST hold; never recapture
// a binding for an existing package after reconnecting.
const exact=(v,k)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const uid=v=>typeof v==="string"&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v);
const hex=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const id=v=>typeof v==="string"&&/^fixture-[a-z0-9-]{1,62}$/.test(v);
const num=v=>Number.isSafeInteger(v)&&v>=0;
const iso=v=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const require=v=>{if(!v)throw Error("Offline account binding needs review");};
const hash=async v=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(v)))),b=>b.toString(16).padStart(2,"0")).join("");
const bindingKeys=["format","packageId","date","baseVersion","scopeDigest","identityRevision","consentRevision","epoch","prefixDigest"];
function validate(b){require(exact(b,bindingKeys)&&b.format===1&&id(b.packageId)&&iso(b.date)&&num(b.baseVersion)&&b.baseVersion<=1000&&hex(b.scopeDigest)&&hex(b.prefixDigest)&&[b.identityRevision,b.consentRevision,b.epoch].every(num));return structuredClone(b);}
export {validate as validateAccountComplexBinding};
const scopeKey=async s=>{require(exact(s,["subject","account"])&&uid(s.subject)&&uid(s.account)&&s.subject!==s.account);return hash(["bfit-complex-offline-binding-v1",s.subject,s.account]);};
async function boundedJSON(r){
 require(r.status===200&&!r.redirected&&r.headers.get("content-type")?.split(";")[0].trim().toLowerCase()==="application/json"&&r.headers.get("cache-control")?.split(",").some(v=>v.trim().toLowerCase()==="no-store")&&r.body);
 const reader=r.clone().body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true});let size=0,raw="";
 try{for(;;){const q=await reader.read();if(q.done)break;size+=q.value.byteLength;if(size>4300000){void reader.cancel().catch(()=>{});throw Error("Journal exceeds bound");}raw+=decoder.decode(q.value,{stream:true});}return JSON.parse(raw+decoder.decode());}finally{reader.releaseLock();}
}
async function open({scope,createTransport,replayWorkspace,fetcher,binding=null,packageId,date}){
 require(typeof createTransport==="function"&&typeof replayWorkspace==="function"&&typeof fetcher==="function");
 const scopeDigest=await scopeKey(scope),workspace={tenant:"fixture-bfit-personal",subject:"fixture-"+(await hash(["bfit-workspace-scope-v1",scope.account,0])).slice(0,48),epoch:1};
 const expected=binding?validate(binding):null;
 if(expected)require(expected.scopeDigest===scopeDigest&&expected.packageId===packageId&&expected.date===date);
 else require(id(packageId)&&iso(date));
 let observed=null;
 const guarded=async(path,opts)=>{
  let request=null;
  if(path==="/bfit/api/customer-service"){
   request=JSON.parse(opts.body);
   const target=request.operation==="confirm-training"?request.payload:request;
   require(target?.account===scope.account&&["journal-read","journal-append"].includes(target.operation));
   if(target.operation==="journal-append"){
    require(expected&&observed&&target.identityRevision===expected.identityRevision&&target.consentRevision===expected.consentRevision&&target.epoch===expected.epoch);
   }
  }else require(path==="/bfit/api/customer-auth/receipt-scope");
  const response=await fetcher(path,opts);
  if(request?.operation==="journal-read"){
   const state=await boundedJSON(response);
   require(state.status==="journal-verified"&&state.releaseAdmission===false&&state.account===scope.account&&num(state.version)&&state.version<=1000&&Array.isArray(state.commands)&&state.commands.length===state.version&&[state.identityRevision,state.consentRevision,state.epoch].every(num)&&state.journalDigest===await hash([workspace,state.commands]));
   if(expected)require(state.identityRevision===expected.identityRevision&&state.consentRevision===expected.consentRevision&&state.epoch===expected.epoch&&state.version>=expected.baseVersion&&await hash([workspace,state.commands.slice(0,expected.baseVersion)])===expected.prefixDigest);
   observed={baseVersion:state.version,identityRevision:state.identityRevision,consentRevision:state.consentRevision,epoch:state.epoch,prefixDigest:state.journalDigest};
  }
  return response;
 };
 const adapter=await createTransport({scope:{subject:scope.subject,account:scope.account},replayWorkspace,explicitTraining:true,fetcher:guarded});
 require(same(adapter.scope,workspace));
 const report=await adapter.transport.read(date);
 require(report?.status==="fixture-workspace-report"&&report.day?.date===date&&same(report.scope,workspace)&&observed&&report.version===observed.baseVersion);
 if(!expected)return {report,binding:validate({format:1,packageId,date,scopeDigest,...observed})};
 return {report,transport:adapter.transport};
}
export async function prepareAccountComplexBinding(options){
 require(options.binding===undefined&&options.explicit===true);
 return open(options);
}
export async function resumeAccountComplexBinding({binding,envelope,scope,explicit,...options}){
 require(explicit===true);
 const b=validate(binding),p=envelope?.package;
 require(p&&p.packageId===b.packageId&&p.date===b.date&&p.baseVersion===b.baseVersion&&p.scope?.tenant==="fixture-bfit-personal"&&p.scope?.epoch===1&&p.scope?.subject==="fixture-"+(await hash(["bfit-workspace-scope-v1",scope.account,0])).slice(0,48));
 const {transport,report}=await open({...options,scope,binding:b,packageId:b.packageId,date:b.date});
 // Constrain sends to the frozen original package. Existing reducer/CAS owns
 // receipts and completion; the remote runtime independently validates every write.
 const commands=p.entries.map(e=>structuredClone(e.command));
 return {report,transport:{read:date=>{require(date===b.date);return transport.read(date);},append:command=>{require(same(commands[command.expectedVersion-b.baseVersion],command));return transport.append(command);}}};
}
