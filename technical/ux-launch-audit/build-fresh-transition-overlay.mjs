// Narrow private overlay on exact verified Release 2. No deployment or authority change.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,cpSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
const [src,out]=process.argv.slice(2),sha=b=>createHash('sha256').update(b).digest('hex'),manifest='app/package-inventory.json',shell='app/shell.mjs';
assert(src&&out&&!existsSync(out));
const raw=readFileSync(join(src,manifest)),parent='b2a083d0b52b1794d534d1e40021d163b26bf464d6e8736e0f13c435d20fa564';
assert.equal(sha(raw),parent);const inv=JSON.parse(raw);assert.equal(inv.entries.length,95);
for(const e of inv.entries){const b=readFileSync(join(src,e.path));assert.equal(sha(b),e.sha256);assert.equal(b.length,e.bytes);}
cpSync(src,out,{recursive:true,errorOnExist:true});
const patch=(s,a,b)=>{assert.equal(s.split(a).length,2,'Exact anchor: '+a);return s.replace(a,b);};
let s=readFileSync(join(src,shell),'utf8');
s=patch(s,'if(busy||!known.checked)return;','if(busy||!known.checked)return;let admissionAttempted=false;');
s=patch(s,'await admitFreshFixture(indexedDB,{confirmed:true,existingRecordsDeclaration:"no-known-previous-bfit-training",initialRows:seed});','admissionAttempted=true;await admitFreshFixture(indexedDB,{confirmed:true,existingRecordsDeclaration:"no-known-previous-bfit-training",initialRows:seed});');
s=patch(s,'finally{busy=false;if(!lean||epoch===viewEpoch)await refresh();}','finally{busy=false;if(!lean||epoch===viewEpoch||admissionAttempted)await refresh();}');
writeFileSync(join(out,shell),s);
const entries=inv.entries.map(e=>{const b=readFileSync(join(out,e.path));const next={...e,bytes:b.length,sha256:sha(b)};if(e.path!==shell)assert.deepEqual(next,e);else assert.notEqual(next.sha256,e.sha256);return next;});
const output=JSON.stringify({...inv,scope:'private fresh-device UI refresh overlay; not deployment approval',releaseAdmission:false,stats:{files:entries.length,bytes:entries.reduce((n,e)=>n+e.bytes,0)},entries},null,2);
writeFileSync(join(out,manifest),output);
console.log('BFIT_FRESH_TRANSITION_BUILD '+JSON.stringify({parent,seal:sha(output),changed:[shell,manifest],authorityUnchanged:true,deploy:false,releaseAdmission:false}));
