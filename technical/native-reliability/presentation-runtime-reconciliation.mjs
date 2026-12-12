// Run actual previously verified native tests against the inspected presentation source.
// Changes to harness are limited to exact pin/hash and a static seed page absent in the presentation tree.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync,writeFileSync,mkdirSync,rmSync,existsSync} from "node:fs";
import {dirname} from "node:path";
const ux="542a2839086e41ae969405af0f440660d68329cf",dir="technical/native-reliability";
const variants={
 assessment:{file:"native-initial-assessment-browser.mjs",root:"free-source",old:"386398b65b499046798c1db5d17753207691b781",hashes:{"c4a5fca7510c35a4a01f7afda138de3ea8129dbf":"1135adb70e20d67b06cbcff1e2a7d4350cad766d","e42ced60228e2745d0de983a9bf798f02e818443":"cc1a886603eef163d3de6ed1adf42a95f007abad"}},
 autosave:{file:"native-snapshot-autosave-browser.mjs",root:"free-source",old:"386398b65b499046798c1db5d17753207691b781",hashes:{"c4a5fca7510c35a4a01f7afda138de3ea8129dbf":"1135adb70e20d67b06cbcff1e2a7d4350cad766d","e42ced60228e2745d0de983a9bf798f02e818443":"cc1a886603eef163d3de6ed1adf42a95f007abad"}},
 pistol:{file:"pistol-recovery-ui-browser.mjs",root:"free-source",old:"386398b65b499046798c1db5d17753207691b781",hashes:{"1d78a76fc378ca101540ded2451465001b6e87e7":"82e9da4c3ab96b4a8f12c4286d896e030bf82ffa"}},
 run:{file:"native-5k-transaction-ui-browser.mjs",root:"5k-source",old:"04660120a742fec25543dc5a8e0d53f3d0926110",hashes:{"daf6b3b6d2384020c418ef046276575fc399b500":"428486d2a4756e12d6dcaacccbcc78355aaa7eb7"}}
};
const name=process.argv[2],v=variants[name];assert(v,"Unknown variant");
const git=(...a)=>execFileSync("git",a,{cwd:v.root,encoding:"utf8"}).trim();
assert.equal(git("rev-parse","HEAD"),ux);
let source=readFileSync(dir+"/"+v.file,"utf8");
for(const [a,b] of [[v.old,ux],...Object.entries(v.hashes)]){assert.equal(source.split(a).length,2,"Exact source pin "+a);source=source.replace(a,b);}
const seed=v.root+"/technical/offline/native/transaction-fixture.html",createdSeed=!existsSync(seed)&&source.includes("/technical/offline/native/transaction-fixture.html");
if(createdSeed){mkdirSync(dirname(seed),{recursive:true});writeFileSync(seed,'<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Local fictional storage diagnostic</title></head><body><p>Fictional diagnostic only. Do not enter customer information.</p></body></html>\n',{flag:"wx"});}
const generated=dir+"/.presentation-runtime-"+name+".mjs";writeFileSync(generated,source,{flag:"wx"});
try{console.log("PRESENTATION-RUNTIME "+JSON.stringify({name,ux,scope:"diagnostic only; no actual source merge"}));execFileSync(process.execPath,[generated],{stdio:"inherit"});}
finally{rmSync(generated,{force:true});if(createdSeed)rmSync(seed,{force:true});}
