// TEST ONLY. Synthetic signing secret and SYN identifiers; no production verifier or network.
// Real integration must use the official Stripe SDK and server-side authenticated retrieval.
import {createHmac,timingSafeEqual} from 'node:crypto';
import {simulateMemberIntake} from './commercial-intake-routing.mjs';
const fixtureSecret='fixture-only-not-a-provider-signing-secret';
const id=x=>typeof x==='string'&&/^SYN-[A-Za-z0-9_-]{1,100}$/.test(x);
const cent=x=>Number.isSafeInteger(x)&&x>=0;
const hash=(body,t)=>createHmac('sha256',fixtureSecret).update(String(t)+'.').update(body).digest('hex');
export function signFixture(body,t){return 't='+t+',v1='+hash(body,t);}
const hold=reason=>({status:'hold',reason,externalAction:false});
export async function verifyFixture({raw,header,now,lookup,order,ledger,assessmentQualified=false}={}){
 if(!Buffer.isBuffer(raw)||raw.length===0||raw.length>262144||typeof header!=='string'||header.length>4096||!Number.isSafeInteger(now)||typeof lookup!=='function')return hold('invalid-input');
 const fields=header.split(',').map(x=>x.trim().split('='));
 const ts=fields.filter(x=>x[0]==='t');
 if(ts.length!==1||ts[0].length!==2||!/^\d{1,12}$/.test(ts[0][1]))return hold('timestamp');
 const t=Number(ts[0][1]);
 if(Math.abs(now-t)>300)return hold('timestamp');
 const expected=Buffer.from(hash(raw,t),'hex');
 if(!fields.filter(x=>x[0]==='v1'&&x.length===2&&/^[a-f0-9]{64}$/i.test(x[1])).some(x=>timingSafeEqual(expected,Buffer.from(x[1],'hex'))))return hold('signature');
 let evt;
 try{evt=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw));}catch{return hold('malformed');}
 if(!id(evt?.id)||evt.livemode!==false||evt.object!=='event'||!['checkout.session.completed','checkout.session.async_payment_succeeded'].includes(evt.type)||evt.data?.object?.object!=='checkout.session'||!id(evt.data.object.id))return hold('event-scope');
 if(evt.data.object.id!==order?.sessionId)return hold('session-binding');
 let s;
 try{s=await lookup(evt.data.object.id);}catch{return hold('retry-provider');}
 // Lookup is a trusted normalized fixture, NOT Stripe's raw API object.
 if(s?.id!==order.sessionId||s.livemode!==false||s.paymentLink!==null||s.customerId!==order.customerId||s.accountId!==order.accountId||s.orderId!==order.id||s.offerId!==order.offerId||s.version!==order.version||s.status!=='complete'||s.paymentStatus!=='paid'||s.mode!=='payment'||s.currency!=='usd'||!id(s.paymentIntentId)||s.paymentIntentStatus!=='succeeded'||s.refunded!==false||s.disputeOpen!==false)return hold('provider-binding');
 if(!Array.isArray(s.items)||s.items.length!==1||s.hasMoreItems!==false||s.items[0]?.priceId!==order.priceId||s.items[0]?.quantity!==1||s.items[0]?.unitAmount!==order.regularCents||s.items[0]?.taxBehavior!=='inclusive')return hold('line-items');
 if(!id(order.couponId)||!Array.isArray(s.discounts)||s.discounts.length!==1||s.discounts[0]?.couponId!==order.couponId||s.discounts[0]?.promotionCode!==null||s.discounts[0]?.percentOff!==10||!cent(s.subtotal)||!cent(s.discountAmount)||!cent(s.taxAmount)||!cent(s.total)||s.subtotal!==order.regularCents||s.discountAmount!==Math.round(order.regularCents/10)||s.total!==s.subtotal-s.discountAmount||s.taxAmount>s.total||s.taxStatus!=='complete'||s.amountReceived!==s.total)return hold('settlement');
 return simulateMemberIntake({order,event:{id:evt.id,verified:true,orderId:s.orderId,sessionId:s.id,customerId:s.customerId,accountId:s.accountId,status:s.status,paymentStatus:s.paymentStatus,mode:s.mode,currency:s.currency,paymentLink:s.paymentLink,quantity:s.items[0].quantity,priceId:s.items[0].priceId,offerId:s.offerId,version:s.version,amountTotal:s.total},ledger,assessmentQualified});
}
