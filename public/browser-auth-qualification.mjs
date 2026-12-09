// Isolated sandbox browser authentication candidate. Not part of the app build.
export const issuer="https://plymigufepnnlzgybpuh.supabase.co/auth/v1";
export const checks=["unauthenticatedRejected","passwordSignIn","verifiedUser","localLogout","refreshRejectedAfterLogout"];
const validToken=t=>typeof t==="string"&&t.length>=20&&t.length<=8192&&/^[A-Za-z0-9_.-]+$/.test(t);
const validRefresh=t=>typeof t==="string"&&t.length>=10&&t.length<=2048&&/^[A-Za-z0-9_-]+$/.test(t);
export async function qualify({key,email,password,confirmed},transport=fetch){
 const result=Object.fromEntries(checks.map(k=>[k,false]));
 result.trainingWrites=false;result.releaseAdmission=false;result.cleanupUncertain=false;
 if(confirmed!==true||typeof key!=="string"||!/^sb_publishable_[A-Za-z0-9_-]{12,200}$/.test(key)||typeof email!=="string"||email.length<3||email.length>254||!email.includes("@")||typeof password!=="string"||password.length<1||password.length>1024)return result;
 let access,refresh,attempted=false;
 async function call(path,method="GET",body,token){
  const headers={apikey:key,Accept:"application/json"};
  if(body!==undefined)headers["Content-Type"]="application/json";
  if(token)headers.Authorization="Bearer "+token;
  const response=await transport(issuer+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body),credentials:"omit",cache:"no-store",redirect:"error",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(10000)});
  if(response.url!==issuer+path||response.redirected)throw Error("Unexpected response");
  let data=null;
  if(response.status===200&&path!=="/logout?scope=local"){
   if(!response.headers.get("content-type")?.toLowerCase().includes("application/json"))throw Error("Unexpected response");
   const reader=response.body.getReader();let total=0;const decoder=new TextDecoder("utf-8",{fatal:true});let raw="";
   try{for(;;){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>65536){await reader.cancel();throw Error("Response limit");}raw+=decoder.decode(value,{stream:true});}raw+=decoder.decode();}finally{reader.releaseLock();}
   data=JSON.parse(raw);if(!data||typeof data!=="object"||Array.isArray(data))throw Error("Unexpected response");
  }
  return {status:response.status,data};
 }
 try{
  const pre=await call("/user");result.unauthenticatedRejected=[401,403].includes(pre.status);
  if(!result.unauthenticatedRejected)return result;
  attempted=true;
  const login=await call("/token?grant_type=password","POST",{email,password});
  if(login.status!==200)return result;
  const d=login.data;
  if(validToken(d.access_token))access=d.access_token;
  if(validRefresh(d.refresh_token))refresh=d.refresh_token;
  if(!access||!refresh||d.token_type?.toLowerCase()!=="bearer")return result;
  result.passwordSignIn=true;
  const user=await call("/user","GET",undefined,access);
  result.verifiedUser=user.status===200&&typeof user.data?.id==="string"&&user.data.id===d.user?.id&&user.data.is_anonymous===false&&typeof user.data.email_confirmed_at==="string"&&!!user.data.email_confirmed_at;
 }catch{}finally{
  if(access){
   try{result.localLogout=(await call("/logout?scope=local","POST",undefined,access)).status===204;}catch{}
   if(result.localLogout&&refresh){
    try{const r=await call("/token?grant_type=refresh_token","POST",{refresh_token:refresh});result.refreshRejectedAfterLogout=[400,401,403].includes(r.status);
     if(r.status===200&&validToken(r.data?.access_token)){try{await call("/logout?scope=local","POST",undefined,r.data.access_token);}catch{}}
    }catch{}
   }
  }
  result.cleanupUncertain=attempted&&(!result.localLogout||!result.refreshRejectedAfterLogout);
 }
 return result;
}
