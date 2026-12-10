// Pure integration boundary; never authorizes a workout write or replaces the batch store.
import {createTimer} from "./durable-guidance-timer.fixture.mjs";
export function bindDownloadedTimer({scope,batch,sessionId,lineId,bout,timerId,phases,now}){
 if(!batch||batch.sealed||batch.conflict||!Number.isSafeInteger(now)||now<0)throw Error("batch unavailable");
 const entries=[{packet:batch.packet,localPaused:batch.localPaused},...(batch.additional??[])];
 const matches=entries.filter(e=>e.packet?.sessionId===sessionId);
 if(matches.length!==1)throw Error("session identity");
 const {packet:p,localPaused}=matches[0];
 if(localPaused!==false||!["tenant","subject","device","epoch"].every(k=>p.scope?.[k]===scope?.[k]))throw Error("scope or pause");
 if(!Number.isSafeInteger(p.downloadedAt)||p.downloadedAt<0||![1,7].includes(p.captureDays??1)||now<p.downloadedAt||now-p.downloadedAt>(p.captureDays??1)*86400000)throw Error("expired");
 if(!Number.isSafeInteger(p.baseVersion)||p.baseVersion<0||!Number.isSafeInteger(bout)||bout<1)throw Error("identity");
 if(!p.sequence?.some(t=>t.lineId===lineId&&t.bout===bout)||p.lines?.filter(l=>l.id===lineId).length!==1)throw Error("unknown bout");
 const commands=batch.commands.filter(c=>c.sessionId===sessionId);
 if(!(p.wasStarted||commands.some(c=>c.type==="start"))||commands.some(c=>c.type==="close"||c.type==="record"&&c.lineId===lineId&&c.bout===bout))throw Error("session not active or bout recorded");
 // Include version and download timestamp; retired packets cannot reuse the same binding.
 const packet="fixture-packet-"+p.baseVersion+"-"+p.downloadedAt;
 return createTimer({...scope,packet,session:sessionId,line:lineId,bout,timer:timerId},phases);
}
