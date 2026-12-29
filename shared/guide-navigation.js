/* Public educational navigation only. No workout, safety, storage or external redirect access. */
(()=>{
"use strict";
const routes=Object.freeze({"foundation":["guides/foundation/example-week.html","Foundation Guide"],"athleticism":["guides/athleticism/example-week.html","Athleticism Guide"],"conditioning":["guides/conditioning/example-week.html","Conditioning Guide"],"gamer-fit":["guides/gamer-fit/walkthrough.html","Gamer Fit"],"run-strong":["guides/run-strong/example-week.html","Run Strong"],"mobility":["guides/mobility/example-week.html","Mobility Guide"],"keep-moving":["guides/50-plus/example-week.html","Keep Moving"],"macros":["guides/understanding-macros/index.html","Understanding Macros"],"library":["exercise-library/index.html","Exercise Library"],"first-push-up":["milestones/first-push-up/index.html","Your First Push-Up"],"first-pull-up":["milestones/first-pull-up/index.html","Your First Pull-Up"],"first-pistol-squat":["milestones/first-pistol-squat/index.html","Your First Pistol Squat"],"first-5k":["milestones/first-5k/index.html","Your First 5K"],"first-mobility":["guides/build-your-mobility/index.html","Your First Mobility Routine"],"first-conditioning":["guides/build-your-conditioning/index.html","Your First Conditioning Workout"],"weekend-warrior":["guides/weekend-warrior/index.html","Weekend Warrior"],"glutes":["guides/build-your-glutes/index.html","Build Your Glutes"]});
const root=new URL("../",document.currentScript.src);
const routeId=u=>{if(u.origin!==root.origin||!u.pathname.startsWith(root.pathname))return null;const path=u.pathname.slice(root.pathname.length);return Object.keys(routes).find(id=>{const p=routes[id][0];return path===p||p.endsWith("/index.html")&&path===p.slice(0,-10);})||null;};
const training=new Set(["first-push-up","first-pull-up","first-pistol-squat","first-5k","first-mobility","first-conditioning","weekend-warrior","glutes"]);
const navSelectors={"first-push-up":"main>nav","first-pull-up":"#nav","first-pistol-squat":".chapter-nav","first-5k":"nav.jump","first-mobility":"[data-bfit-task-contents]","first-conditioning":"#contents","weekend-warrior":"[data-bfit-task-contents]","glutes":"[data-bfit-task-contents]"};
const current=routeId(new URL(location.href));
if(!current||root.pathname.includes("/releases/"))return;
const sectionPattern=/^[A-Za-z][A-Za-z0-9_-]{0,119}$/;
function section(){
 let id;try{id=decodeURIComponent(location.hash.slice(1));}catch{return "";}
 return sectionPattern.test(id)&&(document.getElementById(id)||(["first-push-up","first-pull-up"].includes(current)&&["start","setup","check","workout","progress","milestone","complete","completionDraft"].includes(id)))?id:"";
}
// Use the authored reading section, not a broad full-guide fragment.
function originSection(a){
 const option=a.closest('[data-book-option][id]');
 const chapter=a.closest('[data-book-chapter][id]');
 const part=chapter?[...chapter.querySelectorAll(':scope > section[id]')].find(s=>s.contains(a)):null;
 const article=a.closest('article.movement[id]');
 const reading=a.closest('section[id]');
 for(const node of [option,part,chapter,article,reading]){
  if(node&&sectionPattern.test(node.id)&&document.getElementById(node.id)===node)return node.id;
 }
 return section();
}
function returnContext(){
 const params=new URLSearchParams(location.search);
 if(params.getAll("bfit_from").length!==1||params.getAll("bfit_section").length>1)return null;
 const id=params.get("bfit_from"),hash=params.get("bfit_section")||"";
 if(!Object.hasOwn(routes,id)||id===current||training.has(id)||training.has(current)||hash&&!sectionPattern.test(hash))return null;
 const url=new URL(routes[id][0],root);
 if(hash)url.hash=hash;
 return {id,url,label:"Return to "+routes[id][1]};
}
const context=returnContext();
const makeLink=(label,href)=>{const a=document.createElement("a");a.className="bfit-nav-chip";a.textContent=label;a.href=href;return a;};
const style=document.createElement("style");
style.textContent=".bfit-guide-return{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:8px 0}.bfit-guide-return a,[data-bfit-local-back]{display:inline-flex;align-items:center;min-height:44px;max-width:100%;box-sizing:border-box;padding:8px 12px;border:1px solid currentColor;border-radius:var(--bfit-control-radius,12px);color:inherit;font-weight:700;text-decoration:none;white-space:normal;overflow-wrap:anywhere}.bfit-guide-return a:focus-visible,[data-bfit-local-back]:focus-visible{outline:3px solid var(--bfit-focus,currentColor);outline-offset:3px}@media print{.bfit-guide-return,[data-bfit-local-back]{display:none!important}}";
document.head.append(style);
let back=null,returnBox=null;
const main=document.querySelector("main")||document.body;
// Overview section shortcuts only. No training, safety, timer or storage writes.
function taskNavigation(){
 const nav=main.querySelector('[data-bfit-task-contents]');
 if(!nav)return;
 function decode(hash){try{return decodeURIComponent(hash.slice(1));}catch{return "";}}
 function reveal(id,moveFocus=false){
  if(main.hasAttribute('data-focus-view')||!sectionPattern.test(id))return;
  const link=[...nav.querySelectorAll('a[href^="#"]')].find(a=>decode(a.hash)===id);
  const target=link&&document.getElementById(id);
  if(!target||!main.contains(target)||target.closest('[hidden],[inert]'))return;
  let opened=false;
  for(let node=target;node&&node!==main;node=node.parentElement){
   if(node.tagName==='DETAILS'&&!node.open){node.open=true;opened=true;}
  }
  if(!target.getClientRects().length)return;
  if(moveFocus){
   const heading=target.matches('details')?target.querySelector(':scope > summary'):target.matches('h1,h2,h3,h4')?target:target.querySelector('h2,h3,h4')||target;
   if(!heading||!heading.getClientRects().length)return;
   if(!heading.matches('summary,button,a[href],input,select,textarea'))heading.tabIndex=-1;
   heading.focus({preventScroll:true});
  }
  // Do not override native history scroll restoration when already visible.
  if(moveFocus||opened)target.scrollIntoView({block:'start',behavior:'instant'});
 }
 nav.addEventListener('click',event=>{
  const link=event.target instanceof Element?event.target.closest('a[href^="#"]'):null;
  if(!link||!nav.contains(link)||event.defaultPrevented||event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||link.target||link.hasAttribute('download'))return;
  const id=decode(link.hash);
  // Reveal the authored overview target before native fragment navigation.
  // Keep the native hash/history change and defer focus until the URL agrees.
  reveal(id);
  requestAnimationFrame(()=>{if(decode(location.hash)===id)reveal(id,true);});
 });
 function restore(){const hash=location.hash;requestAnimationFrame(()=>{if(location.hash===hash&&hash)reveal(decode(hash));});}
 window.addEventListener('hashchange',restore);
 restore();
}
if(['weekend-warrior','glutes','first-mobility'].includes(current))taskNavigation();
function availableHost(node){
 if(!node||!node.isConnected||!node.getClientRects().length)return false;
 for(let n=node;n&&n!==main;n=n.parentElement){
  if(n.hidden||n.hasAttribute('data-book-hide')||n.tagName==='DETAILS'&&!n.open)return false;
 }
 return true;
}
function returnHost(dest){
 // Glossary deep links use ?term=, not a URL fragment. Do not add or retain a search term in return context.
 if(current==='library'&&!dest){
  const term=new URLSearchParams(location.search).get('term');
  const glossary=document.querySelector('[data-bfit-glossary]');
  const entry=term&&sectionPattern.test(term)?document.getElementById('term-'+term):null;
  if(entry&&glossary?.contains(entry)&&availableHost(entry))return entry;
  if(term&&availableHost(glossary))return glossary;
 }
 const host=dest?.closest('article.movement,[data-book-chapter],section[id]');
 return availableHost(host)?host:main;
}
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
     // Keep a direct contents route available even from a nested workout option.
     let contents=toolbar.querySelector("[data-bfit-direct-contents]");
     if(target!=="guide-contents"){
       if(!contents){contents=makeLink("Contents","#guide-contents");contents.dataset.bfitDirectContents="true";a.after(contents);}
     }else contents?.remove();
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
 if(training.has(current)){
   // Scroll/focus only: keep the native session, timer, form and safety state in place.
   const nativeNav=document.querySelector(navSelectors[current]);
   if(nativeNav){
     if(!back){back=makeLink("Back to guide sections","#");back.dataset.bfitLocalBack="true";back.addEventListener("click",e=>{e.preventDefault();const nav=document.querySelector(navSelectors[current]);if(!nav)return;for(let n=nav;n;n=n.parentElement)if(n.tagName==="DETAILS")n.open=true;const target=nav.querySelector("a[href],button:not([disabled]),summary")||nav;if(!target.matches("a,button,summary"))target.tabIndex=-1;target.focus({preventScroll:true});nav.scrollIntoView({block:"start"});});}
     const host=document.querySelector("#view,#screen")||main;
     if(host===main){if(back.parentNode!==main)main.prepend(back);}else if(back.parentNode!==host.parentNode||back.nextElementSibling!==host)host.before(back);
   }
 }
 if(context){
   if(!returnBox){returnBox=document.createElement("nav");returnBox.className="bfit-guide-return";returnBox.dataset.bfitConnectorReturn="true";returnBox.setAttribute("aria-label","Return to originating guide");returnBox.append(makeLink(context.label,context.url.href));}
   // Anchor near the actual destination, not above a deep-linked exercise.
   const host=returnHost(dest);
   if(returnBox.parentNode!==host){
    const summary=host.tagName==='DETAILS'?host.querySelector(':scope > summary'):null;
    if(summary)summary.after(returnBox);else host.prepend(returnBox);
   }
 }
}
function annotate(a){
 if(!a?.hasAttribute("href")||a.hasAttribute("download")||a.closest("[data-bfit-connector-return]"))return;
 let dest;try{dest=new URL(a.getAttribute("href"),location.href);}catch{return;}
 const id=routeId(dest);
 if(!id||id===current)return;
 // Keep workout connectors exactly as authored. Only read-only guide sources
 // carry a return context, so we never create a second active workout or navigate one away.
 if(training.has(current)||training.has(id))return;
 // Preserve existing deep link, search term and target. Only two bounded public navigation fields.
 dest.searchParams.delete("bfit_from");dest.searchParams.delete("bfit_section");
 dest.searchParams.set("bfit_from",current);
 const here=originSection(a);if(here)dest.searchParams.set("bfit_section",here);
 if(a.href!==dest.href)a.href=dest.href;
}
for(const event of ["pointerdown","focusin","click","auxclick","contextmenu"])document.addEventListener(event,e=>{if(e.target instanceof Element)annotate(e.target.closest("a[href]"));},true);
window.addEventListener("hashchange",update);
window.addEventListener("pageshow",update);
// A collapsed glossary must not trap the return action in hidden content.
if(context)document.addEventListener('toggle',update,true);
new MutationObserver(update).observe(main,{childList:true,subtree:true});
update();
})();
