// Logged-food history, not a measure of total intake or adherence.
import {normalize,day} from './diary-core.mjs';
const checkDate=x=>{
 if(typeof x!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(x)||x<"1900-01-01"||x>"9999-12-31")throw Error("invalid-date");
 const d=new Date(x+"T00:00:00Z");
 if(!Number.isFinite(+d)||d.toISOString().slice(0,10)!==x)throw Error("invalid-date");return +d;
};
export function history(raw,end,today,days=7){
 const last=checkDate(end),now=checkDate(today);
 if(last>now||!Number.isInteger(days)||days<1||days>31)throw Error("invalid-range");
 const s=normalize(raw),rows=[];
 for(let i=days-1;i>=0;i--){
  const date=new Date(last-i*86400000).toISOString().slice(0,10);checkDate(date);
  const d=day(s,date),count=d.groups.reduce((n,g)=>n+g.entries.length,0);
  rows.push({date,entryCount:count,summary:s.showNumbers&&count?d.summary:null});
 }
 return {start:rows[0].date,end,daysWithEntries:rows.filter(r=>r.entryCount>0).length,rows};
}
