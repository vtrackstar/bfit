import {buildReportEducation} from "./plus-report-education.mjs";
// Minimal deterministic OOXML workbook, stored ZIP, no formulas, macros,
// external links or embedded raw records. Isolated candidate only.
import {escapeReportXml as esc} from "./plus-report.mjs";
const enc=new TextEncoder(),xml=s=>enc.encode('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+s);
const NS="http://schemas.openxmlformats.org/spreadsheetml/2006/main",REL="http://schemas.openxmlformats.org/officeDocument/2006/relationships",PKG="http://schemas.openxmlformats.org/package/2006/relationships";
const col=n=>String.fromCharCode(65+n);
function worksheet(rows,name,comprehensive=false){
 const headers=comprehensive?new Set([0,2]):name==="Overview"?new Set([0,9]):name==="Recorded work"?new Set([0,6]):new Set([0]);
 const widths=comprehensive&&name==="Interpretation"?[27,33,54,56,65,65]:comprehensive?Array.from({length:Math.max(1,...rows.map(r=>r.length))},(_,i)=>i===0?42:23):name==="Coverage"?[112]:name==="Recorded work"?[36,22,22,16,16,24]:[46,24,26];
 const columns=widths.map((width,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+width+'" customWidth="1"/>').join("");
 return xml('<worksheet xmlns="'+NS+'"><sheetViews><sheetView workbookViewId="0"><pane ySplit="'+(comprehensive?3:1)+'" topLeftCell="A'+(comprehensive?4:2)+'" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>'+columns+'</cols><sheetData>'+rows.map((row,r)=>'<row r="'+(r+1)+'">'+row.map((v,c)=>{
 const ref=col(c)+(r+1),style=headers.has(r)?1:typeof v==="number"?2:name==="Coverage"||name==="Interpretation"?3:0;
 if(typeof v==="number"){if(!Number.isFinite(v))throw Error("Invalid number");return '<c r="'+ref+'" s="'+style+'"><v>'+v+'</v></c>';}
 return '<c r="'+ref+'" s="'+style+'" t="inlineStr"><is><t xml:space="preserve">'+esc(v)+'</t></is></c>';
 }).join("")+'</row>').join("")+'</sheetData></worksheet>');
}
function crc32(bytes){let crc=0xffffffff;for(const b of bytes){crc^=b;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}return (crc^0xffffffff)>>>0;}
function zip(files){
 const chunks=[],central=[];let offset=0,totalCentral=0;
 const u16=(v,i,n)=>v.setUint16(i,n,true),u32=(v,i,n)=>v.setUint32(i,n,true);
 for(const [name,data] of files){
  const filename=enc.encode(name),crc=crc32(data),h=new Uint8Array(30),v=new DataView(h.buffer);
  u32(v,0,0x04034b50);u16(v,4,20);u16(v,6,0x0800);u16(v,12,0x21);u32(v,14,crc);u32(v,18,data.length);u32(v,22,data.length);u16(v,26,filename.length);
  const ch=new Uint8Array(46),cv=new DataView(ch.buffer);u32(cv,0,0x02014b50);u16(cv,4,20);u16(cv,6,20);u16(cv,8,0x0800);u16(cv,14,0x21);u32(cv,16,crc);u32(cv,20,data.length);u32(cv,24,data.length);u16(cv,28,filename.length);u32(cv,42,offset);
  chunks.push(h,filename,data);central.push(ch,filename);offset+=h.length+filename.length+data.length;totalCentral+=ch.length+filename.length;
 }
 const end=new Uint8Array(22),ev=new DataView(end.buffer);u32(ev,0,0x06054b50);u16(ev,8,files.length);u16(ev,10,files.length);u32(ev,12,totalCentral);u32(ev,16,offset);
 const result=new Uint8Array(offset+totalCentral+22);let at=0;for(const chunk of [...chunks,...central,end]){result.set(chunk,at);at+=chunk.length;}return result;
}
export function renderReportXlsx(report){
 if(report?.status!=="ready"||report.version!=="recorded-personal-review-v1"||report.tables?.map(t=>t.name).join("|")!=="Overview|Recorded work|Coverage")throw Error("Report unavailable");
 return renderWorkbook(report.tables,false);
}
export function renderComprehensiveXlsx(report){
 if(report?.status!=="ready"||report.version!=="comprehensive-performance-v1"||!Array.isArray(report.tables)||report.tables.length!==15)throw Error("Comprehensive report unavailable");
 const overview={name:"Executive summary",rows:[["BFIT performance review"],[report.period.start+" to "+report.period.end+" (local inclusive dates)"],["Metric","Recorded value"],...report.highlights,["Source revision",report.revision],["Prior period",report.period.priorStart+" to "+report.period.priorEnd]]};
 const tables=report.tables.map(t=>({name:t.name,rows:[[t.name],[t.description],[...t.headers],...t.rows,...(!t.rows.length?[[t.empty]]:[]),...(t.omitted?[[t.omitted+" additional rows omitted"]]:[])]}));
 const education=buildReportEducation(report);
 const glossary=education.sections.flatMap(s=>[[s.name,"Section",s.definition,s.why,s.interpretation,s.limit],...s.metrics.map(m=>[s.name,m.label,m.definition,m.why,m.interpretation,m.coverage||s.limit])]);
 const notes={name:"Interpretation",rows:[["Understand your performance"],["Automated educational explanations; not a coach assessment."],["Section","Metric","What it measures","Why it matters","Your recorded result","Coverage / boundary"],...glossary,["Methodology and limitations"],...report.limitations.map(s=>["Coverage","","","",s]),["Chart guide"],...(report.charts??[]).map(chart=>[chart.section,chart.title,chart.context,chart.description,chart.kind==="history"?chart.points.length+" recorded dates; see matching data sheet":chart.bars.length+" plotted categories",chart.kind==="history"?"Original unit: "+chart.unit:"Separate counts; "+chart.omitted+" categories not plotted"]),["Professional coach analysis",education.coach.status,education.coach.description],...education.coach.fields.map(s=>["Coach notes",s,""])]};
 return renderWorkbook([overview,...tables,notes],true);
}
function renderWorkbook(tables,comprehensive){
 const sheets=tables.map((t,i)=>({name:t.name,id:i+1}));
 if(sheets.some(s=>s.name.length>31||[91,93,58,42,63,47,92].some(code=>s.name.includes(String.fromCharCode(code))))||new Set(sheets.map(s=>s.name)).size!==sheets.length)throw Error("Invalid workbook sheet names");
 const files=[
 ["[Content_Types].xml",xml('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'+sheets.map(s=>'<Override PartName="/xl/worksheets/sheet'+s.id+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join("")+'</Types>')],
 ["_rels/.rels",xml('<Relationships xmlns="'+PKG+'"><Relationship Id="rId1" Type="'+REL+'/officeDocument" Target="xl/workbook.xml"/></Relationships>')],
 ["xl/workbook.xml",xml('<workbook xmlns="'+NS+'" xmlns:r="'+REL+'"><bookViews><workbookView/></bookViews><sheets>'+sheets.map(s=>'<sheet name="'+esc(s.name)+'" sheetId="'+s.id+'" r:id="rId'+s.id+'"/>').join("")+'</sheets></workbook>')],
 ["xl/_rels/workbook.xml.rels",xml('<Relationships xmlns="'+PKG+'">'+sheets.map(s=>'<Relationship Id="rId'+s.id+'" Type="'+REL+'/worksheet" Target="worksheets/sheet'+s.id+'.xml"/>').join("")+'<Relationship Id="rId'+(sheets.length+1)+'" Type="'+REL+'/styles" Target="styles.xml"/></Relationships>')],
 ["xl/styles.xml",xml('<styleSheet xmlns="'+NS+'"><fonts count="2"><font><sz val="11"/><name val="Calibri"/><color rgb="FF18252C"/></font><font><b/><sz val="11"/><name val="Calibri"/><color rgb="FFFFFFFF"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF234C64"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment horizontal="right"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>')],
 ...tables.map((t,i)=>["xl/worksheets/sheet"+(i+1)+".xml",worksheet(t.rows,t.name,comprehensive)])
 ];
 return zip(files);
}
