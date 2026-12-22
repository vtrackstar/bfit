// Logged-food history, not a measure of total intake or adherence.
import {normalize} from './diary-core.mjs';
import {summarize} from './nutrition-core.mjs';
const checkDate=x=>{
 if(typeof x!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(x)||x<"1900-01-01"||x>"9999-12-31")throw Error("invalid-date");
 const d=new Date(x+"T00:00:00Z");
 if(!Number.isFinite(+d)||d.toISOString().slice(0,10)!==x)throw Error("invalid-date");return +d;
};
export function history(raw,end,today,days=7){
 const last=checkDate(end),now=checkDate(today);
 if(last>now||!Number.isInteger(days)||days<1||days>31)throw Error("invalid-range");
 const s=normalize(raw),rows=[],byDate=new Map(),confirmed=new Set(s.confirmedDays??[]);
 for(const entry of s.entries){let items=byDate.get(entry.date);if(!items){items=[];byDate.set(entry.date,items);}items.push(entry.item);}
 for(let i=days-1;i>=0;i--){
  const date=new Date(last-i*86400000).toISOString().slice(0,10);checkDate(date);
  const items=byDate.get(date)??[],count=items.length;
  rows.push({date,entryCount:count,confirmed:confirmed.has(date),summary:s.showNumbers&&count?summarize(items):null});
 }
 return {start:rows[0].date,end,daysWithEntries:rows.filter(r=>r.entryCount>0).length,rows};
}

 // Known values for logged foods do not establish complete daily intake.
export function periodOverview(report){
 const logged=report.rows.filter(r=>r.entryCount>0);
 const confirmed=logged.filter(r=>r.confirmed===true);
 const metricsFor=rows=>{const visible=rows.filter(r=>r.summary!==null);return visible.length?Object.fromEntries(Object.keys(visible[0].summary.nutrients).map(key=>{
  const known=visible.filter(r=>r.summary.nutrients[key].total!==null);
  const days=known.length;
  return [key,{days,average:days?known.reduce((sum,r)=>sum+r.summary.nutrients[key].total,0)/days:null}];
 })):null;};
 return {days:report.rows.length,loggedDays:logged.length,confirmedDays:confirmed.length,entryCount:logged.reduce((sum,r)=>sum+r.entryCount,0),metrics:metricsFor(logged),confirmedMetrics:metricsFor(confirmed)};
}
