// Use exact pinned educational HTML. Separate rehearsal tree, no live edits.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,mkdirSync,existsSync} from "node:fs";
import {dirname,join} from "node:path";
import {execFileSync} from "node:child_process";
const root="transactional-guide-education-rehearsal";
assert(!existsSync(root));mkdirSync(root);
const paths=execFileSync("git",["ls-files","-z"],{cwd:"main-source",encoding:"utf8"}).split("\0").filter(p=>/^guides\/[^/]+\/[^/]+\.html$/.test(p));
const entries=[];
for(const path of paths){
 let html=readFileSync(join("main-source",path),"utf8");
 const matches=[...html.matchAll(/<script src="\.\.\/\.\.\/shared\/free-guide-education\.js" data-safety-source="([a-z0-9-]+)"><\/script>/g)];
 if(!matches.length)continue;assert.equal(matches.length,1,path);
 const [tag,source]=matches[0];
 assert(html.includes('id="manual-safety"'),path+" manual control host");
 html=html.replace(tag,'<script type="module" src="../../shared/transactional-free-guide-education.mjs" data-bfit-transactional-safety data-safety-source="'+source+'"></script>');
 assert(!html.includes('src="../../shared/free-guide-education.js"'));
 // The old safety API may be loaded as a library for its established copy, but
 // no direct localStorage writer may remain in these educational pages.
 assert(!/\blocalStorage\b/.test(html),path+" direct storage caller requires separate review");
 mkdirSync(dirname(join(root,path)),{recursive:true});writeFileSync(join(root,path),html);entries.push({path,source});
}
assert(entries.some(x=>x.path==="guides/mobility/example-week.html")&&entries.some(x=>x.path==="guides/conditioning/example-week.html"));
mkdirSync(join(root,"shared"),{recursive:true});writeFileSync(join(root,"shared/transactional-free-guide-education.mjs"),readFileSync(new URL("./transactional-free-guide-education.mjs",import.meta.url)));
writeFileSync(join(root,"entries.json"),JSON.stringify(entries,null,2));
console.log(JSON.stringify({pages:entries.length,sources:[...new Set(entries.map(x=>x.source))],releaseAdmission:false}));
