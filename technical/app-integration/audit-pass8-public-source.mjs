// Pass 8 preparation: public source inventory only, not provider reconciliation.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,existsSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {join} from "node:path";
const root=process.argv[2]||"main-source",pin="d0f04ab0e23e159d1c8d6f4cfcfda71531b00cca";
assert.equal(execFileSync("git",["rev-parse","HEAD"],{cwd:root,encoding:"utf8"}).trim(),pin);
const paths=["index.html","services/index.html","coaching/index.html","policies/privacy/index.html","policies/terms/index.html","config/bfit-program-catalog.json","config/bfit-video-review-catalog.json"];
const source=Object.fromEntries(paths.map(path=>[path,readFileSync(join(root,path),"utf8")]));
const hashes=paths.map(path=>({path,sha256:createHash("sha256").update(source[path]).digest("hex")}));
const catalog=JSON.parse(source["config/bfit-program-catalog.json"]),video=JSON.parse(source["config/bfit-video-review-catalog.json"]);
const items=catalog.groups.flatMap(g=>g.items.map(i=>({...i,group:g.slug}))),ids=new Set(items.map(i=>i.id));
assert.equal(ids.size,items.length,"duplicate public program ID");
const mapped=items.filter(i=>i.serviceId!==null),serviceIds=new Set(mapped.map(i=>i.serviceId));
assert.equal(serviceIds.size,mapped.length,"duplicate mapped service ID");
const broken=[],relations=[];
for(const i of items){
 const p=i.free;
 if(typeof p!=="string"||p.includes("..")||p.includes("\\")||p.startsWith("/")||/^[a-z]+:/i.test(p)){broken.push(i.id);continue;}
 const [path,anchor]=p.split("#");
 const file=path?(path.endsWith("/")?path+"index.html":path):"index.html";
 if(!existsSync(join(root,file))||anchor&&!readFileSync(join(root,file),"utf8").includes('id="'+anchor+'"'))broken.push(i.id);
 for(const related of i.related||[])if(!ids.has(related))relations.push({id:i.id,related});
}
const skus=video.families.flatMap(f=>f.prices.map(p=>p.sku));
assert.equal(new Set(skus).size,skus.length,"duplicate video SKU");
const store="https://bfittraining.tiiny.site/",discord="https://discord.gg/9yfqjvZPg";
assert(source["index.html"].includes(store)&&source["index.html"].includes(discord));
assert(source["services/index.html"].includes(store+"#programs")&&source["services/index.html"].includes(store+"#video-reviews")&&source["services/index.html"].includes(store+"#coaching"));
assert(source["coaching/index.html"].includes("https://docs.google.com/forms/"),"coaching intake reference");
const report={scope:"pinned public repository source only; no live provider or hosted storefront readback",commit:pin,hashes,programs:{state:catalog.state,count:items.length,groups:catalog.groups.map(g=>({slug:g.slug,count:g.items.length})),mapped:mapped.map(i=>({id:i.id,serviceId:i.serviceId})),unmapped:items.length-mapped.length,brokenFreeReferences:broken,unknownRelatedIds:relations},video:{status:video.status,skuCount:skus.length,purchaseEnabled:video.purchaseEnabled},destinations:{storefront:store,discord,coachingFormReferencePresent:true},discrepancies:["Public 28-program catalog is not evidence of private 30-program/38-offer scope or historical 36-offer scope","Accepted terms, current order and service IDs require verified existing operational authority","No live payment, intake or delivery status inferred"],privateEntitlementAuthorized:false,releaseAdmission:false};
writeFileSync("pass8-public-source-inventory.json",JSON.stringify(report,null,2));
console.log(JSON.stringify(report));
