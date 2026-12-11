// Read-only release review. Never change a fingerprint or publish.
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
const cfg=JSON.parse(readFileSync("config/bfit-app-guide.json","utf8"));
const scope=["app/","guides/","milestones/","exercise-library/","shared/","assets/","technical/native-reliability/","technical/app-integration/","technical/offline/","technical/production/","technical/backend/"];
const git=(...args)=>execFileSync("git",args,{encoding:"utf8",maxBuffer:16*1024*1024});
const hash=b=>createHash("sha256").update(b).digest("hex");
const split=s=>s.split("\0").filter(Boolean);
const reviewed=cfg.release.approvedRevision,head=git("rev-parse","HEAD").trim();
assert(/^[a-f0-9]{40}$/.test(reviewed)&&cfg.release.sourceFingerprint);
const current=git("ls-files","-z","--",...scope);
const fingerprint=createHash("sha256");
for(const p of split(current).sort())fingerprint.update(p+"\0"+hash(readFileSync(p))+"\0");
const actual=fingerprint.digest("hex");
const drift=split(git("diff","--name-only","-z",reviewed,head,"--",...scope));
const groups={app:[],content:[],assets:[],technical:[],milestones:[]};
for(const p of drift){const bucket=p.startsWith("app/")?"app":p.startsWith("technical/")?"technical":p.startsWith("milestones/")?"milestones":p.startsWith("assets/")||p.startsWith("shared/")?"assets":"content";groups[bucket].push(p);}
console.log("BFIT_RELEASE_SOURCE_REVIEW "+JSON.stringify({approvedRevision:reviewed,head,approvedFingerprint:cfg.release.sourceFingerprint,actualFingerprint:actual,match:actual===cfg.release.sourceFingerprint,tracked:split(current).length,changed:drift.length,counts:Object.fromEntries(Object.entries(groups).map(([k,v])=>[k,v.length])),accessMode:cfg.release.accessMode,available:cfg.features.filter(f=>f.status==="available").map(f=>f.id),hidden:cfg.features.filter(f=>f.status==="hidden").map(f=>f.id),releaseAdmission:false}));
for(const [g,files] of Object.entries(groups))console.log("BFIT_RELEASE_SOURCE_GROUP "+JSON.stringify({g,files}));
console.log("HOLD: review source changes and actual hosted feature evidence; no fingerprint refresh or publication.");
