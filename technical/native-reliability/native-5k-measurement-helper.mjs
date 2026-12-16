// Derive the ordinary measurement decision from the exact native log handler.
// Feature-specific assessment/pace segments remain separately gated.
export function nativeMeasurementHelper(native){
 const a=native.indexOf('const a=data.active,t=totals(a);const m=measurement();'),b=native.indexOf('if(record.check.symptoms!=="none")',a);
 if(a<0||b<a)throw Error("Native measurement decision unavailable");
 let c=native.slice(a,b);
 const rep=(x,y)=>{if(c.split(x).length!==2)throw Error("Native measurement anchor "+x);c=c.replace(x,y);};
 rep("const a=data.active,t=totals(a);const m=measurement();","const t=totals(a);const m=args.measurement??null;");
 rep('$("done").checked','args.done');
 rep('val("effort")','args.effort');
 rep('val("postSymptoms")','args.symptoms');
 rep('...segmentDetails(a),','');
 rep('$("representative").checked','args.representative');
 return 'function measurementRecord(a,args){if(a.decision.feature||args.symptoms!=="none"||!["easy","comfortable","hardLate","hardEarly","incomplete"].includes(args.effort)||typeof args.done!=="boolean"||typeof args.representative!=="boolean")throw Error("Ordinary native measurement required");'+c+'return {record,details};}';
}
