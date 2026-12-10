import assert from "node:assert/strict";
import {createTimer,viewTimer,transitionTimer} from "./durable-guidance-timer.fixture.mjs";
const identity={tenant:"fixture-team",subject:"fixture-owner",device:"fixture-device",packet:"fixture-packet",session:"fixture-session",line:"fixture-line",timer:"fixture-timer",epoch:1,bout:1};
const step=(t,type,now)=>transitionTimer(t,{type,now,revision:t.revision});
let t=createTimer(identity,[{kind:"work",ms:1000},{kind:"rest",ms:2000}]);
assert.equal(viewTimer(t,100).remaining,1000);
t=step(t,"start",100);
assert.equal(viewTimer(t,600).remaining,500);
assert.throws(()=>transitionTimer(t,{type:"pause",now:600,revision:0}));
t=step(t,"pause",600);
assert.equal(viewTimer(t,10000).elapsed,500);
t=JSON.parse(JSON.stringify(t));
t=step(t,"resume",10000);
assert.equal(viewTimer(t,10499).remaining,1);
assert.equal(viewTimer(t,10500).status,"expired");
assert.throws(()=>step(t,"pause",10500));
t=step(t,"next",10500);
assert.equal(t.index,1);
assert.equal(viewTimer(t,12000).remaining,2000);
t=step(t,"start",12000);
assert.equal(viewTimer(t,11999).status,"clock-review");
t=step(t,"hold",11999);
assert.equal(t.status,"clock-review");
t=step(t,"review",12000);
t=step(t,"resume",12000);
assert.equal(viewTimer(t,14000).status,"expired");
t=step(t,"finish",14000);
assert.equal(t.status,"finished");
t=step(t,"reset",15000);
assert.equal(t.index,0);
assert.equal(viewTimer(t,15000).remaining,1000);
let s=step(createTimer(identity,[{kind:"elapsed",ms:null}]),"start",1);
assert.equal(viewTimer(s,1001).elapsed,1000);
assert.equal(viewTimer(s,1001).remaining,null);
assert.equal(viewTimer(s,86400002).status,"clock-review");
assert.throws(()=>createTimer({...identity,epoch:2},[{kind:"rest",ms:1}]));
assert.throws(()=>createTimer(identity,[{kind:"rest",ms:0}]));
console.log("Durable guidance timer boundary checks passed");

import {timerStoreTransition} from "./durable-guidance-timer-store.fixture.mjs";
const storage=(current,action)=>timerStoreTransition(identity,current,action);
let stored=storage(null,{type:"create",phases:[{kind:"rest",ms:5000}]});
assert.equal(stored.revision,0);
assert.throws(()=>storage(stored,{type:"create",phases:[{kind:"rest",ms:5000}]}));
stored=storage(stored,{type:"start",revision:0,now:1000});
let recovered=storage(JSON.parse(JSON.stringify(stored)),{type:"read"});
assert.deepEqual(recovered,stored);
assert.equal(viewTimer(recovered,3000).remaining,3000);
assert.throws(()=>storage(recovered,{type:"pause",revision:0,now:3000}));
assert.throws(()=>timerStoreTransition({...identity,device:"fixture-other"},recovered,{type:"read"}));
for(const bad of [{format:2},{anchor:null},{status:"unknown"},{index:9},{revision:-1},{elapsed:-1}]){
 assert.throws(()=>storage({...recovered,...bad},{type:"read"}));
}
recovered=storage(recovered,{type:"pause",revision:1,now:3000});
assert.equal(viewTimer(recovered,9000).remaining,3000);
assert.throws(()=>storage(recovered,{type:"delete",revision:2}));
assert.throws(()=>storage(recovered,{type:"delete",revision:1,confirmed:true}));
assert.equal(storage(recovered,{type:"delete",revision:2,confirmed:true}),null);
console.log("Timer store transition checks passed");

import {bindDownloadedTimer} from "./guidance-timer-workout-binding.fixture.mjs";
const scope={tenant:"fixture-team",subject:"fixture-owner",device:"fixture-device",epoch:1};
const packet={scope,baseVersion:4,downloadedAt:1000,captureDays:7,sessionId:"fixture-session",wasStarted:true,lines:[{id:"fixture-line"}],sequence:[{lineId:"fixture-line",bout:1},{lineId:"fixture-line",bout:2}]};
const batch={packet,localPaused:false,sealed:false,conflict:null,commands:[]};
const binding={scope,batch,sessionId:packet.sessionId,lineId:"fixture-line",bout:1,timerId:"fixture-timer",phases:[{kind:"rest",ms:5000}],now:2000};
const bound=bindDownloadedTimer(binding);
assert.equal(bound.identity.packet,"fixture-packet-4-1000");
assert.equal(bound.identity.bout,1);
assert.notEqual(bindDownloadedTimer({...binding,batch:{...batch,packet:{...packet,baseVersion:5}}}).identity.packet,bound.identity.packet);
for(const patch of [{sealed:true},{conflict:{}},{localPaused:true},{packet:{...packet,wasStarted:false}},{commands:[{sessionId:packet.sessionId,type:"close"}]},{commands:[{sessionId:packet.sessionId,type:"record",lineId:"fixture-line",bout:1}]},{packet:{...packet,scope:{...scope,subject:"fixture-other"}}},{additional:[{packet,localPaused:false}]}]){
 assert.throws(()=>bindDownloadedTimer({...binding,batch:{...batch,...patch}}));
}
for(const patch of [{bout:3},{lineId:"fixture-missing"},{now:999},{now:1000+7*86400000+1},{sessionId:"fixture-missing"}]){
 assert.throws(()=>bindDownloadedTimer({...binding,...patch}));
}
const second={...packet,sessionId:"fixture-second"};
assert.equal(bindDownloadedTimer({...binding,sessionId:second.sessionId,batch:{...batch,localPaused:true,additional:[{packet:second,localPaused:false}]}}).identity.session,second.sessionId);
assert.equal(bindDownloadedTimer({...binding,batch:{...batch,commands:[{sessionId:packet.sessionId,type:"record",lineId:"fixture-line",bout:2}]}}).identity.bout,1);
console.log("Workout-specific timer binding checks passed");
