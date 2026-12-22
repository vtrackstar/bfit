(function(root){
'use strict';
const fields='id name aliases domain family equipment readiness purpose steps cues mistakes easier harder units safety last_reviewed muscles_primary muscles_secondary movement_pattern laterality category subtype equipment_required equipment_optional equipment_alternatives starting_position setup breathing execution_feel prerequisites'.split(' ');
const metadataFields=['search_url','source_urls','demo_status','demo_url'];
const arrayFields=['aliases','muscles_primary','muscles_secondary','equipment_required','equipment_optional','equipment_alternatives','prerequisites'];
const discoveryFields=['movement_pattern','laterality','category','subtype','starting_position','setup','breathing','execution_feel'];
const legacyFields='id name aliases domain family equipment readiness purpose steps cues mistakes easier harder units safety last_reviewed'.split(' ');
function httpsURL(value){return typeof value==='string'&&value.length<=2000&&/^https:\/\/[A-Za-z0-9.-]+(?:\/[^\s\\<>"]*)?$/.test(value);}
function searchURL(value){if(!httpsURL(value))return false;const prefix='https://www.youtube.com/results?search_query=';if(!value.startsWith(prefix)||/[&#]/.test(value.slice(prefix.length)))return false;try{return !!decodeURIComponent(value.slice(prefix.length)).trim();}catch{return false;}}
function validate(data){
 if(!data||data.schema_version!=='1.1'||!Array.isArray(data.entries)||data.entries.length>5000||!Number.isFinite(Date.parse(data.published_at)))throw Error('Unsupported catalog');
 const ids=new Set();
 const entries=data.entries.map(e=>{
  if(!e||!/^(BFIT-\d{5,})$/.test(e.id)||ids.has(e.id))throw Error('Invalid or duplicate ID');
  ids.add(e.id);const clean={};
  for(const k of fields){
   if(arrayFields.includes(k)){if(!Array.isArray(e[k])||e[k].some(v=>typeof v!=='string'||v.length>2000))throw Error('Invalid '+k);clean[k]=e[k].slice();}
   else {if(typeof e[k]!=='string'||e[k].length>20000)throw Error('Invalid field');clean[k]=e[k];}
  }
  for(const k of ['name','domain','readiness','steps'])if(!clean[k].trim())throw Error('Missing required field');
  if(e.search_url!==undefined){if(!searchURL(e.search_url))throw Error('Invalid external search URL');clean.search_url=e.search_url;}
  if(e.source_urls!==undefined){if(!Array.isArray(e.source_urls)||e.source_urls.length>50||!e.source_urls.every(httpsURL))throw Error('Invalid source URLs');clean.source_urls=e.source_urls.slice();}
  if(e.demo_status!==undefined){if(!['Verified','No vetted demo yet','Unverified'].includes(e.demo_status))throw Error('Invalid demonstration status');clean.demo_status=e.demo_status;}
  if(e.demo_url!==undefined){if(!httpsURL(e.demo_url))throw Error('Invalid demonstration URL');clean.demo_url=e.demo_url;}
  return clean;
 });return {schema_version:'1.1',published_at:data.published_at,entries};
}
function csvRows(text){
 if(typeof text!=='string'||text.length>5000000)throw Error('Invalid feed size');
 const rows=[];let row=[],value='',quoted=false;
 for(let i=0;i<text.length;i++){const c=text[i];
  if(quoted){if(c==='"'&&text[i+1]==='"'){value+='"';i++;}else if(c==='"')quoted=false;else value+=c;}
  else if(c==='"'){if(value)throw Error('Malformed CSV');quoted=true;}
  else if(c===','){row.push(value);value='';}
  else if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;row.push(value);rows.push(row);row=[];value='';}
  else value+=c;
 }
 if(quoted)throw Error('Truncated CSV');if(value||row.length){row.push(value);rows.push(row);}return rows;
}
function parse(text){
 const rows=csvRows(text),base=['schema_version','published_at',...fields],oldBase=['schema_version','published_at',...legacyFields],header=rows.shift();
 const currentLegacy=JSON.stringify(header)===JSON.stringify(base),currentExtended=JSON.stringify(header)===JSON.stringify([...base,...metadataFields]);
 const oldLegacy=JSON.stringify(header)===JSON.stringify(oldBase),oldExtended=JSON.stringify(header)===JSON.stringify([...oldBase,...metadataFields]);
 if(!currentLegacy&&!currentExtended&&!oldLegacy&&!oldExtended)throw Error('Unexpected feed columns');
 const populated=rows.filter(r=>r.some(Boolean));if(!populated.length)throw Error('Missing publication metadata');
 const version=populated[0][0],published=populated[0][1],entries=[],rowFields=(oldLegacy||oldExtended)?legacyFields:fields,metadataOffset=2+rowFields.length,extended=currentExtended||oldExtended;
 for(const row of populated){if(row.length!==header.length||row[0]!==version||row[1]!==published)throw Error('Incomplete publication');
  if(row.slice(2).every(v=>!v))continue;
  const e={};for(const [i,k] of rowFields.entries())e[k]=arrayFields.includes(k)?JSON.parse(row[i+2]):row[i+2];
  if(rowFields===legacyFields){for(const k of fields){if(!(k in e))e[k]=['muscles_primary','muscles_secondary','equipment_required','equipment_optional','equipment_alternatives','prerequisites'].includes(k)?[]:'';}}
  if(extended){for(const [i,k] of metadataFields.entries()){const value=row[metadataOffset+i];if(value!=='')e[k]=k==='source_urls'?JSON.parse(value):value;}}entries.push(e);
 }return validate({schema_version:version,published_at:published,entries});
}
async function fetchCatalog(url,fetcher=fetch){
 const target=new URL(url);
 const localJson=typeof location!=='undefined'&&target.origin===location.origin&&target.pathname===new URL('catalog.json',location.href).pathname;
 if(!localJson&&(target.origin!=='https://docs.google.com'||!/^\/spreadsheets\/d\/[A-Za-z0-9_-]+\/gviz\/tq$/.test(target.pathname)))throw Error('Feed not configured');
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),12000);
 try{const response=await fetcher(target.href,{credentials:'omit',cache:'no-store',signal:controller.signal});if(!response.ok)throw Error('Feed unavailable');return localJson?validate(await response.json()):parse(await response.text());}finally{clearTimeout(timer);}
}
function assertCompleteDiscovery(data){
 if(!data.entries.length)throw Error('Empty catalog');
 for(const e of data.entries){
  if(discoveryFields.some(k=>typeof e[k]!=='string'||!e[k].trim())||arrayFields.some(k=>!Array.isArray(e[k])))throw Error('Incomplete discovery metadata: '+e.id);
 }
 return data;
}
function assertCatalogSuccessor(next,baseline){
 assertCompleteDiscovery(next);
 const byId=new Map(next.entries.map(e=>[e.id,e]));
 for(const prior of baseline.entries){
  const entry=byId.get(prior.id);
  if(!entry)throw Error('Missing existing catalog ID: '+prior.id);
  if(/^WITHHELD from self-guided beta/i.test(prior.readiness)&&!/^WITHHELD from self-guided beta/i.test(entry.readiness))throw Error('Unapproved withheld status change: '+prior.id);
 }
 return next;
}
const api={fields,metadataFields,validate,parse,csvRows,fetchCatalog,assertCompleteDiscovery,assertCatalogSuccessor};
if(typeof module!=='undefined')module.exports=api;else root.BFitCatalog=api;
})(typeof window==='undefined'?globalThis:window);