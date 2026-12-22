// Explicit loopback-only diagnostic connection to the parent rehearsal; no persistent storage.
export function connectPreview(domain){
 if(!["diary","habit"].includes(domain)||location.protocol!=="http:"||location.hostname!=="127.0.0.1"||window.parent===window||new URLSearchParams(location.search).get("shared")!=="1")return null;
 try{
  if(parent.location.origin!==location.origin||!parent.location.pathname.endsWith("/technical/nutrition/full-session-preview.html"))return null;
  const api=parent.bfitFullSample;
  return api?.connect(window,domain)??null;
 }catch{return null;}
}
