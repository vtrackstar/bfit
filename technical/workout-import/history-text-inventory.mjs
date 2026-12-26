// Review-only inventory. No implied dates, workout results, or save/run authority.
const MAX_BYTES=500000, MAX_LINES=10000;
const numeric=/^(?:(upper body (?:day|workout)|lower body (?:day|workout)|leg day)\s+)?(\d{1,2})\/(\d{1,2})(?:([/:])(\d{2}|\d{4}))?(?:\s*-\s*(\d{1,2})\/(\d{4}))?$/i;
const month=/^(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2})(?:,?\s+(\d{4}))?$/i;
const months='January February March April May June July August September October November December'.toLowerCase().split(' ');
function dateCandidate(raw){
  const value=raw.trim(), n=numeric.exec(value), m=month.exec(value);
  if(!n&&!m)return null;
  const mo=n?Number(n[2]):months.indexOf(m[1].toLowerCase())+1, day=Number(n?n[3]:m[2]);
  const yearText=n?n[5]:m[3], year=yearText?.length===4?Number(yearText):null;
  const valid=mo>=1&&mo<=12&&day>=1&&day<=new Date(Date.UTC(year??2000,mo,0)).getUTCDate();
  const flags=[];
  if(!valid)flags.push('invalid-calendar-date');
  if(!yearText)flags.push('year-missing','may-be-set-notation');
  else if(!year)flags.push('two-digit-year-review');
  if(n?.[4]===':')flags.push('unusual-date-separator');
  if(n?.[6])flags.push('date-range-review');
  return {month:mo,day,year,yearText:yearText??null,flags};
}
export function inventoryHistoricalText(text){
  const base={authority:'none',saveAuthorized:false,executionAuthorized:false};
  if(typeof text!=='string'||!text.trim())return {...base,status:'HOLD',reason:'No text'};
  if(new TextEncoder().encode(text).length>MAX_BYTES)return {...base,status:'HOLD',reason:'Byte limit'};
  const lines=text.split(/\r\n|\n|\r/);if(lines.length>MAX_LINES)return {...base,status:'HOLD',reason:'Line limit'};
  const source=lines.map((raw,i)=>({line:i+1,raw}));const candidates=[];let previous=null;
  for(const row of source){
    const d=dateCandidate(row.raw);if(!d)continue;
    if(d.year&&!d.flags.includes('invalid-calendar-date')&&!d.flags.includes('date-range-review')){
      const key=d.year*10000+d.month*100+d.day;
      if(previous!==null&&key<previous)d.flags.push('out-of-order-date');previous=key;
    }
    candidates.push({...row,...d,requiresReview:true});
  }
  for(let i=0;i<candidates.length;i++){
    const c=candidates[i],end=(candidates[i+1]?.line??source.length+1)-1;
    c.followingNonblankLines=source.slice(c.line,end).filter(r=>r.raw.trim()).length;
    if(!c.followingNonblankLines)c.flags.push('no-following-content');
  }
  return {...base,status:'REVIEW_REQUIRED',sourceText:text,source,candidates};
}
