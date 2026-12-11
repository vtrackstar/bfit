// Private server-side SQLite session binding repository. Compatible with
// SQLite-backed Cloudflare Durable Object storage.sql + transactionSync.
// No provider bearer, refresh credential, email, workout or browser cookie
// value is stored here. No public route, binding configuration or deployment.
// Expiry/revocation are enforced on reads, not dependent on periodic pruning.
// Server deployment must choose and qualify an atomic shared storage binding.
const hex=x=>typeof x==="string"&&/^[0-9a-f]{64}$/.test(x);
const uuid=x=>typeof x==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);
const ms=x=>Number.isSafeInteger(x)&&x>=0;
const fields=["providerRef","account","subject","session","expiresAtMs"];
function valid(b){return b!==null&&typeof b==="object"&&!Array.isArray(b)&&Object.keys(b).length===fields.length&&fields.every(k=>Object.hasOwn(b,k))&&hex(b.providerRef)&&uuid(b.account)&&uuid(b.subject)&&uuid(b.session)&&b.account!==b.subject&&ms(b.expiresAtMs);}
const SELECT="SELECT provider_ref AS providerRef,account_id AS account,subject_id AS subject,session_id AS session,expires_ms AS expiresAtMs FROM review_binding";
export function createSqliteAccountReviewStore({storage,clock=Date.now,capacity=1000}={}){
 if(typeof storage?.sql?.exec!=="function"||typeof storage.transactionSync!=="function"||typeof clock!=="function"||!Number.isSafeInteger(capacity)||capacity<1||capacity>10000)throw Error("private session storage required");
 const sql=storage.sql,query=(q,...params)=>sql.exec(q,...params).toArray(),txn=f=>storage.transactionSync(f);
 const now=()=>{const n=clock();if(!ms(n))throw Error("invalid storage clock");return n;};
 txn(()=>{
  query("CREATE TABLE IF NOT EXISTS review_binding (handle_digest TEXT PRIMARY KEY NOT NULL CHECK(length(handle_digest)=64),provider_ref TEXT NOT NULL CHECK(length(provider_ref)=64),account_id TEXT NOT NULL,subject_id TEXT NOT NULL,session_id TEXT NOT NULL,expires_ms INTEGER NOT NULL CHECK(expires_ms>=0),CHECK(account_id<>subject_id)) STRICT");
  query("CREATE INDEX IF NOT EXISTS review_binding_expiry ON review_binding(expires_ms)");
  query("CREATE UNIQUE INDEX IF NOT EXISTS review_binding_provider_once ON review_binding(provider_ref)");
  query("CREATE UNIQUE INDEX IF NOT EXISTS review_binding_session_once ON review_binding(subject_id,session_id)");
 });
 function read(key,t){
  const rows=query(SELECT+" WHERE handle_digest=? AND expires_ms>?",key,t);
  if(rows.length===0)return null;
  if(rows.length!==1||!valid(rows[0]))throw Error("invalid session row");
  return Object.fromEntries(fields.map(k=>[k,rows[0][k]]));
 }
 function pruneAt(t){return query("DELETE FROM review_binding WHERE expires_ms<=? RETURNING handle_digest",t).length;}
 return Object.freeze({
  async create(key,b){
   if(!hex(key)||!valid(b))return false;
   b=structuredClone(b);
   return txn(()=>{
    const t=now();
    if(b.expiresAtMs<=t||b.expiresAtMs-t>300000)return false;
    pruneAt(t);
    const count=query("SELECT count(*) AS n FROM review_binding")[0]?.n;
    if(!Number.isSafeInteger(count)||count<0||count>=capacity)return false;
    return query("INSERT INTO review_binding(handle_digest,provider_ref,account_id,subject_id,session_id,expires_ms) VALUES(?,?,?,?,?,?) ON CONFLICT DO NOTHING RETURNING handle_digest",key,b.providerRef,b.account,b.subject,b.session,b.expiresAtMs).length===1;
   });
  },
  async get(key){
   if(!hex(key))return null;
   return txn(()=>read(key,now()));
  },
  async consume(key){
   if(!hex(key))return null;
   return txn(()=>{
    const t=now(),b=read(key,t);
    // Delete even an expired mapping. A valid binding is returned once only.
    query("DELETE FROM review_binding WHERE handle_digest=?",key);
    return b;
   });
  },
  async prune(){return txn(()=>pruneAt(now()));}
 });
}
