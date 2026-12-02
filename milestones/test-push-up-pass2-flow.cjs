/* Run: node milestones/test-push-up-pass2-flow.cjs
Actual inline engine/controller; minimal simulated DOM, not browser. */
const fs=require('node:fs'),path=require('node:path');
function run(html,ledgerCode=fs.readFileSync(path.join(__dirname,'../shared/safety-ledger.js'),'utf8')){
 const scripts=[...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map(m=>m[1]).filter(s=>s.trim());
 const controller=scripts[1].slice(0,scripts[1].lastIndexOf('setInterval(updateTimer,500)'));
 const nodes={},storage={},results=[];
 const document={getElementById(id){return nodes[id]??=( {value:'',checked:false,innerHTML:'',textContent:'',hidden:false,disabled:false,focus(){},scrollIntoView(){},closest(){return {hidden:false}},reportValidity(){return true}} )}};
 const localStorage={get length(){return Object.keys(storage).length},key:i=>Object.keys(storage)[i]??null,getItem:k=>storage[k]??null,setItem:(k,v)=>storage[k]=v,removeItem:k=>delete storage[k]};let seq=0;const win={addEventListener(){},crypto:{randomUUID:()=>('push_test_'+String(++seq).padStart(16,'0'))}};new Function('globalThis',ledgerCode)(win);
 const cases=`
 let route='start';go=p=>{route=p};render=()=>{};
 const test=(id,body)=>{try{results.push({id,pass:body()===true})}catch(e){results.push({id,pass:false,error:String(e)})}};
 function reset(){while(localStorage.length)localStorage.removeItem(localStorage.key(0));storedRaw=null;state=fresh();attempts=[];pending=null;blockedRaw=null;route='start';$('pain').value='no';$('returnAdvice').checked=false;$('pressing').value='no';$('setupName').value='';}
 function start(height='Wall'){ $('height').value=height;beginCheck({preventDefault(){}}); }
 function check(n,result){$('checkReps').value=String(n);$('checkResult').value=result;finishCheck();}
 test('two-rep starting dose and valid backup',()=>{reset();start();check(2,'manageable');acceptCheck();return state.plan.targets.join()==='2,2'&&state.draft.prefill[0]===2&&validState(state)&&route==='workout'});
 test('standard starting dose',()=>{reset();start();check(5,'manageable');acceptCheck();return state.plan.targets.join()==='5,5,5'&&validState(state)});
 test('existing pressing uses two sets',()=>{reset();start();check(5,'manageable');$('pressing').value='yes';acceptCheck();return state.plan.targets.join()==='5,5'&&validState(state)});
 test('one hard floor rep needs explicit confirmation',()=>{reset();start('Floor');check(1,'hard');if(state.plan.milestone)return false;saveExistingFloor();return state.plan.milestone&&state.plan.floorTargets.join()==='1,0,0'&&validState(state)});
 test('recorded check cannot be counted again after resume',()=>{reset();start();check(2,'manageable');resumeCheck();finishCheck();return checksToday()===1&&state.checkHistory.length===1&&validState(state)});
 test('three checks persist even after endCalibration',()=>{reset();for(let i=0;i<3;i++){start();check(0,'hard');}endCalibration();start();return checksToday()===3&&state.checkHistory.length===3&&state.plan.recheck&&route==='progress'&&validState(state)});
 test('blank repetitions do not block a pain pause',()=>{reset();start();check('','pain');return state.plan.paused&&state.unfinishedCheck.reps===''&&validState(state)});
 test('pain pause needs advice before returning',()=>{reset();start();check('','pain');start();if(!state.plan.paused)return false;$('returnAdvice').checked=true;start();if(!state.plan.paused)return false;acknowledgePain();if(!state.plan.paused||state.safetyAcknowledged!==true)return false;start();return !state.plan.paused&&state.plan.recheck&&validState(state)});
 test('confirmation explains consequences and does not unlock',()=>{reset();start();check('','pain');const copy=painConfirmation();if(!copy.includes('previous achievements')||!copy.includes('healthcare professional')||!copy.includes('keep practice paused'))return false;acknowledgePain();const stored=JSON.parse(localStorage.getItem('bfit-first-pushup-v1'));return stored.plan.paused&&stored.safetyAcknowledged===true&&validState(stored)});
 test('record existing achievement without a starting profile',()=>{reset();confirmMilestone();return state.plan.milestone&&state.profile===null&&state.plan.recheck&&validState(state)});
 test('external broad concern blocks new check and achievement',()=>{reset();sharedLedger.report('first-5k','broad');start();confirmMilestone();return !state.plan.milestone&&!pending&&state.plan.recheck});
 test('uncertainty persists a broad hold and cannot return today',()=>{reset();$('pain').value='unsure';beginCheck({preventDefault(){}});if(!sharedLedger.inspect('first-5k').blocked)return false;acknowledgePain();$('pain').value='no';$('returnAdvice').checked=true;start();return state.plan.paused&&sharedLedger.inspect('first-5k').blocked});
 `;
 new Function('document','localStorage','window','results',scripts[0]+'\n'+controller+'\n'+cases)(document,localStorage,win,results);
 return results;
}
if(require.main===module){const res=run(fs.readFileSync(path.join(__dirname,'first-push-up/index.html'),'utf8'));console.log(JSON.stringify(res,null,2));if(res.some(x=>!x.pass))process.exitCode=1;}
module.exports=run;
