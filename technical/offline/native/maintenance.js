/* Conservative cleanup prototype. Not wired into worker or UI. All writers must share the host lock. */
(function(root){'use strict';
const ID=/^[a-z0-9-]{1,40}$/;
function planCleanup({state,knownIds,cacheNames,prefix,requested}){
  // An explicit, authoritative durable state is mandatory; never infer history from absent metadata.
  if(!state||state.authoritative!==true||!Number.isSafeInteger(state.revision)||state.revision<1||!Array.isArray(state.everCommitted)||!Array.isArray(state.retained)||!Array.isArray(state.staging)||!Array.isArray(knownIds)||!Array.isArray(cacheNames)||!Array.isArray(requested)||typeof prefix!=='string'||!prefix)throw Error('unverified maintenance state');
  for(const a of [state.everCommitted,state.retained,state.staging,knownIds,requested])if(new Set(a).size!==a.length||a.some(id=>typeof id!=='string'||!ID.test(id)))throw Error('invalid IDs');
  if(state.active!==null&&(!state.retained.includes(state.active)||!state.everCommitted.includes(state.active)))throw Error('invalid active release');
  if(state.retained.some(id=>!state.everCommitted.includes(id))||state.staging.some(id=>state.everCommitted.includes(id))||[...state.everCommitted,...state.staging,...requested].some(id=>!knownIds.includes(id)))throw Error('invalid release history');
  const eligible=requested.filter(id=>state.staging.includes(id)&&!state.everCommitted.includes(id)&&id!==state.active);
  return {revision:state.revision,delete:eligible.map(id=>prefix+id).filter(name=>cacheNames.includes(name)),deferred:requested.filter(id=>!eligible.includes(id))};
}
async function discardAbandoned({withExclusive,readState,caches,prefix,knownIds,requested}){
  if(typeof withExclusive!=='function'||typeof readState!=='function'||typeof caches?.keys!=='function'||typeof caches?.delete!=='function')throw Error('maintenance unavailable');
  // This capability must be backed by the same origin-wide exclusive lock used by download, update, and state writes.
  return withExclusive(async()=>{const state=await readState();const plan=planCleanup({state,knownIds,cacheNames:await caches.keys(),prefix,requested});const again=await readState();if(JSON.stringify(again)!==JSON.stringify(state))throw Error('maintenance state changed');const deleted=[],notDeleted=[];for(const name of plan.delete){try{(await caches.delete(name)?deleted:notDeleted).push(name);}catch{notDeleted.push(name);}}return {...plan,deleted,notDeleted};});
}
const api={planCleanup,discardAbandoned};if(typeof module!=='undefined')module.exports=api;else root.BFitMaintenance=api;
})(globalThis);
