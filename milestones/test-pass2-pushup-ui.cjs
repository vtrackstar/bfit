/* Simulated Push-Up controller checks. Not browser rendering.
Run: node milestones/test-pass2-pushup-ui.cjs */
const fs=require('node:fs'),path=require('node:path');
function run(html){
 const scripts=[...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map(x=>x[1]).filter(x=>x.trim());
 const controller=scripts[1].slice(0,scripts[1].lastIndexOf('setInterval(updateTimer,500)'));
 let store={},results=[];
 function boot(){
 const nodes={},node=id=>nodes[id]??=( {value:'',checked:false,textContent:'',innerHTML:'',hidden:false,disabled:false,closest(){return this},scrollIntoView(){},focus(){},addEventListener(){},reportValidity(){return true}});
 const doc={getElementById:node,querySelectorAll:()=>[],addEventListener(){}};
 const ls={getItem:k=>store[k]??null,setItem:(k,v)=>store[k]=v,removeItem:k=>delete store[k]};
 const g=new Function('document','localStorage','window','location','history',scripts[0]+'\n'+controller+"\ngo=p=>{page=p};render=()=>{};return {state:()=>state,checksToday,beginCheck,finishCheck,acceptCheck,resumeCheck,pausePressing,acknowledgePain,confirmMilestone,validState,localDay};")(doc,ls,{addEventListener(){},scrollTo(){}},{hash:''},{pushState(){},replaceState(){}});
 return {...g,node};
 }
 const test=(id,fn)=>{try{results.push({id,pass:fn()===true})}catch(e){results.push({id,pass:false,error:String(e)})}};
 const event={preventDefault(){}};
 function begin(g,height='Wall'){g.node('pain').value='no';g.node('height').value=height;g.beginCheck(event);}
 function finish(g,reps=2,result='manageable'){g.node('checkReps').value=String(reps);g.node('checkResult').value=result;g.finishCheck();}
 let g=boot();begin(g);finish(g);
 test('Controlled two-rep assessment is accepted option',()=>g.node('checkAdvice').innerHTML.includes('Use two sets of 2'));
 test('Check records exactly once',()=>{g.finishCheck();return g.checksToday()===1&&g.state().checkHistory.length===1});
 g=boot();g.node('pain').value='no';g.resumeCheck();
 test('Recorded check resumes without counting twice',()=>g.checksToday()===1&&g.state().checkHistory.length===1);
 g.node('setupName').value='Wall';g.node('pressing').value='no';g.acceptCheck();
 test('Bridge dose saves and restores',()=>g.state().plan.targets.join()==='2,2'&&g.state().draft.prefill[0]===2&&g.validState(g.state())&&boot().state().plan.targets.join()==='2,2');
 g=boot();begin(g);finish(g,3);g.node('setupName').value='Wall';g.node('pressing').value='yes';g.acceptCheck();
 test('Second check finishes practice',()=>g.checksToday()===2&&g.state().plan.practiceFinishedDay===g.localDay()&&!g.state().draft);
 g=boot();begin(g);finish(g,3);test('Finished practice prevents another check today',()=>g.checksToday()===2&&g.state().checkHistory.length===2);
 store={};g=boot();for(let i=0;i<3;i++){begin(g);finish(g,0,'hard');g=boot();}test('Three checks stored across reloads',()=>g.checksToday()===3&&g.state().checkHistory.length===3);
 begin(g);test('Fourth check blocked across navigation/reload',()=>g.checksToday()===3&&g.state().plan.recheck===true&&g.state().checkHistory.length===3);
 store={};g=boot();g.pausePressing('setup','yes');begin(g);
 test('Pain return cannot proceed without healthcare confirmation',()=>g.state().plan.paused);
 g.node('returnAdvice').checked=true;begin(g);test('Advice alone does not bypass acknowledgement',()=>g.state().plan.paused);g.acknowledgePain();g=boot();test('Acknowledgement survives reload and retains pause',()=>g.state().plan.paused&&g.state().safetyAcknowledged===true);g.node('returnAdvice').checked=true;begin(g);test('Confirmed return requires recheck',()=>!g.state().plan.paused&&g.state().plan.recheck);
 store={};g=boot();g.confirmMilestone();test('Independent self-attestation does not need prior attendance',()=>g.state().plan.milestone&&g.state().history.length===0&&g.validState(g.state()));
 return results;
}
if(typeof module!=='undefined'&&require.main===module){const res=run(fs.readFileSync(path.join(__dirname,'first-push-up/index.html'),'utf8'));console.log(JSON.stringify(res,null,2));if(res.some(x=>!x.pass))process.exitCode=1;}module.exports=run;
