// Server-side Supabase email PKCE delivery. Only explicit first enrollment
// permits provider user creation. Provider errors never reveal user existence.
export function createHostedProviderEmail({issuer,publishableKey,origin,fetcher=fetch}={}){
 if(!/^https:\/\/[a-z0-9]+\.supabase\.co\/auth\/v1$/.test(issuer??"")||!/^sb_publishable_[A-Za-z0-9_-]{8,200}$/.test(publishableKey??"")||new URL(origin).origin!==origin)throw Error("provider email configuration");
 async function post(path,body,authorization){
  let r;
  try{
   r=await fetcher(issuer+path,{method:"POST",headers:{apikey:publishableKey,"content-type":"application/json",accept:"application/json",...(authorization?{authorization}:{})},body:JSON.stringify(body),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(5000)});
   return !r.redirected&&(r.status===200||r.status===204)&&!r.headers.has("set-cookie");
  }catch{return false;}finally{try{await r?.body?.cancel();}catch{}}
 }
 return Object.freeze({
  begin:async p=>{
   try{
    const u=new URL(p.redirectTo);
    if(u.origin!==origin||u.pathname!=="/bfit/api/customer-auth/callback"||u.hash||u.username||u.password||[...u.searchParams.keys()].length!==1||!/^[a-f0-9]{64}$/.test(u.searchParams.get("state")??"")||!["first-enrollment","established-sign-in"].includes(p.kind)||typeof p.email!=="string"||p.email.length>254||!/^\S+@[^\s@]+\.[^\s@]+$/.test(p.email)||! /^[A-Za-z0-9_-]{43}$/.test(p.challenge))return false;
    return post("/otp?redirect_to="+encodeURIComponent(u.href),{email:p.email,create_user:p.kind==="first-enrollment",code_challenge:p.challenge,code_challenge_method:"s256"});
   }catch{return false;}
  },
  revoke:async authorization=>typeof authorization==="string"&&authorization.length<=8200&&/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(authorization)?post("/logout?scope=local",{},authorization):false
 });
}
