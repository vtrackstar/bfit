// Pure compare-and-swap envelope; persistence adapter must execute in one transaction.
import {validateComplexDrafts,draftTransition,draftsAfterAppend} from './complex-offline-drafts.fixture.mjs';
import {prepareComplexPackage,complexTransition} from './complex-offline-recording.fixture.mjs';
const copy=x=>JSON.parse(JSON.stringify(x));
const time=x=>Number.isSafeInteger(x)&&x>=0;
export function complexEnvelopeTransition(scope,current,action){
 const e=current??{format:1,revision:0,package:null,dayPaused:false,clockHeld:false,lastObservedAt:null};
 if(e.format!==1||!Number.isSafeInteger(e.revision)||e.revision<0||!Object.hasOwn(e,'package')||
 typeof e.dayPaused!=='boolean'||typeof e.clockHeld!=='boolean'||!(e.lastObservedAt===null||time(e.lastObservedAt))||
 (e.package===null&&(e.dayPaused||e.clockHeld||e.lastObservedAt!==null)))throw Error('invalid envelope');
 if(e.package!==null){
  complexTransition(scope,e.package,{type:'read'});
  if(!time(e.lastObservedAt)||e.lastObservedAt<e.package.lastCaptureAt)throw Error('clock watermark');
 }
 let drafts=validateComplexDrafts(e.package,e.drafts??[]);
 if(action.type==='read')return {...copy(e),drafts};
 if(action.expectedRevision!==e.revision||!Number.isSafeInteger(e.revision+1))throw Error('stale revision');
 let p=e.package,dayPaused=e.dayPaused,clockHeld=e.clockHeld,lastObservedAt=e.lastObservedAt;
 if(action.type==='prepare'){
  if(p!==null)throw Error('pending package');
  p=prepareComplexPackage({...action,scope});lastObservedAt=action.now;
 }else{
  if(p===null||action.packageId!==p.packageId)throw Error('no matching package');
  if(action.type==='save-draft'||action.type==='discard-draft'){
   if(p.sealed)throw Error('sealed');
   if(action.type==='save-draft'&&(dayPaused||clockHeld||lastObservedAt>p.downloadedAt+86400000||p.paused.includes(action.draft?.sessionId)))throw Error('draft capture held');
   drafts=draftTransition(p,drafts,action);
  }else if(action.type==='observe-clock'){
   if(!time(action.now))throw Error('clock');
   if(action.now<lastObservedAt)clockHeld=true;
   else lastObservedAt=action.now;
  }else if(action.type==='pause-day'){
   if(p.sealed)throw Error('sealed');dayPaused=true;
  }else if(action.type==='resume-day'){
   if(p.sealed||!dayPaused||clockHeld||lastObservedAt>p.downloadedAt+86400000||action.confirmed!==true)throw Error('review day safety pause');dayPaused=false;
  }else if(action.type==='review-clock'){
   if(p.sealed||!clockHeld||action.confirmed!==true||!time(action.now)||action.now<lastObservedAt||action.now>p.downloadedAt+86400000)throw Error('clock review denied');
   clockHeld=false;lastObservedAt=action.now;
  }else{
   if(action.type==='append'){
    if(!time(action.now)||action.now<lastObservedAt||clockHeld)throw Error('capture clock held');
    if(dayPaused&&(action.kind==='start'||action.kind==='record'&&action.fields?.status!=='skipped'))throw Error('day safety paused');
    lastObservedAt=action.now;
    drafts=draftsAfterAppend(drafts,action);
   }
   if(['seal','discard-empty','clear'].includes(action.type)&&drafts.length)throw Error('review unfinished entries first');
   if(action.type==='resume'&&(dayPaused||clockHeld||lastObservedAt>p.downloadedAt+86400000))throw Error('day or clock held');
   p=complexTransition(scope,p,action);
  }
 }
 if(p===null){dayPaused=false;clockHeld=false;lastObservedAt=null;}
 return {format:1,revision:e.revision+1,package:p,dayPaused,clockHeld,lastObservedAt,drafts:validateComplexDrafts(p,drafts)};
}
