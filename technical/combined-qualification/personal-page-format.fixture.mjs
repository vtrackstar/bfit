// Private FORMAT prototype, not a writer, migration, authorization or backup.
// Exact command values/order retained. SHA-256 detects mismatches with an
// observed manifest, not malicious replacement of both manifest and pages.
const maxCommands=100000,maxPages=4096,maxPageBytes=131072,maxPageCommands=128;
const utf8=new TextEncoder();
const bytes=s=>utf8.encode(s).length;
const exact=(x,keys)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,90}$/.test(x);
const digest=async raw=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",utf8.encode(raw))),b=>b.toString(16).padStart(2,"0")).join("");
const fail=()=>{throw Error("Paged history requires review");};
const key=i=>"page-"+String(i).padStart(6,"0");
const validHeader=(c,i)=>c&&id(c.id)&&c.epoch===1&&c.expectedVersion===i&&typeof c.type==="string";
const decode=raw=>{try{return JSON.parse(raw);}catch{return fail();}};
function checkManifest(m){
 if(!exact(m,["schema","kind","count","pages"])||m.schema!==1||m.kind!=="fixture-personal-pages"||!Number.isSafeInteger(m.count)||m.count<0||m.count>maxCommands||!Array.isArray(m.pages)||m.pages.length>maxPages)fail();
 let count=0;
 for(const [i,p] of m.pages.entries()){
  if(!exact(p,["key","first","count","bytes","sha256"])||p.key!==key(i)||p.first!==count||!Number.isSafeInteger(p.count)||p.count<1||p.count>maxPageCommands||!Number.isSafeInteger(p.bytes)||p.bytes<1||p.bytes>maxPageBytes||typeof p.sha256!=="string"||!/^[a-f0-9]{64}$/.test(p.sha256))fail();
  count+=p.count;
 }
 if(count!==m.count)fail();
}
export function emptyPages(){return {manifest:JSON.stringify({schema:1,kind:"fixture-personal-pages",count:0,pages:[]}),pages:[]};}
async function readWith(bundle,verifiedPage){
 if(!exact(bundle,["manifest","pages"])||typeof bundle.manifest!=="string"||bundle.manifest.length>1000000||!Array.isArray(bundle.pages))fail();
 const m=decode(bundle.manifest);checkManifest(m);
 if(bundle.pages.length!==m.pages.length)fail();
 const commands=[],ids=new Set();
 for(const [i,p] of m.pages.entries()){
  const pair=bundle.pages[i];
  if(!Array.isArray(pair)||pair.length!==2||pair[0]!==p.key||typeof pair[1]!=="string")fail();
  const raw=pair[1];
  const page=await verifiedPage(p,raw);
  for(const c of page.commands){
   if(!validHeader(c,commands.length)||ids.has(c.id))fail();
   ids.add(c.id);commands.push(c);
  }
 }
 if(commands.length!==m.count)fail();
 return commands;
}
async function verifyPage(p,raw){
 if(bytes(raw)!==p.bytes||await digest(raw)!==p.sha256)fail();
 const page=decode(raw);
 if(!exact(page,["schema","first","commands"])||page.schema!==1||page.first!==p.first||!Array.isArray(page.commands)||page.commands.length!==p.count)fail();
 return page;
}
export const readPages=bundle=>readWith(bundle,verifyPage);
// Memory-only, bounded cache of exact verified page bytes. Never trust a
// stored checksum, revision, cache supplied by a caller, or page key alone.
// Every read still validates manifest, global sequence and duplicate IDs.
export function createPageReader(){
 const entries=new Map();let hits=0,misses=0,cachedBytes=0;
 const maxEntries=8,maxBytes=1048576;
 async function verified(p,raw){
  const descriptor=JSON.stringify(p),entry=entries.get(p.key);
  if(entry&&entry.raw===raw&&entry.descriptor===descriptor){
   hits++;entries.delete(p.key);entries.set(p.key,entry);
   return structuredClone(entry.page);
  }
  misses++;
  const page=await verifyPage(p,raw);
  // Concurrent reads may complete out of order. Cache entries remain safe
  // because every lookup compares both exact bytes and exact descriptor.
  const prior=entries.get(p.key);
  if(prior){cachedBytes-=prior.bytes;entries.delete(p.key);}
  entries.set(p.key,{raw,descriptor,page:structuredClone(page),bytes:p.bytes});cachedBytes+=p.bytes;
  while(entries.size>maxEntries||cachedBytes>maxBytes){
   const key=entries.keys().next().value;cachedBytes-=entries.get(key).bytes;entries.delete(key);
  }
  return page;
 }
 return Object.freeze({read:bundle=>readWith(bundle,verified),stats:()=>({hits,misses,entries:entries.size,cachedBytes}),clear(){entries.clear();cachedBytes=0;}});
}
// Produces a detached candidate; caller must validate semantics and use one
// atomic authoritative transaction to install all pages plus manifest.
// A failed preparation does not mutate the input. Default immutable append
// remains available; the packed mode may replace only the final open page.
// Earlier page bytes and the exact historical command prefix never change.
export async function appendPages(bundle,commands,{packTail=false}={}){
 const previous=await readPages(bundle),m=decode(bundle.manifest);
 if(!Array.isArray(commands)||commands.length<1||previous.length+commands.length>maxCommands)fail();
 const ids=new Set(previous.map(c=>c.id));
 const added=JSON.parse(JSON.stringify(commands));
 for(const [i,c] of added.entries()){
  if(!validHeader(c,previous.length+i)||ids.has(c.id))fail();
  ids.add(c.id);
 }
 const rows=bundle.pages.map(pair=>pair.slice());
 let first=previous.length,chunk=[];
 const serialize=arr=>JSON.stringify({schema:1,first,commands:arr});
 if(packTail&&m.pages.length){
  const tail=m.pages.at(-1),old=previous.slice(tail.first);
  // A page closes permanently when the next command cannot fit. A failed
  // append leaves the original tail untouched, including its checksum.
  if(tail.count<maxPageCommands&&bytes(JSON.stringify({schema:1,first:tail.first,commands:[...old,added[0]]}))<=maxPageBytes){
   first=tail.first;chunk=old;m.pages.pop();rows.pop();
  }
 }
 async function flush(){
  if(!chunk.length)return;
  if(m.pages.length>=maxPages)fail();
  const raw=serialize(chunk),n=bytes(raw),k=key(m.pages.length);
  if(n>maxPageBytes)fail();
  m.pages.push({key:k,first,count:chunk.length,bytes:n,sha256:await digest(raw)});
  rows.push([k,raw]);first+=chunk.length;chunk=[];
 }
 for(const c of added){
  if(chunk.length>=maxPageCommands||bytes(serialize([...chunk,c]))>maxPageBytes)await flush();
  chunk.push(c);
  if(bytes(serialize(chunk))>maxPageBytes)fail();
 }
 await flush();m.count=first;
 return {manifest:JSON.stringify(m),pages:rows};
}
