// Disposable ingress inbox adapter. The trusted connector must open the
// dedicated noninheriting fixture login. Never use a hosted database.
// Acknowledgment only after commit and a separate connection's readback.
import {createHash} from "node:crypto";
const hold=()=>({status:"review-required",durable:false,releaseAdmission:false});
const exact=(v,k)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
export function createDisposableStripeInbox({enabled=false,fixtureMode=false,connectLane}={}){
 if(enabled!==true)return async()=>hold();
 if(fixtureMode!==true||typeof window!=="undefined"||typeof connectLane!=="function")throw Error("disposable server fixture only");
 async function transaction(fn){
  let db,committed=false;
  try{
   db=await connectLane("billing-inbox");
   await db.query("BEGIN");
   const [identity]=await db.query("SELECT session_user::text AS login,current_user::text AS current,pg_has_role(session_user,'bfit_billing_inbox_gateway','MEMBER') AS member,pg_has_role(session_user,'bfit_billing_inbox_gateway','USAGE') AS inherited");
   if(identity?.login!=="bfit_billing_inbox_login"||identity.current!==identity.login||identity.member!==true||identity.inherited!==false)throw Error("lane held");
   await db.query("SET LOCAL ROLE bfit_billing_inbox_gateway");
   const value=await fn(db);
   await db.query("COMMIT");committed=true;
   return value;
  }finally{
   if(db){if(!committed)try{await db.query("ROLLBACK");}catch{}await db.close();}
  }
 }
 return async record=>{
  try{
   const r=structuredClone(record);
   if(!exact(r,["providerAccountId","eventId","eventType","created","resourceType","resourceId","fingerprint","livemode"])||r.providerAccountId!=="acct_fixture"||r.livemode!==false||!Number.isSafeInteger(r.created)||r.created<0||![r.eventId,r.eventType,r.resourceType,r.resourceId].every(v=>typeof v==="string"&&v.length>0&&v.length<=150)||r.fingerprint!==createHash("sha256").update(JSON.stringify([r.providerAccountId,r.eventId,r.eventType,r.created,r.resourceType,r.resourceId])).digest("hex"))return hold();
   const result=await transaction(async db=>(await db.query("SELECT bfit_billing_fixture.inbox_enqueue($1,$2,$3,$4,$5,$6,$7,$8) AS result",[r.providerAccountId,r.eventId,r.eventType,r.created,r.resourceType,r.resourceId,r.fingerprint,r.livemode]))[0]?.result);
   if(!exact(result,["status","eventId","fingerprint","durable","releaseAdmission"])||!["queued","duplicate"].includes(result.status)||result.eventId!==r.eventId||result.fingerprint!==r.fingerprint||result.durable!==false||result.releaseAdmission!==false)return hold();
   const observed=await transaction(async db=>(await db.query("SELECT bfit_billing_fixture.inbox_read($1,$2,$3) AS result",[r.providerAccountId,r.eventId,r.fingerprint]))[0]?.result);
   if(!exact(observed,["status","eventId","fingerprint","releaseAdmission"])||observed.status!=="inbox-observed"||observed.eventId!==r.eventId||observed.fingerprint!==r.fingerprint||observed.releaseAdmission!==false)return hold();
   return {...result,durable:true};
  }catch{return hold();}
 };
}
