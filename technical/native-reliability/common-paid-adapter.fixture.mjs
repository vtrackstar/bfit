// Same transaction authority as native Pistol fixture. Actual paid guard injected from pinned source.
import {initializeFixture,mutateFixture,exportFixture} from "./common-transaction.fixture.mjs";
export async function openSyntheticPaidAuthority({indexedDB,plan,createLedger,createGuard,fixtureConfirmed=false}){
 if(fixtureConfirmed!==true||!plan?.plan_instance_id?.startsWith("synthetic-")||!plan?.plan_version?.startsWith("synthetic-")||typeof createLedger!=="function"||typeof createGuard!=="function")throw Error("Fictional paid authority only");
 let unavailable=false;
 async function perform(method,args,revision){
  if(unavailable)throw Error("Fixture authority unavailable");
  if(!["inspect","begin","finish","report","abandon","requestReview","restore"].includes(method)||!Array.isArray(args))throw Error("Unknown fixture operation");
  if(method==="report"&&(args.length!==1||!["pain","unsure","urgent"].includes(args[0])))throw Error("Invalid fictional safety report");
  try{return await mutateFixture(indexedDB,{expectedRevision:revision,allowStaleSafety:["inspect","report"].includes(method),decide:storage=>{
   const nativeLedger=createLedger(storage);let reportConfirmed=false;
   const ledger={...nativeLedger,report(...a){const r=nativeLedger.report(...a);reportConfirmed=r?.ok===true&&r?.blocked===true;return r;}};
   const guard=createGuard({plan,storage,ledger});
   let result;try{result=guard[method](...args);}catch(e){return {ok:false,value:null,error:String(e)};}
   const suspect=!!result?.error||method==="report"&&(!reportConfirmed||result?.blocked!==true)||(["begin","finish","restore"].includes(method)&&result?.blocked===true);
   return {ok:!suspect,value:suspect?null:result,error:suspect?"Fixture evidence needs review":null,quarantine:suspect};
  }});}catch(e){unavailable=true;throw e;}
 }
 return Object.freeze({perform,close:()=>{unavailable=true;},exportEvidence:choice=>exportFixture(indexedDB,choice)});
}
export const initializeSyntheticAuthority=initializeFixture;
