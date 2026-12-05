// Offline Stripe snapshot-event ingress reference, no HTTP listener or API calls.
// Real deployment should use Stripe's maintained SDK constructEvent against
// the raw bytes and a dedicated account/mode endpoint signing secret. This
// dependency-free test verifier is deliberately Sandbox-only.
import { createHmac,timingSafeEqual } from 'node:crypto';
import { supportedEvent } from './sandbox-event-store.mjs';
const require=(ok,reason)=>{if(!ok)throw new Error(reason);};
const validId=(x,p)=>typeof x==='string'&&x.startsWith(p)&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
export function verifySandboxEvent(raw,signature,config,nowMs){
 require(config&&config.environment==='sandbox'&&validId(config.account,'acct_')&&
  Array.isArray(config.secrets)&&config.secrets.length>=1&&config.secrets.length<=3&&config.secrets.every(s=>typeof s==='string'&&/^whsec_[A-Za-z0-9_]{8,200}$/.test(s)),'Missing Sandbox endpoint configuration');
 require(Buffer.isBuffer(raw)&&raw.length>0&&raw.length<=1024*1024&&typeof signature==='string'&&signature.length<=4096&&Number.isSafeInteger(nowMs)&&nowMs>=0,'Invalid webhook input');
 const fields=signature.split(',').map(s=>s.trim());
 const timestamps=fields.filter(s=>s.startsWith('t='));
 const digests=fields.filter(s=>s.startsWith('v1=')).map(s=>s.slice(3));
 require(timestamps.length===1&&/^t=[0-9]{1,12}$/.test(timestamps[0])&&digests.length>0&&digests.length<=16&&digests.every(s=>/^[a-fA-F0-9]{64}$/.test(s)),'Malformed Stripe signature');
 const ts=Number(timestamps[0].slice(2));
 // Signed delivery timestamp, not event.created. Delayed legitimate retries
 // can arrive days later with fresh signatures. Both past/future skew bounded.
 require(Math.abs(Math.floor(nowMs/1000)-ts)<=300,'Webhook timestamp outside Sandbox tolerance');
 const signed=Buffer.concat([Buffer.from(String(ts)+'.','ascii'),raw]);
 let match=false;
 for(const secret of config.secrets){
  const expected=createHmac('sha256',secret).update(signed).digest();
  for(const digest of digests){if(timingSafeEqual(expected,Buffer.from(digest,'hex')))match=true;}
 }
 require(match,'Invalid Stripe signature');
 let e;try{e=JSON.parse(raw.toString('utf8'));}catch{throw new Error('Invalid event JSON');}
 require(e&&e.object==='event'&&validId(e.id,'evt_')&&e.livemode===false&&typeof e.type==='string','Unexpected event format or mode');
 // Direct account snapshot events may omit account. Trust that omission only
 // for the explicitly configured dedicated endpoint secret. Reject Connect /
 // organization context; they need their own account-binding adapter.
 require(config.dedicatedDirectAccountEndpoint===true&&e.context==null&&(e.account==null||e.account===config.account),'Unexpected event account or context');
 const objectId=e.data?.object?.id;
 if(!supportedEvent(e.type,objectId))return null;
 return {environment:'sandbox',account:config.account,eventId:e.id,type:e.type,objectId};
}
export function acceptSandboxWebhook(store,raw,signature,config,nowMs){
 // Authenticate before dedupe; acknowledge only after durable commit succeeds.
 const envelope=verifySandboxEvent(raw,signature,config,nowMs);
 if(!envelope)return {state:'ignored'};
 const saved=store.enqueue(envelope,nowMs);
 return {state:saved.state,eventId:envelope.eventId};
}
