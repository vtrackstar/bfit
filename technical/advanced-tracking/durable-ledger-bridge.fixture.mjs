// Bounded internal fixture adapter. No HTTP route or real authentication.
import * as ledger from './workout-ledger.fixture.mjs';
import {readFileSync} from 'node:fs';
const fields={assign:['session'],revise:['session'],start:['sessionId'],log:['attempt'],correct:['attempt'],close:['sessionId','completion'],cancel:['sessionId'],'add-extra':['sessionId','line','reason','replacesLineId','replacesBout']};
const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
function valid(c){return c&&Object.hasOwn(fields,c.type)&&exact(c,['id','epoch','expectedVersion','type',...fields[c.type]]);}
function run(input){
 if(!exact(input,['scope','history','command'])||!exact(input.scope,['tenant','subject','epoch'])||!Array.isArray(input.history)||input.history.length>1000)return {status:'review'};
 const grant={...input.scope,actor:input.scope.subject,active:true,scope:'fixture-self-log'};
 let state=ledger.init(grant);if(state.status!=='fixture-ledger')return {status:'review'};
 for(const command of input.history){
  if(!valid(command))return {status:'review'};
  const r=ledger.execute(state,grant,command);if(r.status!=='fixture-applied')return {status:'review'};state=r.state;
 }
 if(input.command===null){const report=ledger.report(state,grant);return report.status==='fixture-report'?{status:'fixture-report',version:state.version,report}:{status:'review'};}
 if(!valid(input.command))return {status:'review'};
 const r=ledger.execute(state,grant,input.command);
 return r.status==='fixture-applied'?{status:'fixture-validated',version:r.state.version}:{status:'review'};
}
try{const raw=readFileSync(0,'utf8');if(Buffer.byteLength(raw)>16*1024*1024)throw Error('bounds');process.stdout.write(JSON.stringify(run(JSON.parse(raw))));}catch{process.stdout.write('{"status":"review"}');}
