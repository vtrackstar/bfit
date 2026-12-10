// Run only on a dedicated synthetic test origin; never on live BFit.
import * as q from "./device-queue.fixture.mjs";
export async function runChecks(s){
 let n=0;const ok=v=>{if(!v)throw Error("check "+n);n++;};const reject=async f=>{try{await f()}catch{return ok(true)}ok(false)};
 const cmd=(id,expectedVersion,type,extra)=>({id:"fixture-"+id,epoch:s.epoch,expectedVersion,type,...extra});
 const c=cmd("start",4,"start",{sessionId:"fixture-session"});
 await q.seed(s,4);await q.enqueue(s,c);ok((await q.read(s)).pending.length===1);
 await q.enqueue(s,c);ok((await q.read(s)).pending.length===1);
 await reject(()=>q.enqueue(s,{...c,sessionId:"fixture-other"}));await reject(()=>q.seed(s,4));
 await reject(()=>q.enqueue(s,cmd("stale",4,"start",{sessionId:"fixture-session"})));
 const next=cmd("extra",5,"add-extra",{sessionId:"fixture-session",line:{id:"fixture-line"},reason:"extra-set",replacesLineId:null,replacesBout:null});
 await q.enqueue(s,next);ok((await q.read(s)).pending.length===2);
 await reject(()=>q.acknowledge(s,{id:next.id,status:"applied",version:6}));
 await reject(()=>q.acknowledge(s,{id:c.id,status:"applied",version:9}));ok((await q.read(s)).base===4);
 ok((await q.read({...s,subject:"fixture-other"})).base===null);
 ok((await q.read({...s,epoch:s.epoch+1})).pending.length===0);
 await reject(()=>q.enqueue(s,cmd("cross",6,"log",{attempt:{tenant:s.tenant,subject:"fixture-other"}})));
 return n;
}
export async function checkReopen(s){
 let n=0;const ok=v=>{if(!v)throw Error("reopen "+n);n++;};
 const a=await q.read(s);ok(a.pending.length===2&&a.base===4);
 await q.acknowledge(s,{id:a.pending[0].id,status:"replayed",version:5});
 const b=await q.read(s);ok(b.pending.length===1&&b.base===5);
 const c={id:"fixture-race-a",epoch:s.epoch,expectedVersion:6,type:"start",sessionId:"fixture-session"};
 const results=await Promise.allSettled([q.enqueue(s,c),q.enqueue(s,{...c,id:"fixture-race-b"})]);
 ok(results.filter(x=>x.status==="fulfilled").length===1);ok((await q.read(s)).pending.length===2);return n;
}
