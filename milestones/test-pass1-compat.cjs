/* Re-run older 5K test suites against the current shipped browser bundle.
   The legacy suites predate required pre-session safety answers. The wrapper
   supplies normal/none ONLY to historical fixtures, preserving explicit values.
   The new independent suite tests absent inputs directly; production never defaults them.
   Run: node milestones/test-pass1-compat.cjs */
const fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8'),dir='milestones/first-5k/';
const calc=read('shared/running-calculator.js'),bundle=read(dir+'browser-engine.js'),g={};
new Function('globalThis',calc+'\n'+bundle)(g);
const E=g.BFit5KCore,R=g.BFit5K,C=g.BFitRunningCalculator;
const historical={...R,next:(s,h,d,ctx)=>R.next(s,h,d,{recovery:'normal',symptoms:'none',...ctx})};
const specs=[['test-core-state.cjs','audit',[E,R]],['test-workload-audit.cjs','audit',[E,historical]],['test-training-features.cjs','audit',[historical,E]],['test-assessment.cjs','tests',[C,E,R]],['test-reference-engine.cjs','test',[E,historical]]];
(async()=>{
 let failures=0;
 for(const [file,name,args] of specs){const src=read(dir+file),start=src.indexOf('const '+name+'=')>=0?src.indexOf('const '+name+'='):src.indexOf('const '+name+' =');const fn=new Function(src.slice(start,src.lastIndexOf('const result='))+';return '+name)();const result=fn(...args),tests=result.tests||result.checks;const failed=tests.filter(t=>!t.pass);const journeys=result.journeys||[];failures+=failed.length+journeys.filter(j=>!j.done).length;console.log(JSON.stringify({file,passed:tests.length-failed.length,total:tests.length,failed,journeys:journeys.map(j=>({name:j.name,done:j.done}))}));}
 const ui=read(dir+'test-interface-flow.cjs'),harness=new Function(ui.slice(ui.indexOf('const harness='),ui.lastIndexOf('harness(read("index.html")'))+';return harness')();const u=await harness(read(dir+'index.html'),read(dir+'workout.js'),bundle,calc);console.log(JSON.stringify({file:'simulated DOM',passed:u.passed,total:u.total,failed:u.tests.filter(t=>!t.pass)}));failures+=u.total-u.passed;if(failures)process.exitCode=1;
})().catch(e=>{console.error(e);process.exitCode=1;});
