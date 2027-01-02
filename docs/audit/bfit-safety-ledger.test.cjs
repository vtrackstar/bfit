/* Draft safety-ledger unit suite: actual source, simulated storage.
 * node docs/audit/bfit-safety-ledger.test.cjs
 */
function test(api){
 let n=0;function assert(v,m){n++;if(!v)throw Error(m);}
 let keys=new Map(),day='2026-12-02',seq=0;
 const storage={get length(){return keys.size},key:i=>[...keys.keys()][i]??null,getItem:k=>keys.get(k)??null,setItem:(k,v)=>keys.set(k,v)};
 // Inject deterministic local dates and event IDs to test origin and later-day semantics without wall-clock dependencies.
 const opts={today:()=>day,makeId:()=>('event_'+String(++seq).padStart(16,'0'))};
 const a=api.createStore(storage,opts),b=api.createStore(storage,opts);
 assert(a.inspect('first-5k').ok&&!a.inspect('first-5k').blocked,'initial clear');
 const local=a.report('first-push-up','local');assert(local.ok&&local.blocked,'local report persisted');
 assert(b.inspect('first-push-up').blocked,'other instance sees local hold');
 assert(!b.inspect('first-5k').blocked,'local hold does not affect other guide');
 const broad=b.report('first-5k','broad');assert(broad.ok&&broad.blocked,'broad report persisted');
 for(const s of api.SOURCES)assert(a.inspect(s).blocked,'broad hold applies to '+s);
 // A workout snapshot is not the safety authority, even when its pause flag says otherwise.
 storage.setItem('bfit-first-5k-dev-v1','{"paused":false}');assert(b.inspect('first-5k').blocked,'workout snapshot cannot clear event');
 assert(!a.resolve('first-5k',broad.hold.id,{advice:true,safeNow:true}).ok,'same day denied');
 day='2026-12-03';
 assert(!a.resolve('first-push-up',broad.hold.id,{advice:true,safeNow:true}).ok,'origin required');
 assert(!a.resolve('first-5k',broad.hold.id,{advice:true,safeNow:false}).ok,'current status required');
 const second=a.report('first-pistol-squat','broad');assert(second.ok,'independent new broad report');
 // Verify resolving one event does not authorize training while another broad concern remains.
 const q=b.resolve('first-5k',broad.hold.id,{advice:true,safeNow:true});assert(q.ok&&q.blocked,'another event remains active');
 assert(a.inspect('first-5k').active.length===1,'only unresolved report remains');
 day='2026-12-04';assert(a.resolve('first-pistol-squat',second.hold.id,{advice:true,safeNow:true}).ok,'later appropriate return');
 assert(!b.inspect('first-5k').blocked&&a.inspect('first-push-up').blocked,'unrelated local event preserved');
 assert(a.resolve('first-push-up',local.hold.id,{advice:true,safeNow:true}).ok&&!b.inspect('first-push-up').blocked,'explicit local return');
 assert(!a.resolve('first-push-up',local.hold.id,{advice:true,safeNow:true}).ok,'cannot resolve twice');
 assert(!a.report('unknown','broad').ok,'unknown source rejected');
 assert(!a.inspect('unknown').ok,'unknown source read denied');
 // Unreadable storage and failed writes must never produce an apparently clear or saved safety state.
 const broken=api.createStore({get length(){throw Error('unavailable')},getItem(){throw Error('unavailable')},setItem(){throw Error('unavailable')}},opts);
 assert(!broken.inspect('first-5k').ok&&broken.inspect('first-5k').blocked,'unavailable storage fails closed');
 assert(!broken.report('first-5k','broad').ok,'no false save success');
 keys.set(api.PREFIX+'hold:invalid_record_123456','{}');
 assert(!a.inspect('first-5k').ok&&a.inspect('first-5k').blocked,'malformed event blocks');
 keys.delete(api.PREFIX+'hold:invalid_record_123456');
 keys.set(api.PREFIX+'return:orphan_record_123456','{}');
 assert(!a.inspect('first-5k').ok&&a.inspect('first-5k').blocked,'orphan return blocks');
 keys.delete(api.PREFIX+'return:orphan_record_123456');
 // Simulate concurrent mutations during the scan, not an atomic cross-tab locking guarantee.
 let calls=0;const changing={get length(){return ++calls===1?0:1},key(){return null},getItem(){return null},setItem(){}};
 assert(api.createStore(changing,opts).inspect('first-5k').blocked,'concurrent record insertion fails closed');
 const single=new Map([[api.PREFIX+'hold:event_race_1234567890',JSON.stringify({version:1,id:'event_race_1234567890',source:'first-5k',scope:'broad',day:'2026-12-02'})]]);let reads=0;const changingValue={get length(){return single.size},key:i=>[...single.keys()][i],getItem:k=>++reads===1?single.get(k):'{}',setItem(){}};
 assert(!api.createStore(changingValue,opts).inspect('first-5k').ok,'concurrent value changes fail closed');
 // Every adaptive source can independently return while another broad restriction remains.
 const adaptive=['first-push-up','first-pull-up','first-5k','first-pistol-squat','build-mobility','build-conditioning','build-glutes','keep-moving'];
 for(const source of adaptive){
  day='2026-12-05';const first=a.report(source,'broad'),foreign=b.report('foundation','broad');
  assert(first.ok&&foreign.ok,'two concerns '+source);
  assert(!a.resolveOwn(source,{advice:true,safeNow:true}).ok,'same day rejected '+source);
  day='2026-12-06';assert(!a.resolveOwn(source,{advice:false,safeNow:true}).ok,'advice required '+source);
  const result=a.resolveOwn(source,{advice:true,safeNow:true});assert(result.ok&&result.blocked,'independent return preserves foreign hold '+source);
  assert(result.active.every(h=>h.source!==source),'only own concerns resolved '+source);
  assert(b.resolveOwn('foundation',{advice:true,safeNow:true}).ok&&!a.inspect(source).blocked,'foreign return releases ledger '+source);
 }
 day='2026-12-07';a.report('first-5k','local');day='2026-12-08';a.report('first-5k','broad');
 assert(!a.resolveOwn('first-5k',{advice:true,safeNow:true}).ok&&a.inspect('first-5k').active.length===2,'preflight prevents partial same-day resolution');
 return n;
}
if(typeof module!=='undefined')module.exports=test;
if(typeof require!=='undefined'&&require.main===module)console.log('BFit draft safety ledger: '+test(require('../../shared/safety-ledger.js'))+' assertions passed');
