// Isolated, fictional session harness. Not the app's durable transaction authority.
import {decision,readBundle} from "./nutrition-local-adapter.mjs";
export function openSampleSession(owner){
 const rows=new Map([["bfit-workout-v1:sample-sentinel","unchanged"]]);let revision=0;
 const readonly={getItem:key=>rows.get(key)??null};
 function write(expected,decide,{simulateFailure=false}={}){
  if(expected!==revision)return {ok:false,error:"stale-shared"};
  const scratch=new Map(rows),storage={getItem:key=>scratch.get(key)??null,setItem:(key,value)=>scratch.set(key,value)};
  const result=decide(storage);
  if(!result.ok)return result;
  if(simulateFailure)return {ok:false,error:"sample-save-failed"};
  if(scratch.get("bfit-workout-v1:sample-sentinel")!=="unchanged")throw Error("unexpected unrelated change");
  rows.clear();for(const [key,value] of scratch)rows.set(key,value);
  revision++;
  return {...result,sharedRevision:revision};
 }
 const init=write(0,decision({owner,expectedBundleRevision:0,initialize:true}));if(!init.ok)throw Error("initialization");
 return {
  read:()=>({sharedRevision:revision,bundle:readBundle(readonly,owner)}),
  apply:(expected,expectedBundleRevision,command,context,options)=>write(expected,decision({owner,expectedBundleRevision,command,today:context?.today,catalog:context?.catalog,foodRefs:context?.foodRefs}),options)
 };
}
