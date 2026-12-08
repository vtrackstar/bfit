// Consolidate verified Glutes and educational safety rehearsal with Mobility.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,mkdirSync,existsSync,cpSync} from "node:fs";
import {join,dirname} from "node:path";
import {createHash} from "node:crypto";
const root="transactional-routine-rehearsal",glutes="transactional-glutes-rehearsal",education="transactional-guide-education-rehearsal",migration="production-migration-rehearsal";
assert(!existsSync(root));cpSync(glutes,root,{recursive:true,errorOnExist:true});
const writerPath=join(root,"runtime/common-transaction.fixture.mjs");let writer=readFileSync(writerPath,"utf8");
const old='["bfit-glutes-v1","bfit-first-pistol-squat-v1"';
assert.equal(writer.split(old).length,2);writer=writer.replace(old,'["bfit-mobility-draft-v1","bfit-glutes-v1","bfit-first-pistol-squat-v1"');writeFileSync(writerPath,writer);
const source="guides/build-your-mobility/index.html";let html=readFileSync(join("main-source",source),"utf8"),match=html.match(/<script type="module">([\s\S]*?)<\/script>/);assert(match);
let code=match[1];const imports=code.match(/^\s*import [^\n]+;/);assert(imports);code=code.slice(imports[0].length);
const replace=(a,b)=>{assert.equal(code.split(a).length,2,a);code=code.replace(a,b);};
replace("window.addEventListener('storage',e=>{if(e.key===key||e.key===null)currentRecord();if(e.key===key||e.key===null||e.key?.startsWith('bfit-safety-v1:'))render();});","");
replace("select.addEventListener('change',()=>{if(['pain','unsure'].includes(select.value))recordSession(i,select.value);});","select.onchange=()=>{if(['pain','unsure'].includes(select.value))recordSession(i,select.value);};");
assert(code.trimEnd().endsWith("render();"));code=code.trimEnd()+"\nreturn render;\n";
const module=imports[0]+'\nimport {startRoutine} from "../../runtime/routine-transaction-runtime.mjs";\nawait startRoutine({key:"bfit-mobility-draft-v1",renderHost:document.querySelector("main"),initialize:localStorage=>{\n'+code+'}});';
html=html.replace(match[0],'<script type="module" src="./transactional-routine.mjs"></script>');
const mobilityPaths=[source,"guides/build-your-mobility/transactional-routine.mjs","guides/build-your-mobility/engine.mjs"];
mkdirSync(join(root,dirname(source)),{recursive:true});writeFileSync(join(root,source),html);writeFileSync(join(root,mobilityPaths[1]),module);cpSync(join("main-source",mobilityPaths[2]),join(root,mobilityPaths[2]));
const edu=JSON.parse(readFileSync(join(education,"entries.json"),"utf8"));
const eduPaths=[...edu.map(e=>e.path),"shared/transactional-free-guide-education.mjs"];
for(const path of eduPaths){mkdirSync(dirname(join(root,path)),{recursive:true});cpSync(join(education,path),join(root,path));}
// Preserve the matching common ledger, migration UI and safety center in the same package.
const extras=["app/migration.html","app/migration.mjs","app/safety-center.html","app/safety-center.mjs","runtime/common-safety-actions.mjs"];
for(const path of extras)cpSync(join(migration,path),join(root,path));
const original=JSON.parse(readFileSync(join(root,"app/package-inventory.json"),"utf8"));
const paths=[...new Set([...original.entries.map(x=>x.path),"runtime/routine-transaction-runtime.mjs","guides/build-your-glutes/index.html","guides/build-your-glutes/transactional-routine.mjs",...mobilityPaths,...eduPaths,...extras])];
const entries=paths.map(path=>{const b=readFileSync(join(root,path));return {path,bytes:b.length,sha256:createHash("sha256").update(b).digest("hex")};});
writeFileSync(join(root,"app/package-inventory.json"),JSON.stringify({scope:"consolidated private routine and safety rehearsal; not a deployable package",releaseAdmission:false,entries},null,2));
console.log(JSON.stringify({scope:"consolidated private Mobility and Glutes routine authority",education:edu.length,files:entries.length,releaseAdmission:false}));
