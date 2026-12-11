// Server-only short-lived QA access credential storage. No refresh tokens,
// password, public API, deployment, key provisioning or customer authority.
// A separately qualified secret-management binding must supply a nonextractable
// AES-GCM CryptoKey; the database never holds that key. Existing provider
// connector independently verifies the exact bearer on every use.
const hex=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const uuid=x=>typeof x==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);
const ms=x=>Number.isSafeInteger(x)&&x>=0;
const exact=(v,k)=>v!==null&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const authOk=x=>typeof x==="string"&&x.length<=8200&&/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(x);
const enc=new TextEncoder(),dec=new TextDecoder("utf-8",{fatal:true});
const aad=(ref,b)=>enc.encode(JSON.stringify(["bfit-qa-credential-v1",ref,b.account,b.subject,b.session,b.expiresAtMs]));
export function createQaCredentialVault({storage,key,qaAccount,qaSubject,clock=Date.now,capacity=100}={}){
 if(typeof storage?.sql?.exec!=="function"||typeof storage.transactionSync!=="function"||typeof clock!=="function"||!uuid(qaAccount)||!uuid(qaSubject)||qaAccount===qaSubject||!Number.isSafeInteger(capacity)||capacity<1||capacity>1000||key?.type!=="secret"||key.extractable!==false||key.algorithm?.name!=="AES-GCM"||key.algorithm?.length!==256||!key.usages?.includes("encrypt")||!key.usages?.includes("decrypt"))throw Error("private QA vault configuration required");
 const query=(s,...a)=>storage.sql.exec(s,...a).toArray(),txn=f=>storage.transactionSync(f);
 const now=()=>{const t=clock();if(!ms(t))throw Error("clock");return t;};
 const scope=b=>b&&b.account===qaAccount&&b.subject===qaSubject&&uuid(b.session)&&ms(b.expiresAtMs);
 txn(()=>{
  query("CREATE TABLE IF NOT EXISTS qa_review_credential (ref TEXT PRIMARY KEY NOT NULL CHECK(length(ref)=64),account TEXT NOT NULL,subject TEXT NOT NULL,session TEXT NOT NULL,expiresAtMs INTEGER NOT NULL,nonce BLOB NOT NULL CHECK(length(nonce)=12),ciphertext BLOB NOT NULL CHECK(length(ciphertext) BETWEEN 17 AND 8256),UNIQUE(subject,session)) STRICT");
  query("CREATE INDEX IF NOT EXISTS qa_review_credential_expiry ON qa_review_credential(expiresAtMs)");
 });
 function pruneAt(t){return query("DELETE FROM qa_review_credential WHERE expiresAtMs<=? RETURNING ref",t).length;}
 function read(ref,consume){
  return txn(()=>{
   const t=now(),rows=query("SELECT account,subject,session,expiresAtMs,nonce,ciphertext FROM qa_review_credential WHERE ref=? AND expiresAtMs>?",ref,t);
   if(consume)query("DELETE FROM qa_review_credential WHERE ref=?",ref);
   if(rows.length!==1||!scope(rows[0]))return null;
   const row=rows[0];
   // SQL runtimes may return a BLOB as an ArrayBuffer or typed array.
   const bytes=v=>v instanceof ArrayBuffer?new Uint8Array(v):ArrayBuffer.isView(v)?new Uint8Array(v.buffer,v.byteOffset,v.byteLength):null;
   const nonce=bytes(row.nonce),ciphertext=bytes(row.ciphertext);
   if(nonce?.length!==12||!ciphertext||ciphertext.length<17||ciphertext.length>8256)return null;
   return {...row,nonce:new Uint8Array(nonce),ciphertext:new Uint8Array(ciphertext)};
  });
 }
 async function reveal(ref,consume){
  if(!hex(ref))return null;
  try{
   const row=read(ref,consume);if(!row)return null;
   const data=await crypto.subtle.decrypt({name:"AES-GCM",iv:row.nonce,additionalData:aad(ref,row),tagLength:128},key,row.ciphertext);
   const authorization=dec.decode(data);
   if(!authOk(authorization)||now()>=row.expiresAtMs)return null;
   // A lookup may have been revoked while WebCrypto was in flight.
   if(!consume){
    const next=read(ref,false);
    if(!next||next.expiresAtMs!==row.expiresAtMs||next.session!==row.session||!next.nonce.every((v,i)=>v===row.nonce[i])||next.ciphertext.length!==row.ciphertext.length||!next.ciphertext.every((v,i)=>v===row.ciphertext[i]))return null;
   }
   return {authorization,account:row.account,subject:row.subject,session:row.session};
  }catch{return null;}
 }
 return Object.freeze({
  // Only trusted server callback may call create after independent provider
  // verification. This method is storage, not proof of authentication.
  async create(ref,b){
   try{
    if(!hex(ref)||!exact(b,["authorization","account","subject","session","expiresAtMs"])||!scope(b)||!authOk(b.authorization))return false;
    b=structuredClone(b);const start=now();
    if(b.expiresAtMs<=start||b.expiresAtMs-start>300000)return false;
    const nonce=crypto.getRandomValues(new Uint8Array(12));
    const ciphertext=await crypto.subtle.encrypt({name:"AES-GCM",iv:nonce,additionalData:aad(ref,b),tagLength:128},key,enc.encode(b.authorization));
    return txn(()=>{
     const t=now();if(t<start||t>=b.expiresAtMs)return false;
     pruneAt(t);const count=query("SELECT count(*) n FROM qa_review_credential")[0]?.n;
     if(!Number.isSafeInteger(count)||count<0||count>=capacity)return false;
     return query("INSERT INTO qa_review_credential(ref,account,subject,session,expiresAtMs,nonce,ciphertext) VALUES(?,?,?,?,?,?,?) ON CONFLICT DO NOTHING RETURNING ref",ref,b.account,b.subject,b.session,b.expiresAtMs,nonce,new Uint8Array(ciphertext)).length===1;
    });
   }catch{return false;}
  },
  get:ref=>reveal(ref,false),
  consume:ref=>reveal(ref,true),
  async prune(){return txn(()=>pruneAt(now()));}
 });
}
