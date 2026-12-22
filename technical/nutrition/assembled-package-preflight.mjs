// Read-only preflight for the existing app packager. No generated tree or release admission.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {gzipSync} from "node:zlib";
const pinned={
"assets/bfit-design.css":"094a213976ef1ebf7d94d399d717dbd99b463032",
"technical/nutrition/diary-preview.html":"7beca88745581a9ba21b479cba64acf3fd0997ea",
"technical/nutrition/diary-preview.mjs":"66d2393a6edfb66799d6df043ca7ad4b4bd69cac",
"technical/nutrition/diary-core.mjs":"bc041b047166b42f71f9c70e6c28ebd19fb533cf",
"technical/nutrition/diary-history.mjs":"1c40f6ccf6a7cfed4ba86272303ddcdcdb0fac93",
"technical/nutrition/nutrition-core.mjs":"012b013caf83899b002720fc4c52aa985c112b6d",
"technical/nutrition/habit-preview.html":"58530d8975f9906f7364d14919739a02d42f7438",
"technical/nutrition/habit-preview.mjs":"eefeb9fd384b60adf010f80096a99e829b2a61f9",
"technical/nutrition/habit-core.mjs":"e87c696a184841bbd487368fe7ebec83e19fe423",
"technical/nutrition/nutrition-habits.json":"1c8ed7d9179cd129ec4967304b4ffc0fc7fd3b58",
"technical/nutrition/food-search.mjs":"5f3d03668dd0c689f818ae23751f0858c990a2ca",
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
