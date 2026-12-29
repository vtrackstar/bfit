/* Reading remains available during an active hold. No plan state is written here. */
(function(){
"use strict";
const script=document.currentScript,source=script?.dataset.safetySource,host=document.getElementById('manual-safety'),notes=[...document.querySelectorAll('[data-example-safety-note]')],print=document.querySelector('[data-print-guide]'),printStatus=document.getElementById('bfit-print-status');
let safety=null,mounted=false;
const setText=(node,text)=>{if(node&&node.textContent!==text)node.textContent=text;};
function mark(state){
 const paused=state!=='ready';document.documentElement.dataset.exampleSafety=paused?'paused':'ready';
 const note=state==='ready'?'Review the safety guidance before training. Stop if you have pain or uncertain symptoms. This example is not individual medical clearance.':state==='paused'?'Training is paused. Read this example only; do not follow it until an appropriate return is recorded. Review the safety section.':'Safety records could not be checked. Read this example only; do not start training. Review the safety section.';
 for(const n of notes)setText(n,note);
 if(print)print.disabled=paused;
 setText(printStatus,state==='ready'?'Print or save the guide using your browser.':state==='paused'?'Printing is unavailable while training is paused. You can still read the guide. Review Safety guidance in Contents.':'Printing is unavailable because safety records could not be checked. You can still read the guide. Review Safety guidance in Contents.');
 setText(document.getElementById('book-safety-link'),state==='ready'?'Safety':state==='paused'?'Safety (paused)':'Safety (check unavailable)');
 setText(document.querySelector('[data-book-safety-directory]'),state==='ready'?'Safety guidance':state==='paused'?'Safety guidance — training paused':'Safety guidance — check unavailable');
}
function readState(){try{const q=mounted?safety?.status():null;return q?.ok===true?(q.blocked===false?'ready':'paused'):'unavailable';}catch{return 'unavailable';}}
function refresh(){const state=readState();mark(state);return state;}
function render(){
  mounted=false;try{if(!safety)throw Error('Safety unavailable');safety.mount(host,{onStop:render,onReturn:render});mounted=true;refresh();}
 catch{mark('unavailable');if(host)setText(host,'Safety records could not be checked. Do not start training; you may continue reading.');}
}
try{safety=BFitManualSafety.create(source,localStorage);}catch{}
render();
addEventListener('storage',e=>{if(e.key===null||e.key.startsWith('bfit-safety-v1:'))render()});
addEventListener('pageshow',render);
addEventListener('focus',refresh);
if(print)print.addEventListener('click',()=>{if(refresh()!=='ready')return;try{window.print();}catch{setText(printStatus,'The browser could not open printing. Try again when printing is available.');}});
addEventListener('beforeprint',refresh);
})();
