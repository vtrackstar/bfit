import assert from "node:assert/strict";
import {inflateSync} from "node:zlib";
import {createHash} from "node:crypto";
import {scope,entry,assets,manifest,attachInstallation,icon,worker,registration} from "./pwa-installation-contract.mjs";
let checks=0;const ck=(v,m)=>{assert(v,m);checks++;};
const m=manifest(),a=assets();
ck(m.scope===scope&&m.start_url===entry&&m.id===entry&&m.display==="standalone","exact scope and entry");
ck(m.name==="BFit Training"&&m.short_name==="BFit","brand");
ck(a.size===6,"minimum component");
for(const n of [180,192,512]){
 const p=icon(n);ck(p.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])),"PNG signature");ck(p.readUInt32BE(16)===n&&p.readUInt32BE(20)===n,"dimensions");
 const data=p.subarray(41,41+p.readUInt32BE(33));const pixels=inflateSync(data);ck(pixels.length===(n*3+1)*n,"decodable pixels");ck(p.equals(a.get("install/icon-"+n+".png")),"reproducible icon");
}
for(const i of m.icons){ck(i.type==="image/png"&&a.has(i.src.slice(scope.length)),"icon referenced");}
ck(m.icons.some(i=>i.sizes==="512x512"&&i.purpose.includes("maskable")),"maskable icon");
const html=attachInstallation("<html><head><title>BFit</title></head><body></body></html>");
ck(html.includes('rel="manifest"')&&html.includes('rel="apple-touch-icon"')&&html.includes('src="/bfit/app/install/register.mjs"'),"attach exact shell metadata");
assert.throws(()=>attachInstallation(html));checks++;
ck(!/\b(?:indexedDB|localStorage|sessionStorage|caches|skipWaiting|clients\.claim)\b/.test(worker()),"no record/cache/update mutations");
ck(!/\b(?:indexedDB|localStorage|sessionStorage|caches)\b/.test(registration),"registration does not write records");
ck(worker().includes('r.mode!=="navigate"')&&worker().includes('r.method!=="GET"'),"only same-scope GET navigation fallback");
console.log(JSON.stringify({checks,files:a.size,bytes:[...a.values()].reduce((n,x)=>n+x.length,0),scope:"independent installation contract only; actual installed device verification outstanding",releaseAdmission:false}));
