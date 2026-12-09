// Build an isolated review package only. Never deploy or modify the public beta.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync,writeFileSync,mkdirSync,existsSync,readdirSync,lstatSync} from "node:fs";
import {join} from "node:path";
const root="technical/provider-sandbox",out="bfit-private-auth-review";
const expected={
 "browser-auth-qualification.html":"7528a314081caab9b30186fc01c1b360a8cedfbe",
 "browser-auth-qualification-ui.mjs":"ad53003ddba519335397aa9c37e76ba3d6cc9f32",
 "browser-auth-qualification.mjs":"f582e27b14ee91b7440e757d88f5151e52d529cb",
 "browser-auth-qualification.css":"15814b8c04376bf65d80205c26f0e010a3309ec9"
};
const sha=b=>createHash("sha256").update(b).digest("hex");
const gitBlob=b=>createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex");
assert.equal(process.argv.length,2);
assert(!existsSync(out),"Refusing to overwrite a prior review package");
const entries=[];
for(const [name,blob] of Object.entries(expected)){
 const path=join(root,name);assert(lstatSync(path).isFile()&&!lstatSync(path).isSymbolicLink());
 const bytes=readFileSync(path);assert.equal(gitBlob(bytes),blob,"Qualified source changed: "+name);
 entries.push({name,blob,sha256:sha(bytes),bytes:bytes.length});
}
const headers={
 "Cache-Control":"no-store, max-age=0",
 "Content-Security-Policy":"default-src 'none'; script-src 'self'; style-src 'self'; connect-src https://plymigufepnnlzgybpuh.supabase.co; form-action 'none'; base-uri 'none'; frame-ancestors 'none'; worker-src 'none'; object-src 'none'",
 "X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer",
 "X-Frame-Options":"DENY","X-Robots-Tag":"noindex, nofollow",
 "Permissions-Policy":"camera=(), microphone=(), geolocation=()"
};
const headerFile="/*\n"+Object.entries(headers).map(([k,v])=>"  "+k+": "+v).join("\n")+"\n";
mkdirSync(join(out,"assets"),{recursive:true});
for(const e of entries)writeFileSync(join(out,"assets",e.name),readFileSync(join(root,e.name)),{flag:"wx"});
writeFileSync(join(out,"assets","_headers"),headerFile,{flag:"wx"});
const config={scope:"isolated owner-only review",requiresIndependentOrigin:true,requiresCloudflareAccess:true,requiresExactOriginAndAccessReadback:true,preview_urls:false,assets:{directory:"./assets",html_handling:"none",not_found_handling:"none"},deploy:false,releaseAdmission:false,trainingWrites:false};
const report={sourceCommit:"aa003dda79c3e683772ac05c9dc775bbcb413bb1",qualifiedRun:48416552369,entries,headersSha256:sha(headerFile),assetBytes:entries.reduce((a,e)=>a+e.bytes,0),config,deploy:false,liveAuth:false,releaseAdmission:false};
writeFileSync(join(out,"review.json"),JSON.stringify(report,null,2)+"\n",{flag:"wx"});
assert.deepEqual(readdirSync(join(out,"assets")).sort(),[...Object.keys(expected),"_headers"].sort());
for(const e of entries)assert.equal(sha(readFileSync(join(out,"assets",e.name))),e.sha256);
assert.equal(sha(readFileSync(join(out,"assets","_headers"))),report.headersSha256);
console.log(JSON.stringify(report));
