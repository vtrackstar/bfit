import assert from "node:assert/strict";
import {mkdtemp,writeFile,mkdir,rm,symlink} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createHash} from "node:crypto";
import {createRestrictedAssetHandler} from "./restricted-asset-handler.mjs";
import {requiredGates} from "./restricted-device-admission.mjs";
const root=await mkdtemp(join(tmpdir(),"bfit-restricted-"));
const hash=b=>createHash("sha256").update(b).digest("hex");
try{
 await mkdir(join(root,"app"));
 const body="fictional app",path="app/index.html";
 await writeFile(join(root,path),body);
 const inventory=JSON.stringify({releaseAdmission:false,entries:[{path,bytes:Buffer.byteLength(body),sha256:hash(body)}]});
 await writeFile(join(root,"app/package-inventory.json"),inventory);
 const candidate={scope:"owner-device-test",artifact:hash(inventory),owner:"fictional-owner",cloudSync:false,coachShare:false,push:false,publicCatalog:false};
 const evidence=requiredGates.map(gate=>({gate,artifact:candidate.artifact,status:"pass",verified:true}));
 let identity={serverVerified:true,subject:candidate.owner,role:"owner",revoked:false,expiresAt:2000},now=1000;
 let calls=0;
 const handle=await createRestrictedAssetHandler({root,candidate,evidence,clock:()=>now,verifySession:async req=>{calls++;return req.headers.get("authorization")==="Bearer fictional-proof"?identity:null;}});
 const request=(p=path,method="GET",auth=true)=>handle(new Request("https://fixture.invalid/"+p,{method,headers:auth?{authorization:"Bearer fictional-proof"}:{}}));
 let r=await request();assert.equal(r.status,200);assert.equal(await r.text(),body);assert.equal(r.headers.get("cache-control"),"private, no-store");
 r=await request(path,"HEAD");assert.equal(r.status,200);assert.equal(await r.text(),"");
 assert.equal((await request(path,"GET",false)).status,403);
 for(const change of [{subject:"other"},{role:"client"},{revoked:true},{serverVerified:false},{expiresAt:1000}]){
  const old=identity;identity={...old,...change};assert.equal((await request()).status,403);identity=old;
 }
 now=2000;assert.equal((await request()).status,403);now=1000;
 for(const p of ["app/package-inventory.json","app/index.html?bypass=1","app/secret.json","app/%69ndex.html"])assert.equal((await request(p)).status,404,p);
 assert.equal((await request(path,"POST")).status,405);
 const blocked=await createRestrictedAssetHandler({root,candidate,evidence:evidence.slice(1),clock:()=>now,verifySession:async()=>identity});
 assert.equal((await blocked(new Request("https://fixture.invalid/"+path))).status,403);
 await writeFile(join(root,path),"modified");assert.equal((await request()).status,503);
 await rm(join(root,path));await symlink(join(root,"app/package-inventory.json"),join(root,path));assert.equal((await request()).status,404);
 assert(calls>=13);
 console.log("PASS restricted handler owner, expiry, revocation, missing gates, exact assets, tampering and symlinks; synthetic verifier only");
}finally{await rm(root,{recursive:true,force:true});}
