// Closed deterministic routing contract; no provider calls, messages, real intake links or live authorization.
const group=(route,keys)=>Object.fromEntries(keys.map(k=>[k,route]));
export const routes=Object.freeze({
 ...group('general',['foundation','bodyweight-strength','active-after-50']),
 ...group('physical',['strength','hypertrophy','body-recomposition','endurance']),
 ...group('athletic',['speed','jump','agility','athleticism','power','hybrid-athlete']),
 ...group('sports',['horizontal-jumps','short-sprints','400m','800m','high-jump','distance-running','football','basketball','soccer','volleyball','wrestling']),
 ...group('mobility',['mobility']),...group('conditioning',['conditioning']),...group('weekend',['weekend_warrior']),...group('glutes',['glutes']),
 ...group('video',['video-exercise-1','video-exercise-3','video-exercise-5','video-athletic-1','video-athletic-3','video-athletic-5']),
 ...group('coaching',['coaching_premium','coaching_elite'])
});
export const historical=Object.freeze({'return-to-fitness':'general','physique':'physical','vertical-jump-performance':'sports'});
const own=(o,k)=>typeof k==='string'&&Object.hasOwn(o,k);
const currentProgram=k=>own(routes,k)&&!['coaching','video'].includes(routes[k]);
const positive=x=>Number.isSafeInteger(x)&&x>0;
const nonempty=x=>typeof x==='string'&&x.trim().length>0;
const fixtureId=x=>typeof x==='string'&&/^SYN-[A-Za-z0-9_-]+$/.test(x);
export function resolveIntake(key,{historicalOrder=false}={}){
 if(own(routes,key))return {route:routes[key],state:routes[key]==='coaching'?'inquiry-first':'post-payment'};
 if(historicalOrder===true&&own(historical,key))return {route:historical[key],state:'historical-order-review'};
 return {route:null,state:'hold'};
}
// Each caller is a synthetic fixture representing server-authoritative verification. Never use
// this as an authentication mechanism. Real implementation must verify Stripe signatures/retrieve
// Checkout Session + line items, match stored accepted order and atomically claim outbox by order.
export function simulateMemberIntake({order,event,ledger,assessmentQualified=false}={}){
 const hold=reason=>({status:'hold',reason,externalAction:false});
 if(!fixtureId(order?.id)||!fixtureId(event?.id)||!fixtureId(event?.sessionId)||!fixtureId(order?.sessionId)||!Array.isArray(ledger)||ledger.some(x=>!fixtureId(x)))return hold('invalid-fixture');
 if(event.verified!==true||event.orderId!==order.id||event.sessionId!==order.sessionId||event.customerId!==order.customerId||!fixtureId(order.customerId)||event.accountId!==order.accountId||!fixtureId(order.accountId))return hold('identity-or-event');
 if(order.state!=='accepted-checkout'||event.status!=='complete'||event.paymentStatus!=='paid'||event.mode!=='payment'||event.currency!=='usd'||order.currency!=='usd'||event.paymentLink!=null||event.quantity!==1||event.priceId!==order.priceId||!fixtureId(order.priceId)||event.offerId!==order.offerId||event.version!==order.version||!nonempty(order.version))return hold('checkout-mismatch');
 const assessment=order.offerId==='professional_training_assessment';
 if(!currentProgram(order.offerId)&&!(assessment&&assessmentQualified===true))return hold('offer-ineligible');
 if(order.discountVerified!==true||!positive(order.regularCents)||!positive(order.expectedPaidCents)||order.expectedPaidCents!==order.regularCents-Math.round(order.regularCents/10)||event.amountTotal!==order.expectedPaidCents)return hold('amount-mismatch');
 if(ledger.includes(order.id))return {status:'duplicate',externalAction:false};
 return {status:'simulated-route',route:assessment?'assessment-private':routes[order.offerId],claimKey:order.id,requiresAtomicOutbox:true,externalAction:false};
}
// Staged coaching eligibility decision before any contact capture.
// No medical clearance, acceptance, response submission or notifications.
export function simulateCoachingPreScreen(x={}){
 const result=(route,allowContact=false)=>({route,allowContact,externalAction:false,acceptance:false});
 if(x.safety==='emergency')return result('emergency-exit');
 if(x.adultUS!=='yes')return result('eligibility-exit');
 if(x.safety!=='no_concern')return result('safety-hold');
 if(x.privacyRead!==true||x.contactConsent!==true)return result('consent-hold');
 return result('inquiry-only',true);
}
