/* Reading remains available during an active hold. No plan state is written here. */
(function(){
"use strict";
const script=document.currentScript,source=script?.dataset.safetySource,host=document.getElementById('manual-safety'),notes=[...document.querySelectorAll('[data-example-safety-note]')],print=document.querySelector('[data-print-guide]');
function mark(paused){document.documentElement.dataset.exampleSafety=paused?'paused':'ready';for(const n of notes){n.textContent=paused?'Training is paused. Read this example only; do not follow it until an appropriate return is recorded. Review the safety section.':'Review the safety guidance before training. Stop if you have pain or uncertain symptoms. This example is not individual medical clearance.';}if(print)print.disabled=paused;const link=document.getElementById('book-safety-link');if(link)link.textContent=paused?'Safety (paused)':'Safety';const directoryLink=document.querySelector('[data-book-safety-directory]');if(directoryLink)directoryLink.textContent=paused?'Safety guidance — training paused':'Safety guidance';}
try{
 const safety=BFitManualSafety.create(source,localStorage);
 const render=()=>{mark(!safety.canTrain());safety.mount(host,{onStop:()=>render(),onReturn:()=>render()});};
 render();
 addEventListener('storage',e=>{if(e.key===null||e.key.startsWith('bfit-safety-v1:'))render()});
 addEventListener('pageshow',render);
 addEventListener('focus',()=>{mark(!safety.canTrain());});
 if(print)print.addEventListener('click',()=>{if(!safety.canTrain()){render();return;}window.print()});
 addEventListener('beforeprint',()=>mark(!safety.canTrain()));
}catch(e){mark(true);if(host)host.textContent='Safety records could not be checked. Do not start training; you may continue reading.';}
})();
