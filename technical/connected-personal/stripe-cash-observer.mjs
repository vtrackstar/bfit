// Sandbox-only, independent cash and risk verification. No access grant.
const id=(v,p)=>typeof v==="string"&&v.startsWith(p)&&/^[A-Za-z0-9_]+$/.test(v);
const ref=v=>typeof v==="string"?v:v?.id;
const list=v=>v?.object==="list"&&v.has_more===false&&Array.isArray(v.data);
const hold=reason=>({status:"review-required",reason,releaseAdmission:false});
export function inspectSandboxCashGraph({enabled=false,customerId,invoiceId,amountCents,payments,paymentIntent:p,charge:c,refunds,disputes,warnings}={}){
 if(enabled!==true)return hold("disabled");
 if(!id(customerId,"cus_")||!id(invoiceId,"in_")||!Number.isSafeInteger(amountCents)||amountCents<1||!list(payments)||payments.data.length!==1)return hold("invoice-payment-list");
 const x=payments.data[0];
 if(x.object!=="invoice_payment"||!id(x.id,"inpay_")||x.livemode!==false||ref(x.invoice)!==invoiceId||x.status!=="paid"||x.currency!=="usd"||x.amount_paid!==amountCents||x.amount_requested!==amountCents||x.payment?.type!=="payment_intent"||!id(ref(x.payment.payment_intent),"pi_"))return hold("invoice-payment-mismatch");
 if(p?.object!=="payment_intent"||p.id!==ref(x.payment.payment_intent)||p.livemode!==false||ref(p.customer)!==customerId||p.status!=="succeeded"||p.currency!=="usd"||p.amount!==amountCents||p.amount_received!==amountCents||!id(ref(p.latest_charge),"ch_"))return hold("payment-intent-mismatch");
 if(c?.object!=="charge"||c.id!==ref(p.latest_charge)||c.livemode!==false||ref(c.customer)!==customerId||ref(c.payment_intent)!==p.id||c.currency!=="usd"||c.status!=="succeeded"||c.paid!==true||c.captured!==true||c.amount!==amountCents||c.amount_captured!==amountCents||!Number.isSafeInteger(c.amount_refunded)||c.amount_refunded<0||c.amount_refunded>amountCents||typeof c.refunded!=="boolean"||typeof c.disputed!=="boolean")return hold("charge-mismatch");
 if(![refunds,disputes,warnings].every(list))return hold("risk-list-incomplete");
 for(const [rows,type] of [[refunds,"refund"],[disputes,"dispute"],[warnings,"radar.early_fraud_warning"]]){
  if(rows.data.some(v=>v?.object!==type||v.livemode===true||ref(v.charge)!==c.id))return hold("risk-binding-mismatch");
 }
 const riskHold=c.refunded||c.disputed||c.amount_refunded>0||refunds.data.length>0||disputes.data.length>0||warnings.data.length>0||c.outcome?.type!=="authorized";
 return {status:"sandbox-cash-observed",invoiceId,paymentIntentId:p.id,chargeId:c.id,amountCents,paid:!riskHold,riskHold,releaseAdmission:false};
}
// Read the actual provider graph; do not accept browser-provided payment
// evidence. Only a separately verified server binding may select an invoice.
export function createSandboxCashObserver({enabled=false,providerAccountId,client,readProviderAccount}={}){
 if(enabled!==true)return async()=>hold("disabled");
 if(typeof window!=="undefined"||!id(providerAccountId,"acct_")||typeof readProviderAccount!=="function")throw Error("sandbox observer configuration");
 const context=async()=>{const a=await readProviderAccount();if(a?.id!==providerAccountId||a.livemode!==false)throw Error("provider context held");};
 return async binding=>{
  try{
   if(binding?.verified!==true||binding.providerAccountId!==providerAccountId||!id(binding.customerId,"cus_")||!id(binding.invoiceId,"in_")||binding.amountCents!==499)return hold("binding");
   await context();
   const payments=await client.invoicePayments.list({invoice:binding.invoiceId,limit:100});
   const pi=ref(payments?.data?.[0]?.payment?.payment_intent);if(!id(pi,"pi_"))return hold("payment-intent-missing");
   const paymentIntent=await client.paymentIntents.retrieve(pi),ch=ref(paymentIntent?.latest_charge);if(!id(ch,"ch_"))return hold("charge-missing");
   const [charge,refunds,disputes,warnings]=await Promise.all([client.charges.retrieve(ch),client.refunds.list({charge:ch,limit:100}),client.disputes.list({charge:ch,limit:100}),client.radar.earlyFraudWarnings.list({charge:ch,limit:100})]);
   const v=inspectSandboxCashGraph({enabled:true,...binding,payments,paymentIntent,charge,refunds,disputes,warnings});
   if(v.status!=="sandbox-cash-observed")return v;
   const after=await client.charges.retrieve(ch);
   if(!["id","livemode","status","paid","captured","amount","amount_captured","amount_refunded","refunded","disputed"].every(k=>charge[k]===after?.[k]))return hold("charge-changed");
   await context();return v;
  }catch{return hold("provider-read-failed");}
 };
}
