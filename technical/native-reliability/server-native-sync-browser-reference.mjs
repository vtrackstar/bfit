import {chromium} from "playwright";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
const deny=()=>({verified:false,observedHistoryPreserved:false});
let browser;
try{
 const {binding,prior,candidate}=JSON.parse(readFileSync(0,"utf8"));
 const hash=rows=>createHash("sha256").update(JSON.stringify(rows),"utf8").digest("hex");
 if(hash(candidate)!==binding.candidateDigest||(prior.length?hash(prior):null)!==binding.priorDigest)throw Error("Database evidence mismatch");
 browser=await chromium.launch();
 const ctx=await browser.newContext({timezoneId:"America/New_York"});
 await ctx.route("**/*",r=>r.request().url().startsWith("http://127.0.0.1:8765/")?r.continue():r.abort());
 const page=await ctx.newPage();
 await page.goto("http://127.0.0.1:8765/app-assembled/app/empty-records.json");
 const result=await page.evaluate(async ({binding,prior,candidate})=>{
  const {reviewNativeSync}=await import("/technical/native-reliability/native-sync-review.fixture.mjs");
  const {reviewNativeSnapshot}=await import("/app-assembled/app/native-recovery-review.mjs");
  const {snapshotDigest}=await import("/technical/app-integration/training-sync-contract.mjs");
  const subject=binding.owner,base={subject,revision:binding.expected,quarantined:false,rows:prior},local={subject,revision:binding.expected+1,quarantined:false,rows:candidate};
  const [baseDigest,localDigest]=await Promise.all([snapshotDigest(base),snapshotDigest(local)]);
  if(baseDigest!==binding.baseDigest||baseDigest!==binding.remoteDigest||localDigest!==binding.localDigest)return {verified:false,observedHistoryPreserved:false};
  const r=await reviewNativeSync({base,local,remote:base,consent:{subject,explicit:true,scope:"self-training-records"},expectedSubject:subject},{subject,intent:binding.intent,baseDigest,baseRevision:base.revision,localRevision:local.revision,remoteRevision:base.revision},reviewNativeSnapshot);
  return {binding,verified:r.status==="native-evidence-reviewed",observedHistoryPreserved:r.observedHistoryPreserved===true};
 },{binding,prior,candidate});
 console.log(JSON.stringify(result));
}catch{console.log(JSON.stringify(deny()));}finally{await browser?.close();}
