// Release content parity gate: compare the reviewed website checkout with
// the app build source before packaging. Do not silently repin native code
// or replace transformed workout controllers after a package is sealed.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
const [website,appSource]=process.argv.slice(2);
assert(website&&appSource,"Usage: node check-website-content-parity.mjs <website checkout> <app source checkout>");
const files=root=>execFileSync("git",["ls-files","-z","--","guides/","milestones/","exercise-library/","shared/"],{cwd:root}).toString().split("\0").filter(p=>/\.(html|js|mjs|json|css)$/.test(p)).sort();
const hash=(root,p)=>createHash("sha256").update(readFileSync(root+"/"+p)).digest("hex");
const a=files(website),b=files(appSource),all=[...new Set([...a,...b])].sort();
const differences=all.filter(p=>!a.includes(p)||!b.includes(p)||hash(website,p)!==hash(appSource,p));
for(const p of differences)console.error("Content source differs: "+p);
assert.equal(differences.length,0,"Refresh reviewed app source and rebuild its transformed package; never refresh release evidence without verification.");
console.log("BFIT_CONTENT_SOURCE_PARITY_PASS; files="+all.length);
