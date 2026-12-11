"""Private durable one-use confirmation candidate; not a public issuer.

Only the separately authenticated, explicit-confirmation UI handler may call
issue(). The storage file and its permissions/lifecycle belong to the host.
No source records, raw tokens, credentials or client-supplied verdicts stored.
SQLite single durable host only; snapshot rollback/failover not qualified.
"""
import sqlite3,secrets,time,json,hashlib
from .customer_initial_link_review import uid
from .customer_native_replay_review import digest

OPS=frozenset(("enroll","enable-sync","pause","resume","request-deletion","initial-link","increment","add-family"))
FIELDS={"sessionRef","subject","session","account","operation","requestDigest"}

def bound(binding):
    if not isinstance(binding,dict) or set(binding)!=FIELDS:return False
    if not digest(binding["sessionRef"]) or not digest(binding["requestDigest"]):return False
    if not uid(binding["subject"]) or not uid(binding["session"]):return False
    op=binding["operation"]
    if not isinstance(op,str) or op not in OPS:return False
    return binding["account"] is None if op=="enroll" else uid(binding["account"]) and binding["account"]!=binding["subject"]

def fingerprint(value):
    return hashlib.sha256(json.dumps(value,sort_keys=True,separators=(",",":"),ensure_ascii=True,allow_nan=False).encode()).hexdigest()

class ConfirmationStore:
    def __init__(self,db,*,clock=time.time,capacity=10000):
        if not isinstance(db,sqlite3.Connection) or db.in_transaction or db.isolation_level is not None or type(capacity) is not int or not 1<=capacity<=100000:raise ValueError("dedicated autocommit store required")
        self.db=db;self.clock=clock;self.capacity=capacity
        db.execute("PRAGMA busy_timeout=1000")
        db.execute("PRAGMA synchronous=FULL")
        db.execute("""CREATE TABLE IF NOT EXISTS customer_confirmation_v1(
           token_hash TEXT PRIMARY KEY, binding_hash TEXT NOT NULL,
           session_hash TEXT NOT NULL, issued INTEGER NOT NULL,
           expires INTEGER NOT NULL CHECK(expires>issued)
        ) STRICT""")
        db.execute("CREATE INDEX IF NOT EXISTS customer_confirmation_expiry ON customer_confirmation_v1(expires)")
        db.execute("CREATE INDEX IF NOT EXISTS customer_confirmation_session ON customer_confirmation_v1(session_hash)")
    def _now(self):
        value=self.clock()
        if type(value) not in (int,float) or not 0<=value<=9007199254740000:raise ValueError("clock unavailable")
        return int(value)
    def issue(self,binding,*,explicit=False,ttl=60):
        # Explicit is trusted handler evidence, never accepted from an unverified request.
        if explicit is not True or not bound(binding) or type(ttl) is not int or not 1<=ttl<=120:raise ValueError("confirmation held")
        now=self._now()
        token=secrets.token_hex(32)
        try:
            self.db.execute("BEGIN IMMEDIATE")
            self.db.execute("DELETE FROM customer_confirmation_v1 WHERE expires<=?",(now,))
            if self.db.execute("SELECT count(*) FROM customer_confirmation_v1").fetchone()[0]>=self.capacity:raise ValueError("confirmation capacity")
            self.db.execute("INSERT INTO customer_confirmation_v1 VALUES(?,?,?,?,?)",(fingerprint(token),fingerprint(binding),fingerprint(binding["sessionRef"]),now,now+ttl))
            self.db.execute("COMMIT")
            return token
        except Exception:
            if self.db.in_transaction:self.db.execute("ROLLBACK")
            raise
    def consume(self,ticket,binding):
        if not digest(ticket) or not bound(binding):return False
        try:
            now=self._now()
            self.db.execute("BEGIN IMMEDIATE")
            # Consume even a correctly formed wrong binding. No retries after
            # ambiguous result. Exact valid binding must be within issue window.
            row=self.db.execute("DELETE FROM customer_confirmation_v1 WHERE token_hash=? RETURNING binding_hash,session_hash,issued,expires",(fingerprint(ticket),)).fetchone()
            valid=row is not None and secrets.compare_digest(row[0],fingerprint(binding)) and secrets.compare_digest(row[1],fingerprint(binding["sessionRef"])) and row[2]<=now<row[3]
            self.db.execute("COMMIT")
            return valid
        except Exception:
            if self.db.in_transaction:self.db.execute("ROLLBACK")
            return False
    def revoke_session(self,ref):
        if not digest(ref):raise ValueError("confirmation held")
        self.db.execute("DELETE FROM customer_confirmation_v1 WHERE session_hash=?",(fingerprint(ref),))
