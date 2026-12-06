import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {directCheckout} from "./build-live-storefront.mjs";
const read=path=>readFileSync(new URL(path,import.meta.url),"utf8");
const source=read("../build/index.html");
const programs=JSON.parse(read("../config/bfit-program-catalog.json")).groups.flatMap(g=>g.items.map(p=>p.id));
const video=JSON.parse(read("../config/bfit-video-review-catalog.json")).families.flatMap(f=>f.prices.map(p=>p.sku));
// Synthetic URL-shaped strings, never opened or written as an actual storefront.
const links=Object.fromEntries(programs.map((k,i)=>[k,"https://buy.stripe.com/SYNTHETIC_NOT_A_PAYMENT_LINK_"+i]));
test("all 36 existing offerings, fixed prices, direct program checkout and review booking before payment",()=>{
 assert.equal(programs.length,28);assert.equal(video.length,6);
 const out=directCheckout(source,links);
 const actions=[...out.matchAll(/data-interest-offer="([^"]+)" href="([^"]+)"/g)].map(m=>[m[1],m[2]]);
 assert.equal(actions.length,36);assert.equal(new Set(actions.map(a=>a[0])).size,36);
 for(const k of programs)assert.deepEqual(actions.find(a=>a[0]===k),[k,links[k]]);
 for(const k of video)assert.match(actions.find(a=>a[0]===k)[1],/^mailto:trainwithbfit@gmail\.com\?/);
 assert.match(out,/All reviews and included follow-up must be completed within 30 days of payment/);
 assert.equal((out.match(/href="https:\/\/buy\.stripe\.com\//g)||[]).length,28);
 for(const k of ["coaching_premium","coaching_elite"])assert.match(actions.find(a=>a[0]===k)[1],/^https:\/\/docs\.google\.com\/forms\//);
 const money=s=>[...s.matchAll(/\$\d+(?:\.\d{2})?/g)].map(x=>x[0]).sort();
 assert.deepEqual(money(out),money(source));assert.ok(!out.includes("premade-hypertrophy"));assert.ok(!out.includes("premade-body-recomposition"));
 assert.ok(!/sk_live_|sk_test_|rk_live_|rk_test_/.test(out));
});
test("reject missing, duplicate, wrong-key, and unsafe routes",()=>{
 const missing={...links};delete missing[programs[0]];assert.throws(()=>directCheckout(source,missing));
 assert.throws(()=>directCheckout(source,{...links,[programs[0]]:links[programs[1]]}));
 assert.throws(()=>directCheckout(source,{...links,[programs[0]]:"https://example.invalid/test"}));
 assert.throws(()=>directCheckout(source,{...missing,[video[0]]:links[programs[0]]}));
 assert.throws(()=>directCheckout(source,{...missing,unexpected:links[programs[0]]}));
});

test("live candidate contains no leftover development wording",()=>{const h=directCheckout(source,links);assert.doesNotMatch(h,/ · in development|These are still being developed\.|I’m still putting these programs together\./);});

test("video review copy describes an agreed schedule and does not promise an unapproved resend or turnaround",()=>{const h=directCheckout(source,links);assert.match(h,/when you’ll send your clips and when you’ll receive feedback/);assert.match(h,/All purchased reviews and included follow-up must fit within 30 days of payment/);assert.doesNotMatch(h,/I plan to let you resend it|I’m making sure I have enough time|I’ll agree on a schedule that completes the service within 30 days of payment/);assert.match(h,/I’ll confirm the delivery date for your program/);});
