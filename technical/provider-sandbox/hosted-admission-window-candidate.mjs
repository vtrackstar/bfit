// Server-only deadline calculation. Not an issuer, client endpoint or
// authorization proof. Input must be the fresh same-bearer adapter closure.
const ISSUER="https://plymigufepnnlzgybpuh.supabase.co/auth/v1";
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const exact=(v,keys)=>v!==null&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
function valid(c){
 return exact(c,["subject","session","issuer","issuedAt","expiresAt","checkedAt","qaSessionVerified","releaseAdmission"])
 &&typeof c.subject==="string"&&UUID.test(c.subject)&&typeof c.session==="string"&&UUID.test(c.session)
 &&c.issuer===ISSUER&&c.qaSessionVerified===true&&c.releaseAdmission===false
 &&[c.issuedAt,c.expiresAt,c.checkedAt].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=Math.floor(Number.MAX_SAFE_INTEGER/1000))
 &&c.issuedAt<=c.checkedAt&&c.checkedAt<c.expiresAt&&c.checkedAt-c.issuedAt<=300&&c.expiresAt-c.issuedAt<=3600;
}
export async function boundedAdmissionWindow(session,{clock=Date.now,ttlMs=30000}={}){
 // A narrow, bounded fixture policy; actual signer must also use locked
 // database context and provider-verified identity. No caller-supplied clock.
 try{
  if(!Number.isSafeInteger(ttlMs)||ttlMs<1||ttlMs>30000||!valid(session?.context)||typeof session.recheck!=="function")return null;
  const before=clock();if(!Number.isSafeInteger(before)||before<0)return null;
  const first=session.context;
  const fresh=await session.recheck();
  const now=clock();if(!Number.isSafeInteger(now)||now<before||!valid(fresh))return null;
  for(const field of ["subject","session","issuer","issuedAt","expiresAt"])if(first[field]!==fresh[field])return null;
  if(fresh.checkedAt<first.checkedAt||fresh.checkedAt!==Math.floor(now/1000))return null;
  const expires=Math.min(now+ttlMs,fresh.expiresAt*1000,(fresh.issuedAt+300)*1000);
  if(!Number.isSafeInteger(expires)||expires<=now)return null;
  return Object.freeze({subject:fresh.subject,session:fresh.session,issuedAt:now,expiresAt:expires});
 }catch{return null;}
}
