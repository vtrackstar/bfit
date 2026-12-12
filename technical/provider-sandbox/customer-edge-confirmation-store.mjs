// Server-only durable SQLite confirmation store, compatible with the existing
// storage.sql.exec + transactionSync contract. No public issuer/route.
// Host must qualify private storage, clock, retention and failover separately.
import {sha,digest} from "./customer-edge-native-replay.mjs";
const F=["sessionRef","subject","session","account","operation","requestDigest"];
const OPS=new Set(["current-training-export","enroll","enable-sync","pause","resume","request-deletion","initial-link","increment","add-family"]);
const uid=v=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const exact=(v,k)=>v!==null&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const valid=b=>exact(b,F)&&digest(b.sessionRef)&&digest(b.requestDigest)&&uid(b.subject)&&uid(b.session)&&OPS.has(b.operation)&&(b.operation==="enroll"?b.account===null:uid(b.account)&&b.account!==b.subject);
const hex=b=>Array.from(b,v=>v.toString(16).padStart(2,"0")).join("");
const bindingHash=b=>sha(JSON.stringify(["bfit-confirmation-v1",...F.map(k=>b[k])]));
export function createEdgeConfirmationStore({storage,clock=()=>Math.floor(Date.now()/1000),capacity=10000}={}){
 if(typeof storage?.sql?.exec!=="function"||typeof storage.transactionSync!=="function"||typeof clock!=="function"||!Number.isSafeInteger(capacity)||capacity<1||capacity>100000)throw Error("private confirmation configuration");
 const q=(s,...a)=>storage.sql.exec(s,...a).toArray(),tx=f=>storage.transactionSync(f);
 const now=()=>{const t=clock();if(!Number.isSafeInteger(t)||t<0||t>Number.MAX_SAFE_INTEGER-120)throw Error("clock unavailable");return t;};
 tx(()=>{
  q("CREATE TABLE IF NOT EXISTS edge_confirmation_v1(token_hash TEXT PRIMARY KEY NOT NULL CHECK(length(token_hash)=64), binding_hash TEXT NOT NULL CHECK(length(binding_hash)=64), session_hash TEXT NOT NULL CHECK(length(session_hash)=64), issued INTEGER NOT NULL, expires INTEGER NOT NULL CHECK(expires>issued)) STRICT");
  q("CREATE INDEX IF NOT EXISTS edge_confirmation_expiry ON edge_confirmation_v1(expires)");
  q("CREATE INDEX IF NOT EXISTS edge_confirmation_session ON edge_confirmation_v1(session_hash)");
 });
 return Object.freeze({
  async issue(binding,{explicit=false,ttl=60}={}){
   // Trusted UI handler evidence, not a browser-provided assertion.
   if(explicit!==true||!valid(binding)||!Number.isSafeInteger(ttl)||ttl<1||ttl>120)return null;
   try{
    binding=structuredClone(binding);
    const start=now(),token=hex(crypto.getRandomValues(new Uint8Array(32)));
    const [th,bh,sh]=await Promise.all([sha(token),bindingHash(binding),sha(binding.sessionRef)]);
    return tx(()=>{
     const t=now();if(t<start||t>=start+ttl)return null;
     q("DELETE FROM edge_confirmation_v1 WHERE expires<=?",t);
     if(q("SELECT count(*) AS n FROM edge_confirmation_v1")[0].n>=capacity)return null;
     return q("INSERT INTO edge_confirmation_v1 VALUES(?,?,?,?,?) ON CONFLICT DO NOTHING RETURNING token_hash",th,bh,sh,start,start+ttl).length===1?token:null;
    });
   }catch{return null;}
  },
  async consume(token,binding){
   if(!digest(token)||!valid(binding))return false;
   try{
    binding=structuredClone(binding);const start=now();
    const [th,bh,sh]=await Promise.all([sha(token),bindingHash(binding),sha(binding.sessionRef)]);
    return tx(()=>{
     const t=now();
     const rows=q("DELETE FROM edge_confirmation_v1 WHERE token_hash=? RETURNING binding_hash,session_hash,issued,expires",th);
     if(rows.length!==1||t<start)return false;
     const r=rows[0];return r.binding_hash===bh&&r.session_hash===sh&&r.issued<=t&&t<r.expires;
    });
   }catch{return false;}
  },
  async revokeSession(ref){
   if(!digest(ref))return false;
   try{const sh=await sha(ref);tx(()=>q("DELETE FROM edge_confirmation_v1 WHERE session_hash=?",sh));return true;}catch{return false;}
  }
 });
}
