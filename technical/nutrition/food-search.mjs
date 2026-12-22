// Shared search helper for already admitted catalog records only.
import {normalizeFood,scaleServing} from "./nutrition-core.mjs";
const clean=s=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim();
const states={raw:"Raw",cooked:"Cooked","as-sold":"As sold",prepared:"Prepared",unknown:"Preparation not specified"};
const sources={fixture:"Sample food",reference:"Reference food",label:"Nutrition label","user-estimate":"Your saved food"};
export function describeFood(f){
 const food=f.basis?scaleServing(f,f.basis.amount,f.basis.unit).food:normalizeFood(f);
 return {food,detail:[states[food.state],sources[food.source.kind],food.basis?food.basis.label:food.basisGrams+" g"].join(" · ")};
}
// Search aliases identify the same exact reference food, never substitute a recipe,
// preparation, product variant or different nutrient record.
const aliases={
 "usda-169985":["yuca","manioc"],
 "usda-167761":["guanabana"],
 "usda-167759":["chiku","chikoo","sapodilla"],
 "usda-169308":["dasheen","taro"],
 "usda-168486":["dasheen","taro"]
};
function searchableName(food){
 // Remove only the known archival distribution-program suffix from search, not from source identity.
 return clean(food.source.kind==="reference"&&/^usda-\d+$/.test(food.id)?food.name.replace(/\s*\(Includes foods for USDA's Food Distribution Program\)$/i,""):food.name);
}
const words=s=>s?s.split(" "):[];
const queryText=s=>clean(s).replace(/\bchickfila\b/g,"chick fil a");
function score(food,q,tokens){
 const name=searchableName(food);
 // A copied full USDA source name must still find its exact record, even when
 // the archival suffix is deliberately omitted from ordinary keyword search.
 if(q&&food.source.kind==="reference"&&/^usda-\d+$/.test(food.id)&&q===clean(food.name))return {rank:0,missingExact:0};
 const alias=food.source.kind==="reference"&&Object.hasOwn(aliases,food.id)?aliases[food.id]:[];
 // A source badge or generic "not specified" metadata is not a food search term.
 const state=food.state==="unknown"?"":states[food.state];
 const terms=new Set([...words(name),...words(clean(state)),...alias.flatMap(a=>words(clean(a)))]);
 if(!tokens.every(t=>terms.has(t)||(t.length>=2&&!/^\d+$/.test(t)&&[...terms].some(w=>w.startsWith(t)))))return null;
 const exact=tokens.filter(t=>terms.has(t)).length;
 return {rank:!q?0:name===q?0:name.startsWith(q)?1:exact===tokens.length?2:3,missingExact:tokens.length-exact};
}
export function searchPage(catalog,query,{limit=30,offset=0,order="relevance"}={}){
 if(!Array.isArray(catalog)||catalog.length>10000||typeof query!=="string"||query.length>200||!Number.isInteger(limit)||limit<1||limit>100||!Number.isInteger(offset)||offset<0||offset>10000||!["relevance","input"].includes(order))throw Error("invalid search");
 const q=queryText(query),tokens=words(q),seen=new Set(),out=[];
 for(const f of catalog){
  const item=describeFood(f),key=item.food.id+":"+item.food.version;if(seen.has(key))throw Error("duplicate food version");seen.add(key);
  const match=score(item.food,q,tokens);
  if(match)out.push({...item,...match});
 }
 if(order==="relevance")out.sort((a,b)=>a.rank-b.rank||a.missingExact-b.missingExact||a.food.name.localeCompare(b.food.name)||a.food.id.localeCompare(b.food.id)||a.food.version.localeCompare(b.food.version));
 return {total:out.length,rows:out.slice(offset,offset+limit),offset,hasMore:offset+limit<out.length};
}

export function findFoods(catalog,query,limit=30){return searchPage(catalog,query,{limit}).rows;}

// Rebuild recent choices from existing diary records, not a second private ledger.
// This is latest logged *meal date*, then most recently appended entry for a tie,
// not a claim to have a reliable timestamp for user activity.
export function recentFoods(catalog,entries,limit=30){
 if(!Array.isArray(catalog)||catalog.length>10000||!Array.isArray(entries)||entries.length>5000||!Number.isInteger(limit)||limit<1||limit>100)throw Error("invalid recent foods");
 const current=new Map();
 for(const raw of catalog){
  const food=describeFood(raw).food,key=food.id+":"+food.version;
  if(current.has(key))throw Error("duplicate food version");
  current.set(key,food);
 }
 const dated=entries.map((e,i)=>({entry:e,index:i})).sort((a,b)=>b.entry.date.localeCompare(a.entry.date)||b.index-a.index);
 const found=[],seen=new Set();
 for(const {entry} of dated){
  const item=entry.item;
  if(!["food","serving"].includes(item?.kind)||!item.food)continue;
  const original=describeFood(item.food).food,key=original.id+":"+original.version,food=current.get(key);
  // A deleted food or changed source/version cannot reappear through a recent-food shortcut.
  if(!food||seen.has(key)||JSON.stringify(food)!==JSON.stringify(original))continue;
  seen.add(key);found.push(food);
  if(found.length>=limit)break;
 }
 return found;
}
