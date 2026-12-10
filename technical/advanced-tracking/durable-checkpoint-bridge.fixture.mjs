// Internal synthetic bridge. Checkpoint state is authenticated by the caller, never accepted from a client.
import * as ledger from './workout-ledger.fixture.mjs';
import {readFileSync} from 'node:fs';
const fields={assign:['session'],revise:['session'],start:['sessionId'],log:['attempt'],correct:['attempt'],close:['sessionId','completion'],cancel:['sessionId'],'add-extra':['sessionId','line','reason','replacesLineId','replacesBout']};
const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
function run(i){
 if(!exact(i,['scope','state','tail','target'])||!exact(i.scope,['tenant','subject','epoch'])||!Array.isArray(i.tail)||i.tail.length>200||!Number.isSafeInteger(i.target))return {status:'review'};
 const grant={...i.scope,actor:i.scope.subject,active:true,scope:'fixture-self-log'};
 let state=i.state??ledger.init(grant);
 if(ledger.report(state,grant).status!=='fixture-report'||state.version+i.tail.length!==i.target||state.receipts.length!==state.version)return {status:'review'};
 for(const c of i.tail){
  if(!c||!Object.hasOwn(fields,c.type)||!exact(c,['id','epoch','expectedVersion','type',...fields[c.type]]))return {status:'review'};
  const r=ledger.execute(state,grant,c);if(r.status!=='fixture-applied')return {status:'review'};state=r.state;
 }
 const report=ledger.report(state,grant);
 return report.status==='fixture-report'?{status:'fixture-recovered',state,report}: {status:'review'};
}
try{const raw=readFileSync(0,'utf8');if(Buffer.byteLength(raw)>16*1024*1024)throw Error('limit');process.stdout.write(JSON.stringify(run(JSON.parse(raw))));}catch{process.stdout.write('{"status":"review"}');}
