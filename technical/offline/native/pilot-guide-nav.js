/* Diagnostic reading navigation only; no training or commercial action is enabled. */
(function(){'use strict';
const base=new URL('.',document.currentScript.src), canonical=new URL('https://vtrackstar.github.io/bfit/'), current=new URL(location.href), prefix=base.pathname+'releases/';
if(current.origin!==base.origin||!current.pathname.startsWith(prefix))return;
const id=current.pathname.slice(prefix.length).split('/')[0], root=new URL('releases/'+id+'/',base);
const m=pilotManifests.find(x=>x.id===id);if(!m)return;
let available=new Set();let workbookURL=null;
const style=document.createElement('style');style.textContent='#bfit-offline-nav{position:relative;z-index:1;padding:12px 16px;background:#101820;color:#f4f6f7;font:15px/1.5 system-ui,sans-serif}#bfit-offline-nav a{color:#b8ddf2;text-decoration:underline}#bfit-offline-nav a:focus-visible{outline:2px solid white;outline-offset:3px}a[data-offline-online-only]::after{content:" (online only)";font-size:.78em;font-weight:normal}';document.head.append(style);
const banner=document.createElement('aside');banner.id='bfit-offline-nav';banner.setAttribute('aria-label','Offline navigation');
const back=document.createElement('a');back.href=new URL('pilot.html',base).href;back.textContent='Back to downloads';
const info=document.createElement('span');info.textContent=' · Downloaded reading copy. Links marked online only need internet access.';
const status=document.createElement('div');status.setAttribute('role','status');banner.append(back,info,status);document.body.prepend(banner);
function rewrite(a){if(a===back)return;const raw=a.getAttribute('href');if(!raw||raw.startsWith('#'))return;
let u;try{u=new URL(raw,current)}catch{return}if(!['http:','https:'].includes(u.protocol)||u.username||u.password)return;
let relative;
if(u.origin===canonical.origin&&u.pathname.startsWith(canonical.pathname))relative=u.pathname.slice(canonical.pathname.length);
else if(u.origin===root.origin&&u.pathname.startsWith(root.pathname))relative=u.pathname.slice(root.pathname.length);
else return;
if(relative.includes('%')||relative.includes('\\'))return;
let p=relative;if(!p||p.endsWith('/'))p+='index.html';
const params=[...u.searchParams],allowed=(m.queryPages||{})[p]||[];
const queryOK=params.every(([k,v])=>allowed.includes(k)&&v&&v.length<=200&&!/[\u0000-\u001f]/.test(v))&&new Set(params.map(x=>x[0])).size===params.length;
let next;
if(queryOK&&available.has(p)){next=new URL(relative,root);a.removeAttribute('data-offline-online-only');}
else {next=new URL(relative,canonical);a.setAttribute('data-offline-online-only','');}
next.search=u.search;next.hash=u.hash;if(a.href!==next.href)a.href=next.href;
}
const scan=()=>document.querySelectorAll('a[href]').forEach(rewrite);
let scheduled=false;const schedule=()=>{if(scheduled)return;scheduled=true;queueMicrotask(()=>{scheduled=false;scan()})};
const obs=new MutationObserver(records=>{if(records.some(r=>r.type==='childList'||r.attributeName==='href'))schedule()});obs.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['href']});
document.addEventListener('click',e=>{const a=e.target.closest?.('a[href]');if(!a)return;rewrite(a);if(a.hasAttribute('data-offline-online-only')&&navigator.onLine===false){e.preventDefault();status.textContent='This link needs an internet connection. Your downloaded resources are still available.';}},true);
scan();window.addEventListener('pagehide',e=>{if(!e.persisted&&workbookURL)URL.revokeObjectURL(workbookURL)});
(async()=>{try{const state=await new Promise((resolve,reject)=>{const ch=new MessageChannel(),t=setTimeout(()=>{ch.port1.close();reject(Error('timeout'))},15000);ch.port1.onmessage=e=>{clearTimeout(t);ch.port1.close();resolve(e.data)};navigator.serviceWorker.controller.postMessage({op:'status'},[ch.port2]);});
if(!state.ok)throw Error('status');const selected=state.active===id?state.ready:(state.history[id]||[]);available=new Set(selected.flatMap(p=>m.packs[p]||[]));scan();banner.dataset.ready='true';if(available.has('guides/understanding-macros/BFit_Reader_Estimator_Starter.xlsx')&&current.pathname.includes('/guides/understanding-macros/')){const a=[...document.querySelectorAll('a[download]')].find(x=>x.href.endsWith('/BFit_Reader_Estimator_Starter.xlsx'));if(a){try{const file=await new Promise((resolve,reject)=>{const ch=new MessageChannel(),t=setTimeout(()=>{ch.port1.close();reject(Error('timeout'))},15000);ch.port1.onmessage=e=>{clearTimeout(t);ch.port1.close();resolve(e.data)};navigator.serviceWorker.controller.postMessage({op:'read-workbook'},[ch.port2]);});if(!file.ok||!(file.workbook instanceof ArrayBuffer)||file.workbook.byteLength!==m.files['guides/understanding-macros/BFit_Reader_Estimator_Starter.xlsx'].bytes)throw Error('workbook');workbookURL=URL.createObjectURL(new Blob([file.workbook],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));a.href=workbookURL;a.download='BFit_Reader_Estimator_Starter.xlsx';a.dataset.offlineWorkbookReady='true';}catch{status.textContent='The workbook could not be prepared for saving. Check your downloads before trying again.';a.addEventListener('click',e=>e.preventDefault());}}}
}catch{status.textContent='Download links could not be verified. Return to downloads to check their status.';banner.dataset.ready='false';}})();
})();