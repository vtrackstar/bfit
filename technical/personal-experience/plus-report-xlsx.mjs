// Minimal deterministic OOXML workbook, stored ZIP, no formulas, macros,
// external links or embedded raw records. Isolated candidate only.
import {escapeReportXml as esc} from "./plus-report.mjs";
const enc=new TextEncoder(),xml=s=>enc.encode('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+s);
const NS="http://schemas.openxmlformats.org/spreadsheetml/2006/main",REL="http://schemas.openxmlformats.org/officeDocument/2006/relationships",PKG="http://schemas.openxmlformats.org/package/2006/relationships";
const col=n=>String.fromCharCode(65+n);
function worksheet(rows){
 return xml('<worksheet xmlns="'+NS+'"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="1" width="48" customWidth="1"/><col min="2" max="6" width="25" customWidth="1"/></cols><sheetData>'+rows.map((row,r)=>'<row r="'+(r+1)+'">'+row.map((v,c)=>{
 const ref=col(c)+(r+1);
 if(typeof v==="number"){if(!Number.isFinite(v))throw Error("Invalid number");return '<c r="'+ref+'"><v>'+v+'</v></c>';}
 return '<c r="'+ref+'" t="inlineStr"><is><t xml:space="preserve">'+esc(v)+'</t></is></c>';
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
 const sheets=report.tables.map((t,i)=>({name:t.name,id:i+1}));
 const files=[
 ["[Content_Types].xml",xml('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'+sheets.map(s=>'<Override PartName="/xl/worksheets/sheet'+s.id+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join("")+'</Types>')],
 ["_rels/.rels",xml('<Relationships xmlns="'+PKG+'"><Relationship Id="rId1" Type="'+REL+'/officeDocument" Target="xl/workbook.xml"/></Relationships>')],
 ["xl/workbook.xml",xml('<workbook xmlns="'+NS+'" xmlns:r="'+REL+'"><bookViews><workbookView/></bookViews><sheets>'+sheets.map(s=>'<sheet name="'+esc(s.name)+'" sheetId="'+s.id+'" r:id="rId'+s.id+'"/>').join("")+'</sheets></workbook>')],
 ["xl/_rels/workbook.xml.rels",xml('<Relationships xmlns="'+PKG+'">'+sheets.map(s=>'<Relationship Id="rId'+s.id+'" Type="'+REL+'/worksheet" Target="worksheets/sheet'+s.id+'.xml"/>').join("")+'</Relationships>')],
 ...report.tables.map((t,i)=>["xl/worksheets/sheet"+(i+1)+".xml",worksheet(t.rows)])
 ];
 return zip(files);
}
