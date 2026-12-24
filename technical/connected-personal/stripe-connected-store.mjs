// Server-only transactional adapter for the candidate billing store.
import {randomUUID,randomBytes} from "node:crypto";
const hold=()=>null;
export function createConnectedBillingStore({enabled=false,transaction}={}){
 if(enabled!==true)return Object.freeze({readBinding:async()=>null,readCommittedMembership:async()=>null,reserveCheckout:async()=>null,recordCheckout:async()=>null});
 if(typeof transaction!=="function")throw Error("transaction port required");
 const identity=s=>{
  if(s?.status!=="connected-session"||s.identity.lifecycle!=="active")throw Error("identity required");
  return [s.identity.accountId,s.claims.sub,s.claims.session_id,s.identity.identityRevision];
 };
 const one=async(db,q,args)=>(await db.query(q,args))[0]?.value??null;
 const read=async s=>{try{return await transaction("reader",db=>one(db,"SELECT bfit_billing_fixture.connected_billing_read($1::uuid,$2::uuid,$3::uuid,$4) AS value",identity(s)));}catch{return hold();}};
 const reserve=async s=>{try{
  const tag="bfit-"+Array.from(randomBytes(8),n=>String.fromCharCode(97+n%26)).join("");
  const value=await transaction("reader",db=>one(db,"SELECT bfit_billing_fixture.connected_checkout_reserve($1::uuid,$2::uuid,$3::uuid,$4,$5,$6) AS value",[...identity(s),"SYN-"+randomUUID(),tag]));
  return value?{...value,durable:true}:null;
 }catch{return hold();}};
 return Object.freeze({
  reserveCustomer:async s=>{try{
   const v=await transaction("reader",db=>one(db,"SELECT bfit_billing_fixture.connected_customer_reserve($1::uuid,$2::uuid,$3::uuid,$4,$5) AS value",[...identity(s),"SYN-customer-"+randomUUID()]));
   return v?{...v,durable:true}:null;
  }catch{return null;}},
  recordCustomer:async(s,a,customer)=>{try{
   const v=await transaction("reader",db=>one(db,"SELECT bfit_billing_fixture.connected_customer_record($1::uuid,$2::uuid,$3::uuid,$4,$5,$6) AS value",[...identity(s),a.attemptId,customer]));
   if(v!==true)return null;
   const after=await read(s);return after?.customerId===customer?after:null;
  }catch{return null;}},
  readBinding:read,readCommittedMembership:async s=>(await read(s))?.membership??null,reserveCheckout:reserve,
  recordCheckout:async(s,a,x)=>{try{
   const v=await transaction("reader",db=>one(db,"SELECT bfit_billing_fixture.connected_checkout_record($1::uuid,$2::uuid,$3::uuid,$4,$5,$6,$7) AS value",[...identity(s),a.attemptId,x.sessionId,x.expiresAt]));
   if(!v)return null;
   const after=await reserve(s);return after?.attemptId===v.attemptId&&after.sessionId===v.sessionId?{...v,durable:true}:null;
  }catch{return hold();}},
  dueMemberships:async(after,limit)=>{try{return await transaction("worker",db=>one(db,"SELECT bfit_billing_fixture.connected_due_memberships($1::uuid,$2) AS value",[after,limit]));}catch{return null;}},
  bindSubscription:async(a,c,checkout,subscription)=>{try{return await transaction("worker",db=>one(db,"SELECT bfit_billing_fixture.connected_subscription_bind($1::uuid,$2,$3,$4) AS value",[a,c,checkout,subscription]));}catch{return false;}},
  commitMembership:async(v,base)=>{try{
   if(v?.status!=="sandbox-membership-observed"||v.releaseAdmission!==false)return null;
   return await transaction("worker",db=>one(db,"SELECT bfit_billing_fixture.connected_membership_commit($1::uuid,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) AS value",[v.ownerId,v.customerId,v.subscriptionId,v.priceId,base,v.observedAt,v.paidThrough,v.state,v.paid,v.riskHold,false]));
  }catch{return hold();}}
 });
}
