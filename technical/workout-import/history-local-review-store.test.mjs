import assert from 'node:assert/strict';
import {validateLocalReviewPayload as validate} from './history-local-review-store.mjs';
const p=JSON.stringify({schema:1,sourceText:'private test notes',catalogStamp:'catalog',events:[]});
assert.equal(validate(p),p);
for(const x of [null,'not JSON',JSON.stringify({schema:2,sourceText:'x',catalogStamp:'c',events:[]}),JSON.stringify({schema:1,sourceText:'x',catalogStamp:'c',events:[{type:'begin-duplicates'}]}),'x'.repeat(5000001)])assert.throws(()=>validate(x));
console.log('PASS local review payload bounds: 6 checks');
