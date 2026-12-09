// Combined account and consent diagnostic view. Never auth or sync authority.
import {createAccountJourney} from "./account-journey.fixture.mjs";
import {createAccountLinkReview} from "./guest-account-link.fixture.mjs";
export function createConnectedAccountReview(adapters){
 const journey=createAccountJourney();
 let identity=null;
 const link=createAccountLinkReview({...adapters,resolveAccount:async()=>{
  const expected=identity;
  if(!expected||!journey.view().accountVisible)throw Error("Sign in to review");
  const observed=await adapters.resolveAccount();
  if(identity!==expected||!journey.view().accountVisible||observed?.subject!==expected.subject||observed?.epoch!==expected.epoch)throw Error("Account changed");
  return observed;
 }});
 const clear=()=>{identity=null;link.reset();};
 const view=()=>Object.freeze({...journey.view(),syncReviewAvailable:!!identity&&journey.view().accountVisible,cloudSyncEnabled:false});
 const reset=fn=>{clear();fn();return view();};
 return Object.freeze({
  view,begin(kind){const intent=journey.begin(kind);if(intent)clear();return intent;},
  finish(intent,proof){
   const before=journey.view(),after=journey.finish(intent,proof);
   if(before.state==="pending"&&after.accountVisible){identity=Object.freeze({subject:proof.subject,epoch:proof.epoch});link.reset();}
   else if(!after.accountVisible)clear();
   return view();
  },
  observe(proof){journey.observe(proof);if(!journey.view().accountVisible)clear();return view();},
  cancel:()=>reset(journey.cancel),signOut:()=>reset(journey.signOut),returnToGuest:()=>reset(journey.returnToGuest),
  review:()=>link.review(),confirm:consent=>link.confirm(consent),cancelReview:()=>link.reset()
 });
}
