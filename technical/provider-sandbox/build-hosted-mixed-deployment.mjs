// No credentials, no deployment. Build from Deno-resolved local import graph.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,mkdirSync,lstatSync,realpathSync} from "node:fs";
import {resolve,relative,dirname,join} from "node:path";
import {fileURLToPath} from "node:url";
import {createHash} from "node:crypto";
assert.equal(process.env.CI,"true");
const mode=process.argv[4]??"disabled";assert(["disabled","activation-candidate"].includes(mode));
const root=realpathSync(process.cwd()),entry=mode==="disabled"?"technical/provider-sandbox/hosted-mixed-edge-entry-candidate.ts":"technical/provider-sandbox/hosted-mixed-activation-entry-candidate.ts";
const graph=JSON.parse(readFileSync(process.argv[2],"utf8")),dest=resolve(process.argv[3]);
assert(dest.startsWith(realpathSync(process.env.RUNNER_TEMP)+"/"));
assert.equal(graph.roots.length,1);assert.equal(fileURLToPath(graph.roots[0]),join(root,entry));
assert(Array.isArray(graph.modules)&&graph.modules.length>10&&graph.modules.length<=100);
const hash=b=>createHash("sha256").update(b).digest("hex"),seen=new Set(),files=[];
for(const m of graph.modules){
 assert(typeof m.specifier==="string"&&m.specifier.startsWith("file:")&&!m.error&&m.kind!=="external");
 const path=fileURLToPath(m.specifier),name=relative(root,path);
 assert((name.startsWith("technical/provider-sandbox/")||name.startsWith("technical/advanced-tracking/"))&&/^[a-zA-Z0-9_./-]+\.(?:mjs|js|ts)$/.test(name)&&!name.split("/").includes("..")&&!seen.has(name));
 assert(!name.includes("/check-")&&!name.includes("/test-"));
 const st=lstatSync(path);assert(st.isFile()&&!st.isSymbolicLink()&&realpathSync(path)===path&&st.size<=2000000);
 const b=readFileSync(path);seen.add(name);files.push({path:name,bytes:b.length,sha256:hash(b)});
 const out=join(dest,name);mkdirSync(dirname(out),{recursive:true,mode:0o700});writeFileSync(out,b,{flag:"wx",mode:0o600});
 for(const d of m.dependencies??[]){for(const v of [d.code,d.type])if(v){assert(typeof v.specifier==="string"&&v.specifier.startsWith("file:")&&!v.error);}}
}
assert(seen.has(entry)&&seen.has("technical/provider-sandbox/hosted-mixed-restore-candidate.mjs")&&seen.has("technical/advanced-tracking/durable-workspace-replay.fixture.mjs"));
assert.equal(files.reduce((n,f)=>n+f.bytes,0)<=4000000,true);
files.sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0);
const seal=hash(JSON.stringify(files));
const manifest={entrypoint:entry,sourceRevision:process.env.GITHUB_SHA,files,seal,verifyJwt:true,enabled:false,activationCapable:mode==="activation-candidate",deploy:false,releaseAdmission:false};
assert(/^[a-f0-9]{40}$/.test(manifest.sourceRevision));
writeFileSync(join(dest,"manifest.json"),JSON.stringify(manifest,null,2),{flag:"wx",mode:0o600});
for(const f of files)assert.equal(hash(readFileSync(join(dest,f.path))),f.sha256);
console.log(JSON.stringify({audit:mode==="disabled"?"mixed-edge-disabled-bundle":"mixed-edge-activation-candidate-bundle",files:files.length,bytes:files.reduce((n,f)=>n+f.bytes,0),seal,deploy:false,releaseAdmission:false}));
