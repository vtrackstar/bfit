// Pure compare-and-swap envelope; persistence adapter must execute in one transaction.
import {prepareComplexPackage,complexTransition} from './complex-offline-recording.fixture.mjs';
const copy=x=>JSON.parse(JSON.stringify(x));
export function complexEnvelopeTransition(scope,current,action){
 const e=current??{format:1,revision:0,package:null};
 if(e.format!==1||!Number.isSafeInteger(e.revision)||e.revision<0||!Object.hasOwn(e,'package'))throw Error('invalid envelope');
 if(e.package!==null)complexTransition(scope,e.package,{type:'read'});
 if(action.type==='read')return copy(e);
 if(action.expectedRevision!==e.revision||!Number.isSafeInteger(e.revision+1))throw Error('stale revision');
 let p;
 if(action.type==='prepare'){
  if(e.package!==null)throw Error('pending package');
  p=prepareComplexPackage({...action,scope});
 }else{
  if(e.package===null)throw Error('no package');
  p=complexTransition(scope,e.package,action);
 }
 // Keep revision watermark after clear to fence stale tabs and replacement packages.
 return {format:1,revision:e.revision+1,package:p};
}
