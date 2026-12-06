import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {catalog,extendStorefront,validateSelfDirectedRelease} from "./build-self-directed-storefront.mjs";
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
 assert.match(h,/No recurring support emails or completion discounts are included/);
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
