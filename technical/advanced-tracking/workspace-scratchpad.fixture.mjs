// Small, best-effort device-only scratchpad for fictional workout forms and guidance timers.
// Never a journal, receipt, authorization, or automatic upload.
const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,62}$/.test(x);
const exact=(x,k)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(y=>Object.hasOwn(x,y));
const stamp=n=>Number.isSafeInteger(n)&&n>=0;
const copy=x=>JSON.parse(JSON.stringify(x));
const canon=x=>Array.isArray(x)?x.map(canon):x&&typeof x==="object"?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canon(x[k])])):x;
const same=(a,b)=>JSON.stringify(canon(a))===JSON.stringify(canon(b));
const TTL=7*86400000,MAX=100,MAX_BYTES=200000;
function scopeOK(s){return exact(s,["tenant","subject","device","epoch"])&&[s.tenant,s.subject,s.device].every(id)&&s.epoch===1;}
function targetOK(t){return exact(t,["mode","date","sessionId","lineId","bout","version","head","downloadedAt"])&&["online","offline"].includes(t.mode)&&/^\d{4}-\d{2}-\d{2}$/.test(t.date)&&id(t.sessionId)&&id(t.lineId)&&Number.isSafeInteger(t.bout)&&t.bout>=0&&t.bout<=1000&&stamp(t.version)&&(t.head===null||id(t.head))&&(t.mode==="online"?t.downloadedAt===null:stamp(t.downloadedAt));}
function valueOK(kind,v){return kind==="draft"?exact(v,["status","values"])&&["completed","partial","skipped","invalid"].includes(v.status)&&v.values&&typeof v.values==="object"&&!Array.isArray(v.values)&&Object.keys(v.values).length<=22&&Object.entries(v.values).every(([k,x])=>/^[a-z][a-z0-9_]{0,63}$/.test(k)&&typeof x==="string"&&x.length<=64):kind==="timer"&&exact(v,["elapsed","plan"])&&stamp(v.elapsed)&&v.elapsed<=86400000&&typeof v.plan==="string"&&v.plan.length<=100000;}
export function createScratchpad(scope,{storage,now=()=>Date.now()}={}){
 if(!scopeOK(scope))throw Error("scope");
 const key="bfit-fixture-scratch-v1:"+JSON.stringify([scope.tenant,scope.subject,scope.device,scope.epoch]);
 function read(){const raw=storage.getItem(key);if(raw===null)return [];if(raw.length>MAX_BYTES)throw Error("scratch limit");const a=JSON.parse(raw);if(!Array.isArray(a)||a.length>MAX||a.some(e=>!exact(e,["kind","target","value","savedAt"])||!targetOK(e.target)||!valueOK(e.kind,e.value)||!stamp(e.savedAt)))throw Error("scratch invalid");const t=now();if(!stamp(t))throw Error("clock");return a.filter(e=>e.savedAt<=t&&t-e.savedAt<=TTL);}
 function write(a){const raw=JSON.stringify(a);if(a.length>MAX||raw.length>MAX_BYTES)throw Error("scratch capacity");if(a.length)storage.setItem(key,raw);else storage.removeItem(key);}
 const find=(a,kind,target)=>a.find(e=>e.kind===kind&&same(e.target,target));
 return {
  get(kind,target){try{if(!targetOK(target))throw Error("target");return {ok:true,value:copy(find(read(),kind,target)?.value??null)};}catch{return {ok:false,value:null};}},
  put(kind,target,value,expected){try{if(!targetOK(target)||!valueOK(kind,value))throw Error("entry");const a=read(),prior=find(a,kind,target);if(!same(prior?.value??null,expected))return {ok:false,conflict:true};const next=a.filter(e=>e!==prior);next.push({kind,target:copy(target),value:copy(value),savedAt:now()});write(next);return {ok:true};}catch{return {ok:false};}},
  remove(kind,target,expected){try{const a=read(),prior=find(a,kind,target);if(!same(prior?.value??null,expected))return {ok:false,conflict:true};write(a.filter(e=>e!==prior));return {ok:true};}catch{return {ok:false};}},
  list(){try{return {ok:true,entries:copy(read())};}catch{return {ok:false,entries:[]};}},
  clear(confirmed){try{if(confirmed!==true)return false;storage.removeItem(key);return true;}catch{return false;}}
 };
}
// Never restore automatically into another result context. No timer/polling for typing.
export function bindScratchForm({scratch,target,status,inputs,form,el,button}){
 const message=el("p",null,{"role":"status"}),read=()=>({status:status.value,values:Object.fromEntries(inputs.map(([k,i])=>[k,i.value]))});
 const loaded=scratch.get("draft",target);let expected=loaded.value;
 function describe(t){message.textContent=t;}
 if(!loaded.ok)describe("Local draft storage unavailable. Save explicitly.");
 else if(expected){
  const b=button("Restore local typing",()=>{status.value=expected.status;for(const [k,i] of inputs)i.value=expected.values[k]??"";b.remove();describe("Local typing restored. Not recorded.");});
  form.append(b);
  describe("Unfinished local typing available. Restore or discard before entering new values.");
 }
 let blocked=!!expected;
 const restore=form.lastElementChild;if(blocked&&restore?.textContent==="Restore local typing")restore.addEventListener("click",()=>{blocked=false;});
 const discard=button("Discard local typing",()=>{const r=scratch.remove("draft",target,expected);if(r.ok){expected=null;blocked=false;if(restore?.textContent==="Restore local typing")restore.remove();describe("Local typing discarded.");}else describe("Local draft changed in another view or storage unavailable. Reopen to review.");});
 form.append(discard,message);
 const save=()=>{if(blocked){describe("Restore or discard the existing local typing before replacing it.");return;}const value=read(),r=scratch.put("draft",target,value,expected);if(r.ok){expected=value;describe("Unfinished typing saved on this device only.");}else describe("Local typing not saved. Use explicit save or reopen to review.");};
 form.addEventListener("input",save);form.addEventListener("change",save);
 return {clear(){const r=scratch.remove("draft",target,expected);if(r.ok)expected=null;return r.ok;},blocked:()=>blocked};
}
export function runSyntheticTests(){
 const mem=new Map(),storage={getItem:k=>mem.get(k)??null,setItem:(k,v)=>mem.set(k,v),removeItem:k=>mem.delete(k)};
 const scope={tenant:"fixture-team",subject:"fixture-owner",device:"fixture-device",epoch:1};let now=100,n=0;
 const a=createScratchpad(scope,{storage,now:()=>now}),b=createScratchpad(scope,{storage,now:()=>now});
 const t={mode:"online",date:"2027-09-01",sessionId:"fixture-session",lineId:"fixture-line",bout:1,version:4,head:null,downloadedAt:null};
 const v={status:"completed",values:{reps:"5",load:""}},w={status:"partial",values:{reps:"3"}};
 const ok=x=>{if(!x)throw Error("scratch "+n);n++;};
 ok(a.get("draft",t).value===null);ok(a.put("draft",t,v,null).ok);ok(b.get("draft",t).value.values.reps==="5");ok(!b.put("draft",t,w,null).ok);ok(a.put("draft",t,w,v).ok);ok(!b.remove("draft",t,v).ok);
 ok(a.get("draft",{...t,version:5}).value===null);ok(a.get("draft",{...t,head:"fixture-result"}).value===null);ok(a.get("draft",{...t,lineId:"fixture-revised"}).value===null);
 ok(createScratchpad({...scope,subject:"fixture-other"},{storage}).get("draft",t).value===null);
 ok(!a.put("draft",t,{status:"completed",values:{reps:5}},w).ok);ok(!a.clear(false));ok(a.list().entries.length===1);
 ok(a.put("timer",{...t,bout:0},{elapsed:1000,plan:"plan"},null).ok);ok(a.list().entries.length===2);ok(a.remove("draft",t,w).ok);ok(a.list().entries.length===1);
 now+=7*86400000+1;ok(a.list().entries.length===0);ok(a.clear(true));ok(mem.size===0);
 const broken=createScratchpad(scope,{storage:{getItem(){throw Error("blocked");}}});ok(!broken.get("draft",t).ok);ok(!broken.put("draft",t,v,null).ok);
 return n;
}
