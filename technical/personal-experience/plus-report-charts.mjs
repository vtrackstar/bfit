// Descriptive chart data for the comprehensive review. Build strength
// histories directly from the validated projection BEFORE dropping source
// identity; never reconstruct a series from exercise display labels.
// Chart dates use real local civil days, not observation indexes.
import {validCivilDay} from "./welcome-activity.mjs";
const day=s=>validCivilDay(s)?Date.parse(s+"T00:00:00Z"):NaN;
const finite=v=>typeof v==="number"&&Number.isFinite(v)&&v>=0;
const label=v=>typeof v==="string"&&v.length>0&&v.length<=240;
const count=v=>Number.isSafeInteger(v)&&v>=0;
const MAX_SERIES=12,MAX_SOURCE=10000;
const clean=v=>Math.round(v*10000)/10000;
function timeSeries(points,start,end){
 if(!Array.isArray(points)||points.length>MAX_SOURCE)return null;
 const dates=new Set(),out=[];
 for(const p of points){
  const time=day(p?.date);
  if(!Number.isFinite(time)||time<day(start)||time>day(end)||!finite(p.load)||dates.has(p.date))return null;
  dates.add(p.date);out.push({date:p.date,value:clean(p.load)});
 }
 out.sort((a,b)=>a.date.localeCompare(b.date));
 return out.length>=2?out:null;
}
export function buildHistoricalCharts(current,tables){
 const result=[],start=current.start,end=current.end;
 if(!Number.isFinite(day(start))||!Number.isFinite(day(end))||day(end)-day(start)!==29*86400000)return {charts:[],omitted:0};
 const t=current.training,groups=new Map(),duplicates=new Set();
 if(t?.status==="ready"&&Array.isArray(t.exercises)&&t.exercises.length<=MAX_SOURCE){
  for(const e of t.exercises){
   if(e?.match!=="matched"||!/^BFIT-\d{5}$/.test(e.reference??"")||!label(e.name)||!Array.isArray(e.loads)||e.loads.length>MAX_SOURCE)continue;
   for(const g of e.loads){
    if(!["lb","kg"].includes(g?.unit)||!label(g.basis)||!label(g.side)||!Array.isArray(g.series)||g.series.length>MAX_SOURCE)continue;
    for(const s of g.series){
     if(!Number.isSafeInteger(s?.reps)||s.reps<1)continue;
     const key=JSON.stringify([e.reference,g.unit,g.basis,g.side,s.reps]);
     if(groups.has(key)||duplicates.has(key)){groups.delete(key);duplicates.add(key);continue;}
     // Reserve identity even for a rejected series; a duplicate is ambiguous.
     const points=timeSeries(s.points,start,end);
     groups.set(key,points?{kind:"history",section:"Strength history",title:e.name+" / "+s.reps+" reps",unit:g.unit,context:g.basis+" / "+g.side,points,start,end,description:"Recorded daily best loads at the same repetition count and loading convention. Unrecorded days are gaps."}:null);
    }
   }
  }
 }
 for(const chart of groups.values())if(chart)result.push(chart);
 const food=tables.find(t=>t.name==="Nutrition daily");
 if(current.nutrition?.status==="ready"&&food?.rows?.length){
  for(const [column,title,unit] of [[3,"Recorded energy","kcal"],[4,"Recorded protein","g"],[5,"Recorded carbohydrate","g"],[6,"Recorded fat","g"],[7,"Recorded fiber","g"],[8,"Recorded sodium","mg"]]){
   const points=[],dates=new Set();let valid=true;
   for(const row of food.rows){
    const d=row[0],time=day(d);
    if(!Number.isFinite(time)||time<day(start)||time>day(end)||dates.has(d)){valid=false;break;}
    dates.add(d);
    if(row[2]==="Yes"&&count(row[1])&&row[1]>0&&finite(row[column]))points.push({date:d,value:clean(row[column])});
   }
   points.sort((a,b)=>a.date.localeCompare(b.date));
   if(valid&&points.length>=2)result.push({kind:"history",section:"Nutrition daily",title,unit,context:"Known totals on marked-done logged days",points,start,end,description:"Only known recorded totals on marked-done logged days are plotted. Missing days are gaps, not zero; no adequacy assessment."});
  }
 }
 // Keep separate roles, no summing as total sets. Bounded number of labels
 // per chart; the report retains every included data row independently.
 const muscles=tables.find(t=>t.name==="Muscle coverage");
 for(const role of ["Primary","Secondary"]){
  const rows=(muscles?.rows??[]).filter(r=>r[0]===role&&label(r[1])&&count(r[2]));
  if(rows.length&&new Set(rows.map(r=>r[1])).size===rows.length){
   const sorted=[...rows].sort((a,b)=>b[2]-a[2]||a[1].localeCompare(b[1]));
   result.push({kind:"distribution",section:"Muscle coverage",title:role+" muscle coverage",unit:"matched sets",context:"Separate muscle roles",bars:sorted.slice(0,8).map(r=>({label:r[1],value:r[2]})),omitted:Math.max(0,rows.length-8),description:"A set may contribute to several muscles; these are not measured muscle activation or total sets."});
  }
 }
 const patterns=tables.find(t=>t.name==="Movement patterns")?.rows??[];
 if(patterns.length&&patterns.every(r=>label(r[0])&&count(r[1]))&&new Set(patterns.map(r=>r[0])).size===patterns.length){
  result.push({kind:"distribution",section:"Movement patterns",title:"Recorded movement patterns",unit:"legacy sets",context:"Matched legacy work only",bars:patterns.slice(0,8).map(r=>({label:r[0],value:r[1]})),omitted:Math.max(0,patterns.length-8),description:"Counts reflect the catalog pattern labels for matched legacy sets, not an ideal training balance."});
 }
 // Round-robin domain coverage so many strength series cannot exclude
 // all food or distribution charts. Preserve deterministic source order.
 const buckets=["Strength history","Nutrition daily","Muscle coverage","Movement patterns"].map(s=>result.filter(c=>c.section===s));
 const charts=[];
 for(let i=0;charts.length<MAX_SERIES&&buckets.some(b=>i<b.length);i++)for(const b of buckets)if(b[i]&&charts.length<MAX_SERIES)charts.push(b[i]);
 return {charts,omitted:Math.max(0,result.length-charts.length)};
}
