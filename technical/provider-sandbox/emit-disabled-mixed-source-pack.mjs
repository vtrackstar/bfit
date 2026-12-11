// Review transport for hard-disabled source ONLY, no credentials or deployment.
// Run in read-only CI after the independently sealed Deno graph passes check.
// CI logs contain only already-committed source; never use on activation graph.
import assert from "node:assert/strict";
import {readFileSync,realpathSync} from "node:fs";
import {resolve,join} from "node:path";
import {createHash} from "node:crypto";
assert.equal(process.env.CI,"true");
const dir=realpathSync(process.argv[2]);
assert(dir.startsWith(realpathSync(process.env.RUNNER_TEMP)+"/"));
const manifest=JSON.parse(readFileSync(join(dir,"manifest.json"),"utf8"));
assert.equal(manifest.entrypoint,"technical/provider-sandbox/hosted-mixed-edge-entry-candidate.ts");
assert.equal(manifest.activationCapable,false);assert.equal(manifest.enabled,false);
assert.equal(manifest.verifyJwt,true);assert.equal(manifest.releaseAdmission,false);
assert.equal(manifest.deploy,false);assert.equal(manifest.sourceRevision,process.env.GITHUB_SHA);
const hash=b=>createHash("sha256").update(b).digest("hex");
assert.equal(hash(JSON.stringify(manifest.files)),manifest.seal);
const files=manifest.files.map(f=>{
 assert(/^(technical\/provider-sandbox\/|technical\/advanced-tracking\/)[a-zA-Z0-9_./-]+\.(mjs|js|ts)$/.test(f.path)&&!f.path.split("/").includes(".."));
 const b=readFileSync(join(dir,f.path));assert.equal(b.length,f.bytes);assert.equal(hash(b),f.sha256);
 const content=b.toString("utf8");assert.equal(hash(Buffer.from(content,"utf8")),f.sha256);
 return {name:f.path,content};
});
const entry=files.find(f=>f.name===manifest.entrypoint).content;
assert(entry.includes("Deno.serve(createMixedHttp({enabled:false}));")&&!entry.includes("Deno.env"));
assert(!files.some(f=>f.name.includes("activation-candidate")||f.name.includes("activation-entry")));
const raw=Buffer.from(JSON.stringify({manifest,files}),"utf8");
const encoded=raw.toString("base64"),chunks=encoded.match(/.{1,2048}/g);
assert(chunks.length<=300&&chunks.length>0);
console.log("BFIT_DISABLED_SOURCE_PACK "+JSON.stringify({count:chunks.length,sha256:hash(raw),seal:manifest.seal,bytes:raw.length}));
for(let i=0;i<chunks.length;i++)console.log("BFIT_DISABLED_SOURCE_CHUNK "+i+" "+chunks[i]);
console.log("BFIT_DISABLED_SOURCE_END "+hash(raw));
