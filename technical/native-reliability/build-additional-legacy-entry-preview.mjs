// Private navigation bridge for four older, unsupported guide versions.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,mkdirSync} from "node:fs";
import {join,dirname} from "node:path";
import {createHash} from "node:crypto";
import {legacyAliases} from "./local-app-route-contract.mjs";
const inventory=JSON.parse(readFileSync("supported-route-bridge-inventory.json","utf8"));
const root="additional-legacy-entry-preview",src="main-source";
const sha=b=>createHash("sha256").update(b).digest("hex");
const escape=s=>s.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
const plans=[
 {slug:"foundation",title:"Foundation Training",current:"example-week.html",mapped:[["main","guide-contents","Guide contents"]]},
 {slug:"athleticism",title:"Athleticism",current:"example-week.html",mapped:[["app","guide-contents","Guide contents"]]},
 {slug:"gamer-fit",title:"Gamer Fit",current:"walkthrough.html",mapped:[
 ["main-content","guide-contents","Guide contents"],
 ["book-i-feel-better-while-gaming","book-one","Feel better while gaming"],
 ["book-ii-move-better-every-day","book-two","Move better every day"],
 ["book-iii-build-a-routine-that-lasts","book-three","Build a routine that lasts"]]},
 {slug:"run-strong",title:"Run Strong",current:"example-week.html",mapped:[
 ["top","guide-contents","Guide contents"],["first-run","first-run","Introductory run–walk"],["zones","zones","Training zones"]]}
];
const staticIds=html=>new Set([...html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,"").replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi,"").matchAll(/<([a-z][a-z0-9]*)\b[^>]*\bid\s*=\s*["']([^"']+)["'][^>]*>/gi)].map(m=>m[2]));
mkdirSync(root);const manifest=[];
for(const p of plans){
 const path="guides/"+p.slug+"/index.html",current="guides/"+p.slug+"/"+p.current;
 const previous=inventory.additional.find(r=>r.path===path),next=inventory.routes.find(r=>r.path===current);
 assert(previous&&next?.kind==="education-safety");
 const old=readFileSync(join(src,path),"utf8"),original=readFileSync(join(src,current),"utf8");
 assert.equal(sha(old),previous.sha256);assert.equal(sha(original),next.sourceSha256);
 const ids=staticIds(old),destIds=staticIds(original);
 const maps=p.mapped.map(([from,to,label])=>{assert(ids.has(from),path+" "+from);assert(destIds.has(to),current+" "+to);return {from,to,label,scope:"topic-level navigation; not equivalent historic workout or state"};});
 const links=maps.map(m=>'<li id="'+escape(m.from)+'"><a href="/bfit/'+current+'#'+escape(m.to)+'">'+escape(m.label)+'</a></li>').join("");
 const html='<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>'+escape(p.title)+' | BFit private transition test</title><style>body{font:1rem/1.55 system-ui,sans-serif;background:Canvas;color:CanvasText;margin:0}main{max-width:38rem;padding:1rem;margin:auto;overflow-wrap:anywhere}a{display:inline-flex;align-items:center;min-height:44px}a:focus-visible{outline:3px solid currentColor;outline-offset:3px}li:target{outline:2px solid currentColor;padding:4px}</style></head><body><main><p>BFit Training · private transition test</p><h1>'+escape(p.title)+'</h1><p>This is a check of the older guide address. Your previous records remain in their original browser. Do not start or resume affected training.</p><p><a href="/bfit/record-review/index.html">Review saved website records</a></p><p><a href="/bfit/'+current+'#guide-contents">Read the current guide</a></p><h2>Find a related topic</h2><p>Some older bookmarks do not have an exact match. These links open related reading, not your old workout, plan or saved progress. Keep your original bookmark and records.</p><ul>'+links+'</ul></main></body></html>\n';
 assert(!/<script|<form|http-equiv|\bon(?:load|click)=/i.test(html));
 const dest=join(root,path);mkdirSync(dirname(dest),{recursive:true});writeFileSync(dest,html,{flag:"wx"});
 manifest.push({path,current,aliases:legacyAliases(path),originalSha256:previous.sha256,previewSha256:sha(html),staticIdentifierCandidates:ids.size,topicMappings:maps,unmappedStaticIdentifiers:[...ids].filter(id=>!maps.some(m=>m.from===id)).sort(),dynamicFragmentsReviewed:false,oldRecordsRetained:true,trainingAuthorized:false});
}
assert.equal(manifest.length,4);assert.equal(manifest.flatMap(r=>r.aliases).length,8);
writeFileSync(root+"/additional-entry-manifest.json",JSON.stringify({source:inventory.source,routes:manifest,scope:"private navigation preview; not complete content or bookmark equivalence",deploy:false,trainingAuthorized:false,restoreAuthorized:false},null,2)+"\n",{flag:"wx"});
console.log(JSON.stringify({additionalEntries:4,aliases:8,topicMappings:manifest.reduce((n,r)=>n+r.topicMappings.length,0),unmappedStaticIdentifiers:manifest.reduce((n,r)=>n+r.unmappedStaticIdentifiers.length,0),sourceChanges:0,deploy:false}));
