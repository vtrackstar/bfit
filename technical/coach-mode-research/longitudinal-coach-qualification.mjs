import assert from 'node:assert/strict';import {mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';
import {openLivePracticeStore} from './live-practice-store.mjs';import {practiceHeatPreview} from './practice-heat-preview.mjs';import {fieldAttemptPreview} from './field-attempt-preview.mjs';import {practiceQueuePreview} from './practice-queue-preview.mjs';import {livePracticeSession} from './live-practice-session.mjs';import {recordAndNext} from './record-and-next-preview.mjs';import {practiceFlow} from './practice-flow-preview.mjs';import {teamPracticeOverview} from './team-practice-overview.mjs';import {practiceReviewDraft} from './practice-review-draft.mjs';import {practiceReport} from './practice-report-preview.mjs';
import {tenant,session,date,a,b,head,assistant,definition,hc,ac,hf,team} from './team-demo-fixture.mjs';
const deps={practiceHeatPreview,fieldAttemptPreview,practiceQueuePreview,livePracticeSession,recordAndNext,practiceFlow,teamPracticeOverview,practiceReviewDraft,practiceReport};
const dir=mkdtempSync(join(tmpdir(),'bfit-analytics-')),path=join(dir,'db.sqlite');let s=openLivePracticeStore(path,deps),n=0;
const check=(name,fn)=>{fn();n++;console.log('PASS '+name);};
function setup(i,mark,mass=12,finish=42000,seal=true){
 const sid='fixture-analytics-'+i,day='2027-02-0'+i,d=structuredClone(definition);d.id=sid;d.date=day;
 for(const st of d.streams){st.definition.session=sid;if(st.kind==='field')st.definition.slots[0].implement.mass=mass;}
 const plan={...team.plan,session:sid,date:day},h={...hc,asOf:day},flow={...hf,session:sid,asOf:day},t={...team,plan,contexts:[flow]};
 s.seed(d,[h,{...ac,asOf:day}],t);
 let rev=0;
 for(const g of plan.groups)for(const block of g.blocks){
  s.submitPhase(tenant,sid,head,{id:'fixture-phase-'+rev,base:rev++,group:g.id,block:block.id,action:'start'});
  if(block.id==='fixture-t-skill'&&mark!==null)s.submit(tenant,sid,head,{id:'fixture-mark-request',stream:'fixture-field',streamBase:0,events:[{id:'fixture-mark',slot:d.streams[0].definition.slots[0].id,previous:null,state:'valid',value:mark,source:'coach-reported',method:'manual',note:''}]});
  if(block.id==='fixture-r-track'&&finish!==null)s.submit(tenant,sid,head,{id:'fixture-run-request',stream:'fixture-heat',streamBase:0,events:[{id:'fixture-clock-start',kind:'start',epoch:'fixture-clock',tick:0,trial:null},{id:'fixture-cap',kind:'capture',epoch:'fixture-clock',tick:finish,checkpoint:'fixture-finish'},{id:'fixture-assign',kind:'attribute',capture:'fixture-cap',previous:'fixture-cap',trial:'fixture-trial'},{id:'fixture-close',kind:'close'}]});
  s.submitPhase(tenant,sid,head,{id:'fixture-phase-'+rev,base:rev++,group:g.id,block:block.id,action:'finish'});
 }
 for(const block of plan.shared)for(const action of ['start','finish'])s.submitPhase(tenant,sid,head,{id:'fixture-phase-'+rev,base:rev++,group:'shared',block:block.id,action});
 const grant={tenant,session:sid,actor:head,active:true,from:day,through:null,athletes:[a,b],streams:['fixture-field','fixture-heat'],attendance:true};
 if(seal){const v=s.reviewPreview(tenant,sid,head);s.sealReview(tenant,sid,head,{id:'fixture-approval',practiceRevision:v.practiceRevision,flowRevision:v.flowRevision,acknowledgeUnresolved:true});s.setExportGrant(tenant,sid,head,grant);}
 return {sid,h,grant};
}
try{
 const x=setup(1,12.4),y=setup(2,12.8,12,41000),z=setup(3,15,16,40000),missing=setup(4,null,12,null),open=setup(5,20,12,39000,false);
 const sessions=[x.sid,y.sid,z.sid,missing.sid],report=(athlete=a,list=sessions)=>s.coachPerformance(tenant,head,{athlete,sessions:list});
 check('inbox aggregates only authorized practices and shows pending review',()=>{const q=s.coachInboxOverview(tenant,head);assert.equal(q.practices.length,5);assert(q.practices.find(p=>p.session===open.sid).items.some(i=>i.type==='review'));assert.deepEqual(s.coachInboxOverview(tenant,assistant).practices,[]);assert(!JSON.stringify(q).includes('fixture-mark'));});
 check('catalog lists only approved exportable practices',()=>{assert.equal(s.analyticsCatalog(tenant,head).length,4);assert.deepEqual(s.analyticsCatalog(tenant,assistant),[]);assert.throws(()=>report(a,[open.sid]));});
 check('comparable field series split implement and exclude missing results',()=>{const q=report(),g=q.series.find(g=>g.implement.mass===12);assert.equal(q.series.length,2);assert.equal(q.excludedRecords,1);assert.deepEqual(g.points.map(p=>p.best),[12.4,12.8]);assert.equal(g.measurements,2);assert(Math.abs(g.change-.4)<1e-9);assert.equal(q.series.find(g=>g.implement.mass===16).change,null);});
 check('timed series shows lower is better without inventing missing results',()=>{const q=report(b),g=q.series[0];assert.equal(q.excludedRecords,1);assert.equal(g.lowerIsBetter,true);assert.deepEqual(g.points.map(p=>p.best),[42000,41000,40000]);assert.equal(g.change,-2000);assert.equal(g.best,40000);});
 check('selected scope revocation fails closed and removes catalog row',()=>{s.setExportGrant(tenant,y.sid,head,{...y.grant,active:false});assert.throws(()=>report());assert.equal(s.analyticsCatalog(tenant,head).length,3);s.setExportGrant(tenant,y.sid,head,{...y.grant,athletes:[b]});assert.throws(()=>report());assert.equal(report(b).series[0].measurements,3);s.setExportGrant(tenant,y.sid,head,y.grant);});
 check('reopen and current head revocation preserve scope',()=>{s.close();s=openLivePracticeStore(path,deps);assert.equal(report().series.length,2);s.replaceContext(tenant,x.sid,head,{...x.h,active:false});assert.equal(s.coachInboxOverview(tenant,head).practices.length,4);assert.throws(()=>report());assert.throws(()=>s.coachPerformance(tenant,assistant,{athlete:a,sessions:[y.sid]}));});
 console.log(n+'/'+n+' longitudinal coaching integration checks passed');
}finally{s.close();rmSync(dir,{recursive:true,force:true});}
