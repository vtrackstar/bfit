/* Shared reading router. URL fragments and entry-local reading position only; never writes training/safety state. */
(()=>{
"use strict";
const root=document.documentElement,main=document.getElementById('main'),directory=document.getElementById('guide-contents'),full=document.getElementById('full-guide'),toolbar=document.querySelector('[data-book-toolbar]'),pager=document.querySelector('[data-book-pager]');
if(!main||!directory||!full||!toolbar||!pager)return;
const groups=[...full.querySelectorAll(':scope > [data-book-chapter]')],lessons=groups.filter(g=>g.dataset.bookChapter==='lesson'),extras=[...document.querySelectorAll('[data-book-end]')];
if(!groups.length||groups.some(g=>!g.id||!g.querySelector('h2')))return;
const name=document.querySelector('h1')?.textContent.trim()||document.title,originalTitle=document.title;
// Move only generic reading utilities, never eligibility or safety guidance.
const header=main.querySelector('header#top'),directoryCards=directory.querySelector('nav[aria-label="Contents"]');
const genericNote=[...header.querySelectorAll(':scope > p')].find(p=>p.textContent.trim().startsWith('One example week is a starting point.'));
const printUtility=header.querySelector('[data-book-print]');
const utilityHost=directory.querySelector('[data-book-utility-disclosure]')||directory;
const glossaryPreference=main.querySelector('[data-bfit-reference-ui]');if(glossaryPreference)utilityHost.append(glossaryPreference);
const movable=[genericNote,printUtility].filter(Boolean).map(element=>{const marker=document.createComment('original reading utility location');element.before(marker);return {element,marker};});
function placeUtilities(mode){for(const {element,marker} of movable){if(mode==='contents'&&directoryCards){element.classList.toggle('book-directory-note',element===genericNote);(element===printUtility?utilityHost:directory).append(element);}else{element.classList.remove('book-directory-note');marker.after(element);}}}

const hide=(element,yes)=>element.toggleAttribute('data-book-hide',Boolean(yes));
const focus=el=>{if(!el)return;if(!el.matches('summary,button,input,select,textarea,a[href]'))el.tabIndex=-1;el.focus({preventScroll:true});};
const link=(label,id,primary=false)=>{const a=document.createElement('a');a.className='bfit-nav-chip'+(primary?' primary':'');a.href='#'+id;a.textContent=label;return a;};
function target(){let id;try{id=decodeURIComponent(location.hash.slice(1));}catch{return null;}return id?document.getElementById(id):null;}
// Preserve only this history entry's reading position and optional educational
// disclosures. No localStorage, account, workout or safety state is accessed.
const readerKey='bfitReaderPositionV1';
let renderedHash=location.hash,saveTimer=0,restoring=false,renderSequence=0;
const depth=[...full.querySelectorAll('details.value-depth[id]')];
function readPosition(){
 try{const state=history.state?.[readerKey];return state&&state.hash===location.hash&&Number.isFinite(state.y)&&state.y>=0?state:null;}catch{return null;}
}
function rememberPosition(){
 if(restoring||printStates||renderedHash!==location.hash)return;
 try{
  const prior=history.state;
  if(prior!==null&&(typeof prior!=='object'||Array.isArray(prior)))return;
  history.replaceState({...prior,[readerKey]:{hash:renderedHash,y:window.scrollY,open:depth.filter(d=>d.open).map(d=>d.id)}},'');
 }catch{/* Reading remains available when history state is unavailable. */}
}
function queuePosition(){
 if(restoring||printStates||renderedHash!==location.hash)return;
 clearTimeout(saveTimer);saveTimer=setTimeout(rememberPosition,160);
}
function render(moveFocus=false,resume=null){
 clearTimeout(saveTimer);renderedHash=location.hash;const sequence=++renderSequence;restoring=Boolean(resume);
 const dest=target(),selected=groups.find(g=>g===dest||g.contains(dest)),all=dest===full;
 const mode=all?'full':selected?'chapter':'contents';
 root.dataset.bookReady='true';root.dataset.bookMode=mode;
 placeUtilities(mode);
 // Opt-in native contents disclosure: explicit Contents navigation opens it; a fresh unfragmented entry does not.
 const contentsDisclosure=directory.querySelector('details[data-book-contents-disclosure]');
 if(mode==='contents'&&dest===directory&&contentsDisclosure)contentsDisclosure.open=true;
 hide(directory,mode!=='contents');hide(full,mode==='contents');for(const extra of extras)hide(extra,mode==='chapter');
 for(const group of groups){
  hide(group,!all&&group!==selected);
  const choose=group.hasAttribute('data-book-choose'),parts=[...group.querySelectorAll(':scope > section')];
  const part=choose&&selected===group?parts.find(s=>s===dest||s.contains(dest)):null;
  for(const section of parts){
   hide(section,choose&&!all&&selected===group&&section!==part);
   const options=[...section.querySelectorAll('[data-book-option]')],option=options.find(o=>o===dest||o.contains(dest));
   for(const o of options)hide(o,!all&&selected===group&&Boolean(option)&&o!==option);
  }
  const choices=group.querySelector('.book-choice');if(choices){for(const a of choices.querySelectorAll('a')){const aTarget=document.getElementById(a.hash.slice(1));const current=part&&aTarget&&(aTarget===dest||aTarget===part||aTarget.contains(dest));if(current)a.setAttribute('aria-current','location');else a.removeAttribute('aria-current');}}
 }
 for(const a of toolbar.querySelectorAll('a')){if(a.hash==='#guide-contents'&&mode==='contents'||a.hash==='#full-guide'&&all||a.id==='book-safety-link'&&selected?.id==='book-safety')a.setAttribute('aria-current','location');else a.removeAttribute('aria-current');}
 pager.replaceChildren();hide(pager,mode!=='chapter');
 if(selected){const i=lessons.indexOf(selected);if(i>0)pager.append(link('Previous: '+lessons[i-1].dataset.bookTitle,lessons[i-1].id));pager.append(link('Contents','guide-contents'));if(i>=0&&i<lessons.length-1)pager.append(link('Next: '+lessons[i+1].dataset.bookTitle,lessons[i+1].id,true));else if(i===lessons.length-1)pager.append(link('Next steps','book-next-steps',true));const utilities=document.createElement('div');utilities.className='book-pager-utilities';utilities.append(link('Back to top','top'));const hub=main.querySelector('a.bfit-common-hub');if(hub){const a=document.createElement('a');a.className='bfit-nav-chip';a.href=hub.href;a.textContent='BFit Hub';utilities.append(a);}pager.append(utilities);}
 // Restore only optional educational disclosures, then reveal a direct target.
 if(resume&&Array.isArray(resume.open)){const open=new Set(resume.open);for(const d of depth)d.open=open.has(d.id);}
 // A bookmarked optional lesson must expose its actual disclosure, not just its chapter.
 if(selected&&dest){for(let node=dest;node&&node!==selected;node=node.parentElement)if(node.matches('details.value-depth'))node.open=true;}
 document.title=selected?selected.dataset.bookTitle+' | '+name:originalTitle;
 const heading=selected?.querySelector('.book-chapter-title')||(all?full.querySelector('h2'):contentsDisclosure?.querySelector('summary')||directory.querySelector('h2'));
 // For an example selected inside a shared section, begin with its common
 // safety and preparation instructions rather than jumping past them.
 const entry=dest?.hasAttribute('data-book-option')?dest.closest('section'):dest;
 if(moveFocus&&!resume){const actual=selected&&entry!==selected&&entry?(entry.matches('details')?entry.querySelector('summary'):entry.querySelector('h2,h3,h4')||entry):heading;focus(actual);}
 if(resume){
  requestAnimationFrame(()=>{
   if(sequence!==renderSequence||renderedHash!==location.hash)return;
   window.scrollTo({top:resume.y,behavior:'instant'});restoring=false;
  });
 }else if(selected&&entry!==selected&&entry){entry.scrollIntoView({block:'start'});}else if(moveFocus||selected||all)window.scrollTo(0,0);
}
window.addEventListener('hashchange',()=>render(true,readPosition()));
window.addEventListener('scroll',queuePosition,{passive:true});
window.addEventListener('pagehide',rememberPosition);
for(const d of depth)d.addEventListener('toggle',queuePosition);
document.addEventListener('click',event=>{
 const a=event.target instanceof Element?event.target.closest('a[href^="#"]'):null;if(!a||event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||a.target||a.hasAttribute('download'))return;
 rememberPosition();
 if(a.hash==='#main'&&a.classList.contains('skip')){event.preventDefault();focus(main);return;}
 if(a.hash==='#top'||a.hash==='#bfit-page-top'){event.preventDefault();window.scrollTo(0,0);focus(document.querySelector('h1'));return;}
 if(a.hash===location.hash){event.preventDefault();render(true);}
});
// Print educational depth without persisting a disclosure preference.
let printStates=null;
window.addEventListener('beforeprint',()=>{if(printStates)return;printStates=[...full.querySelectorAll('details.value-depth')].map(d=>[d,d.open]);for(const [d] of printStates)d.open=true;});
window.addEventListener('afterprint',()=>{if(!printStates)return;for(const [d,open] of printStates)d.open=open;printStates=null;});
render(Boolean(location.hash),readPosition());
})();
