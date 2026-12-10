// Pure read-only typed-cell adapter. No provider access, credentials, or writes.
function adapter(){
 const base=Date.UTC(1899,11,30),day=86400000;
 function serial(n){if(!Number.isSafeInteger(n)||n<1||n>2958465)throw Error("invalid date serial");return new Date(base+n*day).toISOString().slice(0,10);}
 function val(c={},rule=null){
  const u=c.userEnteredValue,e=c.effectiveValue,format=c.effectiveFormat?.numberFormat?.type;
  if(e?.errorValue)throw Error("source formula error");
  if(!u&&!e)return null;
  if(!u||!e)throw Error("unresolved cell");
  if(u.formulaValue!==undefined){if(!rule||!rule(u.formulaValue,e.numberValue))throw Error("unreviewed or inconsistent formula");}
  else if(JSON.stringify(u)!==JSON.stringify(e))throw Error("unverified literal");
  if(Object.hasOwn(e,"stringValue")){if(typeof e.stringValue!=="string"||e.stringValue.length>4096)throw Error("invalid text");return e.stringValue||null;}
  if(Object.hasOwn(e,"numberValue")){if(!Number.isFinite(e.numberValue))throw Error("invalid number");return format==="DATE"?serial(e.numberValue):format==="PERCENT"?`${Number((e.numberValue*100).toPrecision(15))}%`:e.numberValue;}
  throw Error("unsupported cell type");
 }
 function normalize({start,calendar,training,metadata}){
  try{
   if(!metadata||metadata.locale!=="en_US"||metadata.timeZone!=="America/New_York")throw Error("unreviewed locale/timezone");
   const startCell=start?.[0]?.[0],startNum=startCell?.effectiveValue?.numberValue;
   if(startCell?.effectiveFormat?.numberFormat?.type!=="DATE"||val(startCell)!==serial(startNum))throw Error("invalid block start");
   const endCell=start?.[1]?.[0];const endNum=endCell?.effectiveValue?.numberValue;
   if(endCell?.effectiveFormat?.numberFormat?.type!=="DATE"||val(endCell,(f,n)=>/^=B3\+\d+$/.test(f)&&n===startNum+Number(f.slice(4)))!==serial(endNum)||endNum<startNum)throw Error("invalid block end");
   function table(raw,width){
    if(!Array.isArray(raw)||raw.length<1||raw.length>1000)throw Error("invalid range");
    return raw.map((cells,i)=>{
     if(!Array.isArray(cells)||cells.length>width)throw Error("invalid row width");
     if(i===0)return Array.from({length:width},(_,j)=>val(cells[j]));
     const d=cells[0]?.effectiveValue?.numberValue;
     const rr=i+1;
     return Array.from({length:width},(_,j)=>{
      let rule=null;
      if(j===0)rule=(f,n)=>/^=Start!\$B\$3\+\d+$/.test(f)&&n===startNum+Number(f.split("+")[1])&&n>=startNum&&n<=endNum;
      if(j===1)rule=(f,n)=>f===`=INT((A${rr}-Start!$B$3)/7)+1`&&Number.isSafeInteger(d)&&n===Math.floor((d-startNum)/7)+1;
      const v=val(cells[j],rule);
      if(j===0&&v!==null&&(cells[j]?.effectiveFormat?.numberFormat?.type!=="DATE"||!Number.isSafeInteger(d)||d<startNum||d>endNum))throw Error("unreviewed date");
      if(j===1&&v!==null&&(!Number.isSafeInteger(d)||v!==Math.floor((d-startNum)/7)+1))throw Error("week mismatch");
      return v;
     });
    }).filter((r,i)=>i===0||r.some(v=>v!==null));
   }
   return {status:"candidate",calendar:table(calendar,13),training:table(training,25),start:serial(startNum),end:serial(endNum),writeAuthorized:false};
  }catch(e){return {status:"review",reason:e.message,writeAuthorized:false};}
 }
 return {serial,normalize};
}
export const {serial,normalize}=adapter();
function tests(c){
 const n=(numberValue,type)=>({userEnteredValue:{numberValue},effectiveValue:{numberValue},effectiveFormat:{numberFormat:{type}}});
 const f=(formulaValue,numberValue,type)=>({...n(numberValue,type),userEnteredValue:{formulaValue}});
 const t=stringValue=>({userEnteredValue:{stringValue},effectiveValue:{stringValue}});
 const start=[[n(46363,"DATE")],[f("=B3+27",46390,"DATE")]];
 const row=[f("=Start!$B$3+0",46363,"DATE"),f("=INT((A2-Start!$B$3)/7)+1",1),t("W01-D01")];
 const x={start,calendar:[[t("Date")],row,[]],training:[[t("Date")],row],metadata:{locale:"en_US",timeZone:"America/New_York"}};
 let count=0;const ok=v=>{if(!v)throw Error("test "+count);count++;};
 ok(c.serial(46363)==="2026-12-07");ok(c.serial(46390)==="2027-01-03");
 const p=c.normalize(x);ok(p.status==="candidate"&&p.calendar.length===2&&!p.writeAuthorized);ok(p.calendar[1][0]==="2026-12-07"&&p.calendar[1][1]===1);
 ok(c.normalize({...x,metadata:{...x.metadata,locale:"en_GB"}}).status==="review");
 ok(c.normalize({...x,calendar:[x.calendar[0],[f("=TODAY()",46363,"DATE"),...row.slice(1)]]}).status==="review");
 ok(c.normalize({...x,calendar:[x.calendar[0],[f("=Start!$B$3+1",46363,"DATE"),...row.slice(1)]]}).status==="review");
 ok(c.normalize({...x,calendar:[x.calendar[0],[row[0],f("=INT((A2-Start!$B$3)/7)+1",2),row[2]]]}).status==="review");
 ok(c.normalize({...x,calendar:[x.calendar[0],[...row,f("=1+1",2)]]}).status==="review");
 ok(c.normalize({...x,calendar:[x.calendar[0],[{...row[0],effectiveValue:{errorValue:{type:"REF"}}},...row.slice(1)]]}).status==="review");
 ok(c.normalize({...x,calendar:[x.calendar[0],[n(46363.5,"DATE"),...row.slice(1)]]}).status==="review");
 ok(c.normalize({...x,calendar:[x.calendar[0],[n(46391,"DATE"),n(5),row[2]]]}).status==="review");
 ok(c.normalize({...x,calendar:[x.calendar[0],[...row,n(0)]]}).calendar[1][3]===0);
 ok(c.normalize({...x,calendar:[x.calendar[0],[...row,n(0.7,"PERCENT")]]}).calendar[1][3]==="70%");
 ok(c.normalize({...x,calendar:[x.calendar[0],[...row,n(0.95,"PERCENT")]]}).calendar[1][3]==="95%");
 return count;
}
export const runSyntheticTests=()=>tests({serial,normalize});
