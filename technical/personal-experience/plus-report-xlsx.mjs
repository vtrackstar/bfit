import {buildReportEducation,validSections} from "./plus-report-education.mjs";
// Minimal deterministic OOXML workbook, stored ZIP, no formulas, macros,
// external links or embedded raw records. Isolated candidate only.
import {escapeReportXml as esc} from "./plus-report.mjs";
const enc=new TextEncoder(),xml=s=>enc.encode('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+s);
const NS="http://schemas.openxmlformats.org/spreadsheetml/2006/main",REL="http://schemas.openxmlformats.org/officeDocument/2006/relationships",PKG="http://schemas.openxmlformats.org/package/2006/relationships";
const col=n=>String.fromCharCode(65+n);
function worksheet(rows,name,comprehensive=false,drawing=false){
 const headers=comprehensive?new Set([0,2]):name==="Overview"?new Set([0,9]):name==="Recorded work"?new Set([0,6]):new Set([0]);
 const widths=comprehensive&&name==="Interpretation"?[27,33,54,56,65,65]:comprehensive?Array.from({length:Math.max(1,...rows.map(r=>r.length))},(_,i)=>i===0?42:23):name==="Coverage"?[112]:name==="Recorded work"?[36,22,22,16,16,24]:[46,24,26];
 const columns=widths.map((width,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+width+'" customWidth="1"/>').join("");
 return xml('<worksheet xmlns="'+NS+'" xmlns:r="'+REL+'"><sheetViews><sheetView workbookViewId="0"><pane ySplit="'+(comprehensive?3:1)+'" topLeftCell="A'+(comprehensive?4:2)+'" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>'+columns+'</cols><sheetData>'+rows.map((row,r)=>'<row r="'+(r+1)+'">'+row.map((v,c)=>{
 const ref=col(c)+(r+1),style=headers.has(r)?1:typeof v==="number"?2:name==="Coverage"||name==="Interpretation"?3:0;
 if(typeof v==="number"){if(!Number.isFinite(v))throw Error("Invalid number");return '<c r="'+ref+'" s="'+style+'"><v>'+v+'</v></c>';}
 return '<c r="'+ref+'" s="'+style+'" t="inlineStr"><is><t xml:space="preserve">'+esc(v)+'</t></is></c>';
 }).join("")+'</row>').join("")+'</sheetData>'+(drawing?'<drawing r:id="rId1"/>':'')+'</worksheet>');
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
 if(report?.status!=="ready"||report.version!=="comprehensive-performance-v1"||!Array.isArray(report.tables)||!validSections(report))throw Error("Comprehensive report unavailable");
 const overview={name:"Executive summary",rows:[["BFIT performance review"],[report.period.start+" to "+report.period.end+" (local inclusive dates)"],["Metric","Recorded value"],...report.highlights,["Source revision",report.revision],["Prior period",report.period.priorStart+" to "+report.period.priorEnd]]};
 const tables=report.tables.map(t=>({name:t.name==="Imported comparable load history"?"Imported comparable loads":t.name,rows:[[t.name],[t.description],[...t.headers],...t.rows,...(!t.rows.length?[[t.empty]]:[]),...(t.omitted?[[t.omitted+" additional rows omitted"]]:[])]}));
 const education=buildReportEducation(report);
 const glossary=education.sections.flatMap(s=>[[s.name,"Section",s.definition,s.why,s.interpretation,s.limit],...s.metrics.map(m=>[s.name,m.label,m.definition,m.why,m.interpretation,m.coverage||s.limit])]);
 const notes={name:"Interpretation",rows:[["Understand your performance"],["Automated educational explanations; not a coach assessment."],["Section","Metric","What it measures","Why it matters","Your recorded result","Coverage / boundary"],...glossary,["Methodology and limitations"],...report.limitations.map(s=>["Coverage","","","",s]),["Chart guide"],...(report.charts??[]).map(chart=>[chart.section,chart.title,chart.context,chart.description,chart.kind==="history"?chart.points.length+" recorded dates; see matching data sheet":chart.bars.length+" plotted categories",chart.kind==="history"?"Original unit: "+chart.unit:"Separate counts; "+chart.omitted+" categories not plotted"]),["Professional coach analysis",education.coach.status,education.coach.description],...education.coach.fields.map(s=>["Coach notes",s,""])]};
 const charts=nativeCharts(report,overview);
 return renderWorkbook([overview,...tables,notes],true,charts);
}

// Standard, local OOXML chart parts. Source data is visible on the Executive
// summary sheet; charts reference only cells in this workbook. No formulas
// in cells, external links, macros, extrapolated days or mixed units.
const C="http://schemas.openxmlformats.org/drawingml/2006/chart",A="http://schemas.openxmlformats.org/drawingml/2006/main",XDR="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing";
function chartTitle(s){return '<c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:r><a:t>'+esc(s)+'</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title>';}
function numRef(ref,values){return '<c:numRef><c:f>'+esc(ref)+'</c:f><c:numCache><c:formatCode>General</c:formatCode><c:ptCount val="'+values.length+'"/>'+values.map((v,i)=>'<c:pt idx="'+i+'"><c:v>'+v+'</c:v></c:pt>').join("")+'</c:numCache></c:numRef>';}
function strRef(ref,values){return '<c:strRef><c:f>'+esc(ref)+'</c:f><c:strCache><c:ptCount val="'+values.length+'"/>'+values.map((v,i)=>'<c:pt idx="'+i+'"><c:v>'+esc(v)+'</c:v></c:pt>').join("")+'</c:strCache></c:strRef>';}
function nativeCharts(report,overview){
 const parts=[],overrides=[],anchors=[],relationships=[];
 const serial=d=>Date.parse(d+"T00:00:00Z")/86400000+25569;
 const valid=v=>typeof v==="number"&&Number.isFinite(v)&&v>=0;
 const sheet="'Executive summary'!",range=(col,first,last)=>sheet+"$"+col+"$"+first+":$"+col+"$"+last;
 const axes=(history,chart)=>history?
 '<c:valAx><c:axId val="10"/><c:scaling><c:orientation val="minMax"/><c:max val="'+serial(chart.end)+'"/><c:min val="'+serial(chart.start)+'"/></c:scaling><c:delete val="0"/><c:axPos val="b"/><c:numFmt formatCode="mmm d" sourceLinked="0"/><c:majorTickMark val="out"/><c:tickLblPos val="nextTo"/><c:crossAx val="20"/><c:crosses val="autoZero"/><c:crossBetween val="midCat"/></c:valAx>':
 '<c:catAx><c:axId val="10"/><c:scaling><c:orientation val="maxMin"/></c:scaling><c:delete val="0"/><c:axPos val="l"/><c:majorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:crossAx val="20"/><c:crosses val="autoZero"/><c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/></c:catAx>';
 for(const chart of (report.charts??[]).slice(0,12)){
  const history=chart.kind==="history";
  if(!history&&chart.kind!=="distribution")continue;
  const points=history?chart.points:chart.bars;
  if(!Array.isArray(points)||!points.length||points.length>200||points.some(p=>!valid(p.value)||typeof(history?p.date:p.label)!=="string"))continue;
  const xs=history?points.map(p=>serial(p.date)):points.map(p=>p.label),ys=points.map(p=>p.value);
  if(history&&(!xs.every(Number.isFinite)||!Number.isFinite(serial(chart.start))||!Number.isFinite(serial(chart.end))||serial(chart.end)<=serial(chart.start)))continue;
  overview.rows.push([], [chart.title], [chart.description],history?["Recorded date","Excel date (chart X)",chart.unit]:["Category",chart.unit]);
  const first=overview.rows.length+1,last=first+points.length-1,top=first-4,id=anchors.length+1;
  for(let i=0;i<points.length;i++)overview.rows.push(history?[points[i].date,xs[i],ys[i]]:[xs[i],ys[i]]);
  while(overview.rows.length<top+19)overview.rows.push([]);
  const ser='<c:idx val="0"/><c:order val="0"/><c:tx><c:v>'+esc(chart.unit)+'</c:v></c:tx>';
  const chartType=history?'<c:scatterChart><c:scatterStyle val="marker"/><c:ser>'+ser+'<c:spPr><a:ln><a:noFill/></a:ln></c:spPr><c:marker><c:symbol val="circle"/><c:size val="6"/><c:spPr><a:solidFill><a:srgbClr val="36845B"/></a:solidFill></c:spPr></c:marker><c:xVal>'+numRef(range("B",first,last),xs)+'</c:xVal><c:yVal>'+numRef(range("C",first,last),ys)+'</c:yVal></c:ser><c:axId val="10"/><c:axId val="20"/></c:scatterChart>':
  '<c:barChart><c:barDir val="bar"/><c:grouping val="clustered"/><c:ser>'+ser+'<c:spPr><a:solidFill><a:srgbClr val="234C64"/></a:solidFill></c:spPr><c:cat>'+strRef(range("A",first,last),xs)+'</c:cat><c:val>'+numRef(range("B",first,last),ys)+'</c:val></c:ser><c:gapWidth val="55"/><c:axId val="10"/><c:axId val="20"/></c:barChart>';
  const valueAxis='<c:valAx><c:axId val="20"/><c:scaling><c:orientation val="minMax"/><c:min val="0"/></c:scaling><c:delete val="0"/><c:axPos val="'+(history?"l":"b")+'"/><c:majorGridlines/>'+chartTitle(chart.unit)+'<c:numFmt formatCode="0.##" sourceLinked="0"/><c:majorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:crossAx val="10"/><c:crosses val="'+(history?"autoZero":"max")+'"/><c:crossBetween val="between"/></c:valAx>';
  parts.push(["xl/charts/chart"+id+".xml",xml('<c:chartSpace xmlns:c="'+C+'" xmlns:a="'+A+'"><c:chart>'+chartTitle(chart.title)+'<c:plotArea><c:layout/>'+chartType+axes(history,chart)+valueAxis+'</c:plotArea><c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart></c:chartSpace>')]);
  overrides.push('<Override PartName="/xl/charts/chart'+id+'.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>');
  relationships.push('<Relationship Id="rId'+id+'" Type="'+REL+'/chart" Target="../charts/chart'+id+'.xml"/>');
  const pos=(tag,col,row)=>'<xdr:'+tag+'><xdr:col>'+col+'</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>'+row+'</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:'+tag+'>';
  anchors.push('<xdr:twoCellAnchor>'+pos("from",4,top)+pos("to",12,top+18)+'<xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="'+id+'" name="'+esc(chart.title)+'"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic><a:graphicData uri="'+C+'"><c:chart xmlns:c="'+C+'" r:id="rId'+id+'"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor>');
 }
 if(!anchors.length)return {parts:[],overrides:"",drawing:false};
 parts.push(["xl/drawings/drawing1.xml",xml('<xdr:wsDr xmlns:xdr="'+XDR+'" xmlns:a="'+A+'" xmlns:r="'+REL+'">'+anchors.join("")+'</xdr:wsDr>')],
 ["xl/drawings/_rels/drawing1.xml.rels",xml('<Relationships xmlns="'+PKG+'">'+relationships.join("")+'</Relationships>')],
 ["xl/worksheets/_rels/sheet1.xml.rels",xml('<Relationships xmlns="'+PKG+'"><Relationship Id="rId1" Type="'+REL+'/drawing" Target="../drawings/drawing1.xml"/></Relationships>')]);
 return {parts,overrides:overrides.join("")+'<Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>',drawing:true};
}

function renderWorkbook(tables,comprehensive,charts={parts:[],overrides:"",drawing:false}){
 const sheets=tables.map((t,i)=>({name:t.name,id:i+1}));
 if(sheets.some(s=>s.name.length>31||[91,93,58,42,63,47,92].some(code=>s.name.includes(String.fromCharCode(code))))||new Set(sheets.map(s=>s.name)).size!==sheets.length)throw Error("Invalid workbook sheet names");
 const files=[
 ["[Content_Types].xml",xml('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'+sheets.map(s=>'<Override PartName="/xl/worksheets/sheet'+s.id+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join("")+charts.overrides+'</Types>')],
 ["_rels/.rels",xml('<Relationships xmlns="'+PKG+'"><Relationship Id="rId1" Type="'+REL+'/officeDocument" Target="xl/workbook.xml"/></Relationships>')],
 ["xl/workbook.xml",xml('<workbook xmlns="'+NS+'" xmlns:r="'+REL+'"><bookViews><workbookView/></bookViews><sheets>'+sheets.map(s=>'<sheet name="'+esc(s.name)+'" sheetId="'+s.id+'" r:id="rId'+s.id+'"/>').join("")+'</sheets></workbook>')],
 ["xl/_rels/workbook.xml.rels",xml('<Relationships xmlns="'+PKG+'">'+sheets.map(s=>'<Relationship Id="rId'+s.id+'" Type="'+REL+'/worksheet" Target="worksheets/sheet'+s.id+'.xml"/>').join("")+'<Relationship Id="rId'+(sheets.length+1)+'" Type="'+REL+'/styles" Target="styles.xml"/></Relationships>')],
 ["xl/styles.xml",xml('<styleSheet xmlns="'+NS+'"><fonts count="2"><font><sz val="11"/><name val="Calibri"/><color rgb="FF18252C"/></font><font><b/><sz val="11"/><name val="Calibri"/><color rgb="FFFFFFFF"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF234C64"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment horizontal="right"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>')],
 ...tables.map((t,i)=>["xl/worksheets/sheet"+(i+1)+".xml",worksheet(t.rows,t.name,comprehensive,i===0&&charts.drawing)]),
 ...charts.parts
 ];
 return zip(files);
}
