// Exact source candidate for 5K timer checkpoint and pending-recovery save failure.
// No transactional authority, persistent draft or production release claim.
export function transform5KCheckpoint(source){
 const replace=(a,b)=>{if(source.split(a).length!==2)throw Error("5K anchor drift: "+a.slice(0,80));source=source.replace(a,b);};
 const line=(prefix,next)=>{const a=source.split("\n").filter(l=>l.startsWith(prefix));if(a.length!==1)throw Error("5K line drift "+prefix);source=source.replace(a[0],next);};
 const section=(a,b,next)=>{const i=source.indexOf(a),j=source.indexOf(b,i+1);if(i<0||j<i)throw Error("5K section drift");source=source.slice(0,i)+next+"\n"+source.slice(j);};
 replace("blockedRaw=null,storedRaw=null;","blockedRaw=null,storedRaw=null,unconfirmedRaw=null;");
 line("function save()",`function holdUnconfirmed(raw){
  if(unconfirmedRaw===null)unconfirmedRaw=raw;
  if(blockedRaw===null){try{blockedRaw=localStorage.getItem(key)??storedRaw??"null";}catch{blockedRaw=storedRaw??"null";}}
  if(running)stop();render();
  let b=$("exportUnconfirmed");if(!b){b=document.createElement("button");b.id="exportUnconfirmed";b.type="button";b.textContent="Download unconfirmed action";$("backupReview").append(b);b.onclick=()=>{const u=URL.createObjectURL(new Blob([JSON.stringify({kind:"bfit-unconfirmed-5k-review",snapshot:JSON.parse(unconfirmedRaw)})],{type:"application/json"})),a=document.createElement("a");a.href=u;a.download="bfit-5k-unconfirmed-review.json";a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);};}
  $("exportOriginal").textContent="Download last observed backup";
  msg("Save outcome needs review. The timer is stopped. Keep both records and do not repeat this workout until you review them.");
 }
 function save(){
  const raw=JSON.stringify(data);
  if(unconfirmedRaw!==null)return false;
  if(!currentRecord()){holdUnconfirmed(raw);return false;}
  try{localStorage.setItem(key,raw);if(localStorage.getItem(key)!==raw)throw Error("Readback unavailable");storedRaw=raw;return true;}
  catch(e){holdUnconfirmed(raw);return false;}
 }`);
 section("function tick(){","function nextPanel()",`function tick(){if(!running||!data.active)return blockedRaw===null;if(!currentRecord()||ledgerStatus().blocked||data.state?.paused){stop();render();return false;}const a=data.active,oldIndex=a.index,now=performance.now();let delta=Math.max(0,(now-lastTick)/1000);lastTick=now;
 if(delta>5){stop();if(!save())return false;msg("Your timer paused while this page was inactive. Keep the screen on and tap Start or resume when ready.");return true;}
 while(delta>0&&a.index<a.phases.length){const p=a.phases[a.index],used=a.actual[a.index]??0,n=Math.min(delta,p.sec-used);a.actual[a.index]=used+n;delta-=n;if(a.actual[a.index]>=p.sec-.00001){a.actual[a.index]=p.sec;a.index++;}}
 const finished=a.index>=a.phases.length;if(finished){a.finished=true;stop();}
 if(!save())return false;
 if(a.index!==oldIndex)tone();if(finished){render();goNext();}paintTimer();return true;
 }`);
 line('$("pause").onclick=', '$("pause").onclick=()=>{if(!tick())return;stop();save();};');
 line('$("finish").onclick=', '$("finish").onclick=()=>{if(!tick()||!currentRecord())return;stop();if(!data.active)return;if(totals(data.active).totalSec===0){data.active=null;if(!save())return;render();msg("Workout cancelled. Choose a workout when ready.");return;}data.active.finished=true;if(!save())return;render();goNext();};');
 line('document.addEventListener("visibilitychange"', 'document.addEventListener("visibilitychange",()=>{if(document.hidden&&running){if(!tick())return;stop();save();}});');
 // Bound manual paths: no successful navigation if durable write/readback is unconfirmed.
 replace('data.state=s;save();render();goNext();});','data.state=s;if(!save())return;render();goNext();});');
 replace('}save();render();if(d.workout||d.action==="reassess"||data.state.paused)goNext();});','}if(!save())return;render();if(d.workout||d.action==="reassess"||data.state.paused)goNext();});');
 replace('data.active=null;}save();render();goNext();});','data.active=null;}if(!save())return;render();goNext();});');
 replace('data.pending=null;save();render();goNext();});','data.pending=null;if(!save())return;render();goNext();});');
 replace('data.active=null;data.pending=null;save();render();goNext();return true;','data.active=null;data.pending=null;if(!save())return true;render();goNext();return true;');
 replace('data.active=null;save();render();msg("Workout cancelled. Choose a workout when ready.");};','data.active=null;if(!save())return;render();msg("Workout cancelled. Choose a workout when ready.");};');
 return source;
}
