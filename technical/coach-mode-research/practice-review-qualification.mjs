import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openLivePracticeStore} from './live-practice-store.mjs';
import {practiceHeatPreview} from './practice-heat-preview.mjs';
import {fieldAttemptPreview} from './field-attempt-preview.mjs';
import {practiceQueuePreview} from './practice-queue-preview.mjs';
import {livePracticeSession} from './live-practice-session.mjs';
import {recordAndNext} from './record-and-next-preview.mjs';
import {practiceFlow} from './practice-flow-preview.mjs';
import {teamPracticeOverview} from './team-practice-overview.mjs';
import {practiceReviewDraft} from './practice-review-draft.mjs';
import {practiceReport} from './practice-report-preview.mjs';
import {tenant,session,date,a,b,head,assistant,slot,definition,hc,ac,hf,team} from './team-demo-fixture.mjs';
const deps={practiceHeatPreview,fieldAttemptPreview,practiceQueuePreview,livePracticeSession,recordAndNext,practiceFlow,teamPracticeOverview,practiceReviewDraft,practiceReport};
const dir=mkdtempSync(join(tmpdir(),'bfit-review-')),path=join(dir,'team.sqlite');let s=openLivePracticeStore(path,deps),n=0;
const check=(name,fn)=>{fn();n++;console.log('PASS '+name);};
const preview=()=>s.reviewPreview(tenant,session,head),correct=(e,f=null)=>s.reviewCorrect(tenant,session,head,e,f),seal=(x,f=null)=>s.sealReview(tenant,session,head,x,f);
const all={athletes:null,streams:null,attendance:true};
const grant={tenant,session,actor:head,active:true,from:date,through:null,athletes:[a,b],streams:['fixture-field','fixture-heat'],attendance:true};
const report=(selection=all)=>s.reviewedReport(tenant,session,head,selection);
const phase=(group,block,action,base)=>s.submitPhase(tenant,session,head,{id:'fixture-phase-'+base,base,group,block,action});
const mark={id:'fixture-mark',slot:slot.id,previous:null,state:'valid',value:12.4,source:'coach-reported',method:'manual',note:'private'};
const edit={id:'fixture-correct',base:1,stream:'fixture-field',reason:'Tape reading confirmed',events:[{...mark,id:'fixture-corrected',previous:mark.id,value:12.7}]};
try{
 s.seed(definition,[hc,ac],team);
 check('review and export held before end',()=>{assert.throws(preview);assert.throws(report);});
 let rev=0;for(const g of team.plan.groups)for(const block of g.blocks){phase(g.id,block.id,'start',rev++);if(block.id==='fixture-t-skill')s.submit(tenant,session,head,{id:'fixture-field-request',stream:'fixture-field',streamBase:0,events:[mark]});phase(g.id,block.id,'finish',rev++);}
 for(const block of team.plan.shared){phase('shared',block.id,'start',rev++);phase('shared',block.id,'finish',rev++);}
 check('review preserves missing records and unknown attendance',()=>{const v=preview();assert.equal(v.summary.unresolved,3);assert.equal(v.athletes[0].records[0].recordType,'field');assert.equal(v.athletes[0].records[0].kind,'throw');assert.equal(v.athletes[1].records[0].recordType,'heat');assert.equal(v.athletes[0].records[0].value,12.4);assert.equal(v.athletes[1].records[0].finishMilliseconds,null);assert.equal(v.sealed,false);});
 check('assistant cannot access or edit head review',()=>{assert.throws(()=>s.reviewPreview(tenant,session,assistant));assert.throws(()=>s.reviewCorrect(tenant,session,assistant,edit));});
 check('ordinary late correction and reserved namespace denied',()=>{assert.throws(()=>s.submit(tenant,session,head,{id:'fixture-late',stream:'fixture-field',streamBase:1,events:edit.events}));assert.throws(()=>s.submit(tenant,session,head,{id:'fixture-review-fake',stream:'attendance',streamBase:0,events:[{id:'fixture-present',athlete:a,previous:null,state:'present'}]}));});
 check('correction rollback then explicit correction',()=>{assert.throws(()=>correct(edit,'rollback'));assert.equal(preview().athletes[0].records[0].value,12.4);correct(edit);assert.equal(preview().athletes[0].records[0].value,12.7);assert.equal(correct(edit).retry,true);assert.throws(()=>correct({...edit,reason:'changed'}));});
 check('explicit missing attendance correction',()=>{correct({id:'fixture-attendance-review',base:2,stream:'attendance',reason:'Attendance confirmed',events:[{id:'fixture-present',athlete:a,previous:null,state:'present'}]});assert.equal(preview().summary.unresolved,2);});
 const approval={id:'fixture-approval',practiceRevision:3,flowRevision:rev,acknowledgeUnresolved:true};
 check('stale or unacknowledged approval denied',()=>{assert.throws(()=>seal({...approval,practiceRevision:2}));assert.throws(()=>seal({...approval,acknowledgeUnresolved:false}));assert.throws(()=>seal(approval,'rollback'));assert.equal(preview().sealed,false);});
 check('seal freezes reviewed snapshot but not publication',()=>{const r=seal(approval);assert.equal(r.historyPublished,false);assert.equal(preview().sealed,true);assert.equal(seal(approval).retry,true);assert.throws(()=>correct({...edit,id:'fixture-new-edit',base:3,events:[{...edit.events[0],id:'fixture-new-mark',previous:'fixture-corrected',value:12.8}]}));assert.throws(()=>s.submit(tenant,session,head,{id:'fixture-late-attendance',stream:'attendance',streamBase:1,events:[{id:'fixture-b-present',athlete:b,previous:null,state:'present'}]}));});
 check('individual history draft preserves lineage and no other athlete',()=>{const h=s.historyDraft(tenant,session,head,a);assert.equal(h.athlete.records[0].head,'fixture-corrected');assert.equal(h.historyPublished,false);assert(!JSON.stringify(h).includes('private'));assert(!JSON.stringify(h).includes('"'+b+'"'));assert.throws(()=>s.historyDraft(tenant,session,assistant,a));});
 check('report requires separate grant',()=>assert.throws(report));
 check('reviewed report agrees with history and missing data',()=>{s.setExportGrant(tenant,session,head,grant);const r=report();assert.equal(r.reviewed,true);assert.equal(r.practiceRevision,3);assert.equal(r.comparable[0].best,12.7);assert.equal(r.counts.attendance.unknown,1);assert.equal(r.rows.find(x=>x.record_type==='timed_trial').value,null);});
 check('filtered export and revocation',()=>{const r=report({athletes:[a],streams:['fixture-field'],attendance:false});assert.equal(r.rows.length,1);assert(!r.csv.includes(b));s.setExportGrant(tenant,session,head,{...grant,active:false});assert.throws(report);});
 check('reopen retains reviewed snapshot, correction and export scope',()=>{s.close();s=openLivePracticeStore(path,deps);assert.equal(preview().sealed,true);assert.equal(s.historyDraft(tenant,session,head,a).athlete.records[0].value,12.7);assert.throws(report);s.setExportGrant(tenant,session,head,grant);assert.equal(report().comparable[0].best,12.7);});
 check('preset stores filters only, exact retries and current authorization',()=>{const req={id:'fixture-report-preset',label:'Field marks',selection:{athletes:[a],streams:['fixture-field'],attendance:false}};assert.equal(s.saveReportPreset(tenant,session,head,req).retry,false);assert.equal(s.saveReportPreset(tenant,session,head,req).retry,true);assert.throws(()=>s.saveReportPreset(tenant,session,head,{...req,label:'Changed'}));assert.deepEqual(s.listReportPresets(tenant,session,head),[{id:req.id,label:req.label}]);assert.deepEqual(s.useReportPreset(tenant,session,head,req.id).report,report(req.selection));assert.throws(()=>s.useReportPreset(tenant,session,assistant,req.id));s.close();s=openLivePracticeStore(path,deps);assert.deepEqual(s.useReportPreset(tenant,session,head,req.id).selection,req.selection);s.setExportGrant(tenant,session,head,{...grant,athletes:[b]});assert.deepEqual(s.listReportPresets(tenant,session,head),[]);assert.throws(()=>s.useReportPreset(tenant,session,head,req.id));assert.throws(()=>s.saveReportPreset(tenant,session,head,req));s.setExportGrant(tenant,session,head,grant);assert.equal(s.useReportPreset(tenant,session,head,req.id).report.rows.length,1);});
 check('revoked current review grant denies history and export',()=>{s.replaceContext(tenant,session,head,{...hc,active:false});assert.throws(report);assert.throws(()=>s.historyDraft(tenant,session,head,a));});
 console.log(n+'/'+n+' reviewed history and export integration checks passed');
}finally{s.close();rmSync(dir,{recursive:true,force:true});}
