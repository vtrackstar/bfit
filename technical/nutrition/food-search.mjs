// Shared search helper for already admitted catalog records only.
import {normalizeFood,scaleServing} from "./nutrition-core.mjs";
const clean=s=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim();
const states={raw:"Raw",cooked:"Cooked","as-sold":"As sold",prepared:"Prepared",unknown:"Preparation not specified"};
const sources={fixture:"Sample food",reference:"Reference food",label:"Nutrition label","user-estimate":"Your saved food"};
export function describeFood(f){
 const food=f.basis?scaleServing(f,f.basis.amount,f.basis.unit).food:normalizeFood(f);
 return {food,detail:[states[food.state],sources[food.source.kind],food.basis?food.basis.label:food.basisGrams+" g"].join(" · ")};
}
export function searchPage(catalog,query,{limit=30,offset=0,order="relevance"}={}){
 if(!Array.isArray(catalog)||catalog.length>10000||typeof query!=="string"||query.length>200||!Number.isInteger(limit)||limit<1||limit>100||!Number.isInteger(offset)||offset<0||offset>10000||!["relevance","input"].includes(order))throw Error("invalid search");
 const q=clean(query),tokens=q?q.split(" "):[],seen=new Set(),out=[];
 for(const f of catalog){
  const item=describeFood(f),key=item.food.id+":"+item.food.version;if(seen.has(key))throw Error("duplicate food version");seen.add(key);
  const name=clean(item.food.name),search=clean(item.food.name+" "+states[item.food.state]+" "+sources[item.food.source.kind]);
  if(tokens.every(t=>search.includes(t)))out.push({...item,rank:!q?0:name===q?0:name.startsWith(q)?1:2});
 }
 if(order==="relevance")out.sort((a,b)=>a.rank-b.rank||a.food.name.localeCompare(b.food.name)||a.food.id.localeCompare(b.food.id)||a.food.version.localeCompare(b.food.version));
 return {total:out.length,rows:out.slice(offset,offset+limit),offset,hasMore:offset+limit<out.length};
}

export function findFoods(catalog,query,limit=30){return searchPage(catalog,query,{limit}).rows;}
