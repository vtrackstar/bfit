import * as adapter from "./sheet-cell-adapter.fixture.mjs";
import * as bridge from "./spreadsheet-bridge.fixture.mjs";
function checkPipeline(a,b){
 const n=(numberValue,type)=>({userEnteredValue:{numberValue},effectiveValue:{numberValue},effectiveFormat:{numberFormat:{type}}});
 const f=(formulaValue,numberValue,type)=>({...n(numberValue,type),userEnteredValue:{formulaValue}});
 const t=stringValue=>({userEnteredValue:{stringValue},effectiveValue:{stringValue}});
 const blank={};const s=47000;
 const baseRow=(i,day,id)=>[f(`=Start!$B$3+${day}`,s+day,"DATE"),f(`=INT((A${i}-Start!$B$3)/7)+1`,1),t(id)];
 const session=[...baseRow(2,0,"S1"),t("Track and strength"),t("acceleration"),t("develop"),n(40)];
 const emptySession=baseRow(3,1,"S2");
 const exercise=(i,id,order,name,intensity,unit,dose)=>[...baseRow(i,0,"S1"),t(id),n(order),blank,t(name),blank,t("develop"),t("develop"),n(3),n(dose),n(dose),t(unit),t("total"),blank,intensity,blank,n(90)];
 const input={metadata:{locale:"en_US",timeZone:"America/New_York"},start:[[n(s,"DATE")],[f("=B3+27",s+27,"DATE")]],calendar:[b.cal.map(t),session,emptySession],training:[b.plan.map(t),exercise(2,"E1",1,"Hill sprint",blank,"m",10),exercise(3,"E2",2,"Isometric hold",n(.95,"PERCENT"),"s",5)]};
 const scope={subject:"fixture-person",workbook:"fixture-workbook"};
 const project=x=>{const raw=a.normalize(x);if(raw.status!=="candidate")return raw;return b.preview({...scope,complete:true,calendar:raw.calendar,training:raw.training},scope);};
 const p=project(input);let k=0;const ok=v=>{if(!v)throw Error("pipeline "+k);k++;};
 ok(p.status==="candidate"&&p.rows.length===3);
 ok(p.rows.find(x=>x.id==="E1").fields[6]==="Hill sprint");
 ok(p.rows.find(x=>x.id==="E2").fields[16]==="95%");
 ok(p.warnings.length===1&&p.warnings[0].id==="E2");
 ok(!p.writeAuthorized);
 const actual=input.training[1].slice();actual[20]=n(3);actual[21]=t("10m");
 const modified=project({...input,training:[input.training[0],actual,input.training[2]]});
 ok(JSON.stringify(modified.rows)===JSON.stringify(p.rows)&&modified.warnings.length===2);
 const broken=session.slice();broken[0]=f("=TODAY()",s,"DATE");
 ok(project({...input,calendar:[input.calendar[0],broken]}).status==="review");
 ok(project({...input,training:[input.training[0],input.training[1],input.training[1]]}).status==="review");
 return k;
}
console.log(`${adapter.runSyntheticTests()} adapter and ${checkPipeline(adapter,bridge)} pipeline assertions passed`);
