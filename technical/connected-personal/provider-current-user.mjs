import {strictAuthJson} from "./strict-auth-json.mjs";
// Adapted from the existing private provider-auth-http.mjs contract,
// pinned historical blob aebcf48338083cdf1592228ccd05dcacf3ede935.
// Auth server validates the bearer; unverified decoded claims never authorize.
// No SDK, browser credentials, new Auth store or host routes.
const issuerPattern=/^https:\/\/[a-z0-9]+\.supabase\.co\/auth\/v1$/;
const tokenPattern=/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
const decode=p=>{
  const raw=Uint8Array.from(atob(p.replace(/-/g,"+").replace(/_/g,"/")),x=>x.charCodeAt(0));
  return strictAuthJson(new TextDecoder("utf-8",{fatal:true}).decode(raw));
};
export function createProviderCurrentUser({enabled=false,issuer,publishableKey,fetcher=fetch,timeoutMs=5000}={}){
  if(enabled!==true)return async()=>null;
  if(!issuerPattern.test(issuer??"")||!/^sb_publishable_[A-Za-z0-9_-]{8,200}$/.test(publishableKey??"")||
     typeof fetcher!=="function"||!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>5000)throw Error("private provider configuration");
  return async token=>{
    let timer,reader,controller;
    try{
      if(typeof token!=="string"||token.length>8192||!tokenPattern.test(token))return null;
      const [h,p]=token.split("."),header=decode(h),claims=decode(p);
      if(header?.alg!=="ES256"||["jku","x5u","crit","jwk"].some(k=>Object.hasOwn(header,k))||
          claims?.iss!==issuer||claims.aud!=="authenticated"||claims.role!=="authenticated"||claims.is_anonymous!==false)return null;
      controller=new AbortController();
      const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error("timeout"));},timeoutMs);});
      const response=await Promise.race([fetcher(issuer+"/user",{method:"GET",headers:{apikey:publishableKey,authorization:"Bearer "+token,accept:"application/json"},redirect:"error",cache:"no-store",signal:controller.signal}),deadline]);
      if(!response||response.status!==200||response.redirected||response.headers.has("set-cookie")||
          response.headers.get("content-type")?.split(";")[0].trim().toLowerCase()!=="application/json"||!response.body)return null;
      reader=response.body.getReader();const chunks=[];let n=0;
      for(;;){const part=await Promise.race([reader.read(),deadline]);if(part.done)break;
        if(!(part.value instanceof Uint8Array))return null;
        n+=part.value.byteLength;if(n>32768)return null;chunks.push(part.value);}
      const bytes=new Uint8Array(n);let offset=0;
      for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
      const user=strictAuthJson(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
      if(user?.id!==claims.sub)return null;
      // Only return claims AFTER the exact bearer was accepted by provider /user.
      // This does not establish live session eligibility; caller must consult DB.
      return {claims,user};
    }catch{return null;}finally{
      clearTimeout(timer);controller?.abort();
      if(reader){void reader.cancel().catch(()=>{});try{reader.releaseLock();}catch{}}
    }
  };
}
