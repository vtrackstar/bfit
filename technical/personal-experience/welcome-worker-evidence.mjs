// Build-only transform. Keep existing download manager permissions and
// worker cache behavior intact; add one boolean-only entry evidence query.
import assert from "node:assert/strict";
export function presentEntryWorker(source){
 const anchor=' if(!port||event.source?.url!==new URL("install/download.html",prefix).href)return;';
 const insertion=' if(data?.kind==="bfit-entry-window-evidence-v1"){\n'+
 '  if(!port||event.source?.type!=="window"||event.source.url!==new URL("app/index.html",prefix).href)return;\n'+
 '  event.waitUntil((async()=>{let soleWindow=false;try{\n'+
 '   if(!self.registration.installing&&!self.registration.waiting){\n'+
 '    const windows=await self.clients.matchAll({type:"window",includeUncontrolled:true});\n'+
 '    soleWindow=windows.length===1&&windows[0].id===event.source.id&&windows[0].url===event.source.url;\n'+
 '   }\n'+
 '  }catch{}try{port.postMessage({kind:"bfit-entry-window-evidence-v1",soleWindow});}finally{port.close();}})());return;\n'+
 ' }\n';
 assert.equal(source.split(anchor).length,2);
 assert(!source.includes("bfit-entry-window-evidence-v1"),"Worker evidence already applied");
 return source.replace(anchor,insertion+anchor);
}
