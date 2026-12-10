import * as bridge from "./spreadsheet-bridge.fixture.mjs";
import * as preview from "./sheet-preview.fixture.mjs";
import {runSyntheticTests} from "./multisession-day.fixture.mjs";
function checkSheetMulti(b,p){
 const grant={actor:"fixture-person",subject:"fixture-person",workbook:"fixture-book",connection:"fixture-link",active:true,scope:"plan-read",epoch:1};
 const start="2027-03-01",end="2027-03-28";
 const session=(id,name)=>[start,1,id,name,"acceleration","develop",30];
 const exercise=(sid,eid,name)=>[start,1,sid,eid,1,null,name,null,"acceleration","develop",4,10,10,"m","total",null,null,null,null,null];
 const read={subject:grant.subject,workbook:grant.workbook,connection:grant.connection,epoch:1,complete:true,schema:"fixture-wtwc-v1",generation:1,start,end,calendar:[b.cal,session("S1","Session 1 - Track"),session("S2","Session 2 - Track"),["2027-03-02",1,"S3"]],training:[b.plan,exercise("S1","E1","Hill sprint"),exercise("S2","E2","Sled sprint")]};
 const requestId="fixture-refresh";const candidate=p.stage({grant,first:read,second:read,requestId});const decision={actor:grant.actor,requestId,accepted:true};
 const baseline=p.approve({grant,candidate,first:read,second:read,decision});
 const view=p.views({grant,baseline,selectedDate:start});
 let n=0;const ok=x=>{if(!x)throw Error("sheet multisession "+n);n++;};
 ok(candidate.status==="candidate"&&candidate.rows.length===4);
 ok(baseline.status==="fixture-approved-preview");
 ok(view.today.sessions.length===2&&view.today.sessions[0].id!==view.today.sessions[1].id);
 ok(view.today.sessions.every(s=>s.exercises.length===1));
 ok(view.today.sessions[0].exercises[0].id==="E1"&&view.today.sessions[1].exercises[0].id==="E2");
 ok(view.weekly[0].scheduledEntries===2&&view.weekly[0].prescribedExercises===2);
 ok(view.weekly[0].completionRate===null&&view.weekly[0].actualMinutes===null);
 ok(!view.trainingAuthorized&&!view.writeAuthorized);
 ok(p.views({grant,baseline,selectedDate:"2027-03-02"}).today.status==="no-prescription");
 const duplicate={...read,training:[b.plan,exercise("S1","E1","Hill sprint"),exercise("S2","E1","Sled sprint")]};
 ok(p.stage({grant,first:duplicate,second:duplicate,requestId}).status==="review");
 const wrong={...read,calendar:[b.cal,session("S1","Track"),session("S1","Weights")]};
 ok(p.stage({grant,first:wrong,second:wrong,requestId}).status==="review");
 return n;
}
console.log(`${runSyntheticTests()} multisession and ${checkSheetMulti(bridge,preview)} sheet preview assertions passed`);
