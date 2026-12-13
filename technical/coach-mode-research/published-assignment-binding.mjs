// Shared read-only canonical assignment resolver; caller must authorize the principal.
const json=JSON.stringify;
const id=x=>typeof x==='string'&&/^fixture-[a-z0-9-]{1,80}$/.test(x);
const hold=()=>{throw Error('request held');};
function resolvePublishedAssignment(conn,tenant,assignment,principal,block){
  if(![tenant,assignment,principal,block].every(id))hold();
  const row=conn.prepare('SELECT a.body,a.occurrence,o.active,o.program,o.context,p.accepted,p.blocks,p.digest FROM assignment a JOIN occurrence o ON a.tenant=o.tenant AND a.occurrence=o.id JOIN assignment_publication p ON p.assignment=a.id WHERE a.tenant=? AND a.id=? AND a.athlete=?').get(tenant,assignment,principal);
  if(!row||row.active!==1)hold();
  const a=JSON.parse(row.body),accepted=JSON.parse(row.accepted),blocks=JSON.parse(row.blocks);
  if(a.athlete!==principal||a.assignment!==assignment||!['scheduled','started','completed','pending-offline','individual-override'].includes(a.state)||json({...a,state:accepted.state})!==json(accepted))hold();
  const d=blocks.find(b=>b.publication.block===block);
  if(!d||d.publication.tenant!==tenant||d.publication.program!==row.program||d.publication.version!==a.programRevision||d.publication.occurrence!==row.occurrence||d.publication.date!==JSON.parse(row.context).recurring.occurrenceDate||d.assignment!==assignment||d.athlete!==principal)hold();
  return {...d,state:a.state,digest:row.digest};
 }
function inspectPublishedBinding(conn,tenant,assignment,principal,block){
 const d=resolvePublishedAssignment(conn,tenant,assignment,principal,block),scope=d.manifest.scope;
 const b=conn.prepare('SELECT attempt FROM published_binding WHERE assignment=? AND block=?').get(assignment,block);
 if(!b)return {state:'assignment-not-admitted',publication:d.publication,protocol:d.protocol,variant:d.variant};
 const row=conn.prepare('SELECT subject,active,pinned,revision FROM attempts WHERE id=?').get(b.attempt);
 if(!row||row.active!==1||row.subject!==principal||b.attempt!==scope.attempt||row.pinned!==json({manifestInput:d.manifestRequest,acceptedManifest:d.manifest}))hold();
 return {state:'admitted',publication:d.publication,protocol:d.protocol,variant:d.variant,attempt:b.attempt,attemptRevision:row.revision,workSteps:d.manifest.steps.filter(s=>s.kind==='work').length};
}
export {resolvePublishedAssignment,inspectPublishedBinding};
