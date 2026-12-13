// Research only: compare explicitly decoded literal/cached week starts against a narrow exact +7 source pattern; never evaluate formulas, authenticate source or approve dates.
function proposeWeekDates(input){
 const hold=reason=>({status:"HOLD",reason,authority:"none",proposals:[]});
 const exact=(x,k)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(y=>Object.hasOwn(x,y));
 const date=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x&&new Date(x).getUTCDay()===1;
 if(!exact(input,["column","rows","visibilityComplete","dateDecodingReviewed"])||typeof input.column!=="string"||!/^[A-Z]{1,3}$/.test(input.column)||[...input.column].reduce((a,b)=>a*26+b.charCodeAt(0)-64,0)>16384||input.visibilityComplete!==true||input.dateDecodingReviewed!==true||!Array.isArray(input.rows)||!input.rows.length||input.rows.length>366)return hold("bounded visible decoded date source required");
 let prior=null;
 const proposals=[];
 for(const r of input.rows){
  if(!exact(r,["row","origin","date","formula","visible"])||!Number.isSafeInteger(r.row)||r.row<2||r.row>1048576||r.visible!==true||!date(r.date)||!["literal","formula-cache"].includes(r.origin))return hold("invalid date or visibility");
  if(prior&&(r.row!==prior.row+1||Date.parse(r.date)-Date.parse(prior.date)!==604800000))return hold("nonconsecutive week source requires explicit mapping");
  if(r.origin==="literal"){if(r.formula!==null)return hold("literal date has inconsistent origin");}
  else{
   if(!prior||typeof r.formula!=="string"||r.formula!==`=${input.column}${prior.row}+7`)return hold("unsupported or unanchored formula pattern");
  }
  proposals.push({row:r.row,monday:r.date,sourceAddress:input.column+r.row,origin:r.origin,reviewed:false});
  prior=r;
 }
 return {status:"REVIEW_REQUIRED",authority:"none",proposals,formulaExecution:false,assignmentAuthorized:false};
}
function weekDateTests(){
 const rows=[{row:2,origin:"literal",date:"2027-01-04",formula:null,visible:true},{row:3,origin:"formula-cache",date:"2027-01-11",formula:"=E2+7",visible:true},{row:4,origin:"formula-cache",date:"2027-01-18",formula:"=E3+7",visible:true}];
 const run=(rs=rows,extra={})=>proposeWeekDates({column:"E",rows:rs,visibilityComplete:true,dateDecodingReviewed:true,...extra});
 const tests=[
 ["anchored cache chain",()=>run().proposals.length===3&&run().status==="REVIEW_REQUIRED"],
 ["no automatic review",()=>run().proposals.every(x=>x.reviewed===false)&&!run().formulaExecution&&!run().assignmentAuthorized],
 ["no anchor",()=>run(rows.slice(1)).status==="HOLD"],
 ["missing cache",()=>run([rows[0],{...rows[1],date:null}]).status==="HOLD"],
 ["cache conflict",()=>run([rows[0],{...rows[1],date:"2027-01-18"}]).status==="HOLD"],
 ["external formula",()=>run([rows[0],{...rows[1],formula:"=[external.xlsx]Sheet1!A1+7"}]).status==="HOLD"],
 ["different formula",()=>run([rows[0],{...rows[1],formula:"=E2+14"}]).status==="HOLD"],
 ["hidden row",()=>run([rows[0],{...rows[1],visible:false}]).status==="HOLD"],
 ["unknown visibility",()=>run(rows,{visibilityComplete:false}).status==="HOLD"],
 ["undecoded dates",()=>run(rows,{dateDecodingReviewed:false}).status==="HOLD"],
 ["non Monday",()=>run([{...rows[0],date:"2027-01-05"}]).status==="HOLD"],
 ["gap in rows",()=>run([rows[0],{...rows[1],row:4}]).status==="HOLD"],
 ["invalid column",()=>run(rows,{column:"XFE"}).status==="HOLD"],
 ["second literal supported",()=>run([rows[0],{...rows[1],origin:"literal",formula:null}]).proposals.length===2],
 ["source provenance",()=>run().proposals[2].sourceAddress==="E4"&&run().proposals[2].origin==="formula-cache"],
 ["literal formula inconsistency",()=>run([{...rows[0],formula:"=TODAY()"}]).status==="HOLD"]
 ];return tests.map(([name,f])=>({name,pass:!!f()}));
}
export {proposeWeekDates,weekDateTests};
