// Read-only preflight for the existing app packager. No generated tree or release admission.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {gzipSync} from "node:zlib";
const pinned={
"assets/bfit-design.css":"094a213976ef1ebf7d94d399d717dbd99b463032",
"technical/nutrition/diary-preview.html":"030717116ce218c9dc5ded3167c357f30ef1b1bd",
"technical/nutrition/diary-preview.mjs":"a729bbd5c1ddf238858a2833e288c43ac1f017b4",
"technical/nutrition/diary-core.mjs":"ae44c3e7a9d0354deaec1946be021462dd3ca5ff",
"technical/nutrition/diary-history.mjs":"355a2bf0717b8445916356943f72db4efb9d84a2",
"technical/nutrition/nutrition-core.mjs":"012b013caf83899b002720fc4c52aa985c112b6d",
"technical/nutrition/habit-preview.html":"58530d8975f9906f7364d14919739a02d42f7438",
"technical/nutrition/habit-preview.mjs":"eefeb9fd384b60adf010f80096a99e829b2a61f9",
"technical/nutrition/habit-core.mjs":"e87c696a184841bbd487368fe7ebec83e19fe423",
"technical/nutrition/nutrition-habits.json":"1c8ed7d9179cd129ec4967304b4ffc0fc7fd3b58",
"technical/nutrition/food-search.mjs":"cd4313f5177694db05bf35485bcf7e3259183895",
"technical/nutrition/nutrition-preview.html":"92e174c46fa465bbbc758db5c2484e68e7a52556",
"technical/nutrition/full-preview-bridge.mjs":"5435f1a9dba71e7e41cf029dc8d97c767f676d8c"
};
const manifest=JSON.parse(readFileSync("technical/nutrition/offline-preview-assets.json","utf8"));
assert.deepEqual([...manifest.assets].sort(),Object.keys(pinned).sort());
assert.equal(manifest.releaseAdmission,false);
const entries=Object.entries(pinned).map(([path,sha])=>{
 const bytes=readFileSync(path);
 assert.equal(createHash("sha1").update("blob "+bytes.length+"\0").update(bytes).digest("hex"),sha,path+" changed; review pin");
 const target=path.replace(/^technical\/nutrition\//,"nutrition/");
 assert.ok(!/(^|\/)(technical|private|secrets|credentials)(\/|$)|\.draft\.|\.test\./.test(target));
 return {source:path,target,bytes:bytes.length,gzipBytes:gzipSync(bytes).length};
});
assert.equal(new Set(entries.map(e=>e.target)).size,entries.length);
const stats={candidateFiles:entries.length,rawBytes:entries.reduce((n,e)=>n+e.bytes,0),gzipBytesEstimate:entries.reduce((n,e)=>n+e.gzipBytes,0),releaseAdmission:false};
console.log("NUTRITION-PACKAGE-PREFLIGHT "+JSON.stringify(stats));
console.log("Candidate relocation only; stylesheet/navigation/module references require review, existing package inventory must remain unchanged while disabled. No actual assembly, offline install or public artifact.");
