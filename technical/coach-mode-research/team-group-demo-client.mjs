const $=id=>document.getElementById(id);
let view=null,busy=false,pending=null;
const status=(s,error=false)=>{$('status').textContent=s;$('status').className=error?'error':'';};
const add=(p,tag,value,cls)=>{const e=document.createElement(tag);e.textContent=value;if(cls)e.className=cls;p.append(e);return e;};
function render(){
 $('refresh').disabled=busy||!!pending;$('retry').hidden=!pending;$('retry').disabled=busy;
 const root=$('group-view');root.replaceChildren();
 if(!view){add(root,'p','No group schedule loaded.');return;}
 if(!view.groups.length){add(root,'p','No active group assignment.');return;}
 for(const g of view.groups){
  const section=add(root,'section','');const h=add(section,'h3',g.label);h.id='group-'+g.id;section.setAttribute('aria-labelledby',h.id);
  add(section,'p',g.athleteCount+' assigned athlete'+(g.athleteCount===1?'':'s'),'meta');
  add(section,'p',g.finishedBlocks+' of '+g.totalBlocks+' phases finished');
  if(g.current){
   add(section,'p',(g.state==='active'?'Current activity: ':'Next activity: ')+g.current.label);
   if(g.next)add(section,'p','After this: '+g.next.label,'meta');
   const b=add(section,'button',g.state==='active'?'Finish '+g.current.label:'Start '+g.current.label,'primary');
   b.type='button';b.disabled=busy||!!pending;b.onclick=()=>submit({id:'fixture-ui-'+crypto.randomUUID(),base:view.flowRevision,group:g.id,block:g.current.id,action:g.state==='active'?'finish':'start'});
  }else add(section,'p','Your assigned phases are complete. The head coach manages whole-team activities.');
 }
}
async function refresh(){
 if(busy||pending)return;busy=true;render();
 try{const r=await fetch('/api/group',{cache:'no-store'});if(!r.ok)throw Error();view=await r.json();status('Group schedule up to date.');}
 catch{status('Group schedule unavailable. Refresh when connected.',true);}
 finally{busy=false;render();}
}
async function submit(payload){
 if(busy||pending&&payload!==pending)return;pending=payload;busy=true;render();status('Saving group progress…');
 try{
  const r=await fetch('/api/group-phase',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
  if(!r.ok)throw Error();const x=await r.json();view=x.view;pending=null;status(x.receipt.retry?'Group progress already saved.':'Group progress saved.');
 }catch{status('Save not confirmed. Retry the exact group action.',true);}
 finally{busy=false;render();}
}
$('refresh').addEventListener('click',refresh);$('retry').addEventListener('click',()=>{if(pending)submit(pending);});refresh();
