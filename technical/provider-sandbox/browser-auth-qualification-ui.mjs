import {qualify,checks} from "./browser-auth-qualification.mjs";
const get=id=>document.getElementById(id);
const form=get("account-test"),button=get("run"),status=get("status"),results=get("results");
let running=false;
const labels=["Unauthorized request blocked","Sign-in","Account verified","Sign-out","Old refresh credential rejected"];
form.addEventListener("submit",e=>e.preventDefault());
function clearCredentials(){for(const id of ["key","email","password"])get(id).value="";get("confirm").checked=false;}
window.addEventListener("pagehide",clearCredentials);
button.addEventListener("click",async()=>{
 if(running||!form.reportValidity())return;
 running=true;button.disabled=true;results.replaceChildren();status.textContent="Checking your account. Keep this page open.";
 const input={key:get("key").value,email:get("email").value,password:get("password").value,confirmed:get("confirm").checked};
 clearCredentials();
 let result;
 try{result=await qualify(input);}catch{result={cleanupUncertain:true};}
 finally{input.key=input.email=input.password="";input.confirmed=false;}
 for(let i=0;i<checks.length;i++){const li=document.createElement("li");li.textContent=labels[i]+": "+(result[checks[i]]===true?"Passed":"Not verified");results.append(li);}
 const passed=checks.every(k=>result[k]===true);
 status.textContent=passed?"Account test passed. You have been signed out. Workout synchronization is still disabled.":result.cleanupUncertain?"Test not completed. Check sandbox sessions in the Supabase dashboard before trying again.":"Test not completed. Review the results before trying again.";
 running=false;button.disabled=result.cleanupUncertain===true;
});
if(location.protocol==="https:"&&window.isSecureContext&&!("serviceWorker" in navigator&&navigator.serviceWorker.controller)){
 button.disabled=false;status.textContent="Ready for the dedicated sandbox test account.";
}else{status.textContent="This test requires an isolated HTTPS page without an active service worker.";}
