// Provider-neutral STATIC, INERT rehearsal only. No deployment command, account,
// secret, worker code, application code, storage access or production admission.
import {createHash} from "node:crypto";
const hash=v=>createHash("sha256").update(v).digest("hex");
const exact=(o,keys)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const hex=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const name=v=>typeof v==="string"&&/^bfit-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(v)&&v.length<=50;
export function validateHostingRehearsal(c){
 if(!exact(c,["version","scope","name","origin","basePath","candidate","sourceSeal"])||c.version!==1||c.scope!=="inert-host-rehearsal"||!name(c.name)||typeof c.origin!=="string"||typeof c.basePath!=="string"||!/^\/(?:[a-z0-9][a-z0-9-]*\/)+$/.test(c.basePath)||!/^[a-f0-9]{40}$/.test(c.candidate||"")||!hex(c.sourceSeal))throw Error("Invalid rehearsal contract");
 const u=new URL(c.origin);
 if(u.protocol!=="https:"||u.origin!==c.origin||u.port||u.username||u.password||u.hostname==="vtrackstar.github.io"||u.hostname==="bfittraining.tiiny.site"||u.hostname==="localhost"||!u.hostname.includes("."))throw Error("Use an isolated canonical HTTPS hostname");
 if(u.hostname.endsWith(".workers.dev")){const labels=u.hostname.split(".");if(labels.length!==4||labels[0]!==c.name||!/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(labels[1]))throw Error("Worker name must match its assigned hostname");}
 return c;
}
const headers=Object.freeze({
 "Cache-Control":"no-store",
 "Content-Security-Policy":"default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
 "X-Content-Type-Options":"nosniff",
 "Referrer-Policy":"no-referrer",
 "X-Robots-Tag":"noindex, nofollow",
 "Permissions-Policy":"camera=(), microphone=(), geolocation=()"
});
export function buildHostingRehearsal(config){
 const c=validateHostingRehearsal(config),prefix=c.basePath.slice(1);
 const publicFiles={
  [prefix+"index.html"]:'<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>BFit hosting rehearsal</title><h1>BFit hosting rehearsal</h1><p>This page checks hosting only. Training, payments, accounts and record transfers are unavailable.</p></html>\n',
  [prefix+"probe.json"]:JSON.stringify({version:1,scope:c.scope,candidate:c.candidate,sourceSeal:c.sourceSeal,origin:c.origin,basePath:c.basePath,trainingAuthorized:false,restoreAuthorized:false,releaseAdmission:false},null,2)+"\n"
 };
 const inventory=Object.entries(publicFiles).map(([path,body])=>({path,bytes:Buffer.byteLength(body),sha256:hash(body)}));
 const headerFile="/*\n"+Object.entries(headers).map(([k,v])=>"  "+k+": "+v).join("\n")+"\n";
 // Only fixed, inert files and header directives; no catch-all redirect, worker
 // or service worker, source maps, fixture records or application assets.
 const cloudflare=JSON.stringify({name:c.name,compatibility_date:"2026-12-08",workers_dev:new URL(c.origin).hostname.endsWith(".workers.dev"),preview_urls:false,assets:{directory:"./public",html_handling:"none",not_found_handling:"none"}},null,2)+"\n";
 const netlify='[build]\n  publish = "public"\n';
 const digest=hash(JSON.stringify({contract:c,inventory,headerFile,cloudflare,netlify}));
 return {scope:c.scope,config:structuredClone(c),publicFiles,inventory,headerFile,providerConfigs:{"wrangler.jsonc":cloudflare,"netlify.toml":netlify},adapterDigest:digest,releaseAdmission:false,deploy:false,trainingAuthorized:false,restoreAuthorized:false};
}
// Evidence matcher for actual decoded GET bodies and actual response headers.
// Does not make HTTP requests or turn a passing result into a release gate.
export function reviewHostingReadback(bundle,observed){
 const fail=reason=>({status:"blocked",reason,deploy:false,releaseAdmission:false});
 try{
  const expected=buildHostingRehearsal(bundle.config);
  if(JSON.stringify(expected)!==JSON.stringify(bundle)||!exact(observed,["adapterDigest","responses","missing"])||observed.adapterDigest!==expected.adapterDigest||!Array.isArray(observed.responses)||observed.responses.length!==expected.inventory.length)return fail("Stale or invalid rehearsal evidence");
  const seen=new Set();
  for(const r of observed.responses){
   if(!exact(r,["url","status","body","headers"])||typeof r.body!=="string"||!r.headers||r.status!==200||seen.has(r.url))return fail("Unexpected response");
   const item=expected.inventory.find(e=>r.url===expected.config.origin+"/"+e.path);
   if(!item||hash(r.body)!==item.sha256||Buffer.byteLength(r.body)!==item.bytes)return fail("Incorrect decoded asset");
   const h=new Map(Object.entries(r.headers).map(([k,v])=>[k.toLowerCase(),v]));
   for(const [k,v] of Object.entries(headers))if(h.get(k.toLowerCase())!==v)return fail("Required header mismatch");
   const type=String(h.get("content-type")||"").split(";")[0].trim().toLowerCase();
   if(type!==(item.path.endsWith(".html")?"text/html":"application/json")||h.has("set-cookie")||h.has("service-worker-allowed"))return fail("Unexpected content type, cookie or worker scope");
   seen.add(r.url);
  }
  const m=observed.missing;
  if(!exact(m,["url","status"])||m.url!==expected.config.origin+expected.config.basePath+"missing-bfit-rehearsal.js"||m.status!==404)return fail("Missing asset must not resolve to fallback");
  return {status:"inert-readback-matches",deploy:false,releaseAdmission:false,trainingAuthorized:false};
 }catch{return fail("Evidence unavailable");}
}
