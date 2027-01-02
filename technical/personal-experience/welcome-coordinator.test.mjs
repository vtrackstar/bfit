import assert from "node:assert/strict";
import {createEntryCoordinator} from "./welcome-coordinator.mjs";
import {protectedKeys} from "./welcome-dialog.mjs";
// All-clear signals are explicit fictional fixture evidence, not a runtime fallback.
const clear=Object.fromEntries(protectedKeys.map(k=>[k,false]));
const event={event:"foreground",firstVisit:false,nowMs:3600000,lastExitMs:0,localDay:"2026-12-23",lastExitDay:"2026-12-23"};
let n=0;
function eq(a,b){assert.deepEqual(a,b);n++;}
let revision=0,opens=0,closes=0,flags={},reader=null;
const observation=()=>({epoch:revision,visible:true,enabled:true,ready:true,directDestination:false,signals:clear,...flags});
const controller=createEntryCoordinator({readObservation:()=>reader?reader():observation(),readEpoch:()=>revision,open:()=>{opens++;return true;},close:()=>{closes++;}});
eq(await controller.request(event),true);eq(await controller.request(event),false);eq(opens,1);
// Changing the host epoch must close the already-open dialog.
revision++;eq(controller.revalidate(),false);eq(closes,1);
// Missing or protected context must not open the entry dialog.
for(const override of [{visible:false},{visible:undefined},{ready:false},{enabled:false},{directDestination:true},{signals:{}},{signals:{...clear,workout:true}},{signals:{...clear,otherTab:undefined}},{epoch:0}]){
 flags=override;eq(await controller.request(event),false);
}
flags={};eq(await controller.request({...event,nowMs:3599999}),false);eq(await controller.request({...event,localDay:"2026-02-30"}),false);
let release;
reader=()=>new Promise(r=>{release=r;});
// Hold the asynchronous observation until after a host epoch change to verify stale-result refusal.
let pending=controller.request(event);const stale=observation();revision++;release(stale);eq(await pending,false);
pending=controller.request(event);controller.invalidate();release(observation());eq(await pending,false);
let r1,r2;reader=()=>new Promise(r=>{if(!r1)r1=r;else r2=r;});
// Resolve competing requests out of order; only the most recent generation can open.
const first=controller.request(event),second=controller.request(event);r2(observation());eq(await second,true);r1(observation());eq(await first,false);eq(opens,2);
controller.dismiss();reader=()=>{throw Error("read unavailable")};eq(await controller.request(event),false);
// A disposed coordinator must remain inert even when valid observations are available.
reader=null;controller.dispose();eq(await controller.request(event),false);
const refused=createEntryCoordinator({readObservation:observation,readEpoch:()=>revision,open:()=>false,close:()=>{}});eq(await refused.request(event),false);
console.log("Welcome coordination: "+n+" assertions passed");
