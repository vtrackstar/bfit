import assert from "node:assert/strict";
import vm from "node:vm";
import {presentEntryWorker} from "./welcome-worker-evidence.mjs";
const scope="https://bfit-app.trainwithbfit.workers.dev/bfit/app/";
const source='self.addEventListener("message",event=>{const port=event.ports?.[0],data=event.data;\n if(!port||event.source?.url!==new URL("install/download.html",prefix).href)return;\n legacy++;});';
const transformed=presentEntryWorker(source);assert.throws(()=>presentEntryWorker(transformed));
let handler,windows=[],registration={},failure=false;
const self={registration,clients:{async matchAll(options){assert.equal(options.type,"window");assert.equal(options.includeUncontrolled,true);if(failure)throw Error("unavailable");return windows;}},addEventListener(_type,fn){handler=fn;}};
const context={self,URL,prefix:new URL(scope),legacy:0};vm.runInNewContext(transformed,context);
const client={id:"one",type:"window",url:scope+"app/index.html"};
async function ask(source=client,kind="bfit-entry-window-evidence-v1"){
 let response=null,closed=false,pending=null;
 handler({source,data:{kind},ports:[{postMessage(x){response=x;},close(){closed=true;}}],waitUntil(p){pending=p;}});
 if(pending)await pending;
 return {value:response?.soleWindow??null,closed,keys:response?Object.keys(response).sort().join(","):""};
}
windows=[client];assert.equal((await ask()).value,true);assert.equal((await ask()).keys,"kind,soleWindow");
for(const state of [[],[client,{id:"two",url:scope+"app/programs.html"}],[{...client,id:"different"}],[{...client,url:scope+"app/index.html#today"}]]){windows=state;assert.equal((await ask()).value,false);}
windows=[client];registration.waiting={};assert.equal((await ask()).value,false);delete registration.waiting;
registration.installing={};assert.equal((await ask()).value,false);delete registration.installing;
failure=true;assert.equal((await ask()).value,false);failure=false;
assert.equal((await ask({...client,url:scope+"app/programs.html"})).value,null);
assert.equal((await ask({...client,type:"worker"})).value,null);
await ask({...client,url:scope+"install/download.html"},"legacy");assert.equal(context.legacy,1);
console.log("Worker entry window evidence and original manager boundary passed");
