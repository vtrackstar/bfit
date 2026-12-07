import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const context=vm.createContext({Response,URL,Uint8Array,crypto:globalThis.crypto,DOMException});
for(const name of ['engine.js','maintenance.js'])vm.runInContext(readFileSync(new URL(name,import.meta.url),'utf8'),context);
const {makeEngine}=context.BFitCohorts,{discardAbandoned}=context.BFitMaintenance;
const root='https://example.test/bfit/';
const body='test content',hash=Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(body))).toString('hex');
const manifests=[1,2].map(seq=>({id:'native-'+seq,seq,files:{'guides/a.html':{bytes:body.length,sha256:hash},'guides/b.html':{bytes:body.length,sha256:hash}},packs:{a:['guides/a.html','guides/b.html']}}));
function setup(){let state={authoritative:true,revision:1,active:null,selected:[],retained:[],history:{},everCommitted:[],staging:[]};let quota=false,lock=Promise.resolve();const maps=new Map();const exclusive=fn=>{const p=lock.then(fn);lock=p.catch(()=>{});return p;};
const caches={keys:async()=>[...maps.keys()],delete:async k=>maps.delete(k),open:async k=>{if(!maps.has(k))maps.set(k,new Map());const m=maps.get(k);return {match:async u=>m.get(u)?.clone(),put:async(u,r)=>{if(quota&&u.includes('/native-2/')&&u.endsWith('b.html'))throw new DOMException('Injected quota failure','QuotaExceededError');m.set(u,r.clone());}}}};
const store={initialize:async()=>state,read:async()=>structuredClone(state),write:async(s,r)=>{assert.equal(state.revision,r);state=structuredClone({...s,revision:r+1});return structuredClone(state);}};
const fetch=async u=>{const r=new Response(body);Object.defineProperty(r,'url',{value:u});return r;};
const engine=makeEngine({base:root,caches,fetch,crypto,manifests,store,withExclusive:exclusive});
return {engine,caches,store,exclusive,setQuota:q=>quota=q,maps};}
test('injected quota exception preserves verified prior release and retry',async()=>{const f=setup();await f.engine.download('native-1',['a']);f.setQuota(true);await assert.rejects(f.engine.update('native-2',['a']),{name:'QuotaExceededError'});const s=await f.engine.status();assert.equal(s.active,'native-1');assert.equal(s.ready.join(','),'a');assert.equal(s.staging.join(','),'native-2');assert(await f.engine.lookup(root+'releases/native-1/guides/a.html'));f.setQuota(false);assert.equal((await f.engine.update('native-2',['a'])).active,'native-2');});
test('cleanup racing with update cannot delete committed release',async()=>{const f=setup();await f.engine.download('native-1',['a']);f.setQuota(true);await assert.rejects(f.engine.update('native-2',['a']));f.setQuota(false);const clean=()=>discardAbandoned({withExclusive:f.exclusive,readState:f.store.read,caches:f.caches,prefix:'bfit-fixture-v12:release:',knownIds:['native-1','native-2'],requested:['native-2']});const [update,cleanup]=await Promise.all([f.engine.update('native-2',['a']),clean()]);assert.equal(update.active,'native-2');assert(cleanup.deleted.length<=1);assert((await f.caches.keys()).includes('bfit-fixture-v12:release:native-2'));assert(await f.engine.lookup(root+'releases/native-2/guides/b.html'));assert.equal((await clean()).deleted.length,0);});
test('cleanup after missing metadata refuses to delete anything',async()=>{const f=setup();await f.engine.download('native-1',['a']);const before=(await f.caches.keys()).join(',');await assert.rejects(discardAbandoned({withExclusive:f.exclusive,readState:async()=>{throw Error('missing metadata')},caches:f.caches,prefix:'bfit-fixture-v12:release:',knownIds:['native-1','native-2'],requested:['native-2']}));assert.equal((await f.caches.keys()).join(','),before);});
