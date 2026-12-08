// Browser qualification of isolated overlays, not production safety/authority admission.
import assert from "node:assert/strict";
import {readFileSync,existsSync,statSync} from "node:fs";
import {resolve,extname} from "node:path";
import {chromium,firefox,webkit} from "playwright";
const origin="https://legacy.bfit.invalid",base=origin+"/bfit/";
const inventory=JSON.parse(readFileSync("supported-route-bridge-inventory.json","utf8"));
const seeds=[["bfit-first-pushup-v1",'{"sample":1}'],["bfit-safety-v1:sample",'{"hold":true}'],["bfit-reference-visible-v1","on"],["foundation-prototype-v1",'{"excluded":true}']];
const lookup=new Map(inventory.routes.flatMap(r=>r.aliases.map(a=>[a,r])));
const additional=JSON.parse(readFileSync("additional-legacy-entry-preview/additional-entry-manifest.json","utf8")).routes;
const extraLookup=new Map(additional.flatMap(r=>r.aliases.map(a=>[a,r])));
const mime={".html":"text/html",".js":"text/javascript",".mjs":"text/javascript",".css":"text/css",".svg":"image/svg+xml",".png":"image/png",".jpg":"image/jpeg",".webp":"image/webp",".woff2":"font/woff2"};
const snapshot=page=>page.evaluate(()=>Object.keys(localStorage).sort().map(k=>[k,localStorage.getItem(k)]));
let checks=0;const verify=(condition,msg)=>{assert(condition,msg);checks++;};
for(const [name,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch({headless:true});
 try{
  const ctx=await browser.newContext({viewport:{width:375,height:812},serviceWorkers:"block"});
  const refused=new Set(),errors=[];
  await ctx.route("**/*",async route=>{
   const u=new URL(route.request().url());
   if(u.origin!==origin||!u.pathname.startsWith("/bfit/"))return route.abort();
   const p=u.pathname.slice(6),entry=lookup.get(u.pathname);
   if(p==="seed.html")return route.fulfill({contentType:"text/html",body:"<!doctype html><title>Private test</title>"});
   const extra=extraLookup.get(u.pathname);
   if(extra)return route.fulfill({contentType:"text/html",body:readFileSync(resolve("additional-legacy-entry-preview",extra.path))});
   if(entry){
    const dir=entry.kind==="training-entry"?"supported-route-bridge-preview":"education-transition-preview";
    return route.fulfill({contentType:"text/html",body:readFileSync(resolve(dir,entry.path))});
   }
   for(const dir of ["education-transition-preview","supported-route-bridge-preview"]){
    const f=resolve(dir,p);
    if(f.startsWith(resolve(dir)+"/")&&existsSync(f)&&statSync(f).isFile()&&mime[extname(f)])return route.fulfill({contentType:mime[extname(f)],body:readFileSync(f)});
   }
   // Only non-executable static style/image assets may come from the original source.
   const f=resolve("main-source",p);
   if(f.startsWith(resolve("main-source")+"/")&&[".css",".svg",".png",".jpg",".webp",".woff2"].includes(extname(f))&&existsSync(f)&&statSync(f).isFile())return route.fulfill({contentType:mime[extname(f)],body:readFileSync(f)});
   if(/\.(?:m?js|cjs)$/.test(p))refused.add(p);
   return route.fulfill({status:404,body:"Not in private overlay"});
  });
  const page=await ctx.newPage();page.on("pageerror",e=>errors.push(e.message));
  await page.goto(base+"seed.html");await page.evaluate(rows=>rows.forEach(([k,v])=>localStorage.setItem(k,v)),seeds);
  const before=await snapshot(page);
  for(const entry of inventory.routes){
   for(const alias of entry.aliases){
    const response=await page.goto(origin+alias);verify(response.status()===200,alias);
    verify(await page.locator('a[href="/bfit/record-review/index.html"]').count()>0,alias+" review link");
    if(entry.kind==="training-entry"){
     verify(await page.locator("script,form").count()===0,alias+" executable training surface");
     verify((await page.locator("main").innerText()).includes("not clearance"),alias+" safety");
    }else{
     await page.waitForFunction(()=>document.documentElement.dataset.bookReady==="true");
     verify(await page.locator("html").getAttribute("data-example-safety")==="paused",alias+" safety");
     const print=page.locator("[data-print-guide]");
     const expectedPrint=entry.path==="guides/gamer-fit/walkthrough.html"?0:1;
     verify(await print.count()===expectedPrint,alias+" original print availability");
     if(expectedPrint)verify(await print.isDisabled(),alias+" print disabled");
     const target=await page.locator('[data-book-chapter="lesson"]').first().getAttribute("id");
     verify(Boolean(target),alias+" chapter");
     await page.evaluate(id=>location.hash=id,target);
     await page.waitForFunction(()=>document.documentElement.dataset.bookMode==="chapter");
     verify(await page.locator("[data-book-chapter]").filter({has:page.locator("h2")}).count()>0,alias+" chapter content");
     verify(await page.evaluate(id=>{const el=document.getElementById(id);return Boolean(el&&el.getClientRects().length)},target),alias+" visible chapter");
     await page.evaluate(()=>location.hash="guide-contents");
     await page.waitForFunction(()=>document.documentElement.dataset.bookMode==="contents");
     const checkbox=page.locator('[data-bfit-reference-ui] input');
     if(await checkbox.count())await checkbox.uncheck();
    }
    verify(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),alias+" mobile overflow");
    assert.deepEqual(await snapshot(page),before,alias+" source mutation");checks++;
   }
  }
  for(const entry of additional){
   for(const alias of entry.aliases){
    const response=await page.goto(origin+alias+"#unmapped-previous-bookmark");verify(response.status()===200,alias);
    verify(await page.locator("script,form").count()===0,alias+" no legacy execution");
    verify(await page.locator("main").innerText().then(t=>t.includes("do not have an exact match")),alias+" honest fallback");
    verify(await page.locator('a[href="/bfit/record-review/index.html"]').count()===1,alias+" record review");
    verify(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),alias+" mobile width");
    for(const m of entry.topicMappings){
     await page.goto(origin+alias+"#"+m.from);
     const link=page.locator("li").filter({has:page.locator('a[href="/bfit/'+entry.current+'#'+m.to+'"]')}).locator("a");
     verify(await link.count()===1,alias+" topic link "+m.from);
     await link.click();
     await page.waitForFunction(()=>document.documentElement.dataset.bookReady==="true");
     verify(await page.evaluate(id=>{const el=document.getElementById(id);return Boolean(el&&el.getClientRects().length)},m.to),alias+" visible destination "+m.to);
    }
    assert.deepEqual(await snapshot(page),before,alias+" source mutation");checks++;
   }
  }
  verify(refused.size===0,"Unexpected scripts: "+[...refused].join(","));
  verify(errors.length===0,"Runtime errors: "+errors.join("; "));
  await ctx.close();console.log(name+" private overlay checks passed");
 }finally{await browser.close();}
}
console.log(JSON.stringify({checks,browserEngines:3,aliases:39,scope:"private intercepted overlays and representative education anchors; no actual cutover",trainingAuthorized:false,deploy:false}));
