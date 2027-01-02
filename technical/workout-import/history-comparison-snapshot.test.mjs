import assert from 'node:assert/strict';
import {validateHistoricalComparisonSnapshot as validate} from './history-comparison-snapshot.mjs';
const entry={exerciseId:'BFIT-00026',reps:10,sideReps:null,repSegments:null,sideBasis:null,load:{amount:50,unit:'lb',basis:'per-implement'},height:null,role:'unknown'};
const base=()=>({schema:1,historyRevision:7,existing:[{id:'a',date:'2024-01-02',entries:[{...entry}]}]});
// The valid normalized fixture preserves its exact comparison facts.
assert.deepEqual(validate(base()),base());
// Reject malformed identity, date, revision and measurement facts before comparison.
for(const change of [x=>x.schema=2,x=>x.historyRevision=-1,x=>x.existing.push(x.existing[0]),x=>x.existing[0].date='2024-02-30',x=>x.existing[0].entries[0].exerciseId='bad',x=>x.existing[0].entries[0].load={amount:1,unit:'unknown'},x=>x.existing[0].entries[0].reps=null]){const x=base();change(x);assert.throws(()=>validate(x));}
// The comparison projection must discard unrelated private metadata.
const x=base();x.existing[0].privateNote='discard';assert.equal(validate(x).existing[0].privateNote,undefined);
console.log('PASS comparison snapshot validation: 9 checks');
