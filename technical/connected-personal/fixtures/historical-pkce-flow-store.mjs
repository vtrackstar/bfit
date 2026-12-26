// Private durable browser-bound PKCE state. No provider calls, public routes
// or implicit account enrollment. A trusted initiation handler must verify
// origin, user intent, rate limits and allowed flow before calling begin.
// Test-only adapted copy of historical flow store, pinned blob 369bde93ce3c56dfd50d3d6c43615ceea4b07313.
// Replace historical runtime origin and import with local fixture helpers.
const digest=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const sha=async v=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v))),x=>x.toString(16).padStart(2,"0")).join("");
const enc=new TextEncoder();
const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,"0")).join("");
const random=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
const b64=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
const ORIGIN="https://fixture.example.invalid";
export function createCustomerPkceFlowStore({storage,key,clock=Date.now,capacity=1000}={}){
 if(typeof storage?.sql?.exec!=="function"||typeof storage.transactionSync!=="function"||typeof clock!=="function"||!Number.isSafeInteger(capacity)||capacity<1||capacity>10000||key?.type!=="secret"||key.extractable!==false||key.algorithm?.name!=="HMAC"||key.algorithm?.hash?.name!=="SHA-256"||key.algorithm?.length!==256||!key.usages?.includes("sign"))throw Error("private flow configuration");
 const q=(s,...a)=>storage.sql.exec(s,...a).toArray(),tx=f=>storage.transactionSync(f);
 const now=()=>{const t=clock();if(!Number.isSafeInteger(t)||t<0||t>Number.MAX_SAFE_INTEGER-300000)throw Error("clock unavailable");return t;};
 const verifier=async(state,browser)=>hex(await crypto.subtle.sign("HMAC",key,enc.encode(JSON.stringify(["bfit-customer-pkce-v1",ORIGIN,state,browser]))));
 tx(()=>{
  q("CREATE TABLE IF NOT EXISTS customer_pkce_flow_v1(state_hash TEXT PRIMARY KEY NOT NULL CHECK(length(state_hash)=64),browser_hash TEXT UNIQUE NOT NULL CHECK(length(browser_hash)=64),kind TEXT NOT NULL CHECK(kind='established-sign-in'),created INTEGER NOT NULL,expires INTEGER NOT NULL CHECK(expires>created)) STRICT");
  q("CREATE INDEX IF NOT EXISTS customer_pkce_expiry ON customer_pkce_flow_v1(expires)");
 });
 return Object.freeze({
  async begin({explicit=false,kind}={}){
   if(explicit!==true||kind!=="established-sign-in")return null;
   try{
    const start=now(),state=random(),browser=random();
    const [s,b,v]=await Promise.all([sha(state),sha(browser),verifier(state,browser)]);
    const challenge=b64(await crypto.subtle.digest("SHA-256",enc.encode(v))),expiresAtMs=start+300000;
    const inserted=tx(()=>{
     const t=now();if(t<start||t>=expiresAtMs)return false;
     q("DELETE FROM customer_pkce_flow_v1 WHERE expires<=?",t);
     if(q("SELECT count(*) n FROM customer_pkce_flow_v1")[0].n>=capacity)return false;
     return q("INSERT INTO customer_pkce_flow_v1 VALUES(?,?,?,?,?) ON CONFLICT DO NOTHING RETURNING state_hash",s,b,kind,start,expiresAtMs).length===1;
    });
    return inserted?{state,challenge,method:"S256",expiresAtMs,cookie:"__Host-bfit-flow="+browser+"; Max-Age=300; Path=/; Secure; HttpOnly; SameSite=Lax"}:null;
   }catch{return null;}
  },
  async consume(state,browser){
   if(!digest(state)||!digest(browser))return null;
   try{
    const start=now(),[s,b,v]=await Promise.all([sha(state),sha(browser),verifier(state,browser)]);
    return tx(()=>{
     const t=now(),rows=q("DELETE FROM customer_pkce_flow_v1 WHERE state_hash=? AND browser_hash=? RETURNING kind,created,expires",s,b);
     if(rows.length!==1||t<start||t<rows[0].created||t>=rows[0].expires)return null;
     return {kind:rows[0].kind,verifier:v,expiresAtMs:rows[0].expires};
    });
   }catch{return null;}
  },
  async cancel(browser){
   if(!digest(browser))return false;
   try{const b=await sha(browser);return tx(()=>q("DELETE FROM customer_pkce_flow_v1 WHERE browser_hash=? RETURNING state_hash",b).length===1);}catch{return false;}
  }
 });
}
