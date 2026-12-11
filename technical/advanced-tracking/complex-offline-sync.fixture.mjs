// Isolated synthetic sync driver. Store must use atomic revision CAS and package identity.
// No auto rebase, no timer data, no live account or network endpoint selection.
const clone=x=>JSON.parse(JSON.stringify(x));
export async function syncComplexPackage({store,transport,confirmed}){
 if(confirmed!==true)return {status:'review'};
 try{
  let e=await store.read();
  if(!e?.package)return {status:'empty'};
  const packageId=e.package.packageId;
  const apply=async action=>{
   const next=await store.apply({...action,packageId,expectedRevision:e.revision});
   if(!next||next.revision!==e.revision+1)throw Error('unverified transition');
   e=next;
  };
  const result=()=>({status:'conflict',accepted:e.package.receipts.length,pending:e.package.entries.length-e.package.receipts.length});
  if(e.package.conflict)return result();
  if(!e.package.sealed)await apply({type:'seal',confirmed:true});
  while(e.package.receipts.length<e.package.entries.length){
   const command=clone(e.package.entries[e.package.receipts.length].command);
   const r=await transport.append(command);
   // Store reducer validates exact receipt scope, command identity and version.
   if(r?.status==='rejected'){await apply({type:'conflict',receipt:r});return result();}
   await apply({type:'receipt',receipt:r});
  }
  const accepted=e.package.entries.length,date=e.package.date;
  const report=await transport.read(date);
  await apply({type:'clear',report});
  if(e.package!==null)throw Error('clear not confirmed');
  return {status:'synced',accepted,version:report.version};
 }catch{return {status:'held',reason:'Retain pending package; review or retry exact commands.'};}
}
