import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {catalog,extendStorefront,validateSelfDirectedRelease,reviewSelfDirectedCheckout} from "./build-self-directed-storefront.mjs";
import {directCheckout} from "./build-live-storefront.mjs";
const read=p=>readFileSync(new URL(p,import.meta.url),"utf8");
const source=read("../build/index.html");
const old=Object.fromEntries(JSON.parse(read("../config/bfit-program-catalog.json")).groups.flatMap(g=>g.items).map((p,i)=>[p.id,"https://buy.stripe.com/SYNTHETIC_EXISTING_"+i]));
const now=new Date("2026-12-06T15:00:00Z");
const approved={environment:"sandbox_fixture",terms_version:catalog.terms_version,privacy_version:catalog.privacy_version,approval_ref:"SYN-review",verified_at:now.toISOString(),commercial_approved:true,qualified_exercise_review_complete:true,actual_timing_review_complete:true,independent_usability_review_complete:true,native_delivery_review_complete:true,applicable_terms_privacy_tax_insurance_confirmed:true,owner_manual_fulfillment_verified:true,checkout_terms_verified:true,products:catalog.products.map((p,i)=>({key:p.key,cents:p.cents,currency:"usd",billing_type:"one_time",active:true,quantity:1,livemode:false,url:"https://buy.stripe.com/SYNTHETIC_NEW_"+i,product_id:"SYN-prod-"+i,price_id:"SYN-price-"+i,acknowledgment_route_verified:true,private_delivery_route_verified:true,exact_plan_approval_ref:"SYN-plan-"+i}))};
const run=(s=approved)=>extendStorefront(source,old,s,now,{fixture:true});
const actions=h=>Object.fromEntries([...h.matchAll(/data-interest-offer="([^"]+)" href="([^"]+)"/g)].map(x=>[x[1],x[2]]));
test("38 offers retain all existing 36 exact routes, add only two approved synthetic paths",()=>{
 const h=run(),base=actions(directCheckout(source,old)),next=actions(h);
 assert.equal(Object.keys(next).length,38);for(const [k,v] of Object.entries(base))assert.equal(next[k],v);
 assert.equal(Object.values(next).filter(v=>v.startsWith("https://buy.stripe.com/")).length,30);
 assert.match(h,/12-week self-directed plan · \$29\.99 one-time/);assert.match(h,/12-week self-directed plan · \$34\.99 one-time/);
 assert.match(h,/Weekly support emails, completion discounts and ongoing personalized coaching are not included/);
 const ids=[...h.matchAll(/\bid="([^"]+)"/g)].map(x=>x[1]);assert.equal(new Set(ids).size,ids.length);
 const anchors=[...h.matchAll(/href="#([^"]+)"/g)].map(x=>x[1]);for(const a of anchors)assert.ok(ids.includes(a),a);
 assert.ok(!directCheckout(source,old).includes("premade-hypertrophy"));
});
test("release holds every missing approval, stale evidence, invalid links, amounts or routes",()=>{
 for(const k of Object.keys(approved).filter(k=>approved[k]===true))assert.throws(()=>run({...approved,[k]:false}));
 for(const change of [{terms_version:"old"},{privacy_version:"old"},{verified_at:"2026-12-06T14:44:00Z"},{approval_ref:""},{environment:"live"}])assert.throws(()=>run({...approved,...change}));
 for(const change of [{cents:1},{currency:"eur"},{billing_type:"recurring"},{active:false},{quantity:2},{livemode:true},{url:Object.values(old)[0]},{url:"https://example.invalid"},{acknowledgment_route_verified:false},{private_delivery_route_verified:false},{exact_plan_approval_ref:""}])assert.throws(()=>run({...approved,products:[{...approved.products[0],...change},approved.products[1]]}));
 assert.throws(()=>run({...approved,products:[approved.products[0],approved.products[0]]}));
 assert.throws(()=>validateSelfDirectedRelease({...approved,environment:"live",products:approved.products.map(p=>({...p,livemode:true}))},old,now));
});

test("checkout review binds exact one-time item and selected schedule, never sends or authorizes delivery",()=>{
 const m={key:"premade-hypertrophy",payment_link_id:"SYN-link",price_id:"SYN-price",product_id:"SYN-prod",cents:2999,livemode:false};
 const e={environment:"sandbox_fixture",provider_retrieved:true,payment_intent_verified:true,refund_cents:0,disputed:false,prior_delivery_checked:true,prior_delivery_exists:false,owner_reviewed:true,verified_at:now.toISOString(),checkout_session_id:"cs_test_SYN",payment_intent_id:"pi_SYN",recipient_email:"owner@example.invalid"};
 const s={id:e.checkout_session_id,livemode:false,payment_intent:e.payment_intent_id,payment_link:m.payment_link_id,metadata:{bfit_service:m.key},mode:"payment",status:"complete",payment_status:"paid",currency:"usd",amount_total:2999,customer_details:{email:e.recipient_email},line_items:{has_more:false,data:[{quantity:1,price:{id:m.price_id,product:m.product_id,currency:"usd",type:"one_time",unit_amount:2999}}]},custom_fields:[{key:"trainingschedule",type:"dropdown",dropdown:{value:"3days"}}]};
 const r=(ss=s,ee=e,mm=m)=>reviewSelfDirectedCheckout(ss,mm,ee,now,{fixture:true});
 assert.equal(r().status,"ready_for_owner_suitability_review");assert.equal(r().days,3);assert.equal(r().product,"hypertrophy");assert.equal(r().send_allowed,false);assert.equal(r().delivery_authorized,false);
 assert.equal(r({...s,custom_fields:[{key:"trainingschedule",type:"dropdown",dropdown:{value:"4days"}}]}).days,4);
 for(const change of [{payment_status:"unpaid"},{amount_total:3499},{livemode:true},{custom_fields:[]},{custom_fields:[null]},{line_items:{...s.line_items,has_more:true}},{line_items:{has_more:false,data:{"0":s.line_items.data[0],length:1}}},{customer_email:"other@example.invalid"},{customer_email:42},{payment_link:"other"},{custom_fields:[...s.custom_fields,...s.custom_fields]},{metadata:{bfit_service:"premade-body-recomposition"}}])assert.equal(r({...s,...change}).status,"held");
 for(const change of [{refund_cents:1},{disputed:true},{prior_delivery_exists:true},{owner_reviewed:false},{verified_at:"2026-12-06T14:00:00Z"},{payment_intent_id:"other"}])assert.equal(r(s,{...e,...change}).status,"held");
 assert.equal(reviewSelfDirectedCheckout(s,m,e,now).status,"held");
});

test("superseded live checkout review holds even fully matched historical evidence",()=>{
 const p=catalog.products[1],m={key:p.key,payment_link_id:"plink_SYN",price_id:"price_SYN",product_id:"prod_SYN",cents:p.cents,livemode:true};
 const e={environment:"live",provider_retrieved:true,payment_intent_verified:true,refund_cents:0,disputed:false,prior_delivery_checked:true,prior_delivery_exists:false,owner_reviewed:true,verified_at:now.toISOString(),checkout_session_id:"cs_live_SYN",payment_intent_id:"pi_SYN",recipient_email:"owner@example.invalid",accepted_version_verified:true,terms_version:catalog.terms_version,privacy_version:catalog.privacy_version};
 const s={id:e.checkout_session_id,livemode:true,payment_intent:e.payment_intent_id,payment_link:m.payment_link_id,metadata:{bfit_service:m.key,bfit_terms_version:catalog.terms_version,bfit_privacy_version:catalog.privacy_version},mode:"payment",status:"complete",payment_status:"paid",currency:"usd",amount_total:p.cents,consent:{terms_of_service:"accepted"},customer_details:{email:e.recipient_email},line_items:{has_more:false,data:[{quantity:1,price:{id:m.price_id,product:m.product_id,currency:"usd",type:"one_time",unit_amount:p.cents}}]},custom_fields:[{key:"trainingschedule",type:"dropdown",dropdown:{value:"4days"}}]};
 assert.equal(catalog.status,"superseded_internal_reference_only");
 assert.equal(reviewSelfDirectedCheckout(s,m,e,now).reason,"coach_written_program_required");
 assert.equal(reviewSelfDirectedCheckout(s,m,e,now).delivery_authorized,false);
 for(const patch of [{terms_version:"old"},{privacy_version:"old"},{accepted_version_verified:false}])assert.equal(reviewSelfDirectedCheckout(s,m,{...e,...patch},now).reason,"coach_written_program_required");
 assert.equal(reviewSelfDirectedCheckout({...s,consent:{}},m,e,now).status,"held");
 for(const metadata of [{bfit_service:m.key},{...s.metadata,bfit_terms_version:"old"},{...s.metadata,bfit_privacy_version:"old"},{...s.metadata,bfit_terms_version:null}])assert.equal(reviewSelfDirectedCheckout({...s,metadata},m,e,now).reason,"coach_written_program_required");
});

test("exact reviewed baseline preserves all 36 existing routes and approved policy sections",()=>{
 // Synthetic reviewed fixture only: remove the known legacy proposed-policy label without weakening the production gate.
 const base=directCheckout(source,old).replace("The proposed policy is","The fixture policy is").replaceAll("Hi%20Bryan%2C","Hi%20Coach%20Bryan%2C").replace('<h3 id="order-coaching">','<section id="terms"><h2>Existing service terms</h2><p>Preserve exact wording.</p></section><section id="privacy"><h2>Existing privacy notice</h2><p>Preserve exact wording.</p></section><h3 id="order-coaching">').replace('<footer class="store-footer">','<footer class="store-footer"><p>Coach Bryan · BFit Training</p>');
 const snapshot={...approved,existing_storefront_reviewed:true,existing_storefront_approval_ref:"SYN-owner-review",existing_storefront_sha256:createHash("sha256").update(base,"utf8").digest("hex")};
 const h=extendStorefront(base,old,snapshot,now,{fixture:true,reviewedBase:true});
 assert.equal(Object.keys(actions(h)).length,38);
 for(const [k,v] of Object.entries(actions(base)))assert.equal(actions(h)[k],v);
 assert.ok(h.includes('<section id="terms"><h2>Existing service terms</h2><p>Preserve exact wording.</p></section>'));
 assert.ok(h.includes('<section id="privacy"><h2>Existing privacy notice</h2><p>Preserve exact wording.</p></section>'));
 for(const patch of [{existing_storefront_reviewed:false},{existing_storefront_sha256:"0".repeat(64)},{existing_storefront_approval_ref:""}])assert.throws(()=>extendStorefront(base,old,{...snapshot,...patch},now,{fixture:true,reviewedBase:true}));
 assert.throws(()=>extendStorefront(base+" ",old,snapshot,now,{fixture:true,reviewedBase:true}));
 const unreviewed=base.replace("The fixture policy is","The proposed policy is");
 assert.notEqual(unreviewed,base);
 assert.throws(()=>extendStorefront(unreviewed,old,{...snapshot,existing_storefront_sha256:createHash("sha256").update(unreviewed).digest("hex")},now,{fixture:true,reviewedBase:true}),/Reviewed policy and identity copy required/);
 for(const note of ["Owner approval notes","Owner review copy","Owner review section","Not effective or published","[Owner verification: check facts]"]){
  const leaked=base.replace("Preserve exact wording.","Preserve exact wording. "+note);
  assert.notEqual(leaked,base);
  assert.throws(()=>extendStorefront(leaked,old,{...snapshot,existing_storefront_sha256:createHash("sha256").update(leaked).digest("hex")},now,{fixture:true,reviewedBase:true}),/Reviewed policy and identity copy required/);
 }
 const bad=base.replace(Object.values(old)[0],"https://buy.stripe.com/WRONG_EXISTING");
 assert.throws(()=>extendStorefront(bad,old,{...snapshot,existing_storefront_sha256:createHash("sha256").update(bad).digest("hex")},now,{fixture:true,reviewedBase:true}));
});
