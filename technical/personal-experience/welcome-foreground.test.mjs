import assert from "node:assert/strict";
import {createForegroundWelcome} from "./welcome-foreground.mjs";
let time=0,epoch=1,opened=0,closed=0,observationCalls=0;
const controller={},location={href:"https://bfit-app.trainwithbfit.workers.dev/bfit/app/app/index.html"};
// Fixture supplies complete host and authority evidence; it does not establish real browser inactivity.
const valid={location,visible:true,ready:true,enabled:true,soleWindow:true,canonicalToday:true,quietSurface:true,authorityIdle:true,timerCheckpointAbsent:true,epoch:1,revision:1,controller};
let read=async()=>({...valid,epoch});
const h=createForegroundWelcome({sample:()=>({nowMs:time,localDay:"2026-12-23"}),readEpoch:()=>epoch,readObservation:()=>{observationCalls++;return read();},open:()=>{opened++;return true;},close:()=>{closed++;}});
// A first visibility sample and a sub-hour return must not trigger record inspection.
assert.equal(h.observe("visible"),null);h.observe("hidden");time=3599999;assert.equal(h.observe("visible"),null);assert.equal(observationCalls,0);
// The exact-hour boundary requires two matching observations and only one opening.
h.observe("hidden");time+=3600000;const event=h.observe("visible");assert(event);assert.equal(await h.foreground(event),true);assert.equal(observationCalls,2);assert.equal(opened,1);assert.equal(await h.foreground(event),false);
h.dismiss();assert.equal(closed,1);
h.observe("visible");h.observe("hidden");time+=3600000;const next=h.observe("visible");assert(next);
// A competing window blocks automatic entry even if the local screen appears ready.
read=async()=>({...valid,soleWindow:false});assert.equal(await h.foreground(next),false);
// Reject authority revision or controller replacement between the two observations.
let calls=0;read=async()=>({...valid,revision:++calls});assert.equal(await h.foreground(next),false);
calls=0;read=async()=>({...valid,controller:++calls===1?controller:{}});assert.equal(await h.foreground(next),false);
read=async()=>{epoch++;return {...valid,epoch};};assert.equal(await h.foreground(next),false);epoch=1;
// Invalidation during a pending read must prevent a late dialog opening.
let resolve;read=()=>new Promise(r=>resolve=r);const pending=h.foreground(next);h.invalidate();resolve(valid);assert.equal(await pending,false);
read=async()=>{throw Error("unavailable");};assert.equal(await h.foreground(next),false);
h.dispose();assert.equal(await h.foreground(next),false);assert.equal(opened,1);
console.log("Foreground welcome lifecycle: exact hour, double observation, stale authority/controller and interruption refusal passed");
