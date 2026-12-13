// Local research CLI only. No server, app storage, upload endpoint or write authority.
import fs from "node:fs";
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {nativeReviewPipeline} from "./native-review-pipeline.mjs";
import {reviewWorkbookCoverage} from "./workbook-coverage-review.mjs";
import {workbookProfilePreview} from "./workbook-profile-bridge.mjs";
import {suggestWorkbookProfiles} from "./workbook-profile-discovery.mjs";
import {previewProfile} from "./coach-layout-profile.mjs";
import {mixedWorkbookReview} from "./mixed-workbook-review.mjs";
import {reviewedWeekGrid} from "./reviewed-week-grid.mjs";
import {typedDose} from "./typed-plan-interchange.mjs";

const deps={reviewWorkbookCoverage,workbookProfilePreview,suggestWorkbookProfiles,previewProfile,typedDose,reviewedWeekGrid};
function readBounded(path,max){
 const fd=fs.openSync(path,"r");
 try{
  const stat=fs.fstatSync(fd);
  if(!stat.isFile()||stat.size<1||stat.size>max)throw Error("input bounds");
  const buf=Buffer.alloc(stat.size+1);let n=0;
  while(n<buf.length){const got=fs.readSync(fd,buf,n,buf.length-n,null);if(!got)break;n+=got;}
  if(n!==stat.size)throw Error("input changed while reading");
  return buf.subarray(0,n);
 }finally{fs.closeSync(fd);}
}
function extract(path){
 const bytes=readBounded(path,15_000_000);
 const child=spawnSync("python3",[fileURLToPath(new URL("./native_inventory_cli.py",import.meta.url))],{input:bytes,maxBuffer:25_000_000,timeout:30000,windowsHide:true});
 if(child.error||child.status!==0||!child.stdout)throw Error("native extraction held");
 return JSON.parse(child.stdout.toString("utf8"));
}
function writePrivate(path,result){
 const payload=JSON.stringify(result);
 if(Buffer.byteLength(payload)>25_000_000)throw Error("review output bound");
 // No replacement of existing files, especially the original workbook.
 const fd=fs.openSync(path,"wx",0o600);
 try{fs.writeFileSync(fd,payload,"utf8");}finally{fs.closeSync(fd);}
}
try{
 const args=process.argv.slice(2);
 if(args.length!==3)throw Error("usage");
 const [workbook,requestPath,out]=args;
 const source=extract(workbook);
 if(requestPath==="--fingerprint"){
  writePrivate(out,{sourceFingerprint:source.sourceFingerprint,sheetCount:source.inventory.sheets.length,authority:"none"});
 }else{
  const request=JSON.parse(readBounded(requestPath,2_000_000).toString("utf8"));
  const result=request?.mode==="review-mixed"?mixedWorkbookReview(source,request,deps):nativeReviewPipeline(source,request,deps);
  writePrivate(out,result);
 }
 console.log("Private review output created; no program or account changes.");
}catch{
 console.error("Native review held. No successful review claimed.");
 process.exitCode=1;
}
