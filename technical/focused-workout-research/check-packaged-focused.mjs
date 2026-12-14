// Existing protected-artifact loopback guest journey; packaged focus loaded from verified offline cache, no injection.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,unlinkSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
assert.equal(process.env.CI,'true');
const source=resolve('technical/provider-sandbox/check-isolated-access-browser.mjs');
const temporary=resolve('technical/provider-sandbox/.focused-artifact-browser.mjs');
let script=readFileSync(source,'utf8');
const exact=(s,a,b)=>{assert.equal(s.split(a).length,2,a);return s.replace(a,()=>b);};
script=exact(script,'bfit-connected-qa.trainwithbfit.workers.dev','bfit-connected-qa.netlify.app');
script=exact(script,'assert.equal(cohort.entries.length,118);','assert.equal(cohort.entries.length,121);');
script=exact(script,'assert.equal(cacheInfo.length,118);','assert.equal(cacheInfo.length,121);');
script=exact(script,'authenticated>=118','authenticated>=121');
const before='  await ready();await p.locator("#week").selectOption("4");await ready();await p.locator("#day").selectOption("B");await ready();';
const addition=before+"\n  const preFocus=await read();\n  await p.getByRole(\"button\",{name:\"Start workout\",exact:true}).waitFor();\n  await p.getByRole(\"button\",{name:\"Start workout\",exact:true}).click();\n  assert.equal(await p.locator(\"#cards article:visible\").count(),1);\n  assert.equal(new URL(p.url()).hash,\"#bfit-active-workout\");\n  assert(await p.locator(\"#sessionOutcome\").isVisible());\n  assert.equal(await p.locator(\"#training-setup\").isVisible(),false);\n  assert(await p.locator(\"#gluteSafety\").isVisible());\n  await p.getByRole(\"button\",{name:\"Next exercise\"}).click();\n  assert.deepEqual(await read(),preFocus);\n  await p.getByRole(\"button\",{name:\"Previous exercise\"}).click();\n  assert.deepEqual(await read(),preFocus);\n  const current=p.locator(\"#cards article:visible\");\n  await current.locator(\"input[type=number]\").first().fill(\"10\");await ready();\n  const changed=await read();\n  assert.notDeepEqual(changed,preFocus);\n  assert.deepEqual(changed.rows.find(([k])=>k===row[0]),row);\n  await p.getByRole(\"button\",{name:\"Show workout overview\"}).click();\n  assert(await p.locator(\"#training-setup\").isVisible());\n  assert.notEqual(new URL(p.url()).hash,\"#bfit-active-workout\");\n  assert.deepEqual(await read(),changed);\n  console.log(\"BFIT_FOCUSED_PACKAGED_OFFLINE_PASS native transactional offline weight entry and read-only focus navigation\");\n";

// Exercise the actual installed app's visible navigation, not a direct guide URL.
// Keep the original test's fictional food, offline record, archive and account boundaries.
const direct='  await p.goto(base+"guides/build-your-glutes/index.html");';
const appJourney=`  await p.goto(base+"app/index.html#today");
  const train=p.getByRole("link",{name:"Train",exact:true}).or(p.getByRole("button",{name:"Train",exact:true})).filter({visible:true});
  const destination=p.locator('a[href*="guides/build-your-glutes/"]').filter({visible:true});
  if(!await destination.count()){
   await train.first().waitFor();
   await train.first().click();
  }
  // The existing app owns program selection. Prefer an already-visible native
  // guide link; otherwise expose its existing selection/launch action.
  if(!await destination.count()){
   const choice=p.getByRole("button",{name:/glutes/i}).filter({visible:true});
   if(await choice.count())await choice.first().click();
  }
  await destination.first().waitFor();
  await destination.first().click();
  await p.waitForURL("**/guides/build-your-glutes/**");
  console.log("BFIT_APP_TO_NATIVE_WORKOUT_NAVIGATION_PASS; offline installed app link, no direct guide navigation");
`;
script=exact(script,' let test=readFileSync(source,"utf8");',' let test=readFileSync(source,"utf8");\n test=exact(test,'+JSON.stringify(direct)+','+JSON.stringify(appJourney)+');\n test=exact(test,'+JSON.stringify(before)+','+JSON.stringify(addition)+');');
try{writeFileSync(temporary,script,{flag:'wx'});await import(pathToFileURL(temporary).href);}finally{try{unlinkSync(temporary);}catch(e){if(e.code!=='ENOENT')throw e;}}
