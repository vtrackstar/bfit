import assert from "node:assert/strict";
import {buildHostingRehearsal as build,reviewHostingReadback as review} from "./inert-hosting-adapter.mjs";
const config={version:1,scope:"inert-host-rehearsal",name:"bfit-host-check",origin:"https://rehearsal.example",basePath:"/bfit/app/",candidate:"a".repeat(40),sourceSeal:"b".repeat(64)};
const x=build(config);let checks=0;
const ck=(ok,m)=>{assert(ok,m);checks++};
ck(x.inventory.length===2&&Object.keys(x.publicFiles).length===2,"exact inert files");
ck(!JSON.stringify(x.publicFiles).includes("<script")&&!JSON.stringify(x.publicFiles).includes("localStorage"),"no application runtime");
ck(JSON.stringify(build(config))===JSON.stringify(x),"reproducible");
const cf=JSON.parse(x.providerConfigs["wrangler.jsonc"]);
ck(cf.assets.directory==="./public"&&cf.assets.html_handling==="none"&&cf.assets.not_found_handling==="none"&&!cf.workers_dev&&!cf.preview_urls&&!cf.main,"static config only");
ck(x.providerConfigs["netlify.toml"]==='[build]\n  publish = "public"\n',"alternate uses same public directory");
ck(x.headerFile.includes("default-src 'none'")&&x.headerFile.includes("noindex, nofollow")&&x.headerFile.includes("no-store"),"inert header restrictions");
for(const origin of ["http://test.example","https://test.example/","https://test.example/path","https://test.example:8443","https://vtrackstar.github.io","https://bfittraining.tiiny.site","https://localhost","https://user@test.example","https://TEST.example"]) {assert.throws(()=>build({...config,origin}));checks++;}
for(const basePath of ["/","/app","//app/","/app/../","/app/%2e/","/app/?q/"]) {assert.throws(()=>build({...config,basePath}));checks++;}
for(const patch of [{scope:"local-public"},{version:2},{name:"../bad"},{candidate:"latest"},{sourceSeal:"invalid"},{extra:true}]){assert.throws(()=>build({...config,...patch}));checks++;}
const headers=Object.fromEntries(x.headerFile.trim().split("\n").slice(1).map(s=>s.trim().split(/: (.*)/s).slice(0,2)));
const proof={adapterDigest:x.adapterDigest,responses:x.inventory.map(e=>({url:config.origin+"/"+e.path,status:200,body:x.publicFiles[e.path],headers:{...headers,"content-type":e.path.endsWith(".html")?"text/html; charset=utf-8":"application/json"}})),missing:{url:config.origin+config.basePath+"missing-bfit-rehearsal.js",status:404}};
const result=review(x,proof);ck(result.status==="inert-readback-matches"&&!result.deploy&&!result.releaseAdmission&&!result.trainingAuthorized,"match never authorizes");
const refuse=(mutate)=>{const p=structuredClone(proof);mutate(p);const r=review(x,p);ck(r.status==="blocked"&&!r.deploy&&!r.releaseAdmission,"refuse mismatched evidence");};
refuse(p=>p.adapterDigest="c".repeat(64));
refuse(p=>p.responses.pop());
refuse(p=>p.responses[0].body+=" ");
refuse(p=>p.responses[0].status=302);
refuse(p=>p.responses[0].url=p.responses[0].url.replace(config.origin,"https://else.example"));
refuse(p=>p.responses[0].headers["Cache-Control"]="public");
refuse(p=>delete p.responses[0].headers["Content-Security-Policy"]);
refuse(p=>p.responses[0].headers["Set-Cookie"]="x=y");
refuse(p=>p.responses[0].headers["Service-Worker-Allowed"]="/");
refuse(p=>p.responses[1].headers["content-type"]="text/html");
refuse(p=>p.responses[1]=p.responses[0]);
refuse(p=>p.missing.status=200);
refuse(p=>p.missing.url=config.origin+"/missing.js");
ck(review({...x,publicFiles:{...x.publicFiles,"private.json":"{}"}},proof).status==="blocked","unexpected asset rejected");
const moved=build({...config,origin:"https://alternate.example"});ck(moved.adapterDigest!==x.adapterDigest&&review(moved,proof).status==="blocked","origin change invalidates readback");
console.log(JSON.stringify({checks,scope:"inert provider configuration and synthetic HTTP readback matching; no actual host",releaseAdmission:false}));
