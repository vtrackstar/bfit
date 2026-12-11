import {transition} from "./workspace-outbox.fixture.mjs";
import {createDurableClient} from "./durable-workspace-client.fixture.mjs";
export async function runSyntheticTests(){
 const scope={tenant:"fixture-team",subject:"fixture-owner",epoch:1},device={...scope,device:"fixture-browser"},date="2027-09-01";
 let item=null,version=0,serial=0,n=0,mode="",calls=0,failStorage=false,failRead=false;
 const ok=(x,msg="")=>{if(!x)throw Error("outbox "+n+" "+msg);n++;};
 const reject=fn=>{let failed=false;try{fn();}catch{failed=true;}ok(failed);};
 const apply=a=>{if(failStorage)throw Error("storage unavailable");const next=transition(device,item,a);if(a.type!=="read")item=next;return next;};
 const outbox={read:async()=>apply({type:"read"}),reserve:async(date,command)=>apply({type:"reserve",date,command}),receipt:async(id,receipt)=>apply({type:"receipt",id,receipt}),conflict:async(id,receipt)=>apply({type:"conflict",id,receipt}),clear:async(id,readVersion,confirmedConflict=false)=>apply({type:"clear",id,readVersion,confirmedConflict})};
 const stored=new Map();
 const transport={async read(d){if(failRead)throw Error("read");return {status:"fixture-workspace-report",scope,version,day:{date:d}};},async append(c){
  calls++;ok(item?.command.id===c.id,"persisted before transmission");
  if(mode==="before"){mode="";throw Error("network");}
  if(stored.has(c.id))return {status:"replayed",scope,commandId:c.id,version:stored.get(c.id)};
  if(c.expectedVersion!==version)return {status:"rejected",scope,commandId:c.id};
  stored.set(c.id,++version);
  if(mode==="after"){mode="";throw Error("lost response");}
  return {status:"applied",scope,commandId:c.id,version};
 }};
 const make=()=>createDurableClient({scope,transport,outbox,newId:()=>"fixture-command-"+(++serial)});
 const cmd={id:"fixture-test",epoch:1,expectedVersion:0,type:"pause",date};
 const entry=transition(device,null,{type:"reserve",date,command:cmd});
 ok(entry.receipt===null&&!entry.conflict);reject(()=>transition(device,entry,{type:"reserve",date,command:{...cmd,id:"fixture-other"}}));
 reject(()=>transition(device,entry,{type:"clear",id:cmd.id,readVersion:1}));
 reject(()=>transition(device,entry,{type:"receipt",id:cmd.id,receipt:{status:"applied",scope:{...scope,subject:"fixture-other"},commandId:cmd.id,version:1}}));
 reject(()=>transition(device,entry,{type:"receipt",id:cmd.id,receipt:{status:"applied",scope,commandId:cmd.id,version:2}}));
 reject(()=>transition(device,{...entry,receipt:false},{type:"read"}));reject(()=>transition(device,null,{type:"reserve",date,command:{...cmd,extra:true}}));
 let c=make();ok((await c.read(date)).status==="loaded");
 failStorage=true;ok((await c.submit("pause",{date},0)).status==="review");ok(calls===0&&item===null);
 failStorage=false;ok((await c.read(date)).status==="loaded");
 mode="before";ok((await c.submit("pause",{date},0)).status==="review");const first=item.command.id;ok(version===0&&item.receipt===null);
 c=make();ok((await c.read(date)).status==="review"&&c.state().pending.command.id===first);
 ok((await c.retry()).status==="saved"&&version===1&&item===null);
 mode="after";ok((await c.submit("pause",{date},1)).status==="review");const second=item.command.id;ok(version===2&&item.receipt===null);
 c=make();ok((await c.read(date)).status==="review"&&c.state().pending.command.id===second);
 ok((await c.retry()).status==="saved"&&version===2&&item===null);
 failRead=true;ok((await c.submit("pause",{date},2)).status==="review");ok(item.receipt.version===3&&version===3);
 c=make();ok((await c.read(date)).status==="review"&&c.state().status==="saved-refresh-required");
 const count=calls;failRead=false;ok((await c.retry()).status==="saved"&&calls===count&&item===null);
 const other=make();ok((await other.read(date)).status==="loaded");ok((await c.submit("pause",{date},3)).status==="saved");ok((await other.submit("pause",{date},3)).status==="review"&&item.conflict);
 c=make();ok((await c.read(date)).status==="review"&&c.state().status==="conflict");ok((await c.retry()).status==="review");
 ok((await c.reviewConflict(false)).status==="review"&&item.conflict);ok((await c.reviewConflict(true)).status==="loaded"&&item===null&&version===4);
 mode="before";ok((await c.submit("pause",{date},4)).status==="review");const pending=item.command.id;
 const blocked=make();ok((await blocked.read(date)).status==="review");ok((await blocked.submit("pause",{date},4)).status==="review"&&item.command.id===pending);
 ok((await c.retry()).status==="saved"&&version===5);return n;
}
