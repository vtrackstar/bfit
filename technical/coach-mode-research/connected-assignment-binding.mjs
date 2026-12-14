// Pure fixture binding preview, not assignment authority. Exact effective source
// comes from the principal-scoped canonical resolver; never infer IDs from names.
// Ledger accepts session/line identity but not full prescription ranges/recovery.
// Preserve all original typed fields separately and never admit this preview.
import {createHash} from 'node:crypto';
import {sourceModality,destinationLines} from './connected-measurement-map.mjs';
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const copy=x=>JSON.parse(JSON.stringify(x));
const id=x=>typeof x==='string'&&/^fixture-[a-z0-9-]{1,80}$/.test(x);
const exact=(o,ks)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===ks.length&&ks.every(k=>Object.hasOwn(o,k));
// Conservative occurrence-specific protocol identity; do not claim comparability across exercises or dates until reviewed.
export const bindingProtocol=s=>'fixture-protocol-'+hash([s.publication,s.variant,s.protocol,s.prescription,s.steps]).slice(0,40);
const held=reason=>({status:'held',reason,writeAuthorized:false,assignmentAuthorized:false});
export function previewBinding(source,review,scope,ledger){
 try{
  if(!exact(scope,['tenant','subject'])||![scope.tenant,scope.subject].every(id)||!Array.isArray(source)||!source.length||source.length>100||!exact(review,['sourceDigest','plan','revision','mappings','confirmed'])||review.confirmed!==true||review.sourceDigest!==hash(source)||!id(review.plan)||!Number.isSafeInteger(review.revision)||review.revision<1||!Array.isArray(review.mappings)||review.mappings.length!==source.length)return held('current-explicit-review-required');
  const blocks=new Set(),lines=new Set(),destinationIds=new Set(),sessions=new Map(),orders=new Map(),envelope=[];
  const origin=source[0];
  for(const s of source){
   const p=s.publication,m=s.prescription;
   if(p.tenant!==scope.tenant||s.athlete!==scope.subject||s.assignment!==origin.assignment||s.digest!==origin.digest||p.program!==origin.publication.program||p.occurrence!==origin.publication.occurrence||p.date!==origin.publication.date||!id(s.assignment)||!id(p.block)||blocks.has(p.block)||s.state!=='scheduled'||p.version!==review.revision||m.date!==p.date||!id(m.session)||!Number.isSafeInteger(m.order)||m.order<1||!Array.isArray(s.steps)||!s.steps.length)return held('source-scope-or-version-held');
   blocks.add(p.block);
   const candidates=review.mappings.filter(x=>x.block===p.block);if(candidates.length!==1)return held('mapping-missing-or-duplicate');const b=candidates[0];
   if(!exact(b,['block','sourceSession','session','sessionOrder','line','protocol'])||b.sourceSession!==m.session||![b.session,b.line,b.protocol].every(id)||lines.has(b.line)||b.protocol!==bindingProtocol(s)||!Number.isSafeInteger(b.sessionOrder)||b.sessionOrder<1)return held('identity-binding-held');
   lines.add(b.line);
   const modality=sourceModality(s);if(!modality)return held('unsupported-prescription');
   const key=JSON.stringify([p.date,m.session]),slot=JSON.stringify([p.date,b.sessionOrder]);
   if(orders.has(slot)&&orders.get(slot)!==key)return held('same-day-order-collision');orders.set(slot,key);
   let session=sessions.get(key);
   if(!session){if([...sessions.values()].some(x=>x.id===b.session))return held('destination-session-collision');session={id:b.session,plan:review.plan,revision:review.revision,date:p.date,order:b.sessionOrder,kind:'training',lines:[]};sessions.set(key,session);}
   if(session.id!==b.session||session.order!==b.sessionOrder)return held('session-or-line-order-mismatch');
   const projectedLines=destinationLines(modality,b,m.order);
   for(const line of projectedLines){if(destinationIds.has(line.id)||session.lines.some(x=>x.order===line.order))return held('destination-line-collision');destinationIds.add(line.id);session.lines.push(line);}
   envelope.push({binding:copy(b),canonical:copy(s)});
  }
  const projected=[...sessions.values()].sort((a,b)=>a.date.localeCompare(b.date)||a.order-b.order);for(const s of projected)s.lines.sort((a,b)=>a.order-b.order);
  // Validate against exact consumer reducer in disposable memory. Never return
  // a command, receipt or mutable ledger. No real identity/grant/admission.
  const grant={tenant:scope.tenant,subject:scope.subject,actor:scope.subject,scope:'fixture-self-log',active:true,epoch:1};let scratch=ledger.init(grant);
  for(const s of projected){const q=ledger.execute(scratch,grant,{id:'fixture-binding-check-'+scratch.version,epoch:1,expectedVersion:scratch.version,type:'assign',session:s});if(q.status!=='fixture-applied')return held('consumer-session-contract-held');scratch=q.state;}
  return {status:'binding-preview-only',sourceDigest:hash(source),sessions:copy(projected),prescriptionEnvelope:envelope,writeAuthorized:false,assignmentAuthorized:false};
 }catch{return held('invalid-binding-input');}
}
export const assignmentSourceDigest=hash;
