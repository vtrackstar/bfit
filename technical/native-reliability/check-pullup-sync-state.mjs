import assert from "node:assert/strict";
import {pullInterruption} from "./pullup-sync-state.mjs";
const profile={method:"machine",setting:"70 lb assistance",name:"",mode:"solo",days:"2"},setup={method:"machine",setting:"70 lb assistance",mode:"solo",days:"2",pain:"no"};
const clean={profile,attempts:[{profile,reps:3,effort:"steady",pain:"no"}],drafts:{setup},history:[{}],paused:false,firstSet:null,pending:null};
assert.equal(pullInterruption(clean),false);
assert.equal(pullInterruption({...clean,drafts:{}}),false);
for(const state of [{...clean,firstSet:{reps:3}},{...clean,pending:profile},{...clean,paused:true},{...clean,appCheckRetry:true},{...clean,recovery:{done:false}},{...clean,attempts:[]},{...clean,drafts:{setup:{...setup,setting:"90 lb assistance"}}},{...clean,drafts:{setup:{...setup,pain:"unsure"}}},{...clean,drafts:{setup,workout:{r1:"2"}}},{...clean,drafts:{setup,check:{reps:"3"}}},{...clean,drafts:{setup,certificate:{name:"Example"}}},{...clean,drafts:{setup:{...setup,unknown:"value"}}}])assert.equal(pullInterruption(state),true);
console.log(JSON.stringify({checks:14,scope:"confirmed setup versus unresolved Pull-Up drafts",releaseAdmission:false}));
