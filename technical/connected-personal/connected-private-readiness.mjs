// Server-only readiness client. Do not mount as a browser route or expose the secret.
// Caller supplies trusted fetch and AbortSignal.timeout; no automatic retry, publication or activation.
export async function verifyConnectedHostedReadiness(env,fetcher,makeSignal){
 const hold=()=>({status:"held",publicAdmission:false,releaseAdmission:false});
 try{
  const secret=env?.BFIT_PROXY_SECRET,key=env?.BFIT_CUSTOMER_PUBLISHABLE_KEY;
  if(!/^[a-f0-9]{64}$/.test(secret??"")||!/^sb_publishable_[A-Za-z0-9_-]{8,200}$/.test(key??"")||typeof fetcher!=="function"||typeof makeSignal!=="function")return hold();
  const signal=makeSignal(35000);
  if(!signal||signal.aborted)return hold();
  const r=await fetcher("https://plymigufepnnlzgybpuh.supabase.co/functions/v1/bfit-connected-personal",{method:"GET",headers:{"apikey":key,"x-bfit-proxy-secret":secret,"x-bfit-request-origin":"https://bfit-app.trainwithbfit.workers.dev","x-bfit-request-path":"/bfit/internal/connected-readiness"},redirect:"manual",cache:"no-store",signal});
  if(signal.aborted||r.status!==200||r.redirected||r.headers.has("location")||!/^application\/json(?:\s*;|$)/i.test(r.headers.get("content-type")??"")||!r.body?.getReader)return hold();
  const reader=r.body.getReader();let size=0,raw="";
  try{for(;;){const {done,value}=await reader.read();if(signal.aborted)return hold();if(done)break;if(!(value instanceof Uint8Array)||(size+=value.byteLength)>1024)return hold();for(const byte of value){if(byte>127)return hold();raw+=String.fromCharCode(byte);}}}finally{try{await reader.cancel()}catch{}}
  // The pinned Edge function emits this exact flat JSON serialization. Reject duplicate keys, escaped aliases, extra fields and stale response shapes.
  if(raw!==JSON.stringify({status:"hosted-connections-verified",protocol:2,lanes:5,publicAdmission:false,billingMounted:false,syncMounted:false}))return hold();
  const b=JSON.parse(raw);
  if(!b||Object.getPrototypeOf(b)!==Object.prototype||Object.keys(b).sort().join(",")!=="billingMounted,lanes,protocol,publicAdmission,status,syncMounted"||b.status!=="hosted-connections-verified"||b.protocol!==2||b.lanes!==5||b.publicAdmission!==false||b.billingMounted!==false||b.syncMounted!==false)return hold();
  return {status:"closed-gate-connections-verified",lanes:5,publicAdmission:false,billingMounted:false,syncMounted:false,releaseAdmission:false};
 }catch{return hold()}
}
