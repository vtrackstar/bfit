// Connected review UI transport. The authenticated host resolves the
// request-scoped owner authority, never caller-supplied identity or access.
import {restoreHistoricalCheckpoint} from "../workout-import/history-import-workflow.mjs";
import {historicalContinuationAvailability} from "../workout-import/history-ledger-candidate.mjs";
const exact=(v,keys)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const need=v=>{if(!v)throw Error("review required");};
const send=(v,status=200)=>new Response(JSON.stringify(v),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"private, no-store","x-content-type-options":"nosniff"}});
const held=(status=409)=>send({status:"review-required",releaseAdmission:false},status);
async function bounded(req){
 const reader=req.body?.getReader();need(reader);let total=0;const chunks=[];
 try{for(;;){const {done,value}=await reader.read();if(done)break;total+=value.length;need(total<=6000000);chunks.push(value);}
 const bytes=new Uint8Array(total);let off=0;for(const v of chunks){bytes.set(v,off);off+=v.length;}
 return JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
 }finally{try{await reader.cancel();}catch{}reader.releaseLock();}
}
export function createConnectedHistoryRoute({enabled=false,origin,catalog,resolveHistory,resolveReport}={}){
 if(enabled!==true)return async()=>held(503);
 if(typeof resolveHistory!=="function"||typeof origin!=="string"||new URL(origin).origin!==origin||!origin.startsWith("https://")&&!/^http:\/\/127\.0\.0\.1(?::\d+)?$/.test(origin)||!catalog)throw Error("connected host configuration");
 return async req=>{
  try{
   const u=new URL(req.url);if(u.origin!==origin||u.pathname!=="/bfit/api/connected-history"||u.search)return held(404);
   if(req.method!=="POST"||req.headers.get("origin")!==origin||req.headers.get("content-type")!=="application/json")return held(403);
   const api=await resolveHistory(req);if(!api)return held(401);
   const body=await bounded(req);need(exact(body,["action","args"]));const a=body.args;
   switch(body.action){
    case "compare":{
     need(exact(a,["sourceText"])&&typeof a.sourceText==="string"&&a.sourceText.length<=500000);
     const context=await api.comparison(),record=await api.records();need(context.historyRevision===record.ledger.revision);
     return send({status:"comparison-ready",context,availability:historicalContinuationAvailability(record.ledger,a.sourceText),releaseAdmission:false});
    }
    case "preview":{
     need(exact(a,["checkpoint","batchId","continuation"])&&typeof a.continuation==="boolean");
     const context=await api.comparison(),state=restoreHistoricalCheckpoint(a.checkpoint,catalog,context);
     return send({status:"review-ready",ticket:await api.preview(state,{batchId:a.batchId,continuation:a.continuation}),releaseAdmission:false});
    }
    case "save":{
     need(exact(a,["checkpoint","ticket","acknowledgePartial","confirmed"])&&a.confirmed===true&&typeof a.acknowledgePartial==="boolean");
     const context=await api.comparison(),state=restoreHistoricalCheckpoint(a.checkpoint,catalog,context);
     return send(await api.save(state,a.ticket,{confirmed:true,acknowledgePartial:a.acknowledgePartial}));
    }
    case "verify":
     need(exact(a,["receipt"]));return send(await api.verifySaved(a.receipt));
    case "summary":{
     need(exact(a,[]));const record=await api.records();
     const dates=record.ledger.batches.flatMap(b=>b.sessions.map(s=>s.date)).sort();
     if(!dates.length)return send({status:"history-ready",revision:record.ledger.revision,progress:{sessions:0,recordedDays:0,results:0},releaseAdmission:false});
     const progress=await api.progress({start:dates[0],end:dates.at(-1)}),again=await api.records();
     need(again.ledger.revision===record.ledger.revision);
     return send({status:"history-ready",revision:record.ledger.revision,progress,releaseAdmission:false});
    }
    case "insights":{
     need(typeof resolveReport==="function"&&exact(a,["endDay"])&&typeof a.endDay==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(a.endDay));
     const delivery=await resolveReport(req,api);
     const result=await delivery.prepare({format:"insights",scope:"comprehensive",endDay:a.endDay});
     need(result?.status==="prepared"&&result.format==="insights"&&result.view?.status==="ready");
     need(Number.isSafeInteger(result.remainingMs)&&result.remainingMs>0&&result.remainingMs<=60000);
     return send({...result.view,remainingMs:result.remainingMs});
    }
    case "report":{
     need(typeof resolveReport==="function"&&exact(a,["format","endDay"])&&["pdf","xlsx"].includes(a.format)&&typeof a.endDay==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(a.endDay));
     const delivery=await resolveReport(req,api);need(delivery);
     const result=await delivery.prepare({format:a.format,scope:"comprehensive",endDay:a.endDay});
     need(result?.status==="prepared"&&result.bytes instanceof Uint8Array&&result.bytes.length<=20000000&&/^bfit-training-review-[0-9-]+\.(pdf|xlsx)$/.test(result.filename));
     return new Response(result.bytes,{headers:{"content-type":result.mime,"content-disposition":'attachment; filename="'+result.filename+'"',"cache-control":"private, no-store","x-content-type-options":"nosniff"}});
    }
    default:return held(404);
   }
  }catch{return held();}
 };
}
