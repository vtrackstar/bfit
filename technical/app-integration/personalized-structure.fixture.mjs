// Fictional structural projection, not a programming engine. No automatic rounds, substitutions or workload deductions.
import {MEASURES,validRichRow} from "./personalized-multimodal.fixture.mjs";
const id=x=>typeof x==="string"&&/^fixture-[a-z0-9][a-z0-9-]{0,62}$/.test(x);
const exact=(o,ks)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===ks.length&&ks.every(k=>Object.hasOwn(o,k));
const int=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b;
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function validSessionStructure(s,broker){
 if(!exact(s,["id","rows","blocks"])||!Array.isArray(s.rows)||!s.rows.every(r=>validRichRow(r,broker))||!Array.isArray(s.blocks)||!int(s.blocks.length,1,100))return false;
 const blocks=new Set(),ordered=[];
 for(const block of s.blocks){
  if(!exact(block,["id","kind","rounds","restAfterSeconds"])||!id(block.id)||blocks.has(block.id)||!["straight","superset","circuit","interval"].includes(block.kind)||!Array.isArray(block.rounds)||!int(block.rounds.length,1,100)||!(block.restAfterSeconds===null||int(block.restAfterSeconds,0,86400)))return false;
  blocks.add(block.id);
  for(const round of block.rounds){
   if(!Array.isArray(round)||!int(round.length,1,100)||!round.every(id)||block.kind==="straight"&&round.length!==1||block.kind==="superset"&&round.length!==2||block.kind==="circuit"&&round.length<2)return false;
   const rows=round.map(key=>s.rows.find(r=>r.id===key));if(rows.some(r=>!r))return false;
   if(block.kind==="interval"&&!rows.every(r=>r.metrics.some(m=>m.measure==="conditioning_work"||m.measure==="conditioning_rest")))return false;
   ordered.push(...round);
  }
 }
 // An explicit physical row appears exactly once; never synthesize repeated doses.
 return new Set(ordered).size===ordered.length&&same(ordered,s.rows.map(r=>r.id));
}
export function nextScheduledRow(active){
 if(!active?.blocks)return null;
 return active.rows.find(r=>!active.actual.some(x=>x.row===r.id))?.id??null;
}
export function validExternalWork(external,plannedIds){
 if(!Array.isArray(external)||!int(external.length,0,1000))return false;
 const seen=new Set(plannedIds);
 for(const e of external){
  if(!exact(e,["id","week","day","measure","unit","amount","role","context","source","decision"])||!id(e.id)||seen.has(e.id)||!int(e.week,1,52)||!int(e.day,1,7)||!Object.hasOwn(MEASURES,e.measure)||MEASURES[e.measure]!==e.unit||!(e.amount===null||int(e.amount,0,100000))||!["develop","maintain","practice"].includes(e.role)||!id(e.context)||e.source!=="external"||!id(e.decision))return false;
  seen.add(e.id);
 }
 return true;
}
export function externalProjection(snapshot){
 // Context and role stay separate; never add external to prescribed work or infer replacement.
 return (snapshot.external??[]).map(e=>({...e,amount:e.amount,source:"external"}));
}
