// Owner-controlled inert hosting setup. No deploy, account, secret or training data.
import assert from "node:assert/strict";
import {mkdirSync,writeFileSync,readFileSync,readdirSync,existsSync,lstatSync,mkdtempSync,rmSync} from "node:fs";
import {resolve,join,dirname} from "node:path";
import {tmpdir} from "node:os";
import {pathToFileURL} from "node:url";
import {buildHostingRehearsal,reviewHostingReadback} from "./inert-hosting-adapter.mjs";

const candidate="a42e2e092541920dbe3a2ac65f27c77dc4f125b3";
const sourceSeal="44cde9302d25e58a20f7d2d8838a1be280fc3d363dd5469b94613a89a93e49fd";
export function configFor(origin,name="bfit-host-rehearsal",basePath="/bfit-rehearsal/"){
 return {version:1,scope:"inert-host-rehearsal",name,origin,basePath,candidate,sourceSeal};
}
function put(root,path,body){
 const target=join(root,path);
 mkdirSync(dirname(target),{recursive:true});
 writeFileSync(target,body,{encoding:"utf8",flag:"wx"});
}
export function materialize(config,out){
 const bundle=buildHostingRehearsal(config);
 assert.equal(config.candidate,candidate,"Use the accepted local source");
 assert.equal(config.sourceSeal,sourceSeal,"Use the accepted local seal");
 const root=resolve(out);
 mkdirSync(root); // must be new, never replace an existing folder
 for(const [path,body] of Object.entries(bundle.publicFiles))put(root,"public/"+path,body);
 put(root,"public/_headers",bundle.headerFile);
 for(const [path,body] of Object.entries(bundle.providerConfigs))put(root,path,body);
 put(root,"rehearsal-manifest.json",JSON.stringify(bundle.config,null,2)+"\n");
 verifyMaterialized(root);
 return {root,adapterDigest:bundle.adapterDigest,inventory:bundle.inventory,deploy:false,releaseAdmission:false};
}
function files(root,prefix=""){
 return readdirSync(join(root,prefix)).flatMap(name=>{
  const path=prefix?prefix+"/"+name:name;
  const info=lstatSync(join(root,path));
  assert(!info.isSymbolicLink(),"Symlinks prohibited: "+path);
  if(info.isDirectory())return files(root,path);
  assert(info.isFile(),"Unexpected object: "+path);
  return [path];
 });
}
export function verifyMaterialized(out){
 const root=resolve(out);
 assert(!lstatSync(root).isSymbolicLink(),"Root must not be a symlink");
 const config=JSON.parse(readFileSync(join(root,"rehearsal-manifest.json"),"utf8"));
 assert.equal(config.candidate,candidate);assert.equal(config.sourceSeal,sourceSeal);
 const bundle=buildHostingRehearsal(config);
 const expected={...Object.fromEntries(Object.entries(bundle.publicFiles).map(([p,b])=>["public/"+p,b])),"public/_headers":bundle.headerFile,...bundle.providerConfigs,"rehearsal-manifest.json":JSON.stringify(config,null,2)+"\n"};
 assert.deepEqual(files(root).sort(),Object.keys(expected).sort(),"Unexpected or missing files");
 for(const [p,b] of Object.entries(expected))assert(readFileSync(join(root,p)).equals(Buffer.from(b)),"Changed bytes: "+p);
 return bundle;
}
export async function checkHosted(out,request=fetch){
 const bundle=verifyMaterialized(out),origin=bundle.config.origin;
 async function get(path,includeBody=true){
  const url=origin+path;
  const r=await request(url,{method:"GET",redirect:"error",credentials:"omit",cache:"no-store",signal:AbortSignal.timeout(12000)});
  assert.equal(r.url,url,"Unexpected response URL");
  if(!includeBody){await r.body?.cancel();return {url,status:r.status};}
  const reader=r.body?.getReader();assert(reader,"Missing response body");
  const chunks=[];let size=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;assert(size<=32768,"Response too large");chunks.push(Buffer.from(value));}}
  finally{await reader.cancel();reader.releaseLock();}
  const body=new TextDecoder("utf-8",{fatal:true,ignoreBOM:true}).decode(Buffer.concat(chunks));
  return {url,status:r.status,body,headers:Object.fromEntries(r.headers.entries())};
 }
 const responses=[];
 for(const item of bundle.inventory)responses.push(await get("/"+item.path));
 const missing=await get(bundle.config.basePath+"missing-bfit-rehearsal.js",false);
 return reviewHostingReadback(bundle,{adapterDigest:bundle.adapterDigest,responses,missing});
}
export async function selfTest(){
 const parent=mkdtempSync(join(tmpdir(),"bfit-inert-"));
 try{
  const root=join(parent,"bundle"),config=configFor("https://example.invalid");
  const result=materialize(config,root),bundle=verifyMaterialized(root);
  assert.equal(result.adapterDigest,bundle.adapterDigest);
  assert.equal(result.inventory.length,2);
  const cf=buildHostingRehearsal(configFor("https://bfit-host-rehearsal.trainwithbfit.workers.dev"));
  const wrangler=JSON.parse(cf.providerConfigs["wrangler.jsonc"]);
  assert.equal(wrangler.workers_dev,true);assert.equal(wrangler.preview_urls,false);
  assert.equal(JSON.parse(bundle.providerConfigs["wrangler.jsonc"]).workers_dev,false);
  assert.throws(()=>buildHostingRehearsal(configFor("https://wrong.trainwithbfit.workers.dev")));
  assert.throws(()=>buildHostingRehearsal(configFor("https://trainwithbfit.workers.dev")));
  assert.throws(()=>buildHostingRehearsal(configFor("https://bfit-host-rehearsal.extra.trainwithbfit.workers.dev")));
  assert.throws(()=>materialize(config,root));
  assert.throws(()=>materialize(configFor("https://vtrackstar.github.io"),join(parent,"blocked")));
  const headers=Object.fromEntries(bundle.headerFile.trim().split("\n").slice(1).map(line=>{const i=line.indexOf(":");return [line.slice(0,i).trim(),line.slice(i+1).trim()]}));
  const mock=async url=>{
   const path=new URL(url).pathname.slice(1),body=bundle.publicFiles[path];
   const response=new Response(body??null,{status:body===undefined?404:200,headers:{...headers,"Content-Type":path.endsWith(".html")?"text/html":"application/json"}});
   Object.defineProperty(response,"url",{value:url});return response;
  };
  assert.equal((await checkHosted(root,mock)).status,"inert-readback-matches");
  writeFileSync(join(root,"public","unexpected.js"),"not allowed");
  assert.throws(()=>verifyMaterialized(root));rmSync(join(root,"public","unexpected.js"));
  writeFileSync(join(root,"public",bundle.inventory[0].path),"tampered");
  assert.throws(()=>verifyMaterialized(root));
  assert(!existsSync(join(parent,"blocked")));
  return {status:"materialization-and-mocked-readback-passed",actualHostVerified:false,deploy:false};
 }finally{rmSync(parent,{recursive:true,force:true});}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 try{
  const [command,...args]=process.argv.slice(2);
  let result;
  if(command==="materialize"&&args.length===2)result=materialize(configFor(args[0]),args[1]);
  else if(command==="verify"&&args.length===1){const b=verifyMaterialized(args[0]);result={status:"local-bytes-match",adapterDigest:b.adapterDigest,deploy:false};}
  else if(command==="readback"&&args.length===1)result=await checkHosted(args[0]);
  else if(command==="self-test"&&args.length===0)result=await selfTest();
  else throw Error("Usage: materialize HTTPS_ORIGIN NEW_OUTPUT_DIR | verify OUTPUT_DIR | readback OUTPUT_DIR | self-test");
  console.log(JSON.stringify(result,null,2));if(result.status==="blocked")process.exitCode=1;
 }catch(e){console.error(e.message);process.exitCode=1;}
}
