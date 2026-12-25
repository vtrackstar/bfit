import assert from "node:assert/strict";
import {mkdirSync,writeFileSync} from "node:fs";
import {buildPlusReport} from "./plus-report.mjs";
import {renderReportPdf} from "./plus-report-pdf.mjs";
const period={startDay:"2026-12-01",endDay:"2027-01-01"},stamp="2026-12-05T11:00:00.000Z";
const input={status:"ready",revision:42,attempts:[{id:"private-id",status:"completed",startedAt:"2026-12-05T10:00:00.000Z",completedAt:stamp,entries:[{reps:5,load:100,loadUnit:"lb",loadBasis:"combined",sideBasis:"total",recordedAt:stamp,notes:"DO_NOT_EXPORT"}]}]};
for(const [name,data] of [["populated",input],["empty",{...input,attempts:[]}]]){
 const report=buildPlusReport(data,period),bytes=renderReportPdf(report),pdf=new TextDecoder().decode(bytes);
 assert(pdf.startsWith("%PDF-1.4"));assert(pdf.endsWith("%%EOF\n"));assert.deepEqual(bytes,renderReportPdf(report));assert(!/private-id|DO_NOT_EXPORT/.test(pdf));
 const start=Number(pdf.match(/startxref\n(\d+)\n%%EOF/)[1]);assert.equal(pdf.slice(start,start+4),"xref");
 const lines=pdf.slice(start).split("\n"),count=Number(lines[1].split(" ")[1]);
 for(let i=1;i<count;i++){const offset=Number(lines[i+2].slice(0,10));assert(pdf.slice(offset).startsWith(i+" 0 obj\n"));}
 for(const match of pdf.matchAll(/<< \/Length (\d+) >>\nstream\n([\s\S]*?)endstream/g))assert.equal(match[2].length,Number(match[1]));
 assert.match(pdf,/Coverage and interpretation/);
 mkdirSync("artifacts/plus-report-candidate",{recursive:true});writeFileSync("artifacts/plus-report-candidate/local-"+name+".pdf",bytes);
}
assert.throws(()=>renderReportPdf({status:"unavailable"}));
console.log("Local PDF download: deterministic byte offsets, stream lengths, populated/empty and privacy checks passed");
