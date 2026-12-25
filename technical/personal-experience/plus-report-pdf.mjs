import {buildReportEducation,validSections} from "./plus-report-education.mjs";
// Local, deterministic, dependency-free PDF candidate. Uses standard PDF
// Helvetica fonts and printable ASCII labels from the report model. This
// is a portable download, not a medical report or tagged accessibility
// replacement; the accessible printable HTML remains available.
const enc=new TextEncoder(),PAGE=[595.28,841.89],M=45,W=PAGE[0]-2*M;
const textValue=v=>String(v??"").replace(/[×]/g,"x").replace(/[–—−]/g,"-").replace(/[‘’]/g,"'").replace(/[“”]/g,'"').replace(/[•·]/g," / ").replace(/[^\x20-\x7e]/g,"?");
const literal=s=>"("+textValue(s).replace(/[\\()]/g,c=>"\\"+c)+")";
const num=n=>Number(n.toFixed(2));
const ink="0.09 0.15 0.18",muted="0.32 0.39 0.42",blue="0.14 0.30 0.39",green="0.09 0.29 0.21",line="0.78 0.83 0.85";
function wrap(value,width,size){
 const cap=Math.max(1,Math.floor(width/(size*.69))),words=textValue(value).split(/\s+/),out=[];let row="";
 for(let word of words){if(!word)continue;while(word.length>cap){if(row){out.push(row);row="";}out.push(word.slice(0,cap));word=word.slice(cap);}
  if(!word)continue;if(row&&row.length+1+word.length>cap){out.push(row);row=word;}else row+=(row?" ":"")+word;
 }
 if(row||!out.length)out.push(row);return out;
}
function documentPages(report){
 const pages=[];let ops=[],y=0;
 const add=s=>ops.push(s),rect=(x,top,w,h,color)=>add(color+" rg "+[x,PAGE[1]-top-h,w,h].map(num).join(" ")+" re f");
 const rule=(top,color=line)=>add(color+" RG 0.65 w "+num(M)+" "+num(PAGE[1]-top)+" m "+num(PAGE[0]-M)+" "+num(PAGE[1]-top)+" l S");
 const text=(v,x,top,size=10,bold=false,color=ink)=>add("BT /"+(bold?"F2":"F1")+" "+num(size)+" Tf "+color+" rg 1 0 0 1 "+num(x)+" "+num(PAGE[1]-top-size)+" Tm "+literal(v)+" Tj ET");
 function start(){ops=[];pages.push(ops);rect(M,35,W,4,blue);text("BFIT PERSONAL  /  PERFORMANCE REVIEW",M,48,10,true,blue);y=75;}
 function ensure(h){if(h>PAGE[1]-145)throw Error("Report row exceeds page");if(y+h>PAGE[1]-55)start();}
 function paragraph(v,{size=10.5,bold=false,color=ink,after=8}={}){
  for(const s of wrap(v,W,size)){ensure(size+4);text(s,M,y,size,bold,color);y+=size+4;}y+=after;
 }
 function heading(v){ensure(45);y+=9;text(v,M,y,15,true,blue);y+=24;rule(y);y+=8;}
 function table(rows,widths){
  if(!Array.isArray(rows)||rows.length<1||widths.reduce((n,v)=>n+v,0)>W+1)throw Error("Invalid report table");
  const font=9.2,pad=6,lh=12.5;
  function rowInfo(row){if(!Array.isArray(row)||row.length!==widths.length)throw Error("Invalid report cells");const cells=row.map((v,i)=>wrap(v,widths[i]-2*pad,font));return {cells,h:Math.max(...cells.map(c=>c.length))*lh+2*pad};}
  function drawRow(info,header,index){let x=M;if(header)rect(M,y,widths.reduce((n,v)=>n+v,0),info.h,blue);else if(index%2===1)rect(M,y,widths.reduce((n,v)=>n+v,0),info.h,"0.95 0.97 0.97");
   for(let i=0;i<info.cells.length;i++){let top=y+pad;for(const s of info.cells[i]){text(s,x+pad,top,font,header||i===0,header?"1 1 1":ink);top+=lh;}x+=widths[i];}y+=info.h;
  }
  const head=rowInfo(rows[0]);ensure(head.h+(rows.length>1?rowInfo(rows[1]).h:0));drawRow(head,true,0);
  for(let i=1;i<rows.length;i++){const info=rowInfo(rows[i]);if(y+info.h>PAGE[1]-55){start();ensure(head.h+info.h);drawRow(head,true,0);}drawRow(info,false,i);}y+=8;
 }
 start();paragraph("Your recorded training",{size:25,bold:true,after:5});
 paragraph(report.period.startDay+" to "+report.period.endDay+" (end exclusive, UTC)",{color:muted,after:10});
 const overview=report.tables[0].rows,work=report.tables[1].rows,coverage=report.tables[2].rows;
 const highlights=[["Recorded workouts","Completed workout attempts"],["Training days","Days with recorded completion"],["Fully completed","Fully completed"]];
 ensure(70);
 for(let i=0;i<highlights.length;i++){const [label,key]=highlights[i],v=overview.find(r=>r[0]===key)?.[1];if(!Number.isSafeInteger(v)||v<0)throw Error("Invalid report metric");const x=M+i*W/3;rect(x,y,W/3-10,1,line);text(v,x,y+9,25,true,green);text(label,x,y+40,9.5,false,muted);}y+=65;
 paragraph(report.summary,{after:10});heading("Period comparison");
 table(overview.slice(9),[250,125,130]);
 paragraph("Previous comparison: "+overview[3][1]+" to "+overview[4][1]+" (end exclusive, UTC).",{size:9,color:muted});
 heading("Recorded work");table(work.slice(0,5),[350,155]);
 heading("Resistance observations");const resistance=work.slice(6).map((row,i)=>i===0?row.map((v,j)=>j===4?"Reps":v):row);table(resistance,[66,94,88,68,75,114]);
 // Keep the heading and first coverage paragraph together.
 ensure(100);heading("Coverage and interpretation");
 for(const row of coverage.slice(1))for(const s of row)paragraph("- "+s,{size:9.5,color:muted,after:3});
 paragraph("Source revision "+report.revision+" / Calculation "+report.version,{size:9,color:muted});
 for(let i=0;i<pages.length;i++){const p=pages[i];p.push(line+" RG 0.65 w "+num(M)+" 40 m "+num(PAGE[0]-M)+" 40 l S");
 p.push("BT /F1 8 Tf "+muted+" rg 1 0 0 1 "+M+" 26 Tm "+literal("BFIT / Recorded observations only") +" Tj ET");
 p.push("BT /F1 8 Tf "+muted+" rg 1 0 0 1 "+num(PAGE[0]-M-65)+" 26 Tm "+literal("Page "+(i+1)+" of "+pages.length)+" Tj ET");}
 return pages.map(p=>p.join("\n")+"\n");
}
export function renderReportPdf(report){
 if(report?.status!=="ready"||report.version!=="recorded-personal-review-v1"||report.tables?.map(t=>t.name).join("|")!=="Overview|Recorded work|Coverage")throw Error("Report unavailable");
 return serializePages(documentPages(report));
}
function serializePages(streams){
 if(!streams.length||streams.length>100)throw Error("Unsupported report length");
 const objects=[null,"<< /Type /Catalog /Pages 2 0 R >>",null,"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>","<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>"];
 const kids=[];
 for(const stream of streams){const page=objects.length,content=page+1;kids.push(page+" 0 R");objects.push("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 "+PAGE.join(" ")+"] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents "+content+" 0 R >>");objects.push("<< /Length "+enc.encode(stream).length+" >>\nstream\n"+stream+"endstream");}
 objects[2]="<< /Type /Pages /Count "+kids.length+" /Kids ["+kids.join(" ")+"] >>";
 let pdf="%PDF-1.4\n",offsets=[0];
 for(let i=1;i<objects.length;i++){offsets.push(enc.encode(pdf).length);pdf+=i+" 0 obj\n"+objects[i]+"\nendobj\n";}
 const xref=enc.encode(pdf).length;pdf+="xref\n0 "+objects.length+"\n0000000000 65535 f \n"+offsets.slice(1).map(n=>String(n).padStart(10,"0")+" 00000 n \n").join("")+"trailer\n<< /Size "+objects.length+" /Root 1 0 R >>\nstartxref\n"+xref+"\n%%EOF\n";
 return enc.encode(pdf);
}

// Editorial report: cover with period and key data, then selected observations
// from each available domain. Long detailed tables belong in the companion
// workbook; the PDF reports explicit coverage and truncation per section.
export function renderComprehensivePdf(report){
 if(report?.status!=="ready"||report.version!=="comprehensive-performance-v1"||!validSections(report))throw Error("Comprehensive report unavailable");
 const education=buildReportEducation(report);
 const pages=[];let ops,y;
 const add=s=>ops.push(s);
 const text=(v,x,top,size=10,bold=false,color=ink)=>add("BT /"+(bold?"F2":"F1")+" "+num(size)+" Tf "+color+" rg 1 0 0 1 "+num(x)+" "+num(PAGE[1]-top-size)+" Tm "+literal(v)+" Tj ET");
 const rect=(x,top,w,h,color)=>add(color+" rg "+[x,PAGE[1]-top-h,w,h].map(num).join(" ")+" re f");
 const rule=top=>rect(M,top,W,.65,line);
 function start(){ops=[];pages.push(ops);rect(M,35,W,4,blue);text("BFIT PERSONAL PLUS  /  PERFORMANCE REVIEW",M,48,10,true,blue);y=77;}
 function ensure(h){if(h>PAGE[1]-145)throw Error("Oversized report row");if(y+h>PAGE[1]-55)start();}
 function para(v,{size=10,color=ink,bold=false,after=8}={}){
  const lines=wrap(v,W,size);for(const s of lines){ensure(size+4);text(s,M,y,size,bold,color);y+=size+4;}y+=after;
 }
 function explainMetric(m){
  const estimated=wrap(m.label,W,11).length*15+wrap(m.definition,W,9.5).length*13.5+wrap(m.interpretation,W,10).length*14+wrap(m.why,W,9).length*13+(m.coverage?wrap(m.coverage,W,9).length*13:0)+(m.chart?62:0)+50;
  ensure(Math.min(estimated,650));
  para(m.label,{size:11,bold:true,color:blue,after:4});
  para("What it measures: "+m.definition,{size:9.5,after:4});
  para("Your result: "+m.interpretation,{size:10,bold:true,after:4});
  if(m.chart?.kind==="pair"){
   const [current,previous]=m.chart.values,max=Math.max(1,current,previous),bw=W-165;
   ensure(50);
   for(const [label,v,color] of [["Current",current,green],["Prior",previous,blue]]){
    text(label,M,y-1,9,true,color);rect(M+62,y,bw*v/max,9,color);text(String(v)+(m.unit?" "+m.unit:""),M+62+bw+6,y-2,9,true,color);y+=18;
   }
   para("Same metric and unit; both bars start at zero.",{size:8.5,color:muted,after:4});
  }
  para("Why it matters: "+m.why,{size:9,after:4});
  if(m.coverage)para(m.coverage,{size:9,color:muted,after:4});
  rule(y);y+=8;
 }
 function plotChart(chart){
  const estimate=chart.kind==="history"?225:112+chart.bars.length*32;
  ensure(estimate);
  para(chart.title,{size:11,bold:true,color:blue,after:4});
  para(chart.context,{size:9,color:muted,after:5});
  if(chart.kind==="history"){
   const left=M+58,right=M+W-24,top=y+12,height=98,base=top+height;
   const max=Math.max(1,...chart.points.map(p=>p.value)),scale=max*1.08;
   const day=d=>Date.parse(d+"T00:00:00Z"),start=day(chart.start),span=day(chart.end)-start;
   const xx=d=>left+(right-left)*(day(d)-start)/span;
   const yy=v=>base-height*v/scale;
   for(const value of [0,max/2,max]){
    const yyv=yy(value);rect(left,yyv,right-left,.5,line);
    text(String(Math.round(value*100)/100),M,yyv-5,8,false,muted);
   }
   for(const p of chart.points){
    const px=xx(p.date),py=yy(p.value);
    rect(px-2,py-2,4,4,green);
   }
   text(chart.start,left,base+8,8,false,muted);
   text(chart.end,right-52,base+8,8,false,muted);
   text(chart.unit,M,top-11,8,true,blue);
   y=base+27;
   const first=chart.points[0],last=chart.points.at(-1);
   para("First recorded: "+first.value+" "+chart.unit+" ("+first.date+"); latest: "+last.value+" "+chart.unit+" ("+last.date+"). "+chart.points.length+" recorded days.",{size:9,bold:true,after:5});
  }else{
   const max=Math.max(1,...chart.bars.map(b=>b.value)),bw=W-85;
   for(const b of chart.bars){
    const names=wrap(b.label,W,9);ensure(names.length*13+22);
    for(const name of names){text(name,M,y,9,false,ink);y+=13;}
    rect(M,y,bw*b.value/max,8,blue);text(String(b.value),M+bw+5,y-2,9,true,blue);y+=19;
   }
   if(chart.omitted)para(chart.omitted+" additional included categories in the workbook.",{size:8.5,color:muted});
  }
  para(chart.description,{size:9,color:muted,after:7});rule(y);y+=9;
 }
 function section(t){
  // Unavailable domains are covered in a single data-coverage index
  // rather than wasting report pages on empty graphs.
  if(!t.rows.length)return;
  ensure(125);y+=10;text(t.name,M,y,16,true,blue);y+=23;rule(y);y+=8;para(t.description,{size:9,color:muted,after:8});
  const explanation=education.sections.find(s=>s.name===t.name);
  para("What it measures: "+explanation.definition,{size:10,after:4});
  para("Why it matters: "+explanation.why,{size:9.5,after:4});
  para("Your data: "+explanation.interpretation,{size:9.5,bold:true,after:4});
  para("Interpretation boundary: "+explanation.limit,{size:9,color:muted,after:8});
  for(const chart of (report.charts??[]).filter(chart=>chart.section===t.name))plotChart(chart);
  // The PDF prioritizes interpreted metrics. The workbook includes the
  // full educational glossary and every included metric explanation.
  const focusLimit=t.name==="Nutrition overview"?9:t.name==="Training summary"?8:4;
  if(explanation.metrics.length){
   for(const metric of explanation.metrics.slice(0,focusLimit))explainMetric(metric);
   if(explanation.metrics.length>focusLimit)para("More recorded metric explanations are included in the companion workbook.",{size:9,color:muted});
   return;
  }
  const max=t.name==="Activity calendar"?30:t.name==="Nutrition daily"?12:t.name==="Training summary"?20:12;
  if(t.name==="Activity calendar"){
   const rows=t.rows,training=rows.map(r=>r[1]),food=rows.map(r=>typeof r[2]==="number"&&r[2]>0);
   ensure(110);const cw=14,gap=2,initial=M;
   text("Recorded training",M,y,9,true);y+=15;
   for(let i=0;i<training.length;i++)rect(initial+i*(cw+gap),y,cw,17,training[i]==="Yes"?green:training[i]==="Unavailable"?"0.83 0.83 0.83":"0.92 0.94 0.94");
   y+=28;text("Food logging",M,y,9,true);y+=15;
   for(let i=0;i<food.length;i++)rect(initial+i*(cw+gap),y,cw,17,food[i]?blue:typeof rows[i][2]!=="number"?"0.83 0.83 0.83":"0.92 0.94 0.94");
   y+=24;para("Each block is a local calendar day from "+report.period.start+" to "+report.period.end+". Dark blocks indicate recorded activity; light blocks mean no record; gray means unavailable.",{size:9,color:muted});
   return;
  }
  // Key/value rows avoid narrow ten-column tables in portrait PDF.
  for(const row of t.rows.slice(0,max)){
   const heading=String(row[0]??"Observation"),rest=row.slice(1).map((v,i)=>t.headers[i+1]+": "+String(v)).join("  |  ");
   const a=wrap(heading,W-14,10.5),b=wrap(rest,W-14,9.2),h=a.length*14+b.length*12.5+14;
   ensure(h);
   for(const s of a){text(s,M+5,y+3,10.5,true,ink);y+=14;}
   for(const s of b){text(s,M+5,y+3,9.2,false,muted);y+=12.5;}
   y+=7;rule(y);y+=7;
  }
  if(t.totalRows>max)para("Showing "+Math.min(max,t.rows.length)+" of "+t.totalRows+" projected rows. See the companion Excel workbook for additional included detail.",{size:9,color:muted});
 }
 start();para("Your performance review",{size:26,bold:true,after:6});
 para(report.period.start+" to "+report.period.end+" (local inclusive dates)",{size:11,color:muted});
 para("Compared with "+report.period.priorStart+" to "+report.period.priorEnd+".",{size:10,color:muted});
 ensure(100);
 for(let i=0;i<report.highlights.length;i++){const [label,v]=report.highlights[i],x=M+(i%2)*(W/2),top=y+Math.floor(i/2)*53;rect(x,top,W/2-12,.8,line);text(v,x,top+7,typeof v==="number"?21:13,true,green);text(label,x,top+31,9,false,muted);}
 y+=119;para("Recorded observations, not a clinical or coach-interpreted assessment. All domains are subject to recording coverage.",{size:10,color:muted});
 // Compare like-for-like recorded counts only. Shared zero baseline within
 // each pair, exact labels, and no bar for missing values.
 function compareCounts(t,keys,title){
  const pairs=keys.map(k=>t?.rows.find(r=>r[0]===k)).filter(r=>r&&r.slice(1,3).every(v=>Number.isSafeInteger(v)&&v>=0));
  if(!pairs.length)return;
  ensure(70+pairs.length*55);
  text(title,M,y,12,true,blue);y+=20;
  text("Current",M+6,y,9,true,green);text("Previous",M+88,y,9,true,blue);y+=17;
  const scale=Math.max(1,...pairs.flatMap(r=>r.slice(1,3)));
  for(const [label,a,b] of pairs){
   text(label,M,y,9.5,true);y+=14;
   const bw=W-80;
   rect(M,y,bw*a/scale,8,green);text(a,M+bw+8,y-2,9,true,green);y+=12;
   rect(M,y,bw*b/scale,8,blue);text(b,M+bw+8,y-2,9,true,blue);y+=18;
  }
  para("Recorded counts on a shared zero baseline. Missing metrics are not charted.",{size:8.5,color:muted,after:8});
 }
 compareCounts(report.tables.find(t=>t.name==="Training summary"),["Completed","Completed with skips","Days with recorded work"],"Training at a glance");
 compareCounts(report.tables.find(t=>t.name==="Nutrition overview"),["Days with food logged","Logged days marked done"],"Nutrition logging at a glance");
 const available=report.tables.filter(t=>t.rows.length).length;
 para("Included sections: "+available+" of "+report.tables.length+".",{size:12,bold:true});
 for(const t of report.tables)if(t.name!=="Data coverage")section(t);
 section(report.tables.find(t=>t.name==="Data coverage"));
 ensure(100);para("Data availability and methodology",{size:16,bold:true,color:blue});
 for(const t of report.tables.filter(t=>!t.rows.length))para(t.name+" - "+t.empty,{size:9,color:muted,after:3});
 for(const note of report.limitations)para("- "+note,{size:9,color:muted,after:4});
 ensure(180);para(education.coach.heading,{size:16,bold:true,color:blue});
 para(education.coach.status,{size:10,bold:true});para(education.coach.description,{size:10});
 for(const label of education.coach.fields){ensure(45);para(label,{size:9,bold:true,after:4});rule(y+15);y+=24;}

 for(let i=0;i<pages.length;i++){const p=pages[i];p.push(line+" RG 0.65 w "+num(M)+" 40 m "+num(PAGE[0]-M)+" 40 l S");p.push("BT /F1 8 Tf "+muted+" rg 1 0 0 1 "+M+" 26 Tm "+literal("BFIT / Private candidate / Recorded data only")+" Tj ET");p.push("BT /F1 8 Tf "+muted+" rg 1 0 0 1 "+num(PAGE[0]-M-65)+" 26 Tm "+literal("Page "+(i+1)+" of "+pages.length)+" Tj ET");}
 return serializePages(pages.map(p=>p.join("\n")+"\n"));
}
