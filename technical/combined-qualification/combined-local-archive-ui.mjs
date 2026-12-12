import {createCombinedLocalArchive} from "./combined-local-archive.mjs";
import {inspectFixture,validateFixtureSnapshot} from "../runtime/common-transaction.fixture.mjs";
const $=id=>document.getElementById(id);
const archive=createCombinedLocalArchive({inspect:()=>inspectFixture(indexedDB),validate:validateFixtureSnapshot});
let busy=false,preview=null;
const reset=()=>{preview=null;archive.reset();$("confirm").checked=false;$("download").disabled=true;};
$("review").onclick=async()=>{
 if(busy)return;busy=true;reset();$("review").disabled=true;
 try{preview=await archive.review();$("status").textContent=preview?"Local records ready. Confirm to download a private, unencrypted copy.":"Local records unavailable or need review. Nothing has changed.";}
 catch{$("status").textContent="Local records could not be reviewed. Nothing has changed.";}
 finally{busy=false;$("review").disabled=false;}
};
$("confirm").onchange=()=>{$("download").disabled=busy||!preview||!$("confirm").checked;};
$("download").onclick=async()=>{
 if(busy||!preview||!$("confirm").checked)return;
 busy=true;$("download").disabled=true;$("review").disabled=true;
 try{
  const raw=await archive.confirm({...preview,explicit:true});
  if(!raw){$("status").textContent="Records changed or need review. Review again before downloading.";return;}
  const url=URL.createObjectURL(new Blob([raw],{type:"application/json"})),a=document.createElement("a");a.href=url;a.download="bfit-local-training-and-nutrition.json";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
  $("status").textContent="Combined local archive download requested. Your records are unchanged.";
 }catch{$("status").textContent="Download could not be started. Your records are unchanged.";}
 finally{reset();busy=false;$("review").disabled=false;}
};
window.addEventListener("pagehide",reset);
