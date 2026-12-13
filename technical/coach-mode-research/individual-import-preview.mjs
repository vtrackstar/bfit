// Narrow typed CSV -> individual occurrence publication; no raw XLSX inference.
// Trusted context must be derived from the stored occurrence, roster and rule.
import {createHash} from 'node:crypto';
const exact=(x,k)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(v=>Object.hasOwn(x,v));
const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,80}$/.test(x);
const sha=x=>createHash('sha256').update(x).digest('hex');
function individualImportPreview(csv,choices,context,approval,deps){
 const hold=()=>({status:"HOLD",draft:null,writeAuthorized:false});
 try{
  if(typeof csv!=="string"||Buffer.byteLength(csv)>4000000||!Array.isArray(choices)||!choices.length||choices.length>100||!exact(context,["tenant","program","lineage","version","occurrence","date","athlete","actor","rosterRevision","permissionRevision"])||![context.tenant,context.program,context.lineage,context.occurrence,context.athlete,context.actor].every(id))return hold();
  const r=deps.typedPlanTable("import",csv);
  if(r.status!=="REVIEW_REQUIRED")return hold();const s=r.state;
  if(s.scope.tenant!==context.tenant||s.scope.program!==context.program||s.scope.lineage!==context.lineage||s.revision!==context.version)return hold();
  const rows=s.rows.filter(x=>x.state==="active"&&x.prescription.date===context.date),selected=new Set(),blocks=[];
  for(const c of choices){
   if(!exact(c,["row","setCount","betweenSetsSeconds","sidePolicy","protocol"])||!id(c.row)||selected.has(c.row))return hold();
   const row=rows.find(x=>x.id===c.row);if(!row)return hold();selected.add(c.row);
   blocks.push({id:row.id,variants:[{id:"fixture-import-variant",checks:[],body:{prescription:row.prescription,setCount:c.setCount,betweenSetsSeconds:c.betweenSetsSeconds,sidePolicy:c.sidePolicy},protocol:c.protocol}]});
  }
  blocks.sort((a,b)=>{const x=a.variants[0].body.prescription,y=b.variants[0].body.prescription;return x.session.localeCompare(y.session)||x.order-y.order;});
  const publication={tenant:context.tenant,program:context.program,version:context.version,occurrence:context.occurrence,date:context.date,blocks};
  deps.validatePublication(publication,deps);
  const sourceDigest=sha(csv),challenge=sha(JSON.stringify(["bfit-individual-import-v1",context,sourceDigest,choices,publication]));
  const common={status:"REVIEW_REQUIRED",challenge,sourceDigest,athlete:context.athlete,selected:[...selected],omitted:rows.filter(x=>!selected.has(x.id)).map(x=>x.id),otherDateRows:s.rows.filter(x=>x.state==="active"&&x.prescription.date!==context.date).length,deletedRows:s.rows.filter(x=>x.state==="deleted").length,draft:null,writeAuthorized:false};
  if(approval===null)return common;
  if(!exact(approval,["challenge","confirm"])||approval.confirm!==true||approval.challenge!==challenge)return hold();
  return {...common,status:"REVIEWED_DRAFT_ONLY",draft:publication};
 }catch{return hold();}
}
export {individualImportPreview};
