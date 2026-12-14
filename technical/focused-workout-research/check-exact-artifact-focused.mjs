// Existing protected-artifact loopback guest journey, with test-only presentation injection.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,unlinkSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
assert.equal(process.env.CI,'true');
const source=resolve('technical/provider-sandbox/check-isolated-access-browser.mjs');
const temporary=resolve('technical/provider-sandbox/.focused-artifact-browser.mjs');
const moduleSource=readFileSync('technical/focused-workout-research/focused-workout.mjs','utf8').replaceAll('export function ','function ')+'\nwindow.focusedEntry=installFocusedEntry();';
const css=readFileSync('technical/focused-workout-research/focused-workout.css','utf8');
let script=readFileSync(source,'utf8');
const exact=(s,a,b)=>{assert.equal(s.split(a).length,2,a);return s.replace(a,()=>b);};
script=exact(script,'bfit-connected-qa.trainwithbfit.workers.dev','bfit-connected-qa.netlify.app');
const before='  await ready();await p.locator("#week").selectOption("4");await ready();await p.locator("#day").selectOption("B");await ready();';
const addition=before+"\n  const preFocus=await read();\n  await p.addStyleTag({content:FOCUSED_CSS});\n  await p.addScriptTag({content:FOCUSED_JS});\n  await p.getByRole(\"button\",{name:\"Start workout\",exact:true}).waitFor();\n  await p.getByRole(\"button\",{name:\"Start workout\",exact:true}).click();\n  assert.equal(await p.locator(\"#cards article:visible\").count(),1);\n  assert(await p.locator(\"#sessionOutcome\").isVisible());\n  await p.getByRole(\"button\",{name:\"Next exercise\"}).click();\n  assert.deepEqual(await read(),preFocus);\n  await p.getByRole(\"button\",{name:\"Previous exercise\"}).click();\n  assert.deepEqual(await read(),preFocus);\n  const current=p.locator(\"#cards article:visible\");\n  await current.locator(\"input[type=number]\").first().fill(\"10\");await ready();\n  const changed=await read();\n  assert.notDeepEqual(changed,preFocus);\n  assert.deepEqual(changed.rows.find(([k])=>k===row[0]),row);\n  await p.getByRole(\"button\",{name:\"Show workout overview\"}).click();\n  assert.deepEqual(await read(),changed);\n  console.log(\"BFIT_FOCUSED_EXACT_ARTIFACT_PASS native transactional offline weight entry and read-only focus navigation\");\n".replace('FOCUSED_CSS',()=>JSON.stringify(css)).replace('FOCUSED_JS',()=>JSON.stringify(moduleSource));

script=exact(script,' let test=readFileSync(source,"utf8");',' let test=readFileSync(source,"utf8");\n test=exact(test,'+JSON.stringify(before)+','+JSON.stringify(addition)+');');
try{writeFileSync(temporary,script,{flag:'wx'});await import(pathToFileURL(temporary).href);}finally{try{unlinkSync(temporary);}catch(e){if(e.code!=='ENOENT')throw e;}}
