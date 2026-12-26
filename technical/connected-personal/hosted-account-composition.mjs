import {createHostedAccountCore} from "./hosted-account-core.mjs";
export {createConnectedRenewalRoute} from "./hosted-account-core.mjs";
import {createConnectedPersonalRuntime} from "./connected-personal-runtime.mjs";
import {createHostedPersonalWorker} from "./hosted-personal-worker.mjs";
export function createHostedAccountComposition(config={}){
 const core=createHostedAccountCore(config);
 if(!core)return null;
 const {origin,enrollmentEnabled=false,admissionMode="restricted-trial",admit}=config,{auth,resolveSession}=core;
 const mount=({catalog,openHistory,openReport,openInitial,openSync,deviceTransactionFence,billing=null}={})=>{
  const connected=createConnectedPersonalRuntime({enabled:true,origin,catalog,auth,resolveSession,openHistory,openReport,openInitial,openSync,readDeviceGrant:billing?.grant,deviceTransactionFence,resolveMembership:billing?.resolveMembership,openBilling:billing?.openBilling,canEnroll:()=>enrollmentEnabled===true&&admissionMode==="public"?admit():false});
  return createHostedPersonalWorker({origin,connected,billing});
 };

 return Object.freeze({...core,mount});
}
