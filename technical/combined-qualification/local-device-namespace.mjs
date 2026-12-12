// Device-local nutrition namespace. No account identity, network, new database,
// automatic migration or reset. The existing transactional authority owns data.
const PREFIX="bfit-nutrition-v1:";
const valid=v=>typeof v==="string"&&/^device-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(v);
export function localNutritionOwner(observed,{create=false,uuid=()=>crypto.randomUUID()}={}){
 const s=observed?.snapshot;
 if(observed?.status!=="ready"||s?.schema!==1||s.quarantined!==false||!Number.isSafeInteger(s.revision)||s.revision<0||!Array.isArray(s.rows))throw Error("Local records need review");
 const rows=s.rows.filter(r=>Array.isArray(r)&&typeof r[0]==="string"&&r[0].startsWith(PREFIX));
 if(rows.length>1)throw Error("Multiple nutrition namespaces need review");
 if(rows.length===1){
  const [key,raw]=rows[0],owner=key.slice(PREFIX.length);
  if(!valid(owner)||JSON.parse(raw)?.owner!==owner)throw Error("Existing nutrition namespace needs review");
  return {owner,existing:true,revision:s.revision};
 }
 if(create!==true)return null;
 const owner="device-"+uuid();if(!valid(owner))throw Error("Device namespace unavailable");
 return {owner,existing:false,revision:s.revision};
}
