// Deterministic queue concurrency and failure tests, no real records.
import assert from "node:assert/strict";
import {createDraftQueue} from "./coalesced-draft-queue.fixture.mjs";
let checks=0;const check=(x,n)=>{assert(x,n);checks++};
function fixture(){
 let form={rep:""},seq=0,permitted=true;const timers=new Map(),writes=[],states=[],settlers=[];
 const queue=createDraftQueue({capture:()=>form,persist:async v=>{writes.push(v);return new Promise(r=>settlers.push(r));},canSave:()=>permitted,onState:s=>states.push(s),schedule:f=>{timers.set(++seq,f);return seq;},cancel:id=>timers.delete(id)});
 return {queue,edit:v=>{form={rep:v};queue.changed();},writes,states,settlers,timers,deny:()=>{permitted=false;}};
}
{
 const f=fixture();f.edit("1");f.edit("2");f.edit("3");
 check(f.timers.size===1,"coalesced timer");check(f.writes.length===0,"no immediate write");
 const run=f.queue.flush();check(f.writes[0].rep==="3","latest edit captured");
 f.edit("4");f.edit("5");check(f.writes.length===1,"no concurrent writer");
 f.settlers.shift()(true);await run;check(f.timers.size===1,"newest pending scheduled");
 const drain=f.queue.drain();await Promise.resolve();check(f.writes[1].rep==="5","drain uses latest capture");
 f.settlers.shift()(true);check(await drain,"confirmed drain");check(!f.queue.inspect().pending,"no pending after drain");check(f.states.at(-1)==="saved","confirmed status");
}
{
 const f=fixture();f.edit("2");const p=f.queue.flush();f.edit("3");f.settlers.shift()(false);
 check(!await p,"failure not success");check(f.queue.inspect().held,"failure holds");check(f.queue.inspect().pending,"latest retained");check(!await f.queue.drain(),"no final submission after unconfirmed save");check(f.writes.length===1&&f.timers.size===0,"no retry");check(f.states.at(-1)==="review","accurate failure");
}
{
 const f=fixture();f.edit("1");f.deny();check(!await f.queue.flush(),"safety denied");check(f.writes.length===0,"no unsafe save");
}
{
 const f=fixture();f.edit("1");const p=f.queue.flush();f.queue.stop();f.settlers.shift()(true);
 check(!await p,"stop not save acknowledgement");check(f.states.at(-1)==="review","no misleading post-stop confirmation");check(!await f.queue.drain(),"stop blocks drain");
}
{
 const f=fixture();f.edit("1");f.queue.dispose();check(f.timers.size===0,"close cancels timer");check(!await f.queue.drain(),"no implicit close persistence");
}
console.log(JSON.stringify({checks,expected:22,releaseAdmission:false}));assert.equal(checks,22);
