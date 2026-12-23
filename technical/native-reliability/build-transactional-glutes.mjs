// Reuse the pinned Glutes controller unchanged except for scoped transaction wiring.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,mkdirSync,existsSync,cpSync} from "node:fs";
import {join} from "node:path";
const source="main-source/guides/build-your-glutes/index.html",root="transactional-glutes-rehearsal";
assert(!existsSync(root));cpSync("production-controller-rehearsal",root,{recursive:true,errorOnExist:true});
const writerPath=join(root,"runtime/common-transaction.fixture.mjs");let writer=readFileSync(writerPath,"utf8");
const old='["bfit-first-pistol-squat-v1","bfit-first-pushup-v1","bfit-first-pullup-v1","bfit-first-5k-dev-v1","bfit-fixture-5k-attempt","bfit-fixture-cutover-baseline-v1"].includes(pair[0])';
assert.equal(writer.split(old).length,2);writer=writer.replace(old,old.replace('["bfit-first-pistol','["bfit-glutes-v1","bfit-first-pistol'));writeFileSync(writerPath,writer);
writeFileSync(join(root,"runtime/routine-transaction-runtime.mjs"),readFileSync(new URL("./routine-transaction-runtime.mjs",import.meta.url)));
let html=readFileSync(source,"utf8");const match=html.match(/<script>([\s\S]*?)<\/script>/);assert(match);
let code=match[1];const oldListener="window.addEventListener('storage',e=>{if(e.key===key||e.key===null)currentRecord();if(e.key===key||e.key===null||e.key?.startsWith('bfit-safety-v1:'))render();});";
assert.equal(code.split(oldListener).length,2);code=code.replace(oldListener,"");
assert(code.trimEnd().endsWith("render();"));code=code.trimEnd()+"\nreturn render;\n";
const module='import {startRoutine} from "../../runtime/routine-transaction-runtime.mjs";\nawait startRoutine({key:"bfit-glutes-v1",renderHost:document.querySelector("main"),initialize:localStorage=>{\n'+code+'}});';
html=html.replace(match[0],'<script type="module" src="./transactional-routine.mjs"></script>');
mkdirSync(join(root,"guides/build-your-glutes"),{recursive:true});writeFileSync(join(root,"guides/build-your-glutes/index.html"),html);writeFileSync(join(root,"guides/build-your-glutes/transactional-routine.mjs"),module);
console.log(JSON.stringify({scope:"private Glutes native controller and shared safety transaction; no production admission",releaseAdmission:false}));
