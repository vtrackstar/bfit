import assert from "node:assert/strict";
import {readFileSync,writeFileSync,mkdirSync,existsSync} from "node:fs";
import {resolve,relative,dirname} from "node:path";
import {fileURLToPath} from "node:url";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
const root=resolve(dirname(fileURLToPath(import.meta.url)),".."),out="owner-account-pilot",entry="provider-sandbox/customer-owner-pilot-entry.ts",files=new Map();
const shared=new Set(["app-integration/connected-family-coverage.mjs"]);
assert(!existsSync(out));
function visit(path){
 if(files.has(path))return;
 const source=readFileSync(resolve(root,path),"utf8");
 assert(!path.includes("..")&&!path.includes(".fixture.")&&!path.includes("test.mjs")&&(path.startsWith("provider-sandbox/")||shared.has(path)),path);
 files.set(path,source);
 for(const m of source.matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s*)["']([^"']+)["']/g)){
  const target=m[1];
  if(target.startsWith(".")){const p=relative(root,resolve(root,dirname(path),target));assert(!p.startsWith(".."),p);visit(p);}
  else assert(target==="jsr:@db/postgres@0.19.5","Unreviewed external dependency: "+target);
 }
}
visit(entry);
assert(files.has("app-integration/connected-family-coverage.mjs"));
assert.equal(files.size,18,"Unexpected dependency graph change");
for(const [path,content] of files){const p=resolve(out,"source",path);mkdirSync(dirname(p),{recursive:true});writeFileSync(p,content,{flag:"wx"});if(/\.(mjs|ts)$/.test(path))execFileSync(process.execPath,["--experimental-strip-types","--check",p]);}
const sha=b=>createHash("sha256").update(b).digest("hex");
writeFileSync(out+"/manifest.json",JSON.stringify({name:"bfit-owner-account-pilot",entrypoint_path:entry,verify_jwt:false,customProxyAuthentication:true,publicEnrollment:false,ownerEnrollmentEnabledByDefault:false,providerCreation:false,trainingWrites:false,enabledByDefault:false,files:[...files].sort(([a],[b])=>a.localeCompare(b)).map(([name,content])=>({name,bytes:Buffer.byteLength(content),sha256:sha(content)}))},null,2),{flag:"wx"});
console.log("Owner pilot graph sealed; no deployment or activation",files.size);
