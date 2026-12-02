// Standalone education: no access to saved plans, timer or localStorage.
const workSeconds=30,reps=4,baseline=90;
export function comparison(rest){
 if(![30,60,90].includes(rest))throw Error("Choose a listed recovery duration");
 const work=workSeconds*reps,recovery=rest*reps,total=work+recovery;
 return {work,recovery,total,density:Math.round(100*work/total)};
}
function minutes(s){const m=s/60;return Number.isInteger(m)?m+" min":Math.floor(m)+" min "+s%60+" sec";}
function track(el,rest){el.replaceChildren();for(let i=0;i<reps;i++){for(const [kind,s] of [["work",workSeconds],["rest",rest]]){const seg=document.createElement("span");seg.className="density-"+kind;seg.style.width=100*s/comparison(baseline).total+"%";el.append(seg);}}}
function render(){const input=document.getElementById("compare-rest");if(!input)return;const r=Number(input.value),v=comparison(r);track(document.getElementById("density-a"),baseline);track(document.getElementById("density-b"),r);document.getElementById("density-result").textContent=minutes(v.work)+" work · "+minutes(v.recovery)+" recovery · "+minutes(v.total)+" main block · "+v.density+"% work time";document.getElementById("density-explanation").textContent=r===baseline?"Both examples have identical planned work and recovery.":"The same work time takes up a larger share of the shorter main block. Shorter recovery may make consistent performance harder to maintain.";}
if(typeof document!=="undefined"){document.getElementById("compare-rest")?.addEventListener("change",render);render();}


// Educational chapter navigation. Keep all lessons available without JavaScript,
// preserve existing lesson/deep-link URLs, and never touch the workout plan.
function initChapterNavigation(){
 const picker=document.getElementById("chapterSelect"),contents=document.getElementById("guide-chapters"),pager=document.querySelector("[data-guide-pager]");
 if(!picker||!contents||!pager)return;
 const links=[...contents.querySelectorAll('a[href^="#"]')];
 const chapters=links.map(link=>document.getElementById(link.hash.slice(1)));
 if(chapters.some(chapter=>!chapter))return;
 const overview=[...document.querySelectorAll("[data-guide-overview]")];
 const menu=picker.closest(".chapter-picker"),title=document.title;
 menu.hidden=false;
 function destination(){
  try{return document.getElementById(decodeURIComponent(location.hash.slice(1)));}catch{return null;}
 }
 function reveal(element){
  for(let node=element;node&&node!==document.body;node=node.parentElement)if(node.tagName==="DETAILS")node.open=true;
 }
 function focus(element){
  if(!element)return;
  if(!element.matches("a[href],button,input,select,textarea,summary,[tabindex]"))element.tabIndex=-1;
  element.focus({preventScroll:true});
 }
 function render(move){
  const target=destination(),chapter=chapters.find(section=>section.contains(target));
  for(const section of chapters)section.hidden=section!==chapter;
  for(const element of overview)element.hidden=Boolean(chapter);
  picker.value=chapter?.id||"learn";
  for(const link of links){
   if(chapter&&link.hash==="#"+chapter.id)link.setAttribute("aria-current","location");else link.removeAttribute("aria-current");
  }
  const heading=chapter?.querySelector("h2")||document.querySelector("h1");
  document.title=chapter?heading.textContent+" | "+title:title;
  pager.replaceChildren();pager.hidden=!chapter;
  if(chapter){
   const index=chapters.indexOf(chapter);
   for(const [label,section] of [["Previous",chapters[index-1]],["Contents",document.getElementById("learn")],["Next",chapters[index+1]]]){
    if(!section)continue;
    const link=document.createElement("a");
    link.className="bfit-nav-chip"+(label==="Next"?" primary":"");
    link.href="#"+section.id;
    link.textContent=label==="Contents"?label:label+": "+section.querySelector("h2").textContent;
    pager.append(link);
   }
  }
  if(!move)return;
  if(target&&target!==document.body&&target!==document.getElementById("main")&&target!==chapter){
   reveal(target);focus(target);target.scrollIntoView({block:"start"});
  }else{
   focus(heading);window.scrollTo({top:0,behavior:"instant"});
  }
 }
 picker.addEventListener("change",()=>{if(location.hash==="#"+picker.value)render(true);else location.hash=picker.value;});
 document.addEventListener("click",event=>{
  const link=event.target.closest('a[href^="#"]');
  if(!link||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
  if(link.hash==="#top"){
   event.preventDefault();picker.focus({preventScroll:true});window.scrollTo({top:0,behavior:"instant"});return;
  }
  if(link.classList.contains("skip")){
   event.preventDefault();
   const heading=chapters.find(section=>!section.hidden)?.querySelector("h2")||document.querySelector("h1");
   focus(heading);heading.scrollIntoView({block:"start"});return;
  }
  if(link.hash===location.hash){event.preventDefault();render(true);}
 });
 window.addEventListener("hashchange",()=>render(true));
 render(Boolean(location.hash));
}
if(typeof document!=="undefined")initChapterNavigation();
