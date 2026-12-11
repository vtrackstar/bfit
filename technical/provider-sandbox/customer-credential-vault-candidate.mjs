// Private SQLite credential vault candidate. No route, hosting or key provisioning.
// All callers are trusted server code. A separately qualified shared storage
// binding and nonextractable key are required. No plaintext in SQL parameters.
// Pending generations never return to ready after a restart. Tombstones are
// retained; capacity exhaustion holds instead of pruning or reusing identity.
const F=["ref","account","subject","session","generation","issuedAt","expiresAt","localUntil"];
const hex=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const uuid=x=>typeof x==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);
const int=x=>Number.isSafeInteger(x)&&x>=0;
const exact=(v,k)=>v!==null&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const valid=b=>exact(b,F)&&hex(b.ref)&&[b.account,b.subject,b.session].every(uuid)&&b.account!==b.subject&&[b.generation,b.issuedAt,b.expiresAt,b.localUntil].every(int)&&b.generation<Number.MAX_SAFE_INTEGER&&b.expiresAt>b.issuedAt&&b.expiresAt-b.issuedAt<=3600;
const same=(a,b)=>valid(a)&&valid(b)&&F.every(k=>a[k]===b[k]);
const auth=x=>typeof x==="string"&&x.length<=8200&&/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(x);
const refresh=x=>typeof x==="string"&&/^(?:[a-z0-9]{12}|[A-Za-z0-9_-]{13,512})$/.test(x);
const pair=v=>exact(v,["binding","authorization","refreshToken"])&&valid(v.binding)&&auth(v.authorization)&&refresh(v.refreshToken);
const enc=new TextEncoder(),dec=new TextDecoder("utf-8",{fatal:true});
const aad=b=>enc.encode(JSON.stringify(["bfit-customer-credential-v1",...F.map(k=>b[k])]));
const bytes=v=>v instanceof ArrayBuffer?new Uint8Array(v):ArrayBuffer.isView(v)?new Uint8Array(v.buffer,v.byteOffset,v.byteLength):null;
const eq=(a,b)=>a&&b&&a.length===b.length&&a.every((x,i)=>x===b[i]);
export function createCustomerCredentialVault({storage,key,clock=()=>Math.floor(Date.now()/1000),capacity=1000}={}){
 if(typeof storage?.sql?.exec!=="function"||typeof storage.transactionSync!=="function"||typeof clock!=="function"||!int(capacity)||capacity<1||capacity>10000||key?.type!=="secret"||key.extractable!==false||key.algorithm?.name!=="AES-GCM"||key.algorithm?.length!==256||!key.usages?.includes("encrypt")||!key.usages?.includes("decrypt"))throw Error("private vault configuration");
 const q=(s,...a)=>storage.sql.exec(s,...a).toArray(),tx=f=>storage.transactionSync(f);
 const now=()=>{const t=clock();if(!int(t))throw Error("clock");return t;};
 tx(()=>q("CREATE TABLE IF NOT EXISTS customer_credential (ref TEXT PRIMARY KEY NOT NULL CHECK(length(ref)=64),account TEXT NOT NULL,subject TEXT NOT NULL,session TEXT NOT NULL,generation INTEGER NOT NULL,issuedAt INTEGER NOT NULL,expiresAt INTEGER NOT NULL,localUntil INTEGER NOT NULL,state TEXT NOT NULL CHECK(state IN ('ready','pending','retired')),nonce BLOB,ciphertext BLOB,UNIQUE(subject,session),CHECK((state='retired' AND nonce IS NULL AND ciphertext IS NULL) OR (state IN ('ready','pending') AND nonce IS NOT NULL AND length(nonce)=12 AND ciphertext IS NOT NULL AND length(ciphertext) BETWEEN 17 AND 9000))) STRICT"));
 function read(ref){
  const rows=q("SELECT * FROM customer_credential WHERE ref=?",ref);
  if(!rows.length)return null;
  if(rows.length!==1)throw Error("row");
  const r=rows[0],b=Object.fromEntries(F.map(k=>[k,r[k]]));
  if(!valid(b)||!["ready","pending","retired"].includes(r.state))throw Error("shape");
  const nonce=bytes(r.nonce),ciphertext=bytes(r.ciphertext);
  if(r.state!=="retired"&&(nonce?.length!==12||!ciphertext||ciphertext.length<17||ciphertext.length>9000))throw Error("cipher");
  return {binding:b,state:r.state,nonce:nonce&&new Uint8Array(nonce),ciphertext:ciphertext&&new Uint8Array(ciphertext)};
 }
 const matches=(r,b,state,t)=>r&&same(r.binding,b)&&r.state===state&&t>=b.issuedAt&&t<b.localUntil;
 async function seal(v){
  const nonce=crypto.getRandomValues(new Uint8Array(12));
  const ciphertext=new Uint8Array(await crypto.subtle.encrypt({name:"AES-GCM",iv:nonce,additionalData:aad(v.binding),tagLength:128},key,enc.encode(JSON.stringify({authorization:v.authorization,refreshToken:v.refreshToken}))));
  if(ciphertext.length>9000)throw Error("bound");
  return {nonce,ciphertext};
 }
 async function open(r){
  const raw=await crypto.subtle.decrypt({name:"AES-GCM",iv:r.nonce,additionalData:aad(r.binding),tagLength:128},key,r.ciphertext);
  const v=JSON.parse(dec.decode(raw));if(!exact(v,["authorization","refreshToken"])||!auth(v.authorization)||!refresh(v.refreshToken))throw Error("credential");
  return v;
 }
 function retire(b){
  if(!valid(b))return false;
  return tx(()=>{
   const r=read(b.ref);
   if(!r||!same(r.binding,b)||r.state!=="pending")return false;
   return q("UPDATE customer_credential SET state='retired',nonce=NULL,ciphertext=NULL WHERE ref=? AND generation=? AND state='pending' RETURNING ref",b.ref,b.generation).length===1;
  });
 }
 return Object.freeze({
  async create(v){
   try{
    if(!pair(v)||v.binding.generation!==0)return false;
    v=structuredClone(v);const b=v.binding,start=now();
    if(b.issuedAt>start||start-b.issuedAt>60||b.expiresAt<=start||b.localUntil<=start||b.localUntil-start>86400)return false;
    const s=await seal(v);
    return tx(()=>{
     const t=now();if(t<start||t>=Math.min(b.expiresAt,b.localUntil)||t-b.issuedAt>60||q("SELECT count(*) n FROM customer_credential")[0].n>=capacity)return false;
     return q("INSERT INTO customer_credential(ref,account,subject,session,generation,issuedAt,expiresAt,localUntil,state,nonce,ciphertext) VALUES(?,?,?,?,?,?,?,?,'ready',?,?) ON CONFLICT DO NOTHING RETURNING ref",...F.map(k=>b[k]),s.nonce,s.ciphertext).length===1;
    });
   }catch{return false;}
  },
  async get(ref){
   try{
    if(!hex(ref))return null;
    const r=tx(()=>read(ref)),t=now();
    if(!r||!matches(r,r.binding,"ready",t)||t>=r.binding.expiresAt||t-r.binding.issuedAt>300)return null;
    const v=await open(r);
    return tx(()=>{const n=read(ref),after=now();return after>=t&&matches(n,r.binding,"ready",after)&&after<r.binding.expiresAt&&after-r.binding.issuedAt<=300&&eq(n.nonce,r.nonce)&&eq(n.ciphertext,r.ciphertext)?{binding:r.binding,authorization:v.authorization}:null;});
   }catch{return null;}
  },
  async reserve(b){
   if(!valid(b))return null;
   b=structuredClone(b);let owned=false;
   try{
    const r=tx(()=>{
     const r=read(b.ref);if(!matches(r,b,"ready",now()))return null;
     if(q("UPDATE customer_credential SET state='pending' WHERE ref=? AND generation=? AND state='ready' RETURNING ref",b.ref,b.generation).length!==1)throw Error("reservation");
     return r;
    });
    if(!r)return null;owned=true;
    const v=await open(r);
    const ok=tx(()=>{const n=read(b.ref);return matches(n,b,"pending",now())&&eq(n.nonce,r.nonce)&&eq(n.ciphertext,r.ciphertext);});
    if(!ok)throw Error("reservation lost");
    return {binding:b,refreshToken:v.refreshToken};
   }catch{if(owned)try{retire(b);}catch{}return null;}
  },
  async commit(b,next){
   try{
    if(!valid(b)||!pair(next))return false;
    b=structuredClone(b);next=structuredClone(next);const n=next.binding,start=now();
    if(!["ref","account","subject","session","localUntil"].every(k=>n[k]===b[k])||n.generation!==b.generation+1||n.issuedAt<=b.issuedAt||n.issuedAt>start||start-n.issuedAt>60||start>=Math.min(n.expiresAt,n.localUntil))return false;
    const r=tx(()=>read(b.ref));if(!matches(r,b,"pending",start))return false;
    const old=await open(r);if(old.refreshToken===next.refreshToken)return false;
    const s=await seal(next);
    return tx(()=>{
     const cur=read(b.ref),t=now();
     if(t<start||!matches(cur,b,"pending",t)||t>=n.expiresAt||t-n.issuedAt>60||!eq(cur.nonce,r.nonce)||!eq(cur.ciphertext,r.ciphertext))return false;
     return q("UPDATE customer_credential SET generation=?,issuedAt=?,expiresAt=?,state='ready',nonce=?,ciphertext=? WHERE ref=? AND generation=? AND state='pending' RETURNING ref",n.generation,n.issuedAt,n.expiresAt,s.nonce,s.ciphertext,b.ref,b.generation).length===1;
    });
   }catch{return false;}
  },
  async retire(b){try{return retire(b);}catch{return false;}},
  async revoke(ref){
   // Explicit server-authorized logout for an exact opaque reference. Wins
   // against any in-flight generation. No browser-callable ref lookup.
   if(!hex(ref))return false;
   try{return tx(()=>q("UPDATE customer_credential SET state='retired',nonce=NULL,ciphertext=NULL WHERE ref=? AND state<>'retired' RETURNING ref",ref).length===1);}catch{return false;}
  }
 });
}
