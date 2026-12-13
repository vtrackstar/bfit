import {createDurableClient} from "./durable-workspace-client.fixture.mjs";
export async function runSyntheticTests(){
 const scope={tenant:"fixture-team",subject:"fixture-owner",epoch:1},date="2027-09-01",stored=new Map();let version=0,serial=0,n=0,mode="",readFailure=false,appendCalls=0;
 const ok=(x,msg="")=>{if(!x)throw Error("client "+n+" "+msg);n++;};
 const transport={
  async read(d){if(readFailure)throw Error("read");return {status:"fixture-workspace-report",scope:mode==="wrong-scope"?{...scope,subject:"fixture-other"}:scope,version,day:{date:d}};},
  async append(c){appendCalls++;const old=stored.get(c.id);
   if(old){if(JSON.stringify(old.command)!==JSON.stringify(c))throw Error("changed retry");return {status:"replayed",scope,commandId:c.id,version:old.version};}
   if(c.expectedVersion!==version)return {status:"rejected",scope,commandId:c.id};
   stored.set(c.id,{command:c,version:++version});
   if(mode==="lost"){mode="";throw Error("lost receipt");}
   if(mode==="wrong-receipt"){mode="";return {status:"applied",scope,commandId:"fixture-other",version};}
   return {status:"applied",scope,commandId:c.id,version};
  }
 };
 const make=()=>createDurableClient({scope,transport,newId:()=>"fixture-command-"+(++serial)}),c=make(),fields={date};
 ok((await c.submit("pause",fields,0)).status==="review");ok((await c.read(date)).status==="loaded");
 ok((await c.submit("pause",{...fields,scope},0)).status==="review");ok((await c.submit("pause",fields,1)).status==="review");
 mode="lost";ok((await c.submit("pause",fields,0)).status==="review");ok(c.state().status==="save-unconfirmed"&&version===1);const pending=c.state().pending.command;
 ok((await c.read(date)).status==="review");ok((await c.submit("pause",fields,0)).status==="review");
 ok((await c.retry()).status==="saved");ok(version===1&&stored.get(pending.id).command.id===pending.id&&c.state().snapshot.version===1);
 readFailure=true;ok((await c.submit("pause",fields,1)).status==="review");ok(c.state().status==="saved-refresh-required"&&c.state().pending.receipt.version===2);
 const calls=appendCalls;readFailure=false;ok((await c.retry()).status==="saved");ok(appendCalls===calls&&c.state().snapshot.version===2);
 const other=make();ok((await other.read(date)).status==="loaded");ok((await c.submit("pause",fields,2)).status==="saved");ok((await other.submit("pause",fields,2)).status==="review");ok(other.state().status==="conflict");
 ok((await other.retry()).status==="review");ok((await other.reviewConflict(false)).status==="review");ok((await other.reviewConflict(true)).status==="loaded");ok(other.state().snapshot.version===3&&version===3);
 mode="wrong-receipt";ok((await c.submit("pause",fields,3)).status==="review");ok(c.state().status==="save-unconfirmed");ok((await c.retry()).status==="saved"&&version===4);
 mode="wrong-scope";ok((await c.read(date)).status==="review"&&c.state().snapshot===null);ok((await c.submit("pause",fields,4)).status==="review");
 mode="";ok((await c.read(date)).status==="loaded");const v=c.state();v.snapshot.version=100;ok(c.state().snapshot.version===4);
 const a=c.submit("pause",fields,4),b=c.submit("pause",fields,4);ok((await b).status==="review");ok((await a).status==="saved"&&version===5);
 // An unavailable refresh must not erase the observed online watermark.
 const committed=version;
 readFailure=true;ok((await c.read(date)).status==="review"&&c.state().snapshot===null);
 readFailure=false;version=committed-1;
 ok((await c.read(date)).status==="review"&&c.state().snapshot===null,"stale refresh after read failure");
 ok((await c.submit("pause",fields,version)).status==="review","no save from stale report");
 version=committed;ok((await c.read(date)).status==="loaded");
 return n;
}
