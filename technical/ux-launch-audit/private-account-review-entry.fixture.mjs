// Private review entry, not a customer route or deployment authority.
import {mountBrowserAccountReview} from "./account-service-browser-candidate.mjs";
const root=document.getElementById("root");
try{
 mountBrowserAccountReview({root,enableReceiptRecovery:true,returnToGuest:()=>location.assign("/bfit/app/app/index.html")});
}catch{
 const status=document.createElement("p");status.setAttribute("role","status");status.textContent="Account review is unavailable. Your device records are unchanged.";
 const link=document.createElement("a");link.href="/bfit/app/app/index.html";link.textContent="Return to training";root.replaceChildren(status,link);
}
