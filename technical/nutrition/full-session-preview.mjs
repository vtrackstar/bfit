import {openSampleSession} from "./shared-session.fixture.mjs";
import {day as habitDay} from "./habit-core.mjs";
const $=id=>document.getElementById(id);
if(location.hostname!=="127.0.0.1"||location.protocol!=="http:")$("unavailable").hidden=false;
else{
 const date=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");};
 const persistent=new URLSearchParams(location.search).get("persistent")==="1";
 let session,referenceFoods=null;
 const useReference=persistent&&new URLSearchParams(location.search).get("reference")==="1";
 if(persistent){
  try{
   const authority=await import("./.common-authority-test-only.mjs");
   const {openPersistentSession}=await import("./persistent-session.mjs");
   const data=await fetch("./nutrition-habits.json").then(r=>{if(!r.ok)throw Error("catalog");return r.json();});
   if(useReference){
    const reference=await fetch("./.usda-device-test-only.json",{cache:"no-store"}).then(r=>{if(!r.ok)throw Error("reference catalog");return r.json();});
    if(reference.schema!==1||reference.status!=="diagnostic-reference-candidates"||reference.releaseAdmission!==false||!Array.isArray(reference.foods)||reference.foods.length!==125||new Set(reference.foods.map(f=>f.id)).size!==125||reference.foods.some(f=>f.source?.kind!=="reference"||!/^usda-\d+$/.test(f.id)))throw Error("reference catalog");
    referenceFoods=reference.foods;
   }
   const owner="full-fictional-session",ctx=()=>({owner,actor:owner,verified:true,fresh:true,nutritionEnabled:true,namespaceAdmitted:true,deletionPending:false,favoriteSchemaAdmitted:true,today:date(),catalog:data.habits,foodRefs:referenceFoods?referenceFoods.map(({id,version})=>({id,version})):["sample-rice","sample-chicken","sample-drink","sample-beans"].map(id=>({id,version:"v1"}))});
   const inspect=()=>authority.inspectFixture(indexedDB);
   let current=await inspect();
   if(current.status==="missing"){await authority.initializeFixture(indexedDB,true,[]);current=await inspect();}
   if(current.status!=="ready")throw Error("authority");
   const store=openPersistentSession({inspect,mutate:p=>authority.mutateFixture(indexedDB,p),context:ctx,receiptId:()=>crypto.randomUUID()});
   const existing=await store.read();
   if(!existing.bundle){const result=await store.apply({initialize:true,expectedRevision:existing.sharedRevision,expectedBundleRevision:0});if(!result.ok)throw Error("initialize");}
   session={read:store.read,apply:(expected,revision,command)=>store.apply({expectedRevision:expected,expectedBundleRevision:revision,command})};
   // Owner-only fictional local record controls. Never clear the shared database.
   const {createNutritionExportReview}=await import("./nutrition-owner-export.mjs");
   const {reviewLocalNutritionDeletion,prepareLocalNutritionDeletion}=await import("./local-nutrition-delete.mjs");
   const lifecycle=()=>({...ctx(),tenant:"fictional-local",sessionEpoch:0,accessGeneration:0,ownerExportAdmitted:true,accountFenced:false,localDeleteAdmitted:true,localOnly:true});
   const exporter=createNutritionExportReview({readContext:lifecycle,inspectAuthority:inspect});
   const controls=document.createElement("section");controls.setAttribute("aria-label","Local nutrition records");
   const heading=document.createElement("h2");heading.textContent="Local nutrition records";controls.append(heading);
   const message=document.createElement("p");message.setAttribute("role","status");controls.append(message);
   const {nutritionCapacity}=await import("./nutrition-local-adapter.mjs");
   const capacity=document.createElement("p");capacity.id="nutrition-capacity";capacity.setAttribute("role","status");capacity.hidden=true;controls.append(capacity);
   async function refreshCapacity(){
    try{
     const {bundle}=await store.read(),state=nutritionCapacity(bundle,owner);
     capacity.dataset.level=state.level;
     capacity.hidden=state.level==="normal";
     capacity.textContent=state.level==="normal"?"":state.level==="approaching"?"Nutrition storage is getting full. Download a private copy of your records from this page.":"Nutrition storage is nearly full. Download a private copy of your records before adding more. Existing records are not automatically deleted.";
    }catch{capacity.dataset.level="unavailable";capacity.hidden=false;capacity.textContent="Storage capacity could not be checked. Review your records before adding more.";}
   }
   const apply=session.apply;
   session.apply=async(...args)=>{const result=await apply(...args);await refreshCapacity();return result;};
   await refreshCapacity();
   let dataBusy=false;
   const action=(label,id,fn)=>{const b=document.createElement("button");b.type="button";b.id=id;b.textContent=label;b.onclick=async()=>{if(dataBusy)return;dataBusy=true;try{await fn();}catch{message.textContent="Records need review. No automatic retry.";}finally{dataBusy=false;}};controls.append(b);};
   action("Download nutrition records","export-local-nutrition",async()=>{
    const review=await exporter.review();
    if(review.status!=="export-preview")throw Error("review");
    if(!confirm("Download an unencrypted copy of your current local nutrition records? Keep it private.")){exporter.reset();return;}
    const result=await exporter.confirm({...review.preview,explicit:true});
    if(result.status!=="owner-export-candidate")throw Error("export");
    const a=document.createElement("a"),url=URL.createObjectURL(new Blob([result.raw],{type:"application/json"}));
    a.href=url;a.download="bfit-fictional-nutrition.json";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
    message.textContent="Local nutrition download requested.";
   });
   action("Clear local nutrition records","clear-local-nutrition",async()=>{
    const before=await inspect();
    if(before.status!=="ready")throw Error("authority");
    const review=reviewLocalNutritionDeletion(before.snapshot,lifecycle());
    if(!confirm("Clear food entries, saved foods, recipes and nutrition habits on this browser? Workout records and downloaded copies are not affected."))return;
    const fresh=await inspect();
    if(fresh.status!=="ready")throw Error("authority");
    const result=await authority.mutateFixture(indexedDB,prepareLocalNutritionDeletion(fresh.snapshot,lifecycle(),{...review,explicit:true},crypto.randomUUID()));
    if(!result.ok)throw Error("clear");
    const after=await store.read();
    if(after.sharedRevision!==result.revision||after.bundle.revision!==result.bundleRevision||after.bundle.nutrition.diary.entries.length||after.bundle.habits.habits.length)throw Error("readback");
    exporter.reset();message.textContent="Local nutrition records cleared.";await refreshCapacity();
    for(const frame of document.querySelectorAll("iframe"))if(frame.contentWindow)frame.contentWindow.dispatchEvent(new frame.contentWindow.Event("bfit-sample-refresh"));
    await summary();
   });
   $("workspace").append(controls);
   document.querySelector("main > p").textContent="Fictional persistent diagnostic only. Sample records survive reload on this browser. No real personal information.";
  }catch{$("unavailable").hidden=false;throw Error("Persistent diagnostic unavailable");}
 }else session=openSampleSession("full-fictional-session");

 const frames={diary:$("diary-frame"),habit:$("habit-frame")};
 window.bfitFullSample=Object.freeze({connect(child,domain){
  if(!Object.hasOwn(frames,domain)||frames[domain].contentWindow!==child)return null;
  return Object.freeze({persistent,referenceFoods:domain==="diary"&&referenceFoods?structuredClone(referenceFoods):null,read:()=>session.read(),apply:(expected,revision,command,context)=>{
   const allowed=domain==="diary"?["diary","diary-with-library","save-library","favorite"]:["habit"];
   if(!allowed.includes(command?.type))return {ok:false,error:"wrong-domain"};
   return session.apply(expected,revision,command,{today:date(),catalog:context?.catalog,foodRefs:["sample-rice","sample-chicken","sample-drink","sample-beans"].map(id=>({id,version:"v1"}))});
  }});
 }});
 async function summary(){const b=(await session.read()).bundle,d=date();$("food-count").textContent="Food entries today: "+b.nutrition.diary.entries.filter(e=>e.date===d).length;$("habit-count").textContent="Habit check-ins marked done: "+habitDay(b.habits,d).filter(h=>h.status==="done").length;}
 function show(key){
  for(const name of ["diary","habit","summary"]){$(name+"-tab").setAttribute("aria-pressed",String(name===key));if(name==="summary")$("summary").hidden=key!==name;else frames[name].hidden=key!==name;}
  if(key==="summary")void summary().catch(()=>{$("food-count").textContent="Records unavailable";$("habit-count").textContent="";});else frames[key].contentWindow?.dispatchEvent(new frames[key].contentWindow.Event("bfit-sample-refresh"));
 }
 for(const name of ["diary","habit","summary"])$(name+"-tab").addEventListener("click",()=>show(name));
 $("workspace").hidden=false;frames.diary.src="./diary-preview.html?shared=1";frames.habit.src="./habit-preview.html?shared=1";
}
