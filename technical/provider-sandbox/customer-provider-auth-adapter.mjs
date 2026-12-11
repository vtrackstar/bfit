// Hosted Auth REST adapter. No service-role credentials or browser token storage.
// The host must enforce admission and rate limits before calling begin.
const BASE="https://plymigufepnnlzgybpuh.supabase.co/auth/v1";
const ORIGIN="https://bfit-app.trainwithbfit.workers.dev";
export function createCustomerProviderAuth({enabled=false,publishableKey,fetcher=fetch}={}){
 if(enabled!==true)return Object.freeze({begin:async()=>false,revoke:async()=>false});
 if(!/^sb_publishable_[A-Za-z0-9_-]{8,200}$/.test(publishableKey??"")||typeof fetcher!=="function")throw Error("private provider configuration");
 const post=(url,body,authorization)=>fetcher(url,{method:"POST",headers:{apikey:publishableKey,accept:"application/json",...(body===null?{}:{"content-type":"application/json"}),...(authorization?{authorization}:{})},...(body===null?{}:{body:JSON.stringify(body)}),redirect:"error",cache:"no-store",signal:AbortSignal.timeout(5000)});
 return Object.freeze({
  async begin({email,kind,challenge,redirectTo}={}){
   try{
    if(typeof email!=="string"||email.length>254||!/^\S+@[^\s@]+\.[^\s@]+$/.test(email)||!["established-sign-in","first-enrollment"].includes(kind)||! /^[A-Za-z0-9_-]{43}$/.test(challenge))return false;
    const callback=new URL(redirectTo);
    if(callback.origin!==ORIGIN||callback.pathname!=="/bfit/api/customer-auth/callback"||callback.hash||callback.username||callback.password||[...callback.searchParams.keys()].length!==1||! /^[a-f0-9]{64}$/.test(callback.searchParams.get("state")??""))return false;
    const url=new URL(BASE+"/otp");url.searchParams.set("redirect_to",callback.href);
    const r=await post(url.href,{email,create_user:kind==="first-enrollment",code_challenge:challenge,code_challenge_method:"s256"},null);
    if(r.body)void r.body.cancel().catch(()=>{});
    return r.status===200&&!r.redirected;
   }catch{return false;}
  },
  async revoke(authorization){
   try{
    if(typeof authorization!=="string"||authorization.length>8200||!/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(authorization))return false;
    const r=await post(BASE+"/logout?scope=local",null,authorization);
    if(r.body)void r.body.cancel().catch(()=>{});
    return r.status===204&&!r.redirected;
   }catch{return false;}
  }
 });
}
