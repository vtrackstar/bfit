// Synthetic private-operation policy only. Does not authenticate, verify entitlements, enforce isolation, send or store anything.
export function authorizeFixture(request,authority){
 const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,70}$/.test(x);
 const deny=reason=>({allow:false,reason});
 if(!request||!authority||authority.verified!==true||authority.fresh!==true||authority.online!==true||!id(authority.actor)||!id(authority.tenant)||!id(request.tenant)||!id(request.owner)||request.tenant!==authority.tenant)return deny("identity or tenant not verified");
 const actions=["read-own-log","export-own-log","read-plan","submit-checkin","coach-review","deliver-review"];
 if(!actions.includes(request.action)||request.publicOrigin!==false||request.privateCache!==false||request.revisionMatched!==true)return deny("invalid private operation");
 const client=authority.role==="client"&&authority.actor===request.owner;
 const coach=authority.role==="coach"&&Array.isArray(authority.assignedClients)&&authority.assignedClients.includes(request.owner);
 if(["read-own-log","export-own-log"].includes(request.action))return client?{allow:true,scope:"own personal records only"}:deny("not record owner");
 if(request.action==="read-plan")return client&&authority.contentRight==="verified"?{allow:true,scope:"approved plan only"}:deny("content right unavailable");
 if(authority.service!=="active"||authority.termsMatched!==true||authority.paymentVerified!==true)return deny("service authority unavailable");
 if(request.action==="submit-checkin")return client&&request.consent===true&&request.recipientMatched===true&&request.selectionReviewed===true?{allow:true,scope:"selected check-in only"}:deny("sharing not verified");
 if(!coach||request.evidenceMatched!==true||request.safetyClear!==true||request.humanApproved!==true)return deny("owner review required");
 if(request.action==="deliver-review"&&(request.recipientMatched!==true||request.deliveryState!=="not-sent"||request.claimVerified!==true))return deny("delivery needs reconciliation");
 return {allow:true,scope:"fictional approved review only"};
}
function testAuthority(){
 const base={tenant:"fixture-tenant-a",owner:"fixture-client-a",publicOrigin:false,privateCache:false,revisionMatched:true,action:"read-own-log",consent:true,recipientMatched:true,selectionReviewed:true,evidenceMatched:true,safetyClear:true,humanApproved:true,deliveryState:"not-sent",claimVerified:true};
 const client={verified:true,fresh:true,online:true,actor:base.owner,tenant:base.tenant,role:"client",assignedClients:[],service:"active",termsMatched:true,paymentVerified:true,contentRight:"verified"};
 const coach={...client,actor:"fixture-coach-a",role:"coach",assignedClients:[base.owner]};
 const cases=[];const t=(n,r,a,w)=>{const result=authorizeFixture({...base,...r},{...client,...a});cases.push({name:n,pass:result.allow===w});};
 t("own logs",{}, {},true);t("own export after ended",{action:"export-own-log"},{service:"ended",paymentVerified:false,contentRight:"unknown"},true);
 t("other client's logs",{owner:"fixture-client-b"},{},false);t("other tenant",{tenant:"fixture-tenant-b"},{},false);t("coach not own exporter",{action:"export-own-log"},coach,false);
 for(const [n,p] of [["identity unknown",{verified:false}],["stale authority",{fresh:false}],["offline private operation",{online:false}],["unknown role",{role:"other"}]])t(n,{},p,false);
 for(const [n,p] of [["public origin",{publicOrigin:true}],["origin unknown",{publicOrigin:undefined}],["private cache",{privateCache:true}],["cache unknown",{privateCache:undefined}],["stale revision",{revisionMatched:false}],["unknown action",{action:"edit-terms"}]])t(n,p,{},false);
 t("approved content right",{action:"read-plan"},{service:"ended"},true);t("no assumed right from payment",{action:"read-plan"},{contentRight:"unknown"},false);
 t("check-in consent",{action:"submit-checkin"},{},true);
 for(const [n,p] of [["no consent",{consent:false}],["wrong recipient",{recipientMatched:false}],["selection changed",{selectionReviewed:false}]])t(n,{action:"submit-checkin",...p},{},false);
 for(const [n,p] of [["ended",{service:"ended"}],["disputed",{paymentVerified:false}],["terms mismatch",{termsMatched:false}],["unknown service",{service:"unknown"}]])t(n,{action:"submit-checkin"},p,false);
 t("assigned owner review",{action:"coach-review"},coach,true);
 t("unassigned coach",{action:"coach-review"},{...coach,assignedClients:[]},false);
 t("wrong tenant coach",{action:"coach-review"},{...coach,tenant:"fixture-other"},false);
 t("client cannot approve",{action:"coach-review"},client,false);
 for(const [n,p] of [["no human approval",{humanApproved:false}],["stale evidence",{evidenceMatched:false}],["safety hold",{safetyClear:false}]])t(n,{action:"coach-review",...p},coach,false);
 t("approved fixture delivery",{action:"deliver-review"},coach,true);
 for(const [n,p] of [["uncertain send",{deliveryState:"uncertain"}],["already sent",{deliveryState:"sent"}],["missing claim",{claimVerified:false}],["wrong delivery recipient",{recipientMatched:false}]])t(n,{action:"deliver-review",...p},coach,false);
 return {total:cases.length,passed:cases.filter(x=>x.pass).length,failed:cases.filter(x=>!x.pass)};
}
const result=testAuthority();console.log(JSON.stringify(result,null,2));if(result.failed.length)process.exitCode=1;
