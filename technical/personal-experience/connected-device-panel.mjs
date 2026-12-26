// Online-only controls for the existing migration and sync controllers.
// Never collect or send backup passphrases, raw unselected records or tokens.
import {createConnectedDeviceLink,callConnectedInitial} from "../technical/connected-personal/connected-device-link.mjs";
import {createConnectedDeviceSync} from "../technical/connected-personal/connected-device-sync.mjs";
import {inspectGuestAuthority} from "../runtime/guest-record-authority.mjs";
const $=id=>document.getElementById(id);
const need=v=>{if(!v)throw Error("Review required");};
export function mountConnectedDevicePanel(){
 const actions=$("device-actions"),domainInput=$("device-domain"),controls=$("device-controls"),notice=t=>$("device-status").textContent=t;
 let link=null,sync=null,busy=false,generation=0;
 const domain=()=>domainInput.value,kind=()=>domain()==="training"?"training":"nutrition";
 const clear=()=>actions.replaceChildren();
 function element(tag,text){const node=document.createElement(tag);if(text!==undefined)node.textContent=text;actions.append(node);return node;}
 function button(text,fn){const b=element("button",text);b.type="button";b.onclick=()=>void run(fn);return b;}
 function input(label,type){const l=element("label",label),i=document.createElement("input");i.type=type;l.append(i);if(type==="password")i.autocomplete="new-password";return i;}
 function run(fn){if(busy)return;busy=true;const g=generation;domainInput.disabled=true;$("logout").disabled=true;for(const b of actions.querySelectorAll("button"))b.disabled=true;return Promise.resolve().then(()=>fn(g)).catch(()=>{if(g!==generation)return;clear();notice("Review required. Local records are unchanged unless a prior save was verified. Check recovery before retrying.");button("Check device status",render);}).finally(()=>{busy=false;domainInput.disabled=false;$("logout").disabled=false;for(const b of actions.querySelectorAll("button"))b.disabled=false;});}
 const currentScope=async()=>{const v=await callConnectedInitial("inventory");need(v.status==="initial-inventory-ready");return v.scope;};
 const verifyResult=(v,status)=>{need(v?.status===status);return v;};
 function counts(v){const n=Object.entries(v??{}).filter(([,n])=>Number.isSafeInteger(n)&&n>0);return n.length?n.map(([k,n])=>n+" "+k.replace(/([A-Z])/g," $1").toLowerCase()).join(" · "):"No additional records reported.";}
 async function render(g=generation){
  const d=domain();clear();const a=await link.readAttachment(d);if(g!==generation)return;
  if(a){notice("This device is linked for "+kind()+".");button("Review cloud sync",reviewSync);button("Recover interrupted sync",recoverSync);}
  else{notice("This device is not yet linked for "+kind()+".");button("Review device records",reviewLink);button("Recover initial transfer",recoverLink);}
 }
 async function reviewLink(g){
  const d=domain(),p=verifyResult(await link.preview(),"preview-ready");if(g!==generation)return;
  need(p[d]?.status==="reviewable");clear();
  const c=p.counts;
  element("p",d==="training"?c.programs+" programs · "+c.workoutAttempts+" workout attempts · "+c.guideRows+" guide records · "+c.routineRows+" routine records":c.diaryEntries+" diary entries · "+c.customFoods+" custom foods · "+c.recipes+" recipes · "+c.habits+" habits");
  element("p","Only the selected record type will be transferred. Save and reopen your encrypted backup first.");
  button("Confirm selected records",async g=>{
   const r=verifyResult(await link.review({ticket:p.ticket,selection:{training:d==="training",nutrition:d==="nutrition"},explicit:true}),"reviewed-local-only");if(g!==generation)return;
   clear();const pass=input("Choose backup passphrase (keep it somewhere safe)","password");pass.minLength=12;
   button("Create encrypted backup",async g=>{
    const phrase=pass.value;pass.value="";need(phrase.length>=12);
    const v=verifyResult(await link.createCheckpoint({reviewDigest:r.reviewDigest,passphrase:phrase,explicit:true}),"encrypted-checkpoint-generated");if(g!==generation)return;
    const url=URL.createObjectURL(new Blob([JSON.stringify(v.envelope,null,2)],{type:"application/json"})),a=document.createElement("a");a.href=url;a.download="bfit-device-backup-"+d+".json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
    clear();element("p","Reopen the downloaded backup to verify it before transferring records.");const file=input("Select saved encrypted backup","file");file.accept=".json,application/json";const again=input("Backup passphrase","password");
    button("Verify saved backup",async g=>{
     const phrase=again.value;again.value="";need(file.files?.length===1&&file.files[0].size<=40000000);
     verifyResult(await link.verifyCheckpoint({reviewDigest:r.reviewDigest,fileText:await file.files[0].text(),passphrase:phrase,explicit:true}),"checkpoint-bytes-verified");if(g!==generation)return;
     clear();notice("Backup verified.");button("Review account transfer",async g=>{
      const plan=verifyResult(await link.prepare(d),"initial-device-reviewed");if(g!==generation)return;
      clear();element("p",plan.rows+" selected record groups ready to transfer.");
      button("Confirm cloud transfer",async g=>{
       const result=await link.commit({request:plan.request,explicit:true});if(g!==generation)return;
       need(["initial-receipt-verified","initial-receipt-pending"].includes(result.status));
       await recoverLink(g);
      });
     });
    });
   });
  });
 }
 async function recoverLink(g){
  const d=domain(),v=await link.recover(d);if(g!==generation)return;clear();
  if(v.status==="already-attached")return render(g);
  if(!["attachment-reviewed","nutrition-attachment-reviewed"].includes(v.status)){notice("No verified transfer ready to link. If a transfer was interrupted, check again when connected.");button("Check device status",render);return;}
  notice("Cloud receipt verified. Link this device to the saved account records.");
  button("Confirm device link",async g=>{verifyResult(await link.attach({domain:d,reviewDigest:v.reviewDigest,explicit:true}),"device-linked");if(g===generation)await render(g);});
 }
 async function reviewSync(g){
  const d=domain(),v=await sync.prepare(d);if(g!==generation)return;clear();
  need(v.status==="device-sync-reviewed");element("p",counts(v.counts));button("Confirm cloud sync",async g=>{const result=await sync.commit({request:v.request,explicit:true});if(g!==generation)return;need(["receipt-verified-awaiting-local-apply","sync-receipt-pending"].includes(result.status));await recoverSync(g);});
 }
 async function recoverSync(g){
  const d=domain(),v=await sync.recover(d);if(g!==generation)return;clear();
  if(v.status==="empty")return render(g);
  if(!["local-apply-reviewed","local-already-applied"].includes(v.status)){notice("No verified cloud update ready to apply. Check again when connected; do not resend.");button("Check sync recovery",recoverSync);return;}
  notice("Cloud save verified.");element("p",counts(v.counts));
  button("Apply verified update",async g=>{verifyResult(await sync.apply({domain:d,reviewDigest:v.reviewDigest,explicit:true}),"device-sync-complete");if(g===generation){await render(g);notice("Synchronization complete. Your cloud checkpoint is saved.");}});
 }
 function reset(){generation++;link=null;sync=null;clear();controls.hidden=true;notice("");}
 domainInput.onchange=()=>{if(link)void run(render);};
 return Object.freeze({reset,open:()=>run(async g=>{
  clear();notice("Checking account and local records…");const scope=await currentScope(),o=await inspectGuestAuthority(indexedDB);need(o.status==="ready");
  const food=o.snapshot.rows.filter(([k])=>k.startsWith("bfit-nutrition-v1:"));const guestNutritionOwner=food.length===1?food[0][0].slice("bfit-nutrition-v1:".length):null;
  if(g!==generation)return;
  link=createConnectedDeviceLink({enabled:true,scope,guestNutritionOwner,readCurrentScope:currentScope});
  sync=createConnectedDeviceSync({enabled:true,scope,readTrainingAttachment:()=>link.readAttachment("training"),readNutritionAttachment:()=>link.readAttachment("nutrition")});
  controls.hidden=false;await render(g);
 })});
}
