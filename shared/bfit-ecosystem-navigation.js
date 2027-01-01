/* Progressive enhancement: the six links remain visible if JS is disabled.
   No account, training state, analytics or storage is accessed. */
(()=>{
 const bar=document.querySelector('.bfit-ecosystem-header');if(!bar)return;
 const button=bar.querySelector('.bfit-ecosystem-toggle'),links=bar.querySelector('.bfit-ecosystem-links');
 const small=matchMedia('(max-width:900px)');
 function setOpen(open,restoreFocus=false){
  bar.toggleAttribute('data-open',open);button.setAttribute('aria-expanded',String(open));
  if(restoreFocus)button.focus();
 }
 // The mobile menu overlays rather than expanding the sticky bar. Measure
 // only the bar itself so local sticky navigation and anchor offsets remain usable.
 function measure(){document.documentElement.style.setProperty('--bfit-ecosystem-height',Math.ceil(bar.getBoundingClientRect().height)+'px')}
 bar.setAttribute('data-enhanced','');setOpen(false);measure();
 if(typeof ResizeObserver==='function')new ResizeObserver(measure).observe(bar);
 window.addEventListener('resize',()=>{if(!small.matches)setOpen(false);measure()});
 button.addEventListener('click',()=>setOpen(!bar.hasAttribute('data-open')));
 bar.addEventListener('keydown',event=>{if(event.key==='Escape'&&bar.hasAttribute('data-open')){event.preventDefault();setOpen(false,true)}});
 document.addEventListener('pointerdown',event=>{if(!bar.contains(event.target))setOpen(false)});
 links.addEventListener('click',event=>{if(event.target.closest('a'))setOpen(false)});
 // About is an in-page destination on Home, not a separate generated route.
 function updateHome(){if(bar.dataset.section!=='Home')return;const current=location.hash==='#coaching'?'About':'Home';for(const link of links.querySelectorAll('a')){if(link.textContent===current)link.setAttribute('aria-current',current==='Home'?'page':'location');else link.removeAttribute('aria-current')}bar.querySelector('.bfit-ecosystem-location').textContent=current}
 updateHome();window.addEventListener('hashchange',updateHome);
})();
