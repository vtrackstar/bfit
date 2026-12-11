// Local-only unfinished input, never an observation or a synchronization command.
const clone=x=>JSON.parse(JSON.stringify(x));
const exact=(o,k)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
export function validateComplexDrafts(packageData,drafts){
 if(!Array.isArray(drafts)||drafts.length>100||(!packageData||packageData.sealed)&&drafts.length)throw Error('draft state');
 const seen=new Set();
 for(const d of drafts){
  if(!exact(d,['sessionId','lineId','bout','status','values'])||!['completed','partial','skipped'].includes(d.status)||!d.values||typeof d.values!=='object'||Array.isArray(d.values))throw Error('draft shape');
  const s=packageData.packets.find(x=>x.sessionId===d.sessionId),l=s?.lines.find(x=>x.id===d.lineId),c=packageData.entries.map(e=>e.command).filter(x=>x.sessionId===d.sessionId);
  if(!l||!Number.isSafeInteger(d.bout)||d.bout<1||d.bout>l.bouts||!(s.wasStarted||c.some(x=>x.type==='start'))||c.some(x=>x.type==='close'||x.type==='record'&&x.lineId===d.lineId&&x.bout===d.bout))throw Error('draft target');
  const fields=l.fields.filter(f=>!(l.omitLastRest&&d.bout===l.bouts&&f.key==='rest'));
  if(Object.entries(d.values).some(([k,v])=>!fields.some(f=>f.key===k)||typeof v!=='string'||v.length>32))throw Error('draft fields');
  const key=JSON.stringify([d.sessionId,d.lineId,d.bout]);if(seen.has(key))throw Error('duplicate draft');seen.add(key);
 }
 if(new TextEncoder().encode(JSON.stringify(drafts)).length>64000)throw Error('draft size');
 return clone(drafts);
}
const matches=(d,a)=>d.sessionId===a.sessionId&&d.lineId===a.lineId&&d.bout===a.bout;
export function draftTransition(p,drafts,action){
 const next=validateComplexDrafts(p,drafts);
 if(action.type==='save-draft'){
  const d=action.draft,idx=next.findIndex(x=>matches(x,d));if(idx>=0)next[idx]=clone(d);else next.push(clone(d));
 }else if(action.type==='discard-draft'){
  if(action.confirmed!==true||!next.some(d=>matches(d,action)))throw Error('confirm draft discard');
  return next.filter(d=>!matches(d,action));
 }else throw Error('draft action');
 return validateComplexDrafts(p,next);
}
export function draftsAfterAppend(drafts,action){
 if(action.kind==='close'&&drafts.some(d=>d.sessionId===action.sessionId))throw Error('review unfinished entries before closing');
 if(action.kind==='record')return drafts.filter(d=>!matches(d,{sessionId:action.sessionId,...action.fields}));
 return drafts;
}
