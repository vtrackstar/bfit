"""Shared PostgreSQL callback rehearsal. No live provider or remote connection.
A deployment generation key is injected, never saved in this database.
Only fixture DB connections via existing guarded connect()."""
import hashlib,hmac,json,re,secrets
from .provider_callback_fixture import opaque,challenge,digest,result
from .provider_enrollment_candidate import enrollment_proof
from .store import connect

LOCK=58241019
class DurableCallbackFixture:
    def __init__(self,*,key,clock,config,exchange,verify,current_session,fictional=False,capacity=1000):
        if fictional is not True or type(key) is not bytes or len(key)!=32 or not all(callable(x) for x in (clock,exchange,verify,current_session)) or type(capacity) is not int or not 1<=capacity<=1000:raise ValueError("Isolated shared fixture required")
        self.key=key;self.clock=clock;self.config=dict(config);self.exchange=exchange;self.verify=verify;self.current_session=current_session;self.capacity=capacity
        self.generation=self._mac("generation:"+json.dumps(self.config,sort_keys=True,separators=(",",":")))
    def _mac(self,value):return hmac.new(self.key,value.encode(),hashlib.sha256).hexdigest()
    def _now(self):
        n=self.clock()
        if type(n) is not int or not 0<=n<=2**63-301:raise ValueError("Invalid clock")
        return n
    def start(self,browser,kind,*,explicit=False):
        if not opaque(browser) or kind not in ("create","sign-in","recover") or explicit is not True:return None
        try:
            with connect() as db,db.transaction():
                # Global admission lock only; no provider network or verification under lock.
                db.execute("SELECT pg_advisory_xact_lock(%s)",(LOCK,))
                now=self._now();b=digest(browser)
                db.execute("DELETE FROM bfit_callback_fixture.pending WHERE expires<=%s",(now,))
                db.execute("DELETE FROM bfit_callback_fixture.rate WHERE window_start<=%s",(now-60,))
                if db.execute("SELECT 1 FROM bfit_callback_fixture.pending WHERE browser_digest=%s",(b,)).fetchone():return None
                if db.execute("SELECT count(*) n FROM bfit_callback_fixture.pending").fetchone()["n"]>=self.capacity:return None
                rate=db.execute("SELECT window_start,attempts FROM bfit_callback_fixture.rate WHERE browser_digest=%s",(b,)).fetchone()
                if rate and (now<rate["window_start"] or rate["attempts"]>=3):return None
                if not rate and db.execute("SELECT count(*) n FROM bfit_callback_fixture.rate").fetchone()["n"]>=1000:return None
                db.execute("""INSERT INTO bfit_callback_fixture.rate VALUES (%s,%s,1)
                    ON CONFLICT(browser_digest) DO UPDATE SET attempts=bfit_callback_fixture.rate.attempts+1""",(b,now))
                state=secrets.token_hex(32)
                db.execute("""INSERT INTO bfit_callback_fixture.pending(state_digest,browser_digest,generation,kind,created,expires)
                    VALUES (%s,%s,%s,%s,%s,%s)""",(digest(state),b,self.generation,kind,now,now+300))
                return dict(state=state,challenge=challenge(self._mac("pkce:"+state)),method="S256",expires=now+300)
        except Exception:return None
    def cancel(self,browser):
        if not opaque(browser):return False
        try:
            with connect() as db,db.transaction():
                return db.execute("DELETE FROM bfit_callback_fixture.pending WHERE browser_digest=%s AND generation=%s",(digest(browser),self.generation)).rowcount==1
        except Exception:return False
    def complete(self,browser,state,code):
        if not opaque(browser) or not opaque(state) or not isinstance(code,str) or not re.fullmatch(r"[A-Za-z0-9_-]{16,512}",code):return result("unavailable")
        try:
            with connect() as db,db.transaction():
                now=self._now()
                # Atomic cross-instance claim. Release DB connection before external exchange.
                p=db.execute("""UPDATE bfit_callback_fixture.pending SET phase='exchanging'
                    WHERE state_digest=%s AND browser_digest=%s AND generation=%s AND phase='pending'
                    AND created<=%s AND expires>%s RETURNING kind,created,expires""",
                    (digest(state),digest(browser),self.generation,now,now)).fetchone()
            if not p:return result("unavailable")
        except Exception:return result("unavailable")
        try:
            token=self.exchange(code,self._mac("pkce:"+state))
            subject=enrollment_proof(token,self.config,self.verify,self.current_session,self._now(),explicit=True,fictional=True)
        except Exception:subject=None
        try:
            with connect() as db,db.transaction():
                now=self._now()
                # Cancelled/replaced/expired requests cannot publish a result.
                gone=db.execute("""DELETE FROM bfit_callback_fixture.pending WHERE state_digest=%s
                    AND browser_digest=%s AND generation=%s AND phase='exchanging' RETURNING created,expires""",
                    (digest(state),digest(browser),self.generation)).fetchone()
                if not gone or not gone["created"]<=now<gone["expires"] or not subject:return result("unavailable")
                return result("recovery-review-required" if p["kind"]=="recover" else "identity-review-ready")
        except Exception:return result("unavailable")
