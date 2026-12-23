import {inventoryHistoricalText as scan} from './history-text-inventory.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const cases=[
['missing year and set notation',()=>{const r=scan('3/3\nSquat\n3/3\n30');assert.equal(r.candidates.length,2);assert.ok(r.candidates.every(x=>x.flags.includes('may-be-set-notation')))}],
['mixed separators and ranges',()=>{const r=scan('7/31:2025\n8/21/2024 -22/2024');assert.ok(r.candidates[0].flags.includes('unusual-date-separator'));assert.ok(r.candidates[1].flags.includes('date-range-review'))}],
['no implicit century',()=>assert.equal(scan('1/2/24').candidates[0].year,null)],
['order warning',()=>assert.ok(scan('5/20/2025\n6/1/2024').candidates[1].flags.includes('out-of-order-date'))],
['invalid date',()=>assert.ok(scan('2/30/2024').candidates[0].flags.includes('invalid-calendar-date'))],
['empty date block',()=>assert.ok(scan('1/2/2024\n\n1/3/2024').candidates[0].flags.includes('no-following-content'))],
['raw notes retained',()=>{const raw='5/2/2024\n\nTry 50 next time\nSet 4: ';assert.equal(scan(raw).source.map(x=>x.raw).join('\n'),raw)}],
['authority never granted',()=>{const r=scan('5/2/2024\nSquat 3 x 10');assert.equal(r.saveAuthorized,false);assert.equal(r.executionAuthorized,false)}],
['limits',()=>{assert.equal(scan('x'.repeat(500001)).status,'HOLD');assert.equal(scan('x\n'.repeat(10001)).status,'HOLD')}],
['named date',()=>assert.equal(scan('May 12').candidates[0].month,5)],
['embedded heading',()=>assert.equal(scan('Upper body workout 10/20/25').candidates[0].yearText,'25')],
['exact CRLF source preservation',()=>{const raw='1/1/2024\r\nSquat\r\n';assert.equal(scan(raw).sourceText,raw)}]
];
for(const [name,test] of cases){test();console.log('PASS',name)}
// Optional private fixture. Only aggregate diagnostics are emitted.
if(process.argv[2]){
  const raw=fs.readFileSync(process.argv[2],'utf8'),r=scan(raw);
  assert.equal(r.sourceText,raw);
  let flags={};for(const c of r.candidates)for(const f of c.flags)flags[f]=(flags[f]??0)+1;
  console.log(JSON.stringify({status:r.status,lineSlots:r.source.length,candidates:r.candidates.length,flags,saveAuthorized:r.saveAuthorized,executionAuthorized:r.executionAuthorized,sourceRoundTrip:true}));
}
