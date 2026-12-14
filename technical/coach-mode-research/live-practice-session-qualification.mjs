import {livePracticeSessionTests} from './live-practice-session.mjs';
const results=livePracticeSessionTests();
for(const result of results)console.log((result.pass?'PASS ':'FAIL ')+result.name+(result.error?' — '+result.error:''));
const failures=results.filter(result=>!result.pass);
console.log('BFIT_LIVE_PRACTICE_SESSION_QUALIFICATION '+results.filter(result=>result.pass).length+'/'+results.length);
if(failures.length)throw new Error(failures.length+' live-practice-session qualification checks failed');
