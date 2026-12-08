// Read-only identity parity for pinned website and generated local app.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,existsSync} from "node:fs";
import {join} from "node:path";
import {createHash} from "node:crypto";
const main="main-source",root="consolidated-app-audit";
const read=(dir,path)=>readFileSync(join(dir,path),"utf8");
const manifest=JSON.parse(read(main,"assets/bfit-design-manifest.json"));
const css=read(main,"assets/bfit-design.css");
const inventory=JSON.parse(read(root,"app/package-inventory.json"));
assert.equal(inventory.releaseAdmission,false);
const hash=s=>createHash("sha256").update(s).digest("hex");
const inventoryPaths=new Set(inventory.entries.map(x=>x.path));
const blocks=[
 ["bfit-design-system","assets/bfit-design.css",true],
 ["bfit-interaction-pass2","assets/bfit-interaction.css",true],
 ["bfit-visual-navigation","assets/bfit-visual-navigation.css",false],
 ["bfit-contents-standard","assets/bfit-contents.css",false]
];
const extract=(html,id)=>[...html.matchAll(new RegExp('<style id="'+id+'">([\\s\\S]*?)<\\/style>','g'))].map(m=>m[1]);
const attr=(html,name)=>html.match(new RegExp('<html\\b[^>]*\\b'+name+'="([^"]+)"','i'))?.[1];
function checkPage(html,expected,label,sourceHtml){
 const [resource,surface,accent]=expected;
 assert.equal(attr(html,"data-bfit-resource"),resource,label+" resource");
 assert.equal(attr(html,"data-bfit-surface"),surface,label+" surface");
 const rule=css.match(new RegExp('html\\[data-bfit-resource="'+resource+'"\\],\\[data-bfit-card="'+resource+'"\\]\\{--bfit-resource-accent:([^}]+)\\}'));
 assert(rule,label+" canonical accent rule missing");
 assert.equal(rule[1].trim().toLowerCase(),accent.toLowerCase(),label+" accent");
 let checked=0;
 for(const [id,file,required] of blocks){
  const copy=extract(html,id);
  const reference=sourceHtml===undefined?null:extract(sourceHtml,id);
  if(reference)assert.deepEqual(copy,reference,label+" "+id+" source drift");
  if(required)assert.equal(copy.length,1,label+" "+id);
  assert(copy.length<=1,label+" duplicate "+id);
  if(copy.length){assert.equal(copy[0],(id==="bfit-contents-standard"?"":"\n")+read(main,file),label+" "+id+" CSS drift");checked++;}
 }
 return checked;
}
let sourceSnapshots=0,appSnapshots=0,offlineSnapshots=0;const app=[],offline=[];
for(const [p,expected] of Object.entries(manifest)){
 const html=read(main,p);sourceSnapshots+=checkPage(html,expected,p);
 if(inventoryPaths.has(p)){appSnapshots+=checkPage(read(root,p),expected,"app/"+p,html);app.push(p);}
 for(const copy of inventoryPaths){
  if(copy.match(/^offline\/releases\/[^/]+\/(.+)$/)?.[1]===p){
   offlineSnapshots+=checkPage(read(root,copy),expected,copy,html);offline.push(copy);
  }
 }
}
assert(app.length>=9,"No meaningful app visual identity coverage");
assert(offline.length>=9,"No meaningful offline visual identity coverage");
const shell=read(root,"app/index.html");
const shellRule=shell.match(/:root\{([^}]+)\}/)?.[1];assert(shellRule,"shell root rule missing");
const canonical=css.match(/html\[data-bfit-surface="dark"\]\{([^}]+)\}/)?.[1];assert(canonical);
const tokens=s=>Object.fromEntries([...s.matchAll(/(--[\w-]+):([^;]+)/g)].map(m=>[m[1],m[2].trim().toLowerCase()]));
const a=tokens(shellRule),b=tokens(canonical);
const roles={"--bg":"--bfit-bg","--panel":"--bfit-card","--text":"--bfit-text","--muted":"--bfit-muted","--border":"--bfit-line","--accent":"--bfit-action"};
const shellRoles=Object.entries(roles).map(([local,standard])=>{assert(a[local]&&b[standard]);return {local,standard,current:a[local],canonical:b[standard],matches:a[local]===b[standard]};});
const luminance=hex=>{assert.match(hex,/^#[0-9a-f]{6}$/);return [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((s,x,i)=>s+x*[.2126,.7152,.0722][i],0);};
const contrast=(x,y)=>{const [hi,lo]=[luminance(x),luminance(y)].sort((a,b)=>b-a);return (hi+.05)/(lo+.05);};
const actionInk=shell.match(/\.action\{background:var\(--accent\);color:(#[a-f0-9]{6})/)?.[1];assert(actionInk,"Missing shell action ink");
const pairs=[["text/bg",a["--text"],a["--bg"]],["text/panel",a["--text"],a["--panel"]],["muted/bg",a["--muted"],a["--bg"]],["muted/panel",a["--muted"],a["--panel"]],["primary action",actionInk,a["--accent"]]];
if(process.env.BFIT_REQUIRE_SHELL_ALIGNMENT==="1"){assert(shellRoles.every(r=>r.matches),"Canonical shell color role drift");assert.equal(actionInk,b["--bfit-action-ink"]);assert(shell.includes("color:"+b["--bfit-heading"]+"}"),"Heading token drift");}
const contrastChecks=pairs.map(([role,fg,bg])=>({role,ratio:contrast(fg,bg),minimum:4.5}));for(const p of contrastChecks)assert(p.ratio>=p.minimum,p.role);
const report={scope:"static design snapshot and shell role comparison; no visual conformance or user validation",sourcePages:Object.keys(manifest).length,sourceSnapshots,appPages:app,appSnapshots,offlinePages:offline,offlineSnapshots,sourceStyleSHA256:hash(css),shellRoles,contrastChecks,manualReview:["Shell role differences: align or explicitly retain after visual review; no global theme rewrite.","Actual contrast across dynamic states, keyboard, reflow, small controls and physical devices require browser/manual evidence.","Storefront is separately hosted; source artifact parity unavailable."],releaseAdmission:false};
writeFileSync("ecosystem-visual-contract-report.json",JSON.stringify(report,null,2)+"\n");
console.log("VISUAL CONTRACT "+JSON.stringify(report));
