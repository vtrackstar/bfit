"""Synthetic multi-instance session candidate. No real login or production credentials."""
import hashlib,hmac,secrets
from .private_sessions import FixtureSessions,FRESH_MS,LIFETIME_MS,MAX_SESSIONS,digest
from .private_http import token,equal,ident
from .store import connect

LOCK=58241007
def _mac(key,label,value):
    return hmac.new(key,(label+":"+value).encode(),hashlib.sha256).hexdigest()

class DurableFixtureSessions(FixtureSessions):
    def __init__(self,*,generation_key,proof_resolver,account_resolver,clock,fictional=False):
        super().__init__(proof_resolver=proof_resolver,account_resolver=account_resolver,clock=clock,fictional=fictional)
        if type(generation_key) is not bytes or len(generation_key)!=32:raise ValueError("Separate fixture generation key required")
        self._key=generation_key
        self._generation=_mac(self._key,"generation","v1")

    def _active(self,db):
        row=db.execute("SELECT generation FROM bfit_synthetic.app_session_generation WHERE singleton").fetchone()
        return bool(row and equal(row["generation"],self._generation))

    def activate_generation(self,*,expected=None,fictional=False):
        # Internal operator action only; never an HTTP route or automatic startup overwrite.
        if fictional is not True or (expected is not None and not token(expected)):raise ValueError("Explicit fixture generation activation required")
        with connect() as db,db.transaction():
            db.execute("SELECT pg_advisory_xact_lock(%s)",(LOCK,))
            row=db.execute("SELECT generation FROM bfit_synthetic.app_session_generation WHERE singleton").fetchone()
            current=row["generation"] if row else None
            if current!=expected:raise ValueError("Generation changed")
            if current==self._generation:return self._generation
            db.execute("INSERT INTO bfit_synthetic.app_session_generation VALUES (true,%s) ON CONFLICT(singleton) DO UPDATE SET generation=EXCLUDED.generation",(self._generation,))
            db.execute("DELETE FROM bfit_synthetic.app_session_authority")
            return self._generation

    def _lookup_row(self,db,key,now):
        if not token(key) or type(now) is not int or not self._active(db):return None
        row=db.execute("SELECT * FROM bfit_synthetic.app_session_authority WHERE token_digest=%s AND generation=%s",(digest(key),self._generation)).fetchone()
        if not row:return None
        if db.execute("SELECT 1 FROM bfit_synthetic.app_account_access_fence WHERE tenant=%s AND owner_id=%s",(row["tenant"],row["actor"])).fetchone():return None
        a=self._current(row["tenant"],row["actor"])
        if not a or a["epoch"]!=row["epoch"] or a["role"]!=row["role"] or now>=row["expires"] or not 0<=now-row["verified_at"]<=FRESH_MS:
            db.execute("DELETE FROM bfit_synthetic.app_session_authority WHERE token_digest=%s",(digest(key),))
            return None
        return row

    def issue(self,proof_handle,*,replace=None):
        with connect() as db,db.transaction():
            db.execute("SELECT pg_advisory_xact_lock(%s)",(LOCK,))
            if not self._active(db):raise ValueError("Generation unavailable")
            now=self._clock()
            p,a=self._verified_proof(proof_handle,now)
            if db.execute("SELECT 1 FROM bfit_synthetic.app_account_access_fence WHERE tenant=%s AND owner_id=%s",(a["tenant"],a["actor"])).fetchone():raise ValueError("Account unavailable")
            if now<0 or p["verifiedAt"]<0 or p["epoch"]>9223372036854775807:raise ValueError("Proof unavailable")
            expires=min(now+LIFETIME_MS,p["expires"],p["verifiedAt"]+FRESH_MS+1)
            # Proof freshness is bounded, even if an injected provider gives a very long expiry.
            replay_expires=min(p["expires"],p["verifiedAt"]+FRESH_MS+1)
            if expires<=now or replay_expires>9223372036854775807:raise ValueError("Proof unavailable")
            db.execute("DELETE FROM bfit_synthetic.app_session_proof WHERE expires<=%s",(now,))
            db.execute("DELETE FROM bfit_synthetic.app_session_authority WHERE expires<=%s",(now,))
            used=db.execute("SELECT 1 FROM bfit_synthetic.app_session_proof WHERE issuer=%s AND proof_id=%s",(p["issuer"],p["proofId"])).fetchone()
            if used or db.execute("SELECT count(*) n FROM bfit_synthetic.app_session_proof").fetchone()["n"]>=MAX_SESSIONS or db.execute("SELECT count(*) n FROM bfit_synthetic.app_session_authority").fetchone()["n"]>=MAX_SESSIONS:raise ValueError("Proof unavailable")
            if replace is not None:
                old=self._lookup_row(db,replace,now)
                if not old or old["tenant"]!=a["tenant"] or old["actor"]!=a["actor"] or p["verifiedAt"]<old["verified_at"]:raise ValueError("Rotation unavailable")
            key=secrets.token_hex(32)
            csrf=_mac(self._key,"csrf",key)
            db.execute("INSERT INTO bfit_synthetic.app_session_proof VALUES (%s,%s,%s)",(p["issuer"],p["proofId"],replay_expires))
            db.execute("INSERT INTO bfit_synthetic.app_session_authority VALUES (%s,%s,%s,%s,%s,%s,%s,%s)",(digest(key),self._generation,a["tenant"],a["actor"],a["role"],a["epoch"],p["verifiedAt"],expires))
            if replace is not None:db.execute("DELETE FROM bfit_synthetic.app_session_authority WHERE token_digest=%s",(digest(replace),))
            return {"token":key,"csrf":csrf,"expires":expires}

    def _projection(self,s,key):
        return {"tenant":s["tenant"],"actor":s["actor"],"role":s["role"],"verifiedAt":s["verified_at"],"expires":s["expires"],"csrf":_mac(self._key,"csrf",key),"revoked":False}

    def transaction_guard(self,key,expected):
        # Only called by the server inside the SAME transaction as a domain mutation.
        # Domain lock precedes session lock. Rotation/revocation take only the session lock.
        if not token(key) or not isinstance(expected,dict):raise PermissionError("Session unavailable")
        expected=dict(expected)
        def check(db):
            db.execute("SELECT pg_advisory_xact_lock(%s)",(LOCK,))
            s=self._lookup_row(db,key,self._clock())
            if not s or self._projection(s,key)!=expected:raise PermissionError("Session unavailable")
        return check

    def resolve(self,key):
        try:
            with connect() as db,db.transaction():
                db.execute("SELECT pg_advisory_xact_lock(%s)",(LOCK,))
                s=self._lookup_row(db,key,self._clock())
                if not s:return None
                return self._projection(s,key)
        except Exception:return None

    def revoke(self,key,csrf):
        if not token(key) or not token(csrf) or not equal(csrf,_mac(self._key,"csrf",key)):return False
        try:
            with connect() as db,db.transaction():
                db.execute("SELECT pg_advisory_xact_lock(%s)",(LOCK,))
                if not self._lookup_row(db,key,self._clock()):return False
                db.execute("DELETE FROM bfit_synthetic.app_session_authority WHERE token_digest=%s",(digest(key),))
                return True
        except Exception:return False

    def revoke_account(self,tenant,actor):
        if not ident(tenant) or not ident(actor):raise ValueError("Account unavailable")
        with connect() as db,db.transaction():
            db.execute("SELECT pg_advisory_xact_lock(%s)",(LOCK,))
            if not self._active(db):raise ValueError("Generation unavailable")
            return db.execute("DELETE FROM bfit_synthetic.app_session_authority WHERE tenant=%s AND actor=%s",(tenant,actor)).rowcount
