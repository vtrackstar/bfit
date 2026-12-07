/* Public educational navigation only. No workout, safety, storage or external redirect access. */
(()=>{
"use strict";
const routes=Object.freeze({"foundation":["guides/foundation/example-week.html","Foundation Guide"],"athleticism":["guides/athleticism/example-week.html","Athleticism Guide"],"conditioning":["guides/conditioning/example-week.html","Conditioning Guide"],"gamer-fit":["guides/gamer-fit/walkthrough.html","Gamer Fit"],"run-strong":["guides/run-strong/example-week.html","Run Strong"],"mobility":["guides/mobility/example-week.html","Mobility Guide"],"keep-moving":["guides/50-plus/example-week.html","Keep Moving"],"macros":["guides/understanding-macros/index.html","Understanding Macros"],"library":["exercise-library/index.html","Exercise Library"]});
const root=new URL("../",document.currentScript.src);
const routeId=u=>{if(u.origin!==root.origin||!u.pathname.startsWith(root.pathname))return null;const path=u.pathname.slice(root.pathname.length);return Object.keys(routes).find(id=>{const p=routes[id][0];return path===p||p.endsWith("/index.html")&&path===p.slice(0,-10);})||null;};
const current=routeId(new URL(location.href));
if(!current||root.pathname.includes("/releases/"))return;
const sectionPattern=/^[A-Za-z][A-Za-z0-9_-]{0,119}$/;
function section(){
 let id;try{id=decodeURIComponent(location.hash.slice(1));}catch{return "";}
 return sectionPattern.test(id)&&document.getElementById(id)?id:"";
}
function returnContext(){
 const params=new URLSearchParams(location.search);
 if(params.getAll("bfit_from").length!==1||params.getAll("bfit_section").length>1)return null;
 const id=params.get("bfit_from"),hash=params.get("bfit_section")||"";
 if(!Object.hasOwn(routes,id)||id===current||hash&&!sectionPattern.test(hash))return null;
 const url=new URL(routes[id][0],root);
 if(hash)url.hash=hash;
 return {id,url,label:"Return to "+routes[id][1]};
}
const context=returnContext();
const makeLink=(label,href)=>{const a=document.createElement("a");a.className="bfit-nav-chip";a.textContent=label;a.href=href;return a;};
const style=document.createElement("style");
style.textContent=".bfit-guide-return{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:8px 0}.bfit-guide-return a,[data-bfit-local-back]{display:inline-flex;align-items:center;min-height:44px;max-width:100%;box-sizing:border-box;padding:8px 12px;border:1px solid currentColor;border-radius:8px;color:inherit;font-weight:700;text-decoration:underline;text-underline-offset:3px;white-space:normal;overflow-wrap:anywhere}.bfit-guide-return a:focus-visible,[data-bfit-local-back]:focus-visible{outline:3px solid var(--bfit-focus,currentColor);outline-offset:3px}@media print{.bfit-guide-return,[data-bfit-local-back]{display:none!important}}";
document.head.append(style);
let back=null,returnBox=null;
const main=document.querySelector("main")||document.body;
function update(){
 const id=section(),dest=id?document.getElementById(id):null;
 const toolbar=document.querySelector("[data-book-toolbar]");
 if(toolbar){
   const selected=dest?.closest("[data-book-chapter]");
   const a=toolbar.querySelector("a[data-bfit-local-back]")||toolbar.querySelector('a[href="#guide-contents"]');
   if(a){a.dataset.bfitLocalBack="true";let target="guide-contents",label="Back to contents";
     if(selected?.hasAttribute("data-book-choose")&&dest!==selected){
       const part=[...selected.querySelectorAll(":scope > section")].find(s=>s===dest||s.contains(dest));
       const option=dest?.closest("[data-book-option]");
       if(option&&part?.id&&part!==dest){target=part.id;label="Back to workout choices";}
       else{target=selected.id;label="Back to chapter choices";}
     }
     if(a.textContent!==label)a.textContent=label;
     if(a.hash!=="#"+target)a.href="#"+target;
   }
 }else{
   const picker=document.querySelector(".chapter-picker");
   if(picker){
     if(!back){back=makeLink("Back to contents","#guide-chapters");back.dataset.bfitLocalBack="true";picker.prepend(back);}
     back.hidden=!dest||!dest.closest("section[id]")||dest.id==="guide-chapters";
     back.style.display=back.hidden?"none":"inline-flex";
   }
 }
 if(context){
   if(!returnBox){returnBox=document.createElement("nav");returnBox.className="bfit-guide-return";returnBox.dataset.bfitConnectorReturn="true";returnBox.setAttribute("aria-label","Return to originating guide");returnBox.append(makeLink(context.label,context.url.href));}
   // Anchor near the actual destination, not above a deep-linked exercise.
   const host=dest?.closest("article.movement,[data-book-chapter],section[id]")||main;
   if(returnBox.parentNode!==host)host.prepend(returnBox);
 }
}
function annotate(a){
 if(!a?.hasAttribute("href")||a.hasAttribute("download")||a.closest("[data-bfit-connector-return]"))return;
 let dest;try{dest=new URL(a.getAttribute("href"),location.href);}catch{return;}
 const id=routeId(dest);
 if(!id||id===current)return;
 // Preserve existing deep link, search term and target. Only two bounded public navigation fields.
 dest.searchParams.delete("bfit_from");dest.searchParams.delete("bfit_section");
 dest.searchParams.set("bfit_from",current);
 const here=section();if(here)dest.searchParams.set("bfit_section",here);
 if(a.href!==dest.href)a.href=dest.href;
}
for(const event of ["pointerdown","focusin","click","auxclick","contextmenu"])document.addEventListener(event,e=>{if(e.target instanceof Element)annotate(e.target.closest("a[href]"));},true);
window.addEventListener("hashchange",update);
window.addEventListener("pageshow",update);
new MutationObserver(update).observe(main,{childList:true,subtree:true});
update();
})();
