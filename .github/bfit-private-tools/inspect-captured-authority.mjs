import {readFileSync,writeFileSync,existsSync,readdirSync,statSync,mkdirSync} from "node:fs";
import {join,relative} from "node:path";
const root=process.argv[2];
if(!root || !existsSync(root)) throw new Error("captured source root is required");
const files=[];
for(const top of ["runtime","app","shared"]){
 const base=join(root,top);
 if(!existsSync(base)) continue;
 const walk=dir=>{
  for(const name of readdirSync(dir)){
   const path=join(dir,name),st=statSync(path);
   if(st.isDirectory()) walk(path);
   else if(/\.(mjs|js)$/.test(name)) files.push(path);
  }
 };
 walk(base);
}
const rel=path=>relative(root,path).replaceAll("\\","/");
const lines=(path)=>readFileSync(path,"utf8").split("\n");
const output=[];
const emit=s=>output.push(s);
const focus=["runtime/active-authority-admission-policy.mjs","runtime/common-transaction.fixture.mjs","runtime/native-snapshot-workout-runtime.mjs","app/shell.mjs","app/training-dashboard.mjs","runtime/local-record-backup.fixture.mjs","runtime/routine-transaction-runtime.mjs","shared/focused-workout.mjs"];
for(const name of focus){
 const path=join(root,name);
 if(!existsSync(path)){emit("\n=== MISSING "+name+" ===");continue;}
 const content=readFileSync(path,"utf8"),ls=content.split("\n");
 emit("\n=== "+name+" ("+ls.length+" lines, "+Buffer.byteLength(content)+" bytes) ===");
 if(name==="runtime/active-authority-admission-policy.mjs" || name==="runtime/common-transaction.fixture.mjs" || name==="runtime/native-snapshot-workout-runtime.mjs"){
  emit(content);
 }else{
  const hit=new Set();
  for(let i=0;i<ls.length;i++){
   if(/common-transaction|inspectAuthority|mutateAuthority|indexedDB|localStorage|history|attempt|program|session|progress/i.test(ls[i])){
    for(let j=Math.max(0,i-2);j<=Math.min(ls.length-1,i+2);j++)hit.add(j);
   }
  }
  for(const i of [...hit].sort((a,b)=>a-b))emit(String(i+1).padStart(4," ")+": "+ls[i]);
 }
}
emit("\n=== ALL AUTHORITY IMPORTS AND STORAGE CALLS ===");
for(const path of files){
 const ls=lines(path),matches=[];
 for(let i=0;i<ls.length;i++){
  if(/common-transaction\.fixture|inspectAuthority|mutateAuthority|indexedDB\.open|localStorage\.(setItem|removeItem|clear)|bfit-guest-records-v1|bfit-personal-(programs|session-history)/i.test(ls[i]))matches.push((i+1)+": "+ls[i].trim());
 }
 if(matches.length)emit("\n"+rel(path)+"\n"+matches.join("\n"));
}
const report=output.join("\n");
mkdirSync("artifacts",{recursive:true});
writeFileSync("artifacts/current-guest-authority-source-audit.txt",report);
console.log(report);
