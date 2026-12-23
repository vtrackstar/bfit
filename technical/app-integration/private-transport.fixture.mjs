// Server-side boundary diagnostic. No actual login, network listener, provider access, or persistent secrets.
import {authorizeFixture} from "./private-boundary.fixture.mjs";
const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,62}$/.test(x),token=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const exact=(x,k)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(v=>Object.hasOwn(x,v));
const clone=x=>JSON.parse(JSON.stringify(x));
const headers=Object.freeze({"Cache-Control":"no-store, private","Content-Type":"application/json","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer","Content-Security-Policy":"default-src 'none'; frame-ancestors 'none'","Cross-Origin-Resource-Policy":"same-origin"});
const routes=Object.freeze({"own-log":"read-own-log","own-export":"export-own-log","plan":"read-plan","check-in":"submit-checkin","review":"coach-review","delivery":"deliver-review"});
// Request object is untrusted. Resolvers and clock are injected server-only authorities.
// This is a pure transport policy. A real HTTP adapter must enforce TLS, body bounds, session cookie and rate controls.
export function createPrivateBoundary({session,resource,service,now,origin}){
 if(![session,resource,service,now].every(x=>typeof x==="function")||typeof origin!=="string"||!origin.startsWith("https://"))throw Error("Trusted fixture dependencies required");
 function handle(req){
  const reply=(status,body)=>({status,headers:{...headers},body,releaseAdmission:false});
  const deny=status=>reply(status,{error:status===401?"Session unavailable":status===400?"Invalid request":"Resource unavailable"});
  try{
   if(!exact(req,["method","route","object","sessionToken","origin","csrf","body"])||!Object.hasOwn(routes,req.route)||!id(req.object)||!token(req.sessionToken))return deny(400);
   const action=routes[req.route],write=["check-in","review","delivery"].includes(req.route);
   if(req.method!==(write?"POST":"GET")||(!write&&(req.body!==null||req.csrf!==null))||write&&(req.origin!==origin||!token(req.csrf)))return deny(400);
   // No identity, ownership, paid, or approval claims are accepted in the request body.
   const time=now(),s=session(req.sessionToken);
   if(!Number.isSafeInteger(time)||!s||s.revoked!==false||!Number.isSafeInteger(s.expires)||time>=s.expires||!Number.isSafeInteger(s.verifiedAt)||s.verifiedAt>time||time-s.verifiedAt>300000||!id(s.actor)||!id(s.tenant)||!["client","coach"].includes(s.role)||write&&s.csrf!==req.csrf)return deny(401);
   const obj=resource(req.object);
   if(!obj||obj.id!==req.object||obj.tenant!==s.tenant||!id(obj.owner)||!id(obj.revision)||obj.publicOrigin!==false||obj.privateCache!==false||obj.kind!==req.route)return deny(404);
   // Explicit object type, recipient, current assignment and resource-specific authority, not caller claims.
   const e=service({tenant:s.tenant,actor:s.actor,role:s.role,object:obj.id,owner:obj.owner,revision:obj.revision,action});
   if(!e||e.verified!==true||e.fresh!==true||e.object!==obj.id||e.owner!==obj.owner||e.tenant!==obj.tenant||e.revision!==obj.revision||e.actor!==s.actor)return deny(404);
   const auth={verified:true,fresh:true,online:true,actor:s.actor,tenant:s.tenant,role:s.role,assignedClients:e.assignedClients,service:e.service,termsMatched:e.termsMatched,paymentVerified:e.paymentVerified,contentRight:e.contentRight};
   let extra={};
   if(write){
    if(!exact(req.body,["revision","confirmation","intent"])||req.body.revision!==obj.revision||req.body.confirmation!==true||!id(req.body.intent)||req.body.intent!==e.intent)return deny(400);
    // The server records exact consent/selection or human approval independently of the body.
    extra={consent:e.consent,recipientMatched:e.recipientMatched,selectionReviewed:e.selectionReviewed,evidenceMatched:e.evidenceMatched,safetyClear:e.safetyClear,humanApproved:e.humanApproved,deliveryState:e.deliveryState,claimVerified:e.claimVerified};
   }
   if(!authorizeFixture({tenant:obj.tenant,owner:obj.owner,action,publicOrigin:false,privateCache:false,revisionMatched:true,...extra},auth).allow)return deny(404);
   // Never return a raw provider record, secret, raw summary, private pointer or arbitrary object properties.
   if(!write){
    if(!exact(obj.projection,["recordCount","revision"])||obj.projection.revision!==obj.revision||!Number.isSafeInteger(obj.projection.recordCount)||obj.projection.recordCount<0)return deny(404);
    return reply(200,{recordCount:obj.projection.recordCount,revision:obj.revision});
   }
   // Admission only: no mutation/send and no implied action receipt.
   return reply(200,{status:"fictional-intent-admitted",revision:obj.revision,committed:false,sent:false});
  }catch{return deny(404);}
 }
 return Object.freeze({handle});
}
